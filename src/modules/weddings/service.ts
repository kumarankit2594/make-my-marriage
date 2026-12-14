import "server-only";
import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { z } from "zod";
import { connectDatabase } from "@/server/database/connection";
import { weddingModels } from "./models";

export const weddingInput = z.strictObject({
  title: z.string().trim().min(2).max(150),
  brideName: z.string().trim().min(1).max(120),
  groomName: z.string().trim().min(1).max(120),
  primaryDate: z.iso.date(),
  side: z.enum(["bride", "groom"]),
});

export const weddingRequestId = z.uuid();
export const weddingDeletionInput = z.strictObject({ confirm: z.literal(true) });
const weddingIdInput = z.string().regex(/^[a-f0-9]{24}$/i);

export class WeddingSetupConflict extends Error {}

type WeddingDetails = {
  _id: Types.ObjectId;
  title: string;
  couple: { brideName: string; groomName: string };
  primaryDateAt: Date;
  timeZone: string;
  status: string;
};

export async function createWedding(
  actor: { _id: Types.ObjectId; canCreateWedding?: boolean },
  input: z.infer<typeof weddingInput>,
  requestId: string,
) {
  if (!actor.canCreateWedding) return null;
  const connection = await connectDatabase();
  const { Wedding, Membership, AuditLog } = weddingModels(connection);
  const request = { createdBy: actor._id, setupRequestId: requestId };
  const setupRequestDigest = createHash("sha256").update(JSON.stringify([
    input.title, input.brideName, input.groomName, input.primaryDate, input.side,
  ])).digest("hex");

  function replay(existing: { _id: Types.ObjectId; setupRequestDigest: string }) {
    if (existing.setupRequestDigest !== setupRequestDigest) throw new WeddingSetupConflict();
    return String(existing._id);
  }

  try {
    return await connection.transaction(async transaction => {
      const existing = await Wedding.findOne(request).select("_id setupRequestDigest").session(transaction).lean();
      if (existing) return replay(existing);

      const [wedding] = await Wedding.create([{
        ...request,
        setupRequestDigest,
        title: input.title,
        couple: { brideName: input.brideName, groomName: input.groomName },
        primaryDateAt: new Date(`${input.primaryDate}T00:00:00+05:30`),
        timeZone: "Asia/Kolkata",
        status: "planning",
      }], { session: transaction });

      const occurredAt = new Date();
      const [membership] = await Membership.create([{
        weddingId: wedding._id,
        userId: actor._id,
        role: "admin",
        side: input.side,
        status: "active",
        joinedAt: occurredAt,
      }], { session: transaction });

      await AuditLog.create([{
        weddingId: wedding._id,
        actorType: "user",
        actorId: actor._id,
        actorRole: "admin",
        action: "wedding.created",
        entityType: "wedding",
        entityId: wedding._id,
        occurredAt,
        requestId,
        changesSummary: { changedFields: ["status", "initialAdminMembership"] },
        metadataSafe: { initialAdminMembershipId: membership._id, initialAdminSide: input.side },
      }], { session: transaction });
      return String(wedding._id);
    });
  } catch (error) {
    if (!(typeof error === "object" && error && "code" in error && error.code === 11000)) throw error;
    const existing = await Wedding.findOne(request).select("_id setupRequestDigest").lean();
    if (!existing) throw error;
    return replay(existing);
  }
}

async function readWeddings(userId: Types.ObjectId, weddingId?: Types.ObjectId) {
  const { Membership, Wedding } = weddingModels(await connectDatabase());
  const match = {
    userId,
    status: "active",
    $or: [{ role: "admin" }, { role: "organizer", permissions: "wedding:read" }],
    ...(weddingId && { weddingId }),
  };

  const records = await Membership.aggregate<WeddingDetails & { role: string; side: string }>([
    { $match: match },
    {
      $lookup: {
        from: Wedding.collection.name,
        localField: "weddingId",
        foreignField: "_id",
        as: "wedding",
      },
    },
    { $unwind: "$wedding" },
    { $match: { "wedding.deletedAt": null, "wedding.status": { $ne: "deletionPending" } } },
    {
      $project: {
        _id: "$wedding._id",
        title: "$wedding.title",
        couple: "$wedding.couple",
        primaryDateAt: "$wedding.primaryDateAt",
        timeZone: "$wedding.timeZone",
        status: "$wedding.status",
        role: 1,
        side: 1,
      },
    },
    { $sort: { primaryDateAt: 1, _id: 1 } },
  ]);

  return records.map(({ _id, ...record }) => ({ id: String(_id), ...record }));
}

export function listWeddings(userId: Types.ObjectId) {
  return readWeddings(userId);
}

export async function getWedding(userId: Types.ObjectId, id: string) {
  if (!weddingIdInput.safeParse(id).success) return null;
  const [wedding] = await readWeddings(userId, new Types.ObjectId(id));
  return wedding ?? null;
}

export async function deleteWedding(userId: Types.ObjectId, id: string) {
  if (!weddingIdInput.safeParse(id).success) return false;
  const weddingId = new Types.ObjectId(id);
  const connection = await connectDatabase();
  const { Wedding, Membership, AuditLog } = weddingModels(connection);

  return connection.transaction(async transaction => {
    const admin = { weddingId, userId, role: "admin", status: "active" } as const;
    const membership = await Membership.findOne(admin).select("_id").session(transaction).lean();
    if (!membership) return false;

    const wedding = await Wedding.findById(weddingId).select("deletedAt status").session(transaction).lean();
    if (!wedding) return false;
    if (wedding.deletedAt) return true;
    if (wedding.status === "deletionPending") return false;

    // Write to the granting membership so a concurrent revocation conflicts with deletion.
    const grant = await Membership.updateOne(admin, { $inc: { version: 1 } }, {
      session: transaction,
      timestamps: false,
    });
    if (!grant.matchedCount) return false;

    const deletedAt = new Date();
    const nextStatus = "deletionPending";
    await Wedding.updateOne({ _id: weddingId }, {
      $set: { status: nextStatus, deletedAt },
      $inc: { version: 1 },
    }, { session: transaction });
    await AuditLog.create([{
      weddingId,
      actorType: "user",
      actorId: userId,
      actorRole: "admin",
      action: "wedding.deleted",
      entityType: "wedding",
      entityId: weddingId,
      occurredAt: deletedAt,
      changesSummary: { changedFields: ["status", "deletedAt"] },
      metadataSafe: { statusTransition: { from: wedding.status, to: nextStatus } },
    }], { session: transaction });
    return true;
  });
}

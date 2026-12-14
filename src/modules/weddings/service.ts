import "server-only";
import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { z } from "zod";
import { connectDatabase } from "@/server/database/connection";
import { indiaWeddingDateAt } from "./dates";
import { weddingModels } from "./models";

const titleInput = z.string().trim().min(2).max(150);
const nameInput = z.string().trim().min(1).max(120);

export const weddingInput = z.strictObject({
  title: titleInput,
  brideName: nameInput,
  groomName: nameInput,
  primaryDate: z.iso.date(),
  side: z.enum(["bride", "groom"]),
});

const coupleUpdateInput = z.strictObject({
  brideName: nameInput.optional(),
  groomName: nameInput.optional(),
}).refine(couple => Object.keys(couple).length > 0);

export const weddingUpdateInput = z.strictObject({
  title: titleInput.optional(),
  couple: coupleUpdateInput.optional(),
  primaryDateAt: z.iso.datetime().transform(value => new Date(value)).pipe(z.date()).optional(),
}).refine(input => Object.keys(input).length > 0);

export const weddingIfMatch = z.string().regex(/^"v[1-9]\d*"$/)
  .transform(value => Number(value.slice(2, -1))).pipe(z.int().positive());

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
  version: number;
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
        primaryDateAt: indiaWeddingDateAt(input.primaryDate),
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
        version: { $ifNull: ["$wedding.version", 1] },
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

type WeddingUpdateResult =
  | { status: "saved"; version: number }
  | { status: "notFound" | "archived" | "stale" };

export async function updateWedding(
  userId: Types.ObjectId,
  id: string,
  version: number,
  input: z.infer<typeof weddingUpdateInput>,
): Promise<WeddingUpdateResult> {
  if (!weddingIdInput.safeParse(id).success) return { status: "notFound" };
  const weddingId = new Types.ObjectId(id);
  const connection = await connectDatabase();
  const { Wedding, Membership, AuditLog } = weddingModels(connection);

  return connection.transaction(async transaction => {
    const admin = { weddingId, userId, role: "admin", status: "active" } as const;
    const membership = await Membership.findOne(admin).select("_id").session(transaction).lean();
    if (!membership) return { status: "notFound" };

    const wedding = await Wedding.findOne({ _id: weddingId, deletedAt: null, status: { $ne: "deletionPending" } })
      .session(transaction).lean();
    if (!wedding) return { status: "notFound" };
    if (wedding.status === "archived") return { status: "archived" };
    if ((wedding.version ?? 1) !== version) return { status: "stale" };

    const changes: Record<string, string | Date> = {};
    if (input.title !== undefined && input.title !== wedding.title) changes.title = input.title;
    const { brideName, groomName } = input.couple ?? {};
    if (brideName !== undefined && brideName !== wedding.couple?.brideName) changes["couple.brideName"] = brideName;
    if (groomName !== undefined && groomName !== wedding.couple?.groomName) changes["couple.groomName"] = groomName;
    if (input.primaryDateAt && input.primaryDateAt.getTime() !== wedding.primaryDateAt.getTime()) {
      changes.primaryDateAt = input.primaryDateAt;
    }
    const changedFields = Object.keys(changes);
    if (!changedFields.length) return { status: "saved", version };

    // A concurrent membership revocation must conflict with the edit.
    const grant = await Membership.updateOne(admin, { $inc: { version: 1 } }, {
      session: transaction,
      timestamps: false,
    });
    if (!grant.matchedCount) return { status: "notFound" };

    const nextVersion = version + 1;
    await Wedding.updateOne({ _id: weddingId }, { $set: { ...changes, version: nextVersion } }, { session: transaction });
    await AuditLog.create([{
      weddingId,
      actorType: "user",
      actorId: userId,
      actorRole: "admin",
      action: "wedding.updated",
      entityType: "wedding",
      entityId: weddingId,
      occurredAt: new Date(),
      changesSummary: { changedFields },
    }], { session: transaction });
    return { status: "saved", version: nextVersion };
  });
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

import "server-only";
import { Types, type ClientSession } from "mongoose";
import { z } from "zod";
import { authModels } from "@/modules/auth/models";
import { connectDatabase } from "@/server/database/connection";
import { InvitationError, lockAdmin } from "./invitations";
import { weddingModels } from "./models";

const id = z.string().regex(/^[a-f0-9]{24}$/i);
export const removalRequest = z.strictObject({ actionType: z.literal("removeAdmin"), targetMembershipId: id });
const missing = () => new InvitationError("notFound", "Member or removal request was not found.");
const conflict = () => new InvitationError("conflict", "Membership or approval changed. Refresh the member list.");
type Action = { kind: "remove" | "request"; memberId: string } | { kind: "approve" | "reject"; approvalId: string };

async function eraseMembership(
  weddingId: Types.ObjectId, memberId: Types.ObjectId, userId: Types.ObjectId, session: ClientSession,
) {
  const connection = await connectDatabase();
  const { User, Session } = authModels(connection);
  const { Membership, Invite } = weddingModels(connection);
  const user = await User.findOneAndUpdate({ _id: userId }, { $inc: { __v: 1 } },
    { session, timestamps: false }).select("emailNormalized canCreateWedding").lean();
  if (!user) throw missing();
  await Membership.deleteOne({ weddingId, _id: memberId, userId }, { session });

  // Retain only anonymous delivery counts for the shared sender and wedding limits.
  const recipient = { weddingId, emailNormalized: user.emailNormalized };
  await Invite.deleteMany({ ...recipient, createdAt: { $lte: new Date(Date.now() - 86400000) } }, { session });
  await Invite.updateMany(recipient, [
    { $project: { weddingId: 1, createdAt: 1, status: { $literal: "revoked" },
      tokenDigest: { $concat: ["erased:", { $toString: "$_id" }] } } },
  ], { session, updatePipeline: true, timestamps: false });
  await Invite.updateMany({ weddingId, invitedBy: userId }, { $unset: { invitedBy: 1 } }, { session });
  await Membership.updateMany({ weddingId, "removal.requesterMembershipId": memberId },
    { $unset: { removal: 1 } }, { session });

  // Only check for existence across weddings. Independent accounts belong to their owners.
  if (user.canCreateWedding === false && !await Membership.exists({ userId }).session(session)) {
    await Session.deleteMany({ userId, principalType: "user" }, { session });
    await User.deleteOne({ _id: userId, canCreateWedding: false }, { session });
  }
}

export async function manageRemoval(actorId: Types.ObjectId, wedding: string, action: Action) {
  const target = "memberId" in action ? action.memberId : action.approvalId;
  if (!id.safeParse(wedding).success || !id.safeParse(target).success) throw missing();
  const weddingId = new Types.ObjectId(wedding);
  const connection = await connectDatabase();
  const models = weddingModels(connection);
  const { Membership, AuditLog } = models;
  return connection.transaction(async session => {
    await lockAdmin(models, weddingId, actorId, session);
    const selector = "memberId" in action ? { _id: target } : { "removal.requestId": target };
    const member = await Membership.findOne({ weddingId, ...selector, status: { $in: ["active", "suspended"] } })
      .session(session).lean();
    if (!member) throw missing();
    const now = new Date();
    const admin = { weddingId, status: "active", role: "admin" } as const;
    const pending = member.removal?.expiresAt && member.removal.expiresAt > now;
    const self = member.userId.equals(actorId);
    let event: string;
    let request;
    if (action.kind === "remove") {
      if (self || member.role !== "organizer") throw conflict();
      await eraseMembership(weddingId, member._id, member.userId, session);
      event = "membership.removed";
    } else {
      if (member.role !== "admin" || member.status !== "active") throw conflict();
      if (action.kind === "request") {
        if (self || pending) throw conflict();
        const requester = await Membership.findOne({ ...admin, userId: actorId }).session(session).orFail();
        const expiresAt = new Date(now.getTime() + 7 * 86400000);
        const requestId = new Types.ObjectId();
        await Membership.updateOne({ weddingId, _id: member._id }, {
          $set: { removal: { requestId, requesterMembershipId: requester._id, expiresAt } },
        }, { session });
        request = { id: String(requestId), expiresAt };
        event = "membership.removalRequested";
      } else {
        if (!self || !pending || !member.removal?.requesterMembershipId) throw conflict();
        const requester = await Membership.findOne({ ...admin, _id: member.removal.requesterMembershipId,
          userId: { $ne: actorId } }).session(session).lean();
        if (!requester) throw conflict();
        if (action.kind === "approve") {
          await eraseMembership(weddingId, member._id, member.userId, session);
          event = "membership.adminRemoved";
        } else {
          await Membership.updateOne({ weddingId, _id: member._id }, { $unset: { removal: 1 } }, { session });
          event = "membership.removalRejected";
        }
      }
    }
    await AuditLog.create([{ weddingId, actorId, actorType: "user", actorRole: "admin", action: event,
      entityType: "membership", entityId: member._id, occurredAt: now,
      changesSummary: { changedFields: [request || action.kind === "reject" ? "removal" : "membership"] },
    }], { session });
    return request;
  });
}

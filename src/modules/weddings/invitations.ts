import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
import { z } from "zod";
import { signInWithInvitation } from "@/modules/auth/service";
import { authModels } from "@/modules/auth/models";
import { connectDatabase } from "@/server/database/connection";
import { weddingModels } from "./models";
import { getWedding } from "./service";
import type { InvitationDetails } from "./invitation-email";

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const tokenDigest = (token: string) => createHash("sha256").update(token).digest("hex");
const deliveryWindowMs = 15 * 60 * 1000;
const sharedDeliveryWindowMs = 24 * 60 * 60 * 1000;
const sharedDeliveryLimit = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().positive());
const sharedSenderLock = "shared-sender";
const inviteLifetimeMs = 7 * 24 * 60 * 60 * 1000;

export const invitationInput = z.strictObject({
  email,
  intendedRole: z.enum(["admin", "organizer"]),
  side: z.enum(["bride", "groom", "both"]),
}).refine(input => input.intendedRole === "organizer" || input.side !== "both");

export const previewInput = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
export const credentialsInput = previewInput.extend({
  email,
  password: z.string().min(1).max(128),
  displayName: z.string().trim().min(1).max(120).optional(),
});
export const acceptInvitationInput = z.union([previewInput, credentialsInput]);

export class InvitationError extends Error {
  constructor(readonly reason: "notFound" | "unavailable" | "conflict" | "throttled", message: string, readonly retryAfter?: number) {
    super(message);
  }
}

const missing = () => new InvitationError("notFound", "Wedding or invitation was not found.");
const unavailable = () => new InvitationError("unavailable", "This invitation is unavailable. Ask a wedding admin for a new invitation.");
const conflict = (message: string) => new InvitationError("conflict", message);

type Models = ReturnType<typeof weddingModels>;

async function lockWedding(models: Models, weddingId: Types.ObjectId, session: ClientSession) {
  const result = await models.Wedding.updateOne({
    _id: weddingId, deletedAt: null, status: { $in: ["planning", "active", "completed"] },
  }, { $inc: { membershipVersion: 1 } }, { session, timestamps: false });
  return Boolean(result.matchedCount);
}

export async function lockAdmin(models: Models, weddingId: Types.ObjectId, userId: Types.ObjectId, session: ClientSession) {
  const admin = { weddingId, userId, role: "admin", status: "active" } as const;
  if (!await models.Membership.exists(admin).session(session)) throw missing();
  if (!await lockWedding(models, weddingId, session)) throw missing();
  const grant = await models.Membership.updateOne(admin, { $inc: { version: 1 } }, { session, timestamps: false });
  if (!grant.matchedCount) throw missing();
}

async function ensureAdminSlot(models: Models, weddingId: Types.ObjectId, side: string, session: ClientSession) {
  const admins = await models.Membership.find({ weddingId, role: "admin", status: "active" }).select("side").session(session).lean();
  if (admins.length >= 2 || admins.some(admin => admin.side === side || admin.side === "both")) {
    throw conflict("The admin slot for that side is already occupied.");
  }
}

function auditInvite(models: Models, invitation: { _id: Types.ObjectId; weddingId: Types.ObjectId }, actorId: Types.ObjectId, action: string, actorRole: string, session: ClientSession) {
  return models.AuditLog.create([{
    weddingId: invitation.weddingId,
    actorId,
    actorType: "user",
    actorRole,
    action,
    entityType: "membershipInvite",
    entityId: invitation._id,
    occurredAt: new Date(),
    changesSummary: { changedFields: ["status"] },
  }], { session });
}

export async function getWeddingWorkspace(userId: Types.ObjectId, id: string) {
  const wedding = await getWedding(userId, id);
  if (!wedding) return null;
  if (wedding.role !== "admin") return { wedding, counts: null };

  const { Membership, Invite } = weddingModels(await connectDatabase());
  const weddingId = new Types.ObjectId(wedding.id);
  const [active, pending] = await Promise.all([
    Membership.countDocuments({ weddingId, status: "active" }),
    Invite.countDocuments({ weddingId, status: "pending", expiresAt: { $gt: new Date() } }),
  ]);
  return { wedding, counts: { active, pending } };
}

export async function getWeddingTeam(userId: Types.ObjectId, id: string) {
  const wedding = await getWedding(userId, id);
  if (wedding?.role !== "admin") return null;

  const connection = await connectDatabase();
  const { Membership, Invite } = weddingModels(connection);
  const { User } = authModels(connection);
  const weddingId = new Types.ObjectId(wedding.id);
  const [members, invitations] = await Promise.all([
    Membership.find({ weddingId, status: { $in: ["active", "suspended"] } })
      .select("userId role side status joinedAt removal").sort({ joinedAt: 1, _id: 1 }).lean(),
    Invite.find({ weddingId, emailNormalized: { $exists: true } }).select("emailNormalized intendedRole side status expiresAt createdAt")
      .sort({ createdAt: -1, _id: -1 }).lean(),
  ]);
  const users = await User.find({ _id: { $in: members.map(member => member.userId) } })
    .select("displayName emailNormalized").lean();
  const byId = new Map(users.map(user => [String(user._id), user]));
  const now = new Date();
  return {
    wedding,
    members: members.map(member => ({
      id: String(member._id),
      isCurrentUser: member.userId.equals(userId),
      removalId: member.removal?.requestId && member.removal.expiresAt && member.removal.expiresAt > now
        ? String(member.removal.requestId) : undefined,
      joinedAt: member.joinedAt,
      role: member.role,
      side: member.side,
      status: member.status,
      displayName: byId.get(String(member.userId))?.displayName ?? "Family member",
      email: byId.get(String(member.userId))?.emailNormalized,
    })),
    invitations: invitations.map(invite => ({
      id: String(invite._id),
      invitedAt: invite.createdAt,
      email: invite.emailNormalized,
      role: invite.intendedRole,
      side: invite.side,
      status: invite.status === "pending" && invite.expiresAt <= now ? "expired" as const : invite.status,
      expiresAt: invite.expiresAt,
    })),
  };
}

// Called under the wedding write lock. Replacements and failed deliveries count too.
async function checkDeliveryLimit(
  models: Models, weddingId: Types.ObjectId, emailNormalized: string, now: Date, session: ClientSession,
) {
  const recent = { weddingId, createdAt: { $gt: new Date(now.getTime() - deliveryWindowMs) } };
  for (const [filter, limit] of [[recent, 30], [{ ...recent, emailNormalized }, 5]] as const) {
    const oldest = await models.Invite.findOne(filter).sort({ createdAt: -1 }).skip(limit - 1)
      .select("createdAt").session(session).lean();
    if (oldest) {
      const retryAfter = Math.ceil((oldest.createdAt.getTime() + deliveryWindowMs - now.getTime()) / 1000);
      throw new InvitationError("throttled", "Invitation limit reached. Try again in a few minutes.", retryAfter);
    }
  }
}

async function checkSharedDeliveryLimit(models: Models, limit: number, session: ClientSession) {
  // Serialize reservations across weddings so the last slot can only be claimed once.
  await models.InvitationDeliveryLock.findByIdAndUpdate(sharedSenderLock, { $inc: { version: 1 } }, { session }).orFail();
  const now = Date.now();
  const oldest = await models.Invite.findOne({ createdAt: { $gt: new Date(now - sharedDeliveryWindowMs) } })
    .sort({ createdAt: -1 }).skip(limit - 1).select("createdAt").session(session).lean();
  if (oldest) {
    const retryAfter = Math.ceil((oldest.createdAt.getTime() + sharedDeliveryWindowMs - now) / 1000);
    throw new InvitationError("throttled", "The shared invitation email limit has been reached. Try again later.", retryAfter);
  }
}

async function prepareResend(
  models: Models, weddingId: Types.ObjectId, actorId: Types.ObjectId, inviteId: string, session: ClientSession,
) {
  if (!objectId.safeParse(inviteId).success) throw missing();
  const previous = await models.Invite.findOne({ weddingId, _id: inviteId }).session(session).lean();
  if (!previous) throw missing();
  if (previous.status !== "pending" && previous.status !== "deliveryFailed") {
    throw conflict("This invitation is already closed.");
  }
  const latest = await models.Invite.findOne({ weddingId, emailNormalized: previous.emailNormalized })
    .sort({ createdAt: -1, _id: -1 }).select("_id").session(session).lean();
  if (!latest?._id.equals(previous._id)) throw conflict("Use the most recent invitation for this email.");

  // Retire a live link in the same transaction as its replacement. Preserve expired and failed history.
  if (previous.status === "pending" && previous.expiresAt > new Date()) {
    await models.Invite.updateOne({ weddingId, _id: previous._id, status: "pending" }, { status: "revoked" }, { session });
    await auditInvite(models, previous, actorId, "membershipInvite.revoked", "admin", session);
  }
  return { email: previous.emailNormalized, intendedRole: previous.intendedRole, side: previous.side };
}

export async function issueInvitation(
  actorId: Types.ObjectId,
  id: string,
  source: z.infer<typeof invitationInput> | { resendId: string },
  deliver: (email: string, token: string, inviteId: string, details: InvitationDetails) => Promise<void>,
) {
  if (!objectId.safeParse(id).success) throw missing();
  const weddingId = new Types.ObjectId(id);
  const connection = await connectDatabase();
  const models = weddingModels(connection);
  const { User } = authModels(connection);
  const token = randomBytes(32).toString("base64url");
  const limit = sharedDeliveryLimit.parse(process.env.WEDDING_INVITE_DAILY_LIMIT ?? "100");
  try {
    await models.InvitationDeliveryLock.updateOne({ _id: sharedSenderLock }, { $setOnInsert: { version: 0 } }, { upsert: true });
  } catch (error) {
    // A concurrent request may initialize the singleton before this upsert completes.
    if (!(typeof error === "object" && error && "code" in error && error.code === 11000)) throw error;
  }

  const { invite, details } = await connection.transaction(async session => {
    await lockAdmin(models, weddingId, actorId, session);
    const input = "resendId" in source
      ? await prepareResend(models, weddingId, actorId, source.resendId, session)
      : source;
    const wedding = await models.Wedding.findById(weddingId).select("title primaryDateAt timeZone").session(session).lean();
    const inviter = await User.findOne({ _id: actorId, status: "active" }).select("displayName").session(session).lean();
    if (!wedding || !inviter) throw missing();
    const user = await User.findOne({ emailNormalized: input.email }).select("_id").session(session).lean();
    if (user && await models.Membership.exists({ weddingId, userId: user._id }).session(session)) {
      throw conflict("This person already has a membership for this wedding.");
    }
    const now = new Date();
    const pending = { weddingId, status: "pending", expiresAt: { $gt: now } } as const;
    if (await models.Invite.exists({ ...pending, emailNormalized: input.email }).session(session)) {
      throw conflict("A pending invitation already exists for this email.");
    }
    if (input.intendedRole === "admin") {
      await ensureAdminSlot(models, weddingId, input.side, session);
      if (await models.Invite.exists({ ...pending, intendedRole: "admin", side: input.side }).session(session)) {
        throw conflict("A pending invitation already exists for this admin slot.");
      }
    }

    await checkDeliveryLimit(models, weddingId, input.email, now, session);
    await checkSharedDeliveryLimit(models, limit, session);
    const [created] = await models.Invite.create([{
      weddingId, emailNormalized: input.email, intendedRole: input.intendedRole, side: input.side,
      tokenDigest: tokenDigest(token), invitedBy: actorId, status: "pending",
      expiresAt: new Date(now.getTime() + inviteLifetimeMs),
    }], { session });
    await auditInvite(models, created, actorId, "resendId" in source ? "membershipInvite.resent" : "membershipInvite.issued", "admin", session);
    return {
      invite: created,
      details: invitationDetails(wedding, inviter.displayName, input),
    };
  });

  try {
    await deliver(invite.emailNormalized, token, String(invite._id), details);
  } catch {
    await models.Invite.updateOne({ _id: invite._id, weddingId, status: "pending" }, { status: "deliveryFailed" });
    throw new InvitationError("unavailable", "resendId" in source
      ? "Delivery failed. The old link is inactive. Retry from the latest invitation."
      : "The invitation email could not be sent. Try again.");
  }
  return { id: String(invite._id), expiresAt: invite.expiresAt };
}

export async function revokeInvitation(actorId: Types.ObjectId, id: string, invitationId: string) {
  if (!objectId.safeParse(id).success || !objectId.safeParse(invitationId).success) throw missing();
  const weddingId = new Types.ObjectId(id);
  const connection = await connectDatabase();
  const models = weddingModels(connection);
  await connection.transaction(async session => {
    await lockAdmin(models, weddingId, actorId, session);
    const invite = await models.Invite.findOne({ _id: invitationId, weddingId }).session(session).lean();
    if (!invite) throw missing();
    if (invite.status === "revoked") return;
    if (invite.status !== "pending" || invite.expiresAt <= new Date()) {
      throw conflict("Only pending invitations can be revoked.");
    }
    await models.Invite.updateOne({ _id: invite._id, weddingId, status: "pending" }, { status: "revoked" }, { session });
    await auditInvite(models, invite, actorId, "membershipInvite.revoked", "admin", session);
  });
}

function invitationDetails(
  wedding: { title: string; timeZone: string; primaryDateAt: Date },
  inviter: string,
  invite: { intendedRole: string; side: "bride" | "groom" | "both" },
): InvitationDetails {
  return {
    title: wedding.title,
    date: new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: wedding.timeZone }).format(wedding.primaryDateAt),
    inviter,
    role: invite.intendedRole === "admin" ? "Administrator" : "Family Organizer",
    side: { bride: "Bride’s family", groom: "Groom’s family", both: "Both families" }[invite.side],
  };
}

export async function previewInvitation(token: string, viewer?: Types.ObjectId) {
  const connection = await connectDatabase();
  const { Invite, Wedding, Membership } = weddingModels(connection);
  const { User } = authModels(connection);
  const invite = await Invite.findOne({ tokenDigest: tokenDigest(token) }).lean();
  const closed = { mode: "unavailable" } as const;
  if (!invite || invite.status === "deliveryFailed") return closed;
  const wedding = await Wedding.findOne({
    _id: invite.weddingId, deletedAt: null, status: { $in: ["planning", "active", "completed"] },
  }).select("title primaryDateAt timeZone").lean();
  if (!wedding) return closed;
  if (invite.status === "revoked") return { mode: "revoked" } as const;
  if (invite.status === "pending" && invite.expiresAt <= new Date()) return { mode: "expired" } as const;

  if (invite.status === "accepted") {
    const recipient = viewer && await User.exists({
      _id: viewer, status: "active", emailNormalized: invite.emailNormalized,
    });
    const member = recipient && await Membership.exists({ weddingId: wedding._id, userId: viewer, status: "active" });
    return { mode: "accepted", weddingId: member ? String(wedding._id) : undefined } as const;
  }
  if (invite.status !== "pending") return closed;
  const account = await User.findOne({ emailNormalized: invite.emailNormalized }).select("status").lean();
  if (account && account.status !== "active") return closed;
  if (viewer && !account?._id.equals(viewer)) return { mode: "mismatch" } as const;
  const inviter = await User.findById(invite.invitedBy).select("displayName").lean();
  return {
    mode: viewer ? "signedIn" : account ? "existing" : "new",
    email: invite.emailNormalized,
    ...invitationDetails(wedding, inviter?.displayName ?? "A wedding admin", invite),
  } as const;
}

export type InvitationPreview = Awaited<ReturnType<typeof previewInvitation>>;

export async function joinWithCredentials(input: z.infer<typeof credentialsInput>, sourceIp?: string) {
  const preview = await previewInvitation(input.token);
  if (!("email" in preview) || preview.email !== input.email) throw unavailable();
  if ((preview.mode === "new") !== Boolean(input.displayName)) {
    throw conflict("Account details have changed. Reload the invitation to continue.");
  }
  try {
    return await signInWithInvitation(
      { email: input.email, password: input.password, createIfMissing: preview.mode === "new" },
      { displayName: input.displayName, sourceIp },
      (userId, session) => grantMembership(new Types.ObjectId(userId), input.token, session),
    );
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === 11000) {
      throw conflict("Account details have changed. Reload the invitation to continue.");
    }
    throw error;
  }
}

export async function acceptInvitation(userId: Types.ObjectId, token: string) {
  const connection = await connectDatabase();
  return connection.transaction(session => grantMembership(userId, token, session));
}

async function grantMembership(userId: Types.ObjectId, token: string, session: ClientSession) {
  const connection = await connectDatabase();
  const models = weddingModels(connection);
  const { User } = authModels(connection);
  // Serialize joining another wedding with last-membership account cleanup.
  const user = await User.findOneAndUpdate({ _id: userId, status: "active" }, { $inc: { __v: 1 } },
    { session, timestamps: false }).select("emailNormalized").lean();
  if (!user) throw unavailable();
  const invite = await models.Invite.findOne({ emailNormalized: user.emailNormalized, tokenDigest: tokenDigest(token) })
    .session(session).lean();
  if (!invite || invite.status !== "pending" || invite.expiresAt <= new Date()) throw unavailable();
  const { weddingId } = invite;
  if (!await lockWedding(models, weddingId, session)) throw unavailable();
  if (await models.Membership.exists({ weddingId, userId }).session(session)) {
    throw conflict("You already have a membership for this wedding.");
  }
  if (invite.intendedRole === "admin") await ensureAdminSlot(models, weddingId, invite.side, session);

  const acceptedAt = new Date();
  const consumed = await models.Invite.updateOne({
    _id: invite._id, weddingId, status: "pending", expiresAt: { $gt: acceptedAt },
  }, { status: "accepted", acceptedAt }, { session });
  if (!consumed.matchedCount) throw unavailable();
  await models.Membership.create([{
    userId, weddingId, role: invite.intendedRole, side: invite.side, status: "active",
    permissions: invite.intendedRole === "organizer" ? ["wedding:read"] : [],
    joinedAt: acceptedAt,
  }], { session });
  await auditInvite(models, invite, userId, "membershipInvite.accepted", invite.intendedRole, session);
  return String(weddingId);
}

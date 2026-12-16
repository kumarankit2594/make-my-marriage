import "server-only";
import { Schema, type Connection, type InferSchemaType, type Model } from "mongoose";

const weddingSchema = new Schema({
  title: { type: String, required: true },
  couple: {
    brideName: { type: String, required: true },
    groomName: { type: String, required: true },
  },
  primaryDateAt: { type: Date, required: true },
  timeZone: { type: String, required: true },
  status: { type: String, enum: ["planning", "active", "completed", "archived", "deletionPending"], required: true },
  deletedAt: Date,
  version: { type: Number, default: 1 },
  membershipVersion: { type: Number, default: 0 },
  createdBy: { type: Schema.Types.ObjectId, required: true },
  setupRequestId: { type: String, required: true },
  setupRequestDigest: { type: String, required: true },
}, { collection: "weddings", timestamps: true });
weddingSchema.index({ createdBy: 1, setupRequestId: 1 }, { unique: true });

const membershipSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  role: { type: String, enum: ["admin", "organizer"], required: true },
  side: { type: String, enum: ["bride", "groom", "both"], required: true },
  status: { type: String, enum: ["invited", "active", "suspended", "removed"], required: true },
  permissions: { type: [String], default: [] },
  joinedAt: { type: Date, required: true },
  removal: {
    requestId: Schema.Types.ObjectId,
    requesterMembershipId: Schema.Types.ObjectId,
    expiresAt: Date,
  },
  version: { type: Number, default: 1 },
}, { collection: "weddingMemberships", timestamps: true });
membershipSchema.index({ weddingId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1, status: 1 });

const membershipInviteSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, required: true },
  emailNormalized: { type: String, required: true },
  intendedRole: { type: String, enum: ["admin", "organizer"], required: true },
  side: { type: String, enum: ["bride", "groom", "both"], required: true },
  tokenDigest: { type: String, required: true, unique: true },
  invitedBy: { type: Schema.Types.ObjectId, required: true },
  status: { type: String, enum: ["pending", "accepted", "revoked", "deliveryFailed"], required: true },
  expiresAt: { type: Date, required: true },
  acceptedAt: Date,
}, { collection: "membershipInvites", timestamps: true });
membershipInviteSchema.index({ weddingId: 1, createdAt: -1 });
membershipInviteSchema.index({ weddingId: 1, status: 1, expiresAt: 1 });
membershipInviteSchema.index({ createdAt: -1 });

const invitationDeliveryLockSchema = new Schema({
  _id: { type: String, required: true },
  version: { type: Number, required: true },
}, { collection: "invitationDeliveryLocks" });

const auditLogSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, required: true },
  actorType: { type: String, enum: ["user", "guest", "system"], required: true },
  actorId: Schema.Types.ObjectId,
  actorRole: String,
  action: { type: String, required: true },
  entityType: { type: String, required: true },
  entityId: { type: Schema.Types.ObjectId, required: true },
  occurredAt: { type: Date, required: true },
  requestId: String,
  changesSummary: { changedFields: { type: [String], required: true } },
  metadataSafe: {
    initialAdminMembershipId: Schema.Types.ObjectId,
    initialAdminSide: { type: String, enum: ["bride", "groom"] },
    statusTransition: {
      from: String,
      to: String,
    },
  },
}, { collection: "auditLogs" });
auditLogSchema.index({ weddingId: 1, occurredAt: -1 });
auditLogSchema.index({ weddingId: 1, entityType: 1, entityId: 1, occurredAt: -1 });

export function weddingModels(connection: Connection) {
  return {
    Wedding: (connection.models.Wedding ?? connection.model("Wedding", weddingSchema)) as Model<InferSchemaType<typeof weddingSchema>>,
    Membership: (connection.models.Membership ?? connection.model("Membership", membershipSchema)) as Model<InferSchemaType<typeof membershipSchema>>,
    Invite: (connection.models.MembershipInvite ?? connection.model("MembershipInvite", membershipInviteSchema)) as Model<InferSchemaType<typeof membershipInviteSchema>>,
    InvitationDeliveryLock: (connection.models.InvitationDeliveryLock ?? connection.model("InvitationDeliveryLock", invitationDeliveryLockSchema)) as Model<InferSchemaType<typeof invitationDeliveryLockSchema>>,
    AuditLog: (connection.models.AuditLog ?? connection.model("AuditLog", auditLogSchema)) as Model<InferSchemaType<typeof auditLogSchema>>,
  };
}

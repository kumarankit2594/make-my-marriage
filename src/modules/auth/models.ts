import "server-only";
import { Schema, type Connection, type InferSchemaType, type Model } from "mongoose";

const userSchema = new Schema({
  emailNormalized: { type: String, required: true, unique: true },
  displayName: { type: String, required: true },
  passwordHash: { type: String, required: true, select: false },
  status: { type: String, enum: ["active", "disabled", "pendingVerification"], required: true },
  canCreateWedding: { type: Boolean, default: false },
}, { collection: "users", timestamps: true });

const sessionSchema = new Schema({
  tokenHash: { type: String, required: true, unique: true },
  principalType: { type: String, enum: ["user"], required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  revokedAt: { type: Date, default: null },
}, { collection: "sessions", timestamps: { createdAt: true, updatedAt: false } });

const loginAttemptSchema = new Schema({
  _id: { type: String, required: true },
  attempts: { type: Number, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { collection: "loginAttempts" });

export function authModels(connection: Connection) {
  return {
    User: (connection.models.User ?? connection.model("User", userSchema)) as Model<InferSchemaType<typeof userSchema>>,
    Session: (connection.models.Session ?? connection.model("Session", sessionSchema)) as Model<InferSchemaType<typeof sessionSchema>>,
    LoginAttempt: (connection.models.LoginAttempt ?? connection.model("LoginAttempt", loginAttemptSchema)) as Model<InferSchemaType<typeof loginAttemptSchema>>,
  };
}

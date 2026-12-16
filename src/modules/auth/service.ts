import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { argon2id, hash, verify } from "argon2";
import type { ClientSession } from "mongoose";
import { z } from "zod";
import { connectDatabase } from "@/server/database/connection";
import { authModels } from "./models";

export const sessionCookie = "mmm_session";
const sessionLifetimeMs = 8 * 60 * 60 * 1_000;
const attemptWindowMs = 15 * 60 * 1_000;
const sourceAttemptLimit = 60;
const accountAttemptLimit = 10;
const passwordOptions = { type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
const tokenFormat = /^[A-Za-z0-9_-]{43}$/;
let dummyHash: Promise<string> | undefined;

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const newPassword = z.string().min(12).max(128);
export const loginInput = z.strictObject({
  email,
  password: z.string().min(1).max(128),
  createIfMissing: z.boolean().optional(),
});
export const bootstrapInput = z.strictObject({
  email,
  password: newPassword,
  displayName: z.string().trim().min(1).max(120),
});

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

function isDuplicateKey(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

async function createFamilyAccount(input: z.infer<typeof bootstrapInput>, canCreateWedding: boolean, session?: ClientSession) {
  const { User } = authModels(await connectDatabase());
  return new User({
    emailNormalized: input.email,
    displayName: input.displayName,
    passwordHash: await hash(input.password, passwordOptions),
    status: "active",
    canCreateWedding,
  }).save({ session });
}

export async function provisionWeddingCreator(input: z.infer<typeof bootstrapInput>) {
  await createFamilyAccount(input, true);
}

async function countAttempts(bucket: string, windowStart: number) {
  const { LoginAttempt } = authModels(await connectDatabase());
  const filter = { _id: `${windowStart}:${bucket}` };
  const update = {
    $inc: { attempts: 1 },
    $setOnInsert: { expiresAt: new Date(windowStart + attemptWindowMs) },
  };
  try {
    const record = await LoginAttempt.findOneAndUpdate(filter, update, {
      upsert: true,
      returnDocument: "after",
    }).lean().orFail();
    return record.attempts;
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const record = await LoginAttempt.findOneAndUpdate(filter, update, {
      returnDocument: "after",
    }).lean().orFail();
    return record.attempts;
  }
}

export async function invitationRetryAfter(kind: "access" | "send", identity: string) {
  const windowStart = Math.floor(Date.now() / attemptWindowMs) * attemptWindowMs;
  const attempts = await countAttempts(`invitation:${kind}:${digest(identity)}`, windowStart);
  if (attempts <= (kind === "send" ? 60 : 120)) return 0;
  return Math.max(1, Math.ceil((windowStart + attemptWindowMs - Date.now()) / 1000));
}

type SignInInput = z.infer<typeof loginInput>;

async function signInRejection(input: SignInInput, sourceIp?: string) {
  if (input.createIfMissing && !newPassword.safeParse(input.password).success) {
    return { status: "passwordTooShort" } as const;
  }

  const windowStart = Math.floor(Date.now() / attemptWindowMs) * attemptWindowMs;
  if ((sourceIp && await countAttempts(`source:${digest(sourceIp)}`, windowStart) > sourceAttemptLimit) ||
      await countAttempts(digest(input.email), windowStart) > accountAttemptLimit) {
    const retryAfter = Math.max(1, Math.ceil((windowStart + attemptWindowMs - Date.now()) / 1_000));
    return { status: "throttled", retryAfter } as const;
  }
}

export async function signIn(input: SignInInput, { previousToken, sourceIp }: {
  previousToken?: string;
  sourceIp?: string;
} = {}) {
  const rejection = await signInRejection(input, sourceIp);
  if (rejection) return rejection;
  return authenticateCredentials(input, { previousToken });
}

export async function signInWithInvitation(
  input: SignInInput,
  { displayName, sourceIp }: { displayName?: string; sourceIp?: string },
  grantAccess: (userId: string, session: ClientSession) => Promise<string>,
) {
  // Charge the HTTP attempt once, before MongoDB can retry the transaction.
  const rejection = await signInRejection(input, sourceIp);
  if (rejection) return rejection;
  const connection = await connectDatabase();
  return connection.transaction(async session => {
    const result = await authenticateCredentials(input, { invitation: { session, displayName } });
    if (result.status !== "authenticated") return result;
    return { ...result, weddingId: await grantAccess(result.user.id, session) };
  });
}

async function authenticateCredentials(input: SignInInput, { previousToken, invitation }: {
  previousToken?: string;
  invitation?: { session: ClientSession; displayName?: string };
}) {
  const { User, Session } = authModels(await connectDatabase());
  const session = invitation?.session;
  const findUser = () => User.findOne({ emailNormalized: input.email }).select("+passwordHash").session(session ?? null).lean();
  let user = await findUser();
  if (!user && input.createIfMissing) {
    try {
      user = (await createFamilyAccount({
        email: input.email,
        displayName: invitation?.displayName ?? input.email.split("@")[0].slice(0, 120),
        password: input.password,
      }, !invitation, session)).toObject();
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      if (session) throw error;
      // Another request created the account. Authenticate against its saved password.
      user = await findUser();
    }
  }

  const activeUser = user?.status === "active" ? user : null;
  const verifier = activeUser?.passwordHash ?? await (dummyHash ??= hash(randomBytes(32), passwordOptions));
  if (!await verify(verifier, input.password) || !activeUser) {
    return { status: "invalid" } as const;
  }

  await revokeSession(previousToken);
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionLifetimeMs);
  const login = await new Session({
    tokenHash: digest(token), userId: activeUser._id, principalType: "user", expiresAt,
  }).save({ session });
  // An invitation-only account can disappear while its password is being verified.
  if (!session && !activeUser.canCreateWedding && !await User.exists({ _id: activeUser._id, status: "active" })) {
    await Session.deleteOne({ _id: login._id });
    return { status: "invalid" } as const;
  }
  return {
    status: "authenticated",
    token,
    expiresAt,
    user: { id: String(activeUser._id), displayName: activeUser.displayName },
  } as const;
}

export async function readSession(token?: string) {
  if (!token || !tokenFormat.test(token)) return null;
  const { Session, User } = authModels(await connectDatabase());
  const session = await Session.findOne({
    tokenHash: digest(token), principalType: "user", revokedAt: null, expiresAt: { $gt: new Date() },
  }).lean();
  if (!session) return null;

  return User.findOne({ _id: session.userId, status: "active" })
    .select("_id displayName canCreateWedding").lean();
}

export async function revokeSession(token?: string) {
  if (!token || !tokenFormat.test(token)) return;
  const { Session } = authModels(await connectDatabase());
  await Session.updateOne({ tokenHash: digest(token), revokedAt: null }, { revokedAt: new Date() });
}

export function csrfToken(token: string) {
  return createHmac("sha256", token).update("make-my-marriage:csrf").digest("base64url");
}

export function validCsrfToken(token: string, submitted: string | null) {
  return submitted !== null && tokenFormat.test(submitted) &&
    timingSafeEqual(Buffer.from(csrfToken(token)), Buffer.from(submitted));
}

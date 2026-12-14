import { createHash, randomUUID } from "node:crypto";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { authModels } from "@/modules/auth/models";
import { bootstrapInput, csrfToken, loginInput, provisionWeddingCreator, readSession, revokeSession, signIn, validCsrfToken } from "@/modules/auth/service";
import { weddingModels } from "@/modules/weddings/models";
import { createWedding, deleteWedding, getWedding, listWeddings, updateWedding, weddingIfMatch, weddingInput, WeddingSetupConflict, weddingUpdateInput } from "@/modules/weddings/service";
import { readDatabaseConfig } from "@/server/database/config";
import { connectDatabase } from "@/server/database/connection";
import { prepareDatabase } from "@/server/database/indexes";
import { trustedClientIp } from "@/server/request-source";

vi.mock("server-only", () => ({}));

describe("Database configuration", () => {
  it("requires a separate database name and does not include credentials in errors", () => {
    const environment = { MONGODB_URI: "mongodb://user:synthetic-secret@localhost/application" };
    expect(() => readDatabaseConfig(environment)).toThrow(/^Missing or invalid database configuration: MONGODB_DB_NAME$/);
    expect(readDatabaseConfig({ ...environment, MONGODB_DB_NAME: "isolated_test" }).dbName).toBe("isolated_test");
  });
});

it("uses only a valid client address supplied by the Vercel runtime", () => {
  const headers = new Headers({
    "x-forwarded-for": "192.0.2.7",
    "x-vercel-forwarded-for": "2001:db8:0:0:0:0:0:1",
  });
  try {
    vi.stubEnv("VERCEL", undefined);
    expect(trustedClientIp(headers)).toBeUndefined();
    vi.stubEnv("VERCEL", "1");
    expect(trustedClientIp(headers)).toBe("2001:db8::1");
    headers.set("x-vercel-forwarded-for", "192.0.2.1, 192.0.2.2");
    expect(() => trustedClientIp(headers)).toThrow(/client address is unavailable/);
  } finally {
    vi.unstubAllEnvs();
  }
});

describe("Family workspace", () => {
  let replicaSet: MongoMemoryReplSet | undefined;
  let connection: Awaited<ReturnType<typeof connectDatabase>> | undefined;
  const creator = { email: "creator@example.test", displayName: "Synthetic Creator", password: "synthetic-pass-1" };
  const other = { email: "other@example.test", displayName: "Synthetic Other", password: "synthetic-pass-2" };

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({
      binary: { version: "8.0.24" },
      replSet: { count: 1, ip: "127.0.0.1" },
    });
    vi.stubEnv("MONGODB_URI", replicaSet.getUri("unused_database"));
    vi.stubEnv("MONGODB_DB_NAME", "isolated_workspace_test");
    const [first, second] = await Promise.all([connectDatabase(), connectDatabase()]);
    connection = first;
    expect(first).toBe(second);
    expect(first.name).toBe("isolated_workspace_test");
    await prepareDatabase();
    await provisionWeddingCreator(bootstrapInput.parse(creator));
    await provisionWeddingCreator(bootstrapInput.parse(other));
  });

  afterAll(async () => {
    await connection?.destroy();
    await replicaSet?.stop();
    vi.unstubAllEnvs();
  });

  async function authenticate(account: typeof creator) {
    const result = await signIn({ email: account.email, password: account.password });
    if (result.status !== "authenticated") throw new Error("Synthetic login failed.");
    const user = await readSession(result.token);
    if (!user) throw new Error("Synthetic session was unavailable.");
    return { ...result, actor: user };
  }

  it("creates one wedding and initial membership and keeps it private across accounts", async () => {
    const { actor, token } = await authenticate(creator);
    const { actor: outsider, token: otherToken } = await authenticate(other);
    const input = weddingInput.parse({
      title: "Sample wedding", brideName: "Sample Bride", groomName: "Sample Groom",
      primaryDate: "2027-02-21", side: "bride",
    });
    const requestId = randomUUID();
    const ids = await Promise.all([createWedding(actor, input, requestId), createWedding(actor, input, requestId)]);
    expect(ids[0]).toBeTruthy();
    expect(ids[0]).toBe(ids[1]);
    await expect(createWedding(actor, { ...input, title: "Changed title" }, requestId)).rejects.toBeInstanceOf(WeddingSetupConflict);
    const id = ids[0]!;

    expect(await listWeddings(actor._id)).toHaveLength(1);
    expect(await getWedding(actor._id, id)).toMatchObject({
      title: input.title, side: "bride", role: "admin",
      primaryDateAt: new Date("2027-02-20T18:30:00Z"),
    });
    expect(await getWedding(outsider._id, id)).toBeNull();
    expect(await listWeddings(outsider._id)).toEqual([]);
    expect(await createWedding({ _id: outsider._id, canCreateWedding: false }, input, requestId)).toBeNull();
    expect(validCsrfToken(token, csrfToken(token))).toBe(true);
    expect(validCsrfToken(token, csrfToken(otherToken))).toBe(false);

    await revokeSession(token);
    expect(await readSession(token)).toBeNull();
    const { actor: returningCreator } = await authenticate(creator);
    expect(await getWedding(returningCreator._id, id)).toMatchObject({ id });

    const { Membership, AuditLog } = weddingModels(await connectDatabase());
    const membership = await Membership.findOne({ weddingId: id, userId: actor._id }).lean().orFail();
    const events = await AuditLog.find({ weddingId: id }).lean();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      actorId: actor._id, actorRole: "admin", action: "wedding.created", requestId,
      metadataSafe: { initialAdminMembershipId: membership._id, initialAdminSide: "bride" },
    });
    await Membership.updateOne({ userId: actor._id }, { status: "suspended" });
    expect(await getWedding(returningCreator._id, id)).toBeNull();
  });

  it("lets a sole admin delete exactly one duplicate and rejects unauthorized actors", async () => {
    const { actor } = await authenticate(creator);
    const { actor: otherActor } = await authenticate(other);
    const input = weddingInput.parse({
      title: "Duplicate wedding", brideName: "Synthetic Bride", groomName: "Synthetic Groom",
      primaryDate: "2027-06-21", side: "bride",
    });
    const keep = (await createWedding(actor, input, randomUUID()))!;
    const remove = (await createWedding(actor, input, randomUUID()))!;
    const { Membership, Wedding, AuditLog } = weddingModels(await connectDatabase());

    expect(await deleteWedding(otherActor._id, remove)).toBe(false);
    const member = await Membership.create({
      weddingId: remove, userId: otherActor._id, role: "organizer",
      side: "groom", status: "active", permissions: ["wedding:read"], joinedAt: new Date(),
    });
    expect(await getWedding(otherActor._id, remove)).toMatchObject({ id: remove });
    expect(await deleteWedding(otherActor._id, remove)).toBe(false);

    const auditWrite = vi.spyOn(AuditLog, "create").mockRejectedValueOnce(new Error("Synthetic audit write failure"));
    try {
      await expect(deleteWedding(actor._id, remove)).rejects.toThrow("Synthetic audit write failure");
    } finally {
      auditWrite.mockRestore();
    }
    expect(await getWedding(actor._id, remove)).toMatchObject({ id: remove });

    expect(await Promise.all([deleteWedding(actor._id, remove), deleteWedding(actor._id, remove)]))
      .toEqual([true, true]);
    expect(await getWedding(actor._id, remove)).toBeNull();
    expect(await getWedding(otherActor._id, remove)).toBeNull();
    expect((await listWeddings(actor._id)).map(wedding => wedding.id)).toContain(keep);
    expect((await listWeddings(actor._id)).map(wedding => wedding.id)).not.toContain(remove);
    expect(await Wedding.findById(remove).lean()).toMatchObject({
      status: "deletionPending", deletedAt: expect.any(Date),
    });
    expect(await Membership.exists({ _id: member._id })).toBeTruthy();
    const audits = await AuditLog.find({ weddingId: remove, action: "wedding.deleted" }).lean();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actorId: actor._id,
      metadataSafe: { statusTransition: { from: "planning", to: "deletionPending" } },
    });
  });

  it("lets a non-creator admin delete but rejects a suspended admin", async () => {
    const { actor } = await authenticate(creator);
    const { actor: otherActor } = await authenticate(other);
    const id = (await createWedding(actor, weddingInput.parse({
      title: "Shared wedding", brideName: "Synthetic Bride", groomName: "Synthetic Groom",
      primaryDate: "2027-07-21", side: "bride",
    }), randomUUID()))!;
    const { AuditLog, Membership, Wedding } = weddingModels(await connectDatabase());
    await Wedding.updateOne({ _id: id }, { status: "archived" });
    const counterpart = await Membership.create({
      weddingId: id, userId: otherActor._id, role: "admin",
      side: "groom", status: "suspended", joinedAt: new Date(),
    });
    expect(await deleteWedding(otherActor._id, id)).toBe(false);
    await Membership.updateOne({ _id: counterpart._id }, { status: "active" });
    expect(await deleteWedding(otherActor._id, id)).toBe(true);
    expect(await getWedding(actor._id, id)).toBeNull();
    expect(await AuditLog.findOne({ weddingId: id, action: "wedding.deleted" }).lean()).toMatchObject({
      actorId: otherActor._id,
      metadataSafe: { statusTransition: { from: "archived", to: "deletionPending" } },
    });
  });

  it("rolls back the wedding and membership if the audit write fails", async () => {
    const { actor } = await authenticate(other);
    const input = weddingInput.parse({
      title: "Wedding with failed audit", brideName: "Sample Bride", groomName: "Sample Groom",
      primaryDate: "2027-02-22", side: "groom",
    });
    const requestId = randomUUID();
    const { Wedding, Membership, AuditLog } = weddingModels(await connectDatabase());
    const membershipCount = await Membership.countDocuments({ userId: actor._id });
    const auditWrite = vi.spyOn(AuditLog, "create").mockRejectedValueOnce(new Error("Synthetic audit write failure"));
    try {
      await expect(createWedding(actor, input, requestId)).rejects.toThrow("Synthetic audit write failure");
    } finally {
      auditWrite.mockRestore();
    }
    expect(await Wedding.countDocuments({ createdBy: actor._id, setupRequestId: requestId })).toBe(0);
    expect(await Membership.countDocuments({ userId: actor._id })).toBe(membershipCount);
  });

  it("validates wedding edits and strong version tags", () => {
    expect(weddingUpdateInput.safeParse({}).success).toBe(false);
    expect(weddingUpdateInput.safeParse({ couple: {} }).success).toBe(false);
    expect(weddingUpdateInput.safeParse({ couple: { brideName: "" } }).success).toBe(false);
    expect(weddingUpdateInput.safeParse({ title: "Updated", timeZone: "UTC" }).success).toBe(false);
    expect(weddingUpdateInput.safeParse({ primaryDateAt: "2027-02-30T18:30:00Z" }).success).toBe(false);
    expect(weddingIfMatch.parse('"v2"')).toBe(2);
    for (const tag of ['W/"v2"', '"v0"', '"v2", "v3"', "*"]) {
      expect(weddingIfMatch.safeParse(tag).success).toBe(false);
    }
  });

  it("updates the same wedding for either admin and protects it from stale, unauthorized, archived and deleted edits", async () => {
    const { actor } = await authenticate(creator);
    const { actor: counterpart } = await authenticate(other);
    const id = (await createWedding(actor, weddingInput.parse({
      title: "Original wedding", brideName: "Original Bride", groomName: "Original Groom",
      primaryDate: "2027-08-21", side: "bride",
    }), randomUUID()))!;
    const { AuditLog, Membership, Wedding } = weddingModels(await connectDatabase());
    const changes = weddingUpdateInput.parse({
      title: "Updated wedding",
      couple: { brideName: "Updated Bride" },
      primaryDateAt: "2027-08-22T18:30:00.000Z",
    });

    expect(await updateWedding(counterpart._id, id, 1, changes)).toEqual({ status: "notFound" });
    const membership = await Membership.create({
      weddingId: id, userId: counterpart._id, role: "organizer", side: "groom",
      status: "active", permissions: ["wedding:read"], joinedAt: new Date(),
    });
    expect(await updateWedding(counterpart._id, id, 1, changes)).toEqual({ status: "notFound" });
    await Membership.updateOne({ _id: membership._id }, { role: "admin" });

    const auditWrite = vi.spyOn(AuditLog, "create").mockRejectedValueOnce(new Error("Synthetic edit audit failure"));
    try {
      await expect(updateWedding(counterpart._id, id, 1, changes)).rejects.toThrow("Synthetic edit audit failure");
    } finally {
      auditWrite.mockRestore();
    }
    expect(await getWedding(actor._id, id)).toMatchObject({ title: "Original wedding", version: 1 });

    expect(await updateWedding(counterpart._id, id, 1, changes)).toEqual({ status: "saved", version: 2 });
    expect(await updateWedding(actor._id, id, 1, { title: "Stale wedding" })).toEqual({ status: "stale" });
    expect(await updateWedding(actor._id, id, 2, changes)).toEqual({ status: "saved", version: 2 });
    expect(await getWedding(actor._id, id)).toMatchObject({
      id, title: "Updated wedding", version: 2, timeZone: "Asia/Kolkata",
      couple: { brideName: "Updated Bride", groomName: "Original Groom" },
      primaryDateAt: new Date("2027-08-22T18:30:00.000Z"),
    });
    expect(await listWeddings(actor._id)).toContainEqual(expect.objectContaining({ id, title: "Updated wedding" }));
    const [audit, ...otherAudits] = await AuditLog.find({ weddingId: id, action: "wedding.updated" }).lean();
    expect(otherAudits).toHaveLength(0);
    expect(audit).toMatchObject({
      actorId: counterpart._id,
      changesSummary: { changedFields: ["title", "couple.brideName", "primaryDateAt"] },
    });

    const edits = await Promise.all([
      updateWedding(actor._id, id, 2, { couple: { groomName: "First correction" } }),
      updateWedding(counterpart._id, id, 2, { couple: { groomName: "Second correction" } }),
    ]);
    expect(edits.map(edit => edit.status).sort()).toEqual(["saved", "stale"]);

    await Wedding.updateOne({ _id: id }, { status: "archived" });
    expect(await updateWedding(actor._id, id, 3, changes)).toEqual({ status: "archived" });
    expect(await deleteWedding(actor._id, id)).toBe(true);
    expect(await updateWedding(actor._id, id, 4, changes)).toEqual({ status: "notFound" });
  });

  it("stores hashed session tokens and rejects expired sessions immediately", async () => {
    const { actor, token } = await authenticate(other);
    const { Session } = authModels(await connectDatabase());
    const records = await Session.find({ userId: actor._id }).lean();
    expect(records.length).toBeGreaterThan(0);
    expect(records.every(record => /^[a-f0-9]{64}$/.test(record.tokenHash))).toBe(true);
    expect(records.every(record => record.tokenHash !== token)).toBe(true);
    await Session.updateMany({ userId: actor._id }, { expiresAt: new Date(0) });
    expect(await readSession(token)).toBeNull();
  });

  it("creates a separate account and session for a first-time sign-in", async () => {
    const input = { email: " New.Organizer@Example.Test ", password: "synthetic-new-password", createIfMissing: true };
    const first = await signIn(loginInput.parse(input));
    expect(first.status).toBe("authenticated");
    if (first.status !== "authenticated") return;

    const { User } = authModels(await connectDatabase());
    const account = await User.findOne({ emailNormalized: "new.organizer@example.test" }).select("+passwordHash").lean().orFail();
    expect(account.passwordHash).toMatch(/^\$argon2id\$/);
    expect(account.passwordHash).not.toBe(input.password);
    const user = await readSession(first.token);
    expect(user).toMatchObject({ canCreateWedding: true });
    expect(await listWeddings(account._id)).toEqual([]);

    expect(await signIn(loginInput.parse({ ...input, password: "different-password" }))).toEqual({ status: "invalid" });
    expect(await signIn(loginInput.parse(input))).toMatchObject({ status: "authenticated", user: first.user });
    await User.updateOne({ _id: account._id }, { status: "disabled" });
    expect(await signIn(loginInput.parse(input))).toEqual({ status: "invalid" });
    expect(await User.countDocuments({ emailNormalized: account.emailNormalized })).toBe(1);
  });

  it("rejects short new passwords and creates one account from competing first sign-ins", async () => {
    const email = "concurrent@example.test";
    const { User } = authModels(await connectDatabase());
    expect(await signIn({ email, password: "short", createIfMissing: true })).toEqual({ status: "passwordTooShort" });
    expect(await signIn({ email: creator.email, password: "short", createIfMissing: true })).toEqual({ status: "passwordTooShort" });
    expect(await User.countDocuments({ emailNormalized: email })).toBe(0);

    const attempts = ["synthetic-password-one", "synthetic-password-two"].map(password =>
      signIn({ email, password, createIfMissing: true }),
    );
    const results = await Promise.all(attempts);
    expect(results.map(result => result.status).sort()).toEqual(["authenticated", "invalid"]);
    expect(await User.countDocuments({ emailNormalized: email })).toBe(1);
  });

  it("throttles repeated invalid attempts for the same account", async () => {
    const input = { email: "unknown@example.test", password: "incorrect" };
    for (let index = 0; index < 10; index += 1) {
      expect(await signIn(input)).toEqual({ status: "invalid" });
    }
    expect(await signIn(input)).toMatchObject({ status: "throttled", retryAfter: expect.any(Number) });
  });

  it("throttles a saturated source while another source can sign in", async () => {
    const windowMs = 15 * 60 * 1_000;
    const windowStart = Math.floor(Date.now() / windowMs) * windowMs;
    const sourceIp = "192.0.2.1";
    const sourceKey = createHash("sha256").update(sourceIp).digest("hex");
    const { LoginAttempt } = authModels(await connectDatabase());
    await LoginAttempt.create([
      { _id: `${windowStart}:source:${sourceKey}`, attempts: 60, expiresAt: new Date(windowStart + windowMs) },
      { _id: `${windowStart}:global`, attempts: 300, expiresAt: new Date(windowStart + windowMs) },
    ]);

    const input = { email: creator.email, password: creator.password };
    expect(await signIn(input, { sourceIp })).toMatchObject({ status: "throttled" });
    expect(await signIn(input, { sourceIp: "192.0.2.2" })).toMatchObject({ status: "authenticated" });
  });
});

import { manageRemoval } from "@/modules/weddings/member-removal";
import { createHash, randomUUID } from "node:crypto";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { mongo } from "mongoose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { authModels } from "@/modules/auth/models";
import { bootstrapInput, csrfToken, loginInput, provisionWeddingCreator, readSession, revokeSession, signIn, validCsrfToken } from "@/modules/auth/service";
import { weddingModels } from "@/modules/weddings/models";
import { acceptInvitation, getWeddingTeam, getWeddingWorkspace, invitationInput, issueInvitation, previewInvitation, joinWithCredentials, revokeInvitation } from "@/modules/weddings/invitations";
import { createWedding, deleteWedding, getWedding, listWeddings, updateWedding, weddingIfMatch, weddingInput, WeddingSetupConflict, weddingUpdateInput } from "@/modules/weddings/service";
import { readDatabaseConfig } from "@/server/database/config";
import { connectDatabase } from "@/server/database/connection";
import { prepareDatabase } from "@/server/database/indexes";
import { respondToInvitation, limitInvitationRequests } from "@/server/invitation-response";
import { dataResponse } from "@/server/http";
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

  it("limits the directory and active counts to administrators of the selected wedding", async () => {
    const { actor } = await authenticate(creator);
    const { actor: relative } = await authenticate(other);
    const input = weddingInput.parse({
      title: "Directory wedding", brideName: "Sample Bride", groomName: "Sample Groom",
      primaryDate: "2027-09-01", side: "bride",
    });
    const id = (await createWedding(actor, input, randomUUID()))!;
    const separate = (await createWedding(relative, input, randomUUID()))!;
    const { Membership, Invite } = weddingModels(await connectDatabase());
    const initial = await getWeddingTeam(actor._id, id);
    expect(initial?.members).toHaveLength(1);
    expect(initial?.members[0]).toMatchObject({
      role: "admin", side: "bride", email: creator.email, displayName: creator.displayName,
      isCurrentUser: true, joinedAt: expect.any(Date), status: "active",
    });
    expect(initial?.invitations).toEqual([]);
    expect(await getWeddingTeam(relative._id, id)).toBeNull();
    expect(await getWeddingTeam(actor._id, "invalid")).toBeNull();

    const membership = await Membership.create({
      weddingId: id, userId: relative._id, role: "organizer", permissions: ["wedding:read"],
      status: "active", side: "both", joinedAt: new Date(),
    });
    const invitation = {
      intendedRole: "organizer", side: "groom", invitedBy: actor._id,
      status: "pending", expiresAt: new Date(Date.now() + 60_000),
    } as const;
    await Invite.create([
      { ...invitation, weddingId: id, emailNormalized: "pending@example.test", tokenDigest: randomUUID() },
      { ...invitation, weddingId: id, emailNormalized: "expired@example.test", tokenDigest: randomUUID(), expiresAt: new Date(0) },
      { ...invitation, weddingId: id, emailNormalized: "revoked@example.test", tokenDigest: randomUUID(), status: "revoked" },
      { ...invitation, weddingId: separate, emailNormalized: "outside@example.test", tokenDigest: randomUUID(), invitedBy: relative._id },
    ]);
    expect(await getWeddingTeam(relative._id, id)).toBeNull();
    expect((await getWeddingWorkspace(relative._id, id))?.counts).toBeNull();
    expect((await getWeddingWorkspace(actor._id, id))?.counts).toEqual({ active: 2, pending: 1 });
    const team = await getWeddingTeam(actor._id, id);
    expect(team?.members).toHaveLength(2);
    expect(team?.members.find(member => !member.isCurrentUser)).toMatchObject({ role: "organizer", email: other.email });
    expect(team?.invitations.map(invite => invite.status).sort()).toEqual(["expired", "pending", "revoked"]);
    expect(JSON.stringify(team)).not.toMatch(/tokenDigest|passwordHash|outside@example\.test/);

    await Membership.updateOne({ _id: membership._id }, { status: "suspended", role: "admin" });
    expect(await getWeddingTeam(relative._id, id)).toBeNull();
    expect((await getWeddingWorkspace(actor._id, id))?.counts).toEqual({ active: 1, pending: 1 });
    await Membership.updateOne({ _id: membership._id }, { status: "active" });
    expect((await getWeddingTeam(relative._id, id))?.members).toHaveLength(2);
    await deleteWedding(actor._id, id);
    expect(await getWeddingTeam(relative._id, id)).toBeNull();
    expect(await getWeddingWorkspace(actor._id, id)).toBeNull();
  });

  it("sends a single expiring invitation for the available administrator role", async () => {
    const { actor } = await authenticate(creator);
    const { actor: relative } = await authenticate(other);
    const id = (await createWedding(actor, weddingInput.parse({
      title: "Invitation wedding", brideName: "Sample Bride", groomName: "Sample Groom",
      primaryDate: "2027-04-15", side: "groom",
    }), randomUUID()))!;
    const input = invitationInput.parse({ email: other.email.toUpperCase(), intendedRole: "admin", side: "bride" });
    const send = vi.fn<Parameters<typeof issueInvitation>[3]>().mockResolvedValue(undefined);
    await expect(issueInvitation(relative._id, id, input, send)).rejects.toMatchObject({ reason: "notFound" });
    await expect(issueInvitation(actor._id, id, { ...input, side: "groom" }, send)).rejects.toMatchObject({ reason: "conflict" });
    await expect(issueInvitation(actor._id, id, { ...input, email: creator.email }, send)).rejects.toMatchObject({ reason: "conflict" });
    expect(send).not.toHaveBeenCalled();
    const start = Date.now();
    const attempts = await Promise.allSettled([
      issueInvitation(actor._id, id, input, send),
      issueInvitation(actor._id, id, input, send),
    ]);
    expect(attempts.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(send).toHaveBeenCalledTimes(1);
    const [recipient, token, inviteId, details] = send.mock.calls[0];
    expect(recipient).toBe(other.email);
    expect(details).toMatchObject({ inviter: creator.displayName, title: "Invitation wedding", date: "15 April 2027", role: "Administrator", side: "Bride’s family" });
    const { Invite } = weddingModels(await connectDatabase());
    const invite = await Invite.findOne({ _id: inviteId, weddingId: id }).lean().orFail();
    expect(invite.tokenDigest).toBe(createHash("sha256").update(token).digest("hex"));
    expect(invite.expiresAt.getTime()).toBeGreaterThanOrEqual(start + 7 * 86_400_000);
    expect(invite.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 7 * 86_400_000);
    await expect(issueInvitation(actor._id, id, { ...input, email: "another@example.test" }, send)).rejects.toMatchObject({ reason: "conflict" });
    expect(await previewInvitation(token)).toMatchObject({ mode: "existing", ...details });
    expect(await previewInvitation(token, actor._id)).toEqual({ mode: "mismatch" });
    expect(await previewInvitation(token, relative._id)).toMatchObject({ mode: "signedIn", email: other.email });
    await expect(acceptInvitation(actor._id, token)).rejects.toMatchObject({ reason: "unavailable" });
    await expect(acceptInvitation(relative._id, token)).resolves.toBe(id);
    await expect(acceptInvitation(relative._id, token)).rejects.toMatchObject({ reason: "unavailable" });
    expect(await previewInvitation(token, relative._id)).toEqual({ mode: "accepted", weddingId: id });
    expect(await previewInvitation(token)).toEqual({ mode: "accepted" });
    expect(await previewInvitation(token, actor._id)).toEqual({ mode: "accepted" });
    expect((await getWeddingWorkspace(relative._id, id))?.counts).toEqual({ active: 2, pending: 0 });
  });

  it("joins a new organizer once and requires the saved password on subsequent invitations", async () => {
    const { User } = authModels(await connectDatabase());
    const actor = await User.findOne({ emailNormalized: creator.email }).lean().orFail();
    const credentials = { email: "new-relative@example.test", password: "synthetic-password" };
    const send = vi.fn<Parameters<typeof issueInvitation>[3]>().mockResolvedValue(undefined);
    const input = invitationInput.parse({ email: credentials.email, intendedRole: "organizer", side: "both" });
    const setup = async () => {
      const id = (await createWedding(actor, weddingInput.parse({
        title: "Family wedding", brideName: "Sample Bride", groomName: "Sample Groom",
        primaryDate: "2027-04-15", side: "groom",
      }), randomUUID()))!;
      await issueInvitation(actor._id, id, input, send);
      return { id, token: send.mock.calls.at(-1)![1] };
    };
    const first = await setup();
    expect(await previewInvitation(first.token)).toMatchObject({ mode: "new", role: "Family Organizer" });
    const signup = { ...credentials, displayName: "Sample Relative", token: first.token };
    await expect(joinWithCredentials({ ...signup, email: other.email })).rejects.toMatchObject({ reason: "unavailable" });
    const result = await joinWithCredentials(signup);
    if (result.status !== "authenticated") throw new Error("Join failed");
    expect(result.weddingId).toBe(first.id);
    expect(await readSession(result.token)).toMatchObject({ displayName: signup.displayName, canCreateWedding: false });
    await expect(joinWithCredentials(signup)).rejects.toMatchObject({ reason: "unavailable" });
    const second = await setup();
    const login = { ...credentials, token: second.token };
    expect(await joinWithCredentials({ ...login, password: "incorrect" })).toEqual({ status: "invalid" });
    expect(await previewInvitation(second.token)).toMatchObject({ mode: "existing" });
    expect(await joinWithCredentials(login)).toMatchObject({ status: "authenticated", weddingId: second.id, user: result.user });
  });

  it("hides closed invitation details and rolls back account creation if an admin slot fills", async () => {
    const db = await connectDatabase();
    const { User } = authModels(db);
    const { Invite, Membership } = weddingModels(db);
    const actor = await User.findOne({ emailNormalized: creator.email }).lean().orFail();
    const relative = await User.findOne({ emailNormalized: other.email }).lean().orFail();
    const id = (await createWedding(actor, weddingInput.parse({
      title: "Private wedding", brideName: "Sample Bride", groomName: "Sample Groom",
      primaryDate: "2027-04-15", side: "groom",
    }), randomUUID()))!;
    const send = vi.fn<Parameters<typeof issueInvitation>[3]>().mockResolvedValue(undefined);
    const input = invitationInput.parse({ email: "rollback@example.test", intendedRole: "admin", side: "bride" });
    const revoked = await issueInvitation(actor._id, id, input, send);
    await revokeInvitation(actor._id, id, revoked.id);
    expect(await previewInvitation(send.mock.calls[0][1])).toEqual({ mode: "revoked" });
    const pending = await issueInvitation(actor._id, id, input, send);
    const token = send.mock.calls[1][1];
    await Membership.create({ weddingId: id, userId: relative._id, side: "bride", role: "admin", status: "active", joinedAt: new Date() });
    await expect(joinWithCredentials({ email: input.email, password: "synthetic-password", displayName: "Sample", token }))
      .rejects.toMatchObject({ reason: "conflict" });
    expect(await User.exists({ emailNormalized: input.email })).toBeNull();
    await Invite.updateOne({ weddingId: id, _id: pending.id }, { expiresAt: new Date(0) });
    expect(await previewInvitation(token)).toEqual({ mode: "expired" });
    expect(await previewInvitation("x".repeat(43))).toEqual({ mode: "unavailable" });
  });

  it("allows a fresh send after failed delivery and rejects the failed link", async () => {
    const { actor } = await authenticate(creator);
    const { actor: relative } = await authenticate(other);
    const id = (await createWedding(actor, weddingInput.parse({
      title: "Retry wedding", brideName: "Sample Bride", groomName: "Sample Groom",
      primaryDate: "2027-06-01", side: "bride",
    }), randomUUID()))!;
    const input = invitationInput.parse({ email: other.email, intendedRole: "organizer", side: "both" });
    const send = vi.fn<Parameters<typeof issueInvitation>[3]>()
      .mockRejectedValueOnce(new Error("Synthetic delivery failure")).mockResolvedValue(undefined);
    await expect(issueInvitation(actor._id, id, input, send)).rejects.toMatchObject({ reason: "unavailable" });
    expect((await getWeddingTeam(actor._id, id))?.invitations[0].status).toBe("deliveryFailed");
    await issueInvitation(actor._id, id, input, send);
    await expect(acceptInvitation(relative._id, send.mock.calls[0][1])).rejects.toMatchObject({ reason: "unavailable" });
    await acceptInvitation(relative._id, send.mock.calls[1][1]);
    await expect(issueInvitation(relative._id, id, input, send)).rejects.toMatchObject({ reason: "notFound" });
    const { Wedding } = weddingModels(await connectDatabase());
    await Wedding.updateOne({ _id: id }, { status: "archived" });
    await expect(issueInvitation(actor._id, id, input, send)).rejects.toMatchObject({ reason: "notFound" });
    expect(send).toHaveBeenCalledTimes(2);
  });

  async function invitationFixture() {
    const db = await connectDatabase();
    const { User } = authModels(db);
    const actor = await User.findOne({ emailNormalized: creator.email }).lean().orFail();
    const relative = await User.findOne({ emailNormalized: other.email }).lean().orFail();
    const setup = async () => (await createWedding(actor, weddingInput.parse({
      title: "Invitation controls", brideName: "Sample Bride", groomName: "Sample Groom",
      primaryDate: "2027-06-01", side: "bride",
    }), randomUUID()))!;
    const id = await setup();
    const send = vi.fn<Parameters<typeof issueInvitation>[3]>().mockResolvedValue(undefined);
    const input = invitationInput.parse({ email: other.email, intendedRole: "admin", side: "groom" });
    const original = await issueInvitation(actor._id, id, input, send);
    const resend = (resendId = original.id) => issueInvitation(actor._id, id, { resendId }, send);
    return { actor, relative, setup, id, send, original, resend, ...weddingModels(db) };
  }

  it("rotates a pending admin invitation once across competing resends", async () => {
    const { id, send, resend, relative, actor, AuditLog } = await invitationFixture();
    const results = await Promise.allSettled([resend(), resend()]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(send).toHaveBeenCalledTimes(2);
    const [first, second] = send.mock.calls;
    expect(second[0]).toBe(first[0]);
    expect(second[1]).not.toBe(first[1]);
    expect(second[2]).not.toBe(first[2]);
    expect(second[3]).toEqual(first[3]);
    expect(await previewInvitation(first[1])).toEqual({ mode: "revoked" });
    await expect(acceptInvitation(relative._id, first[1])).rejects.toMatchObject({ reason: "unavailable" });
    expect((await getWeddingWorkspace(actor._id, id))?.counts?.pending).toBe(1);
    expect(await acceptInvitation(relative._id, second[1])).toBe(id);
    await expect(resend(second[2])).rejects.toMatchObject({ reason: "conflict" });
    await expect(revokeInvitation(actor._id, id, second[2])).rejects.toMatchObject({ reason: "conflict" });
    expect(await AuditLog.countDocuments({ weddingId: id, action: "membershipInvite.resent" })).toBe(1);
  });

  it("restricts invitation management to admins of the same writable wedding", async () => {
    const { actor, relative, setup, id, original, send, Membership, Wedding } = await invitationFixture();
    const otherId = await setup();
    await Membership.create({ weddingId: id, userId: relative._id, role: "organizer", side: "both", status: "active", joinedAt: new Date() });
    async function denied(user: typeof actor, weddingId: string) {
      await expect(issueInvitation(user._id, weddingId, { resendId: original.id }, send)).rejects.toMatchObject({ reason: "notFound" });
      await expect(revokeInvitation(user._id, weddingId, original.id)).rejects.toMatchObject({ reason: "notFound" });
    }
    await denied(relative, id);
    await denied(actor, otherId);
    await Wedding.updateOne({ _id: id }, { status: "archived" });
    await denied(actor, id);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("retries expired and failed deliveries, blocking old history after revocation", async () => {
    const { actor, id, original, send, resend, Invite, AuditLog } = await invitationFixture();
    await Invite.updateOne({ weddingId: id, _id: original.id }, { expiresAt: new Date(0) });
    await expect(revokeInvitation(actor._id, id, original.id)).rejects.toMatchObject({ reason: "conflict" });
    const fresh = await resend();
    expect(fresh.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6 * 86400000);
    send.mockRejectedValueOnce(new Error("Synthetic failure"));
    await expect(resend(fresh.id)).rejects.toMatchObject({ reason: "unavailable" });
    expect(await previewInvitation(send.mock.calls[1][1])).toEqual({ mode: "revoked" });
    expect(await previewInvitation(send.mock.calls[2][1])).toEqual({ mode: "unavailable" });
    const retry = await resend(send.mock.calls[2][2]);
    await revokeInvitation(actor._id, id, retry.id);
    await revokeInvitation(actor._id, id, retry.id);
    expect(await AuditLog.countDocuments({ weddingId: id, entityId: retry.id, action: "membershipInvite.revoked" })).toBe(1);
    for (const call of send.mock.calls.slice()) {
      await expect(resend(call[2])).rejects.toMatchObject({ reason: "conflict" });
    }
    expect((await getWeddingWorkspace(actor._id, id))?.counts?.pending).toBe(0);
  });

  it("limits repeated sends without revoking the last working link", async () => {
    const { resend, original, send, id, actor, AuditLog } = await invitationFixture();
    let current = original;
    for (let i = 0; i < 4; i++) current = await resend(current.id);
    const response = await respondToInvitation(async () => dataResponse(await resend(current.id)));
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(send).toHaveBeenCalledTimes(5);
    const token = send.mock.calls[4][1];
    expect(await previewInvitation(token)).toMatchObject({ mode: "existing" });
    const team = await getWeddingTeam(actor._id, id);
    const audit = await AuditLog.find({ weddingId: id }).lean();
    expect(JSON.stringify([team, audit])).not.toContain(token);
    expect(JSON.stringify([team, audit])).not.toContain(createHash("sha256").update(token).digest("hex"));
    expect(await AuditLog.countDocuments({ weddingId: id, action: "membershipInvite.revoked" })).toBe(4);
  });

  it("allows only one membership and one audit event for simultaneous acceptance", async () => {
    const { send, relative, id, Membership, AuditLog } = await invitationFixture();
    const token = send.mock.calls[0][1];
    const join = () => acceptInvitation(relative._id, token);
    const results = await Promise.allSettled([join(), join()]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    const filter = { weddingId: id, userId: relative._id };
    expect(await Membership.countDocuments(filter)).toBe(1);
    expect(await AuditLog.countDocuments({ weddingId: id, action: "membershipInvite.accepted" })).toBe(1);
    await Membership.updateOne(filter, { status: "suspended" });
    expect(await previewInvitation(token, relative._id)).toEqual({ mode: "accepted" });
    expect(await getWeddingWorkspace(relative._id, id)).toBeNull();
  });

  it("shares the rolling delivery quota across accounts and preserves a link when resend is limited", async () => {
    const db = await connectDatabase();
    const { User } = authModels(db);
    const { Invite } = weddingModels(db);
    const [first, second] = await Promise.all([creator, other].map(account =>
      User.findOne({ emailNormalized: account.email }).lean().orFail(),
    ));
    const wedding = weddingInput.parse({
      title: "Shared quota wedding", brideName: "Sample Bride", groomName: "Sample Groom",
      primaryDate: "2027-04-15", side: "groom",
    });
    const [firstId, secondId] = await Promise.all([
      createWedding(first, wedding, randomUUID()), createWedding(second, wedding, randomUUID()),
    ]);
    const organizer = (email: string) => invitationInput.parse({ email, intendedRole: "organizer", side: "both" });
    const send = vi.fn<Parameters<typeof issueInvitation>[3]>().mockResolvedValue(undefined);
    const used = await Invite.countDocuments({ createdAt: { $gt: new Date(Date.now() - 86400000) } });
    const previousLimit = process.env.WEDDING_INVITE_DAILY_LIMIT;
    vi.stubEnv("WEDDING_INVITE_DAILY_LIMIT", String(used + 3));
    try {
      const original = await issueInvitation(first._id, firstId!, organizer("quota-live@example.test"), send);
      const liveToken = send.mock.calls[0][1];
      send.mockRejectedValueOnce(new Error("Synthetic delivery rejected"));
      const rejected = organizer("quota-failed@example.test");
      await expect(issueInvitation(second._id, secondId!, rejected, send))
        .rejects.toMatchObject({ reason: "unavailable" });

      const results = await Promise.allSettled([
        issueInvitation(first._id, firstId!, organizer("quota-first@example.test"), send),
        issueInvitation(second._id, secondId!, organizer("quota-second@example.test"), send),
      ]);
      expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
      expect(results.find(result => result.status === "rejected")).toMatchObject({
        reason: { reason: "throttled", retryAfter: expect.any(Number) },
      });
      const resend = () => issueInvitation(first._id, firstId!, { resendId: original.id }, send);
      const response = await respondToInvitation(async () => dataResponse(await resend()));
      expect(response.status).toBe(429);
      expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
      expect(await previewInvitation(liveToken)).toMatchObject({ mode: "new" });
      expect(send).toHaveBeenCalledTimes(3);

      await Invite.collection.updateOne({ emailNormalized: rejected.email }, {
        $set: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
      });
      await resend();
      expect(send).toHaveBeenCalledTimes(4);
      expect(await previewInvitation(liveToken)).toEqual({ mode: "revoked" });
    } finally {
      vi.stubEnv("WEDDING_INVITE_DAILY_LIMIT", previousLimit);
    }
  });

  it("charges one account and one source attempt when MongoDB retries invitation acceptance", async () => {
    const { id, relative, send, AuditLog } = await invitationFixture();
    const { LoginAttempt } = authModels(await connectDatabase());
    const source = "192.0.2.57";
    const counters = async (suffix: string) => (await LoginAttempt.find({ _id: { $regex: `:${suffix}$` } }).lean())
      .reduce((total, record) => total + record.attempts, 0);
    const accountKey = createHash("sha256").update(other.email).digest("hex");
    const sourceKey = "source:" + createHash("sha256").update(source).digest("hex");
    const beforeAccount = await counters(accountKey);
    const beforeSource = await counters(sourceKey);
    const error = new mongo.MongoServerError({ message: "Synthetic write conflict", code: 112 });
    error.addErrorLabel("TransientTransactionError");
    const auditWrite = vi.spyOn(AuditLog, "create").mockRejectedValueOnce(error);
    try {
      await expect(joinWithCredentials({ email: other.email, password: other.password, token: send.mock.calls[0][1] }, source))
        .resolves.toMatchObject({ status: "authenticated", weddingId: id, user: { id: String(relative._id) } });
      expect(auditWrite).toHaveBeenCalledTimes(2);
    } finally {
      auditWrite.mockRestore();
    }
    expect(await counters(accountKey)).toBe(beforeAccount + 1);
    expect(await counters(sourceKey)).toBe(beforeSource + 1);
    expect(await AuditLog.countDocuments({ weddingId: id, action: "membershipInvite.accepted" })).toBe(1);
  });

  it("shares invitation request limits by sender and trusted source, independently of login", async () => {
    const { LoginAttempt } = authModels(await connectDatabase());
    const windowMs = 15 * 60 * 1000;
    const start = Math.floor(Date.now() / windowMs) * windowMs;
    const ip = "192.0.2.55";
    const sender = randomUUID();
    for (const [key, value, attempts] of [["access", ip, 120], ["send", sender, 60]] as const) {
      const digest = createHash("sha256").update(value).digest("hex");
      await LoginAttempt.create({ _id: `${start}:invitation:${key}:${digest}`, attempts, expiresAt: new Date(start + windowMs) });
    }
    const request = new Request("https://example.test", { headers: { "x-vercel-forwarded-for": ip } });
    try {
      vi.stubEnv("VERCEL", "1");
      await expect(limitInvitationRequests(request)).rejects.toMatchObject({ status: 429 });
      await expect(limitInvitationRequests(request, sender)).rejects.toMatchObject({ status: 429 });
      await expect(limitInvitationRequests(request, randomUUID())).resolves.toBeUndefined();
    } finally {
      vi.stubEnv("VERCEL", undefined);
    }
  });

  it("erases the last invitation-only account, its sessions and all invitation details", async () => {
    const { actor, id, send, Membership, Invite, AuditLog, setup } = await invitationFixture();
    const { User, Session } = authModels(await connectDatabase());
    const credentials = { email: "erase@example.test", password: "synthetic-secret", displayName: "Erase Me" };
    const invite = await issueInvitation(actor._id, id, { email: credentials.email, intendedRole: "organizer", side: "both" }, send);
    await issueInvitation(actor._id, id, { resendId: invite.id }, send);
    const token = send.mock.calls.at(-1)![1];
    const result = await joinWithCredentials({ ...credentials, token });
    if (result.status !== "authenticated") throw new Error("Join failed");
    const member = await Membership.findOne({ weddingId: id, userId: result.user.id }).orFail();
    const action = { kind: "remove", memberId: String(member._id) } as const;
    await expect(manageRemoval(member.userId, id, action)).rejects.toMatchObject({ reason: "notFound" });
    await expect(manageRemoval(actor._id, await setup(), action)).rejects.toMatchObject({ reason: "notFound" });
    await manageRemoval(actor._id, id, action);
    expect(await User.exists({ _id: member.userId })).toBeNull();
    expect(await Session.exists({ userId: member.userId })).toBeNull();
    expect(await readSession(result.token)).toBeNull();
    expect(await Membership.exists({ weddingId: id, _id: member._id })).toBeNull();
    expect(await Invite.exists({ weddingId: id, emailNormalized: credentials.email })).toBeNull();
    expect(await previewInvitation(token)).toEqual({ mode: "unavailable" });
    const records = [await getWeddingTeam(actor._id, id), await AuditLog.find({ weddingId: id }).lean()];
    expect(JSON.stringify(records)).not.toContain(credentials.email);
    expect(JSON.stringify(records)).not.toContain(credentials.displayName);
    expect(await Invite.countDocuments({ weddingId: id })).toBe(3);
    expect((await getWeddingTeam(actor._id, id))?.invitations).toHaveLength(1);
    await expect(manageRemoval(actor._id, id, action)).rejects.toMatchObject({ reason: "notFound" });
    await issueInvitation(actor._id, id, { email: credentials.email, intendedRole: "organizer", side: "both" }, send);
    expect(await previewInvitation(send.mock.calls.at(-1)![1])).toMatchObject({ mode: "new" });
  });

  it("preserves an invited account until its final wedding membership is removed", async () => {
    const { actor, id, setup, send, Membership } = await invitationFixture();
    const email = "shared-account@example.test";
    const password = "synthetic-password";
    const second = await setup();
    const input = invitationInput.parse({ email, intendedRole: "organizer", side: "both" });
    await issueInvitation(actor._id, id, input, send);
    const login = await joinWithCredentials({ email, password, displayName: "Shared", token: send.mock.calls.at(-1)![1] });
    if (login.status !== "authenticated") throw new Error("Join failed");
    const user = await readSession(login.token);
    if (!user) throw new Error("Session failed");
    await issueInvitation(actor._id, second, input, send);
    await acceptInvitation(user._id, send.mock.calls.at(-1)![1]);
    for (const weddingId of [id, second]) {
      const target = await Membership.findOne({ weddingId, userId: user._id }).orFail();
      await manageRemoval(actor._id, weddingId, { kind: "remove", memberId: String(target._id) });
      expect(await getWeddingWorkspace(user._id, weddingId)).toBeNull();
      if (weddingId === id) {
        expect(await readSession(login.token)).toBeTruthy();
        expect(await getWeddingWorkspace(user._id, second)).toBeTruthy();
      }
    }
    expect(await readSession(login.token)).toBeNull();
  });

  it("requires the other active administrator to approve removal and keeps independent accounts", async () => {
    const { actor, relative, id, send, Membership } = await invitationFixture();
    await acceptInvitation(relative._id, send.mock.calls[0][1]);
    const member = await Membership.findOne({ weddingId: id, userId: relative._id }).orFail();
    const memberId = String(member._id);
    const request = () => manageRemoval(actor._id, id, { kind: "request", memberId });
    await expect(manageRemoval(actor._id, id, { kind: "remove", memberId })).rejects.toMatchObject({ reason: "conflict" });
    await expect(manageRemoval(relative._id, id, { kind: "request", memberId })).rejects.toMatchObject({ reason: "conflict" });
    const first = (await request())!;
    await expect(request()).rejects.toMatchObject({ reason: "conflict" });
    await expect(manageRemoval(actor._id, id, { kind: "approve", approvalId: first.id })).rejects.toMatchObject({ reason: "conflict" });
    await manageRemoval(relative._id, id, { kind: "reject", approvalId: first.id });
    expect(await getWeddingTeam(relative._id, id)).toBeTruthy();
    const second = (await request())!;
    await Membership.updateOne({ weddingId: id, _id: member._id }, { "removal.expiresAt": new Date(0) });
    await expect(manageRemoval(relative._id, id, { kind: "approve", approvalId: second.id })).rejects.toMatchObject({ reason: "conflict" });
    const final = (await request())!;
    await manageRemoval(relative._id, id, { kind: "approve", approvalId: final.id });
    expect(await getWeddingWorkspace(relative._id, id)).toBeNull();
    expect((await getWeddingTeam(actor._id, id))?.members).toHaveLength(1);
    expect(await authModels(await connectDatabase()).User.exists({ _id: relative._id })).toBeTruthy();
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

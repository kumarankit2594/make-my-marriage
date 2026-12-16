import { afterEach, expect, it, vi } from "vitest";
import { POST as preview } from "@/app/api/v1/auth/invites/preview/route";
import { POST as accept } from "@/app/api/v1/auth/invites/accept/route";
import { POST as revoke } from "@/app/api/v1/weddings/[weddingId]/membership-invites/[inviteId]/revoke/route";
import { POST as resend } from "@/app/api/v1/weddings/[weddingId]/membership-invites/[inviteId]/resend/route";
import { csrfToken } from "@/modules/auth/service";

const { readSession, grant } = vi.hoisted(() => ({ readSession: vi.fn(), grant: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "synthetic-session" }) }) }));
vi.mock("@/modules/auth/service", async importOriginal => ({
  ...await importOriginal<typeof import("@/modules/auth/service")>(), readSession,
}));
vi.mock("@/modules/weddings/invitations", async importOriginal => ({
  ...await importOriginal<typeof import("@/modules/weddings/invitations")>(), acceptInvitation: grant,
}));

const origin = "https://family.example.test";
const token = "a".repeat(43);
const context = { params: Promise.resolve({ weddingId: "wedding", inviteId: "invite" }) };
function request(body: object, headers: Record<string, string> = {}) {
  vi.stubEnv("APP_BASE_URL", origin);
  vi.stubEnv("VERCEL", undefined);
  return new Request(origin, {
    method: "POST", body: JSON.stringify(body),
    headers: { host: "family.example.test", origin, "content-type": "application/json", ...headers },
  });
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

it("requires same-origin JSON and rejects unexpected invitation fields", async () => {
  for (const handler of [preview, accept]) {
    expect((await handler(request({ token }, { origin: "https://other.example.test" }))).status).toBe(403);
    expect((await handler(request({ token }, { host: "other.example.test" }))).status).toBe(403);
    expect((await handler(request({ token }, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await handler(request({ token, role: "admin" }))).status).toBe(422);
    expect((await handler(request({ token: "short" }))).status).toBe(422);
  }
  expect(grant).not.toHaveBeenCalled();
});

it("requires a live session and matching CSRF protection for invitation actions", async () => {
  for (const handler of [revoke, resend]) {
    readSession.mockResolvedValueOnce(null);
    expect((await handler(request({}), context)).status).toBe(401);
    readSession.mockResolvedValue({ _id: "recipient" });
    expect((await handler(request({}), context)).status).toBe(403);
    const headers = { "x-csrf-token": csrfToken("synthetic-session") };
    expect((await handler(request({ email: "other@example.test" }, headers), context)).status).toBe(422);
  }
  expect((await accept(request({ token }, { "x-csrf-token": csrfToken("different") }))).status).toBe(403);
  expect((await accept(request({ token, email: "family@example.test", password: "synthetic-password" }))).status).toBe(409);
  expect(grant).not.toHaveBeenCalled();
  grant.mockResolvedValue("wedding");
  const response = await accept(request({ token }, { "x-csrf-token": csrfToken("synthetic-session") }));
  expect(grant).toHaveBeenCalledWith("recipient", token);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect((await response.json()).data).toEqual({ weddingId: "wedding" });
});

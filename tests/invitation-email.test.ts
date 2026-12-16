import { afterEach, expect, it, vi } from "vitest";
import { invitationEmailSender } from "@/modules/weddings/invitation-email";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});
vi.mock("server-only", () => ({}));
vi.mock("nodemailer", () => ({ createTransport }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("sends a Gmail invitation with escaped wedding details and a plain text link", async () => {
  vi.stubEnv("GMAIL_USER", "sender@example.test");
  vi.stubEnv("GMAIL_APP_PASSWORD", "abcd efgh ijkl mnop");
  vi.stubEnv("APP_BASE_URL", "https://weddings.example.test");
  const deliver = invitationEmailSender();
  expect(deliver).toBeTypeOf("function");
  await deliver!("family@example.test", "synthetic-token", "invite-id", {
    inviter: "A & B", title: "<Wedding>", date: "21 February 2027", role: "Administrator", side: "Bride’s family",
  });
  expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
    service: "gmail", auth: { user: "sender@example.test", pass: "abcdefghijklmnop" },
  }));
  const [message] = sendMail.mock.calls[0];
  expect(message.to).toBe("family@example.test");
  expect(message.html).toContain("&lt;Wedding&gt;");
  expect(message.html).toContain("A &amp; B");
  expect(message.html).toContain("7 days");
  expect(message.text).toContain("https://weddings.example.test/invitations/accept#synthetic-token");
  expect(message.html).toContain('href="https://weddings.example.test/invitations/accept#synthetic-token"');
});

it("disables delivery with incomplete Gmail settings", () => {
  vi.stubEnv("APP_BASE_URL", "https://weddings.example.test");
  vi.stubEnv("GMAIL_USER", "sender@example.test");
  vi.stubEnv("GMAIL_APP_PASSWORD", "");
  expect(invitationEmailSender()).toBeNull();
  expect(createTransport).not.toHaveBeenCalled();
});

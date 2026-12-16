import "server-only";
import { createTransport } from "nodemailer";
import { z } from "zod";

export type InvitationDetails = {
  title: string;
  date: string;
  inviter: string;
  role: string;
  side: string;
};

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function invitationMessage(details: InvitationDetails, link: string) {
  const { title, date, inviter, role, side } = details;
  const subject = "You’re invited to help plan a wedding!";
  const message = `${inviter} has invited you to join their wedding workspace on Make My Marriage.`;
  const expiry = "This invitation expires in 7 days and can be used once.";
  const footer = "If you weren’t expecting this invitation, you can safely ignore this email.";
  const text = [message, title, date, role, side, "Accept invitation", link, expiry, footer].join("\n\n");
  const href = escapeHtml(link);
  const html = `<div style="background:#f0f5fd;padding:24px 12px;font:16px/1.5 Arial,sans-serif;color:#121d26">
    <div style="margin:auto;max-width:540px;background:white;border:1px solid #d8e1dd;border-radius:12px;padding:28px">
      <div style="font:24px Georgia,serif;color:#165b5a;text-align:center">Make My Marriage</div>
      <h1 style="font:28px Georgia,serif;text-align:center">${subject}</h1>
      <p>Hi there,</p><p>${escapeHtml(message)}</p>
      <div style="padding:18px;background:#f4f7fc;border-radius:8px">
        <strong style="font:22px Georgia,serif;overflow-wrap:anywhere">${escapeHtml(title)}</strong>
        <p>${escapeHtml(date)}</p>${escapeHtml(side)} · ${escapeHtml(role)}
      </div>
      <p style="text-align:center;margin-top:28px"><a href="${href}" style="display:inline-block;background:#165b5a;color:white;padding:14px 24px;border-radius:8px;text-decoration:none">Accept Invitation</a></p>
      <p style="text-align:center;font-size:14px">${expiry}</p>
      <p style="font-size:13px">If the button doesn’t work, copy this link into your browser.</p>
      <a href="${href}" style="color:#165b5a;font-size:13px;word-break:break-all">${href}</a>
      <p style="font-size:13px;color:#505a57">${footer}</p>
    </div>
  </div>`;
  return { subject, text, html };
}

export function invitationEmailSender() {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.WEDDING_INVITE_FROM?.trim();
  const base = process.env.APP_BASE_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);
  const url = base && URL.parse(base);
  if (!url || (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))) return null;

  if (user || pass) {
    if (!user || !z.email().safeParse(user).success || !pass) return null;
  } else if (!apiKey || !from) return null;

  const smtp = user && pass ? createTransport({
    service: "gmail",
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  }) : null;

  return async (to: string, token: string, inviteId: string, details: InvitationDetails) => {
    const link = new URL("/invitations/accept", url.origin);
    link.hash = token;
    const message = invitationMessage(details, link.href);
    if (smtp) {
      await smtp.sendMail({ from: { name: "Make My Marriage", address: user! }, to, ...message });
      return;
    }
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `wedding-invite/${inviteId}`,
      },
      body: JSON.stringify({ from, to: [to], ...message }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("Invitation email was rejected.");
  };
}

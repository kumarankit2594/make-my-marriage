"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { LoginIcon } from "@/app/sign-in/icons";
import { PasswordInput } from "@/app/sign-in/password-input";
import type { InvitationPreview } from "@/modules/weddings/invitations";

type Preview = InvitationPreview & { csrf?: string };
type Pending = Extract<Preview, { email: string }>;

const messages = {
  unavailable: ["Invitation unavailable", "Open the complete link from your email or ask a wedding admin for a new invitation."],
  expired: ["Invitation expired", "This link was valid for seven days. Ask a wedding admin to send a new invitation."],
  revoked: ["Invitation revoked", "A wedding admin has withdrawn this invitation. Contact them if you still need access."],
  mismatch: ["Different account detected", "You’re signed in with a different account. Switch to the account that received this invitation."],
  accepted: ["Invitation already accepted", "This link has already been used. Open Your Weddings with the invited account."],
};

const fieldLabel = "mb-2 block text-xs font-semibold uppercase tracking-wide text-muted";
const primary = "primary-action min-h-12 w-full disabled:opacity-60";

function InvitationFields({ invite, busy }: { invite: Pending; busy: boolean }) {
  const isNew = invite.mode === "new";
  return (
    <>
      <h1 className="font-display text-4xl">You’re invited!</h1>
      <p className="mx-auto mt-2 max-w-sm text-muted">{invite.inviter} has invited you to help plan a beautiful celebration.</p>
      <dl className="my-7 space-y-4 rounded-xl border border-panel-line bg-panel p-5 text-left sm:p-6">
        {[
          ["Wedding name", invite.title], ["Wedding date", invite.date], ["Invited role", invite.role],
          ["Family side", invite.side], ["Invited email", invite.email],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
            <dt className="shrink-0 text-xs font-semibold uppercase text-muted">{label}</dt>
            <dd className="text-sm first:font-bold sm:text-right">
              <span className={label === "Invited role" ? "rounded-full bg-[#dce9e4] px-3 py-1 text-xs font-semibold text-teal" : label === "Wedding name" ? "font-bold" : ""}>{value}</span>
            </dd>
          </div>
        ))}
      </dl>
      {invite.mode === "signedIn" ? (
        <p className="text-sm text-muted">Signed in as <strong className="text-ink">{invite.email}</strong></p>
      ) : (
        <fieldset disabled={busy} className="min-w-0 space-y-5 text-left">
          {isNew && <label className="form-field">
            <span className={fieldLabel}>Full name</span>
            <input name="displayName" autoComplete="name" required maxLength={120} placeholder="Enter your full name" />
          </label>}
          <label className="form-field">
            <span className={fieldLabel}>Invited email address</span>
            <input name="email" type="email" autoComplete="username" readOnly value={invite.email} className="bg-panel! text-muted!" />
          </label>
          <div>
            <label className={fieldLabel} htmlFor="organizer-password">{isNew ? "Create password" : "Password"}</label>
            <PasswordInput newPassword={isNew} />
          </div>
          {isNew && <div>
            <label className={fieldLabel} htmlFor="confirm-password">Confirm password</label>
            <PasswordInput newPassword confirm />
          </div>}
        </fieldset>
      )}
    </>
  );
}

async function post(path: string, body: object, csrf?: string, signal?: AbortSignal) {
  const response = await fetch("/api/v1/auth/" + path, {
    method: "POST", signal,
    headers: { "Content-Type": "application/json", ...(csrf && { "x-csrf-token": csrf }) },
    body: JSON.stringify(body),
  });
  return { response, result: await response.json() };
}

export default function InvitationPage() {
  const [invite, setInvite] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const token = window.location.hash.slice(1);
    async function load() {
      if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return setInvite({ mode: "unavailable" });
      try {
        const { response, result } = await post("invites/preview", { token }, undefined, controller.signal);
        if (!response.ok) throw new Error();
        if (!controller.signal.aborted) setInvite(result.data);
      } catch {
        if (!controller.signal.aborted) setError("We couldn’t load your invitation. Please try again.");
      }
    }
    void load();
    const reload = () => window.location.reload();
    window.addEventListener("hashchange", reload);
    return () => {
      controller.abort();
      window.removeEventListener("hashchange", reload);
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!invite || busy) return;
    const fields = new FormData(event.currentTarget);
    const switching = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "switch";
    if (!switching && !("email" in invite)) return;
    if (invite.mode === "new" && fields.get("password") !== fields.get("confirmPassword")) {
      return setError("The passwords don’t match. Please enter them again.");
    }
    fields.delete("confirmPassword");
    setBusy(true);
    setError("");
    try {
      const { response, result } = switching
        ? await post("logout", {}, invite.csrf)
        : await post("invites/accept", { ...Object.fromEntries(fields), token: window.location.hash.slice(1) }, invite.csrf);
      if (response.status === 410 || (switching && response.ok) || result.error?.code === "AUTH_REQUIRED" ||
          result.error?.code === "SESSION_CHANGED") return window.location.reload();
      if (response.ok && /^[a-f0-9]{24}$/.test(result.data?.weddingId)) {
        return window.location.replace("/weddings/" + result.data.weddingId + "?joined=1");
      }
      setError(result.error?.message ?? "Please reload this invitation.");
    } catch {
      setError("We couldn’t confirm the change. Reload this invitation to check its status.");
    }
    setBusy(false);
  }

  const accepted = invite?.mode === "accepted";
  return (
    <div className="flex min-h-dvh flex-col bg-[#f6f9ff]">
      <header className="flex items-center justify-between px-5 py-6 sm:px-10">
        <Link href="/" className="font-display text-2xl text-teal sm:text-3xl">Make My Marriage</Link>
        <LoginIcon name="heart" className="size-6" />
      </header>
      <main className="grid flex-1 place-items-center px-4 py-8">
        <form method="post" onSubmit={submit} aria-busy={busy} className="w-full max-w-[560px] space-y-5 rounded-xl border border-line bg-white p-5 text-center wrap-anywhere shadow-xs sm:p-9">
          {!invite ? error ? <button type="button" className={primary} onClick={() => window.location.reload()}>Try Again</button>
            : <p role="status">Checking your invitation…</p> : <>
            <div className={"mx-auto grid size-14 place-items-center rounded-full " +
              ("email" in invite || accepted ? "bg-[#def8f6] text-teal" : "bg-[#ffebe7] text-[#79463e]")}>
              <LoginIcon name={"email" in invite ? "mail" : accepted ? "task" : invite.mode === "mismatch" ? "guests" : "lock"} className="size-6" />
            </div>
            {"email" in invite ? <>
              <InvitationFields invite={invite} busy={busy} />
              <button disabled={busy} className={primary}>
                {busy ? "Please wait…" : invite.mode === "signedIn" ? "Accept Invitation" : invite.mode === "new" ? "Accept Invitation & Join" : "Sign In & Join"}
              </button>
              {invite.mode === "signedIn" && <button disabled={busy} value="switch" className="text-sm text-muted hover:underline">Switch account</button>}
            </> : <>
              <h1 className="font-display text-3xl sm:text-4xl">{messages[invite.mode][0]}</h1>
              <p className="text-muted">{accepted && invite.weddingId ? "You’re already a member of this wedding workspace." : messages[invite.mode][1]}</p>
              {invite.mode === "mismatch" && <button disabled={busy} value="switch" className={primary}>Switch Account</button>}
              {accepted && <Link className={primary} href={invite.weddingId ? "/weddings/" + invite.weddingId : "/weddings"}>
                {invite.weddingId ? "Go to Wedding Workspace" : "Your Weddings"}
              </Link>}
              <Link href="/" className="block rounded-lg border border-line py-3 font-semibold hover:bg-sage">Back to Home</Link>
            </>}
          </>}
          {error && <p role="alert" className="text-sm font-semibold text-red-800">{error}</p>}
        </form>
      </main>
      <footer className="px-6 py-7 text-xs text-muted sm:px-10">© 2026 Make My Marriage. All rights reserved.</footer>
    </div>
  );
}

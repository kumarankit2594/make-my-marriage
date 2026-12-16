"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

const sides = { bride: "Bride’s family", groom: "Groom’s family", both: "Both families" };

export function InviteForm({ weddingId, csrf, counterpart, adminUnavailable }: {
  weddingId: string;
  csrf: string;
  counterpart: "bride" | "groom";
  adminUnavailable: string | null;
}) {
  const path = `/weddings/${weddingId}/members`;
  const [admin, setAdmin] = useState(false);
  const [side, setSide] = useState("bride");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const fields = new FormData(event.currentTarget);
    setSending(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/weddings/${weddingId}/membership-invites`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify(Object.fromEntries(fields)),
      });
      if (response.ok) {
        window.location.replace(`${path}?invited=1`);
        return;
      }
      if (response.status === 401) {
        window.location.assign("/sign-in");
        return;
      }
      const result = await response.json();
      setError(result.error?.message ?? "Unable to send this invitation.");
    } catch {
      setError("We couldn’t confirm delivery. Check the invitation list before trying again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form method="post" onSubmit={send} className="rounded-xl border border-line bg-white p-5 sm:p-8" aria-busy={sending}>
      <fieldset disabled={sending} className="min-w-0 space-y-6">
        <label className="form-field">
          Email address *
          <input name="email" type="email" required maxLength={254} placeholder="e.g., family@example.com" />
        </label>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold">Member role *</legend>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-4 has-checked:border-teal has-checked:bg-sage has-disabled:cursor-default">
            <span className="flex-1 text-sm font-semibold">
              Administrator
              <span className="mt-1 block font-normal text-muted">Share equal control of wedding details, members and workspace deletion.</span>
              {adminUnavailable && <span className="mt-2 block text-xs text-muted">{adminUnavailable}</span>}
            </span>
            <input className="mt-1 size-4 accent-teal" type="radio" name="intendedRole" value="admin" checked={admin} disabled={!!adminUnavailable} onChange={() => setAdmin(true)} />
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-4 has-checked:border-teal has-checked:bg-sage">
            <span className="flex-1 text-sm font-semibold">
              Family Organizer
              <span className="mt-1 block font-normal text-muted">View the wedding workspace and help coordinate family plans.</span>
            </span>
            <input className="mt-1 size-4 accent-teal" type="radio" name="intendedRole" value="organizer" checked={!admin} onChange={() => setAdmin(false)} />
          </label>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Family side *</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {Object.entries(sides).map(([value, label]) => (
              <label key={value} className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-line px-2 text-sm font-medium has-checked:border-teal has-checked:bg-sage has-checked:text-teal has-disabled:cursor-default has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-teal">
                <input type="radio" name="side" className="sr-only" value={value} disabled={admin && value !== counterpart}
                  checked={value === (admin ? counterpart : side)} onChange={() => setSide(value)} />
                {label}
              </label>
            ))}
          </div>
          {admin && <p className="mt-2 text-xs text-muted">The second administrator represents the other family.</p>}
        </fieldset>
        <p className="rounded-lg bg-panel p-4 text-sm text-muted">We’ll email a single-use invitation link to this address. It expires in 7 days.</p>
        {error && <p role="alert" className="text-sm font-semibold text-red-800">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <Link href={path} className="inline-flex min-h-11 items-center rounded-lg border border-line px-5 text-sm font-semibold text-muted hover:bg-sage">Cancel</Link>
          <button type="submit" className="primary-action min-h-11 px-5 disabled:opacity-60">{sending ? "Sending…" : "Send Invitation"}</button>
        </div>
      </fieldset>
    </form>
  );
}

"use client";

import { useRef, useState } from "react";

type Props = {
  weddingId: string;
  csrf: string;
  memberId: string;
  name: string;
  email?: string;
  admin: boolean;
  self: boolean;
  removalId?: string;
};

export function RemoveMember({ weddingId, csrf, memberId, name, email, admin, self, removalId }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (self && !removalId) return null;
  if (!self && removalId) return <span className="text-amber-900">Awaiting approval</span>;

  const label = self ? "Review removal" : admin ? "Request removal" : "Remove";
  const title = self ? "Approve your removal?" : admin ? "Request admin removal?" : "Remove member?";

  async function submit(decline: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    const base = `/api/v1/weddings/${weddingId}`;
    const path = removalId ? `admin-approvals/${removalId}/${decline ? "reject" : "approve"}`
      : admin ? "admin-approvals" : `members/${memberId}`;
    const body = admin && !removalId ? { actionType: "removeAdmin", targetMembershipId: memberId }
      : decline ? {} : { confirm: true };
    try {
      const response = await fetch(`${base}/${path}`, {
        method: admin ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify(body),
      });
      if (response.status === 401) return window.location.replace("/sign-in");
      if (response.ok) {
        if (self && !decline) return window.location.replace("/weddings");
        const flag = decline ? "rejected" : admin ? "requested" : "removed";
        return window.location.replace(`/weddings/${weddingId}/members?membership=${flag}`);
      }
      setError((await response.json()).error?.message ?? "Please refresh the member list.");
    } catch {
      setError("We couldn’t confirm this change. Refresh the member list before trying again.");
    }
    setBusy(false);
  }

  return <>
    <button type="button" aria-label={label + " · " + name}
      className="min-h-11 font-semibold text-red-800 hover:underline"
      onClick={() => { setError(""); dialog.current?.showModal(); }}>{label}</button>
    <dialog ref={dialog} aria-labelledby={"remove-" + memberId} onCancel={e => { if (busy) e.preventDefault(); }}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md space-y-4 rounded-xl bg-white p-6 text-left text-ink shadow-xl backdrop:bg-slate-900/40 backdrop:backdrop-blur-xs">
      <h3 id={"remove-" + memberId} className="font-display text-2xl">{title}</h3>
      <p className="wrap-anywhere"><strong>{name}</strong><br />{email}</p>
      {admin && <p>{self ? "The other administrator has requested your removal. Approving ends your access immediately."
        : "This administrator keeps access until they approve their removal. The request expires in seven days."}</p>}
      <p className="leading-relaxed text-muted">Removal permanently clears this wedding’s membership and invitation details.
        An invitation-only login is also deleted if it has no other weddings. Rejoining requires a new invitation.</p>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 font-semibold">
        <button disabled={busy} onClick={() => dialog.current?.close()} className="min-h-11 rounded-lg border border-line px-4">Cancel</button>
        {self && <button disabled={busy} onClick={() => submit(true)} className="min-h-11 rounded-lg bg-sage px-4 text-teal">Decline</button>}
        <button disabled={busy} onClick={() => submit(false)} className="min-h-11 rounded-lg bg-red-700 px-4 text-white hover:bg-red-800 disabled:opacity-50">
          {busy ? "Please wait…" : self ? "Approve removal" : admin ? "Send request" : "Remove member"}
        </button>
      </div>
    </dialog>
  </>;
}

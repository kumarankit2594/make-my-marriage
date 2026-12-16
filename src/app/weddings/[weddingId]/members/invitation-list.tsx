"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

const statuses = {
  pending: ["Pending", "bg-orange-50 text-orange-900"],
  accepted: ["Accepted", "bg-sage text-teal"],
  expired: ["Expired", "bg-slate-100 text-muted"],
  revoked: ["Revoked", "bg-red-50 text-red-800"],
  deliveryFailed: ["Delivery failed", "bg-red-50 text-red-800"],
};

type Invitation = {
  id: string;
  email: string;
  role: string;
  side: string;
  invited: string;
  expires: string;
  status: keyof typeof statuses;
};

type Action = { invite: Invitation; kind: "resend" | "revoke" };

export function InvitationList({ invitations, weddingId, csrf, canManage }: {
  invitations: Invitation[];
  weddingId: string;
  csrf: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<Action>();
  const [sending, setSending] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const busy = sending || refreshing;
  const revoke = action?.kind === "revoke";
  // The directory is ordered newest first, including closed invitations.
  const latest = new Map(invitations.toReversed().map(invite => [invite.email, invite.id]));

  function confirmAction(invite: Invitation, kind: Action["kind"]) {
    setAction({ invite, kind });
    setNotice("");
    setError("");
    dialog.current?.showModal();
  }

  async function submit() {
    if (!action || busy) return;
    setSending(true);
    try {
      const url = `/api/v1/weddings/${weddingId}/membership-invites/${action.invite.id}/${action.kind}`;
      const response = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: "{}",
      });
      if (response.status === 401) return window.location.assign("/sign-in");
      if (response.ok) {
        setNotice(revoke ? "Invitation revoked. The link is inactive." : "Invitation resent. The new link is valid for seven days.");
      } else {
        const result = await response.json();
        setError(result.error?.message ?? "Unable to update the invitation.");
      }
    } catch {
      setError("We couldn’t confirm the change. Check the latest invitation before trying again.");
    } finally {
      dialog.current?.close();
      setSending(false);
      startTransition(() => router.refresh());
    }
  }

  return (
    <>
      {notice && <p role="status" className="bg-sage px-5 py-3 text-sm font-semibold text-teal">{notice}</p>}
      {error && <p role="alert" className="bg-red-50 px-5 py-3 text-sm font-semibold text-red-800">{error}</p>}
      <table aria-labelledby="invitations" className="block w-full text-left text-sm lg:table lg:table-fixed">
        <thead className="hidden border-b border-line bg-slate-50 text-xs tracking-wide text-muted uppercase lg:table-header-group">
          <tr className="[&>th]:px-3 [&>th]:py-3">
            <th scope="col" className="w-[24%]">Email address</th>
            <th scope="col">Intended role</th>
            <th scope="col">Family side</th>
            <th scope="col">Invited</th>
            <th scope="col">Expires</th>
            <th scope="col">Status</th>
            {canManage && <th scope="col" className="w-40 text-right">Actions</th>}
          </tr>
        </thead>
        <tbody className="block divide-y divide-line lg:table-row-group">
          {invitations.map(invite => {
            const pending = invite.status === "pending";
            const resend = latest.get(invite.email) === invite.id &&
              (pending || invite.status === "expired" || invite.status === "deliveryFailed");
            const [label, color] = statuses[invite.status];
            return (
              <tr key={invite.id} className="grid gap-3 p-5 sm:grid-cols-2 lg:table-row lg:[&>td]:px-3 lg:[&>td]:py-4">
                <td className="font-semibold wrap-anywhere sm:col-span-2">{invite.email}</td>
                <td>{invite.role}</td>
                <td>{invite.side}</td>
                <td><span className="lg:hidden">Invited </span>{invite.invited}</td>
                <td><span className="lg:hidden">Expires </span>{invite.expires}</td>
                <td><span className={"inline-block rounded-full px-2 py-1 text-xs font-semibold " + color}>{label}</span></td>
                {canManage && <td className="lg:text-right">
                  {resend && <button disabled={busy} aria-label={"Resend invitation to " + invite.email}
                    onClick={() => confirmAction(invite, "resend")}
                    className="min-h-11 px-2 font-semibold text-teal hover:underline disabled:opacity-50">Resend</button>}
                  {pending && <button disabled={busy} aria-label={"Revoke invitation to " + invite.email}
                    onClick={() => confirmAction(invite, "revoke")}
                    className="min-h-11 px-2 font-semibold text-red-800 hover:underline disabled:opacity-50">Revoke</button>}
                  {!pending && !resend && <span className="hidden text-muted lg:inline">—</span>}
                </td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      <dialog ref={dialog} aria-labelledby="action-title" aria-describedby="action-copy"
        onCancel={event => { if (sending) event.preventDefault(); }}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-white p-6 text-ink shadow-xl backdrop:bg-slate-900/40 backdrop:backdrop-blur-xs">
        <button aria-label="Close" disabled={sending} onClick={() => dialog.current?.close()}
          className="absolute top-2 right-2 size-11 text-2xl text-muted">×</button>
        <span aria-hidden="true" className={"grid size-10 place-items-center rounded-full text-xl " +
          (revoke ? "bg-red-50 text-red-700" : "bg-sage text-teal")}>{revoke ? "⚠" : "✉"}</span>
        <h3 id="action-title" className="mt-4 font-display text-2xl">{revoke ? "Revoke invitation?" : "Resend invitation?"}</h3>
        <div id="action-copy" className="mt-3 space-y-2 text-sm leading-relaxed text-muted wrap-anywhere">
          <p>{revoke ? "Revoke the invitation sent to " : "Send a new seven-day invitation to "}<strong>{action?.invite.email}</strong>?</p>
          <p>{revoke ? "The invitation link will stop working immediately. You can send a new invitation later."
            : "This replaces the previous link immediately, even if email delivery fails."}</p>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-3 text-sm font-semibold">
          <button disabled={sending} onClick={() => dialog.current?.close()} className="min-h-11 rounded-lg border border-line px-4 hover:bg-sage">Cancel</button>
          <button disabled={busy} onClick={submit} className={"min-h-11 rounded-lg px-4 text-white disabled:opacity-60 " +
            (revoke ? "bg-red-700 hover:bg-red-800" : "bg-teal hover:bg-teal-hover")}>
            {sending ? "Please wait…" : revoke ? "Revoke Invitation" : "Resend Invitation"}
          </button>
        </div>
      </dialog>
    </>
  );
}

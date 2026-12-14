"use client";

import { useRef, useState } from "react";

export function DeleteWorkspace({ id, title, date, csrf }: {
  id: string;
  title: string;
  date: string;
  csrf: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setError("");
    setPending(true);
    try {
      const response = await fetch(`/api/v1/weddings/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ confirm: true }),
      });
      if (response.ok) {
        window.location.replace("/weddings?deleted=1");
        return;
      }
      if (response.status === 401) {
        window.location.assign("/sign-in");
        return;
      }
      const result = await response.json();
      setError(result.error?.message ?? "The workspace could not be deleted. Please try again.");
    } catch {
      setError("The workspace could not be deleted. Please try again.");
    }
    setPending(false);
  }

  return (
    <>
      <button type="button" className="min-h-11 rounded-lg px-4 text-sm font-semibold text-red-800 hover:bg-red-50" onClick={() => {
        setError("");
        dialog.current?.showModal();
      }}>
        Delete workspace
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="delete-heading"
        aria-describedby="delete-description"
        onCancel={event => { if (pending) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-line bg-white p-6 text-ink shadow-xl backdrop:bg-ink/45"
      >
        <h2 id="delete-heading" className="font-display text-2xl">Delete this workspace?</h2>
        <p className="mt-3 font-semibold break-words">{title}</p>
        <p className="mt-1 text-sm text-muted">{date} · Workspace ending in {id.slice(-8)}</p>
        <p id="delete-description" className="mt-4 text-sm leading-relaxed text-muted">
          This removes the workspace from everyone’s wedding list and blocks access through its link.
        </p>
        {error && <p role="alert" className="mt-4 text-sm font-semibold text-red-800">{error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" autoFocus disabled={pending} onClick={() => dialog.current?.close()} className="min-h-11 rounded-lg border border-line px-4 text-sm font-semibold hover:bg-sage disabled:opacity-60">
            Cancel
          </button>
          <button type="button" disabled={pending} onClick={remove} className="min-h-11 rounded-lg bg-red-800 px-4 text-sm font-semibold text-white hover:bg-red-900 disabled:opacity-60">
            {pending ? "Deleting…" : "Confirm deletion"}
          </button>
        </div>
      </dialog>
    </>
  );
}

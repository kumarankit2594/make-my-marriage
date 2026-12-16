"use client";

import { useEffect, useState } from "react";

export function WorkspaceNotice({ flag, message }: { flag: "created" | "deleted" | "updated" | "invited" | "joined" | "membership"; message: string }) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete(flag);
    window.history.replaceState(null, "", url);
  }, [flag]);

  if (dismissed) return null;

  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-line bg-sage px-5 py-2">
      <p role="status" className="flex items-center gap-3 text-sm font-medium">
        <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-full border border-teal text-xs text-teal">✓</span>
        {message}
      </p>
      <button type="button" aria-label="Dismiss confirmation" onClick={() => setDismissed(true)} className="grid size-11 shrink-0 place-items-center rounded-md text-xl text-muted hover:bg-white hover:text-teal">
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

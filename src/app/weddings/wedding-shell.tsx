import Link from "next/link";
import type { ReactNode } from "react";
import { WorkspaceForm } from "../workspace-form";

export function MemberAvatar({ displayName }: { displayName: string }) {
  const initials = displayName.trim().split(/\s+/).slice(0, 2)
    .map(part => [...part][0]).join("").toLocaleUpperCase("en-IN");
  return (
    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-sage text-xs font-semibold text-teal">
      {initials}
    </span>
  );
}

export function WeddingShell({ displayName, csrf, children }: {
  displayName: string;
  csrf: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#f4f7fc]">
      <header className="border-b border-line">
        <div className="page-width flex min-h-[4.5rem] flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2">
          <Link href="/weddings" className="font-display text-[clamp(1.5rem,3vw,1.875rem)] leading-tight text-teal">
            Make My Marriage
          </Link>
          <div className="flex min-w-0 items-center gap-3 sm:gap-5">
            <MemberAvatar displayName={displayName} />
            <span className="min-w-0 text-sm font-semibold break-words">{displayName}</span>
            <div className="shrink-0 border-l border-line pl-2 sm:pl-4">
              <WorkspaceForm kind="signOut" csrf={csrf} submitClassName="bg-transparent text-muted hover:bg-sage hover:text-teal" />
            </div>
          </div>
        </div>
      </header>
      {children}
      <footer className="border-t border-line">
        <p className="page-width py-6 text-xs text-muted">© {new Date().getFullYear()} Make My Marriage. All rights reserved.</p>
      </footer>
    </div>
  );
}

export function BackToWeddings() {
  return (
    <Link href="/weddings" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted hover:text-teal hover:underline">
      <span aria-hidden="true">←</span> Back to Your Weddings
    </Link>
  );
}

export function LotusMark() {
  return (
    <span aria-hidden="true" className="relative inline-block h-8 w-9 shrink-0 text-teal">
      <span className="absolute bottom-[6px] left-1/2 h-[18px] w-[11px] -translate-x-1/2 rounded-[85%_0_85%_0] border border-current rotate-[-35deg]" />
      <span className="absolute bottom-[5px] left-[5px] h-[12px] w-[14px] rotate-[8deg] rounded-[0_85%_0_85%] border border-current" />
      <span className="absolute right-[5px] bottom-[5px] h-[12px] w-[14px] -rotate-[8deg] rounded-[85%_0_85%_0] border border-current" />
      <span className="absolute inset-x-[7px] bottom-[2px] border-b border-current" />
    </span>
  );
}

export function formatWeddingDate(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone }).format(date);
}

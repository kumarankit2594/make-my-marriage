import Link from "next/link";
import { redirect } from "next/navigation";
import { csrfToken } from "@/modules/auth/service";
import { listWeddings } from "@/modules/weddings/service";
import { currentSession } from "@/server/http";
import { formatWeddingDate, LotusMark, WeddingShell } from "./wedding-shell";
import { WorkspaceNotice } from "./workspace-notice";

function CreateWeddingLink() {
  return (
    <Link href="/weddings/new" className="primary-action min-h-11 gap-2 px-6">
      <span aria-hidden="true" className="text-lg leading-none">+</span> Create Wedding
    </Link>
  );
}

export default async function WeddingsPage({ searchParams }: PageProps<"/weddings">) {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  const weddings = await listWeddings(session.user._id);
  const canCreateWedding = session.user.canCreateWedding;
  const { deleted } = await searchParams;

  return (
    <WeddingShell displayName={session.user.displayName} csrf={csrfToken(session.token)}>
      {deleted === "1" && (
        <div className="page-width w-full max-w-3xl pt-6">
          <WorkspaceNotice flag="deleted" message="Wedding workspace deleted." />
        </div>
      )}
      {weddings.length === 0 ? (
        <main className="page-width flex flex-1 flex-col items-center justify-center py-16 text-center">
          <div className="mb-7 grid size-20 place-items-center rounded-full border border-line bg-sage">
            <LotusMark />
          </div>
          <h1 className="section-heading">Your weddings</h1>
          <p className="mt-3 max-w-md leading-relaxed text-muted">
            {canCreateWedding
              ? "Create a shared wedding workspace where both families can plan ceremonies, guests, and responsibilities together."
              : "You don’t have a wedding workspace yet."}
          </p>
          {canCreateWedding && <div className="mt-7"><CreateWeddingLink /></div>}
        </main>
      ) : (
        <main className="page-width w-full max-w-5xl flex-1 py-12 sm:py-16">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <h1 className="section-heading">Your weddings</h1>
            {canCreateWedding && <CreateWeddingLink />}
          </div>
          <ul className="mt-8 grid gap-5 sm:grid-cols-2">
            {weddings.map(wedding => (
              <li key={wedding.id} className="flex min-w-0 flex-col items-start rounded-xl border border-line bg-white p-6">
                <h2 className="font-display text-2xl wrap-anywhere">{wedding.title}</h2>
                <p className="mt-2 text-sm wrap-anywhere text-muted">{wedding.couple.brideName} &amp; {wedding.couple.groomName}</p>
                <p className="mt-2 mb-5 text-sm text-muted">{formatWeddingDate(wedding.primaryDateAt, wedding.timeZone)}</p>
                <Link href={`/weddings/${wedding.id}`} className="mt-auto inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-teal hover:underline">
                  Open Workspace <span className="sr-only">for {wedding.title}</span><span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </main>
      )}
    </WeddingShell>
  );
}

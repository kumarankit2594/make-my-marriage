import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { csrfToken } from "@/modules/auth/service";
import { getWeddingWorkspace } from "@/modules/weddings/invitations";
import { currentSession } from "@/server/http";
import { BackToWeddings, formatWeddingDate, LotusMark, WeddingShell } from "../wedding-shell";
import { WorkspaceNotice } from "../workspace-notice";
import { DeleteWorkspace } from "./delete-workspace";

export default async function WeddingPage({ params, searchParams }: PageProps<"/weddings/[weddingId]">) {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  const { weddingId } = await params;
  const workspace = await getWeddingWorkspace(session.user._id, weddingId);
  if (!workspace) notFound();
  const { wedding, counts } = workspace;
  const { created, updated, joined } = await searchParams;
  const notice = joined === "1" ? "joined" : updated === "1" ? "updated" : created === "1" ? "created" : null;
  const csrf = csrfToken(session.token);
  const weddingDate = formatWeddingDate(wedding.primaryDateAt, wedding.timeZone);

  return (
    <WeddingShell displayName={session.user.displayName} csrf={csrf}>
      <main className="page-width flex w-full flex-1 flex-col pt-4 pb-10">
        <div className="self-start"><BackToWeddings /></div>
        {notice && (
          <div className="mx-auto mt-2 w-full max-w-3xl">
            <WorkspaceNotice flag={notice} message={notice === "joined" ? "Invitation accepted. You’ve joined this wedding." : notice === "updated" ? "Wedding details updated." : "Your wedding workspace is ready."} />
          </div>
        )}
        <div className="flex flex-1 items-center justify-center py-10">
          <section className="flex w-full max-w-3xl min-w-0 flex-col items-center rounded-xl border border-line bg-white px-6 py-14 text-center sm:py-16" aria-labelledby="wedding-heading">
            <LotusMark />
            <p className="mt-4 rounded-full bg-sage px-3 py-1 text-xs font-semibold capitalize text-teal">{wedding.status}</p>
            <h1 id="wedding-heading" className="mt-4 max-w-full font-display text-[clamp(2rem,5vw,3.25rem)] leading-tight break-words">{wedding.title}</h1>
            <p className="mt-3 max-w-full break-words text-muted">{wedding.couple.brideName} &amp; {wedding.couple.groomName}</p>
            <div className="my-7 w-12 border-t border-line" />
            <dl>
              <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Wedding date</dt>
              <dd className="mt-1 font-display text-2xl text-teal">{weddingDate}</dd>
            </dl>
            {counts && (
              <>
                <p className="mt-3 text-sm text-muted">
                  {counts.active} {counts.active === 1 ? "member" : "members"} · {counts.pending} pending {counts.pending === 1 ? "invitation" : "invitations"}
                </p>
                <div className="mt-7 flex flex-wrap justify-center gap-3">
                  {wedding.status !== "archived" && (
                    <Link href={`/weddings/${wedding.id}/edit`} className="inline-flex min-h-11 items-center rounded-lg border border-line px-5 text-sm font-semibold text-teal hover:bg-sage">
                      Edit wedding
                    </Link>
                  )}
                  <Link href={`/weddings/${wedding.id}/members`} className="inline-flex min-h-11 items-center rounded-lg border border-line px-5 text-sm font-semibold text-teal hover:bg-sage">
                    Members &amp; Invitations
                  </Link>
                </div>
                <div className="mt-6 border-t border-line px-5 pt-3">
                  <DeleteWorkspace id={wedding.id} title={wedding.title} date={weddingDate} csrf={csrf} />
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </WeddingShell>
  );
}

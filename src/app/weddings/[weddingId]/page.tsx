import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { csrfToken } from "@/modules/auth/service";
import { getWedding } from "@/modules/weddings/service";
import { currentSession } from "@/server/http";
import { WorkspaceForm } from "../../workspace-form";

export default async function WeddingPage({ params }: PageProps<"/weddings/[weddingId]">) {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  const { weddingId } = await params;
  const wedding = await getWedding(session.user._id, weddingId);
  if (!wedding) notFound();
  const primaryDate = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long", timeZone: wedding.timeZone,
  }).format(wedding.primaryDateAt);

  return (
    <main className="page-width py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link href="/weddings" className="font-semibold text-teal hover:underline">Your weddings</Link>
        <WorkspaceForm kind="signOut" csrf={csrfToken(session.token)} />
      </div>
      <section className="max-w-2xl rounded-2xl border border-line bg-white p-6 sm:p-8">
        <h1 className="section-heading">{wedding.title}</h1>
        <p className="mt-2 text-lg text-muted">{wedding.couple.brideName} &amp; {wedding.couple.groomName}</p>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm font-semibold text-muted">Wedding date</dt>
            <dd>{primaryDate}</dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-muted">Workspace status</dt>
            <dd className="capitalize">{wedding.status}</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}

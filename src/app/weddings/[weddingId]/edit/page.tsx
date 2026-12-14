import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { csrfToken } from "@/modules/auth/service";
import { getWedding } from "@/modules/weddings/service";
import { currentSession } from "@/server/http";
import { WeddingShell } from "../../wedding-shell";
import { EditWeddingForm } from "./edit-wedding-form";

export default async function EditWeddingPage({ params }: PageProps<"/weddings/[weddingId]/edit">) {
  const session = await currentSession();
  if (!session) redirect("/sign-in");

  const { weddingId } = await params;
  const wedding = await getWedding(session.user._id, weddingId);
  if (!wedding || wedding.role !== "admin") notFound();
  const path = `/weddings/${wedding.id}`;
  if (wedding.status === "archived") redirect(path);

  const csrf = csrfToken(session.token);
  const primaryDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: wedding.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(wedding.primaryDateAt);

  return (
    <WeddingShell displayName={session.user.displayName} csrf={csrf}>
      <main className="page-width flex w-full flex-1 items-center justify-center py-10 sm:py-14">
        <section aria-labelledby="edit-heading" className="w-full max-w-[36rem] rounded-xl border border-line bg-white p-6 sm:p-8">
          <Link href={path} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted hover:text-teal hover:underline">
            <span aria-hidden="true">←</span> Back to Wedding Workspace
          </Link>
          <h1 id="edit-heading" className="section-heading mt-2">Edit wedding</h1>
          <p className="mt-2 mb-7 text-sm text-muted">Update the details for your shared wedding workspace.</p>
          <EditWeddingForm id={wedding.id} csrf={csrf} version={wedding.version} values={{
            title: wedding.title,
            ...wedding.couple,
            primaryDate,
          }} />
        </section>
      </main>
    </WeddingShell>
  );
}

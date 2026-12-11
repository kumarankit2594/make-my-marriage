import Link from "next/link";
import { redirect } from "next/navigation";
import { csrfToken } from "@/modules/auth/service";
import { listWeddings } from "@/modules/weddings/service";
import { currentSession } from "@/server/http";
import { WorkspaceForm } from "../workspace-form";

export default async function WeddingsPage() {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  const weddings = await listWeddings(session.user._id);

  return (
    <main className="page-width py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/" className="text-sm font-semibold text-teal">Make My Marriage</Link>
          <h1 className="section-heading mt-2">Your weddings</h1>
          <p className="mt-2 text-muted">Signed in as {session.user.displayName}</p>
        </div>
        <WorkspaceForm kind="signOut" csrf={csrfToken(session.token)} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-white p-6" aria-labelledby="workspaces-heading">
          <h2 id="workspaces-heading" className="text-xl font-bold">Workspaces</h2>
          {weddings.length ? (
            <ul className="mt-3 divide-y divide-line">
              {weddings.map(wedding => (
                <li key={wedding.id} className="py-3">
                  <Link href={`/weddings/${wedding.id}`} className="font-semibold text-teal hover:underline">
                    {wedding.title}
                  </Link>
                  <p className="text-sm text-muted">{wedding.couple.brideName} &amp; {wedding.couple.groomName}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-muted">You don’t have a wedding workspace yet.</p>}
        </section>
        {session.user.canCreateWedding && (
          <section className="rounded-2xl border border-line bg-white p-6" aria-labelledby="create-heading">
            <h2 id="create-heading" className="mb-4 text-xl font-bold">Create a wedding</h2>
            <WorkspaceForm kind="create" csrf={csrfToken(session.token)}>
              <label className="form-field">
                Wedding name
                <input name="title" required minLength={2} maxLength={150} />
              </label>
              <label className="form-field">
                Bride’s name
                <input name="brideName" required maxLength={120} />
              </label>
              <label className="form-field">
                Groom’s name
                <input name="groomName" required maxLength={120} />
              </label>
              <label className="form-field">
                Wedding date (India Standard Time)
                <input name="primaryDate" type="date" required />
              </label>
              <label className="form-field">
                Your family side
                <select name="side" required defaultValue="">
                  <option value="" disabled>Select a side</option>
                  <option value="bride">Bride’s family</option>
                  <option value="groom">Groom’s family</option>
                </select>
              </label>
            </WorkspaceForm>
          </section>
        )}
      </div>
    </main>
  );
}

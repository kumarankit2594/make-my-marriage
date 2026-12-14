import { redirect } from "next/navigation";
import { csrfToken } from "@/modules/auth/service";
import { currentSession } from "@/server/http";
import { WorkspaceForm } from "../../workspace-form";
import { BackToWeddings, WeddingShell } from "../wedding-shell";

export default async function CreateWeddingPage() {
  const session = await currentSession();
  if (!session) redirect("/sign-in");
  if (!session.user.canCreateWedding) redirect("/weddings");
  const csrf = csrfToken(session.token);

  return (
    <WeddingShell displayName={session.user.displayName} csrf={csrf}>
      <main className="page-width flex w-full flex-1 items-center justify-center py-10 sm:py-14">
        <section aria-labelledby="create-heading" className="w-full max-w-[36rem] rounded-xl border border-line bg-white p-6 sm:p-8">
          <BackToWeddings />
          <h1 id="create-heading" className="section-heading mt-2">Create a wedding</h1>
          <p className="mt-2 mb-7 text-sm text-muted">Share a few essential details to set up your shared family workspace.</p>
          <WorkspaceForm kind="create" csrf={csrf} submitClassName="mt-2 w-full">
            <label className="form-field">
              <span>Wedding name <span aria-hidden="true" className="text-teal">*</span></span>
              <input name="title" required minLength={2} maxLength={150} placeholder="e.g., Aarav & Priya’s Wedding" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="form-field">
                <span>Bride’s name <span aria-hidden="true" className="text-teal">*</span></span>
                <input name="brideName" required maxLength={120} placeholder="e.g., Priya Kapoor" />
              </label>
              <label className="form-field">
                <span>Groom’s name <span aria-hidden="true" className="text-teal">*</span></span>
                <input name="groomName" required maxLength={120} placeholder="e.g., Aarav Mehta" />
              </label>
            </div>
            <label className="form-field">
              <span>Wedding date <span aria-hidden="true" className="text-teal">*</span></span>
              <input name="primaryDate" type="date" required aria-describedby="wedding-date-help" />
              <span id="wedding-date-help" className="text-xs font-normal text-muted">Uses India Standard Time (IST)</span>
            </label>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Your family side <span aria-hidden="true" className="text-teal">*</span></legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-line px-4 py-2 text-sm has-checked:border-teal has-checked:bg-sage">
                  <input type="radio" name="side" value="bride" required className="size-4 accent-teal" /> Bride’s family
                </label>
                <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-line px-4 py-2 text-sm has-checked:border-teal has-checked:bg-sage">
                  <input type="radio" name="side" value="groom" required className="size-4 accent-teal" /> Groom’s family
                </label>
              </div>
            </fieldset>
          </WorkspaceForm>
        </section>
      </main>
    </WeddingShell>
  );
}

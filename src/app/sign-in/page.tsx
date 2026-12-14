import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentSession } from "@/server/http";
import { WorkspaceForm } from "../workspace-form";
import { LoginIcon } from "./icons";
import { PasswordInput } from "./password-input";
import { WorkspacePreview } from "./workspace-preview";

const notoSerif = localFont({
  src: "../fonts/noto-serif.woff2",
  weight: "400",
  variable: "--font-organizer-serif",
  display: "swap",
});

export const metadata: Metadata = { title: "Family Sign In | Make My Marriage" };

export default async function SignInPage() {
  if (await currentSession()) redirect("/weddings");

  return (
    <div className={`${notoSerif.variable} min-h-screen bg-[#f7f9ff]`}>
      <header className="border-b border-ink/5 shadow-xs">
        <div className="page-width flex min-h-20 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
          <Link href="/" className="flex items-center gap-2 text-xl text-[#004342] sm:text-2xl font-[family-name:var(--font-organizer-serif)]">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#004342] text-white">
              <LoginIcon name="heart" className="size-4" />
            </span>
            Make My Marriage
          </Link>
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold hover:text-teal hover:underline">
            <LoginIcon name="left" />
            Back to Home
          </Link>
        </div>
      </header>

      <main className="page-width pt-6 pb-8 sm:pt-8 sm:pb-12">
        <div className="grid overflow-hidden rounded-xl bg-white shadow-xl shadow-ink/10 lg:grid-cols-2">
          <section aria-labelledby="sign-in-heading" className="flex flex-col justify-between gap-10 p-6 sm:p-10 xl:p-12">
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-[.18em] text-muted uppercase">
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-teal" />
                Your Wedding Workspace
              </p>
              <h1 id="sign-in-heading" className="mb-2 text-[26px] leading-tight tracking-tight sm:text-[32px] font-[family-name:var(--font-organizer-serif)]">
                Welcome Back.
              </h1>
              <p className="mb-8 text-sm leading-relaxed text-muted">Sign in to continue planning your beautiful celebration.</p>

              <WorkspaceForm kind="signIn" submitClassName="mt-2 h-12 w-full gap-2 text-base capitalize" submitIcon={<LoginIcon name="right" />}>
                <div>
                  <label htmlFor="organizer-email" className="mb-1.5 block text-xs font-semibold tracking-wider text-muted uppercase">Email Address</label>
                  <div className="relative">
                    <LoginIcon name="mail" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
                    <input
                      id="organizer-email"
                      name="email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="username"
                      placeholder="you@example.com"
                      className="h-12 w-full rounded-lg border border-[#e5e9e7] bg-white pr-4 pl-10 shadow-xs placeholder:text-muted/80 focus:border-teal"
                    />
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2">
                    <label htmlFor="organizer-password" className="text-xs font-semibold tracking-wider text-muted uppercase">Password</label>
                    <a href="#organizer-help" className="text-xs font-semibold text-teal hover:underline">Forgot Password?</a>
                  </div>
                  <PasswordInput />
                </div>
              </WorkspaceForm>

              <div id="organizer-help" className="mt-8 rounded-lg bg-[#f5f8fb] p-4">
                <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
                  <LoginIcon name="envelopeCheck" className="size-4 shrink-0 text-muted" />
                  New to Make My Marriage?
                </h2>
                <p className="text-[13px] leading-relaxed text-muted">
                  Sign in with your email and a password of at least 12 characters to create your account.
                  Contact your wedding administrator if you need help with an existing workspace.
                </p>
              </div>

              <div className="mt-4 flex items-start gap-3 rounded-xl bg-[#eaf0f8] p-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-teal/10 text-teal">
                  <LoginIcon name="envelopeCheck" className="size-5" />
                </span>
                <div>
                  <h2 className="mb-1 text-base font-semibold">Attending a celebration?</h2>
                  <p className="text-[13px] leading-relaxed text-muted">
                    Open the personal RSVP link sent by your hosts. Ask them to resend it if you can’t find it.
                  </p>
                </div>
              </div>
            </div>

            <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
              <LoginIcon name="shield" className="size-4 shrink-0" />
              Private access for wedding administrators and organizers.
            </p>
          </section>

          <WorkspacePreview />
        </div>
      </main>

      <footer className="page-width flex flex-wrap items-center justify-between gap-2 pb-6 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><LoginIcon name="lock" /> Private wedding workspace</span>
        <span>© Make My Marriage</span>
      </footer>
    </div>
  );
}

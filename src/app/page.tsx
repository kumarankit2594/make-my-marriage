import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { currentSession } from "@/server/http";
import DashboardPreview from "./dashboard-preview";
import weddingPhoto from "./wedding-hero.jpg";

const icons = {
  heart: "M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6l1.2 1.2L12 21l7.6-7.6 1.2-1.2a5.4 5.4 0 0 0 0-7.6Z",
  guests: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-3.9M15 3.1a4 4 0 0 1 0 7.8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  calendar: "M8 3v4m8-4v4M4 10h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2 9h2m4 0h2m-8 3h2",
  expenses: "M2 8h16v12H2zm4-4h16v12m-12-5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  vendors: "M15 7h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h4m0 0V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2m-6 0h6M3 13h18m-11 0v2h4v-2",
  tasks: "m9 11 3 3L22 4m-2 8a8 8 0 1 1-4.5-7.2",
  reminders: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0",
  lock: "M7 10V8a5 5 0 0 1 10 0v2M5 10h14v11H5z",
};

const features = [
  { icon: "guests", title: "Guest Management", description: "Organize guests, invitations, and RSVP confirmations for invited households.", link: "Guest overview", target: "guest-overview" },
  { icon: "calendar", title: "Event Planning", description: "Plan ceremonies, schedules, and wedding itineraries.", link: "Master itinerary", target: "ceremony-itinerary" },
  { icon: "expenses", title: "Expense Tracking", description: "Keep track of expenses, payments, and outstanding dues.", link: "Expense ledger", target: "vendor-payments" },
  { icon: "vendors", title: "Vendor Management", description: "Manage vendor contacts, bookings, and payment milestones.", link: "Vendor milestones", target: "vendor-payments" },
  { icon: "tasks", title: "Task Management", description: "Assign responsibilities and stay on top of deadlines.", link: "Assigned tasks", target: "assigned-tasks" },
  { icon: "reminders", title: "Notifications & Reminders", description: "Stay up to date on upcoming ceremonies, open tasks, and payments due.", link: "Example reminders", target: "workspace-reminder" },
] as const;

const introduction = [
  { icon: "calendar", title: "Everything in One Place", description: "Manage each ceremony, guest list, and vendor booking from one workspace." },
  { icon: "guests", title: "Plan Together", description: "Bring both families together with equal admin control and clear responsibilities." },
  { icon: "tasks", title: "Stay in Control", description: "See open tasks, guest confirmations, and vendor payments as plans come together." },
] as const;

const workspaceMetrics = [
  { label: "Confirmed guests", value: "325 / 500", detail: "Main ceremony" },
  { label: "Upcoming events", value: "5 events", detail: "Next: Mehendi · Dec 18" },
  { label: "Pending tasks", value: "18 tasks", detail: "4 due this week" },
  { label: "Vendor payments due", value: "₹1,20,000", detail: "Catering · Installment 2" },
] as const;

const familyRoles = [
  { name: "Bride’s family", responsibilities: ["Share invitations and track household RSVPs.", "Coordinate the Mehendi and bridal entry.", "Follow up on stage décor and florist bookings."] },
  { name: "Groom’s family", responsibilities: ["Coordinate the Baraat and Sangeet lineup.", "Track vendor due dates and payments.", "Assign ceremony tasks and follow up on deadlines."] },
];

const steps = [
  { icon: "calendar", title: "Set Up Your Wedding", description: "Add your celebration dates and invite the other family admin and organizers." },
  { icon: "tasks", title: "Organize Everything", description: "Plan ceremonies, assign tasks, track vendor installments, and review household RSVPs." },
  { icon: "heart", title: "Celebrate With Confidence", description: "Keep the latest schedules and responsibilities in one place as the wedding approaches." },
] as const;

function Icon({ name, className }: { name: keyof typeof icons; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  );
}

function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-teal sm:text-lg">
      <Icon name="heart" className="size-5 shrink-0" />
      Make My Marriage
    </span>
  );
}

function FamilyLink({ signedIn, className }: { signedIn: boolean; className: string }) {
  return (
    <Link href={signedIn ? "/weddings" : "/sign-in"} className={className}>
      {signedIn ? "Go to Your Weddings" : "Family Sign In"}
    </Link>
  );
}

function Notice({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div id={id} popover="auto" role="dialog" aria-labelledby={`${id}-heading`} className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-line bg-white p-6 text-ink shadow-xl backdrop:bg-ink/50">
      <h2 id={`${id}-heading`} className="font-display text-2xl">{title}</h2>
      <p className="mt-3 leading-relaxed text-muted">{children}</p>
      <button type="button" popoverTarget={id} popoverTargetAction="hide" className="primary-action mt-5 min-h-11 px-4">Close</button>
    </div>
  );
}

export default async function Home() {
  const signedIn = Boolean(await currentSession());

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-20 focus:rounded-lg focus:bg-white focus:p-3">
        Skip to main content
      </a>
      <header className="sticky top-0 z-10 border-b border-line bg-ivory/95 backdrop-blur">
        <div className="page-width flex min-h-20 flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3">
          <Wordmark />
          <nav aria-label="Main navigation" className="order-last flex w-full flex-wrap items-center gap-2 text-sm font-semibold text-teal md:order-none md:w-auto md:gap-4">
            <a className="inline-flex min-h-9 items-center px-1 hover:underline" href="#features">Features</a>
            <a className="inline-flex min-h-9 items-center px-1 hover:underline" href="#how-it-works">How It Works</a>
            <a className="inline-flex min-h-9 items-center px-1 hover:underline" href="#why-make-my-marriage">Why Make My Marriage</a>
          </nav>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-3">
            <button type="button" popoverTarget="guest-portal" aria-haspopup="dialog" className="min-h-11 rounded-lg px-2 text-sm font-semibold text-teal hover:bg-sage">Guest Portal</button>
            <FamilyLink signedIn={signedIn} className="primary-action min-h-11 px-3 sm:px-4" />
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <section aria-labelledby="home-heading" className="page-width grid gap-8 py-12 sm:py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-10 lg:py-22">
          <div>
            <p className="mb-5 inline-flex rounded-full border border-line bg-sage px-3.5 py-2 text-xs font-bold tracking-wide text-teal sm:text-sm">
              The modern way to manage Indian weddings
            </p>
            <h1 id="home-heading" className="max-w-[15ch] font-display text-[clamp(2.5rem,5.25vw,4rem)] leading-[1.08] tracking-tight">
              Every Detail. One Beautiful Celebration.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              From managing guests and planning ceremonies to coordinating vendors and tracking expenses, Make My Marriage brings every wedding detail together in one shared workspace.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <FamilyLink signedIn={signedIn} className="primary-action min-h-12 px-5" />
              <a href="#features" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-line px-5 text-sm font-semibold text-teal hover:bg-sage">Explore Features</a>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted">Invited guests, open the link sent by your hosts.</p>
          </div>

          <div className="grid min-w-0 items-stretch gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <aside aria-label="Example wedding workspace" className="overflow-hidden rounded-2xl border border-line bg-white shadow-lg shadow-teal/10">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-panel-line bg-panel px-4 py-3">
                <span aria-hidden="true" className="flex gap-1.5"><i className="size-2.5 rounded-full bg-rose-400" /><i className="size-2.5 rounded-full bg-amber-300" /><i className="size-2.5 rounded-full bg-emerald-300" /></span>
                <span className="text-xs font-bold text-teal">Example Workspace</span>
              </div>
              <div className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><h2 className="text-base font-bold">Aarav &amp; Priya Wedding Workspace</h2><p className="text-xs text-muted">Udaipur · Shared family workspace</p></div>
                  <span className="rounded-full bg-sage px-2 py-1 text-xs font-bold text-teal">45 days remaining</span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-2.5">
                  {workspaceMetrics.map(({ label, value, detail }) => (
                    <div key={label} className="rounded-xl border border-panel-line bg-panel px-3 py-2.5">
                      <dt className="text-xs text-muted">{label}</dt><dd className="mt-1 font-bold text-teal">{value}</dd><dd className="text-xs text-muted">{detail}</dd>
                    </div>
                  ))}
                </dl>
                <p id="workspace-reminder" className="mt-3 flex items-center gap-2 rounded-lg bg-sage p-2.5 text-xs font-semibold text-teal"><Icon name="reminders" className="size-4 shrink-0" /> Mehendi venue details updated</p>
              </div>
            </aside>
            <figure className="relative min-h-72 overflow-hidden rounded-2xl bg-sage shadow-lg shadow-teal/10">
              <Image src={weddingPhoto} alt="An Indian wedding couple smiling together in ivory attire" sizes="(min-width: 1024px) 250px, (min-width: 640px) 320px, calc(100vw - 40px)" className="object-cover" fill preload />
              <figcaption className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent px-4 pt-12 pb-4 text-white">
                <span className="block text-xs font-semibold text-white/85">Example wedding</span><span className="font-semibold">Aarav &amp; Priya</span>
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="why-make-my-marriage" aria-labelledby="why-heading" className="bg-sage">
          <div className="page-width py-14 sm:py-18">
            <h2 id="why-heading" className="section-heading">Wedding planning shouldn’t feel overwhelming.</h2>
            <p className="mt-3 max-w-2xl text-muted">Bring your guests, ceremonies, vendors, expenses, and responsibilities together in one place.</p>
            <ul className="mt-8 grid gap-5 md:grid-cols-3">
              {introduction.map(({ icon, title, description }) => (
                <li key={title} className="rounded-xl border border-line bg-white p-6">
                  <Icon name={icon} className="mb-4 size-10 rounded-lg bg-sage p-2.5 text-teal" />
                  <h3 className="text-lg font-bold">{title}</h3><p className="mt-2 text-muted">{description}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="features" aria-labelledby="features-heading">
          <div className="page-width py-14 sm:py-20">
            <h2 id="features-heading" className="section-heading">
              Everything You Need to Plan Beautifully.
            </h2>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:mt-10 lg:grid-cols-3">
              {features.map(({ icon, title, description, link, target }) => (
                <li key={title} className="rounded-xl border border-line bg-white p-6 shadow-xs">
                  <div className="mb-4 grid size-11 place-items-center rounded-lg bg-sage text-teal">
                    <Icon name={icon} className="size-6" />
                  </div>
                  <h3 className="text-lg font-bold">{title}</h3>
                  <p className="mt-2 leading-relaxed text-muted">{description}</p>
                  <a href={`#${target}`} className="mt-4 inline-flex rounded text-sm font-bold text-teal hover:underline">{link}</a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="dashboard-preview" aria-labelledby="dashboard-heading" className="bg-sage">
          <div className="page-width py-14 sm:py-20">
            <h2 id="dashboard-heading" className="section-heading text-center">Your Entire Wedding, Beautifully Organized.</h2>
            <p className="mt-3 mb-8 text-center text-muted">See how both families can track RSVPs, ceremonies, vendor dues, and tasks in one overview.</p>
            <DashboardPreview />
          </div>
        </section>

        <section id="shared-workspace" aria-labelledby="shared-heading" className="page-width py-14 sm:py-20">
          <h2 id="shared-heading" className="section-heading">Two Families. One Seamless Celebration.</h2>
          <p className="mt-3 max-w-2xl text-muted">Plan together with one equal admin for each family and access based on each person’s role.</p>
          <div className="mt-8 grid gap-5 lg:grid-cols-3">
            {familyRoles.map(({ name, responsibilities }, index) => (
              <article key={name} className={`rounded-xl border border-line bg-white p-6 ${index === 1 ? "lg:col-start-3 lg:row-start-1" : ""}`}>
                <p className="text-xs font-bold uppercase tracking-wider text-teal">{name}</p>
                <h3 className="mt-2 text-lg font-bold">Host Operations</h3>
                <ul className="mt-4 space-y-3 text-muted">
                  {responsibilities.map(item => <li key={item} className="flex gap-2"><span aria-hidden="true" className="font-bold text-teal">✓</span>{item}</li>)}
                </ul>
              </article>
            ))}
            <article className="rounded-xl bg-teal p-6 text-white lg:col-start-2 lg:row-start-1">
              <Icon name="guests" className="mb-4 size-10 rounded-full bg-white/15 p-2" />
              <h3 className="text-lg font-bold">Shared Workspace</h3>
              <ul className="mt-4 space-y-2 rounded-lg bg-white/10 p-4 text-sm">
                {["Event calendar", "Guest attendance by ceremony", "Vendor payment milestones", "Activity history"].map(item => <li key={item}>{item}</li>)}
              </ul>
            </article>
          </div>
          <ul className="mt-5 grid gap-4 md:grid-cols-3">
            {["Equal Admin Control", "Shared Task Delegation", "Role-Based Visibility"].map(label => <li className="rounded-lg bg-panel px-4 py-3 text-sm font-bold text-teal" key={label}>{label}</li>)}
          </ul>
        </section>

        <section id="how-it-works" aria-labelledby="process-heading" className="bg-sage">
          <div className="page-width py-14 sm:py-18">
            <h2 id="process-heading" className="section-heading text-center">From Your First Plan to Your Big Day.</h2>
            <ol className="mt-8 grid gap-5 md:grid-cols-3">
              {steps.map(({ icon, title, description }, index) => (
                <li key={title} className="rounded-xl border border-line bg-white p-6">
                  <div className="mb-4 flex items-center justify-between"><span className="font-display text-2xl text-teal">0{index + 1}</span><Icon name={icon} className="size-10 rounded-full bg-sage p-2.5 text-teal" /></div>
                  <h3 className="text-lg font-bold">{title}</h3><p className="mt-2 text-muted">{description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="sign-in-cta" className="bg-teal text-white">
          <div className="page-width py-12 text-center sm:py-16">
            <h2 id="sign-in-cta" className="section-heading mx-auto max-w-2xl">Your Beautiful Celebration Starts With Better Planning.</h2>
            <FamilyLink signedIn={signedIn} className="mt-6 inline-flex min-h-12 items-center justify-center rounded-lg bg-white px-6 text-sm font-bold text-teal outline-white hover:bg-sage" />
          </div>
        </section>
      </main>

      <footer className="border-t border-panel-line bg-panel">
        <div className="page-width flex flex-wrap items-center justify-between gap-4 py-6">
          <Wordmark />
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-teal">
            <a href="#features" className="hover:underline">Features</a>
            <a href="#how-it-works" className="hover:underline">How It Works</a>
            <FamilyLink signedIn={signedIn} className="hover:underline" />
            <button type="button" popoverTarget="guest-portal" aria-haspopup="dialog" className="hover:underline">Guest help</button>
          </nav>
        </div>
        <div className="border-t border-panel-line"><div className="page-width py-5 text-sm text-muted">Make My Marriage · Every Detail. One Beautiful Celebration.</div></div>
      </footer>

      <Notice id="guest-portal" title="Guest Portal">Open the invitation link sent by your hosts to find your wedding. If you can’t find it, ask them to resend it.</Notice>
    </>
  );
}

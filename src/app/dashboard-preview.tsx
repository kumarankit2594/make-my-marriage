const dashboardLinks = [
  { label: "Executive Summary", target: "dashboard-preview", icon: "◫" },
  { label: "Guest Master Matrix", target: "guest-overview", icon: "◎" },
  { label: "Ceremony Sequence", target: "ceremony-itinerary", icon: "▤" },
  { label: "Expense & Vendor Ledger", target: "vendor-payments", icon: "▧" },
  { label: "Dual-Family Roles", target: "shared-workspace", icon: "◧" },
];

const headcounts = [
  { name: "Mehendi & Sundowner", venue: "Poolside Lawn", guests: 220 },
  { name: "Sangeet Gala", venue: "Grand Ballroom", guests: 275 },
  { name: "Vedic Pheras & Reception", venue: "Palace Courtyard", guests: 325 },
];

const itinerary = [
  { date: "Dec 18 · 4:00 PM", event: "Welcome High Tea & Mehendi", venue: "Lakeside Pavilion", owner: "Sunita (Bride’s side)", status: "Scheduled" },
  { date: "Dec 19 · 10:30 AM", event: "Haldi & Phoolon Ki Holi", venue: "Bougainvillea Courtyard", owner: "Vikram (Groom’s side)", status: "Scheduled" },
  { date: "Dec 19 · 7:30 PM", event: "Sangeet Musical Night", venue: "Mewar Grand Ballroom", owner: "Both families", status: "Scheduled" },
  { date: "Dec 20 · 3:30 PM", event: "Baraat Arrival & Milni", venue: "Palace Main Gate Arch", owner: "Anil (Groom’s side)", status: "Planned" },
];

const payments = [
  { name: "Royal Mewar Caterers", detail: "Food & Beverage · Installment 2", amount: "₹1,20,000", status: "Due Nov 10", tone: "bg-amber-100 text-amber-900" },
  { name: "Artisan Bloom Florals", detail: "Mandap & Stage Decor", amount: "₹85,000", status: "Paid", tone: "bg-sage text-teal" },
  { name: "Soundscapes", detail: "Sangeet Audio Production", amount: "₹45,000", status: "Due Dec 15", tone: "bg-panel text-teal" },
];

const tasks = [
  { title: "Confirm the Baraat music lineup", owner: "Rahul (Groom’s brother)", completed: true },
  { title: "Finalize Safa & Stole colors", owner: "Meera (Bride’s sister)", completed: false },
  { title: "Confirm the ceremony timing with Pandit Ji", owner: "Rajesh (Bride’s father)", completed: false },
];

export default function DashboardPreview() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-lg shadow-teal/10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-panel-line bg-panel px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex gap-1.5"><i className="size-2.5 rounded-full bg-rose-400" /><i className="size-2.5 rounded-full bg-amber-300" /><i className="size-2.5 rounded-full bg-emerald-300" /></span>
          <span className="text-sm font-bold">Aarav &amp; Priya · Udaipur</span>
        </div>
        <span className="text-xs font-semibold text-teal">Example workspace · Fictional data</span>
      </div>

      <div className="grid min-w-0 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <aside className="flex flex-col justify-between gap-5 border-b border-panel-line bg-panel/65 p-4 lg:border-r lg:border-b-0">
          <nav aria-label="Dashboard preview">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">Control panel</p>
            <ul className="flex flex-wrap gap-1.5 lg:flex-col">
              {dashboardLinks.map(({ label, target, icon }) => (
                <li key={target}><a href={`#${target}`} className="flex items-center gap-2 rounded-md px-2 py-2 text-xs font-semibold text-muted hover:bg-white hover:text-teal"><span aria-hidden="true" className="text-base text-teal">{icon}</span>{label}</a></li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-2 rounded-lg bg-white p-2.5">
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-sage text-xs font-bold text-teal">RS</span>
            <div><p className="text-xs font-bold">Rajesh Singhania</p><p className="text-xs text-muted">Bride-side admin</p></div>
          </div>
        </aside>

        <div className="grid min-w-0 gap-4 p-4 sm:p-5">
          <div className="grid gap-4 md:grid-cols-[2fr_3fr]">
            <section id="guest-overview" className="preview-panel @container bg-panel">
              <h3 className="text-sm font-bold">Guest Status Overview</h3>
              <dl className="mt-3 grid gap-2 @min-[17rem]:grid-cols-3">
                {[["Confirmed", "325"], ["Awaiting", "115"], ["Regrets", "60"]].map(([label, count]) => (
                  <div key={label} className="flex min-w-0 flex-col-reverse rounded-lg bg-white p-2.5">
                    <dt className="mt-1 text-xs text-muted">{label}</dt><dd className="text-lg font-bold text-teal">{count}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-muted">RSVPs for the main ceremony</p>
            </section>
            <section className="preview-panel bg-panel">
              <h3 className="text-sm font-bold">Confirmed Ceremony Headcounts</h3>
              <ul className="mt-3 space-y-2.5">
                {headcounts.map(({ name, venue, guests }) => (
                  <li key={name}>
                    <div className="mb-1 flex flex-wrap justify-between gap-x-2 text-xs"><span className="font-semibold">{name}</span><span className="text-muted">{guests} guests · {venue}</span></div>
                    <meter className="attendance-meter" min={0} max={325} value={guests} aria-label={name} />
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section id="ceremony-itinerary" className="preview-panel">
            <h3 className="text-sm font-bold">Master Ceremony Itinerary</h3>
            <div className="mt-2 overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-teal" tabIndex={0} role="region" aria-label="Ceremony itinerary table">
              <table className="w-full min-w-[34rem] text-left text-xs">
                <thead className="border-b border-line uppercase text-muted">
                  <tr>{["Time & Date", "Ceremony", "Venue", "Coordinator", "Status"].map(label => <th key={label} scope="col" className="px-2 py-2.5 font-semibold">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {itinerary.map(({ date, event, venue, owner, status }) => (
                    <tr key={event}>
                      <td className="px-2 py-2.5 whitespace-nowrap">{date}</td><th scope="row" className="px-2 py-2.5 font-semibold">{event}</th><td className="px-2 py-2.5 text-muted">{venue}</td><td className="px-2 py-2.5 text-muted">{owner}</td><td className="px-2 py-2.5"><span className="rounded-full bg-sage px-2 py-1 font-semibold text-teal">{status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
            <section id="vendor-payments" className="preview-panel">
              <h3 className="text-sm font-bold">Vendor Payment Milestone Ledger</h3>
              <ul className="mt-3 grid gap-2">
                {payments.map(({ name, detail, amount, status, tone }) => (
                  <li key={name} className="flex flex-wrap justify-between gap-2 rounded-lg bg-panel p-2.5 text-xs">
                    <div><p className="font-bold">{name}</p><p className="mt-0.5 text-muted">{detail}</p></div>
                    <div className="flex flex-wrap items-center gap-1.5 font-bold"><span>{amount}</span><span className={`rounded px-1.5 py-0.5 ${tone}`}>{status}</span></div>
                  </li>
                ))}
              </ul>
            </section>
            <section id="assigned-tasks" className="preview-panel">
              <h3 className="text-sm font-bold">Assigned Tasks</h3>
              <ul className="mt-3 grid gap-2">
                {tasks.map(({ title, owner, completed }) => (
                  <li key={title} className="flex items-start gap-2 rounded-lg bg-panel p-2.5 text-xs">
                    <span className="text-teal" aria-label={completed ? "Complete" : "Open"}>{completed ? "✓" : "○"}</span>
                    <div><p className={completed ? "line-through text-muted" : "font-semibold"}>{title}</p><p className="mt-0.5 text-muted">Assigned to {owner}</p></div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

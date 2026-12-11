import { LoginIcon } from "./icons";

const metrics = [
  { icon: "guests", label: "Confirmed guests", value: "325", total: "/ 500", note: "65% attendance confirmed" },
  { icon: "ceremony", label: "Ceremonies", value: "5 Events", detail: "Next: Sangeet Musical Night", note: "3 venues confirmed" },
  { icon: "task", label: "Pending tasks", value: "18 Tasks", note: "4 priority actions this week" },
  { icon: "wallet", label: "Vendor milestone", value: "₹1,20,000", detail: "Due: Royal Mewar Caterers", note: "Release on final tasting" },
] as const;

const ceremonies = [
  { title: "Dec 18: Welcome High-Tea & Mehendi", place: "Zanana Mahal Gardens", time: "16:00 IST" },
  { title: "Dec 19: Sangeet Musical Night", place: "Promenade Pavilion", time: "19:30 IST" },
  { title: "Dec 20: Baraat & Vedic Pheras", place: "Manek Chowk Courtyard", time: "18:00 IST", review: true },
];

export function WorkspacePreview() {
  return (
    <aside aria-labelledby="preview-heading" className="bg-[#edf4ff] bg-[radial-gradient(ellipse_at_top_right,#fddbd35c,transparent_43%),radial-gradient(ellipse_at_bottom_left,#dde4e0b3,transparent_38%)] p-6 sm:p-10 xl:p-12">
      <div className="mb-6 max-w-md">
        <p className="mb-2 text-xs font-semibold tracking-[.12em] text-teal uppercase">Workspace preview</p>
        <h2 id="preview-heading" className="mb-2 text-[26px] leading-tight tracking-tight sm:text-[32px] font-[family-name:var(--font-organizer-serif)]">
          Every Detail. One Beautiful Celebration.
        </h2>
        <p className="text-sm leading-relaxed text-muted">
          From your first plan to your final celebration, both families can stay on top of the details in one shared workspace.
        </p>
      </div>

      <div className="space-y-4 rounded-xl bg-white p-4 shadow-lg shadow-ink/10 sm:p-6">
        <div>
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-teal text-sm text-white font-[family-name:var(--font-organizer-serif)]">A&amp;P</span>
            <div>
              <h3 className="font-sans text-base leading-tight font-semibold">Aarav &amp; Priya Workspace</h3>
              <p className="text-xs text-muted">The Oberoi Udaivilās, Udaipur</p>
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-full bg-[#dae1dd] px-2.5 py-0.5 text-muted">Dual Family Admin</span>
            <span className="rounded-full bg-[#fddbd3] px-2.5 py-0.5 text-[#4b3530]">45 Days to Go</span>
          </div>
        </div>

        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
          {metrics.map(metric => (
            <div key={metric.label} className="flex min-w-0 flex-col justify-between gap-2 rounded-lg bg-[#edf4ff] p-2.5">
              <dt className="flex items-start justify-between gap-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                {metric.label}
                <LoginIcon name={metric.icon} className="size-4 shrink-0 text-teal" />
              </dt>
              <dd className="space-y-1">
                <p className="text-lg leading-tight font-semibold">
                  {metric.value} {"total" in metric && <span className="text-xs font-normal text-muted">{metric.total}</span>}
                </p>
                {"total" in metric && (
                  <div role="meter" aria-label="Confirmed guests" aria-valuemin={0} aria-valuemax={500} aria-valuenow={325} className="h-1.5 overflow-hidden rounded-full bg-[#d9e3f1]">
                    <div className="h-full w-[65%] rounded-full bg-teal" />
                  </div>
                )}
                {"detail" in metric && <p className="text-xs text-muted">{metric.detail}</p>}
                <p className="text-[11px] text-teal">{metric.note}</p>
              </dd>
            </div>
          ))}
        </dl>

        <section className="rounded-lg bg-[#f0f5fd] p-2.5" aria-labelledby="ceremony-sequence">
          <div className="mb-2 flex flex-wrap justify-between gap-x-2">
            <h4 id="ceremony-sequence" className="font-sans text-[11px] font-semibold tracking-wider text-muted uppercase">Ceremony Sequence</h4>
            <span className="text-xs text-teal">December</span>
          </div>
          <ul className="space-y-2">
            {ceremonies.map(({ title, place, time, review }) => (
              <li key={title} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md bg-white px-3 py-2 shadow-xs">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${review ? "bg-[#e0bfb7]" : "bg-teal"}`} />
                  <div>
                    <p className="text-[13px] leading-tight font-medium">{title}</p>
                    <p className="text-[11px] text-muted">{place} · {time}</p>
                  </div>
                </div>
                <span className={`rounded px-2 py-0.5 text-[11px] ${review ? "bg-[#fddbd3] text-[#4b3530]" : "bg-[#dae1dd] text-muted"}`}>
                  {review ? "In Review" : "Locked"}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <p className="rounded-lg bg-[#edf4ff] px-2 py-1 text-center text-xs text-muted">Example data for a shared family workspace</p>
      </div>
    </aside>
  );
}

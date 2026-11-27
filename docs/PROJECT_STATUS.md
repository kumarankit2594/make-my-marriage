# Make My Marriage project status

Updated 27 November 2026. The initial web proof of concept has a working scaffold and a public homepage. The homepage uses fictional data to preview the wedding workspace.

## Major features

| Feature | Status | Progress and remaining work |
| --- | --- | --- |
| Project scaffold | Complete | Next.js App Router, strict TypeScript, Tailwind CSS, npm setup, and GitHub Actions checks. See [local setup](../README.md#local-setup) and the [CI workflow](../.github/workflows/ci.yml). |
| Public homepage | Complete | Responsive landing page, fictional dashboard preview, and keyboard skip navigation. Family Sign In and Guest Portal open informational notices. See the [homepage](../src/app/page.tsx) and [dashboard preview](../src/app/dashboard-preview.tsx). |
| POC foundation | Planned | Set up MongoDB, Zod validation, an isolated test environment, and preview deployment. |
| Identity and wedding setup | Planned | Build family sign-in, wedding creation and selection, invitations and roles for family members, and mobile OTP for invited guests. |
| Core planning | Planned | Build events and itineraries, tasks, vendors, guest lists, and household invitations. |
| Expenses, payments, and RSVPs | Planned | Build the expense ledger, payment milestones, guest responses, and reconciled totals. |
| Operations and POC validation | Planned | Build documents, notifications, reports, audit history, and admin approvals. Verify the POC against the PRD acceptance tests. |

Completed entries are on `dev` in commits `49b0514` (scaffold) and `0021890` (homepage). The remaining work follows the [architecture milestone sequence](Make_My_Marriage_System_Architecture_v1.0.md#153-suggested-build-sequence) and the [PRD](Make_My_Marriage_PRD_v1.0.md).

## Keeping this tracker current

Keep one row per major feature. Use **Planned**, **In progress**, **Blocked**, or **Complete**. When a status changes, update the row and the date above. Record what shipped, what remains, and any blocker or dependency that affects the next step. Add a link to the relevant code, test, or pull request when available.

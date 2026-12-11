# Make My Marriage project status

Updated 11 December 2026. The initial web proof of concept has a public homepage and a protected organizer journey for creating and reopening a wedding.

## Major features

| Feature | Status | Progress and remaining work |
| --- | --- | --- |
| Project scaffold | Complete | Next.js App Router, strict TypeScript, Tailwind CSS, npm setup, and GitHub Actions checks. See [local setup](../README.md#local-setup) and the [CI workflow](../.github/workflows/ci.yml). |
| Public homepage | Complete | Responsive landing page, fictional dashboard preview, keyboard skip navigation, and a link to family sign-in. Guest Portal provides invitation instructions. See the [homepage](../src/app/page.tsx) and [dashboard preview](../src/app/dashboard-preview.tsx). |
| POC foundation | In progress | Server-side MongoDB configuration and connection reuse, explicit index preparation, and an isolated replica-set integration suite are in place. The CI workflow is configured to run the suite. Collections and indexes are ready in the dedicated Atlas development database, and the local app's health check passed against Atlas. Verify a protected hosted preview with a separate Atlas database. See [setup](../README.md#family-workspace), [tests](../tests/workspace.integration.test.ts), and the [CI workflow](../.github/workflows/ci.yml). |
| Identity and wedding setup | In progress | Family sign-in, account creation on first sign-in, and sign-out with session revocation are implemented. The first admin can create and reopen a private wedding. Creation records the initial admin grant in the same transaction. Sign-in is throttled per account and per trusted source on Vercel. Add email verification, counterpart-admin and organizer invitations, role management, account recovery, and guest mobile OTP. See [sign-in](../src/app/sign-in/page.tsx), [sign-out](../src/app/api/v1/auth/logout/route.ts), and [weddings](../src/app/weddings/page.tsx). |
| Core planning | Planned | Build events and itineraries, tasks, vendors, guest lists, and household invitations. |
| Expenses, payments, and RSVPs | Planned | Build the expense ledger, payment milestones, guest responses, and reconciled totals. |
| Operations and POC validation | Planned | Build documents, notifications, reports, audit history, and admin approvals. Verify the POC against the PRD acceptance tests. |

The scaffold and original homepage are on `dev` in commits `49b0514` and `0021890`. The remaining work follows the [architecture milestone sequence](Make_My_Marriage_System_Architecture_v1.0.md#153-suggested-build-sequence) and the [PRD](Make_My_Marriage_PRD_v1.0.md).

## Implementation decisions

- The initial creation form uses the `Asia/Kolkata` default. Broader time-zone selection belongs with wedding settings.
- Family Sign In creates an account on first use at the product owner's request. Account creation grants permission to start a wedding and leaves membership in existing weddings invitation-based. Email ownership verification is pending. The browser authenticates with an opaque session cookie and uses a session-bound token for authenticated mutations.

## Keeping this tracker current

Keep one row per major feature. Use **Planned**, **In progress**, **Blocked**, or **Complete**. When a status changes, update the row and the date above. Record what shipped, what remains, and any blocker or dependency that affects the next step. Add a link to the relevant code, test, or pull request when available.

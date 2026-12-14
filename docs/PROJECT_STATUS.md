# Make My Marriage project status

Updated 14 December 2026. The initial web proof of concept has a public homepage and a protected organizer journey for creating, reopening, editing, and deleting a wedding.

## Major features

| Feature | Status | Progress and remaining work |
| --- | --- | --- |
| Project scaffold | Complete | Next.js App Router, strict TypeScript, Tailwind CSS, npm setup, and GitHub Actions checks. See [local setup](../README.md#local-setup) and the [CI workflow](../.github/workflows/ci.yml). |
| Public homepage | Complete | Responsive landing page, fictional dashboard preview, and keyboard skip navigation. Family links lead to sign-in for visitors and Your Weddings for active sessions. Signed-in users who open the sign-in page go directly to Your Weddings. Guest Portal provides invitation instructions. See the [homepage](../src/app/page.tsx) and [dashboard preview](../src/app/dashboard-preview.tsx). |
| POC foundation | In progress | Server-side MongoDB configuration and connection reuse, explicit index preparation, and an isolated replica-set integration suite are in place. The CI workflow is configured to run the suite. Collections and indexes are ready in the dedicated Atlas development database, and the local app's health check passed against Atlas. Verify a protected hosted preview with a separate Atlas database. See [setup](../README.md#family-workspace), [tests](../tests/workspace.integration.test.ts), and the [CI workflow](../.github/workflows/ci.yml). |
| Identity and wedding setup | In progress | Family sign-in, account creation on first sign-in, and sign-out with session revocation are implemented. The first admin can use the responsive [Your Weddings](../src/app/weddings/page.tsx) list and dedicated [Create a Wedding](../src/app/weddings/new/page.tsx) form, then see a one-time confirmation in the [Wedding Workspace](../src/app/weddings/%5BweddingId%5D/page.tsx). Returning users can reopen authorized workspaces from the list. Creation records the initial admin grant in the same transaction. Sign-in is throttled per account and per trusted source on Vercel. Add email verification, counterpart-admin and organizer invitations, role management, account recovery, and guest mobile OTP. See [sign-in](../src/app/sign-in/page.tsx) and [sign-out](../src/app/api/v1/auth/logout/route.ts). |
| Core planning | Planned | Build events and itineraries, tasks, vendors, guest lists, and household invitations. |
| Expenses, payments, and RSVPs | Planned | Build the expense ledger, payment milestones, guest responses, and reconciled totals. |
| Wedding deletion | Complete for POC | Either active wedding admin can confirm deletion directly. The workspace disappears for all members, its records are retained, and the audit entry captures its previous and new status. Restoration and permanent purge policy remain open before real-user rollout. See the [API](../src/app/api/v1/weddings/%5BweddingId%5D/route.ts) and [integration tests](../tests/workspace.integration.test.ts). |
| Edit Wedding | Complete for POC | Either active wedding admin can correct the wedding name, couple names, or date. Updates are audited and versioned. Archived workspaces are read-only. Venue, contacts, and time-zone editing remain deferred. See the [edit page](../src/app/weddings/%5BweddingId%5D/edit/page.tsx) and [integration tests](../tests/workspace.integration.test.ts). |
| Operations and POC validation | Planned | Build documents, notifications, reports, audit history, and admin approvals. Verify the POC against the PRD acceptance tests. |

The scaffold and original homepage are on `dev` in commits `49b0514` and `0021890`. The remaining work follows the [architecture milestone sequence](Make_My_Marriage_System_Architecture_v1.0.md#153-suggested-build-sequence) and the [PRD](Make_My_Marriage_PRD_v1.0.md).

## Wedding workspace QA and release

- Local production QA passed for family sign-in, workspace creation and reopening, access restrictions, deletion confirmation and cancellation, and retry after a network failure. Lint, type checking, the production build, and all 11 [integration tests](../tests/workspace.integration.test.ts) passed.
- Both P2 review findings are fixed in `f63a7b4`. A valid 150-character unbroken title stayed inside its card at 320, 375, 768, and 1440 px in Chrome. MongoDB deletion audit entries recorded the before and after status for weddings in planning, active, and archived states.
- The Edit Wedding release and session-aware homepage passed lint, type checking, the production build, and all 13 [integration tests](../tests/workspace.integration.test.ts). Local QA covered saving, cancellation, stale edits, and cross-wedding access. It also verified all four homepage links before sign-in, with an active session, after sign-out, and after expiry.
- The verified workspace and homepage changes are on [GitHub’s dev branch](https://github.com/kumarankit2594/make-my-marriage/tree/dev). Hosted preview verification remains pending.

## Implementation decisions

- On 13 December 2026, the product owner removed the second-admin approval requirement for wedding deletion. Either active admin may confirm soft deletion. Removing an administrator still requires two distinct active admins. POC deletion retains all records without a scheduled purge or self-service restoration.

- The initial creation form uses the `Asia/Kolkata` default. Broader time-zone selection belongs with wedding settings.
- Family Sign In creates an account on first use at the product owner's request. Account creation grants permission to start a wedding and leaves membership in existing weddings invitation-based. Email ownership verification is pending. The browser authenticates with an opaque session cookie and uses a session-bound token for authenticated mutations.

## Keeping this tracker current

Keep one row per major feature. Use **Planned**, **In progress**, **Blocked**, or **Complete**. When a status changes, update the row and the date above. Record what shipped, what remains, and any blocker or dependency that affects the next step. Add a link to the relevant code, test, or pull request when available.

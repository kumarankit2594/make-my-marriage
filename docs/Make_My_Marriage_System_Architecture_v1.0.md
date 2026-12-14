# Make My Marriage — System Architecture Document

**Version:** 1.0  
**Architecture baseline:** Approved v1.5  
**Date:** 10 November 2026  
**Status:** Initial architecture design; approved technology decisions, implementation-level assumptions identified below  
**Source of truth:** *Make My Marriage Product Requirements Document v1.0* (approved feature catalogue v1.2, 12 modules, 71 functional requirements)

> **Architectural decision:** Build one modular, full-stack Next.js application on Node.js and TypeScript. Host on Vercel; persist wedding data in MongoDB Atlas through Mongoose; store private documents in Amazon S3. Implement a small custom authentication layer (not Better Auth, Auth.js, or NextAuth), with email/password for administrators and organizers and OTP for invited guests. Use Vercel Cron once daily, GitHub + GitHub Actions/Vercel, Vitest + React Testing Library + Playwright, and isolated MongoDB integration tests.

## Document control

| Item | Value |
|---|---|
| Product | Make My Marriage — Indian wedding management web portal |
| Primary release | Local development followed by deployed, non-commercial POC |
| Design style | Modular monolith; one primary deployable application |
| Product features | All 71 approved functional requirements across 12 modules |
| Product exclusions | Budget planning and budget reports, automated WhatsApp, accommodation, transport, photo galleries, live streaming, native apps, online payments |
| Intended readers | Product owner, frontend/backend engineers, QA, DevOps, reviewers |
| Currency / locale | INR (integer paise in persisted amounts); `Asia/Kolkata` default |
| Approval basis | User-approved architecture baseline v1.5 and testing selection |
| Change control | Changes to confirmed stack or PRD scope require explicit approval |

## Executive design summary

The system has four primary actors: bride-side administrator, groom-side administrator, permitted family organizer, and invited guest. The two administrators work in the same wedding workspace and have equivalent ordinary administrative privileges. Both can see all expenses. Guests authenticate against a specific household invitation and only see their own invited events and RSVPs. Ordinary expense entries do **not** require approval; removing an administrator requires affirmative approval by two distinct administrators. Either active administrator may confirm soft deletion of the wedding.

The application uses **vertical business modules** beneath a small Next.js presentation/API layer. Server-side authorization, validation, and wedding scoping are mandatory for every data operation. MongoDB stores the canonical records, especially expenses and payments; vendor agreements and payment milestones reference the ledger rather than becoming duplicate spending entries. S3 stores private file objects and MongoDB stores their metadata. One protected daily cron endpoint calculates reminder notifications with idempotent writes.

---

# 1. Introduction and scope

## 1.1 Purpose

This document defines the high-level and implementation-oriented design for the approved first-version POC. It answers how the 12 PRD modules will be structured, connected, secured, tested, deployed, and operated. It is intended to guide code organization and later detailed API/schema implementation; it is **not** a claim that the application has already been built.

## 1.2 In scope

- Shared wedding registration, details, family memberships and wedding status.
- Custom family authentication and guest OTP; role-based permissions and wedding isolation.
- Dashboard (countdown, guests, events, tasks and vendor/payment alerts; **no budget widgets**).
- Expense recording, installment payments, receipts, outstanding balances and expense reporting.
- Guest directory/import, event invitations, household RSVP, guest-scoped access and reports.
- Events, itinerary, coordinator assignments, vendors, milestones, task comments and responsibilities.
- Manual invitation/reminder message preparation, in-app notices, daily reminders and exports.
- Audit history, controlled archival, dual approval for high-impact administrative actions.
- Responsive website; future mobile application can reuse versioned APIs.

## 1.3 Explicitly out of scope

Budget creation, planned-versus-actual budget, family-specific accounting or splits, separate family dashboards, advanced guest groups/preferences, travel/accommodation, automated WhatsApp, media albums, live streaming, payment gateway, marketplace, AI features and native apps.

## 1.4 POC scale and quality assumptions

Use the PRD test profile as an initial engineering target: **one wedding with up to 1,000 invited people, 30 ceremonies, 100 vendor records and 500 tasks**. The schema supports many weddings, but these figures are not a validated production-capacity guarantee. Proposed initial performance target: common pages load/usefully respond in about three seconds under an agreed pilot load, verified by test rather than asserted.

## 1.5 Assumptions requiring later implementation confirmation

- An account may belong to multiple weddings, but the POC UI can focus on one active wedding at a time.
- Household RSVP remains editable until the relevant event begins, unless an admin closes it earlier.
- Duplicate primary mobiles **within the same wedding's active invitations** are flagged and resolved before guest OTP access; reuse across different weddings is allowed.
- The two-admin approval mechanism applies to administrator removal. Wedding deletion requires explicit confirmation by one active wedding administrator.
- The POC retains soft-deleted records. A 30-day recovery window and restoration permissions are proposed for review before real-user rollout.
- Production email delivery for admin password reset/invites and production SMS delivery for guest OTP require provider selection before a real-user launch.

# 2. Architecture principles and decision register

| Principle | Design implication |
|---|---|
| POC-first simplicity | One application, one main database, managed object storage; no Express backend, Redis, Kafka or event bus. |
| Modular monolith | Domain modules expose service contracts; API/UI code does not directly manipulate another domain's database models. |
| Security by default | Fail closed; authorization and wedding context validated close to every data operation. |
| Canonical data ownership | Expenses/payments own spending facts; vendors/milestones reference them. Event views and reports are derived. |
| Multi-wedding-ready | Wedding-scoped collections carry `weddingId`, indexed and checked on reads/writes. |
| Explicit server trust | Browser controls never constitute authorization; Zod validates untrusted input at API boundaries. |
| Idempotency | Payment creation, RSVP updates, imports and reminder generation handle retries safely. |
| Operational visibility | Audit sensitive changes, structured errors, daily cron runs and external dependencies. |
| Progressive enhancement | Native mobile, richer notifications and advanced logistics can be added later without changing core identity/data contracts. |

## 2.1 Architectural decision records (ADRs)

| ADR | Decision | Status | Rationale / consequence |
|---|---|---|---|
| ADR-001 | Full-stack Next.js App Router, Node.js runtime, TypeScript | Approved | Unified application with web and API interfaces. |
| ADR-002 | Modular monolith with domain-owned service/repository code | Approved | Maintain separation without networked microservices. |
| ADR-003 | MongoDB Atlas + Mongoose | Approved | Managed persistence; indexes, validation and transactions used deliberately. |
| ADR-004 | Custom email/password + guest mobile OTP authentication | Approved | Minimal dependencies, **higher implementation/security responsibility**. |
| ADR-005 | MongoDB-backed opaque sessions in secure HTTP-only cookies | Architecture design | Revocable sessions; no bearer token in browser storage. |
| ADR-006 | Tailwind CSS, shadcn/ui, Zod | Approved | Consistent components and input schemas. |
| ADR-007 | Private Amazon S3, presigned uploads/downloads | Approved | Avoid server-function file proxying and public buckets. |
| ADR-008 | Vercel deployment + daily cron | Approved | Fast POC deployment; no exact-minute scheduler SLA. |
| ADR-009 | GitHub, GitHub Actions, Vercel previews | Approved | Automatic CI and preview/release flow. |
| ADR-010 | Vitest + React Testing Library + Playwright + isolated MongoDB | Approved | Unit, UI, integration and browser coverage. |
| ADR-011 | Two distinct admin approvals for admin removal | Approved | Protect equal administrators from unilateral removal. Wedding deletion now follows ADR-013. |
| ADR-012 | API v1 REST-style route contracts | Architecture design | Mobile-ready and explicit testable boundaries. |
| ADR-013 | Either active wedding admin may confirm soft deletion | Approved 13 December 2026 | The POC immediately blocks access and retains records and audit history. |

# 3. High-level system architecture

## 3.1 Context / container view

```mermaid
flowchart TD
  A["Bride admin / Groom admin / Organizer"] -->|HTTPS| WEB["Next.js web app on Vercel"]
  G["Invited household guest"] -->|HTTPS + OTP| WEB
  WEB --> AUTH["Custom auth, sessions, RBAC"]
  WEB --> MOD["Domain services: wedding, guest, event, vendor, expense, task, invite, report, notice"]
  AUTH --> DB[("MongoDB Atlas")]
  MOD --> DB
  MOD --> S3[("Private Amazon S3")]
  SMS["SMS provider — production gate"] -.-> AUTH
  CRON["Vercel Cron — once daily"] -->|Secret-authenticated endpoint| MOD
  GH["GitHub / GitHub Actions"] -->|validated release| WEB
```

**Trust boundaries:** (1) public browser to Vercel endpoints; (2) application to MongoDB Atlas; (3) application/browser to S3 via signed operations; (4) scheduler to protected cron endpoint; (5) future SMS/email provider callback interfaces. No browser receives MongoDB, S3 signing, or cron credentials.

## 3.2 Application internals

```mermaid
flowchart TB
  UI["Next.js App Router pages / layouts / client forms"] --> API["Route Handlers /api/v1/*"]
  API --> VAL["Zod request validation + auth context"]
  VAL --> SVC["Domain services with permission enforcement"]
  SVC --> REPO["Repositories / Mongoose models"]
  REPO --> DB[("MongoDB Atlas")]
  SVC --> OBJ["S3 file service"]
  SVC --> AUD["Audit + notification service"]
  AUD --> DB
```

Presentation routes are not security boundaries: Route Handlers and Server Actions are callable interfaces and must independently enforce session, authorization and wedding scope. Server Components can fetch through services when practical; interactive browser mutations use the same authorized service layer via API handlers.

## 3.3 Runtime and deployment behavior

The Next.js app is **one repository and one deployable monolith**, even if its server handlers execute as managed Vercel functions. It does not depend on sticky in-memory sessions or a continuously running Node process. Database connections are reused per warm runtime instance where possible; no correctness assumption depends on a single function instance.

# 4. Technology stack and dependency choices

| Layer | Selected design | Notes |
|---|---|---|
| Language | TypeScript in strict mode | Shared domain types, compile-time checks. |
| Web framework | Next.js App Router + React | Server-first rendering where appropriate. |
| Backend | Next.js Route Handlers, Node.js runtime | No separate Express service. |
| Database | MongoDB Atlas | Managed replica set/cluster, configured backups and network controls. |
| Data access | Mongoose | Explicit schemas and repository APIs. |
| Request validation | Zod | Reuse selected schemas; server is authoritative. |
| UI | Tailwind CSS + shadcn/ui | Responsive and accessible component conventions. |
| Credentials/session | `argon2` + Node cryptographic APIs + MongoDB session documents | Custom implementation, security review required. |
| Storage | AWS SDK for JavaScript v3 + private S3 bucket | Presigned URLs and authenticated metadata records. |
| Scheduling | Vercel Cron with secret-authenticated endpoint | One daily job; idempotent, catch-up logic. |
| Unit/integration | Vitest | Dedicated isolated MongoDB database for integration suite. |
| React components | React Testing Library | Vitest DOM assertions and user interactions. |
| End-to-end | Playwright | Initial Chromium coverage, extend later. |
| Source / CI | GitHub + GitHub Actions | Tests, lint, typecheck, builds and protected branch. |
| Delivery | Vercel | Local → preview → POC production deployment. |

**Dependency policy:** Pin supported stable major versions via lockfile; review compatibility of the current Next.js/React/Node/Mongoose package versions during setup. Use a supported Node.js LTS version compatible with Vercel at build time; do not hardcode an unverified future version here.

# 5. Application module architecture

## 5.1 Domains and ownership

| Module | Core responsibilities | Principal owned records | PRD IDs |
|---|---|---|---|
| Wedding Setup | Workspace, family associations, lifecycle | weddings, weddingMemberships | WS-01–05 |
| Authentication & Roles | Accounts, sessions, OTP, invitations, RBAC | users, sessions, otpChallenges, membershipInvites | AU-01–05 |
| Dashboard | Aggregated readonly overview and alerts | Derived queries; no canonical dashboard record | DB-01–05 |
| Expense & Payment | Expense ledger, payments, attachments, reports | expenses, payments, categories | EX-01–05 |
| Guest Management | Contacts, import, event links, RSVP, guest access | guestContacts, invitations, eventInvitations, rsvps | GU-01–06 |
| Event Management | Ceremonies, itinerary, coordinators, linked views | events (itinerary embedded), relationships by IDs | EV-01–07 |
| Vendor Management | Profiles, event links, booking, milestone plans | vendors, vendorMilestones | VE-01–08 |
| Task Management | Tasks, assignments, comments, progress | tasks (comments embedded or separate as scale requires) | TA-01–07 |
| Invitations & Communication | Guest event presentation, manual share, notices | invitation links, announcements, reminder history | IN-01–06 |
| Reports & Export | Read models, filtered exports, permission-aware views | Queries over source collections | RE-01–06 |
| Notifications | In-app inbox, reminder generation/read state | notifications, jobRuns | NO-01–05 |
| Settings & Administration | Config, role management, change history, archives | auditLogs, adminApprovals; references existing records | SE-01–06 |

The 12 domains are **logical modules**, not 12 deployments. The auth/authorization and file service are shared technical facilities called through explicit interfaces. Domain repositories remain internal to the module that owns the data.

## 5.2 Cross-module interaction rules

1. `expenses` owns recorded cost/payment totals. `vendors` owns contracts and schedules, and references expense/payment IDs where available.
2. `events` owns schedule and itinerary; guest invitations, vendor assignments, expenses and tasks link to event IDs.
3. `guests` owns RSVP records; the dashboard and report modules query derived counts, never maintain manual duplicates.
4. `notifications` references a domain resource ID and recipient; it does not become the source of truth for due status.
5. `settings` and `auth` enforce changes to memberships; a revoked organizer's session may remain authenticated but must lose wedding authorization immediately.
6. Domain-to-domain calls use public service functions, not imports of foreign Mongoose schemas or direct collection updates.

## 5.3 Proposed source tree

```text
make-my-marriage/
├── src/
│   ├── app/
│   │   ├── (auth)/login/             # admin / organizer login
│   │   ├── (guest)/guest/            # OTP and household portal
│   │   ├── (dashboard)/weddings/[weddingId]/
│   │   └── api/
│   │       ├── v1/                  # versioned web/mobile APIs
│   │       └── internal/cron/daily/  # secret-protected scheduler
│   ├── modules/
│   │   ├── auth/
│   │   ├── weddings/
│   │   ├── dashboard/
│   │   ├── guests/
│   │   ├── events/
│   │   ├── vendors/
│   │   ├── expenses/
│   │   ├── tasks/
│   │   ├── invitations/
│   │   ├── reports/
│   │   ├── notifications/
│   │   └── settings/
│   ├── shared/
│   │   ├── db/                     # client reuse, transaction helpers
│   │   ├── security/               # sessions, authorization, CSRF, rate limits
│   │   ├── storage/                # S3 signing + metadata
│   │   ├── errors/                 # consistent API errors
│   │   └── utils/                  # currency, dates, export escape
│   └── components/                 # shared presentational components
├── tests/{unit,integration,e2e}/
├── public/
├── .github/workflows/
├── vercel.json
└── package.json
```

Inside each domain, use `schemas/`, `services/`, `repositories/`, `types/` and optional `components/`. Shared business entities are identified by IDs; avoid circular imports.

# 6. Authentication, authorization and dual-admin approvals

## 6.1 Identity and login models

| Actor | Credential | Resulting principal |
|---|---|---|
| Bride admin / Groom admin | Email + password | User account + active wedding membership |
| Family organizer | Email + password | User account + membership + explicit capabilities |
| Household guest | Registered E.164-style mobile + short-lived OTP | Guest session bound to one wedding invitation/household |

**No Better Auth / Auth.js / NextAuth in V1.** This is a narrowly scoped custom implementation. Use maintained cryptographic primitives instead of writing password-hashing algorithms or inventing token formats.

## 6.2 Admin/organizer login flow

```mermaid
sequenceDiagram
 participant U as Admin browser
 participant API as Next.js Auth API
 participant DB as MongoDB
 U->>API: POST /api/v1/auth/login (email, password)
 API->>DB: Rate limit and read account
 API->>API: Verify Argon2id password hash
 alt valid and active
   API->>DB: Create opaque hashed session token record
   API-->>U: Set secure HttpOnly session cookie
 else invalid
   API-->>U: Generic authentication failure
 end
 U->>API: Read wedding resource
 API->>DB: Session + wedding membership + permissions
 API-->>U: Authorized data only
```

- Store password hash only (Argon2id); apply configurable current-work-factor parameters and review during implementation.
- Create a cryptographically random, high-entropy session token; store only its SHA-256 digest in MongoDB, not the raw value. Cookie carries the opaque token and uses `HttpOnly`, `Secure` in deployed environments, and `SameSite=Lax` (tighten if feasible). Use narrow cookie path and sensible expiration; regenerate at login and privilege changes.
- Server-side session lookup must verify expiry, revocation, user active status and current wedding membership. `sessions` has TTL cleanup **and** the application checks `expiresAt` immediately (MongoDB TTL removal is not instantaneous).
- Logout revokes the session and expires cookie; password changes and critical account events invalidate relevant sessions.
- The POC Family Sign In flow creates a standalone account on first use when the request opts in. New accounts can create a wedding. To join an existing wedding, an admin issues a short-lived, single-use invitation for that wedding and role.
- For POC password recovery, support a controlled one-time reset link with verified ownership; before actual public use select a transactional email provider and prevent account-enumeration in reset responses.

## 6.3 Guest mobile OTP flow

```mermaid
sequenceDiagram
 participant G as Guest browser
 participant API as Guest auth API
 participant DB as MongoDB
 participant SMS as SMS adapter
 G->>API: Invitation token + registered mobile
 API->>DB: Validate invitation/wedding/mobile binding
 API->>DB: Store salted/peppered OTP challenge hash + expiry
 API->>SMS: Send OTP (real delivery only for production)
 G->>API: Verify OTP + challenge reference
 API->>DB: Atomic check attempts, expiry, unused status
 API->>DB: Mark challenge consumed; create scoped session
 API-->>G: HttpOnly guest session; authorized invitation events only
```

- Normalize Indian phone numbers to an international E.164-like canonical format before lookup; never expose whether an arbitrary number has an invitation.
- OTP is random, short-lived, single-use, bound to the challenge, intended invitation and destination mobile. Store a keyed digest, not plaintext; cap issuance frequency and verification attempts. Use per-phone/per-IP plus per-invitation abuse controls.
- **Development-only fake OTP:** permitted solely for private local development and automated test environments. It must be impossible to activate in an internet-accessible preview or live deployment; configuration validation should fail startup/deploy if enabled there. No universal master OTP in deployed builds.
- Guest sessions are invitation-scoped, not general user accounts. An invitation link alone gives no private access. A guest with multiple independent invitations must explicitly select a verified invitation; duplicate phones within a wedding need admin resolution before access.
- Production launch is blocked until an SMS provider and applicable Indian sender/template requirements are configured and tested.

## 6.4 Authorization matrix

**A** = both equal admins, **O** = authorized organizer when granted the corresponding capability, **G** = invited guest only.

| Action | A | O | G |
|---|---|---|---|
| Wedding details / event plan | Read/write | Read / scoped write | Invited-event read |
| Guests / invitations / import | Read/write | Scoped read/write | Own invitation read |
| RSVP update | Read/edit with audit | Explicit permission | Own household/event only |
| Vendors / contracts | Read/write | If granted | None |
| All expenses and payments | Read/write | If granted | None |
| Tasks / comments | Read/write | Assigned or granted | None |
| Administrative reports / exports | Read/write | Permission-filtered | None |
| Organizer access configuration | Read/write | None | None |
| Remove equal admin | Request + separate second approval | None | None |
| Soft-delete wedding | Explicit confirmation by either active admin | None | None |

Both admins can view all expenses; no bride/groom financial visibility separation. Every repository method receives explicit `weddingId` and effective principal; use allowlisted permissions and deny-by-default decisions. Resource IDs must be checked against wedding membership, not trusted because they appear in URLs.

## 6.5 Dual-administrator approval workflow

```mermaid
stateDiagram-v2
 [*] --> Pending: Admin submits sensitive action
 Pending --> Approved: Other distinct active admin approves
 Pending --> Rejected: Other admin rejects
 Pending --> Expired: Approval window ends
 Approved --> Executed: Re-check memberships + execute atomically
 Approved --> Failed: Preconditions changed
 Executed --> [*]
 Rejected --> [*]
 Expired --> [*]
 Failed --> [*]
```

Store `adminApprovals` with `{weddingId,type,targetId,requestedBy,approverId,status,expiresAt,requestVersion,decisionAt,executedAt}` and a corresponding `auditLogs` event. The requester's action is the first affirmative consent; the second must come from a different, active administrator. **A user cannot approve their own request.** Recheck all preconditions on approval to avoid race conditions; prevent two live competing requests for the same destructive action.

For admin removal, block a state that would violate the minimum-safe-admin policy. If an admin is unavailable, verified admin recovery is a future operational requirement. The wedding deletion action is separate. It atomically updates `deletionPending` and `deletedAt` and records an audit event. Normal access ends immediately, while stored records are retained. The exact admin replacement and recovery policy must be agreed before launching with real families.

# 7. MongoDB Atlas data architecture

## 7.1 Data ownership and collections

| Collection | Primary fields / purpose | Scope |
|---|---|---|
| `users` | email normalized unique, passwordHash, state, createdAt | Global identity |
| `sessions` | tokenHash, principal type, userId/guestInvitationId, expiry, revokedAt | Identity/session |
| `weddings` | name, couple, date, timezone, venue, status, deletedAt | Wedding |
| `weddingMemberships` | weddingId, userId, side, role, permissions, status | Wedding |
| `membershipInvites` | weddingId, email, role, tokenHash, expiry, consumedAt | Wedding |
| `otpChallenges` | weddingId, invitationId, phone, codeDigest, expiry, attempts, consumedAt | Wedding |
| `guestContacts` | weddingId, name, mobile, side, notes | Wedding |
| `invitations` | weddingId, primaryContactId, tokenHash, active status | Wedding |
| `eventInvitations` | weddingId, invitationId, eventId, allowedCount, open flag | Wedding |
| `rsvps` | weddingId, invitationId, eventId, status, attendeeCount, updatedBy | Wedding |
| `events` | weddingId, category, venue, startAt, endAt, side, coordinators, itinerary[] | Wedding |
| `vendors` | weddingId, contacts, category, status, side, eventIds[], agreedAmountPaise | Wedding |
| `vendorMilestones` | weddingId, vendorId, expenseId, dueAt, amountPaise, notes | Wedding |
| `expenses` | weddingId, category, amountPaise, currency, eventId?, vendorId?, memo | Wedding |
| `payments` | weddingId, expenseId, amountPaise, paidAt, method, idempotencyKey, allocations[] | Wedding |
| `tasks` | weddingId, eventId?, assigneeIds[], priority, status, dueAt, comments[] | Wedding |
| `attachments` | weddingId, ownerType/ownerId, s3Key, MIME, bytes, state, uploadedBy | Wedding |
| `announcements` | weddingId, eventIds[], title, body, audience, createdBy | Wedding |
| `notifications` | weddingId, recipientPrincipal, eventKey, readAt, sourceRef, localDate | Wedding |
| `adminApprovals` | weddingId, type, request/approval/expiry/status | Wedding |
| `auditLogs` | weddingId, actor, action, target, timestamp, changed-field metadata | Wedding |
| `jobRuns` | jobName, logicalDate, lease, counts, error/status | Global/job |
| `importBatches` | weddingId, file/rows hashes, progress, errors | Wedding |

This is a **logical collection proposal**, not a requirement to create every collection on day one. Small non-sensitive subdocuments such as itinerary items and task comments may be embedded. Avoid unbounded arrays for import rows, OTP history or audit records.

## 7.2 Conceptual relationship diagram

```mermaid
erDiagram
 WEDDING ||--o{ MEMBERSHIP : has
 USER ||--o{ MEMBERSHIP : joins
 WEDDING ||--o{ EVENT : schedules
 WEDDING ||--o{ INVITATION : issues
 INVITATION ||--o{ EVENT_INVITATION : covers
 EVENT ||--o{ EVENT_INVITATION : invites
 EVENT_INVITATION ||--o| RSVP : receives
 WEDDING ||--o{ VENDOR : contracts
 VENDOR ||--o{ MILESTONE : schedules
 WEDDING ||--o{ EXPENSE : records
 EXPENSE ||--o{ PAYMENT : settles
 EXPENSE ||--o{ ATTACHMENT : supports
 EVENT ||--o{ TASK : coordinates
 WEDDING ||--o{ NOTIFICATION : emits
```

## 7.3 Representative document contracts

```json
// Illustration only: JSON-style schema sketch, not a runnable fixture.
{
  "expenses": {
    "_id": "ObjectId", "weddingId": "ObjectId", "category": "Catering",
    "amountPaise": 15000000, "currency": "INR", "vendorId": "ObjectId?",
    "eventId": "ObjectId?", "version": 3, "createdBy": "ObjectId"
  },
  "payments": {
    "_id": "ObjectId", "weddingId": "ObjectId", "expenseId": "ObjectId",
    "amountPaise": 5000000, "idempotencyKey": "request-unique-key",
    "allocations": [{"milestoneId": "ObjectId", "amountPaise": 5000000}],
    "paidAt": "ISODate", "reversedAt": null
  },
  "rsvps": {
    "weddingId": "ObjectId", "invitationId": "ObjectId", "eventId": "ObjectId",
    "status": "accepted", "attendeeCount": 4, "version": 2
  }
}
```

## 7.4 Canonical amounts and business invariants

- Persist INR monetary values as **integer paise**, not JavaScript floating-point rupees. Validate maximum safe range or use a Decimal128 design for larger requirements; use integer arithmetic and display conversion only at the edge.
- **Total expenses** = sum of active `expenses.amountPaise`. **Total paid** = sum of non-reversed `payments.amountPaise`. **Outstanding** = total expenses − total paid. No budget fields or budget metrics.
- All payment submissions carry an idempotency key unique within an expense/wedding scope. Never allow paid total to exceed expense amount; use a transaction or guarded atomic update to enforce under concurrency.
- Vendor contracted amounts and milestones are **reference/planning records**, not additional expenses. A payment can allocate amounts to milestone IDs; allocation totals must not exceed the payment. Outstanding milestones derive from linked allocations/ledger state.
- RSVP unique key: `(weddingId, invitationId, eventId)`; accepted count is `0..allowedCount`, declined count is `0`, and pending is absence of a response. RSVP edits require conflict checks and audit history.
- No deletion of a vendor/event silently cascades to deleting financial entries, RSVPs or audit trails. Prefer status changes and explicit reassignment/soft deletion for related records.

## 7.5 Index and transaction plan

| Collection | Suggested index / constraint |
|---|---|
| `users` | Unique normalized email. |
| `weddingMemberships` | Unique `(weddingId,userId)`, lookup `(userId,status)`. |
| `sessions` | Unique `tokenHash`; TTL on `expiresAt`. |
| `otpChallenges` | TTL `expiresAt`; query by `(invitationId,createdAt)`; attempt tracking. |
| `membershipInvites` | Unique active invite token hash; TTL expiry where audit retention permits. |
| `eventInvitations` | Unique `(weddingId,invitationId,eventId)`. |
| `rsvps` | Unique `(weddingId,invitationId,eventId)`, reporting `(weddingId,eventId,status)`. |
| `expenses` | `(weddingId,createdAt)`, `(weddingId,category)`, `(weddingId,vendorId)`. |
| `payments` | Unique `(weddingId,expenseId,idempotencyKey)`, lookup `(weddingId,expenseId)`. |
| `tasks` | `(weddingId,status,dueAt)`, `(weddingId,assigneeIds,dueAt)`. |
| `vendorMilestones` | `(weddingId,dueAt)`, `(weddingId,vendorId)`. |
| `notifications` | Unique `eventKey` per recipient/wedding/logical period; `(recipient,readAt,createdAt)`. |
| `adminApprovals` | `(weddingId,status,expiresAt)` and conflict-prevention indexes. |

Use a short MongoDB transaction for multi-document operations that must succeed together (for example, payment + allocation + audit, or wedding soft deletion + audit record). Implement retries for transient transaction errors, but **never** retry blindly without idempotency. Test transactions against a replica-set-capable isolated test database. Cache and reuse Mongoose connections within Vercel function lifetimes. Do not rely on MongoDB TTL deletion for authorization expiry decisions.

## 7.6 Atlas environments and access

Use separate local/dev, automated test, preview and online POC credentials. At minimum, test data must be isolated from POC data; avoid connecting public preview deployments to real guest information. Vercel's dynamic outbound connections complicate Atlas IP allowlists; do not claim a broad network rule is equivalent to a private connection. Use least-privilege database users, TLS, strong secrets, and evaluate a restricted connectivity option before commercial use.

# 8. REST API architecture and contracts

## 8.1 Conventions

- Base prefix `/api/v1`; resource endpoints are plural nouns; JSON over HTTPS; upload/download file bytes travel directly to/from S3 via presigned URLs.
- All wedding resources use a route such as `/weddings/:weddingId/...`; `weddingId` is authorization context, never just a filter supplied by the browser.
- Zod validates path params, query filters, request body and response data where appropriate. Reject unknown privileged fields; enforce body limits.
- Standard errors use `{ "error": { "code", "message", "requestId", "details"? } }`; no stack traces or PII in responses.
- 400 bad input; 401 unauthenticated; 403 authenticated but not permitted; 404 missing or intentionally concealed cross-wedding record; 409 state/version conflict; 429 rate limited; 500 server failure.
- Pagination: cursor-based for large lists; bounded `limit` (e.g., 20 default / 100 maximum), stable ordering and explicit filtering.
- Mutations that may be retried should use `Idempotency-Key` or document version (`If-Match` / explicit `version`).
- All reads and exports are permission-scoped. Apply CSV formula-injection protection to text cells in exported spreadsheets.

## 8.2 Endpoint inventory (illustrative v1)

| Domain | Representative endpoints | Permission gate |
|---|---|---|
| Auth | `POST /auth/login`, `/auth/logout`, `/auth/reset-request`, `/auth/reset-confirm`, `GET /auth/me` | Account/session |
| Guest auth | `POST /guest-auth/request-otp`, `/guest-auth/verify-otp`, `/guest-auth/logout` | Invitation/mobile binding and rate limits |
| Wedding | `POST /weddings`, `GET/PATCH /weddings/:id`, `POST /weddings/:id/archive` | Membership + admin |
| Membership | `GET /weddings/:id/members`, `POST /weddings/:id/invites`, `PATCH /weddings/:id/members/:memberId` | Admin / dual approval as applicable |
| Admin removal approvals | `POST /weddings/:id/admin-approvals`, `POST /.../:approvalId/approve`, `/reject` | Distinct equal admins |
| Wedding deletion | `DELETE /weddings/:id` | Either active wedding admin with explicit confirmation |
| Dashboard | `GET /weddings/:id/dashboard` | Authorized membership |
| Expenses | `GET/POST /weddings/:id/expenses`, `GET/PATCH /.../expenses/:expenseId` | Expense permission |
| Payments | `POST /weddings/:id/expenses/:expenseId/payments`, `POST /.../payments/:paymentId/reverse` | Expense payment permission |
| Guests | `GET/POST /weddings/:id/guests`, `PATCH /.../guests/:guestId`, `POST /.../guests/import/preview`, `/commit` | Guest management permission |
| Invitations | `GET/POST /weddings/:id/invitations`, `POST /.../invitations/:id/share-text` | Invitation management permission |
| Guest portal | `GET /guest/me/events`, `GET/PUT /guest/me/events/:eventId/rsvp` | Verified invitation scope |
| Events | `GET/POST /weddings/:id/events`, `GET/PATCH /.../events/:eventId` | Event permission |
| Vendors | `GET/POST /weddings/:id/vendors`, `PATCH /.../vendors/:vendorId`, `POST /.../vendors/:id/milestones` | Vendor permission |
| Tasks | `GET/POST /weddings/:id/tasks`, `PATCH /.../tasks/:taskId`, `POST /.../tasks/:id/comments` | Task/assignee permission |
| Files | `POST /weddings/:id/attachments/presign-upload`, `/complete`, `GET /.../attachments/:id/download` | Owning resource permission |
| Reports | `GET /weddings/:id/reports/{expenses,guests,vendors,tasks}`, `GET /.../export` | Report type permission |
| Notifications | `GET /me/notifications`, `PATCH /me/notifications/:id/read` | Recipient only |
| Internal | `GET /internal/cron/daily` | Cron secret, never user session |

Paths represent proposed contracts, not a committed code-level OpenAPI specification. Final names, response shapes and pagination parameters should be locked during API-design implementation.

## 8.3 Sample expense payment contract

```http
POST /api/v1/weddings/{weddingId}/expenses/{expenseId}/payments
Content-Type: application/json
Idempotency-Key: payment-unique-client-generated-value
Cookie: session=<opaque>

{"amountPaise": 2500000, "paidAt": "2026-11-10T10:00:00.000Z", "method":"UPI", "reference":"txn-ref"}
```

Return **201** on new payment; on an identical retry return the existing result (200 or 201 per final API contract), **409** if the same key is reused with different content. Within a transaction validate authorization, expense scope, current paid balance and amount, insert only once, update any relevant milestone allocation and write audit event.

# 9. Frontend architecture and user experience

## 9.1 Page navigation

| Portal | Screens |
|---|---|
| Family sign-in | Login, password reset, accept invitation, wedding selection |
| Main workspace | Dashboard, wedding details, family members and permissions |
| Administration | Guests/import, invitations/RSVP tracker, events/itinerary, vendors/milestones, expenses/payments, tasks/comments, notifications, reports/exports, settings/audit |
| Guest | Mobile OTP, invited ceremonies, event details, household RSVP, confirmation, eligible announcements |

Use one common administrative dashboard; family-specific ownership tags remain visible in events/vendors/tasks but do not create separate dashboards or financial partitions.

## 9.2 Rendering and state

- Favor React Server Components for initial authenticated read views and server rendering; sensitive server data is never placed in an unintended public cache.
- Use Client Components for RSVP forms, import previews, task status controls, filtering and interactive dialogs.
- Use Tailwind utilities plus shadcn/ui primitives; centralize field components, accessible error messages, dialogs and table patterns.
- Keep URL-search parameters for shareable table filters and pagination. Favor component/local state for transient UI; avoid Redux or another global client state framework in V1 absent a demonstrated requirement.
- A browser mutation calls the authorized API, refreshes/refetches affected views, and shows actionable success/conflict/error feedback. Prevent duplicate submits, but backend idempotency remains mandatory.
- Mobile-friendly guest journey: invitation link → mobile verification → invited events → household RSVP. Include keyboard accessibility, focus handling, clear status messages and responsive tables.

## 9.3 Formatting and localization

Persist timestamps in UTC with an IANA wedding timezone; default `Asia/Kolkata`. Render a clear local date/time and include timezone when there is ambiguity. Wedding countdown uses the wedding-local date. Monetary values use integer paise internally and INR formatting such as ₹1,50,000.00 in the UI. English is the initial language; regional localization remains future work.

# 10. Amazon S3 integration

## 10.1 Security posture

Use a **private S3 bucket** with all Block Public Access settings enabled, least-privilege IAM credentials, server-side encryption and lifecycle rules. Keep bucket/region/credential configuration in environment secrets. Neither an invitation URL nor an attachment MongoDB ID is authorization to download a file.

## 10.2 Presigned upload sequence

```mermaid
sequenceDiagram
 participant B as Browser
 participant A as Next.js API
 participant D as MongoDB
 participant S as Private S3
 B->>A: Request presign (owner, MIME, size)
 A->>D: Check session, wedding, owner and upload permissions
 A->>D: Create pending attachment metadata + unique object key
 A-->>B: Short-lived upload URL + attachment ID
 B->>S: Upload bytes using signed URL
 B->>A: Complete attachment (attachment ID)
 A->>S: HEAD/check object metadata and size
 A->>D: Mark verified / available after policy checks
 A-->>B: Attachment reference
```

- Suggested POC allowlist: PDF, PNG, JPEG; suggested cap **10 MiB per file** (both are implementation defaults, not PRD approvals).
- Object key convention: `weddings/{weddingId}/{ownerType}/{ownerId}/{randomUUID}`. Do not use untrusted original filenames as keys.
- A signed URL grants temporary access to a key, so use short expiry, authorized ownership checks, fixed MIME/size constraints where possible, and complete-upload verification. Do not trust browser-supplied MIME or file extension alone.
- For real-user deployment, add content sniffing, malware scanning/quarantine and safe download headers; the POC can restrict attachments and mark scanning as a production-readiness gate rather than claiming unscanned uploads are safe.
- Presigned download URLs are short-lived and only generated after re-checking access against the resource owner and wedding. Store only `s3Key`, metadata and status in MongoDB; never expose bucket credentials.
- Orphan cleanup: daily/periodic maintenance can remove abandoned pending objects. Deletion/retention policies must coordinate S3 objects and MongoDB metadata, not leave accessible files after record revocation.

# 11. Notifications and daily scheduling

## 11.1 Delivery scope

In V1, task, payment, event and pending-RSVP reminders are **in-app notifications**. Guests receive event notices in the guest portal. Manual WhatsApp share text is generated and copied by organizers; the system does not send automated WhatsApp messages.

## 11.2 Schedule and rule engine

Use one Vercel Cron route, for example a UTC schedule of `30 3 * * *` corresponding nominally to **09:00 IST**. Vercel execution timing can vary by plan and is not an exact-minute guarantee. The job evaluates dates according to each wedding's timezone and processes due windows since the last successful run, including missed days where practical. It must not send an alert to a guest for an uninvited event.

```mermaid
flowchart LR
 CRON["Daily Vercel Cron"] --> AUTH["Verify CRON_SECRET"]
 AUTH --> LEASE["Acquire MongoDB job lease"]
 LEASE --> RULES["Evaluate tasks / payments / events / pending RSVP"]
 RULES --> UPSERT["Idempotent notification upsert"]
 UPSERT --> LOG["Record jobRun, counts, errors"]
```

Recommended `eventKey` structure: `weddingId:recipient:type:sourceId:localDate:ruleVersion`. Create a unique compound index. Use a lease/lock with expiry so overlapping invocation cannot produce conflicting jobs; do not depend on cron retry for recovery. Error logs omit PII and alert operators if a run fails. Manual replay should take a logical day or date window and remain idempotent.

# 12. Security architecture, privacy and audit

## 12.1 Threat/control mapping

| Risk | Required control |
|---|---|
| Broken object-level authorization | Verify `weddingId`, membership, role and resource ownership in every service/repository operation; negative tests. |
| Login brute force / OTP abuse | IP + account/invitation throttles, expiry, bounded attempts, generic responses, audit of failures. |
| Session theft / fixation | Secure HTTP-only opaque cookies, token rotation, expiry, server-side revocation, TLS. |
| CSRF on cookie-authenticated mutations | Origin/Referer validation, SameSite cookies and CSRF token where necessary; do not rely on SameSite alone. |
| Password compromise | Argon2id hashing, secret storage, lockout/backoff, reset token expiration and invalidation. |
| NoSQL injection / overposting | Zod strict schemas, explicit Mongoose update allowlists, never pass raw filters/operators through. |
| XSS / unsafe HTML | React escaping, sanitization when rich HTML is ever supported, CSP where practical. |
| S3 document exposure | Private bucket, least privilege, server-side ownership check, short-lived URLs, content checks. |
| Financial corruption / duplicate payment | Integer amounts, transactions, unique idempotency keys, audit/reversal records. |
| Cross-wedding data leakage | Tenant-aware query helpers + compound indexes + integration tests. |
| Excel/CSV formula injection | Escape text beginning with spreadsheet formula operators before export. |
| Accidental admin removal or wedding deletion | Two-admin approval for removal. Explicit confirmation, soft deletion, and audit trail for weddings. |
| Secrets exposed in logs/build | Environment management, secret scanning, log redaction, no credentials in client bundles. |

## 12.2 Audit event design

Audit events include `weddingId`, `actorId`, actor role, action, target resource ID, timestamp, request/correlation ID, changed field names and bounded before/after metadata for selected sensitive operations. Do not store plaintext passwords, OTPs, session secrets, full signed S3 URLs or unnecessary guest PII in audit logs. Log expense/payment creation, reversal, RSVP overrides, access changes, approval decisions, wedding lifecycle and vendor status changes.

## 12.3 Privacy, retention and recovery

Before deploying with real guests, prepare a privacy notice, data retention/deletion policy, access procedures, and a review of applicable Indian data-protection and messaging requirements. For the POC use fictional or consented data. Database backups and restore testing must be configured for any real user deployment; the availability and backup features depend on the chosen Atlas cluster tier. S3 lifecycle/versioning is a separate decision from MongoDB backup. POC target: document one working recovery drill, not an unverified RPO/RTO commitment.

# 13. Deployment architecture and CI/CD

## 13.1 Environments and controls

| Environment | App | Database | S3 / OTP posture |
|---|---|---|---|
| Local | `next dev` on workstation | Local or dedicated dev MongoDB | Dev-only files; fake OTP allowed in private development |
| Automated tests | CI runner | Dedicated isolated MongoDB test database (replica set when testing transactions) | Mock S3; deterministic OTP adapter |
| Vercel preview | Protected preview deployment | Isolated preview DB with synthetic data | Separate S3 prefix/bucket, **no test OTP bypass exposed publicly** |
| Online POC | Vercel production deployment, non-commercial POC | Dedicated Atlas POC DB | Private S3 bucket, proper secret management; real SMS required if real guests use it |

Separate credentials, database names and bucket prefixes at a minimum. Preview deployments should be access protected and must never use production customer data by default. Confirm Vercel plan and Atlas networking constraints before real use.

## 13.2 GitHub Actions and deployment gates

```mermaid
flowchart LR
 DEV["Feature branch"] --> PR["Pull request"]
 PR --> CI["GitHub Actions: lint / typecheck / Vitest / build / Playwright"]
 CI --> PREV["Vercel preview + smoke review"]
 PREV --> MAIN["Protected merge to main"]
 MAIN --> PROD["Vercel POC deployment"]
 PROD --> SMOKE["Post-deploy smoke checks + monitoring"]
```

Recommended scripts: `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integration`, `npm run test:e2e`, `npm run build`. Require checks to pass before merge. Playwright CI should install required browser dependencies and save traces on failure. CI uses synthetic credentials only. On production deployment, validate environment schema at startup/build (without printing secrets); configuration for dev-only OTP **must fail** when deployed.

## 13.3 Cron example

```json
{
  "crons": [
    { "path": "/api/internal/cron/daily", "schedule": "30 3 * * *" }
  ]
}
```

A Vercel-issued cron request must be authenticated using a secret (for example, a server-side `CRON_SECRET` bearer check) and must never depend on a regular user cookie. Verify current scheduling quota/precision on the selected Vercel plan during deployment. Treat schedule invocations as at-least-once/missed-run-tolerant from the application's point of view through idempotent, replayable processing.

## 13.4 Required environment variables (illustrative)

| Variable | Used by | Notes |
|---|---|---|
| `MONGODB_URI` | Server | Never public; scoped to environment. |
| `MONGODB_DB_NAME` | Server | Distinct DB per environment. |
| `SESSION_COOKIE_SECRET` | Server | Long random secret; do not expose to client. |
| `AWS_REGION`, `S3_BUCKET_NAME` | Server | Environment-specific private bucket. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Server / deployment configuration | If static IAM creds used, least privilege and rotation; prefer role-based temporary credentials when supported. |
| `CRON_SECRET` | Internal cron route | Must be high entropy and private. |
| `SMS_PROVIDER_*` | Production-only OTP adapter | Selected and configured before real-user launch. |
| `TEST_OTP_ENABLED` | Strict local-only test configuration | Rejected in deployed environments. |
| `APP_BASE_URL` | Auth links | Canonical origin for cookie/redirect/CSRF checks. |

## 13.5 Monitoring and operations

Collect structured application error logs, authentication failure aggregates, scheduled-job outcome/last-success, database connectivity health, S3 error rates and API latency (without sensitive payloads). Define a small operational runbook: deployment rollback, compromised session revocation, lost DB connectivity, failed cron replay and recovery from accidental soft deletion. No separate monitoring vendor is required for POC, but error visibility must exist.

# 14. Testing and quality assurance

## 14.1 Test layers

| Layer | Tools | First-version coverage |
|---|---|---|
| Unit | Vitest | Currency math, RSVP caps, permission functions, Zod schemas, reminder classification, idempotency logic. |
| Component | Vitest + React Testing Library | Admin forms, validation, guest RSVP steps, confirmations, role-filtered navigation. |
| Integration | Vitest + isolated MongoDB | Wedding isolation, Mongoose unique indexes, payment transactions, RSVP updates, session revocation, approval races. |
| E2E | Playwright (Chromium first) | Admin onboarding, event/invitation, OTP-to-RSVP, vendor payment, exports, notifications. |
| Operational smoke | CI / manual checklist | Health, auth, DB, S3 upload/download, cron protected endpoint on preview/POC. |

Use deterministic fixture builders for two separate weddings, both equal admins, one organizer and multiple household guests. Run integration tests only against a database explicitly marked for testing and prevent destructive test cleanup against production URI. Use a replica-set-capable test DB for MongoDB transaction coverage, ideally in isolated CI infrastructure.

## 14.2 Critical acceptance tests mapped from the PRD

| Scenario | Verification |
|---|---|
| AT-01, AT-14 | Two equal admins; revoked member immediately denied protected resources. |
| AT-02, AT-05, AT-13 | Organizer, guest, and cross-wedding negative authorization tests. |
| AT-03 | Guest import validation, preview, duplicate suppression and retry safety. |
| AT-04, AT-10 | OTP-scoped household RSVP, attendee cap and dashboard/report reconciliation. |
| AT-06 | Vendor mapped to multiple events without duplicate profile/cost. |
| AT-07, AT-08, AT-15 | Expense-payment arithmetic, milestone dues, idempotent concurrent payment. |
| AT-09 | Overdue task generates one recipient-scoped reminder. |
| AT-11 | Exports correctly contain expenses (not budgets) and permissions. |
| AT-12 | Deployed environment refuses development OTP bypass. |
| Additional security gate | Two-admin approval/rejection/expiry/concurrency and session token revocation. |
| Additional storage gate | Unauthorized attachment access denied; S3 upload metadata checked. |

## 14.3 Quality gates

Before merging: TypeScript compilation, lint, unit tests, critical integration tests and build must pass. Run core E2E journeys on PR/preview for meaningful changes and at least before POC release; preserve Playwright failure traces. No known high-severity auth, cross-wedding authorization, expense corruption or exposed private files are acceptable at launch. Record any noncritical exceptions explicitly rather than silently dropping approved PRD features.

# 15. Non-functional requirements, roadmap and readiness

## 15.1 Non-functional targets for the initial POC

| Concern | Initial design target / verification |
|---|---|
| Performance | Common screens usefully respond within ~3 seconds under agreed pilot load; measure p50/p95 and server timings. |
| Scale | Validate PRD sample wedding: 1,000 invited people, 30 ceremonies, 100 vendors, 500 tasks. |
| Security | No cross-wedding access, no test OTP in deployed builds, scoped exports, private S3, secure sessions. |
| Integrity | Expense/report totals reconcile; RSVP totals reconcile by event; retries do not duplicate payments. |
| Reliability | Daily notification process is replayable; errors are logged; failed cron does not corrupt state. |
| Recovery | Document and test MongoDB restoration/soft deletion handling before real usage. |
| Usability | Responsive admin and guest flows with keyboard support and clear form validation. |
| Localization | INR and India-first dates; wedding-local timezone; English UI initially. |
| Observability | Logs and request IDs for failures, auth/approval audits, cron last-success signal. |
| Maintainability | Domain modules, typed service boundaries, testable repositories, migration/change discipline. |

## 15.2 Known risks and mitigations

| Risk | Severity | Mitigation / decision gate |
|---|---|---|
| Custom authentication is error-prone | High | Review against OWASP and Next.js guidance; security tests; do not compromise hashing/session handling. |
| Vercel-to-Atlas networking may require broad IP access | High before real data | DB least privilege/TLS; assess controlled egress/private connectivity options or hosting change before commercialization. |
| OTP provider and password email not yet selected | High for real users | Private development only until production integrations and abuse controls are tested. |
| Dual approval can deadlock when one admin unavailable | Medium | Block unilateral actions; define verified recovery/admin replacement procedure before real use. |
| S3 presigned upload abuse / malware | High for real users | Restrict file types/sizes and ownership; quarantine and scan before serving real-user uploads. |
| Cron accuracy, overlap and missed runs | Medium | Date-window rules, unique notification keys, lease, logs, manual replay. |
| Concurrency in payments / RSVPs | High | Unique keys, transactions, versions, tests. |
| Compliance and private guest data | High before commercial launch | Consent/privacy/retention review and secure handling prior to collecting real data. |

## 15.3 Suggested build sequence

| Milestone | Scope | Acceptance checkpoint |
|---|---|---|
| M1 — Foundation | Next.js, TypeScript, UI, MongoDB connection, Zod, CI, test environment | CI green; local + preview deploy; DB isolation test. |
| M2 — Identity / wedding | Admin login, invites, membership, wedding setup, RBAC, guest OTP adapter | Two admins share workspace; unauthorized users blocked. |
| M3 — Core planning | Events, tasks, vendors, guests/invitations, import | CRUD and cross-domain links; no cross-wedding leaks. |
| M4 — Money / RSVP | Expenses, payments/milestones, guest RSVP, report aggregates | Arithmetic, duplicate safety, headcount reconciliation. |
| M5 — Operations | S3 documents, notifications/cron, report exports, audit/admin approvals | S3 privacy, reminders, two-admin approval, export checks. |
| M6 — POC validation | Playwright journeys, accessibility/performance checks, fixes and demo data | All required PRD acceptance tests pass or exception approved. |

## 15.4 Decisions still needed before implementation freeze

These are not changes to the approved architecture baseline, but implementation details requiring confirmation:

1. Exact admin replacement/recovery process when one of the two administrators is unavailable; status after an approved admin removal.
2. Whether the suggested 30-day soft-deletion recovery period is accepted, and who can restore it.
3. OTP/SMS and transactional-email provider choices for real-user deployment.
4. Final RSVP close policy and correction privileges; mobile-number collision resolution experience.
5. Final organizer permission presets and file upload type/size limits.
6. S3 malware-scanning approach, data retention periods, backup tier and recovery objectives for real users.
7. Vercel and Atlas networking model/hosting tier when moving beyond a private/non-commercial POC.

## 15.5 Architecture acceptance checklist

- [ ] All 12 business domains and 71 PRD requirements have ownership and test traceability.
- [ ] No budget functionality or excluded phase-2/3 features leak into POC design.
- [ ] Authentication sessions, guest OTP, equal admin rights and two-admin approval are enforced server-side.
- [ ] All wedding-specific operations scope MongoDB queries by wedding plus principal authorization.
- [ ] Expenses/payments/milestones have one canonical financial model with idempotent writes.
- [ ] Household RSVP access and event-specific counts reconcile.
- [ ] S3 is private and file access cannot be inferred from object IDs or URLs alone.
- [ ] Cron job is protected, idempotent, auditable and safe after a missed run.
- [ ] Local/test/preview/POC configurations and secrets are isolated.
- [ ] Vitest + React Testing Library + Playwright + isolated MongoDB CI are operational.
- [ ] Security/privacy and unresolved operational issues are explicitly closed before real guests use the app.

---

# Appendix A — PRD-to-architecture traceability

Each approved PRD requirement maps to a domain service, API/resource group and one or more tests. The ID ranges below jointly cover all **71** approved subfeatures.

| PRD domain | IDs | Count | Architecture owner |
|---|---|---:|---|
| Wedding Setup & Management | WS-01–WS-05 | 5 | Wedding module |
| Authentication & User Roles | AU-01–AU-05 | 5 | Auth and permissions module |
| Central Wedding Dashboard | DB-01–DB-05 | 5 | Dashboard read model |
| Expense & Payment Management | EX-01–EX-05 | 5 | Expenses / Payments module |
| Guest Management | GU-01–GU-06 | 6 | Guests / RSVP module |
| Event & Ceremony Management | EV-01–EV-07 | 7 | Events module |
| Vendor Management | VE-01–VE-08 | 8 | Vendors module |
| Task & Responsibility Management | TA-01–TA-07 | 7 | Tasks module |
| Invitations, RSVP & Communication | IN-01–IN-06 | 6 | Invitations / Announcements module |
| Reports & Data Export | RE-01–RE-06 | 6 | Reports module |
| Notifications & Alerts | NO-01–NO-05 | 5 | Notifications module |
| Settings, Privacy & Administration | SE-01–SE-06 | 6 | Settings / Audit module |
| **Total** | | **71** | |

# Appendix B — Reference documentation (checked November 2026)

The links support framework/platform capabilities, not claims that these services have already been configured for this project.

1. Next.js, [App Router](https://nextjs.org/docs/app) and [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers).
2. Next.js, [Authentication guidance](https://nextjs.org/docs/app/guides/authentication): application-owned session and authorization responsibility; security recommendations.
3. MongoDB, [Multi-document transactions](https://www.mongodb.com/docs/manual/core/transactions/) and [TTL indexes](https://www.mongodb.com/docs/manual/core/index-ttl/).
4. AWS, [S3 presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html), [Block Public Access](https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html) and [default server-side encryption](https://docs.aws.amazon.com/AmazonS3/latest/userguide/serv-side-encryption.html).
5. Vercel, [Cron jobs](https://vercel.com/docs/schedules/cron-jobs) and [Git deployments](https://vercel.com/docs/git).
6. OWASP, [Password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [Session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
7. Playwright, [Continuous Integration](https://playwright.dev/docs/ci).

**End of System Architecture Document v1.0.**

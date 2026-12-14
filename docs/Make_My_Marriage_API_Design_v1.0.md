# Make My Marriage — REST API Design Document

**Document version:** 1.0  
**Date:** 12 November 2026  
**Status:** Proposed implementation contract for review; APIs not yet built  
**Baselines:** Approved Product Requirements Document v1.0 (71 features), System Architecture Document v1.0 (architecture baseline v1.5), Database Design Document v1.0 (24 logical MongoDB collections)  
**Technology:** Full-stack Next.js App Router / Node.js / TypeScript; MongoDB Atlas + Mongoose; Zod; custom session auth; Amazon S3; Vercel Cron  
**Target:** V1 personal, non-commercial POC; local development followed by Vercel deployment

> **Decision summary:** One JSON REST API under `/api/v1`, server-owned wedding/guest authorization, opaque database-backed session cookies, Zod request contracts, canonical expense/payment accounting in integer INR paise, one household RSVP per event, presigned private-S3 attachments, one daily reminder runner, and two-admin consent for administrator removal and confirmed soft deletion by either active wedding admin. **There is no budget API or budget-report endpoint.**

## Document control

| Concern | Source-of-truth decision |
|---|---|
| Scope | Approved 12 product modules and 71 PRD subfeatures; no unapproved additions |
| Admins | Bride/groom administrators have equal standard permissions after onboarding |
| Login | Email/password for admins/organizers; mobile OTP for household guests; **no Better Auth/Auth.js** |
| Sessions | Opaque random cookie token; hashed token stored in `sessions` collection |
| Money | INR only, safe integer paise (`amountPaise`); actual expenses and payments, no budgets |
| Guest invite | One active household invitation per wedding + mobile; event-specific invitation and RSVP |
| File transfer | S3 presigned upload/download; APIs store/check metadata only |
| Scheduler | Vercel daily Cron -> authenticated internal endpoint -> idempotent in-app notifications |
| Delivery | REST specifications/design, not generated routes, server, OpenAPI client or live integrations |

## 1. Purpose, scope, and design status

This document transforms the approved functional, architectural, and database requirements into a reviewable **HTTP API contract** for both the administrative wedding workspace and guest portal. It is intended to guide Next.js Route Handler implementation, Zod DTO definitions, service boundaries, security review, and Vitest/Playwright tests. Endpoint paths, exact errors, payload schemas, and rates in this document are **API-design proposals** until formally adopted by the development team. Established product business rules remain fixed.

**Included domains:** Authentication; weddings and memberships; approvals; dashboard; expenses/payments/categories; guest directory/import; household invitations/RSVP; ceremonies; vendors/milestones; tasks/comments; guest announcements/manual sharing; S3 attachments; reports/exports; notifications; settings and audit; internal daily scheduler.

**Explicit exclusions:** Budget creation/targets/summaries/comparison reports, family-split finance, public guest browsing, accommodation/transport, photo gallery/livestream, payment gateway, vendor marketplace, automated WhatsApp/SMS event reminders, native app-only services. Production SMS OTP is a **launch prerequisite**, not delivered in the local-test adapter.

**Non-goal:** This document does not create MongoDB collections, provision Vercel/AWS resources, supply secrets, or implement endpoints.

## 2. API context and design principles

```mermaid
flowchart TD
  B[Admin / organizer browser] --> R[Next.js Route Handlers /api/v1]
  G[Guest browser with OTP session] --> R
  R --> A[Session + membership/invitation authorization]
  A --> V[Zod validation + domain services]
  V --> M[(MongoDB Atlas via Mongoose)]
  V --> S[(Private Amazon S3)]
  C[Vercel daily Cron] --> I[Authenticated /api/internal/cron/daily]
  I --> V
```

1. **Single deployable:** Route Handlers execute inside the full-stack Next.js modular monolith. They delegate to `src/modules/*/services` and repositories; they must not contain accounting/authorization logic directly.
2. **Wedding scope:** Administrative business APIs nest under `/weddings/{weddingId}`. Backends establish effective scope using a current session and active membership; they never trust an arbitrary supplied `weddingId`.
3. **Guest scope:** `/guest/me/*` uses the verified session's `weddingId` and `invitationId`; no guest client-supplied wedding or invitation IDs authorize data access.
4. **Least privilege:** Deny by default; check membership, capability, resource ID and requested fields. Avoid mass assignment.
5. **Canonical money:** Expenses hold incurred amounts, payments hold settlements; vendor milestone/quote figures do not increase expense reports.
6. **Safe retries:** Idempotency keys for payment creation, reversals, invite/import commitment and sensitive actions as needed; document versions for conflicting edits.
7. **Tenant/privacy:** All nested database reads and writes require `weddingId` filtering, including attachments, exports, audit, task comments, vendor references, and batch imports.
8. **Explicit failure:** Standardized HTTP statuses and machine-readable error codes; do not leak passwords, OTPs, session tokens, private object keys, stack traces, or unrelated wedding data.

## 3. HTTP conventions and shared behavior

| Topic | V1 contract |
|---|---|
| Base URL | `https://{app-host}/api/v1` for public application API; local `http://localhost:3000/api/v1` |
| Internal route | `/api/internal/cron/daily` (excluded from public business API version) |
| Content type | JSON request and response (`application/json`), except CSV/XLSX, and direct S3 PUT/GET |
| IDs | Public `id` values are opaque 24-hex MongoDB ObjectId strings; clients never submit `$` operators |
| Times | ISO-8601 UTC timestamps with `Z`; wedding local display computed using `weddings.timeZone` |
| Currency | `INR`; represent monetary values exclusively as integer `amountPaise` or `*Paise` |
| Sorting | Deterministic `sort` enum with `_id` tie-breaker; no raw MongoDB sort fragments |
| Pagination | `limit` default 20, maximum 100; opaque HMAC-signed `cursor` bound to filter/sort/scope; `nextCursor` nullable |
| Query filters | Explicit Zod allowlists; reject invalid dates, unknown sort fields and excessive limit |
| Create success | `201 Created` with `data`; `Location` header where appropriate |
| Update/read success | `200 OK` with `data`; deletion/mark-read may use `204 No Content` |
| Async create | `202 Accepted` for OTP request/import processing where applicable |
| Conditional edits | Strong application `ETag: "vN"`; `If-Match` required for specified mutable records; stale returns `412` |
| Idempotent writes | `Idempotency-Key` header with stable request fingerprint; same key + same body returns original result, changed body returns `409` |
| Request identification | `X-Request-Id` response header and `meta.requestId` / `error.requestId` for support correlation |
| Cache | `Cache-Control: private, no-store` for session, guest, expense, vendor, report, attachment and sensitive responses |
| Browser access | Same-origin only for POC; no `Access-Control-Allow-Origin: *` with credentials; CSRF protection for cookie-auth writes |

**List response**

```json
{
  "data": [{ "id": "507f1f77bcf86cd799439011", "title": "Mehendi" }],
  "meta": {
    "requestId": "req_demo_001",
    "page": { "limit": 20, "nextCursor": null, "hasMore": false }
  }
}
```

**Single-resource response**

```json
{
  "data": { "id": "507f1f77bcf86cd799439011", "version": 2 },
  "meta": { "requestId": "req_demo_002" }
}
```

**Error envelope**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid values.",
    "requestId": "req_demo_003",
    "details": [{ "field": "amountPaise", "issue": "Must be a positive integer" }]
  }
}
```

| Status | Typical meaning | Stable API code(s) |
|---|---|---|
| 400 | Malformed JSON/parameter | `BAD_REQUEST`, `INVALID_ID` |
| 401 | Missing, expired or invalid identity | `AUTH_REQUIRED`, `INVALID_CREDENTIALS`, `OTP_INVALID` |
| 403 | Authenticated but insufficient role/capability | `FORBIDDEN`, `CSRF_REJECTED` |
| 404 | Missing or intentionally concealed cross-wedding resource | `NOT_FOUND` |
| 409 | Business conflict / duplicate / insufficient balance | `DUPLICATE`, `STATE_CONFLICT`, `PAYMENT_EXCEEDS_OUTSTANDING`, `IDEMPOTENCY_CONFLICT` |
| 410 | Revoked or closed invitation when revealing status is safe | `INVITATION_CLOSED` |
| 412 | Invalid `If-Match` version | `VERSION_MISMATCH` |
| 413 | Payload too large | `PAYLOAD_TOO_LARGE` |
| 415 | Unsupported media type | `UNSUPPORTED_MEDIA_TYPE` |
| 422 | Well-formed but semantically invalid state | `VALIDATION_ERROR`, `INVALID_REFERENCE` |
| 428 | Missing required edit precondition | `PRECONDITION_REQUIRED` |
| 429 | Rate limit / OTP throttle | `RATE_LIMITED` with `Retry-After` |
| 500 | Unexpected server error | `INTERNAL_ERROR` |
| 503 | Unavailable database/object storage | `DEPENDENCY_UNAVAILABLE` |

The application should not use user-controlled exception messages directly in the HTTP response. Validation `details` must be field allowlists, never full raw payloads.

## 4. Identity, authentication, cookies and authorization

### 4.1 Supported principals and role capabilities

| Principal | Credential | API access |
|---|---|---|
| Bride admin / Groom admin | Email + password | Equal wedding admin capabilities; all expense records visible |
| Organizer | Email + password | Wedding membership + explicit allowlisted permissions |
| Household guest | Mobile + one-time OTP | Only bound invitation's permitted events, RSVP and eligible announcements |
| Cron job | `Authorization: Bearer <CRON_SECRET>` | Restricted internal notification runner only |

**Recommended capability tokens:** `wedding:read`, `wedding:write`, `members:read`, `members:manage`, `guests:read`, `guests:write`, `invitations:manage`, `events:read`, `events:write`, `vendors:read`, `vendors:write`, `expenses:read`, `expenses:write`, `payments:write`, `tasks:read`, `tasks:write`, `reports:read`, `files:manage`, `notifications:read`, `audit:read`. Organizers receive explicitly assigned subsets; `admin:approveSensitive` is reserved to active equal admins.

**Custom auth rules:** Only library-based Argon2id hashing and cryptographically secure randomness, not invented crypto. Session token appears only in a secure, `HttpOnly`, appropriate `SameSite` cookie; MongoDB stores `tokenHash`. Validate TTL/expiry on every lookup, not by relying on MongoDB TTL deletion. Logout and password changes revoke sessions. Hashing, CSRF, Origin checking, rate limits, lockouts and recovery safeguards apply even to a POC.

**CSRF design:** On cookie-authenticated state-changing methods (`POST`, `PUT`, `PATCH`, `DELETE`), check an application-specific CSRF token associated with the session **and** validate `Origin`/`Host`; enforce JSON content type and reject suspicious cross-origin form requests. Cookie `SameSite=Lax` is additional defense, not the only control. Internal cron uses bearer auth and is exempt from browser CSRF but rejects user-cookie authorization.

**Guest sign-in:** Request requires wedding/invitation context plus registered mobile. API returns a generic accepted message whether or not an invitation matches, to limit mobile enumeration. OTP is random, per-challenge, time-limited, single-use, bound to `invitationId`, and verified through an atomic consume. Rate limit by phone, invitation and IP/source. Test OTP adapter must fail configuration validation on public preview and production deployments; real SMS provider remains a release gate.

**Membership rules:** Every business operation re-evaluates active `weddingMemberships` and resource wedding IDs. A resource not belonging to an accessible wedding returns `404` to avoid enumeration. Guest endpoints never return guest directories, expenses, contracts, payment references, or other households' contact details.

### 4.2 Authentication/session sequence

```mermaid
sequenceDiagram
  participant U as Browser
  participant H as Next.js Auth API
  participant D as MongoDB
  U->>H: POST /api/v1/auth/login
  H->>D: Find user + verify Argon2id hash
  H->>D: Create session with hashed opaque token
  H-->>U: Set secure HttpOnly cookie
  U->>H: GET /api/v1/weddings/{id}/expenses
  H->>D: Check current session + active wedding membership
  H-->>U: Only permitted expense data
```

### 4.3 Suggested authentication endpoints

### Account & organizer authentication

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| POST `/auth/login` | Verify email/password or create a first-time account when `createIfMissing` is true; create database session; set secure cookie | Public, throttled |
| POST `/auth/logout` | Revoke current session; clear cookie | Authenticated |
| GET `/auth/me` | Return current principal and accessible wedding memberships (safe fields) | Authenticated |
| POST `/auth/password-reset/request` | Generic accepted response; email one-time recovery link | Public, throttled |
| POST `/auth/password-reset/confirm` | Consume reset proof; set Argon2id hash; revoke prior sessions | Validated reset token |
| POST `/auth/invites/accept` | Accept a membership invitation; set initial password or join existing account | Single-use verified invite |

**Contract notes.** The browser opts into account creation with `createIfMissing: true`. New accounts require a password of at least 12 characters and can create their own wedding. Membership in an existing wedding requires an invitation. Operators can also provision accounts using the setup script. Send invite links only to controlled/verified email destinations. Password-reset email provider is to be selected before deploying real users.

### Guest OTP and invitation-scoped session

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| POST `/guest-auth/request-otp` | Resolve invite/mobile privately; create OTP challenge; return generic `202` | Public; IP/phone/invite throttling |
| POST `/guest-auth/verify-otp` | Atomically consume valid OTP; create invitation-scoped session | Valid challenge |
| POST `/guest-auth/logout` | Revoke guest session and cookie | Guest |
| GET `/guest/me` | Return public wedding display + own household invitation summary | Guest |

**Contract notes.** Never allow a link token or mobile number alone to grant guest access. If the active invitation phone number is ambiguous within a wedding, deny OTP issuance and require organizer resolution.

### 4.4 Example admin login and guest OTP contracts

```http
POST /api/v1/auth/login
Content-Type: application/json

{"email":"admin@example.test","password":"<user-supplied secret>"}
```

```json
{
  "data": {
    "user": {"id":"507f1f77bcf86cd799439011","displayName":"Bride Admin"},
    "memberships": [{"weddingId":"507f191e810c19729de860ea","role":"admin","side":"bride"}]
  },
  "meta":{"requestId":"req_login_01"}
}
```

`Set-Cookie` is handled only by the server; no session token is returned in JSON. On bad credentials, the same generic `401 INVALID_CREDENTIALS` is returned for unknown email and wrong password.

```http
POST /api/v1/guest-auth/request-otp
Content-Type: application/json

{"invitationToken":"<invitation-link-token>","phoneE164":"+919876543210"}
```

```json
{"data":{"requestId":"otp_attempt_opaque_001","message":"If the invitation matches, a code will be sent."},"meta":{"requestId":"req_otp_01"}}
```

```http
POST /api/v1/guest-auth/verify-otp
Content-Type: application/json

{"requestId":"otp_attempt_opaque_001","code":"123456"}
```

Success sets a guest-only secure cookie and returns the guest's authorized invitation summary. Numeric OTP samples are placeholders, not a fixed testing bypass. **Proposed defaults:** 5-minute OTP expiry; up to five attempts per challenge; 10-minute token-less login cooldown after repeated failures; configure precise thresholds during security testing.

## 5. Complete endpoint inventory by business domain

**Reading the tables:** Routes shown here omit `/api/v1`. `A` = active equal admin, `O(capability)` = organizer explicitly granted the operation, `G` = verified guest for own invitation, `S` = authenticated user session. Guest resource links do not inherit admin privileges. All mutation routes require CSRF/Origin safeguards for cookie-authenticated browsers.

### 5.1 Wedding setup, settings and memberships (WS, AU, SE)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| POST `/weddings` | Create wedding workspace; initial creator is bride/groom admin | S; controlled bootstrap |
| GET `/weddings` | List weddings of authenticated active user | S |
| GET `/weddings/{weddingId}` | Read shared wedding settings, lifecycle and schedule summary | A / O(wedding:read) |
| PATCH `/weddings/{weddingId}` | Edit title, couple, venue, date, timezone; versioned | A / O(wedding:write) |
| DELETE `/weddings/{weddingId}` | Soft-delete with JSON `{"confirm":true}`. Returns `204` on success or an eligible retry. | A |
| POST `/weddings/{weddingId}/archive` | Archive completed wedding (non-destructive) | A |
| GET `/weddings/{weddingId}/members` | List active/pending organizers and equal admins | A / O(members:read) |
| POST `/weddings/{weddingId}/membership-invites` | Issue organizer or second-admin invite | A |
| GET `/weddings/{weddingId}/membership-invites` | List invitations/status; never raw invite token | A |
| POST `/weddings/{weddingId}/membership-invites/{inviteId}/revoke` | Revoke unused membership invitation | A |
| PATCH `/weddings/{weddingId}/members/{membershipId}` | Update organizer permissions/side or suspend; no admin removal shortcut | A |
| GET `/weddings/{weddingId}/audit` | Page through sanitized administrative change history | A / O(audit:read) |

**Contract notes.** Both active admins use the same capability set; `createdBy` is not a special superior role. Membership updates never silently escalate an organizer to admin. Archival and sensitive deletion are separate flows.

The first Edit Wedding release supports `title`, either name within `couple`, and `primaryDateAt` on PATCH, for active wedding admins. Wedding GET and PATCH return `ETag: "vN"`. Send that version in `If-Match` when editing. Archived weddings are read-only and return `409`. Organizer editing and the remaining fields are deferred.

### 5.2 Two-admin sensitive approvals (SE)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| POST `/weddings/{weddingId}/admin-approvals` | Request `removeAdmin`; requester casts first consent | A |
| GET `/weddings/{weddingId}/admin-approvals` | List pending/history, with target and request expiry | A |
| GET `/weddings/{weddingId}/admin-approvals/{approvalId}` | View current approval and target state | A |
| POST `/weddings/{weddingId}/admin-approvals/{approvalId}/approve` | Second distinct admin approves; execute if still valid | Other active A |
| POST `/weddings/{weddingId}/admin-approvals/{approvalId}/reject` | Second distinct admin rejects; audit decision | Other active A |

**Contract notes.** Only the approval service can remove an active admin. Wedding deletion uses the dedicated DELETE route and retains records in the POC. A minimum two-active-admin policy means removing one of only two admins must be blocked until a replacement has joined. Wedding recovery window is proposed at 30 days, awaiting product approval; restoration endpoint is not enabled until confirmed.

### 5.3 Dashboard (DB)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| GET `/weddings/{weddingId}/dashboard` | Countdown, invited/RSVP counts, next events, tasks and vendor/payment alerts | A / O(scoped dashboard read) |

**Contract notes.** Dashboard **must not** return planned budget, remaining budget, budget vs actual or any budget-specific data. Expense totals, if displayed in an expense context, are incurred/paid/outstanding only.

### 5.4 Expense categories and actual expenses (EX)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| GET `/weddings/{weddingId}/expense-categories` | List category options | A / O(expenses:read) |
| POST `/weddings/{weddingId}/expense-categories` | Create category name and unique slug | A / O(expenses:write) |
| PATCH `/weddings/{weddingId}/expense-categories/{categoryId}` | Rename/reorder or deactivate category | A / O(expenses:write) |
| GET `/weddings/{weddingId}/expenses` | Paginated expenses with category/date/event/vendor filters | A / O(expenses:read) |
| POST `/weddings/{weddingId}/expenses` | Record actual incurred expense; `paidAmountPaise=0` | A / O(expenses:write) |
| GET `/weddings/{weddingId}/expenses/{expenseId}` | Read expense and derived paid/outstanding totals | A / O(expenses:read) |
| PATCH `/weddings/{weddingId}/expenses/{expenseId}` | Correct allowed fields; cannot set paid cache or lower below paid | A / O(expenses:write) |
| POST `/weddings/{weddingId}/expenses/{expenseId}/void` | Void only when payments settled/reversed; audit reason | A / O(expenses:write) |
| GET `/weddings/{weddingId}/expenses/{expenseId}/payments` | Read posted/reversed payment history | A / O(expenses:read) |
| POST `/weddings/{weddingId}/expenses/{expenseId}/payments` | Post actual payment; idempotency, transaction, balance check | A / O(payments:write) |
| POST `/weddings/{weddingId}/payments/{paymentId}/reverse` | Reverse posted payment with reason and idempotency | A / O(payments:write) |

**Contract notes.** Expense amounts are integers in paise and recorded directly; there is no expense approval step. Clients cannot submit `paidAmountPaise`, `weddingId`, `recordedBy`, `status`, or audit fields to override server-owned values.

### 5.5 Guest directory, household invites and imports (GU, IN)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| GET `/weddings/{weddingId}/guests` | List contacts; query name, phone, side, cursor | A / O(guests:read) |
| POST `/weddings/{weddingId}/guests` | Create guest contact; normalize mobile | A / O(guests:write) |
| GET `/weddings/{weddingId}/guests/{guestId}` | Read individual contact, restricted fields | A / O(guests:read) |
| PATCH `/weddings/{weddingId}/guests/{guestId}` | Edit directory contact | A / O(guests:write) |
| POST `/weddings/{weddingId}/guests/import/preview` | Validate CSV/XLSX sample and stage import batch | A / O(guests:write) |
| POST `/weddings/{weddingId}/guests/import/{batchId}/commit` | Idempotent import commit; row-level failures | A / O(guests:write) |
| GET `/weddings/{weddingId}/guests/import/{batchId}` | Review import summary and safe errors | A / O(guests:read) |
| GET `/weddings/{weddingId}/invitations` | Page through household invitations | A / O(invitations:manage) |
| POST `/weddings/{weddingId}/invitations` | Create household invitation and event invitations | A / O(invitations:manage) |
| GET `/weddings/{weddingId}/invitations/{invitationId}` | Show household capacity, event assignments, status | A / O(invitations:manage) |
| PATCH `/weddings/{weddingId}/invitations/{invitationId}` | Edit capacity/phone/state; enforce duplicate-mobile invariant | A / O(invitations:manage) |
| PUT `/weddings/{weddingId}/invitations/{invitationId}/events/{eventId}` | Assign/update one event entitlement and `allowedCount` | A / O(invitations:manage) |
| DELETE `/weddings/{weddingId}/invitations/{invitationId}/events/{eventId}` | Cancel entitlement, retain RSVP audit data | A / O(invitations:manage) |
| GET `/weddings/{weddingId}/events/{eventId}/rsvps` | Guest response table/headcounts for event | A / O(guests:read) |
| PUT `/weddings/{weddingId}/invitations/{invitationId}/events/{eventId}/rsvp` | Admin-corrected household RSVP with audit reason | A / O(guests:write) |
| POST `/weddings/{weddingId}/invitations/{invitationId}/share-text` | Create copyable manual invitation text/link; no automated send | A / O(invitations:manage) |

**Contract notes.** One active invitation per wedding/mobile; event-specific `eventInvitations`; one RSVP per `(weddingId,invitationId,eventId)`. CSV/Excel import must flag duplicates and avoid silently overwriting active invitations. No guest preference/companion profiles or advanced grouping system.

### 5.6 Guest-facing invitation and RSVP (GU, IN)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| GET `/guest/me/events` | List only ceremonies on own active event invitations | G |
| GET `/guest/me/events/{eventId}` | Read ceremony location/time, own allowed count and current RSVP | G for invited event |
| PUT `/guest/me/events/{eventId}/rsvp` | Create/update own household response with optimistic version | G for open invited event |
| GET `/guest/me/announcements` | Read announcements visible to own invited events | G |
| GET `/guest/me/notifications` | Read in-app guest notices without exposing other households | G |
| PATCH `/guest/me/notifications/{notificationId}/read` | Mark own guest notification read | G |

**Contract notes.** Guest never supplies an `invitationId` to determine scope. Pending means absence of RSVP; status values are `accepted`, `declined` and `tentative`. Confirmed count is sum of accepted `attendeeCount` values.

### 5.7 Event and itinerary APIs (EV)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| GET `/weddings/{weddingId}/events` | List/sort ceremonies, family side, status and dates | A / O(events:read) |
| POST `/weddings/{weddingId}/events` | Create custom function, schedule, venue, coordinators, itinerary | A / O(events:write) |
| GET `/weddings/{weddingId}/events/{eventId}` | Read function detail, linked resource IDs and schedule | A / O(events:read) |
| PATCH `/weddings/{weddingId}/events/{eventId}` | Edit event/status/coordinators/version | A / O(events:write) |
| GET `/weddings/{weddingId}/events/{eventId}/dashboard` | Event-specific guests, costs, vendors, tasks and status | A / O(events:read) |

**Contract notes.** Event itinerary items are bounded embedded records; update them via versioned event PATCH, not uncontrolled array modifications. Event cancellation does not delete financial or historical guest records.

### 5.8 Vendor and milestone APIs (VE)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| GET `/weddings/{weddingId}/vendors` | Paginate vendors; category, booking, family, event filters | A / O(vendors:read) |
| POST `/weddings/{weddingId}/vendors` | Create vendor profile with responsible side and event IDs | A / O(vendors:write) |
| GET `/weddings/{weddingId}/vendors/{vendorId}` | Read vendor and derived actual payment totals | A / O(vendors:read) |
| PATCH `/weddings/{weddingId}/vendors/{vendorId}` | Update contact, status, event associations and quoted/agreed cost | A / O(vendors:write) |
| GET `/weddings/{weddingId}/vendors/{vendorId}/milestones` | List expected installments and computed allocation status | A / O(vendors:read) |
| POST `/weddings/{weddingId}/vendors/{vendorId}/milestones` | Create installment schedule; optional linked expense | A / O(vendors:write) |
| PATCH `/weddings/{weddingId}/vendors/{vendorId}/milestones/{milestoneId}` | Edit allowable milestone fields; preserve posted allocations | A / O(vendors:write) |

**Contract notes.** Vendor quotation/agreed contract figures and milestones are scheduling/reference values. **Do not add them to expense totals**; only linked `expenses` and posted `payments` are canonical.

### 5.9 Tasks and comments (TA)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| GET `/weddings/{weddingId}/tasks` | List/filter by status, due, side, event, assignee | A / O(tasks:read) |
| POST `/weddings/{weddingId}/tasks` | Create task, memberships, deadline, priority and ownership | A / O(tasks:write) |
| GET `/weddings/{weddingId}/tasks/{taskId}` | Read assignment, status, comments, timestamps | A / O(tasks:read or assigned) |
| PATCH `/weddings/{weddingId}/tasks/{taskId}` | Update status, assignees, dates with version check | A / O(tasks:write or assigned permitted subset) |
| POST `/weddings/{weddingId}/tasks/{taskId}/comments` | Append a bounded comment with server actor/time | A / O(assigned or tasks:write) |

**Contract notes.** Task comments limited by approved V1 cap (proposed 100); only server sets author/time. Assigned organizers may update only explicitly allowed task fields; cannot self-assign admin privileges.

### 5.10 Announcements, notifications and reminders (IN, NO)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| GET `/weddings/{weddingId}/announcements` | List draft/published/archived notices | A / O(invitations:manage) |
| POST `/weddings/{weddingId}/announcements` | Create event-targeted or general guest announcement | A / O(invitations:manage) |
| PATCH `/weddings/{weddingId}/announcements/{announcementId}` | Edit draft/archive; publish with eligibility checks | A / O(invitations:manage) |
| POST `/weddings/{weddingId}/announcements/{announcementId}/share-text` | Build copyable text; no WhatsApp API call | A / O(invitations:manage) |
| GET `/weddings/{weddingId}/rsvp-reminders` | List invitation/event pairs pending RSVP, lastReminderAt | A / O(invitations:manage) |
| POST `/weddings/{weddingId}/rsvp-reminders/{eventInvitationId}/mark-shared` | Record manually shared reminder timestamp | A / O(invitations:manage) |
| GET `/me/notifications` | List own organizer/admin inbox (wedding optional filter) | S |
| PATCH `/me/notifications/{notificationId}/read` | Mark own notification read | S |

**Contract notes.** Daily processing produces in-app notification records, not automated WhatsApp messages or SMS event reminders. Guest notices must be scoped by event invitation eligibility. Clients cannot create arbitrary system reminder notifications.

### 5.11 Reports, exports and audit (RE, SE)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| GET `/weddings/{weddingId}/reports/expenses` | Category/payment/outstanding totals; dates, event/vendor filters | A / O(reports:read + expenses:read) |
| GET `/weddings/{weddingId}/reports/guests` | Invited/accepted/declined/tentative/pending + headcounts | A / O(reports:read + guests:read) |
| GET `/weddings/{weddingId}/reports/vendors` | Booking status, milestones, actual settlement and dues | A / O(reports:read + vendors:read) |
| GET `/weddings/{weddingId}/reports/tasks` | Due/overdue/completed/assigned work and counts | A / O(reports:read + tasks:read) |
| GET `/weddings/{weddingId}/exports/{kind}` | Download CSV or XLSX for `expenses,guests,vendors,tasks` | A / O(reports:read + domain read) |

**Contract notes.** Exports enforce wedding/field permissions; escape spreadsheet formula injection; no budget exports. PDF report generation is not part of V1 API.

### 5.12 Attachments and documents (EX, VE, EV, TA)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| POST `/weddings/{weddingId}/attachments/presign-upload` | Verify owner and requested file; create pending record + signed S3 PUT | A / O(files:manage + owner write) |
| POST `/weddings/{weddingId}/attachments/{attachmentId}/complete` | HEAD-check S3 object; verify size/type/checksum; mark ready | A / O(files:manage + owner write) |
| GET `/weddings/{weddingId}/attachments` | List ready files for one owner resource | A / O(owner read) |
| GET `/weddings/{weddingId}/attachments/{attachmentId}/download` | Authorize then return short-lived private S3 GET URL | A / O(owner read) |
| DELETE `/weddings/{weddingId}/attachments/{attachmentId}` | Soft delete metadata + queue S3 object cleanup | A / O(files:manage + owner write) |

**Contract notes.** Owner types are `expense`, `vendor`, `event`, `task`; never accept arbitrary bucket/objectKey from client. Random non-reused object keys prevent accidental overwrites via presigned PUT.

### 5.13 Internal scheduler (NO)

| Method + path (relative to `/api/v1`) | Behavior | Access |
| --- | --- | --- |
| GET `/internal/cron/daily` **(actual path `/api/internal/cron/daily`)** | Check UTC cron call; process wedding-local reminder windows | Cron bearer secret only |

**Contract notes.** The internal route lives outside `/api/v1`, is not reachable via user cookie privileges, and stores `jobRuns` with deduplicated `eventKey` notifications. Cron retries/missed runs must be safe.

## 6. Canonical resource DTOs and validation catalogue

The tables define the principal writable DTOs. Zod should use strict object validation (`.strict()` or equivalent), explicit bounds, normalized identifiers and separate create/update schemas. Do not accept server-controlled IDs, computed financial totals, `createdBy`, audit stamps, `weddingId` in nested bodies, raw S3 keys or role grants as arbitrary props.

| DTO | Required fields / types | Key checks |
|---|---|---|
| `CreateWedding` | `title:string`, `brideName:string`, `groomName:string`, `primaryDateAt:ISO`, `timeZone:IANA` | Valid local time zone/date, creator's initial side, no elevated custom role |
| `UpdateWedding` | Optional `title`, `couple`, `primaryDateAt`, `primaryVenue`, `timeZone`, `description` | `If-Match`; preserve shared admin rights; map URL allowlist |
| `MembershipInvite` | `email:string`, `intendedRole:admin/organizer`, `side:bride/groom/both`, `permissions:string[]` | Admin only; role and admin-slot restrictions; no permission self-escalation |
| `CreateExpenseCategory` | `name:string`, optional `sortOrder:int` | Wedding-unique slug; cannot delete category referenced by expenses silently |
| `CreateExpense` | `title:string`, `amountPaise:int>0`, `categoryId:ID`, `expenseDate:ISO`, optional `vendorId,eventId,description` | Integer paise safe-range; positive; referenced records same wedding |
| `PostPayment` | `amountPaise:int>0`, `paidAt:ISO`, `method:enum`, optional `referenceText,allocations[]` | `Idempotency-Key`; amount <= remaining; allocations same expense/vendor and <= payment |
| `ReversePayment` | `reason:string` | One-time reversal with audit; idempotent retry; no physical deletion |
| `CreateGuestContact` | `fullName:string`, optional `phoneE164`, `familySide:enum` | Indian/global E.164 normalization; reasonable max lengths |
| `CreateInvitation` | `primaryContactId:ID`, `displayLabel:string`, `phoneE164:E164`, `householdCapacity:int>=1`, `events:[{eventId,allowedCount}]` | One active household/mobile/wedding; allowedCount <= householdCapacity |
| `UpdateEventInvitation` | `allowedCount:int>=1`, `status:open/closed/cancelled` | Same wedding, event active, cap <= household capacity |
| `PutRsvp` | `status:accepted/declined/tentative`, `attendeeCount:int`, optional `version:int` | Accepted 1..allowedCount; declined 0; tentative 0..allowedCount |
| `CreateEvent` | `title`, `ceremonyType`, `familySide`, `startAt`, `endAt`, `venue`, optional `coordinatorMembershipIds[],itinerary[]` | `startAt < endAt`; coordinators active same wedding; bounded itinerary |
| `CreateVendor` | `businessName`, `serviceCategory`, `responsibleSide`, optional `eventIds[],quotedAmountPaise,agreedAmountPaise` | Same-wedding event references; monetary references do not increase expense total |
| `CreateVendorMilestone` | `title`, `dueAt`, `amountPaise`, optional `expenseId` | Expense/vendor same wedding; no standalone paid amount |
| `CreateTask` | `title`, `familySide`, `priority`, `status`, optional `eventId,assigneeMembershipIds[],dueAt` | Assignees active same wedding; comments separately attributed |
| `WriteAnnouncement` | `title`, `body`, `audience`, optional `eventIds[]` | Publication only to eligible recipients; bounded text |
| `AdminApprovalRequest` | `actionType:removeAdmin`, optional `targetMembershipId`, optional `reason` | Requester active admin; prevent duplicate pending requests/self-approval |
| `PresignUpload` | `ownerType`, `ownerId`, `fileName`, `mimeType`, `byteSize`, optional `checksumSha256` | Allowlisted MIME/extensions, actual <= limit, owner permission, private S3 |

**Suggested initial bounds (proposals to tune):** filenames 1–180 chars; general titles 2–150 chars; notes/comments <= 2,000 chars; expense categories <= 80 chars; guest household capacity <= 30; individual file <= 10 MiB (PDF/JPEG/PNG only initially); JSON bodies <= 256 KiB excluding import; CSV/XLSX import <= 5 MiB and <= 1,000 rows per preview. These limits must be reconciled with Vercel request limits and actual product needs before implementation.

## 7. Detailed business contracts and request/response examples

### 7.1 Create wedding and invite counterpart administrator

```http
POST /api/v1/weddings
Content-Type: application/json

{"title":"Aarav & Priya Wedding","brideName":"Priya","groomName":"Aarav","primaryDateAt":"2027-02-15T04:30:00.000Z","timeZone":"Asia/Kolkata","initialSide":"bride"}
```

```json
{"data":{"id":"507f191e810c19729de860ea","title":"Aarav & Priya Wedding","status":"planning","timeZone":"Asia/Kolkata","version":1},"meta":{"requestId":"req_wed_create"}}
```

Second administrator onboarding uses `POST /weddings/{id}/membership-invites` with `intendedRole:"admin"`, and the invite acceptance route. Once accepted, two equal active admin memberships exist. The initiating administrator does not gain exclusive ownership.

### 7.2 Expense creation and partial settlement

```http
POST /api/v1/weddings/507f191e810c19729de860ea/expenses
Content-Type: application/json

{"title":"Photography package","categoryId":"507f1f77bcf86cd799439012","amountPaise":15000000,"expenseDate":"2027-02-01T00:00:00.000Z","vendorId":"507f1f77bcf86cd799439013"}
```

```json
{
  "data":{"id":"507f1f77bcf86cd799439014","title":"Photography package","amountPaise":15000000,"paidAmountPaise":0,"outstandingPaise":15000000,"currency":"INR","status":"active","version":1},
  "meta":{"requestId":"req_exp_01"}
}
```

```http
POST /api/v1/weddings/507f191e810c19729de860ea/expenses/507f1f77bcf86cd799439014/payments
Idempotency-Key: pay-photog-adv-2027-0001
Content-Type: application/json

{"amountPaise":5000000,"paidAt":"2027-02-02T10:00:00.000Z","method":"upi","referenceText":"Advance","allocations":[{"milestoneId":"507f1f77bcf86cd799439015","amountPaise":5000000}]}
```

```json
{
  "data":{"payment":{"id":"507f1f77bcf86cd799439016","status":"posted","amountPaise":5000000},"expense":{"id":"507f1f77bcf86cd799439014","amountPaise":15000000,"paidAmountPaise":5000000,"outstandingPaise":10000000,"version":2}},
  "meta":{"requestId":"req_pay_01","idempotentReplay":false}
}
```

**Atomic posting algorithm:** Validate active expense/wedding and membership; require positive integer amount; fingerprint canonical request and idempotency key; start MongoDB transaction; verify remaining outstanding and allocations to matching milestones; insert exactly one posted payment; increment guarded `paidAmountPaise`/`version`; append audit; commit. Retry the same request key returns the same payment, with no second ledger entry. Reuse of the key with different request payload returns `409`. Competing payments that exceed outstanding cannot both commit. Reverse operation marks the original payment as reversed and reduces the cache exactly once; all history remains auditable.

**Conflict example**

```json
{"error":{"code":"PAYMENT_EXCEEDS_OUTSTANDING","message":"Payment exceeds the remaining unpaid amount.","requestId":"req_pay_conflict","details":[{"field":"amountPaise","issue":"Must not exceed outstanding amount"}]}}
```

### 7.3 Household invitation and event RSVP

```http
POST /api/v1/weddings/507f191e810c19729de860ea/invitations
Content-Type: application/json

{"primaryContactId":"507f1f77bcf86cd799439021","displayLabel":"Sharma household","phoneE164":"+919876543210","householdCapacity":5,"events":[{"eventId":"507f1f77bcf86cd799439022","allowedCount":5},{"eventId":"507f1f77bcf86cd799439023","allowedCount":4}]}
```

```json
{"data":{"id":"507f1f77bcf86cd799439024","displayLabel":"Sharma household","status":"active","householdCapacity":5,"eventInvitations":[{"eventId":"507f1f77bcf86cd799439022","allowedCount":5},{"eventId":"507f1f77bcf86cd799439023","allowedCount":4}]},"meta":{"requestId":"req_invite_01"}}
```

After OTP authentication, the guest may only interact with the event IDs in the verified invitation.

```http
PUT /api/v1/guest/me/events/507f1f77bcf86cd799439022/rsvp
Content-Type: application/json
If-Match: "v0"

{"status":"accepted","attendeeCount":4}
```

```json
{"data":{"eventId":"507f1f77bcf86cd799439022","status":"accepted","attendeeCount":4,"version":1,"respondedAt":"2027-01-10T08:15:00.000Z"},"meta":{"requestId":"req_rsvp_01"}}
```

For first RSVP, `If-Match: "v0"` means no prior RSVP; existing response requires the last seen version. Guest counts: `accepted` => 1..allowedCount; `declined` => 0; `tentative` => 0..allowedCount. Unique index protects one response per `(weddingId,invitationId,eventId)` during racing submissions. Admin corrections use an explicit audit reason (proposed). Pending is not a stored status; it means no RSVP document.

### 7.4 Vendor milestone reference (not a payment)

```http
POST /api/v1/weddings/507f191e810c19729de860ea/vendors/507f1f77bcf86cd799439013/milestones
Content-Type: application/json

{"title":"Booking advance","amountPaise":5000000,"dueAt":"2027-02-02T00:00:00.000Z","expenseId":"507f1f77bcf86cd799439014"}
```

Vendor milestone remains a due-date/reference record. It is considered settled only by allocations from posted payments; creating or changing it does not automatically modify `expenses.paidAmountPaise` or wedding expense reports.

### 7.5 Sensitive dual-admin approval

```http
POST /api/v1/weddings/507f191e810c19729de860ea/admin-approvals
Content-Type: application/json

{"actionType":"removeAdmin","targetMembershipId":"507f1f77bcf86cd799439014"}
```

```json
{"data":{"id":"507f1f77bcf86cd799439031","actionType":"removeAdmin","status":"pending","requestedByUserId":"507f1f77bcf86cd799439032","expiresAt":"2027-01-20T00:00:00.000Z"},"meta":{"requestId":"req_admin_req"}}
```

The other active admin performs `/approve` once. The service transaction atomically rechecks: requester and approver are different and both active admins; approval pending/not expired; wedding not changed incompatibly; target state valid; and no duplicate execution. The action is then executed and audited. Self-approval is always rejected. A single active admin cannot bypass it.

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Executed: Distinct active second admin consents
  Pending --> Rejected: Second admin rejects
  Pending --> Expired: Expiry reached
  Pending --> Failed: Resource preconditions changed
  Executed --> [*]
```

### 7.6 Private Amazon S3 attachment flow

```mermaid
sequenceDiagram
  participant B as Organizer browser
  participant A as Next.js API
  participant DB as MongoDB
  participant S as Private S3
  B->>A: POST /attachments/presign-upload (owner, metadata)
  A->>DB: Verify wedding + parent permission; create pending record
  A-->>B: attachmentId + short-lived uploadUrl + signed headers
  B->>S: Direct signed PUT (bytes)
  B->>A: POST /attachments/{id}/complete
  A->>S: HEAD object and validate metadata/checksum
  A->>DB: Mark ready and audit
  B->>A: GET /attachments/{id}/download
  A-->>B: short-lived signed private GET URL
```

**Presign request**

```json
{"ownerType":"expense","ownerId":"507f1f77bcf86cd799439014","fileName":"invoice.pdf","mimeType":"application/pdf","byteSize":35812}
```

**Presign response (illustrative; URL expires quickly)**

```json
{"data":{"attachmentId":"507f1f77bcf86cd799439041","uploadUrl":"https://<private-s3-presigned-url>","method":"PUT","requiredHeaders":{"Content-Type":"application/pdf"},"expiresInSeconds":300},"meta":{"requestId":"req_file_01"}}
```

Do not return arbitrary bucket keys, AWS access keys or perpetual S3 URLs. The server validates file type/size, and a finalize call verifies the actual uploaded object's properties. A stale/pending object is later cleaned up; MongoDB transactions do not extend into S3.

### 7.7 Dashboard, reports and exports

`GET /weddings/{weddingId}/dashboard` includes wedding countdown, guest invited/accepted/pending totals, upcoming events, overdue tasks, vendor milestone alerts and outstanding payments. All values are calculated from authoritative domain records. **No planned/allocated/remaining budget.**

`GET /weddings/{weddingId}/reports/expenses?from=2027-01-01&to=2027-02-28&groupBy=category` returns expense sums by actual incurred amount and posted-payment totals; `groupBy` is an enum (`category`, `event`, `vendor`, `month`). `GET /.../exports/expenses?format=csv` responds with `text/csv` and an attachment filename; `format=xlsx` responds with the appropriate Excel MIME type. CSV/Excel exports neutralize formula-style input in text fields and never expose disallowed PII. Exports are bounded, permission-checked and should use streaming where supported.

### 7.8 Notifications and daily Cron

```http
GET /api/internal/cron/daily
Authorization: Bearer <CRON_SECRET>
```

For every eligible wedding, evaluate reminders using the wedding's configured IANA timezone and local calendar day, store a `jobRuns` lease/status, upsert notifications using unique deterministic `eventKey`, and record success/failure. A repeat run for the same logical date must not duplicate in-app alerts. Failure recovery must support reprocessing missed dates. Cron has no privilege to alter expenses or approvals, and a normal user cookie must never authorize the endpoint.

## 8. Field visibility and authorization matrix

| Resource / operation | Equal admin | Authorized organizer | OTP guest |
|---|---|---|---|
| Wedding and events | Full read/write | Scoped capability | Only invited event details |
| Guest contact list / import | Full | `guests:*` allowed subset | Never |
| Household invitation / RSVP | Full and audited override | Explicit invitation/guest permission | Own invite + own RSVP only |
| Expenses, payments and receipt files | All wedding records | Read/write only if explicitly granted | Never |
| Vendor contracts/milestones | Full | Explicit vendor permission | Never |
| Task status/comments | Full | Assigned/scoped subset | Never |
| Reports and CSV/XLSX exports | Full | Permission-filtered | Never |
| Notifications | Own inbox + permitted admin views | Own inbox | Own guest inbox |
| Settings and membership invites | Full | Normally no membership management | Never |
| Admin removal | Request and separate second approval | Never | Never |
| Wedding deletion | Explicit confirmation by either active admin | Never | Never |
| Audit log | All wedding audit records | Explicit audit permission | Never |

**Field-level safeguards:** `users.passwordHash`, `sessions.tokenHash`, `otpChallenges.challengeDigest`, `membershipInvites.tokenDigest`, private file bucket/key, internal error details, and payment references unrelated to authorization are never serialized to guest or unauthorized users. Avoid returning raw documents with Mongoose `.lean()` as the public DTO; map to explicit response DTOs.

## 9. MongoDB transactions, concurrency and idempotency

| Operation | Required consistency / atomic boundary |
|---|---|
| Wedding creation | Wedding + initial admin membership created transactionally; bootstrap exception audited |
| Membership acceptance | Single-use invite consumed with creation/activation of membership and audit |
| Invitation creation | Validate primary guest contact, event list and phone uniqueness; create invitations + eventInvitations atomically |
| RSVP submission | Unique invitation/event tuple + version conditional update; do not decrement/increment counters blindly |
| Payment posting | Read expense remaining, insert unique payment, update expense cache/version, validate milestone allocations and audit in MongoDB transaction |
| Payment reversal | Mark payment reversed once, update parent paid cache/version and audit atomically |
| Admin approval | Conditional second consent + recompute memberships/target state + sensitive action + audit atomically |
| Notification run | Unique event key upsert; record job runs and allow safe retry or catch-up |
| S3 finalize | Compensating workflow (pending -> ready/rejected) because S3 cannot join MongoDB transaction |

**Retry contract:** For idempotent POSTs clients provide a fresh `Idempotency-Key` per intended operation. Persist or deterministically reconstruct request fingerprint and response; do not store secret request bodies. Bound key retention/TTL with business rules; payment uniqueness remains protected independently. A network timeout after commit must be recoverable by identical retry. Never retry a different payment with the same key.

**Edit version contract:** For resource PATCH, response contains `version` and `ETag: "vN"`; client supplies `If-Match`. Missing returns `428`; stale version returns `412`; state conflicts return `409`. Mutations cannot bypass status/authorization constraints with stale UI data. `PUT` RSVP uses an initial `"v0"` create precondition.

## 10. Read pagination, filtering and query design

| Collection / API | Filter allowlist | Default sort / index concept |
|---|---|---|
| Expenses | `categoryId`, `vendorId`, `eventId`, `from`, `to`, `status` | `expenseDate desc, _id desc`; `{weddingId,expenseDate}` |
| Guests | `q`, `familySide`, `status` | `fullName asc, _id asc`; `{weddingId,fullName}` |
| Events | `status`, `familySide`, `from`, `to` | `startAt asc, _id asc`; `{weddingId,startAt}` |
| Vendors | `bookingStatus`, `serviceCategory`, `responsibleSide`, `eventId` | `businessName asc, _id asc`; targeted indexes |
| Tasks | `status`, `priority`, `assigneeId`, `eventId`, `dueBefore` | `dueAt asc, _id asc`; `{weddingId,status,dueAt}` |
| Notifications | `unreadOnly`, `weddingId` (membership-checked) | `createdAt desc, _id desc`; recipient lookup |
| Payments | `status`, `from`, `to` | `paidAt desc, _id desc`; expense/status index |
| Approvals | `status`, `actionType` | `createdAt desc, _id desc`; wedding/status index |

For large lists use opaque cursor tokens bound to `(weddingId,principal,filterHash,sortKey,lastId)`; reject changed filters on replay. For reports use bounded date ranges and MongoDB aggregate pipelines that begin with a wedding-level `$match`. Enforce indexes before production rollout and validate via `explain()`.

## 11. Security, privacy and abuse prevention

- **Object-level authorization:** Lookup by `weddingId` and resource `_id` in one query; check role/capability and ownership for attachment downloads and RSVP. IDs are not secrets.
- **Authentication hardening:** Generic credentials/OTP errors, Argon2id hashing, securely generated opaque tokens, session revocation/rotation, reset token one-time handling, safe secure-cookie flags, CSRF protection and no test-OTP deployment bypass.
- **OTP throttles:** Rate limit issuance/verify by IP, phone and invitation; avoid enumeration through timing/status differences where practical. E.164 normalization required.
- **Input/output:** Strict Zod schemas, HTML-safe rendering, maximum request sizes, sanitization of user-facing text, no Mongoose operator injection, output DTO allowlists, no stack traces.
- **S3 access:** Strict IAM permissions, Block Public Access, random object keys, short-lived signed URLs, MIME/size checks and owner-level authorization. Consider malware scanning before admitting untrusted files to production workflows.
- **Export safety:** Prevent formula injection in CSV/XLSX; field-level redaction and minimized guest information; no guest exports to other guests.
- **Sensitive flows:** Dual-admin approval checks on every transition, time-limited requests, audit events, minimum-admin policy, and controlled deletion/restore procedure.
- **Deployment:** Vercel env vars only; no secrets in `NEXT_PUBLIC_*`; isolate dev/test/preview/POC databases and S3 prefixes/buckets. Never use production data in CI.
- **Observability:** RequestId correlation, redact contact/credentials/OTP/session/file URLs, structured warning/error metrics; support failed cron replay and payment-cache reconciliation.
- **Privacy retention:** Account/guest data, attachments and audit retention remain a policy decision before public use; do not implement unreviewed irreversible purge.

## 12. Rate limits and service-level defaults (proposed)

| API class | Initial guardrail | Notes |
|---|---|---|
| Login | 5 unsuccessful attempts per email+IP per 15 min | Escalating delay; avoid user enumeration |
| OTP issue | 3 requests per phone/invitation per 15 min | Aggregate per IP plus provider limits |
| OTP verify | 5 attempts per challenge | Challenge expires; enforce atomically |
| Ordinary reads | 60 req/min per session per wedding | Tune after load testing; shared/global IP fallback |
| Ordinary writes | 30 req/min per session per wedding | Limit costly batch APIs more tightly |
| CSV/XLSX import | 5 commits/hour per wedding | Max row/file size bounds, safe parsing |
| S3 signing | 20 upload requests/hour per user | One signed object per authorized parent |
| Exports | 10 jobs/hour per wedding | Synchronous only for bounded POC sizes |
| Cron | 1 run/day in normal schedule | Safe manual retry by protected operator procedure |

These limits are **non-binding initial engineering thresholds**. Vercel Hobby request/runtime limits, IP distribution, rate-limit backing store and multi-instance safety must be validated. An in-memory limiter alone is insufficient across serverless instances; choose a reliable shared limiter appropriate for rollout or enforce stricter upstream rate limiting.

## 13. Testing plan and contract acceptance

| ID | Test scenario | Pass condition |
|---|---|---|
| API-01 | Same login form with unknown user vs wrong password | Identical non-enumerating `401`; no cookie |
| API-02 | OTP request for invalid invitation | Generic `202` without guest data leakage |
| API-03 | OTP replay, expiry and excessive attempts | Rejected; single session created for one successful consume |
| API-04 | Wedding A admin reads Wedding B expense/guest/vendor | `404`/`403` without record data |
| API-05 | Organizer lacking `payments:write` tries posting | `403`, no MongoDB change |
| API-06 | Payment posted twice with identical key/body | One payment, same result on replay |
| API-07 | Two concurrent payments exceed outstanding | At most one succeeds; invariant preserved |
| API-08 | Payment reversal retried | Ledger/cache reversed only once |
| API-09 | Guest accesses ceremony not on own invitation | `404`/`403` without schedule/guest leakage |
| API-10 | Household RSVP accepted count > allowedCount | `422`, no write |
| API-11 | Two simultaneous RSVP submissions | One record, version-safe outcome |
| API-12 | Admin attempts self-approval | `403`/`409`, request remains pending |
| API-13 | An active wedding admin confirms deletion, including concurrent retries | Single audited soft deletion |
| API-14 | API generates presigned URL for foreign-wedding file | `404`/`403`, no URL produced |
| API-15 | S3 finalize called without actual object | `409`/`422`; attachment never ready |
| API-16 | Daily Cron rerun or catch-up | Unique alerts, logged job result |
| API-17 | CSV with duplicates/malformed phone | Row-level errors, no cross-wedding writes |
| API-18 | CSV/XLSX export contains formula-like guest name | Download escapes formula injection |
| API-19 | Stale `If-Match` on expense/event/task | `412`; no silent overwrite |
| API-20 | CSRF missing/invalid on cookie-auth POST | Rejected without mutation |
| API-21 | Disabled member reuses previously valid session | Authorization fails on next request |
| API-22 | Dashboard and reports after payment reversal | Canonical paid/outstanding reconciles; no budget fields |

**Testing tools:** Vitest (service/unit), React Testing Library (forms), Vitest + isolated replica-set-capable MongoDB test database (integration/transactions), Playwright (browser E2E). Critical API behavior belongs in integration tests; UI workflows should cover OTP and household RSVP, expense payment, and dual-admin consent. GitHub Actions blocks promotion when TypeScript, lint, tests or production build fail.

## 14. Operational behavior, API ownership and evolution

- Route Handler files own HTTP wiring only (`request -> session -> Zod -> domain service -> serializer -> response`). Domain modules own business decisions, Mongoose repositories enforce wedding scopes, and shared utilities implement CSRF, error formatting and request IDs.
- Proposed folder shape: `src/app/api/v1/.../route.ts`, `src/modules/{weddings,guests,events,expenses,vendors,tasks,notifications,auth}/`, `src/shared/http/`, `src/shared/auth/`, `src/shared/db/`, `src/shared/validation/`.
- Use a versioned `/api/v1` prefix and document additive field compatibility; destructive changes require a new API version and migration plan. Avoid premature public mobile API commitments until token/session integration is designed.
- Use documented DTO response projections, not serializing entire Mongoose documents; never send raw password hash/session digests or privileged internal state.
- Atlas replica set transactions and indexes must be confirmed in the selected tier. For preview use isolated synthetic data. No direct public DB access from the browser.
- Keep an API contract changelog in Git and generate OpenAPI YAML from this approved reference in the implementation planning phase (not generated by this document). For mobile later, assess token-based authentication separately; do not expose browser cookies cross-origin by default.
- Health check and metrics should be protected/minimal; uptime monitoring must not dump environment details. Record latency percentiles and error rates per route group with PII redaction.

## 15. PRD traceability — all 71 approved subfeatures

| PRD ID | Approved feature | API contract family |
| --- | --- | --- |
| WS-01 | Create a wedding | `/weddings, /weddings/{id}, /weddings/{id}/members` |
| WS-02 | Family setup | `/weddings, /weddings/{id}, /weddings/{id}/members` |
| WS-03 | Wedding details | `/weddings, /weddings/{id}, /weddings/{id}/members` |
| WS-04 | Shared workspace | `/weddings, /weddings/{id}, /weddings/{id}/members` |
| WS-05 | Wedding status | `/weddings, /weddings/{id}, /weddings/{id}/members` |
| AU-01 | Family login | `/auth/*, /guest-auth/*, /weddings/{id}/membership-invites` |
| AU-02 | Guest login | `/auth/*, /guest-auth/*, /weddings/{id}/membership-invites` |
| AU-03 | Role-based access | `/auth/*, /guest-auth/*, /weddings/{id}/membership-invites` |
| AU-04 | Family invitations | `/auth/*, /guest-auth/*, /weddings/{id}/membership-invites` |
| AU-05 | Permission controls | `/auth/*, /guest-auth/*, /weddings/{id}/membership-invites` |
| DB-01 | Wedding countdown | `/weddings/{id}/dashboard` |
| DB-02 | Guest summary | `/weddings/{id}/dashboard` |
| DB-03 | Event overview | `/weddings/{id}/dashboard` |
| DB-04 | Task summary | `/weddings/{id}/dashboard` |
| DB-05 | Vendor and payment alerts | `/weddings/{id}/dashboard` |
| EX-01 | Expense categories | `/weddings/{id}/expense-categories, /expenses, /payments, /attachments` |
| EX-02 | Expense entry | `/weddings/{id}/expense-categories, /expenses, /payments, /attachments` |
| EX-03 | Payment tracking | `/weddings/{id}/expense-categories, /expenses, /payments, /attachments` |
| EX-04 | Invoice and receipt attachments | `/weddings/{id}/expense-categories, /expenses, /payments, /attachments` |
| EX-05 | Expense reports | `/weddings/{id}/expense-categories, /expenses, /payments, /attachments` |
| GU-01 | Guest directory | `/weddings/{id}/guests, /invitations, /events/{eventId}/rsvps, /guest/me` |
| GU-02 | Bulk import using CSV/Excel | `/weddings/{id}/guests, /invitations, /events/{eventId}/rsvps, /guest/me` |
| GU-03 | Event-specific invitations | `/weddings/{id}/guests, /invitations, /events/{eventId}/rsvps, /guest/me` |
| GU-04 | RSVP management | `/weddings/{id}/guests, /invitations, /events/{eventId}/rsvps, /guest/me` |
| GU-05 | Guest reports | `/weddings/{id}/guests, /invitations, /events/{eventId}/rsvps, /guest/me` |
| GU-06 | Guest access | `/weddings/{id}/guests, /invitations, /events/{eventId}/rsvps, /guest/me` |
| EV-01 | Custom ceremonies | `/weddings/{id}/events, /events/{eventId}/dashboard` |
| EV-02 | Event schedule | `/weddings/{id}/events, /events/{eventId}/dashboard` |
| EV-03 | Event assignment | `/weddings/{id}/events, /events/{eventId}/dashboard` |
| EV-04 | Event coordinator | `/weddings/{id}/events, /events/{eventId}/dashboard` |
| EV-05 | Event itinerary | `/weddings/{id}/events, /events/{eventId}/dashboard` |
| EV-06 | Linked resources | `/weddings/{id}/events, /events/{eventId}/dashboard` |
| EV-07 | Event dashboard | `/weddings/{id}/events, /events/{eventId}/dashboard` |
| VE-01 | Vendor directory | `/weddings/{id}/vendors, /vendors/{vendorId}/milestones` |
| VE-02 | Vendor profile | `/weddings/{id}/vendors, /vendors/{vendorId}/milestones` |
| VE-03 | Event mapping | `/weddings/{id}/vendors, /vendors/{vendorId}/milestones` |
| VE-04 | Vendor ownership or responsible family | `/weddings/{id}/vendors, /vendors/{vendorId}/milestones` |
| VE-05 | Booking status | `/weddings/{id}/vendors, /vendors/{vendorId}/milestones` |
| VE-06 | Cost tracking | `/weddings/{id}/vendors, /vendors/{vendorId}/milestones` |
| VE-07 | Payment milestones | `/weddings/{id}/vendors, /vendors/{vendorId}/milestones` |
| VE-08 | Vendor documents and contracts | `/weddings/{id}/vendors, /vendors/{vendorId}/milestones` |
| TA-01 | Task creation | `/weddings/{id}/tasks, /tasks/{taskId}/comments` |
| TA-02 | Task assignment | `/weddings/{id}/tasks, /tasks/{taskId}/comments` |
| TA-03 | Task grouping | `/weddings/{id}/tasks, /tasks/{taskId}/comments` |
| TA-04 | Task statuses | `/weddings/{id}/tasks, /tasks/{taskId}/comments` |
| TA-05 | Task reminders | `/weddings/{id}/tasks, /tasks/{taskId}/comments` |
| TA-06 | Progress tracking | `/weddings/{id}/tasks, /tasks/{taskId}/comments` |
| TA-07 | Task comments | `/weddings/{id}/tasks, /tasks/{taskId}/comments` |
| IN-01 | Guest event page | `/weddings/{id}/invitations, /announcements, /guest/me/events/*/rsvp` |
| IN-02 | RSVP form | `/weddings/{id}/invitations, /announcements, /guest/me/events/*/rsvp` |
| IN-03 | Invitation sharing | `/weddings/{id}/invitations, /announcements, /guest/me/events/*/rsvp` |
| IN-04 | Guest notifications | `/weddings/{id}/invitations, /announcements, /guest/me/events/*/rsvp` |
| IN-05 | RSVP reminder tracking | `/weddings/{id}/invitations, /announcements, /guest/me/events/*/rsvp` |
| IN-06 | Basic messaging workflow | `/weddings/{id}/invitations, /announcements, /guest/me/events/*/rsvp` |
| RE-01 | Expense reports | `/weddings/{id}/reports/{kind}, /exports/{kind}` |
| RE-02 | Guest reports | `/weddings/{id}/reports/{kind}, /exports/{kind}` |
| RE-03 | Vendor reports | `/weddings/{id}/reports/{kind}, /exports/{kind}` |
| RE-04 | Task reports | `/weddings/{id}/reports/{kind}, /exports/{kind}` |
| RE-05 | CSV/Excel exports | `/weddings/{id}/reports/{kind}, /exports/{kind}` |
| RE-06 | Family visibility and permission controls | `/weddings/{id}/reports/{kind}, /exports/{kind}` |
| NO-01 | Task reminders | `/me/notifications, /guest/me/notifications, /api/internal/cron/daily` |
| NO-02 | Payment reminders | `/me/notifications, /guest/me/notifications, /api/internal/cron/daily` |
| NO-03 | Event reminders | `/me/notifications, /guest/me/notifications, /api/internal/cron/daily` |
| NO-04 | RSVP reminders | `/me/notifications, /guest/me/notifications, /api/internal/cron/daily` |
| NO-05 | Notification center | `/me/notifications, /guest/me/notifications, /api/internal/cron/daily` |
| SE-01 | Wedding settings | `/weddings/{id}, /members, /admin-approvals, /audit` |
| SE-02 | User management | `/weddings/{id}, /members, /admin-approvals, /audit` |
| SE-03 | Financial privacy | `/weddings/{id}, /members, /admin-approvals, /audit` |
| SE-04 | Guest privacy | `/weddings/{id}, /members, /admin-approvals, /audit` |
| SE-05 | Change history | `/weddings/{id}, /members, /admin-approvals, /audit` |
| SE-06 | Data management | `/weddings/{id}, /members, /admin-approvals, /audit` |

## 16. Open implementation decisions and approval gates

The following are **implementation proposals or unresolved policies**, not changes to the approved product scope. Resolve them before exposing production guest data.

| Question | Suggested default / impact |
|---|---|
| Identity of first admin | Operator-controlled bootstrap; no public admin self-signup. Define production onboarding later. |
| OTP delivery | Test/local adapter only; choose India-capable SMS provider, sender/template compliance, delivery failure policy for real guests. |
| Duplicate invited mobiles | One active invitation per wedding/phone; ambiguous duplicates blocked pending admin resolution. |
| RSVP cutoff | Default guests may edit while event invitation is open until event begins; admins can close earlier. Confirm business rule. |
| Paid expense correction | Cannot lower below posted paid amount; audited changes, payment reversals instead of silent deletion. Confirm stricter correction policy. |
| Deletion recoverability | POC records are retained after confirmed soft deletion. The proposed 30-day recovery window and restoration policy await approval. |
| Admin unavailable | No unilateral override; process for verified recovery remains to be designed before public launch. |
| Session/OTP limits | Suggested TTLs, attempt limits and serverless rate-limiter selection need security/load validation. |
| S3 policy | Confirm MIME allowlist, file size limit, malware scanning approach, retention and region. |
| Retention/privacy | Set actual guest/contact/contract/audit retention and deletion policy; no automatic irreversible purge without approval. |
| Exports and big imports | Set actual max rows/download sizes and whether asynchronous job processing is needed at larger scale. |

### API design acceptance checklist

- [ ] All 12 functional modules are covered by endpoint families; 71 PRD identifiers appear in traceability.
- [ ] No budget endpoints, budget fields, budget reports, or family-expense partition APIs.
- [ ] Wedding ID + membership + capability check on every admin resource; invitation/event entitlement on every guest resource.
- [ ] Admin sessions are revocable; OTP is not reusable; test OTP cannot be enabled in public deployments.
- [ ] Payment posting/reversal and sensitive approvals have integration tests covering concurrency and idempotency.
- [ ] Expense/payment totals reconcile; vendor quote and milestones never double-count expenses.
- [ ] Private S3 upload/download requires owner authorization; no public bucket access.
- [ ] CSV/Excel exports enforce data scope and formula-injection protection.
- [ ] Daily Cron uses bearer authentication and deterministic deduplication; a failed run can be replayed safely.
- [ ] API contracts and Zod schemas are version controlled; CI verifies tests, build and lint.
- [ ] Business owner confirms remaining retention, cutoff and recovery policies before real-user rollout.

## Appendix A — Supporting references

- Next.js App Router Route Handlers: https://nextjs.org/docs/app/api-reference/file-conventions/route
- Next.js cookies API: https://nextjs.org/docs/app/api-reference/functions/cookies
- AWS S3 presigned URLs: https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html
- OWASP API Security Top 10, especially Broken Object Level Authorization: https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/
- MongoDB Unique Indexes: https://www.mongodb.com/docs/manual/core/index-unique/create-compound/
- MongoDB Transactions/Mongoose: https://mongoosejs.com/docs/transactions.html

## Appendix B — Delivery boundaries

This is a **design artifact**. It does not create a functioning API, Zod/Mongoose code, an OpenAPI schema, GitHub repository, database indexes, S3 bucket, SMS integration, Vercel Cron deployment, or running tests. Those are subsequent implementation deliverables.


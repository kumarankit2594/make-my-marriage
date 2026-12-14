# Make My Marriage — Database Design Document

**Document version:** 1.0  
**Date:** 12 November 2026  
**Status:** Detailed design for engineering review; not an implemented database  
**Source documents:** Product Requirements Document v1.0 (feature catalogue v1.2; 12 modules / 71 subfeatures) and System Architecture Document v1.0 (approved architecture baseline v1.5)  
**Stack:** MongoDB Atlas • Mongoose • Next.js / Node.js • TypeScript • Amazon S3

> **Design decision.** Use one MongoDB Atlas application database with shared, wedding-scoped collections and globally scoped identity records. Keep expenses and payments canonical, treat vendor milestones as scheduling references rather than extra expenses, and authorize every read/write with both session identity and wedding membership. There are **no budget-planning entities** in V1.

## Document control and interpretation

| Topic | Decision |
|---|---|
| Product release | Personal/non-commercial POC; local development, then Vercel deployment |
| Database | MongoDB Atlas replica-set-capable managed cluster; Mongoose data access |
| Multi-wedding model | Shared database, logical partitioning through `weddingId` |
| Currency | INR; nonnegative, safe-range **integer paise** (`amountPaise`) |
| Dates | UTC BSON dates; wedding-specific IANA time zone, initially `Asia/Kolkata` |
| Guest model | Minimal household invitation; event-specific headcount RSVP, no advanced guest grouping |
| Accounting | Expenses + actual payments; no budget, spend limit, allocation between families, or payment approval |
| Sensitive admin action | Two distinct active admins must consent to remove an admin. Either active wedding admin can confirm soft deletion. |
| Attachments | Private S3 objects; MongoDB holds metadata and authorization context only |
| Schema and index changes | Version-controlled migrations; never rely on runtime auto-indexing in the online POC |

### 1. Purpose, boundaries and assumptions

This document translates the approved functional and architecture requirements into implementable logical collections, fields, indexes, reference rules, transaction boundaries, queries, deletion/retention policies, and test cases. It is **not** a change to the PRD or a new feature request. Field names and sample values are proposed implementation contracts for review.

**In scope:** wedding and memberships, local email/password sessions, invited-guest OTP, guest contacts/household invitations/event RSVPs, events, vendors, milestones, expenses, payments, tasks, invitations and manual communication, notifications, exports, file metadata, audit logs, job runs and dual-admin approvals for administrator removal.

**Out of scope:** budgets or budget reports, expense splitting between families, family-only financial ledgers, advanced guest grouping and individual accompanying-guest profiles, catering preferences, lodging/transport, photo gallery, livestreaming, payment gateway, WhatsApp API, and native mobile data models.

**Baseline scale for a pilot:** initially validate one wedding with up to 1,000 invited people, 30 events, 100 vendors and 500 tasks; support multiple weddings logically. This is a **test profile**, not an operational capacity guarantee.

**Unresolved defaults requiring product confirmation before real-user rollout:** precise admin recovery process if the other admin is unavailable; proposed 30-day recovery for soft-deleted weddings; retention windows for guest PII and audit logs; email/SMS provider choice. No unapproved workflow is silently made mandatory.

## 2. Data architecture principles

1. **Tenant isolation:** every wedding-owned collection contains a required indexed `weddingId: ObjectId`; every data lookup uses wedding scope and verifies authorized membership or invitation.
2. **Canonical ownership:** `expenses` stores incurred expense amounts; `payments` stores settlement facts. `vendorMilestones` and vendor quotations are **not** counted as spending.
3. **Use embedding selectively:** bounded event itinerary items and small task comments may embed; growing history, imports, notifications, payments and audit trails use separate collections.
4. **No budget domain:** `plannedBudget`, `budgetLimit`, `allocationPercent`, `budgetVariance` and similar fields do not exist in V1 schemas.
5. **Schema at three levels:** Zod at API edges; Mongoose validators in application services; explicit MongoDB unique indexes for hard concurrency guarantees.
6. **External references are checked:** Mongoose `ref` does not enforce foreign keys. Services must verify `weddingId`, referential existence, status, and permissions.
7. **No unbounded writes:** bulk imports are batched; large export files are generated on demand; counters and document growth are monitored.
8. **Stable lifecycle fields:** use created/updated timestamps, user IDs and `schemaVersion` where migrations warrant it; retain historical financial/audit facts rather than silent cascading deletes.

### 2.1 Common field conventions

| Field | Type | Convention |
|---|---|---|
| `_id` | `ObjectId` | MongoDB primary key; opaque externally |
| `weddingId` | `ObjectId` | Required on wedding-owned documents; use with every scoped query |
| `createdAt`, `updatedAt` | `Date` | Server-generated UTC timestamps |
| `createdBy`, `updatedBy` | `ObjectId` | User actor where applicable; guest actions recorded as typed principals |
| `status` | string enum | Controlled transition states; never free-form strings |
| `deletedAt` | `Date?` | Soft deletion only for approved entity classes |
| `version` | integer | Optimistic concurrency for competing edits; distinct from `schemaVersion` |
| `amountPaise` | safe integer | INR minor units; reject negative and unsafe values |
| `phoneE164` | string | Normalized international phone, never assume display formatting is identity |
| `dateOnly` | string | `YYYY-MM-DD` in wedding's calendar zone for reminder keys |
| `ownerType`, `ownerId` | enum + ObjectId | Allowlisted polymorphic association; backend verifies target belongs to wedding |

**Index naming:** use descriptive names such as `uniq_rsvp_by_invitation_event`; migration scripts create each index. Unique constraints reject duplicates at the database boundary, even if concurrent API checks race.

## 3. Conceptual relationship model

```mermaid
erDiagram
    USERS ||--o{ WEDDING_MEMBERSHIPS : belongs_to
    WEDDINGS ||--o{ WEDDING_MEMBERSHIPS : authorizes
    WEDDINGS ||--o{ EVENTS : hosts
    WEDDINGS ||--o{ GUEST_CONTACTS : records
    GUEST_CONTACTS ||--o{ INVITATIONS : represents
    WEDDINGS ||--o{ INVITATIONS : issues
    INVITATIONS ||--o{ EVENT_INVITATIONS : includes
    EVENTS ||--o{ EVENT_INVITATIONS : hosts
    EVENT_INVITATIONS ||--o| RSVPS : receives
    WEDDINGS ||--o{ VENDORS : books
    VENDORS ||--o{ VENDOR_MILESTONES : schedules
    WEDDINGS ||--o{ EXPENSES : records
    EXPENSES ||--o{ PAYMENTS : settles
    VENDOR_MILESTONES }o--o{ PAYMENTS : allocated_from
    EVENTS ||--o{ TASKS : coordinates
    WEDDINGS ||--o{ NOTIFICATIONS : generates
    WEDDINGS ||--o{ ADMIN_APPROVALS : controls
    WEDDINGS ||--o{ ATTACHMENTS : owns
```

**Modeling notes:** `weddings` is not a relational parent with database-enforced cascading deletes. `eventInvitations` is an explicit join collection because the same household can be invited to many ceremonies; `rsvps` has exactly zero or one response for an event invitation. Vendor-to-event mapping is a bounded `eventIds[]` reference array for V1. Attachments can belong to supported business records but their S3 objects remain private.

## 4. Collection inventory and ownership

| Collection | Scope | Data owner / responsibility |
|---|---|---|
| `users` | Global | Credentialed admin/organizer accounts |
| `sessions` | Principal | Revocable admin and guest login sessions |
| `weddings` | Wedding root | Shared ceremony workspace and lifecycle |
| `weddingMemberships` | Wedding | Role, side, capabilities, membership state |
| `membershipInvites` | Wedding | Invite-based organizer/admin onboarding |
| `otpChallenges` | Wedding | Short-lived guest verification attempts |
| `guestContacts` | Wedding | Primary person/contact directory |
| `invitations` | Wedding | Household identity, primary mobile, max size |
| `eventInvitations` | Wedding | Invitation entitlement per event |
| `rsvps` | Wedding | Per-event household responses |
| `events` | Wedding | Ceremony schedule, venue, itinerary |
| `vendors` | Wedding | Supplier details, statuses, event mapping |
| `vendorMilestones` | Wedding | Contract installment expectations; not spending ledger |
| `expenseCategories` | Wedding | Configurable categorization without budgets |
| `expenses` | Wedding | Canonical incurred spending and paid-total cache |
| `payments` | Wedding | Immutable-style payment facts, reversals and milestone allocations |
| `tasks` | Wedding | Assignments, progress and bounded comments |
| `attachments` | Wedding | Private S3 metadata / lifecycle |
| `announcements` | Wedding | Admin-authored guest notices and event updates |
| `notifications` | Wedding | Read/unread reminders and user inbox |
| `adminApprovals` | Wedding | Two-admin authorization for sensitive operations |
| `auditLogs` | Wedding | Append-only accountability/security trail |
| `jobRuns` | Global | Daily scheduler leases, outcomes, retry diagnostics |
| `importBatches` | Wedding | CSV/Excel import progress and row failures |

**Count:** 24 proposed logical collections. They are defined for complete V1 coverage; implementation may create low-traffic collections only when the corresponding module is built. Derived dashboard and reporting views do not require additional canonical collections.

## 5. Detailed document schemas — identity, wedding and access

The fields below are a **minimum practical contract**. Unless otherwise marked, mutable collections include `createdAt` and `updatedAt`. IDs in samples are indicative, not production secrets.

### 5.1 `users` — global registered people

| Field | Type / required | Notes and validation |
|---|---|---|
| `_id` | ObjectId / yes | Identity key |
| `emailNormalized` | string / yes | Lowercase, trimmed, unique; admin/organizer login |
| `displayName` | string / yes | 1–120 chars |
| `passwordHash` | string / yes | Argon2id encoded verifier; never expose to API responses |
| `status` | enum / yes | `active`, `disabled`, `pendingVerification` |
| `emailVerifiedAt` | Date / optional | Required for flows that depend on verified email |
| `passwordChangedAt` | Date / optional | Session invalidation policy |
| `lastLoginAt` | Date / optional | Operational metadata |

**Indexes:** unique `{emailNormalized:1}`; optionally `{status:1}`. Password reset token records should be short-lived and one-time, stored hashed in a dedicated bounded flow or `membershipInvites`-style credential challenge collection if reset is implemented; never store reset tokens in plaintext.

### 5.2 `weddings` — root aggregate

| Field | Type / required | Notes and validation |
|---|---|---|
| `_id` | ObjectId / yes | Wedding key |
| `title` | string / yes | 2–150 chars |
| `couple` | object / yes | `{brideName, groomName}`; minimal public display data |
| `primaryDateAt` | Date / yes | Wedding instant; exact local display from time zone |
| `timeZone` | string / yes | IANA name; default `Asia/Kolkata` |
| `primaryVenue` | object / optional | `{name,address,mapUrl?}` without geo requirement |
| `description` | string / optional | General information |
| `status` | enum / yes | `planning`, `active`, `completed`, `archived`, `deletionPending` |
| `deletedAt`, `restoreUntilAt` | Date / optional | Soft-delete lifecycle; do not immediately purge attached data |
| `version` | integer / yes | Update conflict detection |
| `createdBy` | ObjectId / yes | Initial creator; **not** a superior role |

**Indexes:** `{status:1, primaryDateAt:1}` for admin/operations queries; no global wedding name uniqueness requirement. Two active administrators are the intended operating state once onboarding finishes; create/join is a controlled temporary exception.

### 5.3 `weddingMemberships` — authorization source of truth

| Field | Type / required | Notes and validation |
|---|---|---|
| `weddingId`, `userId` | ObjectId / yes | Composite unique membership |
| `role` | enum / yes | `admin`, `organizer` |
| `side` | enum / yes | `bride`, `groom`, `both` where appropriate |
| `permissions` | string[] / yes | Explicit allowlisted capabilities for organizer; admins receive standard admin set |
| `status` | enum / yes | `invited`, `active`, `suspended`, `removed` |
| `joinedAt`, `removedAt` | Date / optional | Lifecycle |
| `version` | integer / yes | Recheck before sensitive updates |

**Indexes:** unique `{weddingId:1,userId:1}`; `{userId:1,status:1}`. Authorization uses this record on protected requests; stale browser state is never evidence of continued membership.

### 5.4 `membershipInvites` — onboarding

`{weddingId, emailNormalized, intendedRole, side, permissions[], tokenDigest, invitedBy, status, expiresAt, acceptedAt?, createdAt}`.

- Unique `tokenDigest`; index `{weddingId:1,emailNormalized:1,status:1}` and TTL `{expiresAt:1}` only if no retained invitation history is needed. Token consumption is conditional and idempotent.
- Acceptance checks verified email identity, exact wedding, expiry, invitation status and admin-slot rules; does not grant capabilities from browser-supplied values.
- Equal administration begins when second admin membership becomes active; requester remains non-superior.

### 5.5 `sessions` — database-backed, revocable sessions

`{tokenHash, principalType:'user'|'guest', userId?, weddingId?, invitationId?, createdAt, lastSeenAt?, expiresAt, revokedAt?, userAgentSummary?}`.

- **Never store raw cookie tokens.** Generate cryptographically random opaque tokens, hash them for lookups, and send only secure `HttpOnly` cookies. Read active session by hash and `expiresAt > now`, `revokedAt = null`.
- Global user sessions may not have `weddingId`; recheck membership for each wedding access. Guest sessions **must** include a wedding ID and invitation ID.
- Index unique `{tokenHash:1}`; TTL `{expiresAt:1}` using `expireAfterSeconds:0`; optional `{userId:1, revokedAt:1}`. TTL cleanup is delayed; application logic always checks expiry immediately.

### 5.6 `otpChallenges` — guest verification

`{weddingId, invitationId, phoneE164, challengeDigest, purpose:'guestLogin', attempts, maxAttempts, sentAt, expiresAt, consumedAt?, blockedAt?}`.

- The guest challenge binds to exactly one active invitation for that mobile in that wedding. Ambiguous duplicate mobiles must be resolved by admins before the system grants guest access.
- Store an HMAC/peppered verifier for short numeric OTPs rather than plain OTP or unsalted hashes; never log the code. Apply rate limiting per phone, invitation and network source.
- Index `{weddingId:1,invitationId:1,createdAt:-1}`; TTL `{expiresAt:1}` (cleanup only). `consumedAt` is set conditionally to prevent replay. Test OTP is strictly local/test-only and disabled in deployed POC if real guest access is enabled.

## 6. Detailed document schemas — household invitations and RSVP

### 6.1 `guestContacts` — admin's guest directory

`{weddingId, fullName, phoneE164?, familySide:'bride'|'groom'|'both', addressText?, notes?, createdBy, status:'active'|'inactive', createdAt, updatedAt}`.

This is a contact, not an individual companion or household-grouping system. Repeated phone numbers in imported raw contact lists may be flagged, but guest login is resolved against **active invitations**, not arbitrary directory entries. Index `{weddingId:1,fullName:1}` and `{weddingId:1,phoneE164:1}` (non-unique for contact import detection).

### 6.2 `invitations` — minimal household invitation

| Field | Type / required | Notes and validation |
|---|---|---|
| `weddingId`, `primaryContactId` | ObjectId / yes | Contact reference, wedding match required |
| `displayLabel` | string / yes | E.g. `Sharma household`; **not** a general guest group |
| `phoneE164` | string / yes | Primary representative login identity |
| `householdCapacity` | integer / yes | 1–reasonable configured maximum |
| `status` | enum / yes | `active`, `revoked`, `closed` |
| `linkTokenDigest` | string / optional | A share-link hint, never sole authorization |
| `createdBy`, `createdAt` | ObjectId, Date / yes | Audit |

A **partial unique index** `{weddingId:1,phoneE164:1}` for documents with `status:'active'` prevents more than one active invitation on the same mobile within one wedding. The app must still surface a clear admin import warning before a duplicate insert. The same mobile may legitimately appear in different weddings.

### 6.3 `eventInvitations` — event access and capacity

`{weddingId, invitationId, eventId, allowedCount, status:'open'|'closed'|'cancelled', sentAt?, lastReminderAt?, createdAt, updatedAt}`.

**Indexes:** unique `{weddingId:1,invitationId:1,eventId:1}` and `{weddingId:1,eventId:1,status:1}`. `allowedCount` is an integer between 1 and the invitation household capacity; admins may vary it per function. An inactive invitation or cancelled event revokes guest access even if the RSVP remains historically stored.

### 6.4 `rsvps` — one response per event invitation

| Field | Type / required | Notes and validation |
|---|---|---|
| `weddingId`, `invitationId`, `eventId` | ObjectId / yes | Match the active event-invitation relationship |
| `status` | enum / yes | `accepted`, `declined`, `tentative` |
| `attendeeCount` | integer / yes | `accepted`: 1…`allowedCount`; `declined`: 0; `tentative`: 0…`allowedCount` |
| `respondedBy` | object / yes | `{principalType:'guest'|'user', principalId}` |
| `respondedAt` | Date / yes | Last response |
| `version` | integer / yes | Conditional updates prevent stale overwrites |

**Indexes:** unique `{weddingId:1,invitationId:1,eventId:1}` and `{weddingId:1,eventId:1,status:1}`. Pending is **absence of an RSVP**, not a fourth stored status. Confirmed headcount for an event is the sum of `accepted.attendeeCount`, not the number of responding households.

**Access rule:** a guest session grants access only when session `weddingId` and `invitationId` match an active invitation and an open `eventInvitations` row for the requested event. Login alone never authorizes reading another event or household RSVP.

## 7. Detailed document schemas — events, vendors and tasks

### 7.1 `events` — ceremonies and itinerary

`{weddingId, title, ceremonyType, familySide:'bride'|'groom'|'joint', startAt, endAt, venue:{name,address,mapUrl?}, coordinatorMembershipIds[], itinerary:[{itemId,title,startAt?,endAt?,notes?,sortOrder}], status:'scheduled'|'completed'|'cancelled', description?, version, createdBy, createdAt, updatedAt}`.

- `startAt < endAt`, valid IANA zone through owning wedding. Itinerary remains bounded (e.g. hundreds, not many thousands, of items). Co-ordinators must have active memberships in the same wedding.
- Indexes `{weddingId:1,startAt:1}`, `{weddingId:1,status:1,startAt:1}`. Cancelling does not delete RSVPs, expenses or audit history.

### 7.2 `vendors` — one supplier record, many events

`{weddingId, businessName, serviceCategory, contactName?, phoneE164?, email?, responsibleSide:'bride'|'groom'|'joint', bookingStatus:'shortlisted'|'confirmed'|'completed'|'cancelled', eventIds:ObjectId[], quotedAmountPaise?, agreedAmountPaise?, notes?, createdBy, version, createdAt, updatedAt}`.

- `quotedAmountPaise` and `agreedAmountPaise` are contract reference amounts, **never included in recorded expense totals**.
- Indexes `{weddingId:1,bookingStatus:1}`, `{weddingId:1,serviceCategory:1}`, `{weddingId:1,eventIds:1}`. Validate every associated event belongs to the same wedding.

### 7.3 `vendorMilestones` — expected installments, not spending

`{weddingId, vendorId, expenseId?, title, dueAt, amountPaise, notes?, status:'planned'|'waived'|'cancelled', createdBy, createdAt, updatedAt}`.

- Indexes `{weddingId:1,vendorId:1}`, `{weddingId:1,status:1,dueAt:1}`.
- An installment becomes **paid** only through an allocation on a real `payments` record. No independent `paid=true` flag acts as financial truth. Milestone remaining = milestone amount minus allocations from active payments.

### 7.4 `tasks` — assignments and bounded comments

`{weddingId, title, description?, eventId?, familySide:'bride'|'groom'|'joint', assigneeMembershipIds[], priority:'low'|'medium'|'high', status:'todo'|'inProgress'|'blocked'|'completed', dueAt?, completedAt?, comments:[{commentId, authorUserId, body, createdAt}], version, createdBy, createdAt, updatedAt}`.

- Indexes `{weddingId:1,status:1,dueAt:1}`, `{weddingId:1,assigneeMembershipIds:1,dueAt:1}`, `{weddingId:1,eventId:1}`.
- Keep comments embedded with a documented cap for V1 (proposed 100 per task); if exceeded, move to separate `taskComments` collection via a versioned migration. Historical comments retain author IDs after organizer removal.

## 8. Detailed document schemas — expenses and payments

### 8.1 `expenseCategories` — categorization, not planning

`{weddingId, name, slug, active, sortOrder, createdAt, updatedAt}`. Examples: venue, catering, decoration, photography, travel-for-vendor (if relevant), other. No limits, allocations or budget targets. Unique `{weddingId:1,slug:1}`.

### 8.2 `expenses` — canonical incurred amount

| Field | Type / required | Notes |
|---|---|---|
| `weddingId`, `categoryId` | ObjectId / yes | Validate both against same wedding |
| `title`, `description?` | string / title yes | Human-friendly spending description |
| `amountPaise` | safe integer / yes | Positive incurred amount; INR only in V1 |
| `paidAmountPaise` | safe integer / yes | **Guarded derived cache** of active payments, starts at 0 |
| `currency` | string / yes | Fixed `INR` for V1 |
| `vendorId?`, `eventId?` | ObjectId / optional | Same-wedding links |
| `expenseDate` | Date / yes | Business occurrence date |
| `status` | enum / yes | `active`, `voided`; voiding with payments requires explicit reversal workflow |
| `version` | integer / yes | Concurrency protection |
| `createdBy`, `createdAt`, `updatedAt` | actor + dates / yes | Auditability |

**Indexes:** `{weddingId:1,expenseDate:-1}`, `{weddingId:1,categoryId:1,expenseDate:-1}`, `{weddingId:1,vendorId:1}`, `{weddingId:1,eventId:1}`. The `paidAmountPaise` cache is always updated inside the same transaction as a new payment/reversal. Reports may derive truth from payment records and run reconciliation against this cache.

### 8.3 `payments` — individual settlement facts

| Field | Type / required | Notes |
|---|---|---|
| `weddingId`, `expenseId` | ObjectId / yes | Parent expense must be active in same wedding |
| `amountPaise` | safe integer / yes | Positive amount actually paid |
| `paidAt` | Date / yes | Settlement date |
| `method` | enum / yes | `cash`, `upi`, `bankTransfer`, `card`, `other` |
| `referenceText?` | string / optional | Non-sensitive payment note/reference |
| `allocations[]` | objects / optional | `{milestoneId,amountPaise}` tied to same vendor/wedding |
| `status` | enum / yes | `posted`, `reversed` |
| `reversedAt?`, `reversalReason?` | date/string / optional | Preserve original for audit |
| `idempotencyKey` | string / yes | Prevents API retry duplicates |
| `recordedBy`, `createdAt` | actor + Date / yes | Attribution |

**Indexes:** unique `{weddingId:1,expenseId:1,idempotencyKey:1}`; `{weddingId:1,expenseId:1,status:1}`, `{weddingId:1,paidAt:-1}`. A payment allocation must reference only milestones linked to its expense, and sum of allocations must be `<= payment.amountPaise`.

**Invariant:** `0 <= expenses.paidAmountPaise <= expenses.amountPaise`. For each expense, `paidAmountPaise = sum(posted payments.amountPaise)`; `outstandingPaise = amountPaise - paidAmountPaise`. Total recorded expenses = sum of active expense amounts, total paid = sum of posted payments for active expenses. Do not sum vendor quotes, milestone plans, or both parent and child ledger amounts.

### 8.4 Example expense/payment documents

```json
{
  "expense": {
    "_id": "ObjectId(expenseA)",
    "weddingId": "ObjectId(weddingA)",
    "categoryId": "ObjectId(categoryPhotography)",
    "title": "Wedding photography",
    "amountPaise": 15000000,
    "paidAmountPaise": 5000000,
    "currency": "INR",
    "vendorId": "ObjectId(vendorA)",
    "status": "active",
    "version": 2
  },
  "payment": {
    "_id": "ObjectId(paymentA)",
    "weddingId": "ObjectId(weddingA)",
    "expenseId": "ObjectId(expenseA)",
    "amountPaise": 5000000,
    "method": "upi",
    "status": "posted",
    "idempotencyKey": "9b12d-demo-request-key",
    "allocations": [{"milestoneId": "ObjectId(milestoneA)", "amountPaise": 5000000}]
  }
}
```

*This is an explanatory JSON-style sketch: `ObjectId(...)` strings are placeholders, not runnable MongoDB Extended JSON.*

## 9. Detailed document schemas — storage, communication, audit and operations

### 9.1 `attachments` — S3 metadata, no binary data

`{weddingId, ownerType:'expense'|'vendor'|'event'|'task', ownerId, bucket, objectKey, originalFileName, mimeType, byteSize, checksumSha256?, state:'pending'|'ready'|'rejected'|'deleted', uploadedBy, uploadedAt?, createdAt, deletedAt?}`.

- `objectKey` must be randomized and never use raw file names. Bucket private, public ACL disabled. Only an authorized Next.js API may sign upload/download, and it verifies target's wedding scope.
- Index `{weddingId:1,ownerType:1,ownerId:1,state:1}`; unique `{bucket:1,objectKey:1}`. Finalize only after checking the uploaded object metadata; reject unsupported type, large content, or mismatched claims. MongoDB cannot atomically transact with S3: compensate and later sweep orphaned pending objects.

### 9.2 `announcements` — message content, no automated WhatsApp

`{weddingId, title, body, audience:'allGuests'|'eventInvitees'|'organizers', eventIds[], status:'draft'|'published'|'archived', publishedAt?, createdBy, createdAt, updatedAt}`.

Visible guest announcements are filtered through invitation/event eligibility; manual share messages are assembled at request time. Index `{weddingId:1,status:1,publishedAt:-1}`.

### 9.3 `notifications` — in-app inbox and deduplication

`{weddingId, recipientType:'user'|'invitation', recipientId, kind:'taskDue'|'paymentDue'|'eventSoon'|'rsvpPending'|'announcement', eventKey, sourceType, sourceId, weddingLocalDate, title, message, readAt?, createdAt}`.

- `eventKey` is deterministic from kind + source + recipient + relevant logical date or due occurrence. Index **unique** `{weddingId:1,recipientType:1,recipientId:1,eventKey:1}` to make cron retries safe; lookup `{weddingId:1,recipientType:1,recipientId:1,readAt:1,createdAt:-1}`.
- In-app notifications do **not** imply automated SMS, WhatsApp or email. Guest alerts must only expose content for invited events.

### 9.4 `adminApprovals` — two distinct admins, one action

| Field | Type / required | Notes |
|---|---|---|
| `weddingId`, `actionType` | ObjectId, enum / yes | `removeAdmin` |
| `targetId?` | ObjectId / optional | Admin membership ID for removal |
| `requestedByUserId` | ObjectId / yes | First affirmative consent |
| `approvedByUserId?` | ObjectId / optional | **Must differ** from requester |
| `status` | enum / yes | `pending`, `rejected`, `expired`, `executed`, `failed` |
| `requestVersion` | integer / yes | Check intended current state on execution |
| `expiresAt`, `decidedAt?`, `executedAt?` | Date / as applicable | Approval lifecycle |
| `reason?` | string / optional | User-facing rationale |

**Indexes:** `{weddingId:1,status:1,expiresAt:1}` and a partial unique index for a single pending request per `(weddingId,actionType,targetKey)` where `status:'pending'`. Use a stable string `targetKey` (such as wedding ID for deletion or membership ID for removal). For approval, atomically recheck that both participants are **different active administrators**, the target still exists, and safe minimum-admin rules remain satisfied. Do not use TTL on approvals if they need audit history.

### 9.5 `auditLogs` — append-only accountability

`{weddingId, actorType:'user'|'guest'|'system', actorId?, action, entityType, entityId, occurredAt, requestId?, changesSummary:{changedFields:string[]}, metadataSafe?}`.

- `wedding.deleted` records the previous and new wedding status in `metadataSafe.statusTransition.from` and `metadataSafe.statusTransition.to`.
- Index `{weddingId:1,occurredAt:-1}`, `{weddingId:1,entityType:1,entityId:1,occurredAt:-1}`. Audit must exclude password hashes, raw OTPs, invitation tokens, cookies, private document contents and full sensitive before/after payloads. Retention to be decided before launch.

### 9.6 `jobRuns` — daily scheduler state

`{jobName:'dailyReminders', logicalDate, status:'running'|'completed'|'failed', leaseOwner?, leaseUntil?, startedAt, completedAt?, counters?, errorCode?}`.

- Unique `{jobName:1,logicalDate:1}`. A retry may take over an expired lease; each recipient notification is independently idempotent. One cron execution should catch up on missed logical dates in a bounded window. Retain at least recent execution history; proposed 90 days after operational review.

### 9.7 `importBatches` — CSV/Excel guest import provenance

`{weddingId, kind:'guestContacts', fileName, fileDigest, state:'queued'|'validating'|'processing'|'completed'|'failed', rowsTotal, rowsSucceeded, rowsRejected, errorsSample:[{rowNumber,code,message}], createdBy, startedAt?, completedAt?, createdAt}`.

- Index `{weddingId:1,createdAt:-1}` and optional duplicate-detection key `{weddingId:1,fileDigest:1}` (not necessarily unique—reimport policies require admin choice). Batch writes, validate phone normalization, flag existing invitations and never disclose other wedding records.

## 10. Index catalogue and query patterns

| Entity | Required / important index | Read or invariant served |
|---|---|---|
| `users` | **U** `{emailNormalized:1}` | Unique login identity |
| `sessions` | **U** `{tokenHash:1}`; TTL `{expiresAt:1}` | Authentication, eventual cleanup |
| `weddingMemberships` | **U** `{weddingId:1,userId:1}` | Membership access and uniqueness |
| `invitations` | **U partial active** `{weddingId:1,phoneE164:1}` | One active household login per mobile/wedding |
| `eventInvitations` | **U** `{weddingId:1,invitationId:1,eventId:1}` | No duplicate ceremony entitlement |
| `rsvps` | **U** `{weddingId:1,invitationId:1,eventId:1}` | One RSVP per household/event |
| `events` | `{weddingId:1,startAt:1}` | Wedding calendar |
| `vendors` | `{weddingId:1,eventIds:1}` | Vendors assigned to an event |
| `vendorMilestones` | `{weddingId:1,status:1,dueAt:1}` | Outstanding due reminders |
| `expenses` | `{weddingId:1,expenseDate:-1}`; category/date index | Expense register and reports |
| `payments` | **U** `{weddingId:1,expenseId:1,idempotencyKey:1}` | Deduplicated posting |
| `tasks` | `{weddingId:1,status:1,dueAt:1}` | Outstanding/overdue tasks |
| `notifications` | **U** `{weddingId:1,recipientType:1,recipientId:1,eventKey:1}` | Cron deduplication |
| `adminApprovals` | **U partial pending** `{weddingId:1,actionType:1,targetKey:1}` | Prevent concurrent dangerous requests |
| `attachments` | **U** `{bucket:1,objectKey:1}` | S3 object identity |
| `jobRuns` | **U** `{jobName:1,logicalDate:1}` | One logical daily run |

**U = unique.** MongoDB compound unique indexes enforce key-combination uniqueness. Partial unique indexes enforce uniqueness only for matching documents. TTL indexes are single-field background cleanup, **not** login/OTP expiration enforcement. Keep indexes as code in migrations, inspect `explain('executionStats')`, and avoid over-indexing a small POC.

### 10.1 Sample index definitions

```javascript
// Index migration examples (mongosh semantics)
db.weddingMemberships.createIndex(
  { weddingId: 1, userId: 1 },
  { unique: true, name: 'uniq_wedding_user' }
);
db.invitations.createIndex(
  { weddingId: 1, phoneE164: 1 },
  { unique: true, name: 'uniq_active_phone_in_wedding',
    partialFilterExpression: { status: 'active' } }
);
db.rsvps.createIndex(
  { weddingId: 1, invitationId: 1, eventId: 1 },
  { unique: true, name: 'uniq_rsvp_by_invitation_event' }
);
db.sessions.createIndex(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: 'ttl_sessions' }
);
db.adminApprovals.createIndex(
  { weddingId: 1, actionType: 1, targetKey: 1 },
  { unique: true, name: 'uniq_pending_sensitive_action',
    partialFilterExpression: { status: 'pending' } }
);
```

### 10.2 Query patterns and aggregation contracts

- **Dashboard guest counts:** query `eventInvitations` and left-join `rsvps` by explicit invitation/event key. Show pending/accepted/declined/tentative and accepted headcount; exclude cancelled invitations.
- **Expense total:** aggregate `expenses` matching `{weddingId,status:'active'}` and sum `amountPaise`. **Payment total:** sum `paidAmountPaise` on same active expense set (reconcile with `payments.status:'posted'`). Outstanding = expense total minus total paid.
- **Vendor due list:** query active milestones with `dueAt <= chosen horizon`, calculate linked posted payment allocations, filter remaining amount > 0. Never count milestone amounts as expenses.
- **Tasks:** filter `{weddingId,status:{$ne:'completed'},dueAt:{$lt:now}}` with explicit allowed statuses and pagination.
- **Event calendar:** filter `{weddingId,startAt:{$gte:from,$lt:to},status:{$ne:'cancelled'}}` sorted by `startAt`.
- **Exports:** server applies the identical authorization/scoping filters as UI, uses cursor pagination and neutralizes spreadsheet-formula-leading text (CSV injection defense).

## 11. Consistency, transactions and state transitions

### 11.1 Transaction boundaries

| Use case | Atomic boundary | Retry/idempotency behavior |
|---|---|---|
| Create wedding | wedding + initial admin membership | Transaction; distinct request ID/unique setup token if retried |
| Activate invited admin | validate invitation + create/update user/membership + mark accepted | Transaction; conditional invite consume |
| Post payment | create payment + guarded increment of expense paid cache + audit | Transaction; unique idempotency key and conflict retry |
| Reverse payment | conditional payment status update + decrement paid cache + audit | Transaction; never delete original payment |
| Change RSVP | upsert/conditional version check + audit | Unique RSVP key and optimistic concurrency |
| Approve admin removal | approval state + target membership state + audit | Transaction; revalidate distinct active admins |
| Confirm wedding deletion | active wedding-admin check + wedding soft-delete status + audit | Transaction; disable access immediately; retry without another audit event |
| Finalize S3 attachment | verify S3 HEAD then update MongoDB metadata | **Not a DB+S3 transaction**; retry/compensating cleanup |

### 11.2 Payment posting algorithm

1. Authenticate and authorize expense/payment write access; load expense by both `_id` and `weddingId`.
2. Validate positive safe-integer paise, non-voided expense, milestone allocations, and idempotency key.
3. Begin a **short MongoDB transaction**. Check if the idempotency key has already posted; return prior result if so.
4. Conditionally update the expense's `paidAmountPaise` only when the resulting value cannot exceed `amountPaise`; increment `version`.
5. Insert `payments` with `status:'posted'` and the idempotency key; append minimal audit event; commit.
6. On concurrent write conflict, perform bounded transaction retry; on duplicate key, fetch the prior payment and return the same outcome rather than creating another.

**Critical:** the guarded counter update and payment insertion must run in the **same transaction** and write the same expense document to cause conflicting concurrent modifications to retry, rather than relying on two stale reads. Mongoose `connection.transaction()` or driver `withTransaction()` is suitable; do not parallelize operations inside a single transaction session.

### 11.3 RSVP and invitation lifecycle

```mermaid
stateDiagram-v2
    [*] --> NotResponded
    NotResponded --> Accepted: Valid household RSVP
    NotResponded --> Declined
    NotResponded --> Tentative
    Accepted --> Declined: Update before closure
    Declined --> Accepted: Update before closure
    Tentative --> Accepted
    Tentative --> Declined
```

`NotResponded` is a **computed state** when no RSVP document exists. Updates only permitted when event invitation is open and wedding/event are active. A changed ceremony time does not silently remove stored responses; the admin may notify impacted guests.

### 11.4 Two-admin approval lifecycle

```mermaid
stateDiagram-v2
    [*] --> Pending: Admin A requests
    Pending --> Rejected: Admin B rejects
    Pending --> Expired: Deadline passed
    Pending --> Executed: Distinct active Admin B approves; preconditions rechecked
    Pending --> Failed: Conflict / unsafe admin state
    Executed --> [*]
    Rejected --> [*]
    Expired --> [*]
    Failed --> [*]
```

Admin removal forbids self-approval and preserves the minimum active-admin count. Wedding deletion uses its own transaction. It blocks guest and member access and retains records in the POC. Any permanent purge requires an approved retention policy.

## 12. Reference integrity, privacy and retention

### 12.1 Application-enforced reference rules

| Reference | Validation rule |
|---|---|
| `eventInvitations.invitationId` / `.eventId` | Both active and same `weddingId` |
| `rsvps` | An eligible `eventInvitations` combination exists; capacity respected |
| `tasks.assigneeMembershipIds` | Every assigned member belongs to same wedding and is active |
| `expenses.vendorId`, `.eventId` | Optional references belong to same wedding; no orphan cross-tenant refs |
| `payments.expenseId` | Parent active and exact wedding match; currency and amount invariant |
| `payments.allocations[].milestoneId` | Milestone belongs to same wedding, vendor and linked expense |
| `attachments.ownerId` | Owner exists, is permitted type, and belongs to authenticated wedding |
| `adminApprovals.requestedBy/approvedBy` | Both currently active admins, different user IDs |

### 12.2 Sensitive-data handling

- Personal guest phones, addresses, RSVP identities and financial documents are wedding-private; return only allowlisted fields and filter by membership or household invitation.
- Do not record passwords, tokens, OTPs, cookie values, presigned URLs or sensitive full document payloads in logs/audit.
- S3 bucket is private with block-public-access, server-side encryption, limited credentials and time-limited authorized object access.
- Use TLS to Atlas, narrow DB credentials, separate environments and tested backups; acknowledge the Vercel-to-Atlas network allowlist trade-off from the system architecture.
- POC data deletion is not an immediate physical cascade. A separate approved purge process must coordinate MongoDB records, S3 objects and retention exceptions.

### 12.3 Retention policy matrix — proposed, not yet approved

| Record | Proposed retention approach | Notes |
|---|---|---|
| OTP challenges | TTL at short `expiresAt` | Still check expiry on every verification |
| Sessions | TTL at `expiresAt` | Revocation always checked |
| Guest contacts, invitations, RSVPs | Until wedding retention/purge policy | Delete/anonymize with verified authorization when appropriate |
| Payments and expenses | Through wedding archival/recovery | No blind cascading deletes; legal policy later |
| Audit logs | Retain through recoverability, defined security policy | Avoid sensitive payloads |
| Import batches | Keep summary and limited error sample | Don't persist all source CSV rows forever |
| Cron job runs | Proposed 90 days | Not a business accounting record |
| S3 receipts/contracts | Retain while parent entity valid and policy permits | Deletion requires controlled object cleanup |

## 13. Database performance, backups and operations

- **Index selectivity:** begin queries with `weddingId`; add sort/filter fields only for demonstrated API/report access patterns. Inspect slow queries via Atlas monitoring and `explain()`.
- **Pagination:** use stable sort keys (`createdAt`, `_id`) and bounded page sizes; use cursor pagination for rapidly growing tables and exports.
- **Connection management:** one cached Mongoose connection per warm Vercel runtime where possible; tune pool and timeout options for serverless burst behavior; avoid per-request new connections.
- **Transaction readiness:** Atlas cluster and integration test database must support sessions/multi-document transactions; isolated integration DB should use a replica set, not an unsupported standalone server.
- **Write durability:** use majority write concern for critical financial/admin transitions where supported and consistent transaction read/write settings; benchmark practical latency.
- **Backups:** verify selected Atlas tier's backup/PITR capability and perform periodic recovery drills; S3 versioning/lifecycle policy should align with retention choices.
- **Monitoring:** record query latency, connection counts, duplicate-key failures, payment reconciliation drift, cron gaps, upload orphans and growth by wedding.
- **Indexes in deployment:** migration scripts must create indexes before serving app traffic; production Mongoose `autoIndex` should be disabled or tightly controlled.

## 14. Environment separation and migrations

| Environment | Database/storage behavior |
|---|---|
| Local development | Test accounts and synthetic guest/expense data; isolated dev Atlas DB or local replica set |
| Automated tests | Ephemeral or isolated **replica-set-capable** MongoDB DB; never use shared POC credentials |
| Pull-request preview | Synthetic data only; distinct credentials; S3 prefix/bucket separated |
| Online POC | Dedicated Atlas DB user, protected S3 bucket/prefix, production secrets and monitoring |

**Migration approach:** maintain migration files in Git; version schema/index changes with forward and rollback notes, write compatibility tests, backup before destructive migrations, and execute migration as an explicit release step. MongoDB automatically adds `_id`; application-created constraints must be declared deliberately. Avoid bulk updates that cross wedding boundaries.

**Suggested repository structure:**

```text
src/shared/db/connection.ts
src/shared/db/migrations/
src/modules/auth/models/{User,Session,OtpChallenge}.ts
src/modules/weddings/models/{Wedding,Membership}.ts
src/modules/guests/models/{GuestContact,Invitation,EventInvitation,Rsvp}.ts
src/modules/expenses/models/{Expense,Payment,ExpenseCategory}.ts
src/modules/vendors/models/{Vendor,VendorMilestone}.ts
src/modules/events/models/Event.ts
src/modules/tasks/models/Task.ts
src/modules/notifications/models/{Notification,JobRun}.ts
src/modules/settings/models/{AdminApproval,AuditLog}.ts
tests/integration/db/
```

## 15. Test strategy and acceptance criteria

Use **Vitest** for schema/service/integration tests, **React Testing Library** for related UI components, and **Playwright** for guest/admin end-to-end flows. Integration suites run with a dedicated MongoDB test instance supporting transactions. Each test creates its own wedding/fixtures and cleans up independently.

| Test ID | Scenario | Expected outcome |
|---|---|---|
| DB-01 | Duplicate active invitations use same wedding/mobile | Unique index rejects duplicate; different wedding allowed |
| DB-02 | Duplicate RSVP for same invitation/event under concurrency | Exactly one RSVP record; version conflict or safe update |
| DB-03 | Guest requests uninvited event with valid OTP session | Access denied; no event/RSVP leakage |
| DB-04 | Wedding A admin reads Wedding B expense by guessed ID | Not found/forbidden; cross-wedding query prevented |
| DB-05 | Two admins concurrently post amounts exceeding remaining expense | At most allowed amount posts; `paidAmountPaise` remains valid |
| DB-06 | Same payment request retried after lost HTTP response | One payment; stable idempotent result |
| DB-07 | Payment reversed | Original retained, posted totals decremented once |
| DB-08 | Vendor milestone linked to expense | Expense report counts expense once, never vendor quote/milestone |
| DB-09 | Organizer or unrelated account attempts wedding deletion | Rejected; no state mutation |
| DB-10 | An active wedding admin confirms deletion, including concurrent retries | Single audited soft-delete transition |
| DB-11 | Expired OTP record still physically present | Login rejected immediately even before TTL cleanup |
| DB-12 | Unauthorized S3 attachment finalize/download | Rejected without disclosing object location |
| DB-13 | Daily job reruns same local date | Notification unique keys prevent duplicates |
| DB-14 | Admin revokes organizer membership | Subsequent resource operations denied |
| DB-15 | CSV import with duplicate phones and malformed rows | Per-row errors; no partial cross-wedding state |
| DB-16 | Schema/index migration rerun | Safe repeat or explicit version conflict; no duplicate indexes |

**Database design acceptance gate:** all critical unique indexes exist; negative tenant-isolation tests pass; payment invariants hold under concurrency; OTP/session expiration is enforced in application code; financial report reconciles; backup restore tested; S3 references remain scoped; zero budget fields or budget-report queries in V1.

## 16. Traceability to the approved PRD

| Approved PRD module | Primary records / derived queries |
|---|---|
| Wedding Setup (WS-01–05) | `weddings`, `weddingMemberships` |
| Authentication & Roles (AU-01–05) | `users`, `sessions`, `otpChallenges`, `membershipInvites`, `weddingMemberships` |
| Dashboard (DB-01–05) | Derived queries over events, guests, tasks, vendors, payments; no budget |
| Expense Management (EX-01–05) | `expenseCategories`, `expenses`, `payments`, `attachments` |
| Guest Management (GU-01–06) | `guestContacts`, `invitations`, `eventInvitations`, `rsvps`, `importBatches` |
| Event Management (EV-01–07) | `events`, event foreign references from tasks/vendors/expenses |
| Vendor Management (VE-01–08) | `vendors`, `vendorMilestones`, `payments`, `attachments` |
| Task Management (TA-01–07) | `tasks`, `weddingMemberships` |
| Invitations & RSVP (IN-01–06) | `invitations`, `eventInvitations`, `rsvps`, `announcements` |
| Reports & Export (RE-01–06) | Read-only aggregation/export over authoritative records |
| Notifications (NO-01–05) | `notifications`, `jobRuns`, linked domain records |
| Settings & Administration (SE-01–06) | `weddings`, `weddingMemberships`, `adminApprovals`, `auditLogs` |

## 17. Outstanding detailed design decisions

1. **Guest phone conflicts:** current proposed rule is one *active* household invitation per wedding/mobile; product owner to validate whether multiple household invites to the same number are ever needed.
2. **Expense correction policy:** editing an expense after payments exist must not reduce amount below paid total. Decide whether all corrections require an audit reason or a reversal/new-entry approach.
3. **Admin recovery and wedding deletion:** confirm admin recovery policy and proposed 30-day recoverability for deleted weddings before real users.
4. **RSVP cutoff:** proposal is editable until event begins unless admin closes invitation earlier; confirm expected guest experience.
5. **Retention / privacy:** confirm guest data, invoices, audit and S3-object deletion policies before launch.
6. **Test and POC Atlas tier:** verify transaction/backup features and operational limits for the chosen tier before implementation.

These are implementation-level policy questions, **not** new V1 features. The data model is otherwise sufficient to begin schema scaffolding after review.

## Appendix A — Reference documentation

- MongoDB: [Create compound unique index](https://www.mongodb.com/docs/manual/core/index-unique/create-compound/).
- MongoDB: [Partial indexes and partial unique constraints](https://www.mongodb.com/docs/manual/core/index-partial/).
- MongoDB: [TTL indexes; cleanup is asynchronous](https://www.mongodb.com/docs/manual/core/index-ttl/).
- Mongoose: [Transactions and connection.transaction()](https://mongoosejs.com/docs/transactions.html).
- MongoDB: [Retryable writes and transactions](https://www.mongodb.com/docs/manual/core/retryable-writes/).

## Appendix B — What this document does not generate

This document defines a proposed design only. It does **not** create MongoDB collections, Atlas credentials, Mongoose model files, AWS buckets, deployment secrets, database migrations, API endpoints, or production datasets. Those are separate implementation deliverables.

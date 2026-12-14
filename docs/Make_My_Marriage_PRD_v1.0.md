<!-- Product Requirements Document -->

# Make My Marriage — Product Requirements Document

A family-first Indian wedding planning and management portal

Approved feature baseline: v1.2 \| PRD revision: 1.0 \| 05 November 2026

Status: Initial PRD draft for requirements validation; scope approved, residual implementation decisions open.

| **DOCUMENT CONTROL** | **VALUE**                                                     |
|----------------------|---------------------------------------------------------------|
| Product              | Make My Marriage                                              |
| Product stage        | Personal project / proof of concept (commercial option later) |
| Release target       | Initial responsive web POC                                    |
| Scope                | 12 approved modules / 71 approved subfeatures                 |
| Platforms            | Responsive website first; native apps later                   |
| Currency / locale    | INR / India-first; India Standard Time default                |
| Feature baseline     | User-approved v1.2; no budget functionality                   |

**Interpretation principle**

This PRD faithfully preserves the approved features. Wherever an approved item implies a minimal supporting behavior (e.g., an RSVP household record or linked payment), that dependency is specified narrowly without reintroducing explicitly excluded modules. Unresolved policy choices are labeled as open decisions, not assumed approvals.

# 1. Executive summary

Make My Marriage is a collaborative wedding-management portal for an Indian wedding organized by the bride’s and groom’s families. Each family has an equal administrator; organizers manage permitted work; invited guests use mobile-number OTP to view their invitations and submit event-level household RSVPs. The POC centralizes wedding setup, event planning, guest coordination, vendors, expenses and payments, tasks, communications, reports, notifications and administration.

## 1.1 Product objectives

- One authoritative workspace for both families rather than separate spreadsheets and messaging threads.

- Give both family administrators equal oversight of the wedding and visibility into all expenses.

- Reduce missed responsibilities, guest confusion and unpaid vendor dues through linked tasks, RSVPs and alerts.

- Keep the guest journey mobile-friendly: OTP → invited ceremonies → household RSVP.

- Validate usability and operational value as a POC before commercial features or native apps.

## 1.2 Non-goals

- Budget creation, allocations, budget summary, budget-versus-actual or spend-limit alerts.

- Separate family accounting, automated expense splitting, family-specific dashboards, or approval workflows.

- Advanced guest grouping, attendee profiles for accompanying guests or meal preferences.

- Automated WhatsApp delivery, accommodation, transportation, photo gallery, live streaming or native mobile apps.

- Online vendor marketplace, payment gateway/collection or AI planning assistant.

## 1.3 Success measures (proposed POC targets)

| **MEASURE**             | **PROPOSED EVALUATION**                                                   |
|-------------------------|---------------------------------------------------------------------------|
| Core journey completion | Both admins can jointly manage one sample wedding end to end.             |
| Guest RSVP usability    | An invited mobile user can submit a household RSVP without support.       |
| Data integrity          | Expense, payment and RSVP totals match across source screens and reports. |
| Permission checks       | All role and cross-wedding negative-access tests pass.                    |
| Operating usability     | Users can identify upcoming tasks and vendor dues from one dashboard.     |

# 2. Users, roles and permission model

| **ROLE**                         | **PRIMARY RESPONSIBILITIES**                                                        | **ACCESS BOUNDARY**                                            |
|----------------------------------|-------------------------------------------------------------------------------------|----------------------------------------------------------------|
| Bride admin                      | Create/manage wedding, users, events, guests, vendors, expenses, tasks and reports. | Full shared administrative access.                             |
| Groom admin                      | Same administrative capabilities as bride admin.                                    | Full shared administrative access.                             |
| Family organizer                 | Coordinate specific events, tasks or operations.                                    | Permissioned access; financial rights explicitly configurable. |
| Guest / household representative | View invited events, notices and respond for household.                             | Own invitation only; no admin data.                            |

Both administrators have equivalent standard privileges after joining. The initial creator is not permanently senior. Either active administrator may confirm soft deletion of a wedding. Removing an equal admin requires two-admin approval. Permanent deletion and ownership transfer require separate safeguards.

## 2.1 Permission rules

- All protected reads and writes must verify membership in the correct wedding and permission for the requested operation.

- Both admins can see all expense records, vendor cost details and administrative reports.

- Organizers only see/edit what their granted role allows. Permission changes take effect on subsequent requests.

- Guests must prove ownership of an invited mobile number through OTP; invitation links by themselves reveal no private data.

- A guest may only view events to which the household invitation is linked, and may edit only the matching household RSVP.

- Guest, organizer and admin data must never leak across separate wedding workspaces.

# 3. Core user journeys

## J1 — Set up a shared wedding

1. One family administrator creates a wedding and enters core details.

2. They invite the counterpart administrator.

3. The counterpart joins and gains equal administrative control.

4. Both invite authorized organizers and add core ceremonies.

## J2 — Invite a household and collect RSVP

1. Admin adds or imports a primary contact with mobile and invited household size.

2. Admin associates the household invitation with selected ceremonies.

3. Organizer manually shares a wedding-specific invitation link.

4. Guest verifies registered mobile number with OTP.

5. Representative submits status and attendance count per invited event.

6. Dashboard and guest reports update with the result.

## J3 — Book a vendor and track settlement

1. Admin creates vendor and maps vendor to event(s).

2. Admin records agreed vendor service cost and payment milestones.

3. An authorized user creates/links an expense and records advance or later payments.

4. The outstanding amount and due alerts recalculate without duplicating cost.

## J4 — Coordinate event tasks

1. Admin creates ceremony and assigns coordinator.

2. Organizer creates/receives linked tasks with deadlines.

3. Organizer updates task status and adds progress comments.

4. Notification center and dashboard reflect overdue and completed work.

## J5 — Export management reports

1. Authorized user opens report filters.

2. System returns permission-appropriate, wedding-scoped results.

3. User exports CSV/Excel for expenses, guests, vendors or tasks.

# 4. Functional requirements — all 71 approved subfeatures

Each requirement has a unique ID, required behavior and a concrete minimum acceptance check. All are in scope for the approved POC baseline unless explicitly labeled as an open policy question.

## Wedding Setup & Management

**WS-01 Create a wedding**

Requirement: An authorized creator can create a wedding workspace with a name, date and core couple details. Creation establishes one shared wedding identifier.

Acceptance: A saved wedding appears in the creator’s wedding list and can be reopened.

**WS-02 Family setup**

Requirement: The workspace identifies bride-side and groom-side administrators; each side may nominate organizers. Both admins receive equal privileges once activated.

Acceptance: The second invited administrator can accept access and exercise the same ordinary admin actions.

**WS-03 Wedding details**

Requirement: Admins can manage couple names, ceremony overview, primary location, contact points and descriptive information.

Acceptance: Changes are visible to authorized users and the latest values persist.

**WS-04 Shared workspace**

Requirement: Both family administrators collaborate on one set of events, guests, vendors, tasks and expenses, subject to role-based access.

Acceptance: Changes made by one admin are visible to the other without duplicate wedding records.

**WS-05 Wedding status**

Requirement: Admins can set planning, active, completed and archived states; archived weddings are read-only by default unless reactivated.

Acceptance: A status change is saved, displayed and logged; archived data is not silently deleted.

## Authentication & User Roles

**AU-01 Family login**

Requirement: Admins and organizers can sign in through an authenticated account, then select an authorized wedding. The identity method for family accounts remains an implementation decision.

Acceptance: An unauthorized person cannot open protected admin routes.

**AU-02 Guest login**

Requirement: Invited guests authenticate using their registered mobile number and a one-time code. Test OTP is restricted to non-production; production requires real SMS delivery.

Acceptance: Valid OTP grants only invitation-scoped access; expired/incorrect OTP fails.

**AU-03 Role-based access**

Requirement: Roles distinguish bride admin, groom admin, family organizer and guest. Effective access is checked for each action, not only in UI navigation.

Acceptance: A guest cannot access expense or vendor administration endpoints.

**AU-04 Family invitations**

Requirement: An admin invites or links a family organizer or the counterpart admin using a controlled invitation process with expiry.

Acceptance: Invitation acceptance links the correct user to the correct wedding and role.

**AU-05 Permission controls**

Requirement: Admins can grant permitted organizer actions; guests remain limited to invitation content and RSVP. Two administrators retain equal default powers.

Acceptance: A coordinator without expense permission cannot create or edit expenses.

## Central Wedding Dashboard

**DB-01 Wedding countdown**

Requirement: Display days until the primary wedding date using the wedding-local calendar.

Acceptance: Countdown updates correctly across date boundaries and after date edits.

**DB-02 Guest summary**

Requirement: Display invitation and RSVP counts including accepted, declined, pending and total expected attendees by event where applicable.

Acceptance: Counts reconcile with active invitation and RSVP records.

**DB-03 Event overview**

Requirement: Show upcoming and recent ceremonies with schedule, venue and basic status.

Acceptance: Upcoming items are sorted chronologically and link to event details.

**DB-04 Task summary**

Requirement: Show actionable pending, in-progress, blocked and overdue task totals.

Acceptance: Updating a task updates dashboard totals.

**DB-05 Vendor and payment alerts**

Requirement: Show upcoming vendor due dates and overdue unpaid balances from the expense/payment records.

Acceptance: Clearing a linked due amount removes its alert after refresh.

## Expense & Payment Management

**EX-01 Expense categories**

Requirement: Admins manage or select standard expense categories; each expense belongs to one category.

Acceptance: Reports can filter or group expenses by category.

**EX-02 Expense entry**

Requirement: Authorized users record description, category, amount, date, optional event/vendor association, payer note and currency (INR initially).

Acceptance: A valid expense is saved once; invalid or negative amounts are rejected.

**EX-03 Payment tracking**

Requirement: Each expense can have zero or more payments with payment date, method, reference and amount. Outstanding = expense total minus recorded payments.

Acceptance: Partial payments update paid and outstanding totals; duplicate submissions do not create duplicate payments.

**EX-04 Invoice and receipt attachments**

Requirement: Authorized users attach supported receipt/invoice files to expenses with size/type controls and download permissions.

Acceptance: An authorized user can open a linked receipt; a guest cannot.

**EX-05 Expense reports**

Requirement: Provide paid, outstanding, total expenses, category and event summaries and filtering. Do not show planned budgets, allocations or budget variance.

Acceptance: Report totals agree with expense/payment ledger and contain no budget metrics.

## Guest Management

**GU-01 Guest directory**

Requirement: Admins maintain invited contacts with name, mobile number, family-side association, invitee count and optional notes. Household RSVP may be tied to one primary contact.

Acceptance: Guest records can be searched and edited; duplicate/conflicting mobile numbers are flagged.

**GU-02 Bulk import using CSV/Excel**

Requirement: Authorized organizers upload a template with validation, preview, row-level errors and duplicate handling before confirming import.

Acceptance: Malformed rows are reported; an import retry does not silently double-create records.

**GU-03 Event-specific invitations**

Requirement: Admins link a contact/household invitation to one or more events and define invited attendee capacity for each invitation.

Acceptance: Guests see only invited ceremonies; event totals reflect invitation assignments.

**GU-04 RSVP management**

Requirement: A single authorized household contact can respond per invited event, record attendance count up to the invited limit and change status while responses are open.

Acceptance: RSVP cannot exceed invited capacity and updates the event headcount.

**GU-05 Guest reports**

Requirement: Organizers can review and export event-specific invitations, RSVP statuses and expected attendee counts.

Acceptance: Guest report totals reconcile with event invitations and household RSVPs.

**GU-06 Guest access**

Requirement: An authenticated invited guest can view permitted ceremony information, manage their household RSVP and only their own invitation context.

Acceptance: Guest A cannot retrieve Guest B’s RSVP or access uninvited events.

## Event & Ceremony Management

**EV-01 Custom ceremonies**

Requirement: Admins can create, edit, deactivate and order named functions, including Haldi, Mehendi, Sangeet, Wedding, Reception and custom ceremonies.

Acceptance: A newly created ceremony appears in event listings.

**EV-02 Event schedule**

Requirement: Store start/end timestamps, venue/address and timezone context; prevent end before start.

Acceptance: Guests see correct event-local date, time and venue.

**EV-03 Event assignment**

Requirement: Mark each event bride side, groom side or jointly organized for operational ownership, without splitting financial visibility.

Acceptance: Event ownership label is visible to both admins.

**EV-04 Event coordinator**

Requirement: Assign one or more eligible organizers as coordinators, visible in the admin event detail.

Acceptance: Assigned coordinators can find the event in their task/coordination views.

**EV-05 Event itinerary**

Requirement: Maintain ordered agenda entries with time, activity and notes.

Acceptance: Agenda order is retained on save and displayed chronologically.

**EV-06 Linked resources**

Requirement: Connect invited guests, vendors, expenses and tasks to an event without duplicating source records.

Acceptance: Opening an event shows correct related items and linked totals.

**EV-07 Event dashboard**

Requirement: Display event-specific time, venue, expected attendees, related vendors, tasks, and recorded expenses.

Acceptance: Changing a linked source updates the event dashboard without manual re-entry.

## Vendor Management

**VE-01 Vendor directory**

Requirement: Maintain vendors with service category, status, searchable name and basic contact details.

Acceptance: Vendor records are searchable by category and status.

**VE-02 Vendor profile**

Requirement: Capture business name, primary contact, phone, email, services and working notes.

Acceptance: Authorized changes persist and show in vendor detail.

**VE-03 Event mapping**

Requirement: A vendor may serve one or many events using linked associations, not duplicated vendor profiles.

Acceptance: A multi-event vendor appears under each associated event.

**VE-04 Vendor ownership or responsible family**

Requirement: Tag operational responsibility as bride side, groom side or joint; both family admins can still see the vendor and costs.

Acceptance: Both admins can view a groom-owned vendor record.

**VE-05 Booking status**

Requirement: Track shortlisted, confirmed, completed and cancelled status with status history.

Acceptance: A status change updates relevant vendor lists and is recorded.

**VE-06 Cost tracking**

Requirement: Record quote and agreed service price; when tied to an expense, show linked paid and outstanding totals without double-counting.

Acceptance: Vendor cost references do not independently inflate expense reports.

**VE-07 Payment milestones**

Requirement: Track payment installments with due dates/amounts; reconcile due and paid status against linked expense payments.

Acceptance: A completed installment no longer appears as overdue.

**VE-08 Vendor documents and contracts**

Requirement: Attach quotations, agreements and other vendor files with permission checks.

Acceptance: An authorized admin can retrieve a contract; a guest cannot.

## Task & Responsibility Management

**TA-01 Task creation**

Requirement: Create a title, description, priority, due date and optional event association.

Acceptance: A new task appears in the wedding task list.

**TA-02 Task assignment**

Requirement: Assign one or more eligible organizers to a task, with creator and assignee visible.

Acceptance: An assignee can see their assigned task.

**TA-03 Task grouping**

Requirement: Filter or categorize tasks by family side, event, category or assignee without separate family dashboards.

Acceptance: Task filters return the expected records.

**TA-04 Task statuses**

Requirement: Support to do, in progress, blocked and completed with controlled status transitions.

Acceptance: Completing a task removes it from open-task totals.

**TA-05 Task reminders**

Requirement: Generate in-app reminders for impending and overdue deadlines to appropriate organizers.

Acceptance: An overdue open task creates a visible relevant reminder.

**TA-06 Progress tracking**

Requirement: Show task counts and percent completed by relevant filters and event.

Acceptance: Progress numbers reconcile with saved statuses.

**TA-07 Task comments**

Requirement: Authorized organizers can add timestamped comments and progress updates, subject to permission rules.

Acceptance: Comments are ordered and attributed to the correct actor.

## Invitations, RSVP & Communication

**IN-01 Guest event page**

Requirement: Guests have a mobile-responsive page displaying accessible invitation information, ceremonies, schedules, venue and RSVP links.

Acceptance: An authenticated guest can open invited event details on a phone.

**IN-02 RSVP form**

Requirement: Provide clear household RSVP choices and an attendee count per event, with confirmation after save.

Acceptance: Submitting an RSVP changes the stored status and displays a confirmation.

**IN-03 Invitation sharing**

Requirement: Organizers can generate/send via a manual sharing workflow a guest-specific invitation link; link alone does not bypass OTP verification.

Acceptance: A copied link routes to OTP verification before revealing invitation details.

**IN-04 Guest notifications**

Requirement: Display important event announcements in the guest portal for guests invited to the affected events.

Acceptance: A guest receives notices only for events on their invitation.

**IN-05 RSVP reminder tracking**

Requirement: Show unanswered invitations and record when an organizer has initiated a manual reminder.

Acceptance: Admin can filter pending RSVP guests and see reminder status.

**IN-06 Basic messaging workflow**

Requirement: Generate copyable invitation/reminder content for manual WhatsApp or other channels; no automated WhatsApp delivery in the POC.

Acceptance: The organizer can copy context-specific reminder text without sending it automatically.

## Reports & Data Export

**RE-01 Expense reports**

Requirement: Provide wedding-level expense summaries by date, category, vendor, event, paid and outstanding amount; no budget data.

Acceptance: Aggregate totals match expense register totals.

**RE-02 Guest reports**

Requirement: Provide invitation, response status and attendee-count summaries by event.

Acceptance: Exports agree with on-screen filters and counts.

**RE-03 Vendor reports**

Requirement: Show vendor directory, booking status, assigned events, contracted cost and due payments.

Acceptance: Vendor report correctly distinguishes cost references from recorded expenses.

**RE-04 Task reports**

Requirement: Provide task inventory, assignment, due date, priority, status and overdue filtering.

Acceptance: Report updates after task status change.

**RE-05 CSV/Excel exports**

Requirement: Allow export of filtered report rows in portable file format with clear headers and consistent date/currency values.

Acceptance: Export contains permitted data only and opens in common spreadsheet tools.

**RE-06 Family visibility and permission controls**

Requirement: Both family admins may view all shared reports; organizer access follows permissions; guests have no administrative reports.

Acceptance: A guest/report-restricted organizer cannot download hidden records.

## Notifications & Alerts

**NO-01 Task reminders**

Requirement: Show due-soon or overdue task alerts to assigned organizers/admins.

Acceptance: Relevant task alerts appear in the notification center.

**NO-02 Payment reminders**

Requirement: Notify authorized staff about upcoming and overdue expense/vendor payment milestones.

Acceptance: Paid milestones are not incorrectly flagged as unpaid.

**NO-03 Event reminders**

Requirement: Show upcoming ceremony alerts to permitted organizers and event-specific information to eligible guests.

Acceptance: An uninvited guest receives no event alert.

**NO-04 RSVP reminders**

Requirement: Surface unanswered guest invitations to organizers for manual follow-up.

Acceptance: Responded invitations disappear from pending reminders.

**NO-05 Notification center**

Requirement: Provide one in-portal inbox with read/unread state and contextual links.

Acceptance: Marking a notification read updates its state for that account.

## Settings, Privacy & Administration

**SE-01 Wedding settings**

Requirement: Allow authorized admins to edit key wedding information and status.

Acceptance: Both equal admins can access and update normal settings.

**SE-02 User management**

Requirement: Admins invite, assign and revoke organizer/guest access as appropriate; sensitive admin removal requires an explicit safeguard decision.

Acceptance: Revoked users cannot access protected content on the next request.

**SE-03 Financial privacy**

Requirement: All expenses are visible to both family admins; organizer access is permission-based and guest access is prohibited.

Acceptance: Both admins can view every expense; guests cannot view any expense.

**SE-04 Guest privacy**

Requirement: Constrain guest detail exposure by wedding and invitation; protect contact data and RSVP from other guests.

Acceptance: Guests cannot enumerate or download other guest records.

**SE-05 Change history**

Requirement: Record key administrative changes such as edits to expenses, RSVPs, events, permissions and vendor payments.

Acceptance: Admin can inspect actor, timestamp and before/after context for supported changes.

**SE-06 Data management**

Requirement: Provide controlled data export and archive/deletion workflows with confirmation and documented retention behavior.

Acceptance: An archived wedding remains retrievable to admins. Either active admin can explicitly confirm soft deletion. The workspace then disappears for all members and its data and audit history are retained.

# 5. Global business rules and data integrity

| **ID** | **RULE**                                                                                                                      |
|--------|-------------------------------------------------------------------------------------------------------------------------------|
| BR-01  | Bride and groom admins have equal standard control of one wedding after both memberships activate.                            |
| BR-02  | Both family admins can see all expenses; family ownership on vendors/events is operational metadata only.                     |
| BR-03  | Expense records are directly entered by authorized organizers/admins. No payment approval workflow.                           |
| BR-04  | No budget data structures, summaries, comparisons or thresholds appear in the POC.                                            |
| BR-05  | One household representative responds per event using a primary mobile number and invited-person cap.                         |
| BR-06  | Guest access requires OTP; test OTP must not operate in production.                                                           |
| BR-07  | Accommodation and transport remain Phase 2; advanced photo and streaming also remain later.                                   |
| BR-08  | An expense is the canonical spending record; vendor agreements/milestones refer to it and must not double-count totals.       |
| BR-09  | A payment amount must not exceed the associated outstanding amount unless an explicit overpayment adjustment policy is added. |
| BR-10  | A cancelled event/invitation does not automatically erase financial transactions or audit history.                            |
| BR-11  | Event scheduling and RSVP counts are per event; the household count is capped by the invited capacity for that invitation.    |
| BR-12  | Deactivating a member prevents further access without deleting their historical activity records.                             |

## 5.1 Important edge cases

- Same phone appears on multiple household invitations: flag and require admin resolution to avoid exposing other households during OTP login.

- An event is rescheduled after RSVP collection: retain valid RSVPs, notify eligible participants in-app, and record the change.

- A vendor serves multiple events: one vendor profile, separate associations; do not add agreed cost into expense totals twice.

- Payment is edited or reversed: recalculate expense paid/outstanding and relevant milestones, and log the change.

- Guest tries a URL for an event outside their invitation: deny access even after valid OTP.

- Organizer changes family or loses membership: revoke former access while keeping attributable task/comment history.

- Concurrent edits by two admins: avoid silent overwrite; preserve consistent updates and clear conflict feedback.

- Expired OTP, repeated guesses, invalid mobile number, repeated submission, and stale session must fail safely.

# 6. Logical information model

This is a conceptual product data model, not an implementation schema. All business entities are scoped to a wedding except reusable authenticated user identities.

| **ENTITY**                   | **MAIN FIELDS / RELATIONSHIPS**                                                                     |
|------------------------------|-----------------------------------------------------------------------------------------------------|
| Wedding                      | ID, title, couple, date, status, primary venue, creation and update audit.                          |
| User / Membership            | Identity, verified mobile where relevant, wedding ID, role, family side, permissions, active state. |
| Event / Itinerary            | Wedding, ceremony, side ownership, schedule, location, coordinator, agenda items.                   |
| Guest Household / Invitation | Wedding, primary contact/mobile, invited capacity, linked invited events.                           |
| Event RSVP                   | Invitation + event, attendance status, attending count, response time and update history.           |
| Vendor / Event Link          | Vendor profile, services, responsible family, booking status, event associations.                   |
| Expense / Payment            | Category, amount, date, optional event/vendor links; payment amount/date/method/reference.          |
| Vendor Milestone             | Vendor/service agreement, amount, due date, linked payment/expense state.                           |
| Task / Comment               | Event link, assignee(s), status, priority, deadline, author, timestamps and comments.               |
| Attachment                   | File metadata, owning entity, uploader, content type, permissions and storage pointer.              |
| Notification / Audit Event   | Recipient, type, link, read flag; actor, action, time and changed record.                           |

## 6.1 Data calculation definitions

- Total recorded expenses = sum of current valid expense amounts for the wedding; not a budget figure.

- Total paid = sum of valid expense payment records, net of any reversals; outstanding = total expenses minus total paid.

- Event confirmed headcount = sum of confirmed attending-person counts for invitations to that event; not count of responding households.

- RSVP pending count = number of active event invitations with no response; declined count is separate.

- Task overdue = open task with due timestamp earlier than current configured wedding-local time.

# 7. UX and navigation requirements

A responsive web interface shall support mobile-first guest journeys and organizer workflows on phones, tablets and desktop. The POC provides one common wedding overview for administrators; no separate family-based dashboards.

| **ADMIN / ORGANIZER AREAS**          | **GUEST AREAS**                      |
|--------------------------------------|--------------------------------------|
| Sign in / Wedding selector           | Mobile OTP / invitation verification |
| Wedding overview                     | My invited ceremonies                |
| Wedding and family settings          | Event details and venue information  |
| Guests / invitation and RSVP tracker | Household RSVP form and confirmation |
| Events / itinerary                   | Eligible announcements and notices   |
| Vendors / dues                       | Limited account/session actions      |
| Expenses / payments / documents      | —                                    |
| Tasks / comments / notifications     | —                                    |
| Reports / exports / change history   | —                                    |

- Guest pages use clear typography, accessible forms, and minimal steps; no mandatory app installation.

- All lists should provide search and useful filters, empty states, loading indicators and validation messages.

- Sensitive delete and status-changing actions should use confirmation and show success/error feedback.

- Dates/times must be unambiguous; monetary values use INR formatting with Indian digit grouping.

- Navigation and tab order must work on keyboard; accessibility should be tested against recognized guidelines.

# 8. Non-functional requirements

| **AREA**                | **POC REQUIREMENT / TESTABLE TARGET**                                                                                                                     |
|-------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------|
| Security                | Server-side authorization, wedding isolation, TLS in deployed environments, secure session handling, password/credential protection and input validation. |
| OTP abuse protection    | Short-lived single-use codes, expiry, attempt limits, request throttling, non-production test OTP only.                                                   |
| Privacy                 | Limit guest contact exposure; role-scoped exports; define retention and deletion; consent and local-law review before real user deployment.               |
| Reliability             | Safe retry and idempotent handling of RSVP/payment submissions; no duplicate ledgers on refresh/retry.                                                    |
| Performance             | Proposed POC test: common pages respond within ~3 s at the agreed test load; targets to be finalized from pilot scale.                                    |
| Scale assumption        | Initial test profile: one wedding with up to 1,000 invited people, 30 ceremonies, 100 vendor records, and 500 tasks; validate actual limits.              |
| Availability / recovery | Periodic backups in deployed environments; documented restore test before real-world use.                                                                 |
| Observability           | Basic error logs, failed authentication attempts, administrative audit logs and health indicators.                                                        |
| Usability               | Responsive desktop/mobile layout; clear validation; meaningful empty states; accessible keyboard navigation.                                              |
| Localization            | India-first date/time display, INR monetary format; English UI initially, regional-language support optional future phase.                                |
| Data integrity          | Transactions/constraints prevent orphaned records and inconsistent payment or RSVP totals.                                                                |
| Export safety           | Formula injection protection for CSV/Excel cells; report outputs strictly honor access rights.                                                            |

# 9. End-to-end acceptance scenarios

| **TEST** | **REQUIRED RESULT**                                                                               |
|----------|---------------------------------------------------------------------------------------------------|
| AT-01    | A wedding admin creates a wedding, invites counterpart admin; both can manage shared data.        |
| AT-02    | A family organizer without expense rights cannot view/edit expense pages or API data.             |
| AT-03    | An admin imports a guest list with valid and invalid rows; only approved records are imported.    |
| AT-04    | A household guest verifies mobile OTP, sees only invited events and confirms 4 of 5 places.       |
| AT-05    | Guest attempts to access another household/event; the request is denied.                          |
| AT-06    | Admin links one vendor to several ceremonies without creating duplicate vendor profiles.          |
| AT-07    | Expense of INR 150,000 receives INR 50,000 and INR 25,000 payments; outstanding shows INR 75,000. |
| AT-08    | Vendor milestone is settled; overdue alert is cleared and expense report reconciles.              |
| AT-09    | Task with past deadline triggers relevant overdue status and notification until completed.        |
| AT-10    | Dashboard, event view and report show identical RSVP headcount after edits.                       |
| AT-11    | Admin exports filtered expense and RSVP reports with no budget fields.                            |
| AT-12    | Production configuration rejects test OTP mechanism.                                              |
| AT-13    | Separate wedding workspaces cannot read each other’s guests, vendors, expenses or notifications.  |
| AT-14    | Revoked organizer access is rejected even with an old page/session.                               |
| AT-15    | A duplicate payment submission does not increase the ledger twice.                                |

# 10. Phasing and release boundary

| **PHASE**                 | **INCLUDED**                                                                                                                                  |
|---------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------|
| POC / initial release     | All 12 approved modules and 71 listed subfeatures; test OTP in development; manual message sharing; no budget planning.                       |
| Production readiness gate | Real SMS OTP, security/privacy review, deploy/backups, permissions tests, performance checks, operational monitoring.                         |
| Phase 2 backlog           | Guest accommodation, transport, photo/video albums, enhanced wedding website, advanced invitations, automated WhatsApp and related logistics. |
| Phase 3 / optional        | Live streaming, native mobile apps, AI assistant, advanced photography discovery, marketplace/commercial expansion.                           |

# 11. Open questions for the implementation workshop

These do not block approving the feature catalogue, but they must be resolved before detailed UX, API and engineering designs are frozen.

| **PRIORITY** | **DECISION REQUIRED**                                          | **PROPOSED DEFAULT**                                               |
|--------------|----------------------------------------------------------------|--------------------------------------------------------------------|
| High         | How do organizers sign in?                                     | Secure account login; method chosen during architecture.           |
| Resolved     | Who can soft-delete a wedding or remove an equal admin?        | Either active admin can confirm soft deletion. Admin removal requires two distinct active admins. |
| High         | Can one mobile number represent multiple invitations?          | Flag collisions and have an admin resolve before guest access.     |
| High         | When do RSVPs close and can they be edited?                    | Editable until event starts unless admin closes earlier.           |
| Medium       | Who may edit an RSVP after guest submission?                   | Guest representative and authorized admins, with audit.            |
| Medium       | Which organizer permissions should be configurable?            | Preset permissions per module with admin override.                 |
| Medium       | What file types, size limits and retention window apply?       | Restricted allowlist, per-file cap and documented retention.       |
| Medium       | What is the primary wedding date if there are many ceremonies? | Wedding date separately stored from ceremony dates.                |
| Medium       | Will in-app guest notices require guest login to view?         | Yes; no outbound delivery in POC.                                  |
| Medium       | Should the POC support multiple weddings per admin?            | Data model permits it; initial UI may focus on one active wedding. |

# 12. Definition of done / sign-off checklist

- All 71 selected features have working paths or explicitly approved release exceptions.

- The 15 end-to-end acceptance scenarios pass; no known high-severity authorization or data-integrity issues remain.

- All expense/payment totals and guest/RSVP counts reconcile across dashboards, detail pages and reports.

- Both family admins can collaborate equally; authorized organizer and guest access restrictions are enforced.

- Test OTP is disabled in any real production environment and real SMS verification is configured before launch.

- The POC data model and export process allow future features without requiring separate duplicated family weddings.

- Any residual open decisions are formally resolved before implementation freeze.

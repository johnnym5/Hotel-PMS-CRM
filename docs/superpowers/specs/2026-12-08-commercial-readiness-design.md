# Commercial Readiness Design Spec

**Date:** 2026-12-08
**Status:** Approved by user (2026-12-08)

## Goal

Prepare SEE2RU for a safe, supportable paid pilot at a small Nigerian hotel or guest house. Improve security, booking and financial integrity, recovery, and staff confidence before treating the system as the property's operational source of truth.

## Approved product direction

- First customer: one small hotel or guest house operating one property.
- Pilot scope: staff sign-in and permissions; rooms/front desk; guest records and booking requests; invoicing and manual payment confirmation; expenses and shift reconciliation; maintenance; audit history; sync visibility; setup, backup, and recovery.
- Lounge, HR/performance, advanced analytics, and shared multi-property SaaS remain later expansion gates. They may stay in the codebase, but are not launch claims until their live access rules and workflows pass the same release checks.
- Use one Firebase project and deployment per pilot property. Do not claim that the existing department model isolates separate customer properties. Design a tenant-aware data model before offering shared multi-property SaaS.
- Keep the static Next.js and Firebase architecture for the pilot. Firestore is the shared source of truth for confirmed bookings, financial records, inventory, staff access, and other cross-device operational state.
- Remove delayed local queue writes from authoritative operations. Any retained offline behavior is limited to explicitly marked drafts or low-risk data; show pending, synced, failed, and conflict states and preserve the user's ability to retry or resolve conflicts.

## Users and success criteria

### Users

- Hotel owner or manager: configures the property, staff, rooms, payment instructions, and prices; reviews cash and transfer activity.
- Front desk staff: checks room state, records booking requests and guest details, and handles arrivals and departures.
- Finance-capable manager: records invoices and expenses, verifies payment claims, and closes shifts.
- Guest: submits a booking request and can see only their own order and notification history.

### Commercial pilot success

- No unresolved critical or high-severity access-control, cross-customer exposure, duplicate payment, double-booking, or unrecoverable data-loss finding.
- Confirmed room reservations cannot overlap when guests or staff submit requests concurrently.
- Payment confirmation, invoice creation/voiding, and reconciliation are traceable to an authenticated actor and cannot be duplicated by retrying an action.
- Each collection's UI reads and writes match an explicit role/department access matrix and tested Firestore rules.
- Property-local currency and time behavior is correct for NGN and `Africa/Lagos`, including booking dates, receipts, reconciliation periods, and report boundaries.
- Backup restoration is rehearsed successfully for the pilot property.
- A pilot property completes daily front-desk and close-of-shift tasks using live data without the sandbox and without data-integrity workarounds.
- Build success is necessary but is not considered proof of authorization or workflow correctness.

## Architecture and security decisions

1. **Firebase remains the pilot backend.** Keep the static export and browser Firebase SDK. Use Firestore rules and transactions for the pilot's shared-state enforcement. Do not introduce a server runtime or payment backend as a prerequisite for this pilot.
2. **Explicit property isolation.** Configure a distinct Firebase project and hosting deployment for each pilot property. Remove unsafe production defaults and document per-property setup. Shared SaaS tenancy requires a separate approved design covering tenant identifiers, tenant-scoped queries/rules, migration, and cross-tenant tests.
3. **Server-side rules remain authoritative.** For every collection, document role, department, ownership, field constraints, and permitted state transitions. UI hiding is not authorization. Test allowed and denied reads/writes against the Firebase emulator or a dedicated staging project before production rule deployment.
4. **Guest privacy.** A guest may read or update only records bound to the authenticated UID and only allowed fields. Cover anonymous and Google/email sessions. Do not query all guest orders to recover a guest's own history. Correct notification ownership and make UI access consistent with rules.
5. **Booking integrity.** Validate date format, real calendar date, future check-in, stay length, room eligibility, current catalog price, and add-ons in the authoritative write path. Make lock ownership and state explicit; resolve pending locks on expiry, denial, cancellation, and confirmation. Use a transaction or equivalent atomic design and verify competing requests cannot both reserve the same room/date range. Guest-submitted totals are never trusted.
6. **Financial integrity.** Treat guest payment submission as a claim, never proof of payment. A staff confirmation must atomically resolve one pending order, create one invoice/payment record, update related inventory or room state, and append an audit record. Validate allowed methods, amounts, discounts, paid balance, and state transitions in rules and transaction logic. Void rather than delete posted financial records.
7. **Local queue boundary.** Review `lib/syncQueue.ts`, its scheduler, and all `lib/db.ts` mutations. Remove queued synchronization for authoritative bookings, payment, invoice, inventory, settings, and access actions. Any retained draft queue has an explicit allowlist, idempotency, size/expiry limits, visible state, and conflict handling; it must not report a server save before Firestore confirms it.
8. **Staff bootstrap and recovery.** Replace hard-coded production administrator identity assumptions with a documented, auditable first-owner provisioning and account recovery process. Keep sandbox/demo credentials isolated from live authorization.
9. **Abuse and cost controls.** Review Firebase App Check and request throttling for public guest flows; avoid broad high-frequency polling where a scoped listener or slower/backoff polling is appropriate. Establish usage alerts and budgets for each property project.

## Product and operational readiness

- Correct project documentation so advertised roles, features, setup, Firebase rules, and production deployment match current code.
- Provide a property onboarding checklist: project configuration, rooms/rates, payment instructions, staff invitations/roles, sandbox separation, and opening-day data check.
- Give staff clear saved/pending/failed status and actionable errors for every high-value mutation.
- Create a backup schedule, restore rehearsal, support contact and escalation path, and a short incident/data recovery runbook.
- Confirm privacy, retention, consent, receipt/invoice, and applicable Nigerian compliance expectations with qualified local advisors before public launch. The app must not claim accounting or tax certification without appropriate validation.
- Measure pilot workflow completion, booking/payment exceptions, sync failures, support incidents, and staff feedback before expanding the release scope.

## Verification strategy

- Add a maintained automated test setup (unit tests plus Firebase rules tests) because the project currently has no test script or visible test suite.
- Unit-test pure role/department decisions, valid and invalid reservation dates, interval overlap, lock expiry/state transitions, price calculation, payment idempotency, invoice/void math, local date boundaries, and retained draft queue behavior.
- Rules-test the positive and negative access matrix for super-admin/owner, auditor, hotel manager/staff, lounge manager/staff, anonymous guest, and authenticated guest. Include cross-department, cross-UID, forbidden-field, and invalid-transition attempts.
- Integration-test against Firebase emulators or isolated staging: guest order lifecycle, two simultaneous requests for the same room, payment acknowledgment retried twice, inventory deduction, notification ownership, failed writes, recovery, and backup restore.
- Browser-check the core pilot flows at mobile and desktop widths, including loading, empty, offline, retry, and permission-denied states.
- Require these release checks: type-check; lint; production static build; unit tests; rules tests; core-flow staging walkthrough; restore rehearsal; role/department review; and pilot operator sign-off.

## Release gates

### Gate A: Security and authorization

- No public path can list other guests' bookings/orders/notifications or read staff-only records.
- All live Firestore reads/writes used by the pilot pass the intended rules and fail for unauthorized roles, departments, fields, and document owners.
- Production bootstrap, configuration, and sandbox paths cannot grant unauthorized live access.

### Gate B: Booking and financial correctness

- Invalid/past dates and invalid stays are rejected.
- Concurrent booking attempts cannot create overlapping confirmed reservations for one room.
- Retry or duplicate staff actions do not create duplicate invoices, stock deductions, notifications, or audit events.
- Payment claims, staff confirmation, voids, and shift reconciliation produce correct, traceable totals.

### Gate C: Operations and recovery

- Critical operations have explicit persisted/sync status and clear retry/conflict behavior.
- Backup restoration passes in the pilot environment.
- Setup, account recovery, support, and incident runbooks are usable by the operator.

### Gate D: Pilot evidence

- The hotel completes onboarding, booking request, arrival/departure, payment recording, expense entry, and shift close using live accounts and records.
- Owner/manager signs off on the workflow; unresolved critical/high defects block the paid rollout.
- Pricing and support expectations are validated directly with pilot customers; the earlier audit's suggested prices are hypotheses, not verified market rates.

## Out of scope for this readiness pass

- Building shared multi-property SaaS tenancy.
- Adding an online payment processor or representing manual transfer verification as automatic payment.
- Expanding AI features, digital keys, or a full channel-manager/OTA integration.
- Claiming legal, tax, accounting, or certification compliance without external validation.
- Rewriting every module before the hotel pilot proves its core workflow.

## Open implementation choices for the plan

- Choose the lightest maintained unit-test and Firestore rules-test tooling compatible with the current TypeScript/Firebase versions.
- Decide whether any low-risk local draft queue is worth retaining after mapping every current queued mutation; authoritative operations must not be queued.
- Confirm which records must be migratable/exportable and the exact backup retention/restore objectives with pilot operators.
- Confirm the smallest practical monitoring and support setup per property deployment.

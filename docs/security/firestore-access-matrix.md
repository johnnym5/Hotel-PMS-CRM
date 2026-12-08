# Firestore and Storage access matrix (single-property pilot)

This matrix was derived from literal `collection(db, ...)` and `doc(db, ...)` references in `lib/db.ts`, `components/**`, `app/**`, and `hooks/**`, plus Storage references. Dynamic collection names are listed by the caller in `lib/db.ts` and must be reviewed before a new caller is added. `firestore.rules` is the enforcement source; navigation visibility is not authorization. “Pilot” means the approved hotel/guest-house pilot boundary, not every legacy screen still present in the codebase.

| Collection/path | Reads | Writes | Constraints and allowed fields | Source / release status |
|---|---|---|---|---|
| `users/{uid}` | Self get; owner/auditor get and list all; staff get/list only matching department | Owner create/update/delete; managers limited profile fields | Staff profile role/status/department cannot be self-set; first owner is privileged-console provisioned; manager only `name,phone,roster`; every non-owner/auditor users list is department-constrained | `lib/db.ts`, StaffManagement, AdminCenter; AdminCenter is legacy/default-denied for bookings; pilot-critical profile reads are department-scoped |
| `username_lookup/{username}` | Public get only; list denied | Guest self-claim; staff self-claim; manager create/update/delete | normalized username, UID/email/account type must match identity/profile | `lib/db.ts`; guest/staff auth |
| `guest_profiles/{uid}` | Authenticated guest self get; list denied | Guest create through matching username claim | only username/email; immutable after create | `lib/db.ts`; guest account recovery |
| `portal_orders/{id}` | Owning guest; same-department staff; owner/auditor by role | Guest create pending order; same-department staff resolve or update lounge prep state | Guest binds `ownerUid` to auth UID and cannot update. Staff status transition pending→paid/denied; lounge prep fields only | `lib/db.ts`, `app/portal`, PortalOrdersModule; pilot-critical |
| `notifications/{id}` | Active staff; guest only recipient=guest and matching `ownerUid` | Active staff notification; guest own guest notification | Guest update only `read`; no delete | `lib/db.ts`, portal, NotificationBell; pilot-critical |
| `rooms/{id}` | Hotel staff; public guest sees available rooms | Hotel manager creates/deletes; hotel staff limited occupancy/state fields; hotel manager updates | Guest visibility requires `status == available`; staff role scoped to hotel | `lib/db.ts`, RoomsModule, portal; pilot-critical; hotel staff query is fixed to hotel records, guests see only available hotel rooms |
| `room_booking_locks/{lockId}` | Public guest and hotel staff | Guest creates bounded pending lock; hotel staff resolves/deletes; guest may refresh expired lock | allowed fields: roomId/date/expiresAtMs/status; expiry <= 30 min | `lib/db.ts`; pilot-critical; concurrency proof belongs to booking plan |
| `portal_rate_limits/{uid}` | Guest self get | Guest self create/update within bounded window | count/window shape restricted; rules do not establish trusted per-IP throttling | `lib/db.ts`; pilot-critical, abuse plan follow-up |
| `catalog_categories/{id}` | Lounge staff; guest public lounge catalog | Lounge manager create/update/delete | department must match role; guest read only lounge | `lib/db.ts`, portal; pilot-critical for public order catalog |
| `catalog_items/{id}` | Lounge staff; guest public lounge catalog | Lounge manager create/delete; staff inventory fields only | department must match role; staff may only edit stock/availability/restock time | `lib/db.ts`, portal; pilot-critical |
| `settings/{id}` | Active staff | Owner/managers | sensitive bank/payment and property settings; nonmanagers denied | `lib/db.ts`, LoginView; pilot-critical |
| `public_settings/{id}` | Authenticated users | Owner/managers | portal public config; guests require Auth session | `lib/db.ts`, portal; pilot-critical |
| `invoices/{id}` | Same-department staff; owner/auditor per rule | Same-department staff create attributed invoice; managers void | positive amount, supported payment method, item bound, no deletion; void requires actor | `lib/db.ts`; pilot-critical |
| `expenses/{id}` | Same-department staff | Same-department staff create only | department checked; immutable after create | `lib/db.ts`; pilot-critical |
| `shift_reconciliations/{id}` | Same-department staff | Same-department staff create only | department checked; immutable after create | `lib/db.ts`; pilot-critical |
| `audit_logs/{id}` | Owner/auditor; manager same department | Same-department staff for allowlisted actions, with actor UID | immutable; action allowlist; no delete | `lib/db.ts`; pilot-critical |
| `maintenance_tickets/{id}` | Same-department staff | Same-department staff create; managers transition tickets | actor-attributed create; department fixed; resolved ticket cannot reopen | `lib/db.ts`, MaintenanceModule; pilot-critical |
| `leave_requests/{id}` | Owner/auditor/managers; owner employee | Staff self-create/update limited request fields; manager update | staffId binds request; delete denied | `lib/db.ts`, AttendanceHrModule; later pilot gate unless enabled |
| `attendance_logs/{id}` | Same-department staff | Staff self clock-in; owner of record clock-out only | staffId binds user; update only clockOut | `lib/db.ts`, AttendanceHrModule; later pilot gate unless enabled |
| `shift_tasks/{id}` | Same-department staff | Same-department staff create; manager or assignee limited update | department and assignee bound; delete denied | `lib/db.ts`, operations; pilot-adjacent |
| `guests/{id}` | Manager/auditor | Managers create/update | no guest self-service rule; collection-level access denied for guest | `lib/db.ts`, legacy Guest CRM; not launch claim until exercised |
| `hr_profiles/{id}` | Manager/auditor | Managers | HR-sensitive records; role protected | `lib/db.ts`, AttendanceHrModule; later expansion |
| `performance_reviews/{id}` | Manager/auditor | Managers create only | edits/deletes denied after create | `lib/db.ts`, AttendanceHrModule; later expansion |
| `lounge_tables/{id}` | Lounge staff | Lounge managers create/delete; lounge staff limited status fields | lounge-only department | `lib/db.ts`, LoungeTablesModule; lounge-only reads and writes are fixed to lounge records; later expansion |
| `bookings/{id}` | No matching pilot rule (default deny) | No matching pilot rule (default deny) | Legacy collection must not be used by a paid pilot; migrate/retire legacy direct-client components | legacy ClientPortal, GuestProfile, ReportsDashboard; blocked |
| `userSettings/{uid}` | No matching rule (default deny) | No matching rule (default deny) | legacy client settings path; migrate to scoped settings or remove caller | `components/Settings.tsx`; blocked |
| `logbook/{id}` | No matching rule (default deny) | No matching rule (default deny) | legacy direct-client shift log; migrate to audit/reconciliation model | `components/ShiftLogbook.tsx`; blocked |
| Storage `expense-receipts/{department}/{fileName}` | Same-department active staff; owner/auditor | Same-department staff and owner upload under 5 MiB with JPEG/PNG/WebP; all updates/deletes denied | Storage rule resolves Firestore `users/{uid}` profile and checks active role/department | `lib/db.ts` `saveExpense`; rules test only unauthenticated deny currently; positive rule-runtime validation still required |
| Any other Firestore path | Denied | Denied | catch-all explicit deny | `firestore.rules` |
| Any other Storage path | Denied | Denied | no matching allow rule | `storage.rules` |

## Query compatibility and known gaps

- Firestore rules are not filters: list queries must constrain `department` for department-scoped reads and guests must constrain `ownerUid` to their UID. Tests cover those positive/negative query shapes.
- Existing legacy direct-client `bookings`, `userSettings`, and `logbook` callers have no matching rules and therefore fail closed. Do not weaken the default deny to make them work; remove/migrate them before advertising those screens.
- Storage Emulator reports “no Storage ruleset currently loaded” under the local Java 25 runtime even while its unauthenticated denial test passes. That denial alone does not prove the configured rules are loaded. A positive staff-upload test is still a release prerequisite; use a supported Java runtime or staging validation.
- User directory list/get access is department-scoped for non-owner/auditor staff; tests cover hotel profiles against lounge profile lookup and list queries.
- This matrix is a source inventory, not a certification of every high-risk mutation. Booking concurrency, payment idempotency, restore rehearsal, and full pilot operator sign-off remain separate release gates.

# Operations Dashboard and Analytics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Daily Snapshot with a concise, role-aware operations dashboard and add filterable analytics for hotel and lounge operations.

**Architecture:** Add a department-scoped dashboard data fetcher and pure typed aggregation helpers, then present those through separate home and analytics components. Reuse existing module navigation, Firebase client reads, attendance mutation, and Recharts; keep all aggregation in the browser and the app statically exportable.

**Tech Stack:** Next.js 15 static export, React 19, TypeScript, Firebase client SDK, Recharts, Tailwind CSS, existing role-based access control.

**Spec:** `docs/superpowers/specs/2026-12-08-operations-dashboard-analytics-design.md`

## Global Constraints

- Use existing Firebase client reads and static Next.js architecture; do not add Cloud Functions or require a server runtime.
- Every dashboard and analytics view follows the signed-in user's existing role and department permissions.
- Apply role and department filtering before aggregation; do not fetch or expose unauthorized data through a chart, tooltip, comparison, or metric.
- Use `Africa/Lagos` for all reporting date and hour boundaries.
- Keep operational modules as the editors for operational data; dashboard cards navigate to those modules.
- Preserve existing workspace changes; only edit the files listed by each task and do not revert unrelated user changes.

## Review Focus

- **Role/department leakage:** staff or department managers could see cross-department data. Task 1 must check allowed department scope before every source query; Task 3 must verify Analytics visibility follows `getNavItems`; Task 6 must inspect the source queries and UI as staff, manager, auditor, and super-admin.
- **Property-local time boundaries:** device timezone differences could shift revenue into another day/week/month or busy-hour bucket. Task 2 must check Africa/Lagos midnight, Monday week boundary, and month boundary against UTC instants.
- **Payment correctness:** voided invoices and unpaid balances could inflate sales, or split payments could be counted twice. Task 2 must check voided, part-paid, legacy-paid, and split invoices using `paymentBreakdown` when present; unallocated split amounts must remain explicitly unallocated.
- **Incomplete shift attribution:** missing creator IDs or attendance intervals could be guessed into a shift. Task 2 must preserve an unattributed bucket unless creator and timestamp match an attendance interval.
- **Incomplete stock records:** missing stock quantities, prices, or thresholds could create misleading inventory totals or low-stock warnings. Task 2 must omit incomplete values from estimates and apply only configured thresholds.

## File Map

- `lib/types.ts` — shared dashboard source/result types and `analytics` navigation identifier.
- `lib/db.ts` — role-scoped dashboard source reads and shared premises-aware attendance toggle.
- `lib/dashboardAnalytics.ts` — pure date-range, department-filtering, and analytics aggregation helpers.
- `hooks/useDashboardData.ts` — shared initial load, 30-second refresh, manual refresh, partial-source error, and last-success timestamp state.
- `lib/rbac.ts` — expose Analytics only in modes and roles that can access the underlying reports.
- `components/shell/AppShell.tsx` — analytics icon/label through the existing navigation system.
- `components/dashboard/DailySnapshot.tsx` — keep existing module routing and dispatch the `dashboard` and `analytics` views to dedicated components.
- `components/dashboard/OperationsDashboard.tsx` — concise home overview, task/notes follow-up, and current-user shift control.
- `components/dashboard/AnalyticsDashboard.tsx` — period and department filters, KPI comparisons, charts, empty/error states.
- `components/people/AttendanceHrModule.tsx` — call the shared premises-aware clock toggle so home and Attendance use the same behavior.
- `hooks/useDashboardData.ts` exports `useDashboardData(isSandbox: boolean, mode: OperationalMode): { data: DashboardSourceData; errors: Partial<Record<DashboardSourceKey, string>>; loading: boolean; refreshing: boolean; fetchedAt: string | null; refresh: () => Promise<void> }`.

## Task 1: Add scoped dashboard source data

**Files:**
- Modify: `lib/types.ts`
- Modify: `lib/db.ts`

**Interfaces:**
- Produce `DashboardSourceData` with `rooms: Room[]`, `tables: LoungeTable[]`, `invoices: Invoice[]`, `tickets: MaintenanceTicket[]`, `attendance: AttendanceLog[]`, `tasks: ShiftTask[]`, `catalog: CatalogItem[]`, and `portalOrders: PortalOrder[]`.
- Produce `DashboardSourceKey` as the union of those eight collection keys and `DashboardLoadResult` with `data: DashboardSourceData`, `errors: Partial<Record<DashboardSourceKey, string>>`, and `fetchedAt: string`.
- Export `fetchDashboardData(isSandbox: boolean, mode: OperationalMode): Promise<DashboardLoadResult>`.
- Export `toggleAttendanceWithPremisesCheck(user: StaffUser, isSandbox: boolean): Promise<void>`; on clock-in, apply the same `allowedPremisesIp` check as Attendance & Tasks before calling `toggleAttendance`; on clock-out, do not require the IP check.

- [ ] **Step 1: Define shared source and result types** in `lib/types.ts` and ensure they reuse existing entity types.
- [ ] **Step 2: Implement sandbox reads** from the existing local collections and return empty source-specific errors with a timestamp.
- [ ] **Step 3: Implement live reads** by resolving the authenticated staff scope, deriving the query departments from both that scope and `mode`, then querying only those departments for each source. Use independently settled reads so one failing collection does not discard successful sources; never read unrelated users, HR profiles, or guests for dashboard data.
- [ ] **Step 4: Add the shared premises-aware clock toggle** and preserve existing sandbox/Firestore attendance persistence.
- [ ] **Step 5: Inspect Firestore rules** for every queried collection and confirm each query matches existing read permissions; do not loosen rules for dashboard convenience.

## Task 2: Build typed analytics selectors

**Files:**
- Create: `lib/dashboardAnalytics.ts`

**Interfaces:**
- Export `getPropertyDateRange(kind: 'day' | 'week' | 'month', anchor: Date): { startMs: number; endMs: number; label: string }`, with a half-open interval `[startMs, endMs)` in `Africa/Lagos`.
- Export `buildOperationsSummary(data: DashboardSourceData, mode: OperationalMode, currentUserId: string, now: Date): OperationsSummary`.
- Export `buildDashboardAnalytics(data: DashboardSourceData, mode: OperationalMode, range: { startMs: number; endMs: number }, previousRange: { startMs: number; endMs: number }): DashboardAnalytics`.
- `OperationsSummary` has `salesToday`, `transactionCountToday`, `pendingOrderCount`, `occupiedRooms`, `totalRooms`, `occupiedTables`, `totalTables`, `onDutyCount`, `currentUserClockedIn`, `relevantTasks: ShiftTask[]`, and `openTicketCount`/`criticalTicketCount`.
- `DashboardAnalytics` has `sales: { current, previous, changePercent, transactionCount, averageTransaction }`; `revenueTrend: { periodKey, label, amount }[]`; `paymentMethods: { method, amount }[]` plus `unallocatedSplitAmount`; `bestSellers: { itemId, name, quantity, amount }[]`; `hourlyVolume: { hour, label, count }[]`; `shiftRevenue: { attendanceId, staffName, clockIn, clockOut, amount, transactionCount }[]` plus `unattributedShiftRevenue`; `inventory: { estimatedValue, valuedItemCount, lowStockItems }`; and `maintenance: { openCount, criticalCount, urgentCount, statusCounts }`.

- [ ] **Step 1: Implement `getPropertyDateRange`** using `Intl.DateTimeFormat`/UTC arithmetic for Africa/Lagos day, Monday-start week, and calendar month boundaries; include a label for the selected period.
- [ ] **Step 2: Implement invoice inclusion and sales helpers**: exclude `status === 'voided'`; use `amountPaid` when set, otherwise `amount`; for split-payment breakdown use the recorded components and keep missing components unallocated rather than duplicating the total.
- [ ] **Step 3: Implement current operations summary** with department filtering before calculation, today’s sales, pending portal orders, room/table occupancy, staff on duty/current user shift, relevant tasks, and unresolved maintenance.
- [ ] **Step 4: Implement period analytics** for trend, payment method, top items, local-hour transaction counts, attendance-interval shift attribution, stock estimate/threshold, and maintenance priorities.
- [ ] **Step 5: Validate with hand-checkable fixtures** covering the five Review Focus cases and assert every aggregate remains inside the requested department scope.

## Task 3: Wire role-aware navigation

**Files:**
- Modify: `lib/types.ts`
- Modify: `lib/rbac.ts`
- Modify: `components/shell/AppShell.tsx`
- Modify: `components/dashboard/DailySnapshot.tsx`

- [ ] **Step 1: Add `analytics` to `NavId`** and add the Analytics & Reports item using the same allowed operational modes as the dashboard.
- [ ] **Step 2: Map the Analytics navigation item to a suitable `lucide-react` chart icon** in `AppShell`.
- [ ] **Step 3: Route `activeNav === 'analytics'` to `AnalyticsDashboard`** and keep existing module routing intact.
- [ ] **Step 4: Confirm role-based navigation**: hotel staff/managers only see hotel mode data; lounge staff/managers only see lounge mode data; combined access remains limited to existing authorized roles; auditor has read-only access and receives no mutating controls.

## Task 4: Implement the operations home dashboard

**Files:**
- Create: `components/dashboard/OperationsDashboard.tsx`
- Create: `hooks/useDashboardData.ts`
- Modify: `components/dashboard/DailySnapshot.tsx`
- Modify: `components/people/AttendanceHrModule.tsx`

- [ ] **Step 1: Replace the dashboard branch in `DailySnapshot`** with `OperationsDashboard`; retain the room, lounge, finance, attendance, maintenance, order, and settings routes.
- [ ] **Step 2: Implement `useDashboardData(isSandbox, activeMode)`** for initial load, 30-second refresh, manual refresh, per-source errors, and last-success time; preserve last good records when a source fails.
- [ ] **Step 3: Load and refresh source data** through the shared hook.
- [ ] **Step 4: Render the concise operational layout**: property date/time, last refresh, clickable today-sales, pending-order, occupancy, on-duty/current-shift, and maintenance tiles, plus a short task/notes list. Route each tile to its owning module via `setActiveNav`.
- [ ] **Step 5: Add current-user clock-in/out action** through `toggleAttendanceWithPremisesCheck`; share this helper with `AttendanceHrModule`, disable while saving, and show a readable inline error if the premises check or save fails.
- [ ] **Step 6: Apply read-only behavior and role scopes** so auditors see the same permitted summaries without the clock mutation and staff see no other department’s records.

## Task 5: Implement Analytics & Reports

**Files:**
- Create: `components/dashboard/AnalyticsDashboard.tsx`

- [ ] **Step 1: Add day/week/month selection and previous/next controls**; derive current and previous range boundaries through `getPropertyDateRange` and keep the active operational mode as the department scope.
- [ ] **Step 2: Render top KPIs** for collected sales, transaction count, average transaction, and prior-period change; make trend direction understandable without color alone.
- [ ] **Step 3: Render responsive Recharts panels** for revenue trend, payment method, best sellers, transaction volume by hour, matched shift revenue/unattributed amount, and inventory estimate/low stock; include titles, units, tooltips, and text equivalents.
- [ ] **Step 4: Render maintenance priority/status summary** with a link to the Maintenance module.
- [ ] **Step 5: Add stable loading skeletons, per-source errors, and no-data states**; keep unaffected reports usable when a source query fails.
- [ ] **Step 6: Check keyboard operation and small-screen layout** for filters, period navigation, linked cards, and chart panels.

## Task 6: Verify and finish

**Files:**
- Modify only files listed above; no Cloud Function or server deployment artifacts.

- [ ] **Step 1: Run `npm run build`** and confirm static routes export successfully.
- [ ] **Step 2: Exercise role and department cases** in sandbox and review live fetch query constraints against the role’s existing Firestore access.
- [ ] **Step 3: Check all five Review Focus fixtures** and ensure empty/missing records do not produce invented amounts or attribution.
- [ ] **Step 4: Review dashboard and analytics at desktop, tablet, and mobile widths** for overflow, clipping, legible charts, and usable keyboard focus.
- [ ] **Step 5: Inspect the final diff** to ensure unrelated workspace changes are untouched and no Cloud Function artifacts were introduced.
- [ ] **Step 6: Commit only the dashboard implementation files** with a focused feature commit.

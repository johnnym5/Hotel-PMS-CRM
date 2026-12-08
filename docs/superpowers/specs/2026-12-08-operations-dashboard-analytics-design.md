# Operations Dashboard and Analytics Design

**Status:** Approved in chat; written spec awaiting user review  
**Date:** 2026-12-08

## Goal

Replace the current sparse Daily Snapshot with a concise, interactive home dashboard, and add an Analytics page that helps hotel and lounge staff understand revenue, demand, products, inventory, staffing, and maintenance. Both views must use the existing static Next.js and Firebase client architecture. Do not add Cloud Functions or require a server runtime.

## Users and success criteria

- Front desk and lounge staff can quickly see today’s operational priorities and reach the relevant module from a dashboard card.
- Managers and administrators can review daily, weekly, and monthly trends, with hotel/lounge scope following the current operational mode and role permissions.
- Staff, managers, administrators, and auditors each see only the departments, records, metrics, and actions allowed by their existing role. A dashboard or Analytics view must never broaden access that the user does not have in its source module.
- Charts and totals reflect persisted application records and update in place on refresh; they do not require a full page reload.
- Missing or insufficient source data is identified clearly instead of being presented as a fabricated result.
- The home dashboard remains a quick overview. Deeper comparisons and rankings belong on Analytics.

## Navigation and page structure

### Home dashboard (Daily Snapshot)

Retain the existing Dashboard navigation item and replace its current summary with an operations overview:

- Date, current property time (`Africa/Lagos`), active department scope, and a visible last-updated/refresh affordance.
- A small set of clickable KPI tiles: sales today, incoming orders, room occupancy, occupied lounge tables (when in scope), staff on duty / current user's shift state, and unresolved maintenance issues.
- A short operational follow-up area for recent shift notes/tasks and urgent issues, with links into the module that owns each record.
- A current-user shift control showing clock-in status and offering the same clock-in/out action as Attendance & Tasks, including the existing premises-IP check.
- Optional compact revenue or sales-by-hour sparkline only if it adds useful context without crowding the overview.
- Tile clicks switch to the existing module through `setActiveNav`; they do not duplicate module workflows.

### Analytics page

Add an Analytics & Reports navigation item with:

- A date-range control for day, week, and month, plus previous/next period navigation and a clear selected range.
- Department scope consistent with current mode and access; no data outside the user's authorized department.
- The Analytics navigation item and each report section follow role-based access. Hidden or inaccessible source data must not be fetched, aggregated, or exposed through totals, chart tooltips, comparisons, or exports.
- A compact top line of sales, transaction count, average transaction value, and comparison with the immediately preceding equivalent period.
- Responsive charts for revenue trend, revenue by payment method, top-selling items, transaction volume by hour, revenue by staff shift, and inventory value/low stock.
- A maintenance summary for open faults and their priority/status, with a link to Maintenance.
- Empty states that explain which source records are needed for a given chart.

## Metrics and source-of-truth rules

- **Collected sales:** sum `amountPaid` when present; otherwise use `amount`. Exclude voided invoices. Pending portal orders are not income. Part-paid invoices contribute only the amount actually paid.
- **Period boundaries:** use the property time zone (`Africa/Lagos`) for day, Monday-start week, and calendar month. Convert date boundaries consistently before filtering ISO timestamps so staff device timezone settings cannot shift reported totals.
- **Prior-period comparison:** compare the selected range with the immediately preceding range of the same duration; show the value and direction, not color alone.
- **Best sellers:** aggregate invoice line-item quantity, sales, and item identity. Use catalog ID when present and a normalized item name otherwise. Exclude voided invoices.
- **Busiest hours:** count recorded invoice/order timestamps by local hour. Label this as transaction volume, not occupancy, unless a reliable occupancy event source is added.
- **Sales by staff shift:** attribute an invoice to an attendance interval only when its creator matches the staff ID and its timestamp falls between that staff member's clock-in and clock-out (or the current time for an open shift). Unmatched transactions are reported as unattributed; do not infer shift labels from arbitrary clock ranges.
- **Inventory value:** sum `stockQty * current catalog price` only for items with a numeric stock count and price. Label it as an estimated value at current selling price, not accounting cost. Show low-stock items using their configured threshold.
- **Maintenance:** derive open counts and critical/urgent breakdown from unresolved tickets and link to the maintenance module.
- **Occupancy and incoming orders:** use current room/table states and pending portal orders, with department filtering applied.

## Data flow and implementation boundary

- Extend the existing client-side data access layer to provide the records needed by the home dashboard and analytics, reusing its current sandbox/local-storage and Firestore code paths where possible. Include shift tasks/notes, attendance, and current-user attendance mutation for the home dashboard.
- Keep aggregation in typed client-side selectors/helpers so time range and department filters do not issue a query for every chart.
- Respect the existing staff-scope checks and Firestore rules. Any additional reads must be allowed for the same roles that can already view the relevant source module.
- Apply role and department filtering before aggregation, not only in the UI. Staff dashboards must not reveal cross-department sales, inventory, staff activity, or maintenance details. Read-only roles may inspect only the data their current permissions allow and receive no mutation controls.
- Refresh individual dashboard data on an interval (target 30 seconds) and offer manual refresh. Show the last successful refresh; surface fetch errors while preserving the last good view.
- Do not add Cloud Functions, Cloud Run, or a non-static Next.js server dependency.
- Keep existing operational modules as the sole editors for their records. Dashboard cards only navigate to them.

## Interaction and visual direction

- Keep the existing product visual language: dark navy surfaces, slate borders, clear status colors, and restrained accent colors.
- Use a responsive card grid on the home dashboard and clear chart groupings on Analytics. Limit the home view to the most actionable items; make Analytics denser but filterable.
- Use a line/area chart for revenue trends, horizontal bars for top products, and a bar chart for hourly/shift comparisons. Use direct labels, axes with units, and tooltips for exact values.
- All cards that navigate are keyboard-operable links/buttons with visible focus. Chart summaries must have readable text equivalents; color alone must not encode status.
- On small screens, stack KPI tiles and charts without horizontal overflow. Avoid rapidly announcing changing figures to assistive technology.

## Error, loading, and empty states

- Keep chart and KPI layout stable with skeletons while first loading.
- If one data source fails, show an error for the affected section and keep other sections usable.
- If historical records are missing, explain that the analysis is based on recorded invoices, attendance intervals, catalog stock, or maintenance tickets.
- If a filter produces no records, show a clear empty state and preserve the filter controls.

## Scope boundaries

Included: upgraded home dashboard; Analytics navigation and page; date/department filtering; client-side summaries and charts; clickable links into existing modules; responsive and accessible states.

Not included: Cloud Functions or other backend services; changing accounting policy; stock cost valuation (the system has selling price, not cost); staffing schedules or inferred shift definitions; new operational workflows; exporting or emailing reports; modifying historical records.

## Verification

- Type-check and run the production static build.
- Review calculations against small hand-checkable examples for period boundaries, voided/part-paid invoices, top-item aggregation, local-hour bucketing, shift interval matching, and stock value.
- Exercise sandbox and Firestore data paths, department scoping, empty/error states, and all dashboard navigation links.
- Review at desktop, tablet, and mobile widths; confirm chart labels and keyboard navigation remain usable.
- Confirm the build remains statically exportable and the change introduces no Cloud Function deployment artifact.

## Open implementation detail

The exact existing chart dependency and the most suitable reusable data-access calls will be confirmed during planning. Prefer the installed chart package if it supports the needed responsive, accessible output; avoid adding a dependency unless the current one cannot meet the design.

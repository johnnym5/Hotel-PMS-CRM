# Functional Operations Settings Design

## Goal

Make each existing system setting produce its advertised effect, then expand the settings screen with a small set of useful controls for hotel and lounge operations. Settings must have clear ownership, persistence feedback, and a visible effect in the modules they control.

## Constraints

- Keep the application deployable as a static Firebase Hosting site.
- Do not introduce Cloud Functions or another server runtime.
- Keep existing role boundaries: managers can configure operational settings; super admins retain account and role administration.
- Preserve existing records and apply defaults to legacy settings and invoices without rewriting historical data.
- Expose only intentionally public property/portal fields to guest clients. Bank settings and staff policy remain staff-only.

## Existing Settings To Wire

1. **Service charge:** Include the configured percentage in new staff-recorded sale totals, show its amount as a separate line on the receipt, and validate the calculation when saving. VAT remains separately itemized. Existing invoices are not recalculated.
2. **Receipt footer:** Render the configured footer on staff-generated printed receipts. Fall back to the existing See2Ru thank-you message when older settings do not contain a footer.
3. **Clock-out handover:** When enabled, staff must submit a non-empty handover note before clocking out. Store the note with that attendance shift. When disabled, clock-out remains one action.
4. **Guest portal enabled:** When disabled, keep sign-in and history available but block new hotel/lounge submissions and show the configured closure message.
5. **Custom invoice items:** Enforce `allowCustomItemsForStaff` in the sales form. Managers may continue to use custom lines for legitimate adjustments; staff see the custom item form only when enabled.
6. **Transfer instructions:** Make the existing `instructions` value editable and show it beside public transfer details during checkout.
7. **Property name and support phone:** Display the configured property identity and support contact in the guest portal. Keep the public settings projection allowlisted.
8. **Consistent saves:** Show saving, saved, and failure states. A failed write must not display a success state. Preserve the current edit values so the user can correct or retry.

## New Settings

### Inventory

- Keep the existing per-item `lowStockThreshold` editor and low-stock dashboard reporting; align both views so they use the same threshold rules.
- Add a configurable default low-stock threshold for newly created catalog items, with a default of 5 units.
- A per-item threshold overrides the default. Existing and new items without an explicit threshold use the configured default consistently in Inventory and dashboard analytics.
- Mark an item low stock when on-hand quantity is at or below its effective threshold. Keep out-of-stock status distinct while still counting it as a stock alert.
- Low-stock alerts remain in-app and data-derived; they do not depend on background jobs or push delivery.

### Hotel booking times

- Configure property check-in time, check-out time, and same-day booking cut-off in `Africa/Lagos` local time.
- Use the configured check-in time as the staff check-in default and show check-in/check-out times in guest booking details.
- Reject new same-day guest bookings after the configured cut-off in the guest UI. Existing bookings remain unchanged. Because the site must remain static and no trusted server is in scope, this time-of-day check is a client workflow rule and is not tamper-proof against direct Firestore API use; Firestore rules still enforce sign-in, data ownership, and field/amount constraints.
- Defaults: check-in 14:00, check-out 11:00, same-day cut-off 18:00.

### Guest portal help and closure

- Configure short guest help text and a closure/maintenance message.
- Publish only these values plus enabled state, property name, support phone, booking times, and transfer details in `public_settings/portal`.
- When portal access is off, the closure message replaces ordering/booking actions; guests can still view their account history.

## Data And Authorization

- Continue using the existing `settings/bank` document as the private canonical settings record and `public_settings/portal` as an explicit public projection.
- Extend `BankSettings` and catalog/invoice/attendance types with version-tolerant optional fields. Normalize defaults when loading old documents.
- Keep all reads/writes through the existing Firestore client and enforce staff roles with current rules. Update rules only where necessary to validate newly introduced fields and invoice total arithmetic.
- Firestore rules provide authorization and basic value constraints. Client-side UI is convenience, not a trusted security boundary. No secret configuration is sent to guest clients.
- Firestore rules also prevent creation of new guest orders when the public portal is disabled. The hotel booking time-of-day cut-off is clearly identified as client-only under the static-hosting constraint.
- Maintain local sandbox behavior for settings and inventory controls.

## User Experience

- Retain the existing tabs and visual hierarchy.
- Use labeled inputs and help text that explain exactly where a setting takes effect.
- Group operational settings by Finance & Tax, Inventory, Staff & Clock-In, User Roles, and Property & Portal.
- Make destructive or access-affecting actions explicit, and show the actual configured value/state in each module (for example, item low-stock status and receipt breakdown).
- Keep the guest portal useful when public ordering is disabled: show the closure notice, help/support details, and account history.

## Error Handling And Compatibility

- Load canonical settings with safe defaults; surface a clear load error if the canonical read fails instead of silently implying a value was persisted.
- Public settings are updated in the same Firestore batch as private settings so the portal projection cannot partially lag after a successful save.
- On write failure, leave the editor usable and display an actionable error. Do not roll back a setting in the UI without telling the user.
- Old invoices display their saved amounts and omit service charge rows when no service-charge amount was recorded.
- Explicit per-item low-stock thresholds remain unchanged when the default changes; items without an explicit threshold use the new default consistently.

## Validation

- Run the production static build and inspect the changed paths for role gating, Firestore query/write compatibility, and legacy defaults.
- Do not alter deployed Firebase data as part of implementation. Deployment will remain a separate explicit action.
- Manual acceptance paths: configure and save each setting; record a sale and verify totals and receipt; clock out with/without a note under both policy states; disable portal and verify history remains reachable while ordering is blocked; update reorder levels and verify low-stock UI; check manager/staff visibility and settings write permissions.

## Out Of Scope

- Cloud Functions, background schedulers, or server-only mail/push delivery.
- Recalculating historical invoices or changing existing bookings.
- A custom role-permission matrix or a wholesale separation into hotel and lounge settings documents.
- Changing Firebase project configuration or deploying production rules/data.

# Commercial Security and Test Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Establish tested role/department access, guest privacy, safe first-owner provisioning, and per-property Firebase configuration for a single-property paid pilot.

**Architecture:** Keep the static Next.js app and browser Firebase SDK. Add unit and Firestore rules tests, inventory the existing UI data access against rules, then tighten rules and runtime configuration before the booking or finance plans build on them.

**Tech Stack:** Next.js 15, React 19, TypeScript, Firebase JS SDK 10, Firestore rules, Vitest, `@firebase/rules-unit-testing`, Firebase Emulator Suite.

**Spec:** `docs/superpowers/specs/2026-12-08-commercial-readiness-design.md`

## Global Constraints

- Keep the static Next.js and Firebase architecture for the pilot.
- Use one Firebase project and deployment per pilot property.
- Server-side rules remain authoritative; UI hiding is not authorization.
- Guests may read or update only records bound to their authenticated UID and only allowed fields.
- Keep sandbox/demo credentials isolated from live authorization.
- Do not create a shared multi-property tenant model in this readiness pass.
- Preserve unrelated workspace changes; stage and commit only files owned by the active task.

## Review Focus

- Cross-guest order or notification access: rules tests prove owner-only access for matching and nonmatching UIDs.
- Department query leakage: rules tests prove a hotel role cannot read lounge records and vice versa.
- Missing Firestore rule query constraints: tests execute real list/get access patterns from each source module.
- Bootstrap escalation: tests prove ordinary users cannot create or promote themselves to staff or owner.
- Missing or stale Firebase configuration: runtime shows a setup error and never silently connects a production build to the developer project.

---

### Task 1: Add unit and Firestore rules test infrastructure

**Files:**
- Modify: `package.json`
- Modify: `firebase.json`
- Create: `vitest.config.mts`
- Create: `tests/rules/firestore.rules.test.ts`
- Create: `tests/rules/storage.rules.test.ts`
- Create: `tests/rules/helpers.ts`
- Create: `tests/unit/rbac.test.ts`
- Create: `playwright.config.ts`
- Create: `tests/e2e/pilot-smoke.spec.ts`

**Interfaces:**
- Produce scripts `test`, `test:unit`, `test:rules`, `test:integration`, and `test:e2e`.
- `tests/rules/helpers.ts` exports emulator setup/teardown and authenticated contexts for `super_admin`, `auditor`, `hotel_manager`, `hotel_staff`, `lounge_manager`, `lounge_staff`, and guest UIDs.

- [ ] **Step 1: Add failing baseline RBAC tests** for permitted modes, visible navigation, and read-only auditor capabilities using current `lib/rbac.ts` exports.
- [ ] **Step 2: Add Vitest configuration and scripts** in `vitest.config.mts` compatible with the current TypeScript/Next versions; run `npm run test:unit` and confirm the new baseline tests report their expected outcomes.
- [ ] **Step 3: Configure the Auth, Firestore, and Storage emulators** in `firebase.json` and install `@firebase/rules-unit-testing` plus a compatible Firebase CLI development dependency.
- [ ] **Step 4: Add rule-test helpers** that load `firestore.rules` and seed users/documents with rules disabled only in test setup.
- [ ] **Step 5: Add a rules test proving the default deny rule denies an unmodeled collection** and `npm run test:rules` starts/stops the emulator successfully.
- [ ] **Step 6: Configure a Playwright smoke test** to start the app against local emulator config and verify the public routes load without console errors; add `test:e2e`.
- [ ] **Step 7: Add `test:integration`** using `firebase emulators:exec` for emulator-backed workflow tests and confirm both emulator scripts exit nonzero on a deliberate failing assertion.
- [ ] **Step 8: Run unit/rules smoke suites** and confirm only intended test foundation files changed.
- [ ] **Step 9: Commit** test configuration, package files, emulator config, and smoke tests with `test: establish Firebase rules test foundation`.

### Task 2: Inventory data access and pin the permission matrix

**Files:**
- Create: `docs/security/firestore-access-matrix.md`
- Modify: `tests/rules/firestore.rules.test.ts`
- Modify: `tests/rules/storage.rules.test.ts`
- Review: `firestore.rules`, `storage.rules`, `lib/db.ts`, `components/**`, `app/**`

**Interfaces:**
- The matrix records collection, read/list roles, write roles, department/owner constraints, writable fields, and source module for every Firestore and Storage path the pilot uses.

- [ ] **Step 1: Enumerate every collection and Storage path** referenced by `lib/db.ts`, components, hooks, and portal pages; add a matrix row for each path.
- [ ] **Step 2: Add a failing positive/negative rules test per matrix row** for owner, auditor, hotel manager/staff, lounge manager/staff, anonymous guest, and authenticated guest where applicable.
- [ ] **Step 3: Add tests for forbidden fields and transitions** including guest changing `ownerUid`/amount/status, staff changing another department, and nonmanagers editing protected settings.
- [ ] **Step 4: Reconcile existing queries with Firestore rules**; change either query scope or rule design so each authorized list query is provably compatible.
- [ ] **Step 5: Run `npm run test:rules`** and require every allowed operation to pass and every forbidden operation to fail before changing production rules.
- [ ] **Step 6: Commit** `docs/security/firestore-access-matrix.md` and the focused rules tests with `docs: map Firestore access boundaries`.

### Task 3: Correct guest order and notification privacy

**Files:**
- Modify: `lib/db.ts`
- Modify: `firestore.rules`
- Modify: `components/portal/PortalOrdersModule.tsx`
- Modify: `app/portal/page.tsx`
- Modify: `tests/rules/firestore.rules.test.ts`

**Interfaces:**
- `fetchPortalOrders(isSandbox: boolean): Promise<PortalOrder[]>` returns the authenticated guest's own orders or only the staff-visible orders allowed by the role/department matrix.
- `fetchNotifications(recipient: 'guest' | 'staff', isSandbox: boolean): Promise<AppNotification[]>` scopes guest queries by `ownerUid` and staff reads to staff notifications.
- `pushNotification(notification: AppNotification, isSandbox: boolean): Promise<void>` validates owner/recipient rules before persistence.

- [ ] **Step 1: Add failing rules tests** proving a guest can get/list their own order and notification, cannot read another UID's records, and cannot read staff records.
- [ ] **Step 2: Add failing adapter tests** for anonymous guest, Google/email guest, department staff, auditor, and missing auth states; assert the guest path never lists all orders.
- [ ] **Step 3: Implement owner-scoped guest queries** and align notification create/read/update rules with the stored owner UID and recipient.
- [ ] **Step 4: Correct the portal's initial loading/polling path** to use the scoped adapter after auth restoration and expose a readable permission/error state instead of silently dropping history.
- [ ] **Step 5: Run unit and rules tests** and verify positive and cross-UID denial cases.
- [ ] **Step 6: Commit** the guest adapter, portal, rules, and tests with `fix: scope guest orders and notifications`.

### Task 4: Make staff bootstrap and configuration safe per property

**Files:**
- Modify: `context/OperationsContext.tsx`
- Modify: `components/auth/LoginView.tsx`
- Modify: `lib/firebase.ts`
- Modify: `firestore.rules`
- Modify: `.gitignore`
- Create: `.env.example`
- Create: `docs/operations/property-provisioning.md`
- Modify: `tests/rules/firestore.rules.test.ts`

**Interfaces:**
- `lib/firebase.ts` exports a configuration status used by the app to distinguish configured Firebase from missing/malformed environment settings.
- Property setup requires explicit `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, and `NEXT_PUBLIC_FIREBASE_APP_ID`.

- [ ] **Step 1: Add failing runtime/config tests** showing empty config does not initialize a connection to the SEE2RU developer project and instead yields an actionable setup state.
- [ ] **Step 2: Add failing provisioning rules tests** proving self-created users cannot set staff roles, departments, active status, or super-admin status.
- [ ] **Step 3: Implement explicit Firebase config validation** while preserving static prerender/build behavior when deployment configuration is supplied at build time.
- [ ] **Step 4: Replace the fixed production UID elevation path** with a documented auditable first-owner process that does not let an unprivileged signed-in user create or promote a staff profile.
- [ ] **Step 5: Document per-property Firebase project aliases, Auth providers, rules deployment, first-owner provisioning, required public config, and sandbox separation.**
- [ ] **Step 6: Ensure `.env.example` contains names/placeholders only and sensitive local project files remain ignored.**
- [ ] **Step 7: Run rules/unit tests and a production static build with an isolated staging configuration.**
- [ ] **Step 8: Commit** only the configuration, provisioning documentation, rules, auth, and tests with `fix: require explicit property Firebase setup`.

### Task 5: Add guest-flow abuse and project-cost safeguards

**Files:**
- Modify: `lib/firebase.ts`
- Modify: `app/portal/page.tsx`
- Modify: `firestore.rules`
- Modify: `docs/operations/property-provisioning.md`
- Modify: `tests/rules/firestore.rules.test.ts`

**Interfaces:**
- A documented App Check configuration supports staging/emulator testing and production enforcement per property project.
- Guest refresh uses a scoped realtime listener or backoff polling with a documented maximum interval and cleanup behavior.

- [ ] **Step 1: Add tests for rate-limit boundary cases** including the first request, maximum allowed requests, expired window, and attempts to inflate/reset client-controlled counters.
- [ ] **Step 2: Implement the least-privilege App Check client setup** and document the corresponding Firebase console enforcement switch; do not enable production enforcement until the property's registered domains are configured.
- [ ] **Step 3: Replace broad rapid polling** for guest-owned orders/notifications with owner-scoped listeners or bounded backoff polling; verify subscriptions stop on unmount/sign-out.
- [ ] **Step 4: Document per-project Firebase budget alerts, usage review, and public portal abuse response.**
- [ ] **Step 5: Run rules tests, unit tests, and static build.**
- [ ] **Step 6: Commit** App Check, scoped refresh, and project cost controls with `feat: add guest portal abuse safeguards`.

### Task 6: Foundation review

- [ ] Run `npm run test:unit`, `npm run test:rules`, the repository lint command, `npx tsc --noEmit`, and `npm run build`.
- [ ] Review the matrix against every pilot source query and mutation; resolve each unexplained rule denial and every overly broad allow.
- [ ] Confirm no unrelated working-tree changes were staged; commit only files from this plan.

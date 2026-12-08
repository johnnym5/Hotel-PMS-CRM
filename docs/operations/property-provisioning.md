# Pilot property provisioning

Each paid pilot property gets a separate Firebase project and static hosting deployment. This avoids presenting the current single-property Firestore rules as shared-tenant isolation. Do not reuse SEE2RU development credentials or copy production records into Sandbox Mode.

## Configure the property project

1. Create a Firebase project owned by the hotel/property organization. Keep at least two trusted project administrators under the customer's control.
2. Register a Web App and enable the required Authentication providers: Email/Password and Anonymous for guest checkout; enable Google only if the operator has configured OAuth consent and authorized domains. Configure the property's production and staging domains in Firebase Authentication.
3. Copy `.env.example` to `.env.local` for local work and enter values from this property's Firebase Web App settings. Static deployments embed `NEXT_PUBLIC_*` values at build time, so provide the values to the build environment before running `npm run build`. Never use this example file for real credentials.
4. In App Check, register the property's production/staging web domains with reCAPTCHA v3 and place the property's site key in `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY`. Local emulator builds skip App Check. In staging, first monitor requests and resolve legitimate-client failures; enable enforcement per property only after staff and guest flows pass. Do not share one property's site key/config with another.
5. Set the property's Firebase project alias in `.firebaserc` (which must not contain a developer's personal project ID in a customer handoff). Review `firebase.json`, then deploy Firestore rules, Storage rules, and Hosting only after the property configuration and staging checks pass.
6. Create rooms, rates, payment instructions, staff roles and opening balances through the configured app. Verify the project ID visible in the deployment pipeline matches the intended property before release.

## First owner and recovery

The client app cannot safely create its own first `super_admin`. A trusted Firebase project administrator must provision the first owner through privileged Firebase consoles: create the owner's Auth account in Authentication, copy its exact UID, then create `users/{uid}` in Firestore with that UID as `id`, the owner's name/email/username, `role: super_admin`, `department: both`, and `status: active`. Record who performed the provisioning and the date in the property's access register. Restrict console access with customer-controlled IAM and MFA. Do not place service-account keys in the web app or repository.

After the owner signs in, create remaining staff through the owner-controlled management workflow. For recovery, a second trusted project administrator can disable compromised Auth sessions, reset the account through Firebase Authentication, and inspect/restore the owner profile. Rehearse this process before the hotel relies on the product. Never reintroduce a hard-coded UID bootstrap.

## Sandbox and data separation

Sandbox mode is browser-local demonstration data only. It is not a staging or backup system and must not be treated as authoritative. Use a separate Firebase staging project for pre-release validation and isolated test/demo accounts. Do not enable production Authentication or Firestore against a developer-owned project by omitting configuration; the app now shows a setup message instead.

## Operational gates

Guest order and notification polling starts at 5 seconds, doubles after failed requests, and caps at 30 seconds. Polling stops when the guest signs out, the pending order is no longer being watched, or the portal unmounts. Each query is constrained to the signed-in guest UID. Configure per-project budget alerts and review Firestore reads, writes, storage, Auth, and Hosting usage weekly during the pilot. Use the Firebase usage dashboard to investigate repeated guest submissions, unexpected read growth, and failed rule checks; suspend abusive identities or temporarily disable public submissions while investigating, preserve order/audit records, and notify the property support contact. A budget alert is not a hard spend cap.


- Deploy and test the current rules against the Firebase Emulator Suite and a property-owned staging project. Test authorized and denied roles, guest UID isolation, booking collisions, payment retries, and Storage uploads.
- App Check client initialization is opt-in through a configured site's reCAPTCHA v3 key and is skipped for local emulators. Monitor first, then enable Firebase console enforcement per project once legitimate browser traffic is verified. App Check is abuse friction, not authentication or per-user rate limiting.
- Set per-project budget alerts and review Auth, Firestore, Storage, and Hosting usage weekly during the pilot. A budget alert is not a hard spend cap.
- Export property data on a documented schedule and complete a restore rehearsal before onboarding live bookings. Document support contact, incident escalation, data retention, and account recovery.
- Confirm privacy, consent, retention, invoicing and applicable Nigerian compliance expectations with qualified local advisors; do not advertise accounting/tax certification without validation.

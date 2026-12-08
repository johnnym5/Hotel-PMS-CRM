import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { cleanupRulesTestEnvironment, guestContext, initializeRulesTestEnvironment, staffContext } from './helpers';

describe('staff profile provisioning boundary', () => {
  beforeAll(async () => { await initializeRulesTestEnvironment(); });
  afterAll(async () => { await cleanupRulesTestEnvironment(); });

  it('denies a signed-in guest creating staff, active, department, or owner privileges', async () => {
    const db = guestContext('unprovisioned_user').firestore();
    await assertFails(setDoc(doc(db, 'users', 'unprovisioned_user'), {
      id: 'unprovisioned_user', role: 'hotel_staff', department: 'hotel', status: 'active',
    }));
    await assertFails(setDoc(doc(db, 'users', 'unprovisioned_user'), {
      id: 'unprovisioned_user', role: 'super_admin', department: 'both', status: 'active',
    }));
    const legacyBootstrap = guestContext('eanahoXMPshEebtoOpTZZk0oI3p2').firestore();
    await assertFails(setDoc(doc(legacyBootstrap, 'users', 'eanahoXMPshEebtoOpTZZk0oI3p2'), {
      id: 'eanahoXMPshEebtoOpTZZk0oI3p2', role: 'super_admin', department: 'both', status: 'active',
    }));
  });

  it('allows an existing owner to provision another staff profile', async () => {
    const db = (await staffContext('super_admin')).firestore();
    await assertSucceeds(setDoc(doc(db, 'users', 'new_hotel_manager'), {
      id: 'new_hotel_manager', role: 'hotel_manager', department: 'hotel', status: 'active',
    }));
  });
});

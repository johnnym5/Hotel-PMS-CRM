import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { cleanupRulesTestEnvironment, guestContext, initializeRulesTestEnvironment, rulesEnvironment } from './helpers';

const UID = 'rate_limit_guest';

describe('guest portal rate limit rules', () => {
  beforeAll(async () => { await initializeRulesTestEnvironment(); });
  beforeEach(async () => { await rulesEnvironment().clearFirestore(); });
  afterAll(async () => { await cleanupRulesTestEnvironment(); });

  it('allows the first request and caps the active window at six', async () => {
    const db = guestContext(UID).firestore();
    const ref = doc(db, 'portal_rate_limits', UID);
    const now = Date.now();
    await assertSucceeds(setDoc(ref, { windowStartMs: now, count: 1 }));
    for (let count = 2; count <= 6; count += 1) {
      await assertSucceeds(updateDoc(ref, { windowStartMs: now, count }));
    }
    await assertFails(updateDoc(ref, { windowStartMs: now, count: 7 }));
  });

  it('permits a new request after the previous hourly window expires', async () => {
    const db = guestContext(UID).firestore();
    const ref = doc(db, 'portal_rate_limits', UID);
    const now = Date.now();
    await rulesEnvironment().withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'portal_rate_limits', UID), { windowStartMs: now - 3_600_001, count: 6 });
    });
    await assertSucceeds(updateDoc(ref, { windowStartMs: now, count: 1 }));
  });

  it('denies client attempts to inflate, reset, or move the active counter window', async () => {
    const db = guestContext(UID).firestore();
    const ref = doc(db, 'portal_rate_limits', UID);
    const now = Date.now();
    await assertSucceeds(setDoc(ref, { windowStartMs: now, count: 1 }));
    await assertFails(updateDoc(ref, { windowStartMs: now, count: 5 }));
    await assertFails(updateDoc(ref, { windowStartMs: now, count: 1 }));
    await assertFails(updateDoc(ref, { windowStartMs: now + 60_000, count: 2 }));
  });
});

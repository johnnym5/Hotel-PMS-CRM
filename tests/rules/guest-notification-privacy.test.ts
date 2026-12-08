import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { cleanupRulesTestEnvironment, guestContext, GUEST_UIDS, initializeRulesTestEnvironment, rulesEnvironment, staffContext } from './helpers';

describe('guest notification privacy', () => {
  beforeAll(async () => { await initializeRulesTestEnvironment(); });
  afterAll(async () => { await cleanupRulesTestEnvironment(); });
  it('allows owner-scoped guest notification reads and denies cross-UID and staff reads', async () => {
    const environment = rulesEnvironment();
    await environment.clearFirestore();
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'notifications', 'guest_first'), { recipient: 'guest', ownerUid: GUEST_UIDS.first, title: 'Ready', message: 'Room ready', read: false });
      await setDoc(doc(db, 'notifications', 'guest_second'), { recipient: 'guest', ownerUid: GUEST_UIDS.second, title: 'Ready', message: 'Room ready', read: false });
      await setDoc(doc(db, 'notifications', 'staff'), { recipient: 'staff', title: 'Shift', message: 'Close shift', read: false });
    });

    const ownDb = guestContext(GUEST_UIDS.first).firestore();
    await assertSucceeds(getDocs(query(collection(ownDb, 'notifications'), where('recipient', '==', 'guest'), where('ownerUid', '==', GUEST_UIDS.first))));
    await assertFails(getDocs(query(collection(ownDb, 'notifications'), where('recipient', '==', 'guest'), where('ownerUid', '==', GUEST_UIDS.second))));
    await assertFails(getDocs(query(collection(ownDb, 'notifications'), where('recipient', '==', 'staff'))));
    await assertSucceeds(getDoc(doc(ownDb, 'notifications', 'guest_first')));
    await assertFails(getDoc(doc(ownDb, 'notifications', 'guest_second')));

    await assertSucceeds(updateDoc(doc(ownDb, 'notifications', 'guest_first'), { read: true }));
    await assertFails(updateDoc(doc(ownDb, 'notifications', 'staff'), { read: true }));
    await assertFails(updateDoc(doc(ownDb, 'notifications', 'guest_first'), { ownerUid: GUEST_UIDS.second }));
    await assertFails(setDoc(doc(ownDb, 'notifications', 'spoofed'), { recipient: 'guest', ownerUid: GUEST_UIDS.second, title: 'Spoof', message: 'No', read: false }));
    const staffDb = (await staffContext('hotel_staff')).firestore();
    await assertSucceeds(getDocs(query(collection(staffDb, 'notifications'), where('recipient', '==', 'staff'))));
  });
});

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { cleanupRulesTestEnvironment, clearRuleTestData, guestContext, initializeRulesTestEnvironment, rulesEnvironment, staffContext, GUEST_UIDS } from './helpers';

describe('pilot Firestore access boundaries', () => {
  beforeAll(async () => { await initializeRulesTestEnvironment(); });
  beforeEach(async () => {
    await clearRuleTestData();
    await rulesEnvironment().withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'expenses', 'hotel_expense'), { department: 'hotel', amount: 3000 });
      await setDoc(doc(db, 'expenses', 'lounge_expense'), { department: 'lounge', amount: 5000 });
      for (const uid of Object.values(GUEST_UIDS)) {
        await setDoc(doc(db, 'portal_orders', `order_${uid}`), {
          id: `order_${uid}`, ownerUid: uid, department: 'hotel', status: 'pending', amount: 10000,
          customerName: 'Guest Person', customerPhone: '+2348012345678', tableOrRoom: 'Room 1', itemsSummary: 'One night', customerLocation: 'Lagos',
        });
      }
    });
  });
  afterAll(async () => { await cleanupRulesTestEnvironment(); });

  it('allows hotel staff to list hotel expenses and denies lounge expenses', async () => {
    const db = (await staffContext('hotel_staff')).firestore();
    await assertSucceeds(getDocs(query(collection(db, 'expenses'), where('department', '==', 'hotel'))));
    await assertFails(getDocs(query(collection(db, 'expenses'), where('department', '==', 'lounge'))));
  });

  it('allows lounge staff to list lounge expenses and denies hotel expenses', async () => {
    const db = (await staffContext('lounge_staff')).firestore();
    await assertSucceeds(getDocs(query(collection(db, 'expenses'), where('department', '==', 'lounge'))));
    await assertFails(getDocs(query(collection(db, 'expenses'), where('department', '==', 'hotel'))));
  });

  it('allows auditors to read cross-department data but not write it', async () => {
    const db = (await staffContext('auditor')).firestore();
    await assertSucceeds(getDocs(query(collection(db, 'expenses'), where('department', '==', 'hotel'))));
    await assertSucceeds(getDocs(query(collection(db, 'expenses'), where('department', '==', 'lounge'))));
    await assertFails(setDoc(doc(db, 'expenses', 'audit_write'), { department: 'hotel', amount: 25 }));
  });

  it('allows a guest to list only their own portal orders', async () => {
    const db = guestContext(GUEST_UIDS.first).firestore();
    const own = await getDocs(query(collection(db, 'portal_orders'), where('ownerUid', '==', GUEST_UIDS.first)));
    expect(own.docs.map((snapshot) => snapshot.id)).toEqual([`order_${GUEST_UIDS.first}`]);
    await assertFails(getDocs(query(collection(db, 'portal_orders'), where('ownerUid', '==', GUEST_UIDS.second))));
  });

  it('denies guests changing order ownership, amount, or status', async () => {
    const db = guestContext(GUEST_UIDS.first).firestore();
    const order = doc(db, 'portal_orders', `order_${GUEST_UIDS.first}`);
    await assertFails(updateDoc(order, { ownerUid: GUEST_UIDS.second }));
    await assertFails(updateDoc(order, { amount: 1 }));
    await assertFails(updateDoc(order, { status: 'paid' }));
  });

  it('denies nonmanagers writing protected bank settings', async () => {
    const db = (await staffContext('hotel_staff')).firestore();
    await assertFails(setDoc(doc(db, 'settings', 'bank'), { accountName: 'Pilot' }));
  });

  it('denies a hotel employee reading another department expenses directly', async () => {
    const db = (await staffContext('hotel_staff')).firestore();
    await assertFails(getDoc(doc(db, 'expenses', 'lounge_expense')));
  });
});

import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { cleanupRulesTestEnvironment, clearRuleTestData, initializeRulesTestEnvironment, rulesEnvironment, staffContext } from './helpers';

describe('staff directory department isolation', () => {
  beforeAll(async () => { await initializeRulesTestEnvironment(); });
  beforeEach(async () => {
    await clearRuleTestData();
    await rulesEnvironment().withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users', 'lounge_colleague'), { id: 'lounge_colleague', role: 'lounge_staff', department: 'lounge', status: 'active' });
    });
  });
  afterAll(async () => { await cleanupRulesTestEnvironment(); });

  it('lets hotel staff list hotel profiles but blocks lounge profile lookup and list', async () => {
    const db = (await staffContext('hotel_staff')).firestore();
    await assertSucceeds(getDocs(query(collection(db, 'users'), where('department', '==', 'hotel'))));
    await assertFails(getDoc(doc(db, 'users', 'lounge_colleague')));
    await assertFails(getDocs(query(collection(db, 'users'), where('department', '==', 'lounge'))));
  });
});

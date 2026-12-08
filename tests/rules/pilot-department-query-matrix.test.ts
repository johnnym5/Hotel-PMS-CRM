import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { cleanupRulesTestEnvironment, clearRuleTestData, initializeRulesTestEnvironment, rulesEnvironment, staffContext, unauthenticatedContext } from './helpers';

const departmentCollections: { name: string; allowedDepartments: ('hotel' | 'lounge')[] }[] = [
  { name: 'rooms', allowedDepartments: ['hotel'] },
  { name: 'lounge_tables', allowedDepartments: ['lounge'] },
  ...['catalog_categories', 'catalog_items', 'invoices', 'expenses', 'shift_reconciliations', 'attendance_logs', 'shift_tasks', 'maintenance_tickets', 'portal_orders']
    .map((name) => ({ name, allowedDepartments: ['hotel', 'lounge'] as ('hotel' | 'lounge')[] })),
];

describe('pilot department collection query boundaries', () => {
  beforeAll(async () => { await initializeRulesTestEnvironment(); });
  beforeEach(async () => {
    await clearRuleTestData();
    await rulesEnvironment().withSecurityRulesDisabled(async (context) => {
      for (const { name } of departmentCollections) {
        await setDoc(doc(context.firestore(), name, `${name}_hotel`), { department: 'hotel', status: 'available', ownerUid: 'guest_a', amount: 1000 });
        await setDoc(doc(context.firestore(), name, `${name}_lounge`), { department: 'lounge', status: 'pending', ownerUid: 'guest_b', amount: 1000 });
      }
    });
  });
  afterAll(async () => { await cleanupRulesTestEnvironment(); });

  it.each(departmentCollections)('$name has a constrained hotel read and denies lounge reads', async ({ name, allowedDepartments }) => {
    const db = (await staffContext('hotel_staff')).firestore();
    const hotelQuery = getDocs(query(collection(db, name), where('department', '==', 'hotel')));
    if (allowedDepartments.includes('hotel')) await assertSucceeds(hotelQuery);
    else await assertFails(hotelQuery);
    await assertFails(getDocs(query(collection(db, name), where('department', '==', 'lounge'))));
  });

  it.each(departmentCollections)('$name has a constrained lounge read and denies hotel reads', async ({ name, allowedDepartments }) => {
    const db = (await staffContext('lounge_staff')).firestore();
    const loungeQuery = getDocs(query(collection(db, name), where('department', '==', 'lounge')));
    if (allowedDepartments.includes('lounge')) await assertSucceeds(loungeQuery);
    else await assertFails(loungeQuery);
    await assertFails(getDocs(query(collection(db, name), where('department', '==', 'hotel'))));
  });

  it.each(departmentCollections)('$name denies unauthenticated reads', async ({ name }) => {
    const db = unauthenticatedContext().firestore();
    await assertFails(getDocs(query(collection(db, name), where('department', '==', 'hotel'))));
  });
});

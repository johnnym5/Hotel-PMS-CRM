import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import type { Department, UserRole } from '../../lib/types';

export const TEST_PROJECT_ID = 'demo-see2ru-tests';
export const GUEST_UIDS = { first: 'guest_first', second: 'guest_second' } as const;

const STAFF_FIXTURES: Record<UserRole, { department: Department | 'both' }> = {
  super_admin: { department: 'both' },
  auditor: { department: 'both' },
  hotel_manager: { department: 'hotel' },
  hotel_staff: { department: 'hotel' },
  lounge_manager: { department: 'lounge' },
  lounge_staff: { department: 'lounge' },
};

let testEnvironment: RulesTestEnvironment | null = null;

export async function initializeRulesTestEnvironment(): Promise<RulesTestEnvironment> {
  if (testEnvironment) return testEnvironment;
  testEnvironment = await initializeTestEnvironment({
    projectId: TEST_PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8'),
    },
    storage: {
      rules: readFileSync(resolve(process.cwd(), 'storage.rules'), 'utf8'),
    },
  });
  return testEnvironment;
}

export function rulesEnvironment(): RulesTestEnvironment {
  if (!testEnvironment) throw new Error('Call initializeRulesTestEnvironment() before using rule contexts.');
  return testEnvironment;
}

export async function staffContext(role: UserRole): Promise<RulesTestContext> {
  const environment = rulesEnvironment();
  const uid = `staff_${role}`;
  const fixture = STAFF_FIXTURES[role];
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'users', uid), {
      id: uid,
      role,
      department: fixture.department,
      status: 'active',
    });
  });
  return environment.authenticatedContext(uid);
}

export function guestContext(uid: string): RulesTestContext {
  return rulesEnvironment().authenticatedContext(uid);
}

export function unauthenticatedContext(): RulesTestContext {
  return rulesEnvironment().unauthenticatedContext();
}

export async function clearRuleTestData(): Promise<void> {
  const environment = rulesEnvironment();
  await environment.clearFirestore();
}

export async function cleanupRulesTestEnvironment(): Promise<void> {
  await testEnvironment?.cleanup();
  testEnvironment = null;
}

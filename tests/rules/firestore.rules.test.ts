import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc } from 'firebase/firestore';
import { cleanupRulesTestEnvironment, clearRuleTestData, initializeRulesTestEnvironment, unauthenticatedContext } from './helpers';

describe('Firestore default deny rule', () => {
  beforeAll(async () => { await initializeRulesTestEnvironment(); });
  beforeEach(async () => { await clearRuleTestData(); });
  afterAll(async () => { await cleanupRulesTestEnvironment(); });

  it('denies an unauthenticated read from an unmodeled collection', async () => {
    const db = unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'unmodeled_collection', 'probe')));
  });
});

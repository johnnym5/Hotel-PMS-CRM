import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails } from '@firebase/rules-unit-testing';
import { ref, uploadString } from 'firebase/storage';
import {
  cleanupRulesTestEnvironment,
  clearRuleTestData,
  initializeRulesTestEnvironment,
  unauthenticatedContext,
} from './helpers';

describe('Storage default access boundary', () => {
  beforeAll(async () => {
    await initializeRulesTestEnvironment();
  });

  beforeEach(async () => {
  });

  afterAll(async () => {
    await cleanupRulesTestEnvironment();
  });

  it('denies unauthenticated upload to a staff receipt path', async () => {
    const storage = unauthenticatedContext().storage();
    await assertFails(uploadString(ref(storage, 'expense-receipts/hotel/probe.jpg'), 'aGVsbG8=', 'base64', {
      contentType: 'image/jpeg',
    }));
  });
});

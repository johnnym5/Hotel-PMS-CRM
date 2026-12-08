import { describe, expect, it } from 'vitest';
import { shouldUseFirebaseEmulators } from '../../lib/firebaseEmulator';

describe('Firebase emulator selection', () => {
  it('requires an explicit flag to route browser Firebase clients to local emulators', () => {
    expect(shouldUseFirebaseEmulators('true')).toBe(true);
    expect(shouldUseFirebaseEmulators('false')).toBe(false);
    expect(shouldUseFirebaseEmulators(undefined)).toBe(false);
  });
});

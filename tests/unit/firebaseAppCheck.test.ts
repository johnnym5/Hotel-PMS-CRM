import { describe, expect, it } from 'vitest';
import { shouldInitializeAppCheck } from '../../lib/firebaseAppCheck';

describe('Firebase App Check startup', () => {
  it('initializes only for configured production clients with a site key', () => {
    expect(shouldInitializeAppCheck(true, false, 'pilot-recaptcha-key')).toBe(true);
    expect(shouldInitializeAppCheck(true, true, 'pilot-recaptcha-key')).toBe(false);
    expect(shouldInitializeAppCheck(true, false, undefined)).toBe(false);
    expect(shouldInitializeAppCheck(false, false, 'pilot-recaptcha-key')).toBe(false);
  });
});

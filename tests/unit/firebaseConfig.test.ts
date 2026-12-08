import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFirebaseConfiguration } from '../../lib/firebaseConfig';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('Firebase property configuration', () => {
  it('does not fall back to the SEE2RU developer Firebase project', () => {
    const result = createFirebaseConfiguration({});
    expect(result.status.configured).toBe(false);
    expect(result.status.missingFields).toContain('NEXT_PUBLIC_FIREBASE_PROJECT_ID');
    expect(result.config.projectId).not.toBe('see2rums');
    expect(createFirebaseConfiguration({ NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'your-property-project-id' }).status.configured).toBe(false);
  });

  it('does not wire the SDK to a developer project when build configuration is missing', async () => {
    for (const key of [
      'NEXT_PUBLIC_FIREBASE_API_KEY',
      'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
      'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
      'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
      'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
      'NEXT_PUBLIC_FIREBASE_APP_ID',
    ]) vi.stubEnv(key, '');

    const { firebaseConfig, firebaseConfigStatus } = await import('../../lib/firebase');
    expect(firebaseConfigStatus.configured).toBe(false);
    expect(firebaseConfig.projectId).not.toBe('see2rums');
  });

  it('accepts a complete per-property configuration', () => {
    const result = createFirebaseConfiguration({
      NEXT_PUBLIC_FIREBASE_API_KEY: 'pilot-key',
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'pilot.example.firebaseapp.com',
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'pilot-property',
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'pilot-property.appspot.com',
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '1234567890',
      NEXT_PUBLIC_FIREBASE_APP_ID: '1:1234567890:web:pilot',
    });
    expect(result.status.configured).toBe(true);
    expect(result.status.missingFields).toEqual([]);
    expect(result.config.projectId).toBe('pilot-property');
  });
});

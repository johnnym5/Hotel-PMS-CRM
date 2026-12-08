import { afterAll, describe, expect, it } from 'vitest';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { initializeApp, deleteApp } from 'firebase/app';

const app = initializeApp({
  apiKey: 'demo-api-key',
  authDomain: 'demo-see2ru-tests.firebaseapp.com',
  projectId: 'demo-see2ru-tests',
  appId: '1:000000000000:web:demo',
}, 'integration-auth');
const auth = getAuth(app);
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });

afterAll(async () => {
  await deleteApp(app);
});

describe('Firebase Auth emulator integration', () => {
  it('creates an account against the local Auth emulator', async () => {
    const credential = await createUserWithEmailAndPassword(auth, 'pilot@example.test', 'safe-pass-123');
    expect(credential.user.email).toBe('pilot@example.test');
    expect(credential.user.uid).toBeTruthy();
  });
});

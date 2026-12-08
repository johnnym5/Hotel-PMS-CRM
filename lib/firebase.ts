import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { shouldUseFirebaseEmulators } from './firebaseEmulator';
import { createFirebaseConfiguration } from './firebaseConfig';
import { shouldInitializeAppCheck } from './firebaseAppCheck';

const { config: firebaseConfig, status: firebaseConfigStatus } = createFirebaseConfiguration({
  NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
});

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const useEmulators = shouldUseFirebaseEmulators(process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATORS);
const appCheckSiteKey = process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY;
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
if (firebaseConfigStatus.configured && typeof window !== 'undefined' && useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}
if (typeof window !== 'undefined' && shouldInitializeAppCheck(firebaseConfigStatus.configured, useEmulators, appCheckSiteKey)) {
  initializeAppCheck(app, { provider: new ReCaptchaV3Provider(appCheckSiteKey!), isTokenAutoRefreshEnabled: true });
}
export { app, firebaseConfig, firebaseConfigStatus };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
}

export function handleFirestoreError(error: unknown, _op?: OperationType, _path?: string) {
  console.error('Firestore error:', error);
}

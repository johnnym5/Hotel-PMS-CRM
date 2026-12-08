export const FIREBASE_REQUIRED_FIELDS = [
  'NEXT_PUBLIC_FIREBASE_API_KEY',
  'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
  'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  'NEXT_PUBLIC_FIREBASE_APP_ID',
] as const;

export type FirebaseEnvironment = Partial<Record<(typeof FIREBASE_REQUIRED_FIELDS)[number], string>>;
export type FirebaseConfiguration = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
};

const CONFIG_KEYS: Record<(typeof FIREBASE_REQUIRED_FIELDS)[number], keyof FirebaseConfiguration> = {
  NEXT_PUBLIC_FIREBASE_API_KEY: 'apiKey',
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'authDomain',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'projectId',
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'storageBucket',
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: 'messagingSenderId',
  NEXT_PUBLIC_FIREBASE_APP_ID: 'appId',
};

const SAFE_UNCONFIGURED_PLACEHOLDERS: FirebaseConfiguration = {
  apiKey: 'not-configured',
  authDomain: 'not-configured.invalid',
  projectId: 'not-configured',
  storageBucket: 'not-configured.invalid',
  messagingSenderId: '000000000000',
  appId: '1:000000000000:web:not-configured',
};

export function createFirebaseConfiguration(environment: FirebaseEnvironment): {
  config: FirebaseConfiguration;
  status: { configured: boolean; missingFields: string[] };
} {
  const missingFields = FIREBASE_REQUIRED_FIELDS.filter((field) => {
    const value = environment[field]?.trim();
    return !value || /^(your[-_ ]|replace[-_ ]|placeholder)/i.test(value);
  });
  const config = { ...SAFE_UNCONFIGURED_PLACEHOLDERS };
  for (const [field, key] of Object.entries(CONFIG_KEYS) as [keyof FirebaseEnvironment, keyof FirebaseConfiguration][]) {
    const value = environment[field]?.trim();
    if (value) config[key] = value;
  }
  return { config, status: { configured: missingFields.length === 0, missingFields: [...missingFields] } };
}

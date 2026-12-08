export type UsernameAccountType = 'guest' | 'staff';

export interface UsernameLookup {
  username: string;
  uid: string;
  email: string;
  accountType: UsernameAccountType;
}

export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@/, '').toLowerCase();
}

export function isValidUsername(value: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{2,29}$/.test(normalizeUsername(value));
}

export function parseUsernameLookup(value: unknown, documentId: string): UsernameLookup | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Partial<UsernameLookup>;
  const username = normalizeUsername(typeof record.username === 'string' ? record.username : '');
  if (
    username !== documentId ||
    !isValidUsername(username) ||
    typeof record.uid !== 'string' || !record.uid ||
    typeof record.email !== 'string' || !record.email.includes('@') ||
    (record.accountType !== 'guest' && record.accountType !== 'staff')
  ) return null;
  return { username, uid: record.uid, email: record.email, accountType: record.accountType };
}

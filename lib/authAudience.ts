import type { StaffUser, UserRole } from './types';

export type AuthAudience = 'guest' | 'staff';
export type AuthAudienceDecision = 'allow' | 'wrong-audience' | 'inactive-staff';

const STAFF_ROLES: UserRole[] = [
  'super_admin',
  'auditor',
  'hotel_manager',
  'lounge_manager',
  'hotel_staff',
  'lounge_staff',
];

/** Guest accounts have no staff profile; every existing profile reserves the UID for staff access. */
export function getAuthAudienceDecision(
  audience: AuthAudience,
  profile: StaffUser | null,
): AuthAudienceDecision {
  if (audience === 'guest') return profile ? 'wrong-audience' : 'allow';
  if (!profile || !STAFF_ROLES.includes(profile.role)) return 'wrong-audience';
  if (profile.status !== 'active') return 'inactive-staff';
  return 'allow';
}

export function isStaffRole(role: unknown): role is UserRole {
  return typeof role === 'string' && STAFF_ROLES.includes(role as UserRole);
}

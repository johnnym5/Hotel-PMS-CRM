export type PortalOrdersAudience = 'guest' | 'staff' | 'missing';

export function getPortalOrdersAudience(identity: { uid?: string; hasStaffProfile: boolean }): PortalOrdersAudience {
  if (!identity.uid) return 'missing';
  return identity.hasStaffProfile ? 'staff' : 'guest';
}

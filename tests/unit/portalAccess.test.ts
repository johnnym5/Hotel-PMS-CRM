import { describe, expect, it } from 'vitest';
import { getPortalOrdersAudience } from '../../lib/portalAccess';

describe('portal order audience', () => {
  it('treats anonymous and registered guests without staff profiles as owner-scoped guests', () => {
    expect(getPortalOrdersAudience({ uid: 'anonymous-uid', hasStaffProfile: false })).toBe('guest');
    expect(getPortalOrdersAudience({ uid: 'google-guest-uid', hasStaffProfile: false })).toBe('guest');
    expect(getPortalOrdersAudience({ uid: 'email-guest-uid', hasStaffProfile: false })).toBe('guest');
  });

  it('uses staff access only when a staff profile is present and denies missing auth', () => {
    expect(getPortalOrdersAudience({ uid: 'hotel-staff', hasStaffProfile: true })).toBe('staff');
    expect(getPortalOrdersAudience({ hasStaffProfile: false })).toBe('missing');
  });
});

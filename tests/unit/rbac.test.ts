import { describe, expect, it } from 'vitest';
import {
  canAccessMode,
  getDefaultMode,
  getAllowedModes,
  getNavItems,
  isReadOnlyRole,
} from '../../lib/rbac';

describe('role-based navigation', () => {
  it('keeps hotel staff in hotel mode and hides lounge operations', () => {
    expect(getAllowedModes('hotel_staff')).toEqual(['hotel']);
    expect(canAccessMode('hotel_staff', 'lounge')).toBe(false);

    const navIds = getNavItems('hotel_staff', 'hotel').map((item) => item.id);
    expect(navIds).toContain('hotel_rooms');
    expect(navIds).not.toContain('lounge_tables');
    expect(navIds).not.toContain('settings');
  });

  it('keeps an auditor read-only while allowing audit history', () => {
    expect(isReadOnlyRole('auditor')).toBe(true);

    const navIds = getNavItems('auditor', 'combined').map((item) => item.id);
    expect(navIds).toContain('audit_logs');
    expect(navIds).not.toContain('settings');
  });

  it('does not expose navigation for a mode the role cannot enter', () => {
    expect(getDefaultMode('hotel_staff')).toBe('hotel');
    expect(getNavItems('hotel_staff', 'lounge')).toEqual([]);
  });
});

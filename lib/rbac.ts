import type { Department, NavId, OperationalMode, UserRole } from './types';

export function getDashboardDepartments(
  role: UserRole,
  staffDepartment: Department | 'both',
  mode: OperationalMode,
): Department[] {
  const roleDepartments: Department[] = role === 'super_admin' || role === 'auditor'
    ? ['hotel', 'lounge']
    : role.startsWith('hotel_')
      ? ['hotel']
      : ['lounge'];
  const staffDepartments: Department[] = staffDepartment === 'both' ? ['hotel', 'lounge'] : [staffDepartment];
  const modeDepartments: Department[] = mode === 'hotel'
    ? ['hotel']
    : mode === 'lounge'
      ? ['lounge']
      : mode === 'combined'
        ? ['hotel', 'lounge']
        : staffDepartments;
  return roleDepartments.filter((department) => staffDepartments.includes(department) && modeDepartments.includes(department));
}

export function canViewSharedDashboardRecords(
  role: UserRole,
  staffDepartment: Department | 'both',
  mode: OperationalMode,
): boolean {
  return (role === 'super_admin' || role === 'auditor') && staffDepartment === 'both' && mode === 'combined';
}

export interface NavItem {
  id: NavId;
  label: string;
  modes: OperationalMode[];
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin / Owner',
  auditor: 'Internal Auditor',
  hotel_manager: 'Hotel Manager',
  lounge_manager: 'Lounge Manager',
  hotel_staff: 'Hotel Staff',
  lounge_staff: 'Lounge Staff',
};

const ROLE_ALLOWED_MODES: Record<UserRole, OperationalMode[]> = {
  super_admin: ['combined', 'hotel', 'lounge'],
  auditor: ['combined', 'hotel', 'lounge'],
  hotel_manager: ['hotel'],
  lounge_manager: ['lounge'],
  hotel_staff: ['hotel'],
  lounge_staff: ['lounge'],
};

const ALL_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Daily Snapshot', modes: ['combined', 'hotel', 'lounge'] },
  { id: 'analytics', label: 'Analytics & Reports', modes: ['combined', 'hotel', 'lounge'] },
  { id: 'hotel_rooms', label: 'Rooms & Front Desk', modes: ['hotel', 'combined'] },
  { id: 'lounge_tables', label: 'VIP Tables & Bar', modes: ['lounge', 'combined'] },
  { id: 'invoicing', label: 'Invoicing & Expenses', modes: ['hotel', 'lounge', 'combined'] },
  { id: 'portal_orders', label: 'Public Orders & Bookings', modes: ['hotel', 'lounge', 'combined'] },
  { id: 'reconciliation', label: 'Shift Reconciliation', modes: ['hotel', 'lounge', 'combined'] },
  { id: 'crm', label: 'Guest & VIP CRM', modes: ['hotel', 'lounge', 'combined'] },
  { id: 'attendance', label: 'Attendance & Tasks', modes: ['attendance', 'hotel', 'lounge', 'combined'] },
  { id: 'hr', label: 'HR & Performance', modes: ['combined', 'hotel', 'lounge'] },
  { id: 'maintenance', label: 'Maintenance', modes: ['attendance', 'hotel', 'lounge', 'combined'] },
  { id: 'audit_logs', label: 'Audit Trail', modes: ['combined', 'hotel', 'lounge'] },
  { id: 'settings', label: 'Settings', modes: ['combined', 'hotel', 'lounge'] },
];

export function getAllowedModes(role: UserRole): OperationalMode[] {
  return ROLE_ALLOWED_MODES[role];
}

export function getDefaultMode(role: UserRole): OperationalMode {
  return ROLE_ALLOWED_MODES[role][0];
}

export function canAccessMode(role: UserRole, mode: OperationalMode): boolean {
  return ROLE_ALLOWED_MODES[role].includes(mode);
}

export function isReadOnlyRole(role: UserRole): boolean {
  return role === 'auditor';
}

export function getNavItems(role: UserRole, mode: OperationalMode): NavItem[] {
  if (!canAccessMode(role, mode)) return [];

  return ALL_NAV_ITEMS.filter((item) => {
    if (!item.modes.includes(mode)) return false;
    if (role === 'hotel_staff') {
      return ['dashboard', 'analytics', 'hotel_rooms', 'invoicing', 'portal_orders', 'attendance', 'maintenance'].includes(item.id);
    }
    if (role === 'lounge_staff') {
      return ['dashboard', 'analytics', 'lounge_tables', 'invoicing', 'portal_orders', 'attendance', 'maintenance'].includes(item.id);
    }
    if (item.id === 'settings') {
      return (
        role === 'super_admin' ||
        role === 'hotel_manager' ||
        role === 'lounge_manager'
      );
    }
    if (item.id === 'hr' || item.id === 'audit_logs') {
      return role === 'super_admin' || role === 'auditor';
    }
    return true;
  });
}

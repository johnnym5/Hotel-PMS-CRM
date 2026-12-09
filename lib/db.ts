import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, runTransaction, setDoc, where, writeBatch, type Firestore } from 'firebase/firestore';
import { auth, db, storage } from './firebase';
import { getPortalOrdersAudience } from './portalAccess';
import { getDownloadURL, ref as storageRef, uploadString } from 'firebase/storage';
import { enqueueOp } from './syncQueue';
import {
  AppNotification,
  AttendanceLog,
  AuditLog,
  BankSettings,
  CatalogCategory,
  CatalogItem,
  DashboardLoadResult,
  DashboardSourceData,
  DashboardSourceKey,
  Department,
  ExpenseRecord,
  GuestProfile,
  HrProfile,
  Invoice,
  LeaveRequest,
  LoungeTable,
  MaintenanceTicket,
  PerformanceReview,
  PortalOrder,
  Room,
  ShiftReconciliation,
  ShiftTask,
  StaffUser,
  OperationalMode,
} from './types';
import { firebaseConfig } from './firebase';
import { initializeApp, getApps } from 'firebase/app';
import { createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, getAuth, linkWithCredential, signOut } from 'firebase/auth';
import { canViewSharedDashboardRecords, getDashboardDepartments } from './rbac';
import { verifyPremisesIp } from './attendanceAccess';
import { UsernameLookup, isValidUsername, normalizeUsername, parseUsernameLookup } from './authUsername';

const KEYS = {
  users: 'see2ru_v2_users',
  rooms: 'see2ru_v2_rooms',
  tables: 'see2ru_v2_tables',
  invoices: 'see2ru_v2_invoices',
  tickets: 'see2ru_v2_tickets',
  attendance: 'see2ru_v2_attendance',
  categories: 'see2ru_v2_categories',
  catalog: 'see2ru_v2_catalog',
  expenses: 'see2ru_v2_expenses',
  reconciliations: 'see2ru_v2_reconciliations',
  guests: 'see2ru_v2_guests',
  tasks: 'see2ru_v2_tasks',
  hr: 'see2ru_v2_hr',
  reviews: 'see2ru_v2_reviews',
  auditLogs: 'see2ru_v2_audit_logs',
};

const SEED_USERS: StaffUser[] = [
  {
    id: 'u_admin',
    name: 'Adebayo Ogunleye',
    username: 'owner',
    email: 'owner@see2ru.local',
    role: 'super_admin',
    department: 'both',
    status: 'active',
  },
  {
    id: 'u_auditor',
    name: 'Chioma Nwosu',
    username: 'auditor',
    email: 'auditor@see2ru.local',
    role: 'auditor',
    department: 'both',
    status: 'active',
  },
  {
    id: 'u_hotel',
    name: 'Tunde Bakare',
    username: 'frontdesk',
    email: 'hotel@see2ru.local',
    role: 'hotel_manager',
    department: 'hotel',
    status: 'active',
  },
  {
    id: 'u_lounge',
    name: 'Zainab Bello',
    username: 'loungebar',
    email: 'lounge@see2ru.local',
    role: 'lounge_manager',
    department: 'lounge',
    status: 'active',
  },
  {
    id: 'u_hotel_staff',
    name: 'Emeka Okafor',
    username: 'hotelstaff',
    email: 'hotelstaff@see2ru.local',
    role: 'hotel_staff',
    department: 'hotel',
    status: 'active',
  },
  {
    id: 'u_lounge_staff',
    name: 'Sadiq Abdullahi',
    username: 'loungestaff',
    email: 'loungestaff@see2ru.local',
    role: 'lounge_staff',
    department: 'lounge',
    status: 'active',
  },
];

const SEED_ROOMS: Room[] = [
  { id: 'r101', number: '101', type: 'Standard', rate: 45000, status: 'occupied', department: 'hotel' },
  { id: 'r102', number: '102', type: 'Deluxe', rate: 65000, status: 'available', department: 'hotel' },
  { id: 'r103', number: '103', type: 'Executive', rate: 95000, status: 'occupied', department: 'hotel' },
  { id: 'r104', number: '104', type: 'Deluxe', rate: 65000, status: 'maintenance', department: 'hotel' },
];

const SEED_TABLES: LoungeTable[] = [
  { id: 't1', name: 'VIP Booth 1', zone: 'vip', status: 'occupied', department: 'lounge' },
  { id: 't2', name: 'VIP Booth 2', zone: 'vip', status: 'open', department: 'lounge' },
  { id: 't3', name: 'Main Floor 4', zone: 'main', status: 'occupied', department: 'lounge' },
  { id: 't4', name: 'Bar Counter', zone: 'bar', status: 'occupied', department: 'lounge' },
];

const todayIso = () => new Date().toISOString();

const SEED_INVOICES: Invoice[] = [
  { id: 'inv1', department: 'hotel', amount: 130000, paymentMethod: 'transfer', description: 'Room 101 (2 nights)', createdAt: todayIso(), createdBy: 'u_hotel' },
  { id: 'inv2', department: 'hotel', amount: 95000, paymentMethod: 'pos', description: 'Room 103 (1 night)', createdAt: todayIso(), createdBy: 'u_hotel' },
  { id: 'inv3', department: 'lounge', amount: 84000, paymentMethod: 'cash', description: 'VIP Booth 1 Bottle Service', createdAt: todayIso(), createdBy: 'u_lounge' },
  { id: 'inv4', department: 'lounge', amount: 42500, paymentMethod: 'pos', description: 'Main Floor 4 Tab', createdAt: todayIso(), createdBy: 'u_lounge' },
];

const SEED_TICKETS: MaintenanceTicket[] = [
  { id: 'm1', department: 'hotel', title: 'Room 104 AC leaking', priority: 'critical', status: 'in_progress', roomId: 'r104', createdAt: todayIso() },
  { id: 'm2', department: 'lounge', title: 'VIP Chiller thermostat', priority: 'urgent', status: 'reported', createdAt: todayIso() },
];

const SEED_ATTENDANCE: AttendanceLog[] = [
  { id: 'a1', staffId: 'u_hotel', staffName: 'Tunde Bakare', department: 'hotel', clockIn: todayIso() },
  { id: 'a2', staffId: 'u_lounge', staffName: 'Zainab Bello', department: 'lounge', clockIn: todayIso() },
  { id: 'a3', staffId: 'u_staff', staffName: 'Emeka Okafor', department: 'hotel', clockIn: todayIso() },
];

const SEED_CATEGORIES: CatalogCategory[] = [
  { id: 'cat_h_rooms', name: 'Room Nights', department: 'hotel', isDefault: true },
  { id: 'cat_h_laundry', name: 'Laundry & Dry Cleaning', department: 'hotel', isDefault: true },
  { id: 'cat_h_hall', name: 'Hall & Event Rental', department: 'hotel', isDefault: true },
  { id: 'cat_h_roomservice', name: 'Room Service & Extras', department: 'hotel', isDefault: true },
  { id: 'cat_l_bottles', name: 'VIP Bottles & Spirits', department: 'lounge', isDefault: true },
  { id: 'cat_l_drinks', name: 'Drinks & Cocktails', department: 'lounge', isDefault: true },
  { id: 'cat_l_soft', name: 'Soft Drinks & Water', department: 'lounge', isDefault: true },
  { id: 'cat_l_food', name: 'Food & Grills', department: 'lounge', isDefault: true },
];

const SEED_CATALOG: CatalogItem[] = [
  { id: 'ci_1', categoryId: 'cat_h_rooms', department: 'hotel', name: 'Standard Room (Night)', price: 45000, unit: 'night', stockQty: 10, lowStockThreshold: 2, isAvailable: true },
  { id: 'ci_2', categoryId: 'cat_h_rooms', department: 'hotel', name: 'Deluxe Room (Night)', price: 65000, unit: 'night', stockQty: 8, lowStockThreshold: 2, isAvailable: true },
  { id: 'ci_3', categoryId: 'cat_h_rooms', department: 'hotel', name: 'Executive Suite (Night)', price: 95000, unit: 'night', stockQty: 4, lowStockThreshold: 1, isAvailable: true, isFavorite: true },
  { id: 'ci_11', categoryId: 'cat_h_rooms', department: 'hotel', name: 'Late Checkout (Half Day)', price: 25000, unit: 'session', stockQty: 10, lowStockThreshold: 2, isAvailable: true },
  { id: 'ci_4', categoryId: 'cat_h_laundry', department: 'hotel', name: 'Express Laundry Bag', price: 8500, unit: 'bag', stockQty: 25, lowStockThreshold: 5, isAvailable: true },
  { id: 'ci_12', categoryId: 'cat_h_laundry', department: 'hotel', name: 'Suit Dry Cleaning', price: 6000, unit: 'set', stockQty: 15, lowStockThreshold: 5, isAvailable: true },
  { id: 'ci_5', categoryId: 'cat_h_hall', department: 'hotel', name: 'Conference Hall (Full Day)', price: 250000, unit: 'day', stockQty: 2, lowStockThreshold: 1, isAvailable: true },
  { id: 'ci_13', categoryId: 'cat_h_hall', department: 'hotel', name: 'Boardroom (Hourly)', price: 35000, unit: 'hour', stockQty: 5, lowStockThreshold: 1, isAvailable: true },
  { id: 'ci_14', categoryId: 'cat_h_roomservice', department: 'hotel', name: 'Continental Breakfast Tray', price: 12500, unit: 'tray', stockQty: 12, lowStockThreshold: 4, isAvailable: true },
  { id: 'ci_15', categoryId: 'cat_h_roomservice', department: 'hotel', name: 'Airport Shuttle Pickup', price: 20000, unit: 'trip', stockQty: 6, lowStockThreshold: 2, isAvailable: true },
  { id: 'ci_6', categoryId: 'cat_l_bottles', department: 'lounge', name: 'Hennessy VS (70cl)', price: 110000, unit: 'bottle', stockQty: 14, lowStockThreshold: 4, isAvailable: true, isFavorite: true, lastRestockedAt: todayIso() },
  { id: 'ci_7', categoryId: 'cat_l_bottles', department: 'lounge', name: 'Moët & Chandon Brut', price: 145000, unit: 'bottle', stockQty: 3, lowStockThreshold: 5, isAvailable: true, isFavorite: true },
  { id: 'ci_16', categoryId: 'cat_l_bottles', department: 'lounge', name: 'Glenfiddich 12yr', price: 98000, unit: 'bottle', stockQty: 9, lowStockThreshold: 3, isAvailable: true },
  { id: 'ci_8', categoryId: 'cat_l_drinks', department: 'lounge', name: 'Signature Cocktail', price: 8500, unit: 'glass', stockQty: 40, lowStockThreshold: 10, isAvailable: true, isFavorite: true },
  { id: 'ci_9', categoryId: 'cat_l_drinks', department: 'lounge', name: 'Chilled Lager Bucket (6)', price: 12000, unit: 'bucket', stockQty: 18, lowStockThreshold: 5, isAvailable: true },
  { id: 'ci_17', categoryId: 'cat_l_soft', department: 'lounge', name: 'Bottled Water (75cl)', price: 1000, unit: 'bottle', stockQty: 60, lowStockThreshold: 15, isAvailable: true, lastRestockedAt: todayIso() },
  { id: 'ci_18', categoryId: 'cat_l_soft', department: 'lounge', name: 'Fresh Chapman Jug', price: 6500, unit: 'jug', stockQty: 4, lowStockThreshold: 5, isAvailable: true },
  { id: 'ci_10', categoryId: 'cat_l_food', department: 'lounge', name: 'Peppered Suya Platter', price: 15000, unit: 'plate', stockQty: 20, lowStockThreshold: 5, isAvailable: true, isFavorite: true },
  { id: 'ci_19', categoryId: 'cat_l_food', department: 'lounge', name: 'Grilled Catfish & Chips', price: 18500, unit: 'plate', stockQty: 8, lowStockThreshold: 3, isAvailable: true },
  { id: 'ci_20', categoryId: 'cat_l_food', department: 'lounge', name: 'Spicy Chicken Wings (8pcs)', price: 11000, unit: 'plate', stockQty: 0, lowStockThreshold: 5, isAvailable: false },
];

const SEED_EXPENSES: ExpenseRecord[] = [
  { id: 'exp_1', department: 'hotel', category: 'Diesel & Power', description: '200L Generator Diesel', amount: 185000, receiptRef: 'RCP-1042', createdAt: todayIso(), createdBy: 'u_hotel' },
  { id: 'exp_2', department: 'lounge', category: 'Restocking', description: 'Ice blocks & mixers restock', amount: 24000, receiptRef: 'RCP-1043', createdAt: todayIso(), createdBy: 'u_lounge' },
];

const SEED_RECONCILIATIONS: ShiftReconciliation[] = [];

export function seedSandboxData(): void {
  if (typeof window === 'undefined') return;
  if (!localStorage.getItem(KEYS.users)) localStorage.setItem(KEYS.users, JSON.stringify(SEED_USERS));
  if (!localStorage.getItem(KEYS.rooms)) localStorage.setItem(KEYS.rooms, JSON.stringify(SEED_ROOMS));
  if (!localStorage.getItem(KEYS.tables)) localStorage.setItem(KEYS.tables, JSON.stringify(SEED_TABLES));
  if (!localStorage.getItem(KEYS.invoices)) localStorage.setItem(KEYS.invoices, JSON.stringify(SEED_INVOICES));
  if (!localStorage.getItem(KEYS.tickets)) localStorage.setItem(KEYS.tickets, JSON.stringify(SEED_TICKETS));
  if (!localStorage.getItem(KEYS.attendance)) localStorage.setItem(KEYS.attendance, JSON.stringify(SEED_ATTENDANCE));
  if (!localStorage.getItem(KEYS.categories)) localStorage.setItem(KEYS.categories, JSON.stringify(SEED_CATEGORIES));
  if (!localStorage.getItem(KEYS.catalog)) localStorage.setItem(KEYS.catalog, JSON.stringify(SEED_CATALOG));
  if (!localStorage.getItem(KEYS.expenses)) localStorage.setItem(KEYS.expenses, JSON.stringify(SEED_EXPENSES));
  if (!localStorage.getItem(KEYS.reconciliations)) localStorage.setItem(KEYS.reconciliations, JSON.stringify(SEED_RECONCILIATIONS));
}

function writeLocal<T>(key: string, data: T[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(data));
}

function firestorePayload<T extends object>(data: T): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => [key, value === undefined ? deleteField() : value])
  );
}

function firestoreCreatePayload<T extends object>(data: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
}

export function sanitizeGuestText(value: string, maxLength: number): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/[<>]/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function readLocal<T>(key: string, fallback: T[]): T[] {
  if (typeof window === 'undefined') return fallback;
  seedSandboxData();
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : fallback;
  } catch {
    return fallback;
  }
}

type StaffScope = { role: StaffUser['role']; department: StaffUser['department'] };

async function getStaffScope(): Promise<StaffScope | null> {
  const uid = auth.currentUser?.uid;
  if (!uid || auth.currentUser?.isAnonymous) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  if (snap.data().status !== 'active') throw new Error('An active staff account is required.');
  return { role: snap.data().role as StaffUser['role'], department: snap.data().department as StaffUser['department'] };
}

async function getDepartmentCollection(name: string, scope: StaffScope) {
  if (scope.role === 'super_admin' || scope.role === 'auditor' || scope.department === 'both') {
    return getDocs(collection(db, name));
  }
  return getDocs(query(collection(db, name), where('department', '==', scope.department)));
}

export async function resolveEmailByUsername(username: string, isSandbox: boolean): Promise<string | null> {
  return (await resolveUsernameLogin(username, isSandbox))?.email ?? null;
}

export async function resolveUsernameLogin(username: string, isSandbox: boolean): Promise<UsernameLookup | null> {
  const normalized = normalizeUsername(username);
  if (!isValidUsername(normalized)) return null;
  if (isSandbox) {
    const user = readLocal<StaffUser>(KEYS.users, SEED_USERS)
      .find((candidate) => normalizeUsername(candidate.username) === normalized);
    return user
      ? { username: normalized, uid: user.id, email: user.email, accountType: 'staff' }
      : null;
  }
  const snapshot = await getDoc(doc(db, 'username_lookup', normalized));
  return snapshot.exists() ? parseUsernameLookup(snapshot.data(), normalized) : null;
}

export async function ensureStaffUsernameLookup(user: StaffUser): Promise<void> {
  const signedIn = auth.currentUser;
  const username = normalizeUsername(user.username);
  if (!signedIn || signedIn.uid !== user.id) throw new Error('Staff sign-in is required to register this username.');
  // Older staff profiles may predate usernames. They can continue using email sign-in;
  // don't turn that legacy data gap into a repeated auth error or block operations.
  if (!isValidUsername(username) || !user.email || user.username !== username) return;
  const lookupRef = doc(db, 'username_lookup', username);
  const lookup: UsernameLookup = { username, uid: user.id, email: user.email, accountType: 'staff' };
  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(lookupRef);
    if (existing.exists() && existing.data().uid !== user.id) throw new Error('This username is already in use. Contact an administrator.');
    if (!existing.exists() || existing.data().username !== username || existing.data().email !== user.email || existing.data().accountType !== 'staff') {
      transaction.set(lookupRef, lookup);
    }
  });
}

export async function getGuestAuthProfile(): Promise<{ username: string; email: string } | null> {
  const signedIn = auth.currentUser;
  if (!signedIn || signedIn.isAnonymous || !signedIn.providerData.some((provider) => provider.providerId === 'password')) return null;
  const snapshot = await getDoc(doc(db, 'guest_profiles', signedIn.uid));
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  return typeof data.username === 'string' && typeof data.email === 'string'
    ? { username: data.username, email: data.email }
    : null;
}

export async function claimGuestUsername(usernameInput: string, password?: string): Promise<void> {
  let signedIn = auth.currentUser;
  const username = normalizeUsername(usernameInput);
  if (!signedIn || signedIn.isAnonymous || !signedIn.email) throw new Error('Sign in with a registered account before setting a username.');
  const email = signedIn.email;
  if (!isValidUsername(username)) throw new Error('Use 3–30 letters, numbers, dots, underscores, or hyphens.');
  if (!signedIn.providerData.some((provider) => provider.providerId === 'password')) {
    if (!password || password.length < 6) throw new Error('Set a password with at least 6 characters to enable username sign-in.');
    const linked = await linkWithCredential(signedIn, EmailAuthProvider.credential(email, password));
    signedIn = linked.user;
  }
  const lookupRef = doc(db, 'username_lookup', username);
  const profileRef = doc(db, 'guest_profiles', signedIn.uid);
  const lookup: UsernameLookup = { username, uid: signedIn.uid, email, accountType: 'guest' };
  await runTransaction(db, async (transaction) => {
    const [lookupSnapshot, profileSnapshot] = await Promise.all([
      transaction.get(lookupRef),
      transaction.get(profileRef),
    ]);
    if (profileSnapshot.exists()) throw new Error('A username has already been set for this account.');
    if (lookupSnapshot.exists()) throw new Error('That username is already taken. Try another one.');
    transaction.set(lookupRef, lookup);
    transaction.set(profileRef, { username, email });
  });
}

export async function getSandboxUsers(): Promise<StaffUser[]> {
  return readLocal<StaffUser>(KEYS.users, SEED_USERS);
}

export async function fetchSnapshotData(isSandbox: boolean): Promise<{
  rooms: Room[];
  tables: LoungeTable[];
  invoices: Invoice[];
  tickets: MaintenanceTicket[];
  attendance: AttendanceLog[];
}> {
  if (isSandbox) {
    return {
      rooms: readLocal<Room>(KEYS.rooms, SEED_ROOMS),
      tables: readLocal<LoungeTable>(KEYS.tables, SEED_TABLES),
      invoices: readLocal<Invoice>(KEYS.invoices, SEED_INVOICES),
      tickets: readLocal<MaintenanceTicket>(KEYS.tickets, SEED_TICKETS),
      attendance: readLocal<AttendanceLog>(KEYS.attendance, SEED_ATTENDANCE),
    };
  }

  const scope = await getStaffScope();
  if (!scope) throw new Error('Staff sign-in is required.');
  const [roomsSnap, tablesSnap, invoicesSnap, ticketsSnap, attSnap] = await Promise.all([
    getDepartmentCollection('rooms', scope),
    getDepartmentCollection('lounge_tables', scope),
    getDepartmentCollection('invoices', scope),
    getDepartmentCollection('maintenance_tickets', scope),
    getDepartmentCollection('attendance_logs', scope),
  ]);

  return {
    rooms: roomsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Room)),
    tables: tablesSnap.docs.map((d) => ({ id: d.id, ...d.data() } as LoungeTable)),
    invoices: invoicesSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Invoice)),
    tickets: ticketsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as MaintenanceTicket)),
    attendance: attSnap.docs.map((d) => ({ id: d.id, ...d.data() } as AttendanceLog)),
  };
}

const DASHBOARD_SOURCE_COLLECTIONS: Record<DashboardSourceKey, string> = {
  rooms: 'rooms',
  tables: 'lounge_tables',
  invoices: 'invoices',
  tickets: 'maintenance_tickets',
  attendance: 'attendance_logs',
  tasks: 'shift_tasks',
  catalog: 'catalog_items',
  portalOrders: 'portal_orders',
};

const EMPTY_DASHBOARD_DATA: DashboardSourceData = {
  rooms: [], tables: [], invoices: [], tickets: [], attendance: [], tasks: [], catalog: [], portalOrders: [],
};

function filterDashboardDataByDepartments(data: DashboardSourceData, departments: Department[], includeShared: boolean): DashboardSourceData {
  const allowed = new Set(departments);
  const hasDepartmentAccess = (department: Department | 'both') => department === 'both' ? includeShared : allowed.has(department);
  return {
    rooms: data.rooms.filter((item) => hasDepartmentAccess(item.department)),
    tables: data.tables.filter((item) => hasDepartmentAccess(item.department)),
    invoices: data.invoices.filter((item) => hasDepartmentAccess(item.department)),
    tickets: data.tickets.filter((item) => hasDepartmentAccess(item.department)),
    attendance: data.attendance.filter((item) => hasDepartmentAccess(item.department)),
    tasks: data.tasks.filter((item) => hasDepartmentAccess(item.department)),
    catalog: data.catalog.filter((item) => hasDepartmentAccess(item.department)),
    portalOrders: data.portalOrders.filter((item) => hasDepartmentAccess(item.department)),
  };
}

export async function fetchDashboardData(isSandbox: boolean, mode: OperationalMode): Promise<DashboardLoadResult> {
  const keys = Object.keys(DASHBOARD_SOURCE_COLLECTIONS) as DashboardSourceKey[];
  if (isSandbox) {
    let sandboxUser: StaffUser | undefined;
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('see2ru_v2_active_user') : null;
      if (raw) sandboxUser = JSON.parse(raw) as StaffUser;
    } catch {}
    if (!sandboxUser) throw new Error('Sandbox staff session could not be verified. Sign in again.');
    const departments = getDashboardDepartments(sandboxUser.role, sandboxUser.department, mode);
    if (!departments.length) throw new Error('This role cannot view dashboard data in the selected mode.');
    const includeShared = canViewSharedDashboardRecords(sandboxUser.role, sandboxUser.department, mode);
    const data: DashboardSourceData = {
      rooms: readLocal<Room>(KEYS.rooms, SEED_ROOMS),
      tables: readLocal<LoungeTable>(KEYS.tables, SEED_TABLES),
      invoices: readLocal<Invoice>(KEYS.invoices, SEED_INVOICES),
      tickets: readLocal<MaintenanceTicket>(KEYS.tickets, SEED_TICKETS),
      attendance: readLocal<AttendanceLog>(KEYS.attendance, SEED_ATTENDANCE),
      tasks: readLocal<ShiftTask>(KEYS.tasks, SEED_TASKS),
      catalog: readLocal<CatalogItem>(KEYS.catalog, SEED_CATALOG),
      portalOrders: readLocal<PortalOrder>(PORTAL_ORDERS_KEY, []),
    };
    return { data: filterDashboardDataByDepartments(data, departments, includeShared), errors: {}, fetchedAt: new Date().toISOString() };
  }

  const scope = await getStaffScope();
  if (!scope) throw new Error('Staff sign-in is required.');
  const departments = getDashboardDepartments(scope.role, scope.department, mode);
  if (!departments.length) throw new Error('This role cannot view dashboard data in the selected mode.');
  const includeShared = canViewSharedDashboardRecords(scope.role, scope.department, mode);

  const applicableDepartments: Record<DashboardSourceKey, Department[]> = {
    rooms: departments.filter((department) => department === 'hotel'),
    tables: departments.filter((department) => department === 'lounge'),
    invoices: departments,
    tickets: departments,
    attendance: departments,
    tasks: departments,
    catalog: departments,
    portalOrders: departments,
  };

  const results = await Promise.all(keys.map(async (key) => {
    const sourceDepartments: Array<Department | 'both'> = applicableDepartments[key].slice();
    if (includeShared && (key === 'attendance' || key === 'tasks')) sourceDepartments.push('both');
    if (!sourceDepartments.length) return { key, records: [], error: undefined };
    const departmentResults = await Promise.allSettled(sourceDepartments.map(async (department) => {
      const snapshot = await getDocs(query(collection(db, DASHBOARD_SOURCE_COLLECTIONS[key]), where('department', '==', department)));
      return snapshot.docs.map((item) => ({ ...item.data(), id: item.id }));
    }));
    const records = departmentResults.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
    const errors = departmentResults.flatMap((result) => result.status === 'rejected'
      ? [result.reason instanceof Error ? result.reason.message : 'This data could not be loaded.']
      : []);
    return { key, records, error: errors.length ? errors.join(' ') : undefined };
  }));

  const data: DashboardSourceData = { ...EMPTY_DASHBOARD_DATA };
  const errors: DashboardLoadResult['errors'] = {};
  for (const result of results) {
    Object.assign(data, { [result.key]: result.records });
    if (result.error) errors[result.key] = result.error;
  }
  return {
    data: filterDashboardDataByDepartments(data, departments, includeShared),
    errors,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchPublicCatalogData(isSandbox: boolean): Promise<{
  rooms: Room[];
  categories: CatalogCategory[];
  catalog: CatalogItem[];
}> {
  if (isSandbox) {
    return {
      rooms: readLocal<Room>(KEYS.rooms, SEED_ROOMS),
      categories: readLocal<CatalogCategory>(KEYS.categories, SEED_CATEGORIES),
      catalog: readLocal<CatalogItem>(KEYS.catalog, SEED_CATALOG),
    };
  }
  const [roomsSnap, categorySnap, catalogSnap] = await Promise.all([
    getDocs(getPublicRoomsQuery(db)),
    getDocs(query(collection(db, 'catalog_categories'), where('department', '==', 'lounge'))),
    getDocs(query(collection(db, 'catalog_items'), where('department', '==', 'lounge'))),
  ]);
  return {
    rooms: roomsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Room)),
    categories: categorySnap.docs.map((d) => ({ id: d.id, ...d.data() } as CatalogCategory)),
    catalog: catalogSnap.docs.map((d) => ({ id: d.id, ...d.data() } as CatalogItem)),
  };
}

export function getPublicRoomsQuery(database: Firestore) {
  return query(
    collection(database, 'rooms'),
    where('department', '==', 'hotel'),
    where('status', '==', 'available'),
  );
}

export async function fetchFinanceData(isSandbox: boolean): Promise<{
  categories: CatalogCategory[];
  catalog: CatalogItem[];
  invoices: Invoice[];
  expenses: ExpenseRecord[];
  reconciliations: ShiftReconciliation[];
}> {
  if (isSandbox) {
    return {
      categories: readLocal<CatalogCategory>(KEYS.categories, SEED_CATEGORIES),
      catalog: readLocal<CatalogItem>(KEYS.catalog, SEED_CATALOG),
      invoices: readLocal<Invoice>(KEYS.invoices, SEED_INVOICES),
      expenses: readLocal<ExpenseRecord>(KEYS.expenses, SEED_EXPENSES),
      reconciliations: readLocal<ShiftReconciliation>(KEYS.reconciliations, SEED_RECONCILIATIONS),
    };
  }
  const scope = await getStaffScope();
  if (!scope) throw new Error('Staff sign-in is required.');
  const [catS, itemS, invS, expS, recS] = await Promise.all([
    getDepartmentCollection('catalog_categories', scope),
    getDepartmentCollection('catalog_items', scope),
    getDepartmentCollection('invoices', scope),
    getDepartmentCollection('expenses', scope),
    getDepartmentCollection('shift_reconciliations', scope),
  ]);
  return {
    categories: catS.docs.map((d) => ({ id: d.id, ...d.data() } as CatalogCategory)),
    catalog: itemS.docs.map((d) => ({ id: d.id, ...d.data() } as CatalogItem)),
    invoices: invS.docs.map((d) => ({ id: d.id, ...d.data() } as Invoice)),
    expenses: expS.docs.map((d) => ({ id: d.id, ...d.data() } as ExpenseRecord)),
    reconciliations: recS.docs.map((d) => ({ id: d.id, ...d.data() } as ShiftReconciliation)),
  };
}

export async function saveCategory(cat: CatalogCategory, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    const list = readLocal<CatalogCategory>(KEYS.categories, SEED_CATEGORIES);
    const idx = list.findIndex((c) => c.id === cat.id);
    if (idx >= 0) list[idx] = cat;
    else list.push(cat);
    writeLocal(KEYS.categories, list);
  } else {
    await setDoc(doc(db, 'catalog_categories', cat.id), firestorePayload(cat), { merge: true });
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function deleteCategory(id: string, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    writeLocal(KEYS.categories, readLocal<CatalogCategory>(KEYS.categories, SEED_CATEGORIES).filter((c) => c.id !== id));
  } else {
    await deleteDoc(doc(db, 'catalog_categories', id));
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveCatalogItem(item: CatalogItem, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    const list = readLocal<CatalogItem>(KEYS.catalog, SEED_CATALOG);
    const idx = list.findIndex((i) => i.id === item.id);
    if (idx >= 0) list[idx] = item;
    else list.push(item);
    writeLocal(KEYS.catalog, list);
  } else {
    await setDoc(doc(db, 'catalog_items', item.id), firestorePayload(item), { merge: true });
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function adjustCatalogStock(itemId: string, delta: number, isSandbox: boolean): Promise<void> {
  if (!Number.isInteger(delta) || delta === 0) throw new Error('Stock adjustment must be a non-zero whole number.');
  if (isSandbox) {
    const items = readLocal<CatalogItem>(KEYS.catalog, SEED_CATALOG);
    const index = items.findIndex((item) => item.id === itemId);
    if (index < 0) throw new Error('Inventory item not found.');
    const nextQty = (items[index].stockQty ?? 0) + delta;
    if (nextQty < 0) throw new Error('Stock cannot go below zero. Refresh the inventory and try again.');
    items[index] = { ...items[index], stockQty: nextQty, isAvailable: nextQty > 0, ...(delta > 0 ? { lastRestockedAt: new Date().toISOString() } : {}) };
    writeLocal(KEYS.catalog, items);
  } else {
    const itemRef = doc(db, 'catalog_items', itemId);
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(itemRef);
      if (!snapshot.exists()) throw new Error('Inventory item not found.');
      const item = snapshot.data() as CatalogItem;
      const nextQty = (item.stockQty ?? 0) + delta;
      if (nextQty < 0) throw new Error('Stock cannot go below zero. Refresh the inventory and try again.');
      transaction.update(itemRef, {
        stockQty: nextQty,
        isAvailable: nextQty > 0 ? (delta > 0 ? true : item.isAvailable !== false) : false,
        ...(delta > 0 ? { lastRestockedAt: new Date().toISOString() } : {}),
      });
    });
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function setCatalogAvailability(itemId: string, isAvailable: boolean, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    const items = readLocal<CatalogItem>(KEYS.catalog, SEED_CATALOG);
    const index = items.findIndex((item) => item.id === itemId);
    if (index < 0) throw new Error('Inventory item not found.');
    if (isAvailable && (items[index].stockQty ?? 0) <= 0) throw new Error('Restock this item before making it available.');
    items[index] = { ...items[index], isAvailable };
    writeLocal(KEYS.catalog, items);
  } else {
    const itemRef = doc(db, 'catalog_items', itemId);
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(itemRef);
      if (!snapshot.exists()) throw new Error('Inventory item not found.');
      if (isAvailable && Number(snapshot.data().stockQty ?? 0) <= 0) throw new Error('Restock this item before making it available.');
      transaction.update(itemRef, { isAvailable });
    });
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function deleteCatalogItem(id: string, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    writeLocal(KEYS.catalog, readLocal<CatalogItem>(KEYS.catalog, SEED_CATALOG).filter((i) => i.id !== id));
  } else {
    await deleteDoc(doc(db, 'catalog_items', id));
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveInvoice(inv: Invoice, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    const list = readLocal<Invoice>(KEYS.invoices, SEED_INVOICES);
    list.unshift(inv);
    writeLocal(KEYS.invoices, list);
    const quantities = new Map<string, number>();
    for (const line of inv.items ?? []) {
      if (line.catalogItemId) quantities.set(line.catalogItemId, (quantities.get(line.catalogItemId) ?? 0) + line.quantity);
    }
    if (quantities.size) {
      const items = readLocal<CatalogItem>(KEYS.catalog, SEED_CATALOG).map((item) => {
        const remaining = typeof item.stockQty === 'number'
          ? Math.max(0, item.stockQty - (quantities.get(item.id) ?? 0))
          : item.stockQty;
        return { ...item, stockQty: remaining, isAvailable: typeof remaining === 'number' && remaining <= 0 ? false : item.isAvailable };
      });
      writeLocal(KEYS.catalog, items);
    }
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
    return;
  }
  const invoiceRef = doc(db, 'invoices', inv.id);
  const actorUid = auth.currentUser?.uid;
  if (!actorUid || inv.createdBy !== actorUid) throw new Error('The signed-in staff account does not match this invoice.');
  const actorSnap = await getDoc(doc(db, 'users', actorUid));
  const actor = actorSnap.data() as StaffUser | undefined;
  if (!actor || actor.status !== 'active') throw new Error('An active staff account is required.');
  const managerRoles = ['super_admin', 'hotel_manager', 'lounge_manager'];
  if ((inv.discountAmount ?? 0) > 0 && !managerRoles.includes(actor.role)) {
    throw new Error('A manager must record discounted invoices.');
  }
  if (inv.department !== 'hotel' && (inv.items ?? []).some((line) => line.isCustom) && !managerRoles.includes(actor.role)) {
    throw new Error('Custom priced invoice items require a manager.');
  }
  const uniqueItemIds = [...new Set((inv.items ?? []).flatMap((line) => line.catalogItemId ? [line.catalogItemId] : []))];
  if (uniqueItemIds.length > 20) throw new Error('An invoice can contain up to 20 inventory items.');
  const itemRefs = uniqueItemIds.map((id) => doc(db, 'catalog_items', id));
  const auditRef = doc(collection(db, 'audit_logs'));
  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(invoiceRef);
    if (existing.exists()) throw new Error('This invoice has already been recorded.');
    const [settingsSnap, ...itemSnaps] = await Promise.all([
      transaction.get(doc(db, 'settings', 'bank')),
      ...itemRefs.map((ref) => transaction.get(ref)),
    ]);
    const subtotal = (inv.items ?? []).reduce((sum, line) => sum + line.total, 0);
    const taxRate = Number(settingsSnap.exists() ? settingsSnap.data().vatPercent : 7.5) || 0;
    const expectedTax = inv.taxAmount ? Math.round(subtotal * taxRate / 100) : 0;
    if (Math.round(inv.taxAmount ?? 0) !== expectedTax ||
        Math.round(inv.subtotal ?? subtotal) !== Math.round(subtotal) ||
        Math.round(subtotal + (inv.taxAmount ?? 0) - (inv.discountAmount ?? 0)) !== Math.round(inv.amount)) {
      throw new Error('Invoice totals or VAT changed. Refresh and try again.');
    }
    const quantities = new Map<string, number>();
    for (const line of inv.items ?? []) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0 || line.unitPrice < 0 || line.total !== line.quantity * line.unitPrice) {
        throw new Error('Invoice line items are invalid.');
      }
      if (line.catalogItemId) quantities.set(line.catalogItemId, (quantities.get(line.catalogItemId) ?? 0) + line.quantity);
    }
    itemSnaps.forEach((snapshot, index) => {
      if (!snapshot.exists()) throw new Error('An invoice item no longer exists.');
      const item = snapshot.data() as CatalogItem;
      const qty = quantities.get(uniqueItemIds[index]) ?? 0;
      const line = (inv.items ?? []).find((entry) => entry.catalogItemId === uniqueItemIds[index]);
      if (item.department !== inv.department || item.isAvailable === false ||
          (typeof item.stockQty === 'number' && item.stockQty < qty) || !line || line.unitPrice !== item.price) {
        throw new Error(`Price, stock, or availability changed for ${item.name}. Refresh and try again.`);
      }
      if (typeof item.stockQty === 'number') {
        const stockQty = item.stockQty - qty;
        transaction.update(itemRefs[index], { stockQty, isAvailable: stockQty > 0 });
      }
    });
    transaction.set(invoiceRef, firestorePayload(inv));
    if ((inv.discountAmount ?? 0) > 0) {
      transaction.set(auditRef, {
        id: auditRef.id,
        department: inv.department,
        actorId: inv.createdBy,
        actorName: actor.name,
        action: 'Discounted Invoice Recorded',
        target: inv.id,
        oldValue: String(subtotal + (inv.taxAmount ?? 0)),
        newValue: String(inv.amount),
        approvedBy: actor.name,
        createdAt: new Date().toISOString(),
      });
    }
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveExpense(exp: ExpenseRecord, isSandbox: boolean): Promise<void> {
  if (!isSandbox && exp.receiptImage?.startsWith('data:image/')) {
    const imageRef = storageRef(storage, `expense-receipts/${exp.department}/${exp.id}`);
    await uploadString(imageRef, exp.receiptImage, 'data_url');
    exp = { ...exp, receiptImage: await getDownloadURL(imageRef) };
  }
  const list = readLocal<ExpenseRecord>(KEYS.expenses, SEED_EXPENSES);
    const existingIndex = list.findIndex((item) => item.id === exp.id);
    if (existingIndex >= 0) list[existingIndex] = exp;
    else list.unshift(exp);
  writeLocal(KEYS.expenses, list);
  enqueueOp({
    collection: 'expenses',
    type: 'set',
    docId: exp.id,
    payload: exp,
    department: exp.department === 'lounge' ? 'lounge' : 'hotel',
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveReconciliation(rec: ShiftReconciliation, isSandbox: boolean): Promise<void> {
  const list = readLocal<ShiftReconciliation>(KEYS.reconciliations, SEED_RECONCILIATIONS);
  list.unshift(rec);
  writeLocal(KEYS.reconciliations, list);
  enqueueOp({
    collection: 'shift_reconciliations',
    type: 'set',
    docId: rec.id,
    payload: rec,
    department: rec.department === 'lounge' ? 'lounge' : 'hotel',
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

const SEED_GUESTS: GuestProfile[] = [
  {
    id: 'g_1',
    name: 'Chief Kolawole Adeyemi',
    phone: '0803-555-0192',
    email: 'kola@adeyemiholdings.ng',
    idType: 'NIN',
    idNumber: '4491-8821-002',
    companyName: 'Adeyemi Holdings',
    lifetimeSpend: 1450000,
    corporateReceivable: 130000,
    preferredRoom: '103',
    favoriteDrink: 'Hennessy VS',
    isBlacklisted: false,
    notes: 'Prefers quiet wing, late checkout.',
  },
  {
    id: 'g_2',
    name: 'Amaka Eze',
    phone: '0809-221-4410',
    idType: 'Passport',
    idNumber: 'A09182736',
    lifetimeSpend: 380000,
    corporateReceivable: 0,
    preferredRoom: '102',
    favoriteDrink: 'Signature Cocktail',
    isBlacklisted: false,
  },
];

const SEED_TASKS: ShiftTask[] = [
  {
    id: 'tsk_1',
    department: 'hotel',
    title: 'Verify Room 104 AC repair before unlocking',
    notes: 'Technician is on site; do not mark available until inspected.',
    createdBy: 'u_hotel',
    createdByName: 'Tunde Bakare',
    assignedTo: 'anyone_on_shift',
    assignedToName: 'Anyone on Shift',
    deadline: '18:00 Today',
    status: 'pending',
    createdAt: todayIso(),
  },
];

const SEED_HR: HrProfile[] = [
  {
    staffId: 'u_hotel',
    emergencyContact: 'Mrs. Bakare (0802-111-2233)',
    guarantorName: 'Alhaji Musa',
    guarantorPhone: '0803-444-5566',
    salaryStructure: '₦180,000 / mo',
  },
  {
    staffId: 'u_lounge',
    emergencyContact: 'Ibrahim Bello (0805-999-8877)',
    guarantorName: 'Hajiya Fatima',
    guarantorPhone: '0806-777-1122',
    salaryStructure: '₦175,000 / mo',
  },
];

const SEED_REVIEWS: PerformanceReview[] = [
  {
    id: 'rev_1',
    staffId: 'u_hotel',
    reviewerName: 'Adebayo Ogunleye',
    punctuality: 5,
    service: 5,
    cashAccuracy: 5,
    notes: 'Consistent front-desk handover.',
    createdAt: todayIso(),
  },
];

export async function fetchPeopleAndFacilityData(isSandbox: boolean): Promise<{
  guests: GuestProfile[];
  tasks: ShiftTask[];
  hrProfiles: HrProfile[];
  reviews: PerformanceReview[];
  attendance: AttendanceLog[];
  tickets: MaintenanceTicket[];
  rooms: Room[];
  users: StaffUser[];
}> {
  if (isSandbox) {
    return {
      guests: readLocal<GuestProfile>(KEYS.guests, SEED_GUESTS),
      tasks: readLocal<ShiftTask>(KEYS.tasks, SEED_TASKS),
      hrProfiles: readLocal<HrProfile>(KEYS.hr, SEED_HR),
      reviews: readLocal<PerformanceReview>(KEYS.reviews, SEED_REVIEWS),
      attendance: readLocal<AttendanceLog>(KEYS.attendance, SEED_ATTENDANCE),
      tickets: readLocal<MaintenanceTicket>(KEYS.tickets, SEED_TICKETS),
      rooms: readLocal<Room>(KEYS.rooms, SEED_ROOMS),
      users: readLocal<StaffUser>(KEYS.users, SEED_USERS),
    };
  }
  const scope = await getStaffScope();
  if (!scope) throw new Error('Staff sign-in is required.');
  const canViewPeopleRecords = ['super_admin', 'auditor', 'hotel_manager', 'lounge_manager'].includes(scope.role);
  const [gS, tS, hrS, rS, aS, tkS, rmS, uS] = await Promise.all([
    canViewPeopleRecords ? getDocs(collection(db, 'guests')) : Promise.resolve(null),
    getDepartmentCollection('shift_tasks', scope),
    canViewPeopleRecords ? getDocs(collection(db, 'hr_profiles')) : Promise.resolve(null),
    canViewPeopleRecords ? getDocs(collection(db, 'performance_reviews')) : Promise.resolve(null),
    getDepartmentCollection('attendance_logs', scope),
    getDepartmentCollection('maintenance_tickets', scope),
    getDepartmentCollection('rooms', scope),
    getDepartmentCollection('users', scope),
  ]);
  return {
    guests: gS?.docs.map((d) => ({ id: d.id, ...d.data() } as GuestProfile)) ?? [],
    tasks: tS.docs.map((d) => ({ id: d.id, ...d.data() } as ShiftTask)),
    hrProfiles: hrS?.docs.map((d) => ({ ...d.data() } as HrProfile)) ?? [],
    reviews: rS?.docs.map((d) => ({ id: d.id, ...d.data() } as PerformanceReview)) ?? [],
    attendance: aS.docs.map((d) => ({ id: d.id, ...d.data() } as AttendanceLog)),
    tickets: tkS.docs.map((d) => ({ id: d.id, ...d.data() } as MaintenanceTicket)),
    rooms: rmS.docs.map((d) => ({ id: d.id, ...d.data() } as Room)),
    users: uS.docs.map((d) => ({ id: d.id, ...d.data() } as StaffUser)),
  };
}

export async function saveGuest(guest: GuestProfile, isSandbox: boolean): Promise<void> {
  const list = readLocal<GuestProfile>(KEYS.guests, SEED_GUESTS);
  const idx = list.findIndex((g) => g.id === guest.id);
  if (idx >= 0) list[idx] = guest;
  else list.unshift(guest);
  writeLocal(KEYS.guests, list);
  enqueueOp({ collection: 'guests', type: 'set', docId: guest.id, payload: guest, department: 'hotel' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function toggleAttendance(user: StaffUser, isSandbox: boolean): Promise<void> {
  const list = readLocal<AttendanceLog>(KEYS.attendance, SEED_ATTENDANCE);
  const openIdx = list.findIndex((a) => a.staffId === user.id && !a.clockOut);
  let updatedLog: AttendanceLog;
  if (openIdx >= 0) {
    updatedLog = { ...list[openIdx], clockOut: new Date().toISOString() };
    list[openIdx] = updatedLog;
  } else {
    updatedLog = {
      id: `att_${Date.now()}`,
      staffId: user.id,
      staffName: user.name,
      department: user.department,
      clockIn: new Date().toISOString(),
    };
    list.unshift(updatedLog);
  }
  writeLocal(KEYS.attendance, list);
  enqueueOp({
    collection: 'attendance_logs',
    type: 'set',
    docId: updatedLog.id,
    payload: updatedLog,
    department: user.department === 'lounge' ? 'lounge' : 'hotel',
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function toggleAttendanceWithPremisesCheck(
  user: StaffUser,
  isSandbox: boolean,
  isClockedIn: boolean,
): Promise<void> {
  if (!isClockedIn) {
    const settings = await getBankSettings(isSandbox);
    await verifyPremisesIp(settings.allowedPremisesIp);
  }
  await toggleAttendance(user, isSandbox);
}

export async function saveShiftTask(task: ShiftTask, isSandbox: boolean): Promise<void> {
  const list = readLocal<ShiftTask>(KEYS.tasks, SEED_TASKS);
  const idx = list.findIndex((t) => t.id === task.id);
  if (idx >= 0) list[idx] = task;
  else list.unshift(task);
  writeLocal(KEYS.tasks, list);
  enqueueOp({
    collection: 'shift_tasks',
    type: 'set',
    docId: task.id,
    payload: task,
    department: task.department === 'lounge' ? 'lounge' : 'hotel',
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveMaintenanceTicket(
  ticket: MaintenanceTicket,
  isSandbox: boolean
): Promise<void> {
  if (!isSandbox) {
    const ticketRef = doc(db, 'maintenance_tickets', ticket.id);
    const actorUid = auth.currentUser?.uid;
    if (!actorUid) throw new Error('Sign in to update maintenance tickets.');
    const actorSnap = await getDoc(doc(db, 'users', actorUid));
    const actor = actorSnap.data() as StaffUser | undefined;
    if (!actor || actor.status !== 'active') throw new Error('An active staff account is required.');
    const auditRef = doc(collection(db, 'audit_logs'));
    await runTransaction(db, async (transaction) => {
      const existing = await transaction.get(ticketRef);
      if (existing.exists() && !['super_admin', 'hotel_manager', 'lounge_manager'].includes(actor.role)) {
        throw new Error('Manager access is required to update a ticket.');
      }
      if (existing.exists() && existing.data().status === 'resolved') throw new Error('Resolved tickets cannot be reopened.');
      const roomRef = ticket.roomId ? doc(db, 'rooms', ticket.roomId) : null;
      const room = roomRef ? await transaction.get(roomRef) : null;
      if (roomRef && (!room?.exists() || ticket.department !== 'hotel')) throw new Error('The linked room is invalid.');
      transaction.set(ticketRef, firestorePayload({
        ...ticket,
        reportedByName: existing.exists() ? existing.data().reportedByName : actor.name,
        createdAt: existing.exists() ? existing.data().createdAt : ticket.createdAt,
        updatedBy: actorUid,
      }), { merge: true });
      if (roomRef && room?.data()?.status !== 'maintenance') transaction.update(roomRef, { status: 'maintenance' });
      if (existing.exists() && existing.data().status !== ticket.status) {
        transaction.set(auditRef, {
          id: auditRef.id, department: ticket.department, actorId: actorUid, actorName: actor.name,
          actorRole: actor.role, action: 'Maintenance Ticket Updated', target: ticket.id,
          oldValue: existing.data().status, newValue: ticket.status, createdAt: new Date().toISOString(),
        });
      }
    });
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
    return;
  }
  const list = readLocal<MaintenanceTicket>(KEYS.tickets, SEED_TICKETS);
  const idx = list.findIndex((t) => t.id === ticket.id);
  if (idx >= 0) list[idx] = ticket;
  else list.unshift(ticket);
  writeLocal(KEYS.tickets, list);

  // Room Readiness Sync: mark room as 'maintenance' when ticket is opened
  if (ticket.roomId && ticket.status !== 'resolved') {
    const rooms = readLocal<Room>(KEYS.rooms, SEED_ROOMS).map((r) =>
      r.id === ticket.roomId ? { ...r, status: 'maintenance' as const } : r
    );
    writeLocal(KEYS.rooms, rooms);
  }
  enqueueOp({ collection: 'maintenance_tickets', type: 'set', docId: ticket.id, payload: ticket, department: 'hotel' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function resolveMaintenanceTicket(
  ticket: MaintenanceTicket,
  repairCost: number,
  actor: StaffUser,
  isSandbox: boolean
): Promise<void> {
  if (!['super_admin', 'hotel_manager', 'lounge_manager'].includes(actor.role)) {
    throw new Error('A manager account is required to resolve a maintenance ticket.');
  }
  if (isSandbox) {
    if (repairCost > 0) {
      await saveExpense({
        id: `maintenance_${ticket.id}`,
        department: ticket.department,
        category: 'Repairs & Maintenance',
        description: `Repair: ${ticket.title}`,
        amount: repairCost,
        createdAt: new Date().toISOString(),
        createdBy: actor.id,
      }, true);
    }
    await saveMaintenanceTicket({ ...ticket, status: 'resolved', repairCost }, true);
    return;
  }
  const ticketRef = doc(db, 'maintenance_tickets', ticket.id);
  const expenseRef = doc(db, 'expenses', `maintenance_${ticket.id}`);
  const auditRef = doc(collection(db, 'audit_logs'));
  await runTransaction(db, async (transaction) => {
    const ticketSnap = await transaction.get(ticketRef);
    if (!ticketSnap.exists()) throw new Error('Maintenance ticket not found.');
    const current = ticketSnap.data() as MaintenanceTicket;
    if (current.status === 'resolved') throw new Error('Ticket is already resolved.');
    const expenseSnap = repairCost > 0 ? await transaction.get(expenseRef) : null;
    if (expenseSnap?.exists()) throw new Error('A repair expense was already recorded for this ticket.');
    transaction.update(ticketRef, { status: 'resolved', repairCost });
    if (repairCost > 0) {
      transaction.set(expenseRef, {
        id: expenseRef.id, department: current.department, category: 'Repairs & Maintenance',
        description: `Repair: ${current.title}`, amount: repairCost,
        createdAt: new Date().toISOString(), createdBy: actor.id, maintenanceTicketId: ticket.id,
      });
    }
    transaction.set(auditRef, {
      id: auditRef.id, department: current.department, actorId: actor.id, actorName: actor.name,
      actorRole: actor.role, action: 'Maintenance Ticket Resolved', target: ticket.id,
      oldValue: current.status, newValue: `resolved (₦${repairCost})`, createdAt: new Date().toISOString(),
    });
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function updateRoomStatus(
  roomId: string,
  status: Room['status'],
  isSandbox: boolean
): Promise<void> {
  const rooms = readLocal<Room>(KEYS.rooms, SEED_ROOMS).map((r) =>
    r.id === roomId ? { ...r, status } : r
  );
  writeLocal(KEYS.rooms, rooms);
  enqueueOp({ collection: 'rooms', type: 'update', docId: roomId, payload: { status }, department: 'hotel' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function savePerformanceReview(
  review: PerformanceReview,
  isSandbox: boolean
): Promise<void> {
  const list = readLocal<PerformanceReview>(KEYS.reviews, SEED_REVIEWS);
  list.unshift(review);
  writeLocal(KEYS.reviews, list);
  enqueueOp({ collection: 'performance_reviews', type: 'set', docId: review.id, payload: review, department: 'both' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveHrProfile(profile: HrProfile, isSandbox: boolean): Promise<void> {
  const list = readLocal<HrProfile>(KEYS.hr, SEED_HR);
  const index = list.findIndex((item) => item.staffId === profile.staffId);
  if (index >= 0) list[index] = profile;
  else list.unshift(profile);
  writeLocal(KEYS.hr, list);
  enqueueOp({ collection: 'hr_profiles', type: 'set', docId: profile.staffId, payload: profile, department: 'both' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

const SEED_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'aud_1',
    department: 'hotel',
    actorName: 'Tunde Bakare',
    actorRole: 'hotel_manager',
    action: 'Room Status Updated',
    target: 'Room 104',
    oldValue: 'available',
    newValue: 'maintenance',
    createdAt: todayIso(),
  },
];

export async function fetchAuditLogs(isSandbox: boolean): Promise<AuditLog[]> {
  if (isSandbox) {
    return readLocal<AuditLog>(KEYS.auditLogs, SEED_AUDIT_LOGS);
  }
  const scope = await getStaffScope();
  if (!scope) throw new Error('Staff sign-in is required.');
  const snap = scope.role === 'super_admin' || scope.role === 'auditor' || scope.department === 'both'
    ? await getDocs(collection(db, 'audit_logs'))
    : await getDocs(query(collection(db, 'audit_logs'), where('department', '==', scope.department)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditLog));
}

export async function appendAuditLog(log: AuditLog, isSandbox: boolean): Promise<void> {
  if (!isSandbox) {
    throw new Error('Audit events can only be written by trusted server operations.');
  }
  const list = readLocal<AuditLog>(KEYS.auditLogs, SEED_AUDIT_LOGS);
  list.unshift(log);
  writeLocal(KEYS.auditLogs, list);
  enqueueOp({
    collection: 'audit_logs',
    type: 'set',
    docId: log.id,
    payload: log,
    department: log.department === 'lounge' ? 'lounge' : 'hotel',
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function voidInvoiceWithAudit(
  invoice: Invoice,
  actor: StaffUser,
  isSandbox: boolean
): Promise<void> {
  if (!['super_admin', 'hotel_manager', 'lounge_manager'].includes(actor.role)) {
    throw new Error('A manager account is required to void an invoice.');
  }
  if (!isSandbox) {
    const invoiceRef = doc(db, 'invoices', invoice.id);
    const auditRef = doc(collection(db, 'audit_logs'));
    await runTransaction(db, async (transaction) => {
      const invoiceSnap = await transaction.get(invoiceRef);
      if (!invoiceSnap.exists()) throw new Error('Invoice not found.');
      const current = invoiceSnap.data() as Invoice;
      if (current.status === 'voided') throw new Error('Invoice is already voided.');
      transaction.update(invoiceRef, { status: 'voided', voidedAt: new Date().toISOString(), voidedBy: actor.id });
      transaction.set(auditRef, {
        id: auditRef.id, department: current.department, actorId: actor.id, actorName: actor.name,
        actorRole: actor.role, action: 'Invoice Voided', target: invoice.id,
        oldValue: `${current.status ?? 'paid'} (₦${current.amount.toLocaleString('en-NG')})`,
        newValue: 'voided', approvedBy: actor.name, createdAt: new Date().toISOString(),
      });
    });
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
    return;
  }
  const list = readLocal<Invoice>(KEYS.invoices, SEED_INVOICES).map((i) =>
    i.id === invoice.id ? { ...i, status: 'voided' as const } : i
  );
  writeLocal(KEYS.invoices, list);
  enqueueOp({
    collection: 'invoices',
    type: 'update',
    docId: invoice.id,
    payload: { status: 'voided' },
    department: invoice.department === 'lounge' ? 'lounge' : 'hotel',
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));

  await appendAuditLog(
    {
      id: `aud_${Date.now()}`,
      department: invoice.department,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'Invoice Voided',
      target: invoice.id,
      oldValue: `${invoice.status ?? 'paid'} (₦${invoice.amount.toLocaleString('en-NG')})`,
      newValue: 'voided',
      actorId: actor.id,
      approvedBy: actor.name,
      createdAt: new Date().toISOString(),
    },
    isSandbox
  );
}

export async function saveRoom(room: Room, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    const rooms = readLocal<Room>(KEYS.rooms, SEED_ROOMS);
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms[idx] = room;
    else rooms.push(room);
    writeLocal(KEYS.rooms, rooms);
  } else {
    await setDoc(doc(db, 'rooms', room.id), firestorePayload(room), { merge: true });
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveLoungeTable(table: LoungeTable, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    const tables = readLocal<LoungeTable>(KEYS.tables, SEED_TABLES);
    const idx = tables.findIndex((t) => t.id === table.id);
    if (idx >= 0) tables[idx] = table;
    else tables.push(table);
    writeLocal(KEYS.tables, tables);
  } else {
    await setDoc(doc(db, 'lounge_tables', table.id), firestorePayload(table), { merge: true });
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

const BANK_KEY = 'see2ru_v2_bank_settings';
const PORTAL_ORDERS_KEY = 'see2ru_v2_portal_orders';

const DEFAULT_BANK: BankSettings = {
  bankName: 'Zenith Bank PLC',
  accountNumber: '1012345678',
  accountName: 'SEE2RU Hospitality Ltd',
  instructions: 'Use your Room/Table number or Name as transfer narration.',
  restockMode: false,
};

export async function getBankSettings(isSandbox: boolean): Promise<BankSettings> {
  // Sandbox and signed-out screens must not read the staff-only Firestore document.
  if (isSandbox || !auth.currentUser) {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(BANK_KEY);
      if (raw) {
        try {
          return { ...DEFAULT_BANK, ...(JSON.parse(raw) as Partial<BankSettings>) };
        } catch {}
      }
    }
    return DEFAULT_BANK;
  }
  try {
    const snap = await getDoc(doc(db, 'settings', 'bank'));
    if (snap.exists()) {
      const data = snap.data() as BankSettings;
      if (typeof window !== 'undefined') {
        localStorage.setItem(BANK_KEY, JSON.stringify(data));
      }
      return data;
    }
  } catch (err) {
    console.warn('Unable to fetch settings from Firestore, using local fallback:', err);
  }

  if (typeof window !== 'undefined') {
    const raw = localStorage.getItem(BANK_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as BankSettings;
      } catch {}
    }
  }
  return DEFAULT_BANK;
}

export async function getPortalBankSettings(isSandbox: boolean): Promise<BankSettings> {
  if (isSandbox) return getBankSettings(true);
  const snap = await getDoc(doc(db, 'public_settings', 'portal'));
  return snap.exists()
    ? { ...DEFAULT_BANK, ...snap.data() } as BankSettings
    : { ...DEFAULT_BANK, bankName: '', accountNumber: '', accountName: '' };
}

export async function saveBankSettings(settings: BankSettings, isSandbox: boolean): Promise<void> {
  if (!isSandbox) {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'bank'), { ...settings, managerPin: deleteField() }, { merge: true });
    batch.set(doc(db, 'public_settings', 'portal'), {
      bankName: settings.bankName,
      accountNumber: settings.accountNumber,
      accountName: settings.accountName,
      instructions: settings.instructions,
      propertyName: settings.propertyName,
      supportPhone: settings.supportPhone,
    }, { merge: true });
    await batch.commit();
  }
  if (typeof window !== 'undefined') {
    localStorage.setItem(BANK_KEY, JSON.stringify(settings));
    window.dispatchEvent(new Event('see2ru_local_update'));
  }
}

export async function fetchPortalOrders(isSandbox: boolean): Promise<PortalOrder[]> {
  if (isSandbox) {
    return readLocal<PortalOrder>(PORTAL_ORDERS_KEY, []);
  }
  const signedIn = auth.currentUser;
  const scope = await getStaffScope();
  const audience = getPortalOrdersAudience({ uid: signedIn?.uid, hasStaffProfile: Boolean(scope) });
  if (audience === 'missing') throw new Error('Sign in to view your orders.');
  if (audience === 'guest') {
    const snap = await getDocs(query(collection(db, 'portal_orders'), where('ownerUid', '==', signedIn!.uid)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as PortalOrder));
  }
  const snap = scope!.role === 'super_admin' || scope!.role === 'auditor' || scope!.department === 'both'
    ? await getDocs(collection(db, 'portal_orders'))
    : await getDocs(query(collection(db, 'portal_orders'), where('department', '==', scope!.department)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as PortalOrder));
}

/** Fetch only the signed-in guest's order history for the public portal. */
export async function fetchGuestPortalOrderHistory(): Promise<PortalOrder[]> {
  const guestUid = auth.currentUser?.uid;
  if (!guestUid) throw new Error('Sign in to view your order history.');
  const snap = await getDocs(
    query(collection(db, 'portal_orders'), where('ownerUid', '==', guestUid))
  );
  return snap.docs
    .map((orderDoc) => ({ id: orderDoc.id, ...orderDoc.data() } as PortalOrder))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function syncPaidHotelBookingsToRooms(isSandbox: boolean): Promise<void> {
  const orders = await fetchPortalOrders(isSandbox);
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const activeBookings = orders.filter((order) => {
    if (order.department !== 'hotel' || order.status !== 'paid' || !order.roomId || !order.checkInDate || !order.nights) return false;
    const end = new Date(`${order.checkInDate}T00:00:00.000Z`);
    end.setUTCDate(end.getUTCDate() + Number(order.nights));
    return order.checkInDate <= todayKey && end.toISOString().slice(0, 10) > todayKey;
  });
  for (const order of activeBookings) {
    if (isSandbox) {
      const room = readLocal<Room>(KEYS.rooms, SEED_ROOMS).find((candidate) => candidate.id === order.roomId);
      if (room?.status === 'available') {
        const start = new Date(`${order.checkInDate}T00:00:00.000Z`);
        const line = (order.items ?? []).find((item) => item.categoryName === 'Room Nights');
        await saveRoom({ ...room, status: 'occupied', guestName: order.customerName, guestPhone: order.customerPhone, guestLocation: order.customerLocation ?? '', stayNights: Number(order.nights), stayNightlyRate: line?.unitPrice ?? room.rate, guestCharges: [], occupiedSince: start.toISOString(), expectedCheckout: new Date(start.getTime() + Number(order.nights) * 86400000).toISOString() }, true);
      }
      continue;
    }
    const roomRef = doc(db, 'rooms', order.roomId!);
    await runTransaction(db, async (transaction) => {
      const [orderSnapshot, roomSnapshot] = await Promise.all([
        transaction.get(doc(db, 'portal_orders', order.id)),
        transaction.get(roomRef),
      ]);
      if (!orderSnapshot.exists() || !roomSnapshot.exists()) return;
      const currentOrder = orderSnapshot.data() as PortalOrder;
      const room = roomSnapshot.data() as Room;
      if (currentOrder.status !== 'paid' || currentOrder.department !== 'hotel' || room.status !== 'available') return;
      const start = new Date(`${currentOrder.checkInDate}T00:00:00.000Z`);
      const roomLine = (currentOrder.items ?? []).find((item) => item.categoryName === 'Room Nights');
      transaction.update(roomRef, {
        status: 'occupied', guestName: currentOrder.customerName, guestPhone: currentOrder.customerPhone,
        guestLocation: currentOrder.customerLocation ?? '', stayNights: Number(currentOrder.nights),
        stayNightlyRate: roomLine?.unitPrice ?? room.rate, guestCharges: [], occupiedSince: start.toISOString(),
        expectedCheckout: new Date(start.getTime() + Number(currentOrder.nights) * 86400000).toISOString(),
      });
    });
  }
}

export async function submitPortalOrder(order: PortalOrder, isSandbox: boolean): Promise<PortalOrder> {
  order = {
    ...order,
    id: sanitizeGuestText(order.id, 80),
    customerName: sanitizeGuestText(order.customerName, 80),
    customerPhone: sanitizeGuestText(order.customerPhone, 30),
    customerLocation: order.customerLocation ? sanitizeGuestText(order.customerLocation, 160) : undefined,
    tableOrRoom: sanitizeGuestText(order.tableOrRoom, 100),
    itemsSummary: sanitizeGuestText(order.itemsSummary, 1000),
  };
  if (order.customerName.length < 2 || order.customerPhone.length < 5 || !/^[0-9+(). -]+$/.test(order.customerPhone) || !order.id) {
    throw new Error('Enter a valid name and phone number before submitting.');
  }
  if (order.department === 'hotel' && !order.customerLocation) {
    throw new Error('Enter your location or address before submitting the room booking.');
  }
  if (isSandbox) {
    const sandboxOrders = readLocal<PortalOrder>(PORTAL_ORDERS_KEY, []);
    const existingOrder = sandboxOrders.find((candidate) => candidate.id === order.id);
    if (existingOrder) return existingOrder;
    sandboxOrders.unshift(order);
    writeLocal(PORTAL_ORDERS_KEY, sandboxOrders);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
    return order;
  }
  const guestUid = auth.currentUser?.uid;
  if (!guestUid) throw new Error('Guest sign-in is required.');
  const orderRef = doc(db, 'portal_orders', order.id);
  const rateRef = doc(db, 'portal_rate_limits', guestUid);
  const savedOrder = await runTransaction(db, async (transaction) => {
    const [existingOrderSnap, rateSnap] = await Promise.all([
      transaction.get(orderRef),
      transaction.get(rateRef),
    ]);
    if (existingOrderSnap.exists()) {
      const existingOrder = existingOrderSnap.data() as PortalOrder;
      if (existingOrder.ownerUid !== guestUid) throw new Error('This booking request could not be verified. Please start a new order.');
      return { ...existingOrder, id: orderRef.id };
    }
    const rate = rateSnap.exists() ? rateSnap.data() : {};
    const nowMs = Date.now();
    const windowStart = Number(rate.windowStartMs ?? 0);
    const count = nowMs - windowStart < 60 * 60 * 1000 ? Number(rate.count ?? 0) : 0;
    if (count >= 6) throw new Error('Too many requests. Please try again later.');
    const lines: Invoice['items'] = [];
    let tableOrRoom = order.tableOrRoom;
    if (order.department === 'hotel') {
      if (!order.roomId || !order.checkInDate || !Number.isInteger(order.nights) || !order.nights || order.nights > 30) {
        throw new Error('Room request details are invalid.');
      }
      const roomRef = doc(db, 'rooms', order.roomId);
      const roomSnap = await transaction.get(roomRef);
      if (!roomSnap.exists() || roomSnap.data().department !== 'hotel' || roomSnap.data().status !== 'available') {
        throw new Error('That room is no longer available.');
      }
      const start = new Date(`${order.checkInDate}T00:00:00.000Z`);
      const end = new Date(start.getTime() + Number(order.nights) * 86400000);
      const stayDates = Array.from({ length: Number(order.nights) }, (_, index) => {
        const date = new Date(start.getTime() + index * 86400000).toISOString().slice(0, 10);
        return { date, ref: doc(db, 'room_booking_locks', `${order.roomId}_${date}`) };
      });
      const lockSnaps = await Promise.all(stayDates.map(({ ref }) => transaction.get(ref)));
      if (lockSnaps.some((snapshot) => snapshot.exists() && Number(snapshot.data().expiresAtMs) > nowMs)) {
        throw new Error('That room is already requested or booked for one or more selected dates.');
      }
      const room = roomSnap.data() as Room;
      lines.push({ id: `room-${room.id}`, categoryName: 'Room Nights', name: sanitizeGuestText(`${room.type} Room ${room.number} (${order.nights} nights)`, 160), quantity: Number(order.nights), unitPrice: room.rate, total: room.rate * Number(order.nights), isCustom: false });
      const addons = [
        { id: 'addon_breakfast', name: 'Continental Breakfast', price: 12500 },
        { id: 'addon_shuttle', name: 'Airport Shuttle Pickup', price: 20000 },
        { id: 'addon_late', name: 'Late Checkout', price: 25000 },
        { id: 'addon_laundry', name: 'Express Laundry Bag', price: 8500 },
      ];
      for (const addonId of order.addonIds ?? []) {
        const addon = addons.find((item) => item.id === addonId);
        if (!addon) throw new Error('A room add-on is invalid.');
        lines.push({ id: addon.id, categoryName: 'Room Add-on', name: sanitizeGuestText(addon.name, 120), quantity: 1, unitPrice: addon.price, total: addon.price, isCustom: false });
      }
      tableOrRoom = `Room ${room.number} (${order.checkInDate}, ${order.nights} Night${Number(order.nights) > 1 ? 's' : ''})`;
    } else {
      const quantities = order.itemQuantities ?? [];
      if (!quantities.length || quantities.length > 40) throw new Error('A lounge order can contain up to 40 different items.');
      const uniqueIds = [...new Set(quantities.map((item) => item.itemId))];
      const itemSnaps = await Promise.all(uniqueIds.map((id) => transaction.get(doc(db, 'catalog_items', id))));
      for (const snapshot of itemSnaps) {
        const item = snapshot.data() as CatalogItem | undefined;
        const quantity = quantities.filter((entry) => entry.itemId === snapshot.id).reduce((sum, entry) => sum + entry.quantity, 0);
        if (!item || item.department !== 'lounge' || item.isAvailable === false || (item.stockQty != null && item.stockQty < quantity)) {
          throw new Error('A lounge item is no longer available in that quantity.');
        }
        lines.push({ id: `line-${snapshot.id}`, catalogItemId: snapshot.id, categoryName: item.categoryId, name: sanitizeGuestText(item.name, 120), quantity, unitPrice: item.price, total: item.price * quantity, isCustom: false });
      }
    }
    const amount = lines.reduce((sum, line) => sum + line.total, 0);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Order total is invalid.');
    const result: PortalOrder = {
      ...order,
      id: orderRef.id,
      ownerUid: guestUid,
      tableOrRoom,
      items: lines,
      amount,
      itemsSummary: sanitizeGuestText(lines.map((line) => `${line.quantity}x ${line.name}`).join(', '), 1000),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    transaction.set(orderRef, firestoreCreatePayload(result));
    if (order.department === 'hotel' && order.roomId && order.checkInDate && order.nights) {
      for (let index = 0; index < order.nights; index += 1) {
        const date = new Date(`${order.checkInDate}T00:00:00.000Z`);
        date.setUTCDate(date.getUTCDate() + index);
        const lockRef = doc(db, 'room_booking_locks', `${order.roomId}_${date.toISOString().slice(0, 10)}`);
        transaction.set(lockRef, {
          roomId: order.roomId,
          date: date.toISOString().slice(0, 10),
          expiresAtMs: nowMs + 30 * 60 * 1000,
          status: 'pending',
        });
      }
    }
    transaction.set(rateRef, { windowStartMs: count ? windowStart : nowMs, count: count + 1 });
    return result;
  });
  const list = readLocal<PortalOrder>(PORTAL_ORDERS_KEY, []);
  list.unshift(savedOrder);
  writeLocal(PORTAL_ORDERS_KEY, list.slice(0, 20));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
  return savedOrder;
}

type LoungePrepAction = 'start5' | 'start10' | 'pause' | 'resume' | 'ready' | 'completeIfDue';

function buildLoungeReadyNotification(order: PortalOrder): AppNotification {
  return {
    id: `portal_ready_${order.id}`,
    recipient: 'guest',
    orderId: order.id,
    ...(order.ownerUid ? { ownerUid: order.ownerUid } : {}),
    title: 'Lounge order ready',
    message: `Your order for ${sanitizeGuestText(order.tableOrRoom, 100)} is ready.`,
    read: false,
    createdAt: new Date().toISOString(),
  };
}

/** Persist a lounge preparation countdown and notify its guest exactly once when ready. */
export async function updateLoungePrepTimer(
  orderId: string,
  action: LoungePrepAction,
  isSandbox: boolean,
): Promise<boolean> {
  const now = Date.now();
  if (isSandbox) {
    const orders = readLocal<PortalOrder>(PORTAL_ORDERS_KEY, []);
    const index = orders.findIndex((order) => order.id === orderId);
    if (index < 0) throw new Error('Lounge order not found.');
    const current = orders[index];
    if (current.department !== 'lounge' || current.status !== 'paid') throw new Error('Only paid lounge orders can use preparation timers.');
    const notifications = readLocal<AppNotification>(NOTIFS_KEY, []);
    const readyNotification = buildLoungeReadyNotification(current);
    const addReadyNotification = () => {
      if (current.ownerUid && !notifications.some((item) => item.id === readyNotification.id)) notifications.unshift(readyNotification);
    };
    let completed = false;
    if (action === 'start5' || action === 'start10') {
      if (current.prepStatus === 'ready') throw new Error('This order is already marked ready.');
      const duration = action === 'start5' ? 5 * 60_000 : 10 * 60_000;
      orders[index] = { ...current, prepStatus: 'running', prepReadyAtMs: now + duration, prepRemainingMs: duration, prepReadyNotifiedAt: undefined };
    } else if (action === 'pause' && current.prepStatus === 'running') {
      const remaining = Math.max(0, Number(current.prepReadyAtMs ?? now) - now);
      if (remaining === 0) {
        orders[index] = { ...current, prepStatus: 'ready', prepReadyAtMs: 0, prepRemainingMs: 0, prepReadyNotifiedAt: new Date(now).toISOString() };
        addReadyNotification();
        completed = true;
      } else orders[index] = { ...current, prepStatus: 'paused', prepReadyAtMs: 0, prepRemainingMs: remaining };
    } else if (action === 'resume' && current.prepStatus === 'paused') {
      const remaining = Math.max(0, Number(current.prepRemainingMs ?? 0));
      if (remaining === 0) {
        orders[index] = { ...current, prepStatus: 'ready', prepReadyAtMs: 0, prepRemainingMs: 0, prepReadyNotifiedAt: new Date(now).toISOString() };
        addReadyNotification();
        completed = true;
      } else orders[index] = { ...current, prepStatus: 'running', prepReadyAtMs: now + remaining, prepRemainingMs: remaining };
    } else if (action === 'ready') {
      if (current.prepStatus !== 'ready') {
        orders[index] = { ...current, prepStatus: 'ready', prepReadyAtMs: 0, prepRemainingMs: 0, prepReadyNotifiedAt: new Date(now).toISOString() };
        addReadyNotification();
        completed = true;
      }
    } else if (action === 'completeIfDue' && current.prepStatus === 'running' && Number(current.prepReadyAtMs ?? Infinity) <= now) {
      orders[index] = { ...current, prepStatus: 'ready', prepReadyAtMs: 0, prepRemainingMs: 0, prepReadyNotifiedAt: new Date(now).toISOString() };
      addReadyNotification();
      completed = true;
    }
    writeLocal(PORTAL_ORDERS_KEY, orders);
    if (completed) writeLocal(NOTIFS_KEY, notifications.slice(0, 40));
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
    return completed;
  }

  const orderRef = doc(db, 'portal_orders', orderId);
  const notificationRef = doc(db, 'notifications', `portal_ready_${orderId}`);
  return runTransaction(db, async (transaction) => {
    const [orderSnap, notificationSnap] = await Promise.all([
      transaction.get(orderRef),
      transaction.get(notificationRef),
    ]);
    if (!orderSnap.exists()) throw new Error('Lounge order not found.');
    const current = { ...orderSnap.data(), id: orderSnap.id } as PortalOrder;
    if (current.department !== 'lounge' || current.status !== 'paid') throw new Error('Only paid lounge orders can use preparation timers.');
    const timestamp = new Date(now).toISOString();
    let update: Partial<PortalOrder> | null = null;
    let completed = false;
    if (action === 'start5' || action === 'start10') {
      if (current.prepStatus === 'ready') throw new Error('This order is already marked ready.');
      const duration = action === 'start5' ? 5 * 60_000 : 10 * 60_000;
      update = { prepStatus: 'running', prepReadyAtMs: now + duration, prepRemainingMs: duration };
      transaction.update(orderRef, { ...update, prepReadyNotifiedAt: deleteField() });
      return false;
    }
    if (action === 'pause' && current.prepStatus === 'running') {
      const remaining = Math.max(0, Number(current.prepReadyAtMs ?? now) - now);
      if (remaining > 0) {
        transaction.update(orderRef, { prepStatus: 'paused', prepReadyAtMs: 0, prepRemainingMs: remaining });
        return false;
      }
      update = { prepStatus: 'ready', prepReadyAtMs: 0, prepRemainingMs: 0, prepReadyNotifiedAt: timestamp };
      completed = true;
    } else if (action === 'resume' && current.prepStatus === 'paused') {
      const remaining = Math.max(0, Number(current.prepRemainingMs ?? 0));
      if (remaining > 0) {
        transaction.update(orderRef, { prepStatus: 'running', prepReadyAtMs: now + remaining, prepRemainingMs: remaining });
        return false;
      }
      update = { prepStatus: 'ready', prepReadyAtMs: 0, prepRemainingMs: 0, prepReadyNotifiedAt: timestamp };
      completed = true;
    } else if (action === 'ready') {
      if (current.prepStatus === 'ready') return false;
      update = { prepStatus: 'ready', prepReadyAtMs: 0, prepRemainingMs: 0, prepReadyNotifiedAt: timestamp };
      completed = true;
    } else if (action === 'completeIfDue') {
      if (current.prepStatus !== 'running' || Number(current.prepReadyAtMs ?? Infinity) > now) return false;
      update = { prepStatus: 'ready', prepReadyAtMs: 0, prepRemainingMs: 0, prepReadyNotifiedAt: timestamp };
      completed = true;
    }
    if (!update) return false;
    transaction.update(orderRef, update);
    if (current.ownerUid && !notificationSnap.exists()) transaction.set(notificationRef, buildLoungeReadyNotification(current));
    return completed;
  });
}

export async function updatePortalOrderStatus(
  order: PortalOrder,
  status: 'paid' | 'denied',
  actor: StaffUser,
  isSandbox: boolean
): Promise<void> {
  if (!isSandbox) {
    const orderRef = doc(db, 'portal_orders', order.id);
    const invoiceRef = doc(db, 'invoices', `portal_${order.id}`);
    const auditRef = doc(collection(db, 'audit_logs'));
    await runTransaction(db, async (transaction) => {
      const orderSnap = await transaction.get(orderRef);
      if (!orderSnap.exists()) throw new Error('Portal order not found.');
      const current = { ...orderSnap.data(), id: orderSnap.id } as PortalOrder;
      if (current.status !== 'pending') throw new Error('This order has already been resolved.');
      const inventoryLines = status === 'paid' && current.department === 'lounge'
        ? (current.items ?? []).filter((line) => line.catalogItemId)
        : [];
      const itemIds = [...new Set(inventoryLines.flatMap((line) => line.catalogItemId ? [line.catalogItemId] : []))];
      const itemRefs = itemIds.map((id) => doc(db, 'catalog_items', id));
      const itemSnaps = await Promise.all(itemRefs.map((ref) => transaction.get(ref)));
      const stayLocks = current.department === 'hotel' && current.roomId && current.checkInDate && current.nights
        ? Array.from({ length: current.nights }, (_, index) => {
            const date = new Date(`${current.checkInDate}T00:00:00.000Z`);
            date.setUTCDate(date.getUTCDate() + index);
            return doc(db, 'room_booking_locks', `${current.roomId}_${date.toISOString().slice(0, 10)}`);
          })
        : [];
      const stayLockSnaps = await Promise.all(stayLocks.map((ref) => transaction.get(ref)));
      const bookedRoomRef = status === 'paid' && current.department === 'hotel' && current.roomId
        ? doc(db, 'rooms', current.roomId)
        : null;
      const bookedRoomSnap = bookedRoomRef ? await transaction.get(bookedRoomRef) : null;
      if (status === 'paid') {
        const priorInvoice = await transaction.get(invoiceRef);
        if (priorInvoice.exists()) throw new Error('An invoice already exists for this order.');
      }
      if (bookedRoomRef && bookedRoomSnap) {
        if (!bookedRoomSnap.exists()) throw new Error('The room for this booking no longer exists.');
        const bookedRoom = bookedRoomSnap.data() as Room;
        if (bookedRoom.department !== 'hotel' || bookedRoom.status !== 'available') {
          throw new Error('This room is no longer available. Refresh the booking and choose an available room.');
        }
        const checkIn = new Date(`${current.checkInDate}T00:00:00.000Z`);
        const checkout = new Date(checkIn.getTime() + Number(current.nights) * 86400000);
        const roomLine = (current.items ?? []).find((line) => line.categoryName === 'Room Nights');
        transaction.update(bookedRoomRef, {
          status: 'occupied',
          guestName: current.customerName,
          guestPhone: current.customerPhone,
          guestLocation: current.customerLocation ?? '',
          stayNights: Number(current.nights),
          stayNightlyRate: roomLine?.unitPrice ?? bookedRoom.rate,
          guestCharges: [],
          occupiedSince: checkIn.toISOString(),
          expectedCheckout: checkout.toISOString(),
        });
      }
      itemSnaps.forEach((snapshot, index) => {
        const item = snapshot.data() as CatalogItem | undefined;
        const qty = inventoryLines.filter((line) => line.catalogItemId === itemIds[index]).reduce((sum, line) => sum + line.quantity, 0);
        if (!item || item.department !== 'lounge') throw new Error('An ordered lounge item no longer exists. Refresh the order list.');
        if (item.isAvailable === false) throw new Error(`${item.name} is marked unavailable. Check stock and update the order.`);
        if (item.stockQty != null && item.stockQty < qty) throw new Error(`Only ${item.stockQty} ${item.unit ?? 'unit'} of ${item.name} remain; this order needs ${qty}. Restock or contact the guest.`);
        if (typeof item.stockQty === 'number') {
          const stockQty = item.stockQty - qty;
          transaction.update(itemRefs[index], { stockQty, isAvailable: stockQty > 0 });
        }
      });
      transaction.update(orderRef, { status, resolvedBy: actor.id, resolvedAt: new Date().toISOString() });
      stayLocks.forEach((ref, index) => {
        if (status === 'paid') transaction.update(ref, { expiresAtMs: Number.MAX_SAFE_INTEGER, status: 'paid' });
        else if (stayLockSnaps[index].exists()) transaction.delete(ref);
      });
      if (status === 'paid') {
        transaction.set(invoiceRef, firestoreCreatePayload({
          id: invoiceRef.id, department: current.department, amount: current.amount, amountPaid: current.amount,
          paymentMethod: current.paymentMethod, status: 'paid', description: `${current.tableOrRoom}: ${current.itemsSummary}`,
          customerOrTableLabel: current.customerName, customerLocation: current.customerLocation, customerPhone: current.customerPhone,
          items: current.items ?? [], createdAt: new Date().toISOString(),
          createdBy: actor.id, sourceOrderId: current.id,
        }));
      }
      transaction.set(auditRef, {
        id: auditRef.id, department: current.department, actorId: actor.id, actorName: actor.name,
        actorRole: actor.role, action: status === 'paid' ? 'Portal Order Payment Confirmed' : 'Portal Order Denied',
        target: current.id, oldValue: 'pending', newValue: status, createdAt: new Date().toISOString(),
      });
    });
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
    return;
  }
  const list = readLocal<PortalOrder>(PORTAL_ORDERS_KEY, []).map((o) =>
    o.id === order.id ? { ...o, status } : o
  );
  writeLocal(PORTAL_ORDERS_KEY, list);
  enqueueOp({
    collection: 'portal_orders',
    type: 'update',
    docId: order.id,
    payload: { status },
    department: order.department,
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));

  if (status === 'paid') {
    if (order.department === 'hotel' && order.roomId && order.checkInDate && order.nights) {
      const rooms = readLocal<Room>(KEYS.rooms, SEED_ROOMS);
      const room = rooms.find((candidate) => candidate.id === order.roomId);
      if (room) {
        const checkIn = new Date(`${order.checkInDate}T00:00:00.000Z`);
        const roomLine = (order.items ?? []).find((line) => line.categoryName === 'Room Nights');
        await saveRoom({
          ...room,
          status: 'occupied',
          guestName: order.customerName,
          guestPhone: order.customerPhone,
          guestLocation: order.customerLocation ?? '',
          stayNights: Number(order.nights),
          stayNightlyRate: roomLine?.unitPrice ?? room.rate,
          guestCharges: [],
          occupiedSince: checkIn.toISOString(),
          expectedCheckout: new Date(checkIn.getTime() + Number(order.nights) * 86400000).toISOString(),
        }, true);
      }
    }
    await saveInvoice(
      {
        id: `inv_portal_${Date.now()}`,
        department: order.department,
        amount: order.amount,
        paymentMethod: order.paymentMethod,
        description: `${order.tableOrRoom}: ${order.itemsSummary}`,
        customerOrTableLabel: order.customerName,
        status: 'paid',
        createdAt: new Date().toISOString(),
        createdBy: actor.id,
      },
      isSandbox
    );
  }
}

export async function saveStaffUser(user: StaffUser, isSandbox: boolean): Promise<void> {
  const list = readLocal<StaffUser>(KEYS.users, SEED_USERS);
  const idx = list.findIndex((u) => u.id === user.id);
  if (idx >= 0) list[idx] = user;
  else list.push(user);
  writeLocal(KEYS.users, list);
  enqueueOp({ collection: 'users', type: 'set', docId: user.id, payload: user, department: 'both' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

const NOTIFS_KEY = 'see2ru_v2_notifications';

export async function fetchNotifications(
  recipient: 'guest' | 'staff',
  isSandbox: boolean
): Promise<AppNotification[]> {
  if (isSandbox) {
    return readLocal<AppNotification>(NOTIFS_KEY, []).filter(
      (n) => n.recipient === recipient
    );
  }
  const constraints = [where('recipient', '==', recipient)];
  if (recipient === 'guest') {
    const guestUid = auth.currentUser?.uid;
    if (!guestUid) return [];
    constraints.push(where('ownerUid', '==', guestUid));
  } else if (!await getStaffScope()) {
    throw new Error('Active staff sign-in is required to read staff notifications.');
  }
  const q = query(collection(db, 'notifications'), ...constraints);
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AppNotification));
}

export async function pushNotification(
  notif: Omit<AppNotification, 'id' | 'read' | 'createdAt'>,
  isSandbox: boolean,
  ownerUid?: string,
  orderId?: string
): Promise<void> {
  const full: AppNotification = {
    ...notif,
    ...(notif.recipient === 'guest' ? { ownerUid: ownerUid ?? auth.currentUser?.uid } : {}),
    ...(notif.recipient === 'guest' && orderId ? { orderId } : {}),
    id: `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    read: false,
    createdAt: new Date().toISOString(),
  };
  if (isSandbox) {
    const list = readLocal<AppNotification>(NOTIFS_KEY, []);
    list.unshift(full);
    writeLocal(NOTIFS_KEY, list.slice(0, 40));
    return;
  }
  if (full.recipient === 'guest') {
    if (!full.ownerUid) throw new Error('Guest notifications require an owner UID.');
    const signedIn = auth.currentUser;
    if (!signedIn) throw new Error('Sign in before sending a guest notification.');
    if (full.ownerUid !== signedIn.uid && !await getStaffScope()) {
      throw new Error('Guests can only send notifications to their own account.');
    }
  } else if (!await getStaffScope()) {
    throw new Error('Active staff sign-in is required to send staff notifications.');
  }
  await setDoc(doc(db, 'notifications', full.id), full);
}

export async function markNotificationRead(id: string, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    const list = readLocal<AppNotification>(NOTIFS_KEY, []).map((n) =>
      n.id === id ? { ...n, read: true } : n
    );
    writeLocal(NOTIFS_KEY, list);
    return;
  }
  await setDoc(doc(db, 'notifications', id), { read: true }, { merge: true });
}

export async function deleteStaffUser(userId: string, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    writeLocal(
      KEYS.users,
      readLocal<StaffUser>(KEYS.users, SEED_USERS).filter((u) => u.id !== userId)
    );
    return;
  }
  await deleteDoc(doc(db, 'users', userId));
}

const LEAVE_KEY = 'see2ru_v2_leave_requests';

export async function fetchLeaveRequests(isSandbox: boolean): Promise<LeaveRequest[]> {
  if (isSandbox) {
    return readLocal<LeaveRequest>(LEAVE_KEY, []);
  }
  const scope = await getStaffScope();
  const uid = auth.currentUser?.uid;
  if (!scope || !uid) throw new Error('Active staff sign-in is required to read leave requests.');
  const canReadAll = ['super_admin', 'auditor', 'hotel_manager', 'lounge_manager'].includes(scope.role);
  const requestQuery = canReadAll
    ? collection(db, 'leave_requests')
    : query(collection(db, 'leave_requests'), where('staffId', '==', uid));
  const snap = await getDocs(requestQuery);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as LeaveRequest));
}

export async function saveLeaveRequest(req: LeaveRequest, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    const list = readLocal<LeaveRequest>(LEAVE_KEY, []);
    const idx = list.findIndex((r) => r.id === req.id);
    if (idx >= 0) list[idx] = req;
    else list.unshift(req);
    writeLocal(LEAVE_KEY, list);
    return;
  }
  await setDoc(doc(db, 'leave_requests', req.id), req, { merge: true });
}

export async function createStaffAccountWithAuth(
  user: StaffUser,
  password: string,
  isSandbox: boolean
): Promise<void> {
  if (isSandbox || !password.trim()) {
    await saveStaffUser(user, isSandbox);
    return;
  }
  const secApp =
    getApps().find((a) => a.name === 'secondary') ?? initializeApp(firebaseConfig, 'secondary');
  const secAuth = getAuth(secApp);
  const username = normalizeUsername(user.username);
  if (!isValidUsername(username)) throw new Error('Use a valid staff username (3–30 letters, numbers, dots, underscores, or hyphens).');
  const cred = await createUserWithEmailAndPassword(secAuth, user.email, password);
  const finalUser: StaffUser = { ...user, username, id: cred.user.uid };
  const lookupRef = doc(db, 'username_lookup', username);
  try {
    await runTransaction(db, async (transaction) => {
      const existing = await transaction.get(lookupRef);
      if (existing.exists()) throw new Error('That username is already taken. Choose another one.');
      transaction.set(doc(db, 'users', cred.user.uid), finalUser);
      transaction.set(lookupRef, {
        username,
        uid: cred.user.uid,
        email: user.email,
        accountType: 'staff',
      });
    });
  } catch (error) {
    try { await deleteUser(cred.user); } catch (cleanupError) { console.warn('Could not remove the unregistered auth account:', cleanupError); }
    throw error;
  } finally {
    await signOut(secAuth);
  }
}

export async function deleteRoom(roomId: string, isSandbox: boolean): Promise<void> {
  if (isSandbox) {
    writeLocal(
      KEYS.rooms,
      readLocal<Room>(KEYS.rooms, SEED_ROOMS).filter((r) => r.id !== roomId)
    );
    return;
  }
  await deleteDoc(doc(db, 'rooms', roomId));
}

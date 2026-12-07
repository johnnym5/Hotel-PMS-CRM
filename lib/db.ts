import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { db } from './firebase';
import { enqueueOp } from './syncQueue';
import {
  AttendanceLog,
  AuditLog,
  BankSettings,
  CatalogCategory,
  CatalogItem,
  ExpenseRecord,
  GuestProfile,
  HrProfile,
  Invoice,
  LoungeTable,
  MaintenanceTicket,
  PerformanceReview,
  PortalOrder,
  Room,
  ShiftReconciliation,
  ShiftTask,
  StaffUser,
} from './types';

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
    id: 'u_secret_su',
    name: 'System Super Admin',
    username: 'su',
    email: 'SU@see2ru.com',
    role: 'super_admin',
    department: 'both',
    status: 'active',
  },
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
  { id: 'ci_1', categoryId: 'cat_h_rooms', department: 'hotel', name: 'Standard Room (Night)', price: 45000, unit: 'night' },
  { id: 'ci_2', categoryId: 'cat_h_rooms', department: 'hotel', name: 'Deluxe Room (Night)', price: 65000, unit: 'night' },
  { id: 'ci_3', categoryId: 'cat_h_rooms', department: 'hotel', name: 'Executive Suite (Night)', price: 95000, unit: 'night' },
  { id: 'ci_11', categoryId: 'cat_h_rooms', department: 'hotel', name: 'Late Checkout (Half Day)', price: 25000, unit: 'session' },
  { id: 'ci_4', categoryId: 'cat_h_laundry', department: 'hotel', name: 'Express Laundry Bag', price: 8500, unit: 'bag' },
  { id: 'ci_12', categoryId: 'cat_h_laundry', department: 'hotel', name: 'Suit Dry Cleaning', price: 6000, unit: 'set' },
  { id: 'ci_5', categoryId: 'cat_h_hall', department: 'hotel', name: 'Conference Hall (Full Day)', price: 250000, unit: 'day' },
  { id: 'ci_13', categoryId: 'cat_h_hall', department: 'hotel', name: 'Boardroom (Hourly)', price: 35000, unit: 'hour' },
  { id: 'ci_14', categoryId: 'cat_h_roomservice', department: 'hotel', name: 'Continental Breakfast Tray', price: 12500, unit: 'tray' },
  { id: 'ci_15', categoryId: 'cat_h_roomservice', department: 'hotel', name: 'Airport Shuttle Pickup', price: 20000, unit: 'trip' },
  { id: 'ci_6', categoryId: 'cat_l_bottles', department: 'lounge', name: 'Hennessy VS (70cl)', price: 110000, unit: 'bottle' },
  { id: 'ci_7', categoryId: 'cat_l_bottles', department: 'lounge', name: 'Moët & Chandon Brut', price: 145000, unit: 'bottle' },
  { id: 'ci_16', categoryId: 'cat_l_bottles', department: 'lounge', name: 'Glenfiddich 12yr', price: 98000, unit: 'bottle' },
  { id: 'ci_8', categoryId: 'cat_l_drinks', department: 'lounge', name: 'Signature Cocktail', price: 8500, unit: 'glass' },
  { id: 'ci_9', categoryId: 'cat_l_drinks', department: 'lounge', name: 'Chilled Lager Bucket (6)', price: 12000, unit: 'bucket' },
  { id: 'ci_17', categoryId: 'cat_l_soft', department: 'lounge', name: 'Bottled Water (75cl)', price: 1000, unit: 'bottle' },
  { id: 'ci_18', categoryId: 'cat_l_soft', department: 'lounge', name: 'Fresh Chapman Jug', price: 6500, unit: 'jug' },
  { id: 'ci_10', categoryId: 'cat_l_food', department: 'lounge', name: 'Peppered Suya Platter', price: 15000, unit: 'plate' },
  { id: 'ci_19', categoryId: 'cat_l_food', department: 'lounge', name: 'Grilled Catfish & Chips', price: 18500, unit: 'plate' },
  { id: 'ci_20', categoryId: 'cat_l_food', department: 'lounge', name: 'Spicy Chicken Wings (8pcs)', price: 11000, unit: 'plate' },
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

export async function resolveEmailByUsername(username: string, isSandbox: boolean): Promise<string | null> {
  const normalized = username.trim().toLowerCase();
  if (isSandbox) {
    const users = readLocal<StaffUser>(KEYS.users, SEED_USERS);
    return users.find((u) => u.username.toLowerCase() === normalized)?.email ?? null;
  }
  const q = query(collection(db, 'users'), where('username', '==', normalized));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return (snap.docs[0].data().email as string) || null;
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

  const [roomsSnap, tablesSnap, invoicesSnap, ticketsSnap, attSnap] = await Promise.all([
    getDocs(collection(db, 'rooms')),
    getDocs(collection(db, 'lounge_tables')),
    getDocs(collection(db, 'invoices')),
    getDocs(collection(db, 'maintenance_tickets')),
    getDocs(collection(db, 'attendance_logs')),
  ]);

  return {
    rooms: roomsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Room)),
    tables: tablesSnap.docs.map((d) => ({ id: d.id, ...d.data() } as LoungeTable)),
    invoices: invoicesSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Invoice)),
    tickets: ticketsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as MaintenanceTicket)),
    attendance: attSnap.docs.map((d) => ({ id: d.id, ...d.data() } as AttendanceLog)),
  };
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
  const [catS, itemS, invS, expS, recS] = await Promise.all([
    getDocs(collection(db, 'catalog_categories')),
    getDocs(collection(db, 'catalog_items')),
    getDocs(collection(db, 'invoices')),
    getDocs(collection(db, 'expenses')),
    getDocs(collection(db, 'shift_reconciliations')),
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
  const list = readLocal<CatalogCategory>(KEYS.categories, SEED_CATEGORIES);
  const idx = list.findIndex((c) => c.id === cat.id);
  if (idx >= 0) list[idx] = cat;
  else list.push(cat);
  writeLocal(KEYS.categories, list);
  enqueueOp({ collection: 'catalog_categories', type: 'set', docId: cat.id, payload: cat, department: 'lounge' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function deleteCategory(id: string, isSandbox: boolean): Promise<void> {
  writeLocal(KEYS.categories, readLocal<CatalogCategory>(KEYS.categories, SEED_CATEGORIES).filter((c) => c.id !== id));
  enqueueOp({ collection: 'catalog_categories', type: 'delete', docId: id, payload: null, department: 'lounge' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveCatalogItem(item: CatalogItem, isSandbox: boolean): Promise<void> {
  const list = readLocal<CatalogItem>(KEYS.catalog, SEED_CATALOG);
  const idx = list.findIndex((i) => i.id === item.id);
  if (idx >= 0) list[idx] = item;
  else list.push(item);
  writeLocal(KEYS.catalog, list);
  enqueueOp({ collection: 'catalog_items', type: 'set', docId: item.id, payload: item, department: 'lounge' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function deleteCatalogItem(id: string, isSandbox: boolean): Promise<void> {
  writeLocal(KEYS.catalog, readLocal<CatalogItem>(KEYS.catalog, SEED_CATALOG).filter((i) => i.id !== id));
  enqueueOp({ collection: 'catalog_items', type: 'delete', docId: id, payload: null, department: 'lounge' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveInvoice(inv: Invoice, isSandbox: boolean): Promise<void> {
  const list = readLocal<Invoice>(KEYS.invoices, SEED_INVOICES);
  list.unshift(inv);
  writeLocal(KEYS.invoices, list);
  enqueueOp({
    collection: 'invoices',
    type: 'set',
    docId: inv.id,
    payload: inv,
    department: inv.department === 'lounge' ? 'lounge' : 'hotel',
  });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveExpense(exp: ExpenseRecord, isSandbox: boolean): Promise<void> {
  const list = readLocal<ExpenseRecord>(KEYS.expenses, SEED_EXPENSES);
  list.unshift(exp);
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
  const [gS, tS, hrS, rS, aS, tkS, rmS, uS] = await Promise.all([
    getDocs(collection(db, 'guests')),
    getDocs(collection(db, 'shift_tasks')),
    getDocs(collection(db, 'hr_profiles')),
    getDocs(collection(db, 'performance_reviews')),
    getDocs(collection(db, 'attendance_logs')),
    getDocs(collection(db, 'maintenance_tickets')),
    getDocs(collection(db, 'rooms')),
    getDocs(collection(db, 'users')),
  ]);
  return {
    guests: gS.docs.map((d) => ({ id: d.id, ...d.data() } as GuestProfile)),
    tasks: tS.docs.map((d) => ({ id: d.id, ...d.data() } as ShiftTask)),
    hrProfiles: hrS.docs.map((d) => ({ ...d.data() } as HrProfile)),
    reviews: rS.docs.map((d) => ({ id: d.id, ...d.data() } as PerformanceReview)),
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
  const snap = await getDocs(collection(db, 'audit_logs'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditLog));
}

export async function appendAuditLog(log: AuditLog, isSandbox: boolean): Promise<void> {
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
  managerPin: string,
  isSandbox: boolean
): Promise<void> {
  if (managerPin.trim() !== '1234') {
    throw new Error('Invalid Manager Approval PIN.');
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
      approvedBy: 'Manager PIN Verified',
      createdAt: new Date().toISOString(),
    },
    isSandbox
  );
}

export async function saveRoom(room: Room, isSandbox: boolean): Promise<void> {
  const rooms = readLocal<Room>(KEYS.rooms, SEED_ROOMS).map((r) =>
    r.id === room.id ? room : r
  );
  writeLocal(KEYS.rooms, rooms);
  enqueueOp({ collection: 'rooms', type: 'set', docId: room.id, payload: room, department: 'hotel' });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function saveLoungeTable(table: LoungeTable, isSandbox: boolean): Promise<void> {
  const tables = readLocal<LoungeTable>(KEYS.tables, SEED_TABLES).map((t) =>
    t.id === table.id ? table : t
  );
  writeLocal(KEYS.tables, tables);
  enqueueOp({ collection: 'lounge_tables', type: 'set', docId: table.id, payload: table, department: 'lounge' });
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

export async function saveBankSettings(settings: BankSettings, isSandbox: boolean): Promise<void> {
  if (typeof window !== 'undefined') {
    localStorage.setItem(BANK_KEY, JSON.stringify(settings));
    window.dispatchEvent(new Event('see2ru_local_update'));
  }
  try {
    await setDoc(doc(db, 'settings', 'bank'), settings, { merge: true });
  } catch (err) {
    console.warn('Unable to persist settings to Firestore:', err);
  }
}

export async function fetchPortalOrders(isSandbox: boolean): Promise<PortalOrder[]> {
  if (isSandbox) {
    return readLocal<PortalOrder>(PORTAL_ORDERS_KEY, []);
  }
  const snap = await getDocs(collection(db, 'portal_orders'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as PortalOrder));
}

export async function submitPortalOrder(order: PortalOrder, isSandbox: boolean): Promise<void> {
  const list = readLocal<PortalOrder>(PORTAL_ORDERS_KEY, []);
  list.unshift(order);
  writeLocal(PORTAL_ORDERS_KEY, list);
  enqueueOp({ collection: 'portal_orders', type: 'set', docId: order.id, payload: order, department: order.department });
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('see2ru_local_update'));
}

export async function updatePortalOrderStatus(
  order: PortalOrder,
  status: 'paid' | 'denied',
  actor: StaffUser,
  isSandbox: boolean
): Promise<void> {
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

export type Department = 'hotel' | 'lounge';

export type OperationalMode = 'hotel' | 'lounge' | 'combined' | 'attendance';

export type UserRole =
  | 'super_admin'
  | 'auditor'
  | 'hotel_manager'
  | 'lounge_manager'
  | 'hotel_staff'
  | 'lounge_staff';

export type PaymentMethod = 'cash' | 'pos' | 'transfer' | 'split';

export interface StaffUser {
  id: string;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  department: Department | 'both';
  status: 'active' | 'suspended';
  pinHash?: string;
  isAnonymous?: boolean;
}

export interface Room {
  id: string;
  number: string;
  type: string;
  rate: number;
  status: 'available' | 'occupied' | 'maintenance';
  department: 'hotel';
  guestName?: string;
  occupiedSince?: string;
  expectedCheckout?: string;
}

export interface LoungeTable {
  id: string;
  name: string;
  zone: 'vip' | 'main' | 'bar';
  status: 'open' | 'occupied';
  department: 'lounge';
  guestName?: string;
  occupiedSince?: string;
}

export interface CatalogCategory {
  id: string;
  name: string;
  department: Department;
  isDefault?: boolean;
}

export interface CatalogItem {
  id: string;
  categoryId: string;
  department: Department;
  name: string;
  price: number;
  unit?: string;
}

export interface InvoiceLineItem {
  id: string;
  catalogItemId?: string;
  categoryName: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  isCustom: boolean;
}

export interface Invoice {
  id: string;
  department: Department;
  amount: number;
  paymentMethod: PaymentMethod;
  description: string;
  createdAt: string;
  createdBy: string;
  customerOrTableLabel?: string;
  items?: InvoiceLineItem[];
  paymentBreakdown?: { cash: number; pos: number; transfer: number };
  status?: 'paid' | 'part_paid' | 'voided';
  subtotal?: number;
  taxAmount?: number;
  discountAmount?: number;
  amountPaid?: number;
  balanceDue?: number;
}

export interface ExpenseRecord {
  id: string;
  department: Department;
  category: string;
  description: string;
  amount: number;
  receiptRef?: string;
  receiptImage?: string;
  createdAt: string;
  createdBy: string;
}

export interface ShiftReconciliation {
  id: string;
  department: Department;
  shiftDate: string;
  declaredCash: number;
  declaredPos: number;
  declaredTransfer: number;
  expectedTotal: number;
  variance: number;
  closedBy: string;
  closedAt: string;
}

export interface MaintenanceTicket {
  id: string;
  department: Department;
  title: string;
  priority: 'low' | 'urgent' | 'critical';
  status: 'reported' | 'assigned' | 'in_progress' | 'resolved';
  roomId?: string;
  technician?: string;
  repairCost?: number;
  reportedByName?: string;
  createdAt: string;
}

export interface GuestProfile {
  id: string;
  name: string;
  phone: string;
  email?: string;
  idType?: string;
  idNumber?: string;
  companyName?: string;
  lifetimeSpend: number;
  corporateReceivable: number;
  preferredRoom?: string;
  favoriteDrink?: string;
  isBlacklisted: boolean;
  notes?: string;
}

export interface ShiftTask {
  id: string;
  department: Department | 'both';
  title: string;
  notes?: string;
  createdBy: string;
  createdByName: string;
  assignedTo: string;
  assignedToName: string;
  deadline?: string;
  status: 'pending' | 'completed';
  createdAt: string;
}

export interface HrProfile {
  staffId: string;
  emergencyContact: string;
  guarantorName: string;
  guarantorPhone: string;
  salaryStructure: string;
  disciplinaryNotes?: string;
}

export interface PerformanceReview {
  id: string;
  staffId: string;
  reviewerName: string;
  punctuality: number;
  service: number;
  cashAccuracy: number;
  notes: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  department: Department | 'both';
  actorName: string;
  actorRole: UserRole;
  action: string;
  target: string;
  oldValue: string;
  newValue: string;
  approvedBy?: string;
  createdAt: string;
}

export interface AttendanceLog {
  id: string;
  staffId: string;
  staffName: string;
  department: Department | 'both';
  clockIn: string;
  clockOut?: string;
}

export type NavId =
  | 'dashboard'
  | 'hotel_rooms'
  | 'lounge_tables'
  | 'invoicing'
  | 'portal_orders'
  | 'reconciliation'
  | 'crm'
  | 'attendance'
  | 'hr'
  | 'maintenance'
  | 'audit_logs'
  | 'settings';

export interface BankSettings {
  bankName: string;
  accountNumber: string;
  accountName: string;
  instructions?: string;
  restockMode?: boolean;
  allowedPremisesIp?: string;
  vatPercent?: number;
  serviceChargePercent?: number;
  managerPin?: string;
  receiptFooter?: string;
  allowCustomItemsForStaff?: boolean;
  lateGraceMinutes?: number;
  requireHandoverOnClockOut?: boolean;
  propertyName?: string;
  supportPhone?: string;
  portalEnabled?: boolean;
  hideSandbox?: boolean;
}

export interface PortalOrder {
  id: string;
  department: Department;
  type: 'hotel_booking' | 'lounge_order';
  customerName: string;
  customerPhone: string;
  tableOrRoom: string;
  itemsSummary: string;
  amount: number;
  paymentMethod: 'transfer' | 'pos' | 'cash';
  status: 'pending' | 'paid' | 'denied';
  createdAt: string;
}

export interface SyncOp {
  id: string;
  collection: string;
  type: 'set' | 'add' | 'update' | 'delete';
  docId?: string;
  payload: any;
  department: 'hotel' | 'lounge' | 'both';
  timestamp: string;
}

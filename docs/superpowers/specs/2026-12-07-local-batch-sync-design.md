# **Local-First Timed Batch Sync Subsystem & Clock-Out Force-Flush Design**

## **1. Executive Summary**

This specification outlines the architecture for an **Offline-First Local Batch Queue & Timed Sync Subsystem** in SEE2RU CRM & PMS. 

To eliminate excessive Firestore network requests and reduce database billing/overhead, all operational mutations (rooms, lounge tables, bookings, invoices, expenses, tasks, settings, HR records) are stored locally first as packaged operations. Mutations are subsequently pushed to Firestore in alternating 30-minute department windows. Regardless of schedule, when an operating staff member clocks out or signs out, all pending local packages for their department are force-pushed to Firestore before navigation completes.

---

## **2. Architecture & Data Structures**

### **2.1 Queue Item Schema (`SyncOp`)**

All local mutations are wrapped into serialized `SyncOp` objects and stored in `localStorage` under `see2ru_v2_sync_queue`.

```typescript
export interface SyncOp {
  id: string; // Unique ID: e.g., "op_1733578900000_r101"
  collection: string; // 'rooms' | 'bookings' | 'lounge_tables' | 'invoices' | 'expenses' | 'attendance_logs' | 'shift_tasks' | 'settings' | etc.
  type: 'set' | 'add' | 'update' | 'delete';
  docId?: string;
  payload: any;
  department: 'hotel' | 'lounge' | 'both';
  timestamp: string;
}
```

### **2.2 Queue Storage Helpers (`lib/syncQueue.ts`)**

- `enqueueOp(op: Omit<SyncOp, 'id' | 'timestamp'>): void`
  Appends an operation to `see2ru_v2_sync_queue`.
- `getPendingOps(department?: string): SyncOp[]`
  Returns all pending operations for a given department (or all operations if omitted).
- `clearOps(opIds: string[]): void`
  Removes committed operation IDs from the local queue upon successful batch commit.
- `flushSyncQueue(department?: string): Promise<{ success: boolean; count: number; error?: any }>`
  Reads pending operations, builds a Firestore `writeBatch()`, commits it atomically, and purges processed operations from `see2ru_v2_sync_queue`.

---

## **3. Timed Interval Scheduler & Retry Engine**

### **3.1 Departmental Interval Windows**

A background interval hook (`useSyncScheduler`) evaluates timing every minute:

- **Lounge Department**:
  - Pushes on the hour (when `currentMinute === 0`, e.g., 1:00 AM, 2:00 AM, 3:00 AM...).
- **Hotel Department**:
  - Pushes on the half-hour (when `currentMinute === 30`, e.g., 1:30 AM, 2:30 AM, 3:30 AM...).

### **3.2 Retry Mechanics**

- If a push attempt fails (e.g., offline or network timeouts):
  - The system enters **Retry Mode**.
  - Retries the flush every **5 minutes** until all pending operations for the department are successfully written to Firestore.

---

## **4. Force-Flush Workflows (Clock-Out & Logout)**

### **4.1 Interception Points**

1. **Clock-Out Action** (`toggleAttendance` in `AttendanceHrModule.tsx` & `lib/db.ts`).
2. **Logout Action** (`logout` in `OperationsContext.tsx`).

### **4.2 Execution Steps**

1. When **Clock Out** or **Sign Out** is clicked, display a full-screen loading modal:  
   *"Syncing local operations with Firestore before clock-out..."*
2. Execute `await flushSyncQueue(user.department)`.
3. If successful:
   - Complete the clock-out/logout procedure.
4. If offline / failure after retries:
   - Present a prompt: *"Network error: X pending changes could not be saved to Firestore. Retry now or exit anyway?"*

---

## **5. Data Layer Integration (`lib/db.ts`)**

All mutation functions (`saveRoom`, `saveLoungeTable`, `saveBooking`, `saveInvoice`, `saveExpense`, `saveShiftTask`, `saveBankSettings`, `toggleAttendance`) will be refactored:

1. **Local Update**: Instantly update `localStorage`.
2. **Queue Operation**: Call `enqueueOp(...)` to queue the packaged operation.
3. **Event Notification**: Dispatch `see2ru_local_update` so all UI components update instantly with zero latency.
4. **Network Push**: Deferred to interval timer or clock-out/logout force-flush.

---

## **6. Verification & Safety Safeguards**

- **Atomic Writes**: Uses Firestore `writeBatch()` so all queued items in a batch commit together.
- **Deduplication**: Consecutive edits to the same document within the local queue coalesce into the latest payload state before pushing.
- **Zero Loss Guarantee**: Force-push on logout ensures no uncommitted local changes remain on the device when a staff member finishes their shift.

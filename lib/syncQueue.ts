import { writeBatch, doc } from 'firebase/firestore';
import { db } from './firebase';
import { SyncOp } from './types';

const SYNC_QUEUE_KEY = 'see2ru_v2_sync_queue';

export function enqueueOp(op: Omit<SyncOp, 'id' | 'timestamp'>): void {
  if (typeof window === 'undefined') return;
  const raw = localStorage.getItem(SYNC_QUEUE_KEY);
  const queue: SyncOp[] = raw ? JSON.parse(raw) : [];
  const newOp: SyncOp = {
    ...op,
    id: `op_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
  };
  queue.push(newOp);
  localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
}

export function getPendingOps(department?: string): SyncOp[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(SYNC_QUEUE_KEY);
  const queue: SyncOp[] = raw ? JSON.parse(raw) : [];
  if (!department || department === 'both') return queue;
  return queue.filter((op) => op.department === department || op.department === 'both');
}

export function clearOps(opIds: string[]): void {
  if (typeof window === 'undefined') return;
  const raw = localStorage.getItem(SYNC_QUEUE_KEY);
  let queue: SyncOp[] = raw ? JSON.parse(raw) : [];
  const idSet = new Set(opIds);
  queue = queue.filter((op) => !idSet.has(op.id));
  localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
}

export async function flushSyncQueue(department?: string): Promise<{ success: boolean; count: number; error?: any }> {
  const ops = getPendingOps(department);
  if (ops.length === 0) return { success: true, count: 0 };

  try {
    const batch = writeBatch(db);
    const processedIds: string[] = [];

    for (const op of ops) {
      const targetDocId = op.docId || op.id;
      const ref = doc(db, op.collection, targetDocId);

      if (op.type === 'delete') {
        batch.delete(ref);
      } else {
        batch.set(ref, op.payload, { merge: true });
      }
      processedIds.push(op.id);
    }

    await batch.commit();
    clearOps(processedIds);
    return { success: true, count: processedIds.length };
  } catch (error) {
    console.error('Failed to flush sync queue to Firestore:', error);
    return { success: false, count: 0, error };
  }
}

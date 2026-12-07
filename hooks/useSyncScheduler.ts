import { useEffect, useRef, useState } from 'react';
import { flushSyncQueue, getPendingOps } from '@/lib/syncQueue';
import { StaffUser } from '@/lib/types';

export function useSyncScheduler(currentUser: StaffUser | null) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncStatus, setLastSyncStatus] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const retryIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const checkPending = () => {
    if (!currentUser) return;
    const ops = getPendingOps(currentUser.department);
    setPendingCount(ops.length);
  };

  const triggerFlush = async () => {
    if (!currentUser || isSyncing) return;
    const dept = currentUser.department;
    setIsSyncing(true);
    const result = await flushSyncQueue(dept);
    setIsSyncing(false);

    if (result.success) {
      if (result.count > 0) {
        setLastSyncStatus(`Synced ${result.count} items at ${new Date().toLocaleTimeString()}`);
      }
      if (retryIntervalRef.current) {
        clearInterval(retryIntervalRef.current);
        retryIntervalRef.current = null;
      }
    } else {
      setLastSyncStatus('Sync failed, retrying in 5 mins');
      if (!retryIntervalRef.current) {
        retryIntervalRef.current = setInterval(() => {
          triggerFlush();
        }, 5 * 60 * 1000); // 5 minutes retry
      }
    }
    checkPending();
  };

  useEffect(() => {
    if (!currentUser) return;
    checkPending();

    const minInterval = setInterval(() => {
      const date = new Date();
      const mins = date.getMinutes();
      const dept = currentUser.department;

      // Lounge: on the hour (0 mins)
      if ((dept === 'lounge' || dept === 'both') && mins === 0) {
        triggerFlush();
      }
      // Hotel: on the half-hour (30 mins)
      if ((dept === 'hotel' || dept === 'both') && mins === 30) {
        triggerFlush();
      }
    }, 60 * 1000);

    const handleLocalUpdate = () => checkPending();
    window.addEventListener('see2ru_local_update', handleLocalUpdate);

    return () => {
      clearInterval(minInterval);
      if (retryIntervalRef.current) clearInterval(retryIntervalRef.current);
      window.removeEventListener('see2ru_local_update', handleLocalUpdate);
    };
  }, [currentUser]);

  return { isSyncing, lastSyncStatus, pendingCount, triggerFlush };
}

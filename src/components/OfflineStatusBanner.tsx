import React, { useCallback, useEffect, useState } from 'react';
import { CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { listPendingOfflineMutations, replayOfflineMutations } from '../utils/offlineDb';
import { flushOfflineActionQueue, readOfflineQueue } from '../utils/offlineQueue';

interface OfflineStatusBannerProps {
  onSynced?: (count: number) => void;
}

export const OfflineStatusBanner: React.FC<OfflineStatusBannerProps> = ({ onSynced }) => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const refreshPending = useCallback(async () => {
    try {
      const idbPending = await listPendingOfflineMutations();
      const legacyPending = readOfflineQueue();
      setPendingCount(idbPending.length + legacyPending.length);
    } catch {
      setPendingCount(readOfflineQueue().length);
    }
  }, []);

  const triggerSync = useCallback(async () => {
    if (syncing || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    setSyncing(true);
    try {
      const idbRes = await replayOfflineMutations({});
      const legacyRes = await flushOfflineActionQueue({});
      const total = idbRes.flushed + legacyRes.flushedCount;
      await refreshPending();
      if (total > 0) onSynced?.(total);
    } finally {
      setSyncing(false);
    }
  }, [onSynced, refreshPending, syncing]);

  useEffect(() => {
    refreshPending();
    const handleOnline = () => {
      setIsOnline(true);
      void triggerSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
      void refreshPending();
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const interval = window.setInterval(() => {
      void refreshPending();
    }, 15_000);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(interval);
    };
  }, [refreshPending, triggerSync]);

  if (isOnline && pendingCount === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-status-banner"
      className={`no-print px-3 sm:px-6 py-2 text-xs font-semibold flex items-center justify-between gap-3 border-b ${
        !isOnline
          ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800/70'
          : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/70'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {!isOnline ? (
          <CloudOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
        ) : (
          <Wifi className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        )}
        <span className="truncate">
          {!isOnline
            ? pendingCount > 0
              ? `أنت تعمل دون اتصال · ${pendingCount} عملية محفوظة محلياً بانتظار الشبكة`
              : 'أنت تعمل دون اتصال · يتم عرض آخر نسخة محفوظة بأمان'
            : `عاد الاتصال · توجد ${pendingCount} عملية بانتظار المزامنة`}
        </span>
      </div>
      {isOnline && pendingCount > 0 && (
        <button
          type="button"
          onClick={() => void triggerSync()}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'جارٍ المزامنة' : 'مزامنة الآن'}</span>
        </button>
      )}
    </div>
  );
};

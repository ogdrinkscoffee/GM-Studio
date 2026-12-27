import React, { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import { OutboxSummary, offlineOutbox } from '../core/storage/offlineOutbox';

interface OfflineSyncBannerProps {
  onRetryPending?: () => void;
  onReviewConflict?: () => void;
}

/**
 * Non-shifting fixed overlay indicator obeying CLS = 0.00 and <= 15% mobile sticky height.
 * Hidden cleanly when online with zero queued/paused/conflicting sync items.
 */
export const OfflineSyncBanner: React.FC<OfflineSyncBannerProps> = ({
  onRetryPending,
  onReviewConflict
}) => {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [summary, setSummary] = useState<OutboxSummary>(() => offlineOutbox.getSummary());

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const unsubscribe = offlineOutbox.subscribe(() => {
      setSummary(offlineOutbox.getSummary());
    });
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribe();
    };
  }, []);

  const hasIssues = !online || summary.total > 0;
  if (!hasIssues) return null;

  const isConflict = summary.conflicts > 0;
  const isPaused = summary.paused > 0 || summary.full;

  const label = !online
    ? 'Offline — local edits remain saved'
    : isConflict
    ? `${summary.conflicts} sync conflict${summary.conflicts === 1 ? '' : 's'} need review`
    : summary.full
    ? 'Sync queue full — paused safely'
    : isPaused
    ? `${summary.paused} sync item${summary.paused === 1 ? '' : 's'} paused after retries`
    : `${summary.pending} change${summary.pending === 1 ? '' : 's'} waiting to sync`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-3 left-3 max-w-[calc(100vw-1.5rem)] sm:max-w-sm rounded-xl border px-3 py-2 shadow-lg flex items-center gap-2.5 text-xs"
      style={{
        zIndex: 'var(--z-toast, 600)',
        backgroundColor: 'var(--bg-surface, #201F1C)',
        borderColor: isConflict || isPaused ? 'var(--status-warn-fg)' : 'var(--border-control)',
        color: 'var(--fg-primary, #E6E4DF)'
      }}
    >
      {!online ? (
        <WifiOff className="w-4 h-4 shrink-0" style={{ color: 'var(--status-warn-fg)' }} aria-hidden="true" />
      ) : (
        <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: 'var(--status-warn-fg)' }} aria-hidden="true" />
      )}
      <span className="truncate font-medium tabular-nums">{label}</span>
      {isConflict && onReviewConflict ? (
        <button
          type="button"
          onClick={onReviewConflict}
          className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-90 shrink-0 whitespace-nowrap"
          style={{
            borderColor: 'var(--border-control)',
            backgroundColor: 'var(--bg-surface-raised)',
            color: 'var(--fg-primary)'
          }}
        >
          Review
        </button>
      ) : (
        online &&
        summary.total > 0 &&
        onRetryPending && (
          <button
            type="button"
            onClick={() => {
              offlineOutbox.resumePaused();
              onRetryPending();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-90 shrink-0 whitespace-nowrap"
            style={{
              borderColor: 'var(--border-control)',
              backgroundColor: 'var(--bg-surface-raised)',
              color: 'var(--fg-primary)'
            }}
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            <span>Retry</span>
          </button>
        )
      )}
    </div>
  );
};

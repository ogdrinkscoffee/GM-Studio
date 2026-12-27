import React, { useEffect, useRef } from 'react';
import { AlertTriangle, Cloud, GitMerge, Laptop, X } from 'lucide-react';
import type { MergeResolutionStrategy } from '../engine/cloudSyncMerge';

export interface SyncConflictDescriptor {
  source: 'firestore' | 'e2ee_vault';
  title?: string;
  localLabel: string;
  localGamesCount?: number;
  localSummary?: string;
  remoteLabel: string;
  remoteGamesCount?: number;
  remoteUpdatedAt?: number | null;
  remoteVersion?: number | null;
  remoteSummary?: string;
  traceId?: string | null;
}

interface SyncConflictModalProps {
  conflict: SyncConflictDescriptor | null;
  busy?: boolean;
  error?: string | null;
  onResolve: (strategy: MergeResolutionStrategy) => void;
  onClose: () => void;
}

function formatTimestamp(ms: number | null | undefined): string | null {
  if (!ms || !Number.isFinite(ms)) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString();
  }
}

export const SyncConflictModal: React.FC<SyncConflictModalProps> = ({
  conflict,
  busy = false,
  error = null,
  onResolve,
  onClose
}) => {
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!conflict) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [conflict, busy, onClose]);

  if (!conflict) return null;

  const formattedRemoteTime = formatTimestamp(conflict.remoteUpdatedAt);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-conflict-title"
      aria-describedby="sync-conflict-desc"
      className="fixed inset-0 flex items-center justify-center p-4 bg-black/65"
      style={{ zIndex: 'var(--z-modal, 500)' }}
      onMouseDown={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-5 space-y-4 shadow-2xl animate-modal-reveal"
        style={{
          backgroundColor: 'var(--bg-surface, #201F1C)',
          borderColor: 'var(--border-subtle, rgba(255,255,255,0.1))',
          color: 'var(--fg-primary, #E6E4DF)'
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="p-2 rounded-xl border shrink-0"
              style={{
                backgroundColor: 'var(--status-warn-bg, rgba(245, 158, 11, 0.14))',
                borderColor: 'var(--border-subtle, rgba(255,255,255,0.1))',
                color: 'var(--status-warn-fg, #fcd34d)'
              }}
            >
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="sync-conflict-title" className="text-base font-bold leading-tight">
                {conflict.title || 'Resolve Sync Conflict'}
              </h2>
              <p
                id="sync-conflict-desc"
                className="text-xs mt-1 leading-relaxed"
                style={{ color: 'var(--fg-secondary, #9E9B93)' }}
              >
                Both your local device and remote backup have changes. Choose how to combine them — nothing is overwritten silently.
              </p>
            </div>
          </div>
          <button
            ref={cancelRef}
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close conflict dialog"
            className="min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center cursor-pointer hover:opacity-80 disabled:opacity-50 shrink-0"
            style={{
              backgroundColor: 'var(--bg-surface-raised, #262522)',
              borderColor: 'var(--border-subtle, rgba(255,255,255,0.1))',
              color: 'var(--fg-secondary, #9E9B93)'
            }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            className="rounded-xl border p-3.5 space-y-1.5"
            style={{
              backgroundColor: 'var(--bg-surface-raised, #262522)',
              borderColor: 'var(--border-subtle, rgba(255,255,255,0.1))'
            }}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Laptop className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
              <span>Local Draft</span>
            </div>
            <div className="text-sm font-bold truncate">{conflict.localLabel}</div>
            <div className="text-xs tabular-nums" style={{ color: 'var(--fg-secondary)' }}>
              {typeof conflict.localGamesCount === 'number'
                ? `${conflict.localGamesCount} saved game${conflict.localGamesCount === 1 ? '' : 's'}`
                : 'Changes stored on this device'}
            </div>
            {conflict.localSummary && (
              <div className="text-[11px] leading-snug" style={{ color: 'var(--fg-secondary)' }}>
                {conflict.localSummary}
              </div>
            )}
          </div>

          <div
            className="rounded-xl border p-3.5 space-y-1.5"
            style={{
              backgroundColor: 'var(--bg-surface-raised, #262522)',
              borderColor: 'var(--border-subtle, rgba(255,255,255,0.1))'
            }}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Cloud className="w-4 h-4 shrink-0" style={{ color: 'var(--status-info-fg)' }} aria-hidden="true" />
              <span>Saved Remote</span>
            </div>
            <div className="text-sm font-bold truncate">{conflict.remoteLabel}</div>
            <div className="text-xs tabular-nums" style={{ color: 'var(--fg-secondary)' }}>
              {typeof conflict.remoteGamesCount === 'number'
                ? `${conflict.remoteGamesCount} saved game${conflict.remoteGamesCount === 1 ? '' : 's'}`
                : conflict.remoteVersion
                ? `Version ${conflict.remoteVersion}`
                : 'Backup stored remotely'}
            </div>
            {formattedRemoteTime && (
              <div className="text-[11px]" style={{ color: 'var(--fg-secondary)' }}>
                Updated {formattedRemoteTime}
              </div>
            )}
            {conflict.remoteSummary && (
              <div className="text-[11px] leading-snug" style={{ color: 'var(--fg-secondary)' }}>
                {conflict.remoteSummary}
              </div>
            )}
          </div>
        </div>

        {conflict.traceId && (
          <div className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--fg-secondary)' }}>
            Trace ID: {conflict.traceId}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--status-danger-bg)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--status-danger-fg)'
            }}
          >
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onResolve('merge')}
            className="flex-1 min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--accent-primary, #4E78C9)',
              color: 'var(--fg-on-accent, #FFFFFF)'
            }}
          >
            <GitMerge className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{busy ? 'Applying...' : 'Merge Both'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onResolve('keep_local')}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface-raised, #262522)',
              borderColor: 'var(--border-control, rgba(255,255,255,0.22))',
              color: 'var(--fg-primary, #E6E4DF)'
            }}
          >
            Keep Local
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onResolve('use_cloud')}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface-raised, #262522)',
              borderColor: 'var(--border-control, rgba(255,255,255,0.22))',
              color: 'var(--fg-primary, #E6E4DF)'
            }}
          >
            Use Remote
          </button>
        </div>
      </div>
    </div>
  );
};

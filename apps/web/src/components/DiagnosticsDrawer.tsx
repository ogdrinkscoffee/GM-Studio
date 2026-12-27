import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
  CircleDashed
} from 'lucide-react';
import {
  MAXED_ASSET_SLOTS,
  SubsystemId,
  SubsystemSnapshot,
  SubsystemState,
  studioSubsystemStore
} from '../core/types/subsystem';
import { probeAllSubsystems, probeSingleSubsystem } from '../core/diagnostics/probeSubsystems';
import { useAppTheme } from '../context/ThemeContext';

interface DiagnosticsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onRetrySubsystem?: (id: SubsystemId) => void | Promise<void>;
}

const SUBSYSTEM_ORDER: SubsystemId[] = [
  'engine',
  'openingBook',
  'humanModel',
  'puzzleDb',
  'storage'
];

function formatBytesApprox(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
  return `${Math.round(bytes / 1_000_000)} MB`;
}

const STATE_META: Record<
  SubsystemState,
  { color: string; bg: string; border: string; icon: React.ReactNode; shortLabel: string }
> = {
  READY: {
    color: '#6ee7b7',
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(16, 185, 129, 0.35)',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    shortLabel: 'READY'
  },
  DEGRADED: {
    color: '#fcd34d',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.35)',
    icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    shortLabel: 'DEGRADED'
  },
  ERROR: {
    color: '#fca5a5',
    bg: 'rgba(239, 68, 68, 0.12)',
    border: 'rgba(239, 68, 68, 0.35)',
    icon: <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    shortLabel: 'ERROR'
  },
  LOADING: {
    color: '#93c5fd',
    bg: 'rgba(78, 120, 201, 0.16)',
    border: 'rgba(78, 120, 201, 0.4)',
    icon: <Loader2 className="w-3.5 h-3.5 shrink-0 motion-safe:animate-spin" aria-hidden="true" />,
    shortLabel: 'LOADING'
  },
  UNINITIALIZED: {
    color: '#9E9B93',
    bg: 'rgba(255, 255, 255, 0.04)',
    border: 'rgba(255, 255, 255, 0.12)',
    icon: <CircleDashed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    shortLabel: 'UNINITIALIZED'
  }
};

export const DiagnosticsDrawer: React.FC<DiagnosticsDrawerProps> = ({
  isOpen,
  onClose,
  onRetrySubsystem
}) => {
  const { theme } = useAppTheme();
  const [snapshots, setSnapshots] = useState<Record<SubsystemId, SubsystemSnapshot>>(() =>
    studioSubsystemStore.getAll()
  );
  const [probingAll, setProbingAll] = useState(false);
  const [retryingId, setRetryingId] = useState<SubsystemId | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [serverEvents, setServerEvents] = useState<
    Array<{ ts: string; event: string; outcome: string; status: number; code: string | null; traceId: string }>
  >([]);
  const [serverEventsError, setServerEventsError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const unsub = studioSubsystemStore.subscribe(setSnapshots);
    return unsub;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const controller = new AbortController();
    setServerEventsError(null);
    fetch('/api/v1/diagnostics/events?limit=15', { signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          events?: Array<{
            ts: string;
            event: string;
            outcome: string;
            status: number;
            code: string | null;
            traceId: string;
          }>;
        };
        if (active && Array.isArray(data.events)) {
          setServerEvents(data.events);
        }
      })
      .catch(err => {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
        setServerEventsError('Server event log unavailable offline.');
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setProbingAll(true);
    void probeAllSubsystems(studioSubsystemStore).finally(() => {
      if (active) setProbingAll(false);
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleRetryAll = async () => {
    setProbingAll(true);
    setCopyFeedback(null);
    try {
      await probeAllSubsystems(studioSubsystemStore);
    } finally {
      setProbingAll(false);
    }
  };

  const handleRetryOne = async (id: SubsystemId) => {
    setRetryingId(id);
    try {
      if (onRetrySubsystem) {
        await onRetrySubsystem(id);
      }
      await probeSingleSubsystem(id, studioSubsystemStore);
    } finally {
      setRetryingId(null);
    }
  };

  const buildJsonText = () =>
    JSON.stringify(studioSubsystemStore.buildDiagnosticsBundle(), null, 2);

  const handleCopyJson = async () => {
    const text = buildJsonText();
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback('Diagnostics JSON copied.');
    } catch {
      setCopyFeedback('Clipboard unavailable — use Download JSON instead.');
    }
  };

  const handleDownloadJson = () => {
    const text = buildJsonText();
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gm-studio-diagnostics-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setCopyFeedback('Diagnostics JSON downloaded.');
  };

  const crossOriginIsolated = Boolean(globalThis.crossOriginIsolated);
  const sabAvailable = typeof SharedArrayBuffer !== 'undefined';

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 flex justify-end"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="diagnostics-drawer-title"
        className="w-full max-w-xl h-full flex flex-col border-l shadow-2xl"
        style={{
          backgroundColor: theme.bgHex || '#161512',
          borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
          color: theme.textPrimary || '#E6E4DF'
        }}
      >
        <header
          className="px-5 py-4 border-b flex items-start justify-between gap-3"
          style={{
            backgroundColor: theme.cardHex || '#201F1C',
            borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
          }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Activity
                className="w-4 h-4 shrink-0"
                style={{ color: theme.accentHex || '#4E78C9' }}
                aria-hidden="true"
              />
              <h2
                id="diagnostics-drawer-title"
                className="font-display text-base font-extrabold tracking-tight"
              >
                Subsystem Diagnostics
              </h2>
            </div>
            <p className="text-xs mt-1" style={{ color: theme.textSecondary || '#9E9B93' }}>
              Explicit runtime state for every core subsystem. Zero silent fallbacks, zero telemetry.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close diagnostics drawer"
            className="p-2 rounded-lg border cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: theme.cardSecondaryHex || '#262522',
              borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
              color: theme.textSecondary || '#9E9B93'
            }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Runtime Capability Summary */}
          <section
            aria-label="Runtime capabilities"
            className="p-3.5 rounded-[14px] border grid grid-cols-2 sm:grid-cols-3 gap-3 text-[11px]"
            style={{
              backgroundColor: theme.cardHex || '#201F1C',
              borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
            }}
          >
            <div>
              <div style={{ color: theme.textMutedHex || '#6E6B64' }}>crossOriginIsolated</div>
              <div className="font-mono tabular-nums font-semibold mt-0.5">
                {crossOriginIsolated ? 'true' : 'false'}
              </div>
            </div>
            <div>
              <div style={{ color: theme.textMutedHex || '#6E6B64' }}>SharedArrayBuffer</div>
              <div className="font-mono tabular-nums font-semibold mt-0.5">
                {sabAvailable ? 'available' : 'unavailable'}
              </div>
            </div>
            <div>
              <div style={{ color: theme.textMutedHex || '#6E6B64' }}>Telemetry</div>
              <div className="font-mono font-semibold mt-0.5 inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" style={{ color: '#6ee7b7' }} aria-hidden="true" />
                <span>disabled</span>
              </div>
            </div>
          </section>

          {/* 5 Subsystem States */}
          <section aria-labelledby="subsystem-list-heading" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="subsystem-list-heading"
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: theme.textSecondary || '#9E9B93' }}
              >
                Core Subsystems
              </h3>
              <button
                type="button"
                onClick={() => void handleRetryAll()}
                disabled={probingAll}
                className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: theme.cardSecondaryHex || '#262522',
                  borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
                  color: theme.textPrimary || '#E6E4DF'
                }}
              >
                <RefreshCw
                  className={`w-3 h-3 ${probingAll ? 'motion-safe:animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{probingAll ? 'Probing…' : 'Re-probe All'}</span>
              </button>
            </div>

            {SUBSYSTEM_ORDER.map((id) => {
              const snap = snapshots[id];
              const badge = STATE_META[snap.state];
              const isRetrying = retryingId === id;
              return (
                <article
                  key={id}
                  className="p-3.5 rounded-[14px] border space-y-2"
                  style={{
                    backgroundColor: theme.cardHex || '#201F1C',
                    borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-snug">{snap.label}</div>
                      <div
                        className="font-mono text-[11px] mt-0.5 break-all"
                        style={{ color: theme.textMutedHex || '#6E6B64' }}
                      >
                        mode: {snap.mode}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-bold tracking-wide"
                        style={{
                          color: badge.color,
                          backgroundColor: badge.bg,
                          borderColor: badge.border
                        }}
                      >
                        {badge.icon}
                        <span>{badge.shortLabel}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRetryOne(id)}
                        disabled={isRetrying || probingAll}
                        aria-label={`Retry ${snap.label}`}
                        className="px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2"
                        style={{
                          backgroundColor: theme.cardSecondaryHex || '#262522',
                          borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
                          color: theme.textPrimary || '#E6E4DF'
                        }}
                      >
                        {isRetrying ? 'Retrying…' : 'Retry'}
                      </button>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary || '#9E9B93' }}>
                    {snap.reason}
                  </p>

                  {snap.error && (
                    <div
                      className="p-2.5 rounded-lg border text-[11px] space-y-1"
                      style={{
                        backgroundColor: theme.cardSecondaryHex || '#262522',
                        borderColor: badge.border
                      }}
                    >
                      <div className="font-mono font-semibold" style={{ color: badge.color }}>
                        {snap.error.code}
                      </div>
                      <div style={{ color: theme.textPrimary || '#E6E4DF' }}>{snap.error.message}</div>
                      {snap.error.hint && (
                        <div style={{ color: theme.textMutedHex || '#6E6B64' }}>
                          Hint: {snap.error.hint}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>

          {/* Maxed Asset Slot Manifest */}
          <section aria-labelledby="maxed-slots-heading" className="space-y-2.5">
            <h3
              id="maxed-slots-heading"
              className="text-xs font-bold uppercase tracking-wider"
              style={{ color: theme.textSecondary || '#9E9B93' }}
            >
              Maxed Offline Asset Slots
            </h3>
            <div className="space-y-2">
              {MAXED_ASSET_SLOTS.map((slot) => (
                <div
                  key={slot.id}
                  className="p-3 rounded-[14px] border text-[11px] space-y-1.5"
                  style={{
                    backgroundColor: theme.cardHex || '#201F1C',
                    borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs">{slot.label}</span>
                    <span
                      className="font-mono tabular-nums text-[10px]"
                      style={{ color: theme.textMutedHex || '#6E6B64' }}
                    >
                      ~{formatBytesApprox(slot.expectedApproxBytes)} · {slot.license}
                    </span>
                  </div>
                  <div
                    className="font-mono text-[10px] break-all"
                    style={{ color: theme.textSecondary || '#9E9B93' }}
                  >
                    Web: {slot.targetPaths.web}
                  </div>
                  <div
                    className="font-mono text-[10px] break-all"
                    style={{ color: theme.textMutedHex || '#6E6B64' }}
                  >
                    SHA-256: {slot.stagedSha256 ?? 'Not staged locally (run stage-maxed-assets script)'}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section aria-label="Recent redacted server events" className="space-y-2">
            <h3 className="text-xs font-bold" style={{ color: theme.textPrimary || '#E6E4DF' }}>
              Recent Server Events (Redacted)
            </h3>
            {serverEventsError ? (
              <div
                className="p-3 rounded-[14px] border text-[11px]"
                style={{
                  backgroundColor: theme.cardHex || '#201F1C',
                  borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
                  color: theme.textSecondary || '#9E9B93'
                }}
              >
                {serverEventsError}
              </div>
            ) : serverEvents.length === 0 ? (
              <div
                className="p-3 rounded-[14px] border text-[11px]"
                style={{
                  backgroundColor: theme.cardHex || '#201F1C',
                  borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
                  color: theme.textSecondary || '#9E9B93'
                }}
              >
                No recent server audit events recorded in this session.
              </div>
            ) : (
              <div
                className="rounded-[14px] border divide-y text-[11px]"
                style={{
                  backgroundColor: theme.cardHex || '#201F1C',
                  borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
                }}
              >
                {serverEvents.map((ev, idx) => (
                  <div
                    key={`${ev.traceId}-${idx}`}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                    style={{ borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-mono truncate">{ev.event}</div>
                      <div className="text-[10px] font-mono tabular-nums truncate" style={{ color: theme.textMutedHex || '#6E6B64' }}>
                        {ev.traceId} · {ev.outcome}{ev.code ? ` · ${ev.code}` : ''}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-semibold shrink-0" style={{ color: ev.status >= 400 ? 'var(--status-danger-fg)' : 'var(--status-success-fg)' }}>
                      {ev.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <footer
          className="px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: theme.cardHex || '#201F1C',
            borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)'
          }}
        >
          <div className="text-[11px] min-w-0 truncate" role="status" style={{ color: theme.textSecondary || '#9E9B93' }}>
            {copyFeedback ?? 'Exports local JSON bundle without network calls.'}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyJson()}
              className="px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: theme.cardSecondaryHex || '#262522',
                borderColor: theme.cardBorderHex || 'rgba(255,255,255,0.06)',
                color: theme.textPrimary || '#E6E4DF'
              }}
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy JSON</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: theme.accentHex || '#4E78C9',
                color: theme.accentTextHex || '#FFFFFF'
              }}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export</span>
            </button>
          </div>
        </footer>
      </aside>
    </div>
  );
};

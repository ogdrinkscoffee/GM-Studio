import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HardDrive,
  Loader2,
  Pause,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
  XCircle
} from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
import {
  DLC_MANIFEST_URL,
  DlcManifest,
  DlcManifestPack,
  DlcPackId,
  DlcPackRecord,
  DlcPackState,
  PENDING_SHA256_SENTINEL,
  formatDlcBytes
} from '../core/dlc/dlcManifest';
import { studioDlcManager } from '../core/dlc/dlcManager';
import {
  NativeDlcRuntimeKind,
  configureStudioDlcPlatform,
  getNativeDlcRuntimeKind
} from '../core/dlc/nativeDlcDriver';
import {
  DLC_PACK_CARD_CLASSES,
  InlineRefreshHairline,
  SyncRegion
} from './ui/Skeleton';

interface DlcManagerPanelProps {
  focusedPackId?: DlcPackId | null;
}

const STATE_STYLE_MAP: Record<
  DlcPackState,
  { color: string; Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>; label: string }
> = {
  NOT_INSTALLED: { color: '#9E9B93', Icon: HardDrive, label: 'NOT INSTALLED' },
  DOWNLOADING: { color: '#93C5FD', Icon: Loader2, label: 'DOWNLOADING' },
  VERIFYING: { color: '#FCD34D', Icon: ShieldCheck, label: 'VERIFYING' },
  READY: { color: '#6EE7B7', Icon: CheckCircle2, label: 'READY' },
  DEGRADED: { color: '#FCD34D', Icon: AlertTriangle, label: 'DEGRADED' },
  ERROR: { color: '#FCA5A5', Icon: XCircle, label: 'ERROR' }
};

export const DlcManagerPanel: React.FC<DlcManagerPanelProps> = ({ focusedPackId = null }) => {
  const { theme } = useAppTheme();
  const [manifest, setManifest] = useState<DlcManifest>(() => studioDlcManager.getManifest());
  const [records, setRecords] = useState<Record<DlcPackId, DlcPackRecord>>(() => {
    const out = {} as Record<DlcPackId, DlcPackRecord>;
    for (const pack of studioDlcManager.getManifest().packs) {
      out[pack.id] = studioDlcManager.getRecord(pack.id);
    }
    return out;
  });
  const [totalInstalledBytes, setTotalInstalledBytes] = useState<number>(() =>
    studioDlcManager.getTotalInstalledBytes()
  );
  const [hydrateError, setHydrateError] = useState<string | null>(null);
  const [manifestBusy, setManifestBusy] = useState(false);
  const [manifestNotice, setManifestNotice] = useState<string | null>(null);
  const [confirmPurgeId, setConfirmPurgeId] = useState<DlcPackId | null>(null);
  const packRefs = useRef<Partial<Record<DlcPackId, HTMLDivElement | null>>>({});

  const [runtimeKind, setRuntimeKind] = useState<NativeDlcRuntimeKind>(() =>
    getNativeDlcRuntimeKind()
  );
  const isNativeShell = runtimeKind !== 'browser';

  useEffect(() => {
    setRuntimeKind(configureStudioDlcPlatform());
    const unsub = studioDlcManager.subscribe((snapshot) => {
      setManifest(snapshot.manifest);
      setRecords(snapshot.records);
      setTotalInstalledBytes(snapshot.totalInstalledBytes);
    });
    studioDlcManager.hydrate().catch((err) => {
      setHydrateError(err instanceof Error ? err.message : String(err));
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!focusedPackId) return;
    const node = packRefs.current[focusedPackId];
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusedPackId]);

  const handleRefreshManifest = async () => {
    setManifestBusy(true);
    setManifestNotice(null);
    try {
      const response = await fetch(DLC_MANIFEST_URL, { cache: 'no-store' });
      if (!response.ok) {
        setManifestNotice(
          `Manifest fetch returned HTTP ${response.status}. Using bundled manifest v${manifest.releaseTag}.`
        );
        return;
      }
      const data: unknown = await response.json();
      const result = studioDlcManager.setManifest(data);
      if (!result.ok) {
        setManifestNotice(`Rejected remote manifest: ${result.errors.join(' ')}`);
        return;
      }
      setManifestNotice('Manifest refreshed and validated.');
    } catch (err) {
      setManifestNotice(
        `Could not reach ${manifest.releaseTag} manifest (${err instanceof Error ? err.message : String(err)}).`
      );
    } finally {
      setManifestBusy(false);
    }
  };

  const handleInstall = (id: DlcPackId) => {
    setConfirmPurgeId(null);
    void studioDlcManager.install(id).catch((err) => {
      setHydrateError(err instanceof Error ? err.message : String(err));
    });
  };

  const handleVerify = (id: DlcPackId) => {
    void studioDlcManager.verify(id).catch((err) => {
      setHydrateError(err instanceof Error ? err.message : String(err));
    });
  };

  const handlePurge = (id: DlcPackId) => {
    setConfirmPurgeId(null);
    void studioDlcManager.uninstall(id).catch((err) => {
      setHydrateError(err instanceof Error ? err.message : String(err));
    });
  };

  const renderPackCard = (pack: DlcManifestPack) => {
    const rec = records[pack.id];
    const meta = STATE_STYLE_MAP[rec?.state ?? 'NOT_INSTALLED'];
    const StateIcon = meta.Icon;
    const isFocused = focusedPackId === pack.id;
    const isPendingSha = pack.sha256 === PENDING_SHA256_SENTINEL;
    const isPlaceholder = Boolean(pack.optionalPlaceholder || !pack.url);
    const isBusy = rec?.state === 'DOWNLOADING' || rec?.state === 'VERIFYING';
    const isPaused = rec?.errorCode === 'DLC_PAUSED';
    const pct =
      rec?.progress !== null && rec?.progress !== undefined
        ? Math.round(rec.progress * 100)
        : 0;

    return (
      <div
        key={pack.id}
        ref={(el) => {
          packRefs.current[pack.id] = el;
        }}
        className={`${DLC_PACK_CARD_CLASSES} min-h-[116px]`}
        style={{
          backgroundColor: theme.cardSecondaryHex,
          borderColor: isFocused ? theme.accentHex : theme.cardBorderHex
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-display text-xs sm:text-sm font-bold leading-tight" style={{ color: theme.textPrimary }}>
                {pack.name}
              </h4>
              <span
                className="font-mono text-[10px] font-semibold tracking-wide"
                style={{ color: theme.textMutedHex }}
              >
                {pack.license}
              </span>
            </div>
            <p className="text-[11px] leading-snug" style={{ color: theme.textSecondary }}>
              {pack.description}
            </p>
          </div>

          <span
            className="inline-flex items-center gap-1 shrink-0 font-mono text-[10px] font-bold tracking-wide"
            style={{ color: meta.color }}
          >
            <StateIcon
              className={`w-3.5 h-3.5 shrink-0 ${
                rec?.state === 'DOWNLOADING' ? 'motion-safe:animate-spin' : ''
              }`}
              aria-hidden={true}
            />
            <span>{meta.label}</span>
          </span>
        </div>

        {isBusy && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
              <span style={{ color: theme.textSecondary }}>
                {rec.state === 'VERIFYING'
                  ? 'Verifying download…'
                  : `${formatDlcBytes(rec.bytesDownloaded)} / ${formatDlcBytes(rec.totalBytes)}`}
              </span>
              <span style={{ color: theme.textPrimary }}>{pct}%</span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${pack.name} progress`}
              className="h-1.5 w-full rounded overflow-hidden"
              style={{ backgroundColor: theme.cardHex }}
            >
              <div
                className="h-full transition-all"
                style={{ width: `${pct}%`, backgroundColor: theme.accentHex }}
              />
            </div>
          </div>
        )}

        {rec?.errorMessage && (
          <div
            className="rounded-lg border px-2.5 py-1.5 text-[11px] flex items-start gap-2"
            style={{
              borderColor:
                rec.state === 'ERROR'
                  ? 'rgba(252,165,165,0.35)'
                  : 'rgba(252,211,77,0.30)',
              backgroundColor: theme.cardHex,
              color: rec.state === 'ERROR' ? '#FCA5A5' : '#FCD34D'
            }}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden={true} />
            <span className="leading-snug">{rec.errorMessage}</span>
          </div>
        )}

        <div
          className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t"
          style={{ borderColor: theme.cardBorderHex }}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
          {!isBusy && rec?.state !== 'READY' && !isPlaceholder && (
            <button
              type="button"
              disabled={isPendingSha}
              onClick={() => handleInstall(pack.id)}
              className="min-h-[36px] px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentTextHex
              }}
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
              <span>
                {isPendingSha
                  ? 'Awaiting CI Checksum'
                  : isPaused
                  ? 'Resume'
                  : rec?.state === 'ERROR'
                  ? 'Retry'
                  : 'Download'}
              </span>
            </button>
          )}

          {isPlaceholder && (
            <span className="text-[11px] font-mono" style={{ color: theme.textMutedHex }}>
              Optional placeholder — disabled until manifest URL is published.
            </span>
          )}

          {rec?.state === 'DOWNLOADING' && (
            <>
              <button
                type="button"
                onClick={() => studioDlcManager.pause(pack.id)}
                className="min-h-[36px] px-3 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: theme.cardHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              >
                <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span>Pause</span>
              </button>
              <button
                type="button"
                onClick={() => studioDlcManager.cancel(pack.id)}
                className="min-h-[36px] px-3 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: theme.cardHex,
                  borderColor: theme.cardBorderHex,
                  color: '#FCA5A5'
                }}
              >
                <X className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span>Cancel</span>
              </button>
            </>
          )}

          {(rec?.state === 'READY' || rec?.state === 'DEGRADED') && (
            <>
              <button
                type="button"
                onClick={() => handleVerify(pack.id)}
                className="min-h-[36px] px-3 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: theme.cardHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                <span>Verify</span>
              </button>

              {confirmPurgeId === pack.id ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePurge(pack.id)}
                    className="min-h-[36px] px-3 rounded-lg text-[11px] font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{ backgroundColor: '#991B1B', color: '#FEF2F2' }}
                  >
                    Confirm Uninstall
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPurgeId(null)}
                    className="min-h-[36px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: theme.cardHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.textSecondary
                    }}
                  >
                    Keep
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmPurgeId(pack.id)}
                  className="min-h-[36px] px-3 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    backgroundColor: theme.cardHex,
                    borderColor: theme.cardBorderHex,
                    color: '#FCA5A5'
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                  <span>Uninstall</span>
                </button>
              )}
            </>
          )}
          </div>

          {pack.compressedBytes > 0 && (
            <span
              className="font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0"
              style={{ color: theme.textSecondary }}
            >
              {formatDlcBytes(pack.compressedBytes)}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3 text-xs">
      <div
        className="p-3.5 sm:p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4"
        style={{
          backgroundColor: theme.cardSecondaryHex,
          borderColor: theme.cardBorderHex
        }}
      >
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} aria-hidden={true} />
            <span className="font-display text-sm font-bold leading-tight" style={{ color: theme.textPrimary }}>
              Offline Packs (Base + DLC)
            </span>
          </div>
          <p className="text-[11px] leading-relaxed" style={{ color: theme.textSecondary }}>
            Base install includes Stockfish 19 (SFNNv16), bundled 177.98 MB Polyglot opening book, and curated starter puzzles. Heavy neural models &amp; full 6.2M+ datasets install here on demand.
          </p>
        </div>

        <div
          className="flex items-center justify-between sm:justify-end gap-3.5 shrink-0 pt-2.5 sm:pt-0 border-t sm:border-t-0"
          style={{ borderColor: theme.cardBorderHex }}
        >
          <div className="sm:text-right font-mono tabular-nums whitespace-nowrap">
            <span className="block text-[10px] uppercase tracking-wide" style={{ color: theme.textMutedHex }}>
              Installed DLC
            </span>
            <span className="text-xs font-bold" style={{ color: theme.textPrimary }}>
              {formatDlcBytes(totalInstalledBytes)}
            </span>
          </div>
          <button
            type="button"
            disabled={manifestBusy}
            aria-busy={manifestBusy || undefined}
            onClick={() => void handleRefreshManifest()}
            className="min-h-[36px] px-3 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 shrink-0 ${manifestBusy ? 'motion-safe:animate-spin' : ''}`}
              aria-hidden={true}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <InlineRefreshHairline active={manifestBusy} reserveSpace label="Refreshing DLC manifest" />

      {!isNativeShell && (
        <div
          className="rounded-xl border px-3.5 py-2.5 text-[11px] leading-relaxed flex items-start gap-2.5"
          style={{
            borderColor: 'rgba(252,211,77,0.3)',
            backgroundColor: theme.cardSecondaryHex,
            color: theme.textSecondary
          }}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-300" aria-hidden={true} />
          <span>
            Browser preview mode detected. Native resumable downloads run inside the Android APK or Windows Tauri app. No fake fallback downloads are simulated here.
          </span>
        </div>
      )}

      {manifestNotice && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border px-3 py-1.5 text-[11px]"
          style={{
            borderColor: theme.cardBorderHex,
            backgroundColor: theme.cardSecondaryHex,
            color: theme.textSecondary
          }}
        >
          {manifestNotice}
        </div>
      )}

      {hydrateError && (
        <div
          role="alert"
          className="rounded-lg border px-3 py-1.5 text-[11px]"
          style={{
            borderColor: 'rgba(252,165,165,0.4)',
            backgroundColor: theme.cardSecondaryHex,
            color: '#FCA5A5'
          }}
        >
          Failed to read DLC registry: {hydrateError}
        </div>
      )}

      <SyncRegion
        isBusy={manifestBusy}
        liveMessage={manifestNotice ?? ''}
        label="Offline DLC pack list"
        className="space-y-2.5"
      >
        {manifest.packs.map(renderPackCard)}
      </SyncRegion>
    </div>
  );
};

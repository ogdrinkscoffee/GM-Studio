import React, { useEffect, useState } from 'react';
import {
  Download,
  ShieldCheck,
  AlertTriangle,
  Settings,
  X,
  RefreshCw,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import {
  AndroidUpdateState,
  cancelAndroidUpdateDownload,
  dismissAndroidUpdateForSession,
  formatApkBytes,
  formatUpdateSavingsSummary,
  getAndroidUpdateStateSnapshot,
  hasAndroidNativeBridge,
  isUpdateVersionSnoozedForSession,
  openAndroidExternalUrl,
  openAndroidInstallPermissions,
  reloadAndroidUpdatedApp,
  startAndroidUpdateDownload,
  startFullApkFallbackDownload,
  subscribeAndroidUpdateState,
  triggerAndroidUpdateCheck,
  triggerAndroidUpdateInstall,
  triggerSilentAndroidUpdateCheck
} from '../utils/androidBridge';
import { ModalContentSkeleton, Skeleton } from './ui/Skeleton';

export function shouldDisplayAndroidUpdateModal(
  state: AndroidUpdateState,
  isNative: boolean,
  isSnoozed = false
): boolean {
  if (!isNative || isSnoozed) return false;
  return (
    state.status === 'available' ||
    state.status === 'downloading' ||
    state.status === 'verifying' ||
    state.status === 'permission_required' ||
    state.status === 'installing' ||
    state.status === 'ready' ||
    (state.status === 'checking' && state.isManual) ||
    (state.status === 'up_to_date' && state.isManual) ||
    (state.status === 'error' && state.isManual) ||
    (state.status === 'unavailable' && state.isManual)
  );
}

export const AndroidUpdateBannerModal: React.FC<{ state: AndroidUpdateState }> = ({ state }) => {
  const hasTotalBytes = state.totalBytes > 0;
  const progressLabel = hasTotalBytes
    ? `${formatApkBytes(state.bytesDownloaded)} / ${formatApkBytes(state.totalBytes)} (${state.progressPercent}%)`
    : `${formatApkBytes(state.bytesDownloaded)} downloaded`;

  const isGitHubFallback =
    state.updateSource === 'github_release' && Boolean(state.releaseUrl);
  const isWebReloadReady =
    (state.status === 'ready' || state.status === 'installing') &&
    (state.installerMode === 'web_reload' || state.updateDelivery === 'web_bundle');

  const effectiveDownloadBytes =
    typeof state.downloadBytes === 'number' && state.downloadBytes > 0
      ? state.downloadBytes
      : state.totalBytes;

  const deliveryLabel =
    state.updateDelivery === 'web_bundle'
      ? 'Web update'
      : state.updateDelivery === 'apk_delta'
      ? 'Delta patch'
      : state.updateDelivery === 'apk_full'
      ? 'Full package'
      : null;

  const savingsSummary = formatUpdateSavingsSummary(effectiveDownloadBytes, state.fullApkBytes);

  const handleLater = () => {
    dismissAndroidUpdateForSession(state.latestVersionCode, state.latestVersion);
  };

  const handleClose = () => {
    dismissAndroidUpdateForSession(null, null);
  };

  const handleOpenRelease = () => {
    if (state.releaseUrl) {
      openAndroidExternalUrl(state.releaseUrl);
    }
  };

  const handleUpdateClick = () => {
    if (isGitHubFallback) {
      handleOpenRelease();
      return;
    }
    if (state.bytesDownloaded > 0 && state.totalBytes > 0 && state.bytesDownloaded === state.totalBytes) {
      triggerAndroidUpdateInstall();
      return;
    }
    startAndroidUpdateDownload();
  };

  const handleRetry = () => {
    if (state.errorCode === 'patch_fallback_available') {
      startFullApkFallbackDownload();
      return;
    }
    if (state.latestVersionCode && state.expectedSha256) {
      startAndroidUpdateDownload();
    } else {
      triggerAndroidUpdateCheck();
    }
  };

  const title =
    state.status === 'checking'
      ? 'Checking for updates…'
      : state.status === 'up_to_date'
      ? 'You are up to date'
      : state.status === 'available'
      ? 'New update available'
      : state.status === 'downloading'
      ? 'Downloading update…'
      : state.status === 'verifying'
      ? state.updateDelivery === 'apk_delta'
        ? 'Applying delta patch…'
        : state.updateDelivery === 'web_bundle'
        ? 'Installing web update…'
        : 'Verifying checksum…'
      : state.status === 'permission_required'
      ? 'Allow app installs'
      : isWebReloadReady
      ? 'Web update ready'
      : state.status === 'installing' || state.status === 'ready'
      ? 'Opening installer…'
      : state.status === 'unavailable'
      ? 'No update published'
      : 'Update failed';

  const HeaderIcon =
    state.status === 'error' || state.status === 'unavailable'
      ? AlertTriangle
      : state.status === 'up_to_date'
      ? CheckCircle2
      : state.status === 'verifying'
      ? ShieldCheck
      : state.status === 'permission_required'
      ? Settings
      : state.status === 'checking'
      ? RefreshCw
      : Download;

  const isDismissibleWithSnooze =
    state.status === 'available' || state.status === 'permission_required';

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="android-update-modal-title"
    >
      <div
        className="w-full max-w-sm rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--gm-card, #1e1d1a)',
          borderColor: 'var(--gm-border, rgba(255,255,255,0.14))',
          color: 'var(--gm-text, #f4f4f5)'
        }}
      >
        <div
          className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 border-b"
          style={{ borderColor: 'var(--gm-border, rgba(255,255,255,0.12))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
              style={{
                backgroundColor:
                  state.status === 'error'
                    ? 'rgba(244,63,94,0.14)'
                    : 'var(--gm-card-2, rgba(255,255,255,0.06))',
                borderColor:
                  state.status === 'error'
                    ? 'rgba(244,63,94,0.35)'
                    : 'var(--gm-border, rgba(255,255,255,0.12))',
                color:
                  state.status === 'error'
                    ? '#e11d48'
                    : 'var(--gm-accent, #10b981)'
              }}
            >
              <HeaderIcon className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 id="android-update-modal-title" className="text-sm font-bold leading-tight truncate">
                {title}
              </h2>
              <p
                className="text-[11px] mt-0.5 tabular-nums"
                style={{ color: 'var(--gm-muted, rgba(161,161,170,1))' }}
              >
                v{state.currentVersion} ({state.currentVersionCode})
                {state.latestVersion && state.status !== 'up_to_date'
                  ? ` → v${state.latestVersion}${state.latestVersionCode ? ` (${state.latestVersionCode})` : ''}`
                  : ''}
              </p>
            </div>
          </div>
          {state.status !== 'verifying' && state.status !== 'downloading' && (
            <button
              type="button"
              onClick={isDismissibleWithSnooze ? handleLater : handleClose}
              aria-label="Close update dialog"
              className="p-1 rounded-lg opacity-70 hover:opacity-100 cursor-pointer shrink-0 focus:outline-none focus:ring-2"
              style={{ color: 'var(--gm-text-2, inherit)' }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="px-4 py-3.5 space-y-3 text-xs leading-relaxed">
          {state.status === 'checking' && (
            <div aria-busy="true" aria-label="Checking Android APK release manifest">
              <ModalContentSkeleton rows={2} />
            </div>
          )}

          {state.status === 'up_to_date' && (
            <div
              className="rounded-lg border px-3 py-2.5 text-[11px] space-y-1"
              style={{
                borderColor: 'var(--gm-border, rgba(255,255,255,0.14))',
                backgroundColor: 'var(--gm-card-2, rgba(255,255,255,0.04))'
              }}
            >
              <p className="font-semibold" style={{ color: 'var(--gm-text, inherit)' }}>
                Grandmaster Studio v{state.currentVersion} (build {state.currentVersionCode}) is the latest release.
              </p>
              {state.latestVersion && (
                <p style={{ color: 'var(--gm-muted, inherit)' }}>
                  Latest published manifest matches v{state.latestVersion}.
                </p>
              )}
            </div>
          )}

          {state.status === 'available' && (
            <>
              {(deliveryLabel || savingsSummary) && !isGitHubFallback && (
                <div
                  data-testid="apk-update-delivery-summary"
                  className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium tabular-nums"
                  style={{ color: 'var(--gm-accent, #10b981)' }}
                >
                  {deliveryLabel && <span>{deliveryLabel}</span>}
                  {deliveryLabel && savingsSummary && <span aria-hidden="true">·</span>}
                  {savingsSummary && <span>{savingsSummary}</span>}
                </div>
              )}
              {state.isCancelled && state.errorMessage && (
                <div
                  className="rounded-lg border px-2.5 py-2 text-[11px]"
                  style={{
                    borderColor: 'rgba(245,158,11,0.4)',
                    backgroundColor: 'rgba(245,158,11,0.12)'
                  }}
                >
                  {state.errorMessage}
                </div>
              )}
              {state.releaseNotes && (
                <div
                  className="rounded-lg border p-2.5 max-h-36 overflow-y-auto whitespace-pre-wrap text-[11px]"
                  style={{
                    borderColor: 'var(--gm-border, rgba(255,255,255,0.12))',
                    backgroundColor: 'var(--gm-card-2, rgba(255,255,255,0.04))',
                    color: 'var(--gm-text-2, inherit)'
                  }}
                >
                  {state.releaseNotes}
                </div>
              )}
              <p className="text-[11px]" style={{ color: 'var(--gm-muted, inherit)' }}>
                {isGitHubFallback
                  ? 'A newer release is published on GitHub without a verified manifest checksum. Open the release page to download and install the latest APK.'
                  : state.updateDelivery === 'web_bundle'
                  ? 'Only web assets changed. Verified with SHA-256 and applied inside the app without reinstalling the APK.'
                  : state.updateDelivery === 'apk_delta'
                  ? 'Patches your installed APK locally with SHA-256 verification before Android updates the app.'
                  : "The APK is verified with SHA-256 before installation. Android's package installer handles closing, replacing, and relaunching the app."}
              </p>
            </>
          )}

          {state.status === 'downloading' && (
            <div className="space-y-2">
              <div
                className="w-full h-2 rounded-full overflow-hidden border"
                style={{
                  backgroundColor: 'var(--gm-card-2, rgba(128,128,128,0.2))',
                  borderColor: 'var(--gm-border, rgba(128,128,128,0.2))'
                }}
              >
                {hasTotalBytes ? (
                  <div
                    data-testid="apk-download-determinate-bar"
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${Math.max(2, state.progressPercent)}%`,
                      backgroundColor: 'var(--gm-accent, #10b981)'
                    }}
                  />
                ) : (
                  <Skeleton className="h-full w-full rounded-full" />
                )}
              </div>
              <div
                className="flex items-center justify-between text-[11px] tabular-nums"
                style={{ color: 'var(--gm-text-2, inherit)' }}
              >
                <span>{progressLabel}</span>
                <span>SHA-256 check next</span>
              </div>
            </div>
          )}

          {state.status === 'verifying' && (
            <div className="space-y-1.5">
              <p className="text-[12px] font-medium tabular-nums">
                {state.updateDelivery === 'web_bundle'
                  ? 'Verifying & unpacking web update…'
                  : state.updateDelivery === 'apk_delta'
                  ? `Applying delta patch & verifying SHA-256${state.progressPercent > 0 ? ` (${state.progressPercent}%)` : ''}…`
                  : 'Checking APK SHA-256 integrity…'}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--gm-muted, inherit)' }}>
                Corrupt or mismatched packages are deleted automatically before launch.
              </p>
            </div>
          )}

          {state.status === 'permission_required' && (
            <p className="text-[12px]" style={{ color: 'var(--gm-text-2, inherit)' }}>
              {state.errorMessage ||
                'Android requires permission for Grandmaster Studio to install downloaded updates. Enable "Allow from this source" in Settings, then return to continue.'}
            </p>
          )}

          {(state.status === 'installing' || state.status === 'ready') && (
            isWebReloadReady ? (
              <div className="space-y-1.5">
                <p className="text-[12px] font-medium">
                  Web update verified and installed.
                </p>
                <p className="text-[11px]" style={{ color: 'var(--gm-muted, inherit)' }}>
                  Reload Grandmaster Studio now to start using v{state.latestVersion || state.currentVersion}.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-[12px] font-medium">
                  Confirm the update in Android&apos;s system installer dialog.
                </p>
                <p className="text-[11px]" style={{ color: 'var(--gm-muted, inherit)' }}>
                  Android manages replacing this APK and relaunching the app
                  {state.installerMode === 'file_provider'
                    ? ' (via FileProvider fallback).'
                    : ' (via PackageInstaller session).'}
                </p>
              </div>
            )
          )}

          {(state.status === 'error' || state.status === 'unavailable') && (
            <div
              className="rounded-lg border px-3 py-2.5 text-[11px] space-y-1"
              style={{
                borderColor:
                  state.status === 'error'
                    ? 'rgba(244,63,94,0.4)'
                    : 'var(--gm-border, rgba(255,255,255,0.14))',
                backgroundColor:
                  state.status === 'error'
                    ? 'rgba(244,63,94,0.12)'
                    : 'var(--gm-card-2, rgba(255,255,255,0.04))'
              }}
            >
              <p className="font-medium">
                {state.errorMessage || 'Unable to complete update check.'}
              </p>
              {state.errorCode && (
                <p className="font-mono text-[10px]" style={{ color: 'var(--gm-muted, inherit)' }}>
                  Code: {state.errorCode}
                </p>
              )}
            </div>
          )}
        </div>

        <div
          className="flex items-center justify-end gap-2 px-4 py-3 border-t"
          style={{ borderColor: 'var(--gm-border, rgba(255,255,255,0.12))' }}
        >
          {state.status === 'checking' && (
            <button
              type="button"
              onClick={handleClose}
              className="px-3.5 py-2 rounded-xl border text-xs font-semibold hover:opacity-90 cursor-pointer focus:outline-none focus:ring-2"
              style={{
                borderColor: 'var(--gm-border, rgba(255,255,255,0.16))',
                color: 'var(--gm-text-2, inherit)',
                backgroundColor: 'var(--gm-card-2, transparent)'
              }}
            >
              Hide
            </button>
          )}

          {state.status === 'available' && (
            <>
              <button
                type="button"
                onClick={handleLater}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold hover:opacity-90 cursor-pointer focus:outline-none focus:ring-2"
                style={{
                  borderColor: 'var(--gm-border, rgba(255,255,255,0.16))',
                  color: 'var(--gm-text-2, inherit)',
                  backgroundColor: 'var(--gm-card-2, transparent)'
                }}
              >
                Later
              </button>
              <button
                type="button"
                onClick={handleUpdateClick}
                data-testid={isGitHubFallback ? 'apk-open-github-release' : 'apk-in-app-update-btn'}
                className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer focus:outline-none focus:ring-2 tabular-nums whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'var(--gm-accent, #10b981)',
                  color: 'var(--gm-accent-text, #052e16)'
                }}
              >
                {isGitHubFallback && <ExternalLink className="w-3.5 h-3.5" />}
                <span>
                  {isGitHubFallback
                    ? 'Open Release'
                    : effectiveDownloadBytes > 0
                    ? `Update (${formatApkBytes(effectiveDownloadBytes)})`
                    : 'Update'}
                </span>
              </button>
            </>
          )}

          {state.status === 'downloading' && (
            <button
              type="button"
              onClick={() => cancelAndroidUpdateDownload()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold hover:opacity-90 cursor-pointer focus:outline-none focus:ring-2"
              style={{
                borderColor: 'var(--gm-border, rgba(255,255,255,0.16))',
                color: 'var(--gm-text-2, inherit)',
                backgroundColor: 'var(--gm-card-2, transparent)'
              }}
            >
              Cancel
            </button>
          )}

          {state.status === 'permission_required' && (
            <>
              <button
                type="button"
                onClick={handleLater}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold hover:opacity-90 cursor-pointer focus:outline-none focus:ring-2"
                style={{
                  borderColor: 'var(--gm-border, rgba(255,255,255,0.16))',
                  color: 'var(--gm-text-2, inherit)',
                  backgroundColor: 'var(--gm-card-2, transparent)'
                }}
              >
                Later
              </button>
              <button
                type="button"
                onClick={() => openAndroidInstallPermissions()}
                className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'var(--gm-accent, #10b981)',
                  color: 'var(--gm-accent-text, #052e16)'
                }}
              >
                Open Settings
              </button>
            </>
          )}

          {isWebReloadReady && (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold hover:opacity-90 cursor-pointer focus:outline-none focus:ring-2"
                style={{
                  borderColor: 'var(--gm-border, rgba(255,255,255,0.16))',
                  color: 'var(--gm-text-2, inherit)',
                  backgroundColor: 'var(--gm-card-2, transparent)'
                }}
              >
                Later
              </button>
              <button
                type="button"
                onClick={() => reloadAndroidUpdatedApp()}
                data-testid="apk-web-reload-btn"
                className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer focus:outline-none focus:ring-2 whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'var(--gm-accent, #10b981)',
                  color: 'var(--gm-accent-text, #052e16)'
                }}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Now</span>
              </button>
            </>
          )}

          {!isWebReloadReady &&
            (state.status === 'installing' ||
              state.status === 'ready' ||
              state.status === 'up_to_date' ||
              state.status === 'unavailable') && (
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold hover:opacity-90 cursor-pointer focus:outline-none focus:ring-2"
              style={{
                borderColor: 'var(--gm-border, rgba(255,255,255,0.16))',
                color: 'var(--gm-text-2, inherit)',
                backgroundColor: 'var(--gm-card-2, transparent)'
              }}
            >
              Close
            </button>
          )}

          {state.status === 'error' && (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold hover:opacity-90 cursor-pointer focus:outline-none focus:ring-2"
                style={{
                  borderColor: 'var(--gm-border, rgba(255,255,255,0.16))',
                  color: 'var(--gm-text-2, inherit)',
                  backgroundColor: 'var(--gm-card-2, transparent)'
                }}
              >
                Close
              </button>
              {state.errorCode !== 'manifest_invalid_sha256' &&
                state.errorCode !== 'untrusted_url' &&
                state.errorCode !== 'installer_conflict' && (
                  <button
                    type="button"
                    onClick={handleRetry}
                    data-testid={
                      state.errorCode === 'patch_fallback_available'
                        ? 'apk-full-fallback-btn'
                        : 'apk-retry-btn'
                    }
                    className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer focus:outline-none focus:ring-2 tabular-nums whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: 'var(--gm-accent, #10b981)',
                      color: 'var(--gm-accent-text, #052e16)'
                    }}
                  >
                    {state.errorCode === 'patch_fallback_available' ? (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {typeof state.fullApkBytes === 'number' && state.fullApkBytes > 0
                            ? `Full APK (${formatApkBytes(state.fullApkBytes)})`
                            : 'Download Full APK'}
                        </span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </>
                    )}
                  </button>
                )}
              {(state.errorCode === 'installer_conflict' ||
                state.errorCode === 'manifest_invalid_sha256') &&
                state.releaseUrl && (
                  <button
                    type="button"
                    onClick={handleOpenRelease}
                    data-testid="apk-error-open-release"
                    className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer focus:outline-none focus:ring-2"
                    style={{
                      backgroundColor: 'var(--gm-accent, #10b981)',
                      color: 'var(--gm-accent-text, #052e16)'
                    }}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Release</span>
                  </button>
                )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Theme-matched Android APK self-update modal.
 * Only renders when running inside the Android APK shell with an active update
 * state (never interrupts offline-first gameplay on silent checks).
 */
export const AndroidUpdateBanner: React.FC = () => {
  const [state, setState] = useState<AndroidUpdateState>(() => getAndroidUpdateStateSnapshot());

  useEffect(() => {
    setState(getAndroidUpdateStateSnapshot());
    return subscribeAndroidUpdateState(next => {
      setState(next);
    });
  }, []);

  const isNative = hasAndroidNativeBridge();
  const isSnoozed =
    !state.isManual &&
    state.status === 'available' &&
    isUpdateVersionSnoozedForSession(state.latestVersionCode, state.latestVersion);

  const shouldShowModal = shouldDisplayAndroidUpdateModal(state, isNative, isSnoozed);

  useEffect(() => {
    if (!isNative || typeof window === 'undefined') return;
    const onOnline = () => {
      triggerSilentAndroidUpdateCheck();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [isNative]);

  useEffect(() => {
    if (!shouldShowModal) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (state.status === 'verifying') return;
      ev.preventDefault();
      if (state.status === 'downloading') {
        cancelAndroidUpdateDownload();
        return;
      }
      dismissAndroidUpdateForSession(state.latestVersionCode, state.latestVersion);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shouldShowModal, state.status, state.latestVersionCode, state.latestVersion]);

  if (!shouldShowModal) {
    return null;
  }

  return <AndroidUpdateBannerModal state={state} />;
};

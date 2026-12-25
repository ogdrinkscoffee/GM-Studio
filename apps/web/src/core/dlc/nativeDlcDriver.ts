/**
 * Native platform driver adapters connecting `studioDlcManager` to:
 * 1. Android Kotlin `window.Android.dlcDispatch` (`DlcPackManager.kt`)
 * 2. Windows/Desktop Tauri v2 `window.__TAURI_INTERNALS__.invoke` (`src-tauri/src/dlc.rs`)
 * 3. Honest browser/preview fallback (`createBrowserUnsupportedPlatformDriver`)
 */

import { DlcManifestPack, DlcPackId } from './dlcManifest';
import {
  DlcDownloadCallbacks,
  DlcPlatformDriver,
  createBrowserUnsupportedPlatformDriver,
  studioDlcManager
} from './dlcManager';

export type NativeDlcRuntimeKind = 'android' | 'tauri' | 'browser';

interface TauriInternalsLike {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  transformCallback?: (callback: (payload: unknown) => void, once?: boolean) => number;
  unregisterCallback?: (id: number) => void;
}

interface AndroidDlcResponse {
  ok?: boolean;
  errorCode?: string;
  error?: string;
  bytes?: number;
  bytesWritten?: number;
  resumeSupported?: boolean;
  sha256?: string;
  localPath?: string;
  installedBytes?: number;
  exists?: boolean;
}

interface DlcProgressEventPayload {
  packId: string;
  bytesDownloaded: number;
  totalBytes: number;
  resumeSupported: boolean;
}

function getTauriInternals(): TauriInternalsLike | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { __TAURI_INTERNALS__?: TauriInternalsLike })
    .__TAURI_INTERNALS__;
  return candidate && typeof candidate.invoke === 'function' ? candidate : null;
}

export function hasAndroidDlcBridge(): boolean {
  return typeof window !== 'undefined' && typeof window.Android?.dlcDispatch === 'function';
}

export function hasTauriDlcBridge(): boolean {
  return getTauriInternals() !== null;
}

export function getNativeDlcRuntimeKind(): NativeDlcRuntimeKind {
  if (hasAndroidDlcBridge()) return 'android';
  if (hasTauriDlcBridge()) return 'tauri';
  return 'browser';
}

export function hasNativeDlcBridge(): boolean {
  return getNativeDlcRuntimeKind() !== 'browser';
}

function createAbortError(message = 'Aborted'): Error {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Android Kotlin bridge adapter (`DlcPackManager.kt` via `window.Android.dlcDispatch`).
 */
export function createAndroidDlcPlatformDriver(): DlcPlatformDriver {
  let reqCounter = 0;
  const pending = new Map<
    string,
    { resolve: (res: AndroidDlcResponse) => void; reject: (err: Error) => void }
  >();
  const progressHandlers = new Map<string, DlcDownloadCallbacks['onProgress']>();

  const ensureHooks = () => {
    if (typeof window === 'undefined') return;
    window.__onNativeDlcResult = (requestId: string, raw: Record<string, unknown>) => {
      const entry = pending.get(requestId);
      if (!entry) return;
      pending.delete(requestId);
      const res = (raw ?? {}) as AndroidDlcResponse;
      if (res.ok === true) {
        entry.resolve(res);
      } else if (res.errorCode === 'ABORTED') {
        entry.reject(createAbortError(res.error ?? 'Download aborted.'));
      } else {
        entry.reject(new Error(res.error ?? `Native DLC error (${res.errorCode ?? 'unknown'})`));
      }
    };
    window.__onNativeDlcProgress = (payload: DlcProgressEventPayload) => {
      if (!payload || typeof payload.packId !== 'string') return;
      const handler = progressHandlers.get(payload.packId);
      if (!handler) return;
      handler(
        toFiniteNumber(payload.bytesDownloaded),
        toFiniteNumber(payload.totalBytes),
        Boolean(payload.resumeSupported)
      );
    };
  };

  const callNative = (action: string, payload: Record<string, unknown> = {}): Promise<AndroidDlcResponse> => {
    if (!hasAndroidDlcBridge()) {
      return Promise.reject(new Error('Android DLC bridge is unavailable.'));
    }
    ensureHooks();
    const requestId = `dlc_${Date.now().toString(36)}_${++reqCounter}`;
    return new Promise<AndroidDlcResponse>((resolve, reject) => {
      pending.set(requestId, { resolve, reject });
      try {
        window.Android!.dlcDispatch!(requestId, action, JSON.stringify(payload));
      } catch (err) {
        pending.delete(requestId);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  };

  return {
    async getAvailableDiskBytes() {
      const res = await callNative('getAvailableDiskBytes');
      return typeof res.bytes === 'number' && Number.isFinite(res.bytes) ? res.bytes : null;
    },
    async getTempFileSize(packId: DlcPackId) {
      const res = await callNative('getTempFileSize', { packId });
      return toFiniteNumber(res.bytes);
    },
    async downloadToTemp(
      pack: DlcManifestPack,
      resumeFromByte: number,
      signal: AbortSignal,
      callbacks: DlcDownloadCallbacks
    ) {
      if (signal.aborted) {
        throw createAbortError('Download aborted before start.');
      }
      progressHandlers.set(pack.id, callbacks.onProgress);
      try {
        const res = await callNative('downloadToTemp', {
          packId: pack.id,
          url: pack.url ?? '',
          compressedBytes: pack.compressedBytes,
          resumeFromByte
        });
        return {
          bytesWritten: toFiniteNumber(res.bytesWritten),
          resumeSupported: Boolean(res.resumeSupported)
        };
      } finally {
        progressHandlers.delete(pack.id);
      }
    },
    notifyAbort(packId: DlcPackId, keepTemp: boolean) {
      return callNative('abortDownload', { packId, keepTemp }).then(() => undefined);
    },
    async hashFile(target: 'temp' | 'installed', pack: DlcManifestPack) {
      const res = await callNative('hashFile', {
        packId: pack.id,
        target,
        targetFilename: pack.targetFilename
      });
      if (typeof res.sha256 !== 'string' || !res.sha256) {
        throw new Error('Native Android hasher returned empty SHA-256.');
      }
      return res.sha256;
    },
    async finalizeAtomically(pack: DlcManifestPack) {
      const res = await callNative('finalizeAtomically', {
        packId: pack.id,
        format: pack.format,
        targetFilename: pack.targetFilename,
        sha256: pack.sha256
      });
      return {
        localPath: String(res.localPath ?? pack.targetFilename),
        installedBytes: toFiniteNumber(res.installedBytes, pack.installedBytes)
      };
    },
    async deleteTempFile(packId: DlcPackId) {
      await callNative('deleteTempFile', { packId });
    },
    async deleteInstalledPack(pack: DlcManifestPack) {
      await callNative('deleteInstalledPack', { targetFilename: pack.targetFilename });
    },
    async existsInstalled(pack: DlcManifestPack) {
      const res = await callNative('existsInstalled', { targetFilename: pack.targetFilename });
      return Boolean(res.exists);
    }
  };
}

/**
 * Windows/Desktop Tauri v2 Rust command adapter (`src-tauri/src/dlc.rs`).
 */
export function createTauriDlcPlatformDriver(): DlcPlatformDriver {
  const requireTauri = (): TauriInternalsLike => {
    const tauri = getTauriInternals();
    if (!tauri) {
      throw new Error('Tauri IPC runtime is unavailable.');
    }
    return tauri;
  };

  return {
    async getAvailableDiskBytes() {
      const tauri = requireTauri();
      const bytes = await tauri.invoke<number>('dlc_get_available_disk_bytes');
      return typeof bytes === 'number' && Number.isFinite(bytes) ? bytes : null;
    },
    async getTempFileSize(packId: DlcPackId) {
      const tauri = requireTauri();
      const bytes = await tauri.invoke<number>('dlc_get_temp_file_size', { packId });
      return toFiniteNumber(bytes);
    },
    async downloadToTemp(
      pack: DlcManifestPack,
      resumeFromByte: number,
      signal: AbortSignal,
      callbacks: DlcDownloadCallbacks
    ) {
      const tauri = requireTauri();
      if (signal.aborted) {
        throw createAbortError('Download aborted before start.');
      }

      let unlisten: (() => Promise<void>) | null = null;
      if (typeof tauri.transformCallback === 'function') {
        const cbId = tauri.transformCallback((rawEvent: unknown) => {
          const ev = rawEvent as { payload?: DlcProgressEventPayload } | null;
          const payload = ev?.payload;
          if (!payload || payload.packId !== pack.id) return;
          callbacks.onProgress(
            toFiniteNumber(payload.bytesDownloaded),
            toFiniteNumber(payload.totalBytes),
            Boolean(payload.resumeSupported)
          );
        });
        try {
          const eventId = await tauri.invoke<number>('plugin:event|listen', {
            event: 'dlc://progress',
            target: { kind: 'Any' },
            handler: cbId
          });
          unlisten = async () => {
            await tauri.invoke('plugin:event|unlisten', { event: 'dlc://progress', eventId });
            tauri.unregisterCallback?.(cbId);
          };
        } catch (err) {
          console.warn('[DLC] Could not subscribe to Tauri dlc://progress event:', err);
          tauri.unregisterCallback?.(cbId);
        }
      }

      try {
        const res = await tauri.invoke<{ bytesWritten: number; resumeSupported: boolean }>(
          'dlc_download_to_temp',
          {
            packId: pack.id,
            url: pack.url ?? '',
            compressedBytes: pack.compressedBytes,
            resumeFromByte
          }
        );
        return {
          bytesWritten: toFiniteNumber(res?.bytesWritten),
          resumeSupported: Boolean(res?.resumeSupported)
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === 'ABORTED' || msg.includes('ABORTED')) {
          throw createAbortError('Download aborted.');
        }
        throw err instanceof Error ? err : new Error(msg);
      } finally {
        if (unlisten) {
          await unlisten().catch((err) => {
            console.warn('[DLC] Failed to remove Tauri progress listener:', err);
          });
        }
      }
    },
    notifyAbort(packId: DlcPackId, keepTemp: boolean) {
      const tauri = getTauriInternals();
      if (!tauri) return;
      return tauri.invoke<void>('dlc_abort_download', { packId, keepTemp });
    },
    async hashFile(target: 'temp' | 'installed', pack: DlcManifestPack) {
      const tauri = requireTauri();
      const sha256 = await tauri.invoke<string>('dlc_hash_file', {
        packId: pack.id,
        target,
        targetFilename: pack.targetFilename
      });
      if (typeof sha256 !== 'string' || !sha256) {
        throw new Error('Native Tauri hasher returned empty SHA-256.');
      }
      return sha256;
    },
    async finalizeAtomically(pack: DlcManifestPack) {
      const tauri = requireTauri();
      const res = await tauri.invoke<{ localPath: string; installedBytes: number }>(
        'dlc_finalize_atomically',
        {
          packId: pack.id,
          format: pack.format,
          targetFilename: pack.targetFilename,
          sha256: pack.sha256
        }
      );
      return {
        localPath: String(res?.localPath ?? pack.targetFilename),
        installedBytes: toFiniteNumber(res?.installedBytes, pack.installedBytes)
      };
    },
    async deleteTempFile(packId: DlcPackId) {
      const tauri = requireTauri();
      await tauri.invoke<void>('dlc_delete_temp_file', { packId });
    },
    async deleteInstalledPack(pack: DlcManifestPack) {
      const tauri = requireTauri();
      await tauri.invoke<void>('dlc_delete_installed_pack', {
        targetFilename: pack.targetFilename
      });
    },
    async existsInstalled(pack: DlcManifestPack) {
      const tauri = requireTauri();
      const exists = await tauri.invoke<boolean>('dlc_exists_installed', {
        targetFilename: pack.targetFilename
      });
      return Boolean(exists);
    }
  };
}

export function createAutoDlcPlatformDriver(): DlcPlatformDriver {
  const kind = getNativeDlcRuntimeKind();
  if (kind === 'android') return createAndroidDlcPlatformDriver();
  if (kind === 'tauri') return createTauriDlcPlatformDriver();
  return createBrowserUnsupportedPlatformDriver();
}

let configured = false;

export function configureStudioDlcPlatform(): NativeDlcRuntimeKind {
  const kind = getNativeDlcRuntimeKind();
  if (!configured) {
    studioDlcManager.setPlatformDriver(createAutoDlcPlatformDriver());
    configured = true;
  }
  return kind;
}

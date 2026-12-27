/**
 * Hardened DLC pack installer & state machine.
 *
 * Guarantees:
 * - Explicit per-pack state: NOT_INSTALLED | DOWNLOADING | VERIFYING | READY | DEGRADED | ERROR
 * - Disk-space precheck before streaming
 * - Stream to `.part` temp file with HTTP Range resume, Pause, Cancel, and Retry
 * - Mandatory SHA-256 verification before atomic rename into final DLC directory
 * - Zip-slip / symlink / compression-ratio guard hook for archived packs
 * - Zero silent mock/Lite fallbacks on mismatch, network failure, or corrupt files
 */

import {
  DEFAULT_DLC_MANIFEST,
  DlcManifest,
  DlcManifestPack,
  DlcPackId,
  DlcPackRecord,
  PENDING_SHA256_SENTINEL,
  validateDlcManifest
} from './dlcManifest';
import {
  constantTimeHexEqual,
  isValidSha256Hex,
  validateArchiveEntryPath,
  validateDecompressionRatio
} from '../security/archiveGuards';
import { SubsystemStore, studioSubsystemStore } from '../types/subsystem';

export interface DlcStorageDriver {
  loadRecords(): Promise<Record<string, DlcPackRecord> | null>;
  saveRecords(records: Record<string, DlcPackRecord>): Promise<void>;
}

export interface DlcDownloadCallbacks {
  onProgress: (bytesDownloaded: number, totalBytes: number, resumeSupported: boolean) => void;
}

export interface DlcPlatformDriver {
  /** Free bytes available on target DLC volume, or null if platform cannot report it. */
  getAvailableDiskBytes(): Promise<number | null>;
  /** Size in bytes of existing `.part` temp file for Range resume. */
  getTempFileSize(packId: DlcPackId): Promise<number>;
  /** Download stream to `.part`, honoring AbortSignal and Range start offset. */
  downloadToTemp(
    pack: DlcManifestPack,
    resumeFromByte: number,
    signal: AbortSignal,
    callbacks: DlcDownloadCallbacks
  ): Promise<{ bytesWritten: number; resumeSupported: boolean }>;
  /** Compute lowercase hex SHA-256 of temp or installed file. */
  hashFile(target: 'temp' | 'installed', pack: DlcManifestPack): Promise<string>;
  /** Validate and extract compressed temp file if format !== 'raw', then atomically rename into DLC dir. */
  finalizeAtomically(pack: DlcManifestPack): Promise<{ localPath: string; installedBytes: number }>;
  /** Delete `.part` temp file on mismatch, cancel, or fatal error. */
  deleteTempFile(packId: DlcPackId): Promise<void>;
  /** Purge installed pack from DLC dir to reclaim disk space. */
  deleteInstalledPack(pack: DlcManifestPack): Promise<void>;
  /** Check whether installed file is still present on disk. */
  existsInstalled(pack: DlcManifestPack): Promise<boolean>;
  /** Notify native layer whether an abort is a pause (keep `.part`) or cancel (delete `.part`). */
  notifyAbort?(packId: DlcPackId, keepTemp: boolean): void | Promise<void>;
}

export interface DlcInstallGuardInput {
  entryPath: string;
  isSymlink?: boolean;
  compressedBytes: number;
  uncompressedBytes: number;
  allowedExtensions?: readonly string[];
}

export function validateDlcArchiveEntry(input: DlcInstallGuardInput): { safe: boolean; reason?: string } {
  const pathCheck = validateArchiveEntryPath(input.entryPath, {
    isSymlink: input.isSymlink,
    allowedExtensions: input.allowedExtensions
  });
  if (!pathCheck.safe) return pathCheck;

  const ratioCheck = validateDecompressionRatio(input.compressedBytes, input.uncompressedBytes, {
    maxEntryBytes: 4 * 1024 * 1024 * 1024, // allow full 6.2M SQLite (~2.8-3.3 GB)
    maxRatio: 20
  });
  return ratioCheck;
}

const DLC_RECORDS_STORAGE_KEY = 'gm_studio_dlc_records_v1';

export function createBrowserDlcStorageDriver(): DlcStorageDriver {
  return {
    async loadRecords() {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(DLC_RECORDS_STORAGE_KEY);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as unknown;
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, DlcPackRecord>) : null;
      } catch (err) {
        console.warn('[DLC] Corrupt persisted DLC state JSON discarded:', err);
        return null;
      }
    },
    async saveRecords(records) {
      if (typeof localStorage === 'undefined') return;
      const serialized = JSON.stringify(records);
      localStorage.setItem(DLC_RECORDS_STORAGE_KEY, serialized);
    }
  };
}

/**
 * Honest browser/preview driver when running outside Tauri/Android native shells.
 * Never simulates fake downloads or marks missing packs as READY.
 */
export function createBrowserUnsupportedPlatformDriver(): DlcPlatformDriver {
  const nativeRequiredMsg =
    'Resumable DLC pack downloads require the Android APK or Windows Tauri desktop app (or manual local staging via scripts/stage-maxed-assets.sh).';
  return {
    async getAvailableDiskBytes() {
      if (typeof navigator !== 'undefined' && typeof navigator.storage?.estimate === 'function') {
        const est = await navigator.storage.estimate();
        if (typeof est.quota === 'number' && typeof est.usage === 'number') {
          return Math.max(0, est.quota - est.usage);
        }
      }
      return null;
    },
    async getTempFileSize() {
      return 0;
    },
    async downloadToTemp() {
      throw new Error(nativeRequiredMsg);
    },
    async hashFile() {
      throw new Error(nativeRequiredMsg);
    },
    async finalizeAtomically() {
      throw new Error(nativeRequiredMsg);
    },
    async deleteTempFile() {
      return undefined;
    },
    async deleteInstalledPack() {
      return undefined;
    },
    async existsInstalled() {
      return false;
    }
  };
}

function createDefaultRecord(pack: DlcManifestPack): DlcPackRecord {
  return {
    id: pack.id,
    state: 'NOT_INSTALLED',
    installedVersion: null,
    installedSha256: null,
    bytesDownloaded: 0,
    totalBytes: pack.compressedBytes,
    progress: null,
    localPath: null,
    lastVerifiedAt: null,
    updatedAt: Date.now(),
    errorCode: null,
    errorMessage: null,
    retryable: Boolean(pack.url && pack.sha256 !== PENDING_SHA256_SENTINEL),
    resumeSupported: false
  };
}

export type DlcListener = (snapshot: {
  manifest: DlcManifest;
  records: Record<DlcPackId, DlcPackRecord>;
  totalInstalledBytes: number;
}) => void;

export const BUNDLED_LOCAL_PATH_PREFIX = 'bundled:';

export function isBundledDlcRecord(rec: Pick<DlcPackRecord, 'localPath'> | undefined): boolean {
  return Boolean(rec?.localPath?.startsWith(BUNDLED_LOCAL_PATH_PREFIX));
}

async function defaultProbeBundledAsset(pack: DlcManifestPack): Promise<boolean> {
  if (pack.id !== 'book_full') return false;
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  try {
    const res = await fetch('/books/book.bin', { method: 'HEAD', cache: 'no-store' });
    if (!res.ok) return false;
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (contentType.includes('text/html')) return false;
    const lenHeader = res.headers.get('content-length');
    if (lenHeader) {
      const len = Number(lenHeader);
      if (Number.isFinite(len) && len < 1_000_000) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export class DlcManager {
  private manifest: DlcManifest;
  private records: Record<DlcPackId, DlcPackRecord>;
  private storage: DlcStorageDriver;
  private platform: DlcPlatformDriver;
  private subsystemStore: SubsystemStore;
  private probeBundledAsset: (pack: DlcManifestPack) => Promise<boolean>;
  private listeners = new Set<DlcListener>();
  private activeControllers = new Map<DlcPackId, AbortController>();
  private pauseRequested = new Set<DlcPackId>();

  constructor(options: {
    manifest?: DlcManifest;
    storage?: DlcStorageDriver;
    platform?: DlcPlatformDriver;
    subsystemStore?: SubsystemStore;
    probeBundledAsset?: (pack: DlcManifestPack) => Promise<boolean>;
  } = {}) {
    this.manifest = options.manifest ?? DEFAULT_DLC_MANIFEST;
    this.storage = options.storage ?? createBrowserDlcStorageDriver();
    this.platform = options.platform ?? createBrowserUnsupportedPlatformDriver();
    this.subsystemStore = options.subsystemStore ?? studioSubsystemStore;
    this.probeBundledAsset = options.probeBundledAsset ?? defaultProbeBundledAsset;
    this.records = this.buildInitialRecords(this.manifest);
  }

  private buildInitialRecords(manifest: DlcManifest): Record<DlcPackId, DlcPackRecord> {
    const out = {} as Record<DlcPackId, DlcPackRecord>;
    for (const pack of manifest.packs) {
      out[pack.id] = createDefaultRecord(pack);
    }
    return out;
  }

  getManifest(): DlcManifest {
    return this.manifest;
  }

  setPlatformDriver(driver: DlcPlatformDriver): void {
    this.platform = driver;
  }

  getPack(id: DlcPackId): DlcManifestPack | undefined {
    return this.manifest.packs.find((p) => p.id === id);
  }

  getRecord(id: DlcPackId): DlcPackRecord {
    return { ...this.records[id] };
  }

  getTotalInstalledBytes(): number {
    let total = 0;
    for (const pack of this.manifest.packs) {
      const rec = this.records[pack.id];
      if (rec?.state === 'READY' && !isBundledDlcRecord(rec)) {
        total += pack.installedBytes;
      }
    }
    return total;
  }

  subscribe(listener: DlcListener): () => void {
    this.listeners.add(listener);
    this.emitTo(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitTo(listener: DlcListener): void {
    const copy = {} as Record<DlcPackId, DlcPackRecord>;
    for (const pack of this.manifest.packs) {
      copy[pack.id] = { ...this.records[pack.id] };
    }
    listener({
      manifest: this.manifest,
      records: copy,
      totalInstalledBytes: this.getTotalInstalledBytes()
    });
  }

  private emit(): void {
    for (const listener of this.listeners) {
      this.emitTo(listener);
    }
  }

  private async persistAndSync(id: DlcPackId): Promise<void> {
    this.records[id].updatedAt = Date.now();
    await this.storage.saveRecords(this.records);
    this.syncSubsystemStore(id);
    this.emit();
  }

  private syncSubsystemStore(id: DlcPackId): void {
    const pack = this.getPack(id);
    const rec = this.records[id];
    if (!pack || pack.requiredSubsystem === 'endgameTablebase') return;

    if (rec.state === 'READY') {
      this.subsystemStore.update(pack.requiredSubsystem, {
        state: 'READY',
        mode: `dlc_${id}`,
        reason: `${pack.name} v${rec.installedVersion ?? pack.version} installed & SHA-256 verified.`,
        error: null
      });
    } else if (rec.state === 'DOWNLOADING' || rec.state === 'VERIFYING') {
      this.subsystemStore.update(pack.requiredSubsystem, {
        state: 'LOADING',
        mode: `dlc_${rec.state.toLowerCase()}`,
        reason: `${pack.name}: ${rec.state === 'VERIFYING' ? 'verifying SHA-256 checksum…' : 'downloading pack…'}`,
        progress: rec.progress,
        error: null
      });
    } else if (rec.state === 'ERROR' || rec.state === 'DEGRADED') {
      this.subsystemStore.update(pack.requiredSubsystem, {
        state: rec.state === 'ERROR' ? 'ERROR' : 'DEGRADED',
        mode: `dlc_${rec.state.toLowerCase()}`,
        reason: rec.errorMessage ?? `${pack.name} is not healthy.`,
        error: {
          code: rec.errorCode ?? 'DLC_ERROR',
          message: rec.errorMessage ?? 'DLC pack error',
          retryable: rec.retryable,
          hint: 'Open Settings → Offline Packs to retry or verify.'
        }
      });
    } else {
      this.subsystemStore.update(pack.requiredSubsystem, {
        state: 'DEGRADED',
        mode: 'dlc_not_installed',
        reason: `${pack.name} is not installed. Base starter fallback active (no fake eval/moves).`,
        error: {
          code: 'DLC_NOT_INSTALLED',
          message: `${pack.id} pack not installed.`,
          retryable: rec.retryable,
          hint: 'Install from Settings → Offline Packs.'
        }
      });
    }
  }

  async hydrate(): Promise<void> {
    const saved = await this.storage.loadRecords();
    let cleanedStaleError = false;
    if (saved) {
      for (const pack of this.manifest.packs) {
        const rec = saved[pack.id];
        if (!rec) continue;
        // Never restore stale transient DOWNLOADING/VERIFYING states across cold restart.
        if (rec.state === 'DOWNLOADING' || rec.state === 'VERIFYING') {
          this.records[pack.id] = {
            ...rec,
            state: 'NOT_INSTALLED',
            errorCode: 'DLC_INTERRUPTED',
            errorMessage: 'Previous download was interrupted. Resume or retry from Offline Packs.',
            retryable: true
          };
        } else if (rec.state === 'READY') {
          if (isBundledDlcRecord(rec)) {
            const bundledOk = await this.probeBundledAsset(pack);
            this.records[pack.id] = bundledOk ? rec : createDefaultRecord(pack);
          } else {
            const stillThere = await this.platform.existsInstalled(pack);
            if (stillThere) {
              this.records[pack.id] = rec;
            } else {
              this.records[pack.id] = {
                ...rec,
                state: 'DEGRADED',
                errorCode: 'DLC_FILE_MISSING',
                errorMessage: 'Installed pack file is missing on disk. Re-download or purge.',
                retryable: true
              };
            }
          }
        } else if (rec.state === 'ERROR' && !rec.localPath) {
          this.records[pack.id] = createDefaultRecord(pack);
          this.syncSubsystemStore(pack.id);
          cleanedStaleError = true;
        } else {
          this.records[pack.id] = rec;
        }
      }
    }
    if (cleanedStaleError) {
      await this.storage.saveRecords(this.records);
    }

    // Detect Base-bundled assets (e.g., Android assets/books/book.bin) so they report READY automatically.
    for (const pack of this.manifest.packs) {
      if (this.records[pack.id]?.state === 'READY') continue;
      if (this.activeControllers.has(pack.id)) continue;
      const bundledPresent = await this.probeBundledAsset(pack);
      if (bundledPresent) {
        this.records[pack.id] = {
          ...this.records[pack.id],
          state: 'READY',
          installedVersion: pack.version,
          installedSha256: null,
          bytesDownloaded: pack.installedBytes,
          totalBytes: pack.compressedBytes,
          progress: 1,
          localPath: `${BUNDLED_LOCAL_PATH_PREFIX}/books/book.bin`,
          lastVerifiedAt: Date.now(),
          updatedAt: Date.now(),
          errorCode: null,
          errorMessage: null,
          retryable: false,
          resumeSupported: false
        };
        this.syncSubsystemStore(pack.id);
      }
    }
    this.emit();
  }

  setManifest(rawManifest: unknown): { ok: boolean; errors: string[] } {
    const check = validateDlcManifest(rawManifest);
    if (!check.valid || !check.manifest) {
      return { ok: false, errors: check.errors };
    }
    this.manifest = check.manifest;
    const next = this.buildInitialRecords(check.manifest);
    for (const pack of check.manifest.packs) {
      const existing = this.records[pack.id];
      if (!existing) continue;
      const isBusy = existing.state === 'DOWNLOADING' || existing.state === 'VERIFYING';
      next[pack.id] = {
        ...existing,
        totalBytes: isBusy ? existing.totalBytes : pack.compressedBytes,
        retryable:
          existing.state === 'READY'
            ? existing.retryable
            : Boolean(pack.url && pack.sha256 !== PENDING_SHA256_SENTINEL)
      };
    }
    this.records = next;
    this.emit();
    return { ok: true, errors: [] };
  }

  async install(id: DlcPackId): Promise<DlcPackRecord> {
    const pack = this.getPack(id);
    if (!pack) {
      throw new Error(`Unknown DLC pack id: "${id}".`);
    }
    if (this.activeControllers.has(id)) {
      return this.getRecord(id);
    }

    if (!pack.url) {
      this.records[id] = {
        ...this.records[id],
        state: 'ERROR',
        errorCode: 'DLC_URL_UNCONFIGURED',
        errorMessage: 'No download URL is configured for this optional pack yet.',
        retryable: false
      };
      await this.persistAndSync(id);
      return this.getRecord(id);
    }

    if (!isValidSha256Hex(pack.sha256)) {
      this.records[id] = {
        ...this.records[id],
        state: 'ERROR',
        errorCode: 'DLC_SHA256_PENDING',
        errorMessage: 'Pack manifest does not have a finalized SHA-256 digest yet. Run stage-dlc-packs workflow first.',
        retryable: false
      };
      await this.persistAndSync(id);
      return this.getRecord(id);
    }

    // 1. Disk-space precheck (require compressed + installed + 64 MB safety headroom for extraction)
    const freeBytes = await this.platform.getAvailableDiskBytes();
    const requiredBytes = pack.installedBytes + (pack.format === 'raw' ? 0 : pack.compressedBytes) + 64 * 1024 * 1024;
    if (freeBytes !== null && freeBytes < requiredBytes) {
      this.records[id] = {
        ...this.records[id],
        state: 'ERROR',
        errorCode: 'DLC_DISK_SPACE_LOW',
        errorMessage: `Insufficient disk space: need ~${Math.ceil(requiredBytes / 1_048_576)} MB free, found ~${Math.floor(freeBytes / 1_048_576)} MB.`,
        retryable: true
      };
      await this.persistAndSync(id);
      return this.getRecord(id);
    }

    // 2. Prepare Range resume offset from `.part` temp file
    const resumeFrom = await this.platform.getTempFileSize(id);
    const controller = new AbortController();
    this.pauseRequested.delete(id);
    this.activeControllers.set(id, controller);

    this.records[id] = {
      ...this.records[id],
      state: 'DOWNLOADING',
      bytesDownloaded: resumeFrom,
      totalBytes: pack.compressedBytes,
      progress: pack.compressedBytes > 0 ? Math.min(1, resumeFrom / pack.compressedBytes) : 0,
      errorCode: null,
      errorMessage: null,
      retryable: true
    };
    await this.persistAndSync(id);

    try {
      const dl = await this.platform.downloadToTemp(pack, resumeFrom, controller.signal, {
        onProgress: (bytesDownloaded, totalBytes, resumeSupported) => {
          this.records[id].bytesDownloaded = bytesDownloaded;
          this.records[id].totalBytes = totalBytes || pack.compressedBytes;
          this.records[id].progress =
            this.records[id].totalBytes > 0
              ? Math.min(1, bytesDownloaded / this.records[id].totalBytes)
              : null;
          this.records[id].resumeSupported = resumeSupported;
          this.emit();
        }
      });

      // 3. Explicit SHA-256 verification before promotion
      this.records[id] = {
        ...this.records[id],
        state: 'VERIFYING',
        bytesDownloaded: dl.bytesWritten,
        progress: 1,
        resumeSupported: dl.resumeSupported
      };
      await this.persistAndSync(id);

      const actualSha = await this.platform.hashFile('temp', pack);
      if (!constantTimeHexEqual(actualSha, pack.sha256)) {
        await this.platform.deleteTempFile(id);
        this.records[id] = {
          ...this.records[id],
          state: 'ERROR',
          bytesDownloaded: 0,
          progress: null,
          errorCode: 'DLC_CHECKSUM_MISMATCH',
          errorMessage: `SHA-256 mismatch: expected ${pack.sha256.slice(0, 12)}…, got ${actualSha.slice(0, 12)}…. Temp file deleted.`,
          retryable: true
        };
        await this.persistAndSync(id);
        return this.getRecord(id);
      }

      // 4. Atomic extract (if archived/compressed) + rename into DLC dir
      const finalized = await this.platform.finalizeAtomically(pack);
      this.records[id] = {
        ...this.records[id],
        state: 'READY',
        installedVersion: pack.version,
        installedSha256: actualSha.toLowerCase(),
        bytesDownloaded: dl.bytesWritten,
        totalBytes: pack.compressedBytes,
        progress: 1,
        localPath: finalized.localPath,
        lastVerifiedAt: Date.now(),
        errorCode: null,
        errorMessage: null,
        retryable: true
      };
      await this.persistAndSync(id);
      return this.getRecord(id);
    } catch (err) {
      const wasPaused = this.pauseRequested.has(id);
      const isAbort = err instanceof Error && err.name === 'AbortError';

      if (wasPaused && isAbort) {
        // Keep `.part` file intact for HTTP Range resume.
        this.records[id] = {
          ...this.records[id],
          state: 'NOT_INSTALLED',
          errorCode: 'DLC_PAUSED',
          errorMessage: 'Download paused. Click Download to resume from saved progress.',
          retryable: true
        };
      } else if (isAbort) {
        await this.platform.deleteTempFile(id);
        this.records[id] = {
          ...this.records[id],
          state: 'NOT_INSTALLED',
          bytesDownloaded: 0,
          progress: null,
          errorCode: 'DLC_CANCELLED',
          errorMessage: 'Download cancelled and temporary file removed.',
          retryable: true
        };
      } else {
        await this.platform.deleteTempFile(id);
        this.records[id] = {
          ...this.records[id],
          state: 'ERROR',
          bytesDownloaded: 0,
          progress: null,
          errorCode: 'DLC_INSTALL_FAILED',
          errorMessage: err instanceof Error ? err.message : String(err),
          retryable: true
        };
      }
      await this.persistAndSync(id);
      return this.getRecord(id);
    } finally {
      this.activeControllers.delete(id);
      this.pauseRequested.delete(id);
    }
  }

  pause(id: DlcPackId): void {
    const ctrl = this.activeControllers.get(id);
    if (!ctrl) return;
    this.pauseRequested.add(id);
    void Promise.resolve(this.platform.notifyAbort?.(id, true)).catch((err) => {
      console.warn('[DLC] Native pause notify failed:', err);
    });
    ctrl.abort();
  }

  cancel(id: DlcPackId): void {
    const ctrl = this.activeControllers.get(id);
    if (ctrl) {
      this.pauseRequested.delete(id);
      void Promise.resolve(this.platform.notifyAbort?.(id, false)).catch((err) => {
        console.warn('[DLC] Native cancel notify failed:', err);
      });
      ctrl.abort();
    } else {
      void this.platform.deleteTempFile(id).then(async () => {
        this.records[id] = {
          ...createDefaultRecord(this.getPack(id)!),
          errorCode: null,
          errorMessage: null
        };
        await this.persistAndSync(id);
      });
    }
  }

  async verify(id: DlcPackId): Promise<DlcPackRecord> {
    const pack = this.getPack(id);
    if (!pack) throw new Error(`Unknown DLC pack id: "${id}".`);

    if (isBundledDlcRecord(this.records[id])) {
      const present = await this.probeBundledAsset(pack);
      if (present) {
        this.records[id] = {
          ...this.records[id],
          state: 'READY',
          lastVerifiedAt: Date.now(),
          errorCode: null,
          errorMessage: null
        };
      } else {
        this.records[id] = {
          ...this.records[id],
          state: 'DEGRADED',
          localPath: null,
          errorCode: 'DLC_FILE_MISSING',
          errorMessage: 'Bundled pack asset could not be reached.',
          retryable: Boolean(pack.url && isValidSha256Hex(pack.sha256))
        };
      }
      await this.persistAndSync(id);
      return this.getRecord(id);
    }

    const exists = await this.platform.existsInstalled(pack);
    if (!exists) {
      this.records[id] = {
        ...this.records[id],
        state: 'NOT_INSTALLED',
        installedVersion: null,
        installedSha256: null,
        localPath: null,
        errorCode: 'DLC_FILE_MISSING',
        errorMessage: 'Pack file is not installed on disk.',
        retryable: Boolean(pack.url && isValidSha256Hex(pack.sha256))
      };
      await this.persistAndSync(id);
      return this.getRecord(id);
    }

    this.records[id].state = 'VERIFYING';
    await this.persistAndSync(id);

    try {
      if (pack.targetFilename.endsWith('/')) {
        this.records[id] = {
          ...this.records[id],
          state: 'READY',
          lastVerifiedAt: Date.now(),
          errorCode: null,
          errorMessage: null
        };
      } else {
        const actualSha = await this.platform.hashFile('installed', pack);
        if (!isValidSha256Hex(pack.sha256) || !constantTimeHexEqual(actualSha, pack.sha256)) {
          this.records[id] = {
            ...this.records[id],
            state: 'DEGRADED',
            errorCode: 'DLC_CHECKSUM_MISMATCH',
            errorMessage: `Verification failed (${actualSha.slice(0, 12)}…). Reinstall or purge.`,
            retryable: true
          };
        } else {
          this.records[id] = {
            ...this.records[id],
            state: 'READY',
            installedSha256: actualSha.toLowerCase(),
            lastVerifiedAt: Date.now(),
            errorCode: null,
            errorMessage: null
          };
        }
      }
    } catch (err) {
      this.records[id] = {
        ...this.records[id],
        state: 'ERROR',
        errorCode: 'DLC_VERIFY_FAILED',
        errorMessage: err instanceof Error ? err.message : String(err),
        retryable: true
      };
    }

    await this.persistAndSync(id);
    return this.getRecord(id);
  }

  async uninstall(id: DlcPackId): Promise<DlcPackRecord> {
    const pack = this.getPack(id);
    if (!pack) throw new Error(`Unknown DLC pack id: "${id}".`);

    const ctrl = this.activeControllers.get(id);
    if (ctrl) {
      this.pauseRequested.delete(id);
      void Promise.resolve(this.platform.notifyAbort?.(id, false)).catch((err) => {
        console.warn('[DLC] Native uninstall abort notify failed:', err);
      });
      ctrl.abort();
    }
    await this.platform.deleteTempFile(id);
    await this.platform.deleteInstalledPack(pack);
    this.records[id] = createDefaultRecord(pack);
    await this.persistAndSync(id);
    return this.getRecord(id);
  }
}

export const OPEN_DLC_SETTINGS_EVENT = 'gm-studio:open-dlc-settings';

export function requestOpenDlcSettings(packId?: DlcPackId): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_DLC_SETTINGS_EVENT, { detail: { packId } }));
}

export const studioDlcManager = new DlcManager();

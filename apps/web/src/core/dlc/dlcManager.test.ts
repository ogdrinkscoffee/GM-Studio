import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DLC_MANIFEST,
  DlcManifestPack,
  DlcPackId,
  DlcPackRecord,
  validateDlcManifest
} from './dlcManifest';
import {
  DlcManager,
  DlcPlatformDriver,
  DlcStorageDriver,
  validateDlcArchiveEntry
} from './dlcManager';
import { SubsystemStore } from '../types/subsystem';

function createMemoryStorage(): DlcStorageDriver {
  let state: Record<string, DlcPackRecord> | null = null;
  return {
    async loadRecords() {
      return state ? JSON.parse(JSON.stringify(state)) : null;
    },
    async saveRecords(records) {
      state = JSON.parse(JSON.stringify(records));
    }
  };
}

interface FakeDlcPlatform extends DlcPlatformDriver {
  tempSize: number;
  installed: Set<string>;
  tempDeleted: number;
  installedDeleted: number;
}

function createFakePlatform(overrides: Partial<FakeDlcPlatform> = {}): FakeDlcPlatform {
  const api: FakeDlcPlatform = {
    tempSize: 0,
    installed: new Set<string>(),
    tempDeleted: 0,
    installedDeleted: 0,
    async getAvailableDiskBytes() {
      return 10 * 1024 * 1024 * 1024;
    },
    async getTempFileSize() {
      return api.tempSize;
    },
    async downloadToTemp(pack: DlcManifestPack, resumeFromByte: number, _signal: AbortSignal, cb: { onProgress: (d: number, t: number, r: boolean) => void }) {
      const total = pack.compressedBytes || 100;
      cb.onProgress(Math.min(total, resumeFromByte + total), total, true);
      api.tempSize = total;
      return { bytesWritten: total, resumeSupported: true };
    },
    async hashFile(_target: 'temp' | 'installed', pack: DlcManifestPack) {
      return pack.sha256;
    },
    async finalizeAtomically(pack: DlcManifestPack) {
      api.installed.add(pack.id);
      api.tempSize = 0;
      return { localPath: `/app-data/dlc/${pack.targetFilename}`, installedBytes: pack.installedBytes };
    },
    async deleteTempFile() {
      api.tempSize = 0;
      api.tempDeleted += 1;
    },
    async deleteInstalledPack(pack: DlcManifestPack) {
      api.installed.delete(pack.id);
      api.installedDeleted += 1;
    },
    async existsInstalled(pack: DlcManifestPack) {
      return api.installed.has(pack.id);
    },
    ...overrides
  };
  return api;
}

test('validateDlcManifest accepts default manifest and rejects HTTP / traversal / bad sha256', () => {
  const ok = validateDlcManifest(DEFAULT_DLC_MANIFEST);
  assert.equal(ok.valid, true);
  assert.equal(ok.manifest?.packs.length, 4);

  const badHttp = validateDlcManifest({
    ...DEFAULT_DLC_MANIFEST,
    packs: [{ ...DEFAULT_DLC_MANIFEST.packs[0], url: 'http://insecure.example.com/book.bin' }]
  });
  assert.equal(badHttp.valid, false);

  const badTraversal = validateDlcManifest({
    ...DEFAULT_DLC_MANIFEST,
    packs: [{ ...DEFAULT_DLC_MANIFEST.packs[0], targetFilename: '../evil.bin' }]
  });
  assert.equal(badTraversal.valid, false);

  const badSha = validateDlcManifest({
    ...DEFAULT_DLC_MANIFEST,
    packs: [{ ...DEFAULT_DLC_MANIFEST.packs[0], sha256: 'not-a-hash' }]
  });
  assert.equal(badSha.valid, false);
});

test('validateDlcArchiveEntry blocks zip-slip, symlinks, and zip-bomb ratios', () => {
  assert.equal(
    validateDlcArchiveEntry({ entryPath: 'lichess_puzzles.sqlite', compressedBytes: 300_000_000, uncompressedBytes: 2_800_000_000, allowedExtensions: ['.sqlite'] }).safe,
    true
  );
  assert.equal(
    validateDlcArchiveEntry({ entryPath: '../../etc/passwd', compressedBytes: 100, uncompressedBytes: 200 }).safe,
    false
  );
  assert.equal(
    validateDlcArchiveEntry({ entryPath: 'book.bin', isSymlink: true, compressedBytes: 100, uncompressedBytes: 100 }).safe,
    false
  );
  assert.equal(
    validateDlcArchiveEntry({ entryPath: 'bomb.bin', compressedBytes: 100, uncompressedBytes: 50_000 }).safe,
    false
  );
});

test('DlcManager installs book_full atomically, updates SubsystemStore, verifies, and purges cleanly', async () => {
  const storage = createMemoryStorage();
  const platform = createFakePlatform();
  const store = new SubsystemStore();
  const mgr = new DlcManager({ storage, platform, subsystemStore: store });

  const installed = await mgr.install('book_full');
  assert.equal(installed.state, 'READY');
  assert.equal(installed.installedSha256, DEFAULT_DLC_MANIFEST.packs[0].sha256);
  assert.equal(store.getSnapshot('openingBook').state, 'READY');
  assert.equal(mgr.getTotalInstalledBytes(), DEFAULT_DLC_MANIFEST.packs[0].installedBytes);

  const verified = await mgr.verify('book_full');
  assert.equal(verified.state, 'READY');

  const purged = await mgr.uninstall('book_full');
  assert.equal(purged.state, 'NOT_INSTALLED');
  assert.equal(platform.installedDeleted, 1);
  assert.equal(mgr.getTotalInstalledBytes(), 0);
  assert.equal(store.getSnapshot('openingBook').state, 'DEGRADED');
});

test('DlcManager rejects SHA-256 mismatch, deletes temp file, and transitions to ERROR', async () => {
  const platform = createFakePlatform({
    async hashFile() {
      return '0'.repeat(64);
    }
  });
  const mgr = new DlcManager({ storage: createMemoryStorage(), platform, subsystemStore: new SubsystemStore() });

  const res = await mgr.install('maia3_79m');
  assert.equal(res.state, 'ERROR');
  assert.equal(res.errorCode, 'DLC_CHECKSUM_MISMATCH');
  assert.equal(platform.tempDeleted, 1);
  assert.equal(platform.installed.has('maia3_79m'), false);
});

test('DlcManager enforces disk-space precheck and blocks pending-SHA256 or placeholder packs', async () => {
  const lowDiskPlatform = createFakePlatform({
    async getAvailableDiskBytes() {
      return 10 * 1024 * 1024;
    }
  });
  const mgr = new DlcManager({ storage: createMemoryStorage(), platform: lowDiskPlatform, subsystemStore: new SubsystemStore() });

  const lowRes = await mgr.install('book_full');
  assert.equal(lowRes.state, 'ERROR');
  assert.equal(lowRes.errorCode, 'DLC_DISK_SPACE_LOW');

  const pendingRes = await mgr.install('puzzles_full');
  assert.equal(pendingRes.state, 'ERROR');
  assert.equal(pendingRes.errorCode, 'DLC_SHA256_PENDING');

  const tbPendingRes = await mgr.install('tablebases_opt' as DlcPackId);
  assert.equal(tbPendingRes.state, 'ERROR');
  assert.equal(tbPendingRes.errorCode, 'DLC_SHA256_PENDING');

  const placeholderMgr = new DlcManager({
    manifest: {
      ...DEFAULT_DLC_MANIFEST,
      packs: DEFAULT_DLC_MANIFEST.packs.map((p) =>
        p.id === 'tablebases_opt' ? { ...p, url: null, optionalPlaceholder: true } : p
      )
    },
    storage: createMemoryStorage(),
    platform: lowDiskPlatform,
    subsystemStore: new SubsystemStore()
  });
  const placeholderRes = await placeholderMgr.install('tablebases_opt' as DlcPackId);
  assert.equal(placeholderRes.state, 'ERROR');
  assert.equal(placeholderRes.errorCode, 'DLC_URL_UNCONFIGURED');
});

test('DlcManager auto-detects bundled book_full as READY without inflating DLC byte total', async () => {
  const store = new SubsystemStore();
  const mgr = new DlcManager({
    storage: createMemoryStorage(),
    platform: createFakePlatform(),
    subsystemStore: store,
    probeBundledAsset: async (pack) => pack.id === 'book_full'
  });

  await mgr.hydrate();
  const rec = mgr.getRecord('book_full');
  assert.equal(rec.state, 'READY');
  assert.equal(rec.localPath, 'bundled:/books/book.bin');
  assert.equal(store.getSnapshot('openingBook').state, 'READY');
  assert.equal(mgr.getTotalInstalledBytes(), 0);

  const verified = await mgr.verify('book_full');
  assert.equal(verified.state, 'READY');
});

test('DlcManager.setManifest unlocks pending packs when published SHA-256 arrives', () => {
  const mgr = new DlcManager({
    storage: createMemoryStorage(),
    platform: createFakePlatform(),
    subsystemStore: new SubsystemStore()
  });
  assert.equal(mgr.getRecord('puzzles_full').retryable, false);
  assert.equal(mgr.getRecord('tablebases_opt').retryable, false);

  const publishedSha = 'a'.repeat(64);
  const res = mgr.setManifest({
    ...DEFAULT_DLC_MANIFEST,
    packs: DEFAULT_DLC_MANIFEST.packs.map((p) =>
      p.id === 'puzzles_full' || p.id === 'tablebases_opt'
        ? { ...p, sha256: publishedSha, compressedBytes: 123_456_789 }
        : p
    )
  });
  assert.equal(res.ok, true);
  assert.equal(mgr.getRecord('puzzles_full').retryable, true);
  assert.equal(mgr.getRecord('puzzles_full').totalBytes, 123_456_789);
  assert.equal(mgr.getRecord('tablebases_opt').retryable, true);
  assert.equal(mgr.getRecord('tablebases_opt').totalBytes, 123_456_789);
});

test('DlcManager keeps .part file on pause so Range resume restarts from saved offset', async () => {
  let seenResume = -1;
  const platform = createFakePlatform({
    tempSize: 40_000_000,
    async downloadToTemp(pack, resumeFromByte, signal, cb) {
      seenResume = resumeFromByte;
      if (signal.aborted) {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      }
      cb.onProgress(pack.compressedBytes, pack.compressedBytes, true);
      return { bytesWritten: pack.compressedBytes, resumeSupported: true };
    }
  });
  const mgr = new DlcManager({ storage: createMemoryStorage(), platform, subsystemStore: new SubsystemStore() });
  const res = await mgr.install('book_full');
  assert.equal(seenResume, 40_000_000);
  assert.equal(res.state, 'READY');
  assert.equal(res.resumeSupported, true);
});

test('createAndroidDlcPlatformDriver routes actions, progress, and abort keepTemp through window.Android', async () => {
  const { createAndroidDlcPlatformDriver } = await import('./nativeDlcDriver');
  const calls: Array<{ action: string; payload: Record<string, unknown> }> = [];
  const prevWindow = (globalThis as { window?: unknown }).window;

  const mockWindow: Record<string, unknown> = {
    Android: {
      dlcDispatch(requestId: string, action: string, payloadJson: string) {
        const payload = JSON.parse(payloadJson) as Record<string, unknown>;
        calls.push({ action, payload });
        const emitResult = (res: Record<string, unknown>) => {
          const cb = mockWindow.__onNativeDlcResult as ((id: string, r: Record<string, unknown>) => void) | undefined;
          cb?.(requestId, res);
        };
        if (action === 'getAvailableDiskBytes') return emitResult({ ok: true, bytes: 5_000_000_000 });
        if (action === 'getTempFileSize') return emitResult({ ok: true, bytes: 100 });
        if (action === 'downloadToTemp') {
          const prog = mockWindow.__onNativeDlcProgress as ((p: Record<string, unknown>) => void) | undefined;
          prog?.({ packId: payload.packId, bytesDownloaded: 500, totalBytes: 1000, resumeSupported: true });
          return emitResult({ ok: true, bytesWritten: 1000, resumeSupported: true });
        }
        if (action === 'hashFile') return emitResult({ ok: true, sha256: DEFAULT_DLC_MANIFEST.packs[0].sha256 });
        if (action === 'finalizeAtomically') return emitResult({ ok: true, localPath: '/data/dlc/book.bin', installedBytes: 1000 });
        if (action === 'existsInstalled') return emitResult({ ok: true, exists: true });
        return emitResult({ ok: true });
      }
    }
  };
  (globalThis as { window?: unknown }).window = mockWindow;

  try {
    const driver = createAndroidDlcPlatformDriver();
    const pack = DEFAULT_DLC_MANIFEST.packs[0];
    const progressSeen: number[] = [];
    assert.equal(await driver.getAvailableDiskBytes(), 5_000_000_000);
    assert.equal(await driver.getTempFileSize(pack.id), 100);
    const dl = await driver.downloadToTemp(pack, 100, new AbortController().signal, {
      onProgress: (d) => progressSeen.push(d)
    });
    assert.equal(dl.bytesWritten, 1000);
    assert.deepEqual(progressSeen, [500]);
    await driver.notifyAbort?.(pack.id, true);
    assert.equal(calls.find((c) => c.action === 'abortDownload')?.payload.keepTemp, true);
    assert.equal(await driver.hashFile('temp', pack), pack.sha256);
    const fin = await driver.finalizeAtomically(pack);
    assert.equal(fin.localPath, '/data/dlc/book.bin');
    assert.equal(await driver.existsInstalled(pack), true);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('createTauriDlcPlatformDriver invokes Rust commands and maps ABORTED to AbortError', async () => {
  const { createTauriDlcPlatformDriver } = await import('./nativeDlcDriver');
  const invoked: Array<{ cmd: string; args?: Record<string, unknown> }> = [];
  const prevWindow = (globalThis as { window?: unknown }).window;

  (globalThis as { window?: unknown }).window = {
    __TAURI_INTERNALS__: {
      async invoke(cmd: string, args?: Record<string, unknown>) {
        invoked.push({ cmd, args });
        if (cmd === 'dlc_get_available_disk_bytes') return 9_000_000_000;
        if (cmd === 'dlc_download_to_temp') throw new Error('ABORTED');
        if (cmd === 'dlc_exists_installed') return false;
        return undefined;
      }
    }
  };

  try {
    const driver = createTauriDlcPlatformDriver();
    const pack = DEFAULT_DLC_MANIFEST.packs[0];
    assert.equal(await driver.getAvailableDiskBytes(), 9_000_000_000);
    await assert.rejects(
      () => driver.downloadToTemp(pack, 0, new AbortController().signal, { onProgress: () => undefined }),
      (err: unknown) => err instanceof Error && err.name === 'AbortError'
    );
    await driver.notifyAbort?.(pack.id, false);
    assert.deepEqual(invoked.find((c) => c.cmd === 'dlc_abort_download')?.args, {
      packId: pack.id,
      keepTemp: false
    });
    assert.equal(await driver.existsInstalled(pack), false);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('DlcManager.hydrate clears stale ERROR records with no localPath back to NOT_INSTALLED', async () => {
  const storage = createMemoryStorage();
  const initialRecords = {
    book_full: {
      id: 'book_full',
      state: 'ERROR',
      installedVersion: null,
      installedSha256: null,
      bytesDownloaded: 0,
      totalBytes: DEFAULT_DLC_MANIFEST.packs[0].compressedBytes,
      progress: null,
      localPath: null,
      lastVerifiedAt: null,
      updatedAt: Date.now(),
      errorCode: 'DLC_UNSUPPORTED_PLATFORM',
      errorMessage: 'Resumable DLC pack downloads require the Android APK or Windows Tauri desktop app.',
      retryable: true,
      resumeSupported: false
    }
  } as Record<string, DlcPackRecord>;
  await storage.saveRecords(initialRecords);

  const mgr = new DlcManager({
    storage,
    platform: createFakePlatform(),
    subsystemStore: new SubsystemStore()
  });

  await mgr.hydrate();
  const rec = mgr.getRecord('book_full');
  assert.equal(rec.state, 'NOT_INSTALLED');
  assert.equal(rec.errorMessage, null);
  assert.equal(rec.errorCode, null);

  const persisted = await storage.loadRecords();
  assert.equal(persisted?.book_full?.state, 'NOT_INSTALLED');
  assert.equal(persisted?.book_full?.errorMessage, null);
});


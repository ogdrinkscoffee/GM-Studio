import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dismissAndroidUpdateForSession,
  formatApkBytes,
  formatUpdateSavingsSummary,
  isRemoteApkManifestNewer,
  isUpdateVersionSnoozedForSession,
  normalizeUpdateState,
  resetSessionUpdateSnoozeForTests,
  validateApkUpdateManifest
} from './androidBridge';
import { buildReleaseManifest } from '../../../../scripts/build-update-manifest.mjs';

const VALID_SHA256 = 'a'.repeat(64);
const UPPER_SHA256 = 'ABCDEF0123456789'.repeat(4);

test('validateApkUpdateManifest accepts valid manifest and normalizes sha256', () => {
  const res = validateApkUpdateManifest({
    versionCode: 5,
    versionName: '1.2.0',
    apkUrl: 'https://github.com/owner/repo/releases/download/v1.2.0/app.apk',
    sha256: `  ${UPPER_SHA256}  `,
    notes: 'Fixes and improvements'
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.manifest.versionCode, 5);
    assert.equal(res.manifest.versionName, '1.2.0');
    assert.equal(res.manifest.sha256, UPPER_SHA256.toLowerCase());
    assert.equal(res.manifest.notes, 'Fixes and improvements');
  }
});

test('validateApkUpdateManifest validates webBundle and caps valid deltas to 5', () => {
  const res = validateApkUpdateManifest({
    versionCode: 20,
    versionName: '1.2.20',
    apkUrl: 'https://github.com/owner/repo/releases/latest/download/app.apk',
    sha256: VALID_SHA256,
    byteSize: 250_000_000,
    nativeFingerprint: UPPER_SHA256,
    webBundle: {
      versionCode: 20,
      versionName: '1.2.20',
      url: 'https://github.com/owner/repo/releases/download/latest/web-bundle-v20.zip',
      sha256: UPPER_SHA256,
      byteSize: 2_400_000,
      minNativeVersionCode: 15,
      nativeFingerprint: UPPER_SHA256
    },
    deltas: [19, 18, 17, 16, 15, 14].map(code => ({
      baseVersionCode: code,
      baseVersionName: `1.2.${code}`,
      baseSha256: 'b'.repeat(64),
      url: `https://github.com/owner/repo/releases/download/latest/delta-${code}-20.gmsdelta`,
      sha256: 'c'.repeat(64),
      byteSize: 3_500_000
    }))
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.manifest.byteSize, 250_000_000);
    assert.equal(res.manifest.nativeFingerprint, UPPER_SHA256.toLowerCase());
    assert.equal(res.manifest.webBundle?.byteSize, 2_400_000);
    assert.equal(res.manifest.webBundle?.minNativeVersionCode, 15);
    assert.equal(res.manifest.deltas?.length, 5);
  }
});

test('validateApkUpdateManifest prefers notes over releaseNotes alias', () => {
  const withBoth = validateApkUpdateManifest({
    versionCode: 3,
    versionName: '1.1.1',
    apkUrl: 'https://example.com/update.apk',
    sha256: VALID_SHA256,
    notes: 'Primary notes',
    releaseNotes: 'Fallback notes'
  });
  assert.equal(withBoth.ok, true);
  if (withBoth.ok) {
    assert.equal(withBoth.manifest.notes, 'Primary notes');
  }

  const withFallback = validateApkUpdateManifest({
    versionCode: 3,
    versionName: '1.1.1',
    apkUrl: 'https://example.com/update.apk',
    sha256: VALID_SHA256,
    releaseNotes: 'Fallback notes'
  });
  assert.equal(withFallback.ok, true);
  if (withFallback.ok) {
    assert.equal(withFallback.manifest.notes, 'Fallback notes');
  }
});

test('validateApkUpdateManifest rejects missing, short, or non-hex sha256', () => {
  for (const badSha of [undefined, '', '1234', 'z'.repeat(64), 'a'.repeat(63)]) {
    const res = validateApkUpdateManifest({
      versionCode: 4,
      versionName: '1.2.0',
      apkUrl: 'https://example.com/update.apk',
      sha256: badSha
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.errorCode, 'manifest_invalid_sha256');
    }
  }
});

test('validateApkUpdateManifest normalizes valid signerSha256 and rejects malformed digests', () => {
  const colonSeparated = 'AB:CD'.repeat(16).replace(/D(?=A)/g, 'D:');
  const valid = validateApkUpdateManifest({
    versionCode: 6,
    versionName: '1.2.1',
    apkUrl: 'https://example.com/update.apk',
    sha256: VALID_SHA256,
    signerSha256: colonSeparated
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.manifest.signerSha256, 'abcd'.repeat(16));
  }

  const omitted = validateApkUpdateManifest({
    versionCode: 6,
    versionName: '1.2.1',
    apkUrl: 'https://example.com/update.apk',
    sha256: VALID_SHA256
  });
  assert.equal(omitted.ok, true);
  if (omitted.ok) {
    assert.equal(omitted.manifest.signerSha256, undefined);
  }

  for (const badSigner of ['deadbeef', 'g'.repeat(64), 'a'.repeat(63)]) {
    const res = validateApkUpdateManifest({
      versionCode: 6,
      versionName: '1.2.1',
      apkUrl: 'https://example.com/update.apk',
      sha256: VALID_SHA256,
      signerSha256: badSigner
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.errorCode, 'manifest_invalid_signer');
    }
  }
});

test('validateApkUpdateManifest rejects non-HTTPS and invalid URLs', () => {
  for (const badUrl of ['http://example.com/app.apk', 'file:///tmp/app.apk', 'not-a-url', '']) {
    const res = validateApkUpdateManifest({
      versionCode: 4,
      versionName: '1.2.0',
      apkUrl: badUrl,
      sha256: VALID_SHA256
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.errorCode, 'untrusted_url');
    }
  }
});

test('validateApkUpdateManifest rejects non-object payloads and invalid versions', () => {
  const nonObj = validateApkUpdateManifest(null);
  assert.equal(nonObj.ok, false);
  if (!nonObj.ok) {
    assert.equal(nonObj.errorCode, 'manifest_invalid_json');
  }

  for (const badCode of [0, -1, 1.5, NaN, 'abc']) {
    const res = validateApkUpdateManifest({
      versionCode: badCode,
      versionName: '1.2.0',
      apkUrl: 'https://example.com/app.apk',
      sha256: VALID_SHA256
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.errorCode, 'manifest_invalid_version');
    }
  }

  const missingName = validateApkUpdateManifest({
    versionCode: 4,
    versionName: '   ',
    apkUrl: 'https://example.com/app.apk',
    sha256: VALID_SHA256
  });
  assert.equal(missingName.ok, false);
  if (!missingName.ok) {
    assert.equal(missingName.errorCode, 'manifest_invalid_version');
  }
});

test('isRemoteApkManifestNewer compares versionCode first then semver', () => {
  assert.equal(
    isRemoteApkManifestNewer({ versionCode: 2, versionName: '1.1.0' }, { versionCode: 3, versionName: '1.0.0' }),
    true
  );
  assert.equal(
    isRemoteApkManifestNewer({ versionCode: 2, versionName: '1.1.0' }, { versionCode: 2, versionName: '9.9.9' }),
    false
  );
  assert.equal(
    isRemoteApkManifestNewer({ versionCode: 2, versionName: '1.1.0' }, { versionCode: null, versionName: '1.2.0' }),
    true
  );
  assert.equal(
    isRemoteApkManifestNewer({ versionCode: 2, versionName: '1.1.0' }, { versionCode: 0, versionName: '1.1.0' }),
    false
  );
});

test('formatApkBytes and formatUpdateSavingsSummary format sizes and savings cleanly', () => {
  assert.equal(formatApkBytes(-1), '—');
  assert.equal(formatApkBytes(NaN), '—');
  assert.equal(formatApkBytes(0), '0 B');
  assert.equal(formatApkBytes(512), '512 B');
  assert.equal(formatApkBytes(2048), '2.0 KB');
  assert.equal(formatApkBytes(5 * 1024 * 1024), '5.0 MB');

  assert.equal(formatUpdateSavingsSummary(2_500_000, 250_000_000), '2.4 MB · saves 236.0 MB');
  assert.equal(formatUpdateSavingsSummary(250_000_000, 250_000_000), '238.4 MB');
  assert.equal(formatUpdateSavingsSummary(-1, 250_000_000), null);
});

test('normalizeUpdateState validates statuses, incremental delivery fields, and installerMode', () => {
  const normalized = normalizeUpdateState({
    status: 'verifying',
    progressPercent: 145,
    bytesDownloaded: -50,
    totalBytes: 1024.4,
    expectedSha256: UPPER_SHA256,
    installerMode: 'web_reload',
    updateDelivery: 'apk_delta',
    downloadBytes: 3_200_000,
    fullApkBytes: 248_000_000,
    patchBaseVersionCode: 199
  });

  assert.equal(normalized.status, 'verifying');
  assert.equal(normalized.progressPercent, 100);
  assert.equal(normalized.bytesDownloaded, 0);
  assert.equal(normalized.totalBytes, 1024);
  assert.equal(normalized.expectedSha256, UPPER_SHA256.toLowerCase());
  assert.equal(normalized.installerMode, 'web_reload');
  assert.equal(normalized.updateDelivery, 'apk_delta');
  assert.equal(normalized.downloadBytes, 3_200_000);
  assert.equal(normalized.fullApkBytes, 248_000_000);
  assert.equal(normalized.patchBaseVersionCode, 199);

  const sanitized = normalizeUpdateState({
    status: 'not_a_real_status' as never,
    expectedSha256: 'bad-sha',
    installerMode: 'unknown_mode' as never,
    updateDelivery: 'bad_delivery' as never
  }, normalized);

  assert.equal(sanitized.status, 'verifying');
  assert.equal(sanitized.expectedSha256, null);
  assert.equal(sanitized.installerMode, null);
  assert.equal(sanitized.updateDelivery, null);

  for (const status of ['available', 'verifying', 'installing'] as const) {
    assert.equal(normalizeUpdateState({ status }).status, status);
  }

  const githubFallback = normalizeUpdateState({
    status: 'available',
    updateSource: 'github_release',
    releaseUrl: 'https://github.com/ogdrinkscoffee/GM-Studio/releases/latest'
  });
  assert.equal(githubFallback.updateSource, 'github_release');
  assert.equal(githubFallback.releaseUrl, 'https://github.com/ogdrinkscoffee/GM-Studio/releases/latest');

  const rejectedInsecure = normalizeUpdateState({
    updateSource: 'evil_source' as never,
    releaseUrl: 'http://example.com/app.apk'
  });
  assert.equal(rejectedInsecure.updateSource, null);
  assert.equal(rejectedInsecure.releaseUrl, null);
});

test('session snooze suppresses only dismissed versionCode/versionName and resets cleanly', () => {
  resetSessionUpdateSnoozeForTests();
  assert.equal(isUpdateVersionSnoozedForSession(5), false);
  assert.equal(isUpdateVersionSnoozedForSession(null, '1.2.30'), false);

  dismissAndroidUpdateForSession(5);
  assert.equal(isUpdateVersionSnoozedForSession(5), true);
  assert.equal(isUpdateVersionSnoozedForSession(6), false);

  dismissAndroidUpdateForSession(null, 'v1.2.30');
  assert.equal(isUpdateVersionSnoozedForSession(null, '1.2.30'), true);
  assert.equal(isUpdateVersionSnoozedForSession(null, '1.2.31'), false);

  resetSessionUpdateSnoozeForTests();
  assert.equal(isUpdateVersionSnoozedForSession(5), false);
  assert.equal(isUpdateVersionSnoozedForSession(null, '1.2.30'), false);
});

test('buildReleaseManifest sorts and keeps only last 5 valid base deltas', () => {
  const manifest = buildReleaseManifest({
    versionCode: 210,
    versionName: '1.2.210',
    apkUrl: 'https://github.com/owner/repo/releases/latest/download/app.apk',
    byteSize: 245_000_000,
    sha256: VALID_SHA256,
    signerSha256: 'd'.repeat(64),
    nativeFingerprint: 'e'.repeat(64),
    deltas: [201, 204, 209, 205, 206, 207, 208].map(code => ({
      baseVersionCode: code,
      baseVersionName: `1.2.${code}`,
      baseSha256: 'b'.repeat(64),
      url: `https://github.com/owner/repo/releases/download/latest/delta-v${code}-to-v210.gmsdelta`,
      sha256: 'c'.repeat(64),
      byteSize: 4_000_000
    }))
  });

  assert.equal(manifest.deltas?.length, 5);
  assert.deepEqual(
    manifest.deltas?.map((d: { baseVersionCode: number }) => d.baseVersionCode),
    [209, 208, 207, 206, 205]
  );
});

test('scripts/apk-delta.py produces compact delta and reconstructs shifted ZIP/APK byte-for-byte', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gms-delta-test-'));
  try {
    const baseApk = path.join(tmpDir, 'base.apk');
    const targetApk = path.join(tmpDir, 'target.apk');
    const deltaFile = path.join(tmpDir, 'update.gmsdelta');
    const rebuiltApk = path.join(tmpDir, 'rebuilt.apk');

    // Construct realistic APK-like ZIPs containing a shared 1.5 MiB stored opening book
    // whose offset shifts between base and target because index.html grew.
    const makeFakeApkScript = `
import os, zipfile, sys
base_path, target_path = sys.argv[1], sys.argv[2]
book = os.urandom(1536 * 1024)
sf = os.urandom(512 * 1024)
with zipfile.ZipFile(base_path, 'w') as z:
    z.writestr('assets/index.html', '<html>v1</html>', compress_type=zipfile.ZIP_DEFLATED)
    z.writestr('classes.dex', b'DEX1' + (b'\\x01' * 65536), compress_type=zipfile.ZIP_DEFLATED)
    z.writestr('assets/books/book.bin', book, compress_type=zipfile.ZIP_STORED)
    z.writestr('lib/arm64-v8a/libstockfish19.so', sf, compress_type=zipfile.ZIP_STORED)
with zipfile.ZipFile(target_path, 'w') as z:
    z.writestr('assets/index.html', '<html>v2 with extra updated bundle bytes and assets payload</html>' * 20, compress_type=zipfile.ZIP_DEFLATED)
    z.writestr('classes.dex', b'DEX2' + (b'\\x02' * 65536), compress_type=zipfile.ZIP_DEFLATED)
    z.writestr('assets/books/book.bin', book, compress_type=zipfile.ZIP_STORED)
    z.writestr('lib/arm64-v8a/libstockfish19.so', sf, compress_type=zipfile.ZIP_STORED)
`;
    execFileSync('python3', ['-c', makeFakeApkScript, baseApk, targetApk]);

    const diffRaw = execFileSync(
      'python3',
      ['scripts/apk-delta.py', 'diff', baseApk, targetApk, deltaFile],
      { encoding: 'utf8' }
    );
    const diffMeta = JSON.parse(diffRaw) as { patchBytes: number; targetBytes: number; copiedBytes: number };
    assert.ok(diffMeta.copiedBytes >= 2_000_000, 'Expected unchanged book & Stockfish spans to use COPY opcodes');
    assert.ok(diffMeta.patchBytes < diffMeta.targetBytes * 0.1, 'Expected delta patch to be <10% of target APK size');

    execFileSync('python3', ['scripts/apk-delta.py', 'patch', baseApk, deltaFile, rebuiltApk]);

    const targetSha = crypto.createHash('sha256').update(fs.readFileSync(targetApk)).digest('hex');
    const rebuiltSha = crypto.createHash('sha256').update(fs.readFileSync(rebuiltApk)).digest('hex');
    assert.equal(rebuiltSha, targetSha);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});


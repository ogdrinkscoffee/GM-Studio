import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dismissAndroidUpdateForSession,
  formatApkBytes,
  isRemoteApkManifestNewer,
  isUpdateVersionSnoozedForSession,
  normalizeUpdateState,
  resetSessionUpdateSnoozeForTests,
  validateApkUpdateManifest
} from './androidBridge';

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

test('formatApkBytes formats invalid, bytes, KB, and MB values', () => {
  assert.equal(formatApkBytes(-1), '—');
  assert.equal(formatApkBytes(NaN), '—');
  assert.equal(formatApkBytes(0), '0 B');
  assert.equal(formatApkBytes(512), '512 B');
  assert.equal(formatApkBytes(2048), '2.0 KB');
  assert.equal(formatApkBytes(5 * 1024 * 1024), '5.0 MB');
});

test('normalizeUpdateState validates statuses, clamps progress, and sanitizes sha256/installerMode', () => {
  const normalized = normalizeUpdateState({
    status: 'verifying',
    progressPercent: 145,
    bytesDownloaded: -50,
    totalBytes: 1024.4,
    expectedSha256: UPPER_SHA256,
    installerMode: 'file_provider'
  });

  assert.equal(normalized.status, 'verifying');
  assert.equal(normalized.progressPercent, 100);
  assert.equal(normalized.bytesDownloaded, 0);
  assert.equal(normalized.totalBytes, 1024);
  assert.equal(normalized.expectedSha256, UPPER_SHA256.toLowerCase());
  assert.equal(normalized.installerMode, 'file_provider');

  const sanitized = normalizeUpdateState({
    status: 'not_a_real_status' as never,
    expectedSha256: 'bad-sha',
    installerMode: 'unknown_mode' as never
  }, normalized);

  assert.equal(sanitized.status, 'verifying');
  assert.equal(sanitized.expectedSha256, null);
  assert.equal(sanitized.installerMode, null);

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

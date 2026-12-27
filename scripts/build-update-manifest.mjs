#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

/**
 * Computes a deterministic native compatibility fingerprint across native Android
 * sources, resources, build script, Stockfish native lib, and bundled Polyglot book.
 * When this hash matches the installed APK's NATIVE_FINGERPRINT, the user can
 * apply a small Web Bundle OTA update (~1-4 MB) with zero APK reinstall.
 */
export function computeNativeFingerprint(androidAppRoot) {
  const hash = crypto.createHash('sha256');
  const walkAndHash = (relTarget) => {
    const absTarget = path.resolve(androidAppRoot, relTarget);
    if (!fs.existsSync(absTarget)) {
      hash.update(`MISSING:${relTarget}\n`);
      return;
    }
    const stat = fs.statSync(absTarget);
    if (stat.isFile()) {
      hash.update(`FILE:${relTarget}:${stat.size}:`);
      const fd = fs.openSync(absTarget, 'r');
      const buf = Buffer.allocUnsafe(1024 * 1024);
      let pos = 0;
      try {
        while (pos < stat.size) {
          const read = fs.readSync(fd, buf, 0, buf.length, pos);
          if (read <= 0) break;
          hash.update(read === buf.length ? buf : buf.subarray(0, read));
          pos += read;
        }
      } finally {
        fs.closeSync(fd);
      }
      hash.update('\n');
      return;
    }
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(absTarget, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        walkAndHash(path.posix.join(relTarget.replace(/\\/g, '/'), entry.name));
      }
    }
  };

  for (const target of [
    'build.gradle.kts',
    'src/main/AndroidManifest.xml',
    'src/main/java',
    'src/main/res',
    'src/main/jniLibs',
    'src/main/assets/books/book.bin'
  ]) {
    walkAndHash(target);
  }

  return hash.digest('hex');
}

/**
 * @typedef {Object} WebBundleManifest
 * @property {number} versionCode
 * @property {string} versionName
 * @property {string} url
 * @property {string} sha256
 * @property {number} byteSize
 * @property {number} minNativeVersionCode
 * @property {string} nativeFingerprint
 *
 * @typedef {Object} DeltaPatchManifest
 * @property {number} baseVersionCode
 * @property {string} baseVersionName
 * @property {string} baseSha256
 * @property {string} url
 * @property {string} sha256
 * @property {number} byteSize
 *
 * @typedef {Object} ReleaseManifest
 * @property {number} versionCode
 * @property {string} versionName
 * @property {string} releaseDate
 * @property {string} publishedAt
 * @property {string} apkUrl
 * @property {number} byteSize
 * @property {number} apkBytes
 * @property {string} abi
 * @property {string} sha256
 * @property {string} [signerSha256]
 * @property {string} [nativeFingerprint]
 * @property {string} notes
 * @property {string} releaseNotes
 * @property {WebBundleManifest} [webBundle]
 * @property {DeltaPatchManifest[]} [deltas]
 *
 * @param {Record<string, any>} input
 * @returns {ReleaseManifest}
 */
export function buildReleaseManifest(input) {
  const versionCode = Number(input.versionCode);
  const versionName = String(input.versionName || '').trim();
  const apkUrl = String(input.apkUrl || '').trim();
  const sha256 = String(input.sha256 || '').trim().toLowerCase();
  const signerSha256 = String(input.signerSha256 || '').trim().replace(/:/g, '').toLowerCase();
  const byteSize = Number(input.byteSize);
  const nativeFingerprint = String(input.nativeFingerprint || '').trim().toLowerCase();
  const releaseTs = String(input.releaseDate || new Date().toISOString());
  const notes = String(input.notes || `Grandmaster Studio v${versionName}`).trim();

  if (!Number.isInteger(versionCode) || versionCode <= 0 || !versionName) {
    throw new Error('Invalid versionCode or versionName');
  }
  if (!/^https:\/\//i.test(apkUrl)) {
    throw new Error('apkUrl must use HTTPS');
  }
  if (!SHA256_HEX_REGEX.test(sha256)) {
    throw new Error('Invalid APK sha256 digest');
  }
  if (!Number.isFinite(byteSize) || byteSize <= 0) {
    throw new Error('Invalid byteSize');
  }

  /** @type {ReleaseManifest} */
  const manifest = {
    versionCode,
    versionName,
    releaseDate: releaseTs,
    publishedAt: releaseTs,
    apkUrl,
    byteSize,
    apkBytes: byteSize,
    abi: String(input.abi || 'arm64-v8a'),
    sha256,
    ...(SHA256_HEX_REGEX.test(signerSha256) ? { signerSha256 } : {}),
    ...(SHA256_HEX_REGEX.test(nativeFingerprint) ? { nativeFingerprint } : {}),
    notes,
    releaseNotes: notes
  };

  if (input.webBundle && typeof input.webBundle === 'object') {
    const wb = input.webBundle;
    const wbSha = String(wb.sha256 || '').trim().toLowerCase();
    const wbBytes = Number(wb.byteSize);
    const wbUrl = String(wb.url || '').trim();
    const wbFp = String(wb.nativeFingerprint || nativeFingerprint || '').trim().toLowerCase();
    if (
      /^https:\/\//i.test(wbUrl) &&
      SHA256_HEX_REGEX.test(wbSha) &&
      Number.isFinite(wbBytes) &&
      wbBytes > 0 &&
      SHA256_HEX_REGEX.test(wbFp)
    ) {
      manifest.webBundle = {
        versionCode: Number(wb.versionCode || versionCode),
        versionName: String(wb.versionName || versionName),
        url: wbUrl,
        sha256: wbSha,
        byteSize: wbBytes,
        minNativeVersionCode: Number(wb.minNativeVersionCode || 1),
        nativeFingerprint: wbFp
      };
    }
  }

  if (Array.isArray(input.deltas)) {
    const validDeltas = input.deltas
      .filter((d) => d && typeof d === 'object')
      .map((d) => ({
        baseVersionCode: Number(d.baseVersionCode),
        baseVersionName: String(d.baseVersionName || '').trim(),
        baseSha256: String(d.baseSha256 || '').trim().toLowerCase(),
        url: String(d.url || '').trim(),
        sha256: String(d.sha256 || '').trim().toLowerCase(),
        byteSize: Number(d.byteSize)
      }))
      .filter(
        (d) =>
          Number.isInteger(d.baseVersionCode) &&
          d.baseVersionCode > 0 &&
          d.baseVersionCode < versionCode &&
          SHA256_HEX_REGEX.test(d.baseSha256) &&
          /^https:\/\//i.test(d.url) &&
          SHA256_HEX_REGEX.test(d.sha256) &&
          Number.isFinite(d.byteSize) &&
          d.byteSize > 0
      )
      .sort((a, b) => b.baseVersionCode - a.baseVersionCode)
      .slice(0, 5);

    if (validDeltas.length > 0) {
      manifest.deltas = validDeltas;
    }
  }

  return manifest;
}

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const val = argv[i + 1];
    args[key] = val;
    i++;
  }
  return args;
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const cmd = process.argv[2];
  if (cmd === 'fingerprint') {
    const androidAppRoot = process.argv[3] || 'apps/android/app';
    process.stdout.write(computeNativeFingerprint(androidAppRoot));
  } else if (cmd === 'manifest') {
    const args = parseCliArgs(process.argv.slice(3));
    const webBundle = args['web-bundle-json']
      ? JSON.parse(fs.readFileSync(args['web-bundle-json'], 'utf8'))
      : null;
    const deltas = args['deltas-json']
      ? JSON.parse(fs.readFileSync(args['deltas-json'], 'utf8'))
      : [];
    const manifest = buildReleaseManifest({
      versionCode: args['version-code'],
      versionName: args['version-name'],
      releaseDate: args['release-date'],
      apkUrl: args['apk-url'],
      byteSize: args['byte-size'],
      abi: args['abi'] || 'arm64-v8a',
      sha256: args['sha256'],
      signerSha256: args['signer-sha256'],
      nativeFingerprint: args['native-fingerprint'],
      notes: args['notes'],
      webBundle,
      deltas
    });
    const outFile = args.out || 'release-artifacts/apk-version.json';
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  } else {
    console.error('Usage: build-update-manifest.mjs <fingerprint|manifest> ...');
    process.exit(2);
  }
}

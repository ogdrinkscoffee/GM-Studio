/**
 * Client-side SHA-256 verification and manifest validation for optional
 * downloadable NNUE weight packs, puzzle packs, and APK integrity checks (Q08, Q14, Q37).
 */

export interface VerifiedAssetManifestEntry {
  id: string;
  label: string;
  url: string;
  sizeBytes: number;
  sha256: string;
  kind: 'nnue' | 'puzzle_pack' | 'apk';
  version: string;
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

export function isValidSha256Hex(value: string): boolean {
  return typeof value === 'string' && SHA256_HEX_RE.test(value.trim());
}

/**
 * Constant-time equality comparison for equal-length ASCII hex digests.
 */
export function constantTimeHexEqual(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  if (left.length !== right.length || left.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Compute lowercase hex SHA-256 digest using Web Crypto (`crypto.subtle`).
 */
export async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SHA-256 is unavailable in this environment.');
  }
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  const digest = await subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface IntegrityCheckResult {
  ok: boolean;
  actualSha256?: string;
  expectedSha256: string;
  error?: string;
}

/**
 * Strictly verify downloaded bytes against an expected SHA-256 hex digest.
 * Rejects missing, malformed, or mismatched checksums.
 */
export async function verifySha256(
  bytes: ArrayBuffer | Uint8Array,
  expectedSha256: string
): Promise<IntegrityCheckResult> {
  const normalizedExpected = typeof expectedSha256 === 'string' ? expectedSha256.trim().toLowerCase() : '';
  if (!isValidSha256Hex(normalizedExpected)) {
    return {
      ok: false,
      expectedSha256: normalizedExpected,
      error: 'Missing or invalid expected SHA-256 checksum.'
    };
  }
  const actual = await sha256Hex(bytes);
  if (!constantTimeHexEqual(actual, normalizedExpected)) {
    return {
      ok: false,
      actualSha256: actual,
      expectedSha256: normalizedExpected,
      error: `SHA-256 checksum mismatch (expected ${normalizedExpected.slice(0, 12)}…, got ${actual.slice(0, 12)}…).`
    };
  }
  return {
    ok: true,
    actualSha256: actual,
    expectedSha256: normalizedExpected
  };
}

/**
 * Validate a downloadable asset manifest entry before attempting download.
 * Only HTTPS (or same-origin relative `/`) URLs with valid SHA-256 pins are permitted.
 */
export function validateAssetManifestEntry(entry: unknown): VerifiedAssetManifestEntry {
  if (!entry || typeof entry !== 'object') {
    throw new Error('Asset manifest entry must be an object.');
  }
  const e = entry as Record<string, unknown>;
  const id = typeof e.id === 'string' ? e.id.trim() : '';
  const label = typeof e.label === 'string' ? e.label.trim() : '';
  const url = typeof e.url === 'string' ? e.url.trim() : '';
  const version = typeof e.version === 'string' ? e.version.trim() : '';
  const sha256 = typeof e.sha256 === 'string' ? e.sha256.trim().toLowerCase() : '';
  const sizeBytes = typeof e.sizeBytes === 'number' && Number.isFinite(e.sizeBytes) ? Math.floor(e.sizeBytes) : -1;
  const kind = e.kind;

  if (!id || !/^[a-zA-Z0-9._-]+$/.test(id)) {
    throw new Error('Asset manifest entry has an invalid id.');
  }
  if (!label) throw new Error('Asset manifest entry is missing a label.');
  if (!url.startsWith('https://') && !(url.startsWith('/') && !url.startsWith('//'))) {
    throw new Error('Asset URL must use HTTPS or a same-origin relative path.');
  }
  if (!isValidSha256Hex(sha256)) {
    throw new Error('Asset manifest entry must pin a valid 64-char SHA-256 digest.');
  }
  if (sizeBytes <= 0 || sizeBytes > 250 * 1024 * 1024) {
    throw new Error('Asset sizeBytes must be between 1 byte and 250 MB.');
  }
  if (kind !== 'nnue' && kind !== 'puzzle_pack' && kind !== 'apk') {
    throw new Error(`Unsupported asset kind "${String(kind)}".`);
  }
  if (!version) throw new Error('Asset manifest entry is missing a version.');

  return { id, label, url, sizeBytes, sha256, kind, version };
}

/**
 * Fetch an optional asset pack and verify its exact byte size and SHA-256 digest before returning bytes.
 */
export async function fetchVerifiedAssetBytes(
  entry: VerifiedAssetManifestEntry,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const validated = validateAssetManifestEntry(entry);
  const res = await fetch(validated.url, { signal });
  if (!res.ok) {
    throw new Error(`Failed to download ${validated.label} (HTTP ${res.status}).`);
  }
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength !== validated.sizeBytes) {
    throw new Error(
      `Downloaded size mismatch for ${validated.label} (expected ${validated.sizeBytes} bytes, got ${buffer.byteLength}).`
    );
  }
  const bytes = new Uint8Array(buffer);
  const check = await verifySha256(bytes, validated.sha256);
  if (!check.ok) {
    throw new Error(check.error || `Integrity verification failed for ${validated.label}.`);
  }
  return bytes;
}

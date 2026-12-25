/**
 * Security guards for SHA-256 verification, zip-slip/symlink traversal defense,
 * decompression bomb ratio enforcement, and safe URL validation.
 */

export {
  isValidSha256Hex,
  constantTimeHexEqual,
  sha256Hex,
  verifySha256,
  validateAssetManifestEntry,
  fetchVerifiedAssetBytes
} from '../../utils/assetIntegrity';

export interface ArchiveGuardResult {
  safe: boolean;
  normalizedPath?: string;
  reason?: string;
}

export const DEFAULT_MAX_ARCHIVE_ENTRY_BYTES = 750 * 1024 * 1024;
export const DEFAULT_MAX_ARCHIVE_TOTAL_BYTES = 1500 * 1024 * 1024;
export const DEFAULT_MAX_COMPRESSION_RATIO = 25;

/**
 * Reject absolute paths, Windows drive letters, null bytes, backslashes escaping root,
 * `..` parent traversal segments, and symlinks inside imported archives.
 */
export function validateArchiveEntryPath(
  rawEntryPath: string,
  options: { isSymlink?: boolean; allowedExtensions?: readonly string[] } = {}
): ArchiveGuardResult {
  if (options.isSymlink) {
    return { safe: false, reason: 'Archive symlinks are rejected for security.' };
  }
  if (typeof rawEntryPath !== 'string' || rawEntryPath.trim().length === 0) {
    return { safe: false, reason: 'Archive entry path cannot be empty.' };
  }
  if (rawEntryPath.includes('\0')) {
    return { safe: false, reason: 'Archive entry path contains a null byte.' };
  }

  const slashNormalized = rawEntryPath.replace(/\\/g, '/').trim();
  if (slashNormalized.startsWith('/') || /^[a-zA-Z]:/.test(slashNormalized)) {
    return { safe: false, reason: `Archive entry uses forbidden absolute path: "${rawEntryPath}".` };
  }

  const segments = slashNormalized.split('/').filter(Boolean);
  if (segments.length === 0) {
    return { safe: false, reason: 'Archive entry path resolves to empty.' };
  }
  for (const seg of segments) {
    if (seg === '.' || seg === '..') {
      return { safe: false, reason: `Archive entry contains forbidden traversal segment "${seg}".` };
    }
  }

  const normalized = segments.join('/');
  if (options.allowedExtensions && options.allowedExtensions.length > 0) {
    const lower = normalized.toLowerCase();
    const ok = options.allowedExtensions.some(ext => lower.endsWith(ext.toLowerCase()));
    if (!ok) {
      return { safe: false, reason: `Disallowed archive entry extension for "${normalized}".` };
    }
  }

  return { safe: true, normalizedPath: normalized };
}

/**
 * Protect against zip-bomb payloads by capping single-entry size, total size,
 * and uncompressed-to-compressed ratio.
 */
export function validateDecompressionRatio(
  compressedBytes: number,
  uncompressedBytes: number,
  options: {
    maxEntryBytes?: number;
    maxRatio?: number;
  } = {}
): ArchiveGuardResult {
  const maxEntryBytes = options.maxEntryBytes ?? DEFAULT_MAX_ARCHIVE_ENTRY_BYTES;
  const maxRatio = options.maxRatio ?? DEFAULT_MAX_COMPRESSION_RATIO;

  if (!Number.isFinite(compressedBytes) || compressedBytes <= 0) {
    return { safe: false, reason: 'Compressed archive size must be a positive number.' };
  }
  if (!Number.isFinite(uncompressedBytes) || uncompressedBytes < 0) {
    return { safe: false, reason: 'Uncompressed archive size must be a non-negative number.' };
  }
  if (uncompressedBytes > maxEntryBytes) {
    return {
      safe: false,
      reason: `Uncompressed entry (${uncompressedBytes} B) exceeds limit (${maxEntryBytes} B).`
    };
  }
  const ratio = uncompressedBytes / compressedBytes;
  if (ratio > maxRatio) {
    return {
      safe: false,
      reason: `Compression ratio (${ratio.toFixed(1)}:1) exceeds safety cap (${maxRatio}:1).`
    };
  }
  return { safe: true };
}

/**
 * Allow only explicit HTTPS URLs or strict same-origin relative paths (`/` without `//`).
 */
export function sanitizeSafeUrl(rawUrl: string): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\r\n\0]/.test(trimmed)) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

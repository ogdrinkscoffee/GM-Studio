/**
 * Strict Base + DLC manifest contract for Grandmaster Studio.
 *
 * HARD RULE: None of the DLC packs listed here may ever be copied into
 * `apps/web/dist/`, Android `assets/`, or Tauri `bundle.resources`.
 */

import { isValidSha256Hex, sanitizeSafeUrl } from '../security/archiveGuards';

export type DlcPackId =
  | 'book_full'
  | 'maia3_79m'
  | 'puzzles_full'
  | 'tablebases_opt';

export type DlcPackState =
  | 'NOT_INSTALLED'
  | 'DOWNLOADING'
  | 'VERIFYING'
  | 'READY'
  | 'DEGRADED'
  | 'ERROR';

export type DlcPackFormat = 'raw' | 'zst' | 'zip' | 'tar.zst';

export interface DlcManifestPack {
  id: DlcPackId;
  name: string;
  description: string;
  version: string;
  url: string | null;
  sha256: string;
  compressedBytes: number;
  installedBytes: number;
  format: DlcPackFormat;
  targetFilename: string;
  license: 'ODbL-1.0' | 'AGPL-3.0' | 'CC0-1.0' | 'GPL-3.0' | 'CUSTOM';
  minAppVersion: string;
  requiredSubsystem: 'openingBook' | 'humanModel' | 'puzzleDb' | 'endgameTablebase';
  optionalPlaceholder?: boolean;
}

export interface DlcManifest {
  schemaVersion: 1;
  releaseTag: string;
  generatedAt: string;
  packs: DlcManifestPack[];
}

export interface DlcPackRecord {
  id: DlcPackId;
  state: DlcPackState;
  installedVersion: string | null;
  installedSha256: string | null;
  bytesDownloaded: number;
  totalBytes: number;
  progress: number | null;
  localPath: string | null;
  lastVerifiedAt: number | null;
  updatedAt: number;
  errorCode: string | null;
  errorMessage: string | null;
  retryable: boolean;
  resumeSupported: boolean;
}

export const DLC_RELEASE_TAG = 'dlc-latest';
export const DLC_RELEASE_BASE_URL =
  'https://github.com/ogdrinkscoffee/GM-Studio/releases/download/dlc-latest';
export const DLC_MANIFEST_URL = `${DLC_RELEASE_BASE_URL}/dlc-manifest.json`;
export const DLC_MANIFEST_API_URL =
  'https://api.github.com/repos/ogdrinkscoffee/GM-Studio/releases/tags/dlc-latest';

/** Placeholder sentinel used strictly before CI staging publishes real digests. */
export const PENDING_SHA256_SENTINEL = 'PENDING_CI_GENERATION';

export const ALLOWED_DLC_PACK_IDS: readonly DlcPackId[] = [
  'book_full',
  'maia3_79m',
  'puzzles_full',
  'tablebases_opt'
] as const;

export const DEFAULT_DLC_MANIFEST: DlcManifest = {
  schemaVersion: 1,
  releaseTag: DLC_RELEASE_TAG,
  generatedAt: '2026-12-25T00:00:00Z',
  packs: [
    {
      id: 'book_full',
      name: 'Full Polyglot Opening Book',
      description: 'Complete Polyglot book.bin (~11.1M sorted entries). Bundled in Android/Windows Base; download or verify here for Web/custom repair.',
      version: '1.0.0',
      url: `${DLC_RELEASE_BASE_URL}/book.bin`,
      sha256: '5b2f1794c20f095e23364a966f682b1c235afd46ec1f1acbc6e4bf72f1f92bfe',
      compressedBytes: 177_973_984,
      installedBytes: 177_973_984,
      format: 'raw',
      targetFilename: 'book.bin',
      license: 'ODbL-1.0',
      minAppVersion: '1.0.0',
      requiredSubsystem: 'openingBook'
    },
    {
      id: 'maia3_79m',
      name: 'Maia-3 79M Human Model',
      description: 'Human-style neural move & WDL predictor (FP32 ONNX). Opt-in AGPL-3.0 pack loaded lazily on demand.',
      version: '1.0.0',
      url: `${DLC_RELEASE_BASE_URL}/maia3-79m.onnx`,
      sha256: 'fbdf7d32b41184c1fb6f352ed901c4cf1b60e93a71b6708c5e9e4c7ca0805c04',
      compressedBytes: 311_720_935,
      installedBytes: 311_720_935,
      format: 'raw',
      targetFilename: 'maia3-79m.onnx',
      license: 'AGPL-3.0',
      minAppVersion: '1.0.0',
      requiredSubsystem: 'humanModel'
    },
    {
      id: 'puzzles_full',
      name: 'Full Lichess Puzzle DB (6.2M)',
      description: 'Pre-indexed SQLite archive of all 6.2M+ Lichess CC0 puzzles compressed as .sqlite.zst. Never parses raw CSV on launch.',
      version: '1.0.0',
      url: `${DLC_RELEASE_BASE_URL}/lichess_puzzles.sqlite.zst`,
      sha256: PENDING_SHA256_SENTINEL,
      compressedBytes: 325_000_000,
      installedBytes: 2_800_000_000,
      format: 'zst',
      targetFilename: 'lichess_puzzles.sqlite',
      license: 'CC0-1.0',
      minAppVersion: '1.0.0',
      requiredSubsystem: 'puzzleDb'
    },
    {
      id: 'tablebases_opt',
      name: 'Endgame Tablebases (3-4-5 Syzygy)',
      description: 'Complete 3-4-5 piece Syzygy WDL + DTZ endgame tablebases (290 files). Exact optimal endgame play offline.',
      version: '1.0.0',
      url: `${DLC_RELEASE_BASE_URL}/syzygy-345.tar.zst`,
      sha256: PENDING_SHA256_SENTINEL,
      compressedBytes: 985_000_000,
      installedBytes: 985_000_000,
      format: 'tar.zst',
      targetFilename: 'syzygy/',
      license: 'CC0-1.0',
      minAppVersion: '1.0.0',
      requiredSubsystem: 'endgameTablebase',
      optionalPlaceholder: false
    }
  ]
};

export interface ManifestValidationResult {
  valid: boolean;
  manifest?: DlcManifest;
  errors: string[];
}

export function validateDlcManifest(raw: unknown): ManifestValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Manifest must be a JSON object.'] };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    errors.push(`Unsupported schemaVersion: ${String(obj.schemaVersion)} (expected 1).`);
  }
  if (typeof obj.releaseTag !== 'string' || !obj.releaseTag.trim()) {
    errors.push('releaseTag must be a non-empty string.');
  }
  if (!Array.isArray(obj.packs) || obj.packs.length === 0) {
    errors.push('packs must be a non-empty array.');
    return { valid: false, errors };
  }

  const seen = new Set<string>();
  const validPacks: DlcManifestPack[] = [];

  for (const item of obj.packs) {
    if (!item || typeof item !== 'object') {
      errors.push('Each pack entry must be an object.');
      continue;
    }
    const p = item as Record<string, unknown>;
    const id = String(p.id ?? '');
    if (!ALLOWED_DLC_PACK_IDS.includes(id as DlcPackId)) {
      errors.push(`Unknown pack id "${id}".`);
      continue;
    }
    if (seen.has(id)) {
      errors.push(`Duplicate pack id "${id}".`);
      continue;
    }
    seen.add(id);

    const isPlaceholder = Boolean(p.optionalPlaceholder);
    const rawUrl = p.url;
    let safeUrl: string | null = null;
    if (rawUrl === null && isPlaceholder) {
      safeUrl = null;
    } else if (typeof rawUrl === 'string') {
      const checked = sanitizeSafeUrl(rawUrl);
      if (!checked || !checked.startsWith('https://')) {
        errors.push(`Pack "${id}" must use an HTTPS URL (got "${rawUrl}").`);
        continue;
      }
      safeUrl = checked;
    } else {
      errors.push(`Pack "${id}" is missing a valid HTTPS url.`);
      continue;
    }

    const sha = String(p.sha256 ?? '').trim();
    if (sha !== PENDING_SHA256_SENTINEL && !isValidSha256Hex(sha)) {
      errors.push(`Pack "${id}" has invalid sha256 digest "${sha}".`);
      continue;
    }

    const compressedBytes = Number(p.compressedBytes);
    const installedBytes = Number(p.installedBytes);
    if (!Number.isFinite(compressedBytes) || compressedBytes < 0 || !Number.isFinite(installedBytes) || installedBytes < 0) {
      errors.push(`Pack "${id}" has invalid byte sizes.`);
      continue;
    }

    const targetFilename = String(p.targetFilename ?? '').trim();
    if (!targetFilename || targetFilename.includes('..') || targetFilename.startsWith('/') || targetFilename.includes('\\')) {
      errors.push(`Pack "${id}" has unsafe targetFilename "${targetFilename}".`);
      continue;
    }

    validPacks.push({
      id: id as DlcPackId,
      name: String(p.name ?? id),
      description: String(p.description ?? ''),
      version: String(p.version ?? '0.0.0'),
      url: safeUrl,
      sha256: sha === PENDING_SHA256_SENTINEL ? sha : sha.toLowerCase(),
      compressedBytes,
      installedBytes,
      format: p.format === 'zst' || p.format === 'zip' || p.format === 'tar.zst' ? p.format : 'raw',
      targetFilename,
      license: (p.license as DlcManifestPack['license']) ?? 'CUSTOM',
      minAppVersion: String(p.minAppVersion ?? '1.0.0'),
      requiredSubsystem: (p.requiredSubsystem as DlcManifestPack['requiredSubsystem']) ?? 'openingBook',
      optionalPlaceholder: isPlaceholder
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return {
    valid: true,
    manifest: {
      schemaVersion: 1,
      releaseTag: String(obj.releaseTag),
      generatedAt: String(obj.generatedAt ?? ''),
      packs: validPacks
    },
    errors: []
  };
}

export function formatDlcBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1_000) return `${Math.round(bytes / 1_000)} KB`;
  return `${Math.round(bytes)} B`;
}

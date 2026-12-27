import { GameHistoryItem, UserProfile, UserSettings } from '../types/chess';
import { sha256Hex, constantTimeHexEqual, isValidSha256Hex } from './assetIntegrity';
import { getLastStorageIssue } from './asyncStorage';

export const BACKUP_SCHEMA_VERSION = 2;

export interface AtomicBackupBundle {
  schemaVersion: number;
  exportedAt: string;
  appVersion: string;
  payload: {
    profile?: UserProfile;
    settings?: UserSettings;
    matches: GameHistoryItem[];
  };
  sha256: string;
}

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  matches: GameHistoryItem[];
  profile?: UserProfile;
  settings?: UserSettings;
  checksumVerified: boolean;
}

function isValidMatchEntry(item: unknown): item is GameHistoryItem {
  if (!item || typeof item !== 'object') return false;
  const g = item as Record<string, unknown>;
  return (
    typeof g.id === 'string' &&
    g.id.trim().length > 0 &&
    typeof g.pgn === 'string' &&
    typeof g.date === 'string' &&
    typeof g.result === 'string'
  );
}

/**
 * Create a versioned JSON backup bundle signed with a SHA-256 payload digest (Q33).
 */
export async function createAtomicBackupBundle(params: {
  profile?: UserProfile;
  settings?: UserSettings;
  matches: GameHistoryItem[];
  appVersion?: string;
}): Promise<AtomicBackupBundle> {
  const payload = {
    ...(params.profile ? { profile: params.profile } : {}),
    ...(params.settings ? { settings: params.settings } : {}),
    matches: params.matches
  };
  const canonical = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(canonical);
  const sha256 = await sha256Hex(bytes);

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: params.appVersion || '0.1.0',
    payload,
    sha256
  };
}

export const MAX_BACKUP_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MiB

const FORBIDDEN_BACKUP_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasForbiddenBackupKey(value: unknown, maxDepth = 16, depth = 0): boolean {
  if (depth > maxDepth) return true;
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (hasForbiddenBackupKey(value[i], maxDepth, depth + 1)) return true;
    }
    return false;
  }
  const keys = Object.keys(value as Record<string, unknown>);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (FORBIDDEN_BACKUP_KEYS.has(key)) return true;
    if (hasForbiddenBackupKey((value as Record<string, unknown>)[key], maxDepth, depth + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Strictly validate an imported backup JSON payload (and verify SHA-256 checksum when present)
 * before touching live browser storage (Q33 / FR-008).
 */
export async function validateBackupPayload(raw: unknown): Promise<BackupValidationResult> {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Backup data must be a JSON object.'], matches: [], checksumVerified: false };
  }
  if (hasForbiddenBackupKey(raw)) {
    return {
      valid: false,
      errors: ['Backup rejected: disallowed or overly nested object keys detected.'],
      matches: [],
      checksumVerified: false
    };
  }

  const obj = raw as Record<string, unknown>;
  const isV2 = 'payload' in obj && obj.payload && typeof obj.payload === 'object';
  const container = (isV2 ? obj.payload : obj) as Record<string, unknown>;

  if (isV2) {
    if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion > BACKUP_SCHEMA_VERSION) {
      errors.push(`Unsupported backup schemaVersion: ${String(obj.schemaVersion)}.`);
    }
  }

  const rawMatches = Array.isArray(container.matches) ? container.matches : [];
  if (container.matches !== undefined && !Array.isArray(container.matches)) {
    errors.push('Backup "matches" field must be an array.');
  }
  const matches = rawMatches.filter(isValidMatchEntry);
  if (rawMatches.length > 0 && matches.length === 0) {
    errors.push('No valid match entries were found in the backup file.');
  }

  let checksumVerified = false;
  if (isV2 && typeof obj.sha256 === 'string' && obj.sha256.trim()) {
    if (!isValidSha256Hex(obj.sha256)) {
      errors.push('Backup SHA-256 checksum format is invalid.');
    } else {
      const canonical = JSON.stringify(container);
      const actual = await sha256Hex(new TextEncoder().encode(canonical));
      if (!constantTimeHexEqual(actual, obj.sha256)) {
        errors.push('Backup checksum verification failed (file may be truncated or modified).');
      } else {
        checksumVerified = true;
      }
    }
  }

  const profile =
    container.profile && typeof container.profile === 'object'
      ? (container.profile as UserProfile)
      : undefined;
  const settings =
    container.settings && typeof container.settings === 'object'
      ? (container.settings as UserSettings)
      : undefined;

  return {
    valid: errors.length === 0,
    errors,
    matches,
    profile,
    settings,
    checksumVerified
  };
}

/**
 * Export an array of matches as a multi-game PGN archive (Q33).
 */
export function exportMatchesAsPgn(matches: GameHistoryItem[]): string {
  return matches
    .filter(m => m && typeof m.pgn === 'string' && m.pgn.trim().length > 0)
    .map(m => m.pgn.trim())
    .join('\n\n');
}

export interface PgnArchiveManifest {
  schemaVersion: number;
  exportedAt: string;
  format: 'pgn';
  gameCount: number;
  byteLength: number;
  sha256: string;
}

/**
 * Computes a SHA-256 integrity manifest for an exported PGN archive (FR-009).
 */
export async function createPgnArchiveManifest(matches: GameHistoryItem[]): Promise<{
  pgn: string;
  manifest: PgnArchiveManifest;
}> {
  const valid = matches.filter(m => m && typeof m.pgn === 'string' && m.pgn.trim().length > 0);
  const pgn = valid.map(m => m.pgn.trim()).join('\n\n');
  const bytes = new TextEncoder().encode(pgn);
  const sha256 = await sha256Hex(bytes);
  return {
    pgn,
    manifest: {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      format: 'pgn',
      gameCount: valid.length,
      byteLength: bytes.byteLength,
      sha256
    }
  };
}

/**
 * Build an opt-in local diagnostic JSON snapshot with zero telemetry upload (Q35).
 */
export function buildLocalDiagnosticReport(extra: Record<string, unknown> = {}): string {
  const report = {
    generatedAt: new Date().toISOString(),
    telemetry: 'disabled',
    online: typeof navigator !== 'undefined' ? navigator.onLine : null,
    crossOriginIsolated: typeof crossOriginIsolated !== 'undefined' ? Boolean(crossOriginIsolated) : false,
    workerSupported: typeof Worker !== 'undefined',
    indexedDbSupported: typeof indexedDB !== 'undefined',
    webCryptoSubtleSupported: Boolean(globalThis.crypto?.subtle),
    lastStorageIssue: getLastStorageIssue(),
    ...extra
  };
  return JSON.stringify(report, null, 2);
}


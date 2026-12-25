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

/**
 * Strictly validate an imported backup JSON payload (and verify SHA-256 checksum when present)
 * before touching live browser storage (Q33).
 */
export async function validateBackupPayload(raw: unknown): Promise<BackupValidationResult> {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Backup data must be a JSON object.'], matches: [], checksumVerified: false };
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

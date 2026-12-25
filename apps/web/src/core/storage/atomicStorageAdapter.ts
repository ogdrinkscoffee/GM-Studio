import { sha256Hex, verifySha256 } from '../security/archiveGuards';
import { SubsystemStore, studioSubsystemStore } from '../types/subsystem';

/**
 * Crash-safe Atomic StorageAdapter:
 * - Targets SQLite native/OPFS primary backend with explicit IndexedDB fallback reporting.
 * - Versioned schema migrations (v1 -> v2 PGN collections, indexed games, eval cache).
 * - Atomic temp-write-rename commit protocol so crashes never corrupt live data.
 * - SHA-256 checksummed backup/restore envelope rejecting tampered or torn payloads.
 */

export type StorageBackendKind = 'sqlite_native' | 'sqlite_opfs' | 'indexeddb_fallback' | 'memory_test';

export const CURRENT_STORAGE_SCHEMA_VERSION = 2;

export const STORAGE_MIGRATIONS: ReadonlyArray<{ version: number; name: string; sql: string }> = [
  {
    version: 1,
    name: 'initial_games_and_settings',
    sql: `
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  collection_id TEXT NOT NULL DEFAULT 'default',
  played_at INTEGER NOT NULL,
  white TEXT NOT NULL,
  black TEXT NOT NULL,
  result TEXT NOT NULL,
  pgn TEXT NOT NULL,
  eco TEXT,
  time_control TEXT
);
CREATE INDEX IF NOT EXISTS idx_games_played_at ON games(played_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_collection ON games(collection_id);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);`.trim()
  },
  {
    version: 2,
    name: 'collections_and_eval_cache',
    sql: `
CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS eval_cache (
  cache_key TEXT PRIMARY KEY,
  fen TEXT NOT NULL,
  depth INTEGER NOT NULL,
  score_cp INTEGER,
  score_mate INTEGER,
  best_uci TEXT,
  pv_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_eval_cache_fen ON eval_cache(fen);`.trim()
  }
];

export interface AtomicKeyValueDriver {
  readonly kind: StorageBackendKind;
  write(key: string, data: string): Promise<void>;
  read(key: string): Promise<string | null>;
  rename(fromKey: string, toKey: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface ChecksummedBackupEnvelope {
  schemaVersion: number;
  createdAtIso: string;
  payloadJson: string;
  sha256: string;
}

export class AtomicStorageAdapter {
  private readonly store: SubsystemStore;
  private readonly driver: AtomicKeyValueDriver;
  private currentSchemaVersion = 0;

  constructor(options: {
    driver: AtomicKeyValueDriver;
    store?: SubsystemStore;
  }) {
    this.driver = options.driver;
    this.store = options.store ?? studioSubsystemStore;
  }

  init(initialSchemaVersion = CURRENT_STORAGE_SCHEMA_VERSION): void {
    this.currentSchemaVersion = initialSchemaVersion;
    const isFallback = this.driver.kind === 'indexeddb_fallback';
    this.store.update('storage', {
      state: isFallback ? 'DEGRADED' : 'READY',
      mode: this.driver.kind,
      reason: isFallback
        ? 'SQLite/OPFS unavailable; running explicitly on IndexedDB fallback with checksummed commits.'
        : `Atomic storage ready (${this.driver.kind}, schema v${this.currentSchemaVersion}).`,
      error: null,
      meta: {
        backend: this.driver.kind,
        schemaVersion: this.currentSchemaVersion,
        migrationsAvailable: STORAGE_MIGRATIONS.length
      }
    });
  }

  /**
   * Write to a `.tmp.<nonce>` key first, verify read-back digest, then atomically rename.
   * On any failure, removes the temp key and preserves the previous committed record intact!
   */
  async commitAtomic(targetKey: string, value: unknown): Promise<ChecksummedBackupEnvelope> {
    const payloadJson = JSON.stringify(value);
    const bytes = new TextEncoder().encode(payloadJson);
    const digest = await sha256Hex(bytes);

    const envelope: ChecksummedBackupEnvelope = {
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
      createdAtIso: new Date().toISOString(),
      payloadJson,
      sha256: digest
    };
    const serialized = JSON.stringify(envelope);
    const tmpKey = `${targetKey}.tmp.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;

    try {
      await this.driver.write(tmpKey, serialized);
      const verifyRaw = await this.driver.read(tmpKey);
      if (verifyRaw !== serialized) {
        throw new Error(`Atomic write verification mismatch for "${targetKey}".`);
      }
      await this.driver.rename(tmpKey, targetKey);
      return envelope;
    } catch (err) {
      await this.driver.remove(tmpKey);
      const msg = err instanceof Error ? err.message : String(err);
      this.store.update('storage', {
        state: 'ERROR',
        reason: `Atomic save failed for "${targetKey}": ${msg}`,
        error: {
          code: 'ATOMIC_COMMIT_FAILED',
          message: msg,
          retryable: true,
          hint: 'Previous committed snapshot was preserved untouched.'
        }
      });
      throw err instanceof Error ? err : new Error(msg);
    }
  }

  async readVerified<T>(targetKey: string): Promise<{ ok: true; data: T; schemaVersion: number } | { ok: false; reason: string; code: 'NOT_FOUND' | 'CORRUPT_JSON' | 'CHECKSUM_MISMATCH' | 'UNSUPPORTED_SCHEMA' }> {
    const raw = await this.driver.read(targetKey);
    if (raw === null) {
      return { ok: false, code: 'NOT_FOUND', reason: `No record stored for "${targetKey}".` };
    }

    let envelope: Partial<ChecksummedBackupEnvelope>;
    try {
      envelope = JSON.parse(raw) as Partial<ChecksummedBackupEnvelope>;
    } catch {
      return { ok: false, code: 'CORRUPT_JSON', reason: `Corrupt JSON envelope at "${targetKey}".` };
    }

    if (
      typeof envelope.payloadJson !== 'string' ||
      typeof envelope.sha256 !== 'string' ||
      typeof envelope.schemaVersion !== 'number'
    ) {
      return { ok: false, code: 'CORRUPT_JSON', reason: `Incomplete backup envelope at "${targetKey}".` };
    }

    if (envelope.schemaVersion > CURRENT_STORAGE_SCHEMA_VERSION) {
      return {
        ok: false,
        code: 'UNSUPPORTED_SCHEMA',
        reason: `Backup schema v${envelope.schemaVersion} is newer than supported v${CURRENT_STORAGE_SCHEMA_VERSION}.`
      };
    }

    const bytes = new TextEncoder().encode(envelope.payloadJson);
    const check = await verifySha256(bytes, envelope.sha256);
    if (!check.ok) {
      this.store.update('storage', {
        state: 'ERROR',
        reason: `Storage corruption detected at "${targetKey}".`,
        error: {
          code: 'CHECKSUM_MISMATCH',
          message: check.error || 'SHA-256 verification failed on stored record.',
          retryable: true,
          hint: 'Restore from a verified backup file.'
        }
      });
      return {
        ok: false,
        code: 'CHECKSUM_MISMATCH',
        reason: check.error || 'Stored checksum mismatch.'
      };
    }

    try {
      const data = JSON.parse(envelope.payloadJson) as T;
      return { ok: true, data, schemaVersion: envelope.schemaVersion };
    } catch {
      return { ok: false, code: 'CORRUPT_JSON', reason: `Corrupt payload JSON inside "${targetKey}".` };
    }
  }
}

export function createInMemoryAtomicDriver(
  kind: StorageBackendKind = 'memory_test',
  options: { failWriteContains?: string } = {}
): AtomicKeyValueDriver & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    kind,
    async write(key: string, data: string) {
      if (options.failWriteContains && key.includes(options.failWriteContains)) {
        throw new Error('Simulated torn write I/O error');
      }
      map.set(key, data);
    },
    async read(key: string) {
      return map.get(key) ?? null;
    },
    async rename(fromKey: string, toKey: string) {
      const val = map.get(fromKey);
      if (val === undefined) throw new Error(`Missing temp key "${fromKey}"`);
      map.set(toKey, val);
      map.delete(fromKey);
    },
    async remove(key: string) {
      map.delete(key);
    },
    dump() {
      return Object.fromEntries(map.entries());
    }
  };
}

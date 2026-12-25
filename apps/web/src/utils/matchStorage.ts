import { GameHistoryItem } from '../types/chess';
import {
  StorageWriteResult,
  broadcastCrossTabUpdate,
  isQuotaExceededError,
  reportStorageIssue
} from './asyncStorage';

const DB_NAME = 'gm_studio_db';
const DB_VERSION = 2;
const STORE_NAME = 'studio_data';
const GAMES_STORE_NAME = 'games';
const MATCHES_KEY = 'matches_v1';
export const LEGACY_MATCHES_LOCALSTORAGE_KEY = 'gm_chess_matches';
export const CORRUPT_MATCHES_BACKUP_KEY = 'gm_chess_matches_corrupt_backup_v1';

export interface MatchQueryOptions {
  page?: number;
  pageSize?: number;
  search?: string;
  variant?: string;
}

export interface MatchQueryPageResult {
  items: GameHistoryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function openStudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(GAMES_STORE_NAME)) {
        const gamesStore = db.createObjectStore(GAMES_STORE_NAME, { keyPath: 'id' });
        gamesStore.createIndex('date', 'date', { unique: false });
        gamesStore.createIndex('opponentName', 'opponentName', { unique: false });
        gamesStore.createIndex('variant', 'variant', { unique: false });
        gamesStore.createIndex('result', 'result', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readIdbGames(db: IDBDatabase): Promise<GameHistoryItem[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(GAMES_STORE_NAME, 'readonly');
    const store = tx.objectStore(GAMES_STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const rows = Array.isArray(req.result) ? (req.result as GameHistoryItem[]) : [];
      // Newest first by date, then id.
      rows.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.id || '').localeCompare(a.id || ''));
      resolve(rows);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read IndexedDB games store'));
  });
}

function readLegacyIdbArray(db: IDBDatabase): Promise<GameHistoryItem[] | null> {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      resolve(null);
      return;
    }
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(MATCHES_KEY);
    req.onsuccess = () => {
      const res = req.result;
      resolve(Array.isArray(res) ? (res as GameHistoryItem[]) : null);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read legacy IndexedDB matches'));
  });
}

function writeIdbMatchesAtomic(db: IDBDatabase, matches: GameHistoryItem[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([GAMES_STORE_NAME, STORE_NAME], 'readwrite');
    const gamesStore = tx.objectStore(GAMES_STORE_NAME);
    gamesStore.clear();
    for (const game of matches) {
      if (game && typeof game.id === 'string' && game.id.trim().length > 0) {
        gamesStore.put(game);
      }
    }
    // Keep v1 mirror updated for safe rollback compatibility.
    tx.objectStore(STORE_NAME).put(matches, MATCHES_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to commit IndexedDB matches transaction'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB matches transaction aborted'));
  });
}

function deleteIdbMatches(db: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([GAMES_STORE_NAME, STORE_NAME], 'readwrite');
    tx.objectStore(GAMES_STORE_NAME).clear();
    tx.objectStore(STORE_NAME).delete(MATCHES_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear IndexedDB matches'));
  });
}

export function readLegacyMatchesSync(fallback: GameHistoryItem[]): GameHistoryItem[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(LEGACY_MATCHES_LOCALSTORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as GameHistoryItem[]) : fallback;
  } catch (err) {
    if (raw) {
      try {
        localStorage.setItem(CORRUPT_MATCHES_BACKUP_KEY, raw);
      } catch (backupErr) {
        reportStorageIssue({
          key: CORRUPT_MATCHES_BACKUP_KEY,
          quotaExceeded: isQuotaExceededError(backupErr),
          message: `Failed to preserve corrupt match backup: ${backupErr instanceof Error ? backupErr.message : String(backupErr)}`
        });
      }
    }
    reportStorageIssue({
      key: LEGACY_MATCHES_LOCALSTORAGE_KEY,
      quotaExceeded: false,
      message: `Legacy match history was corrupt and backed up: ${err instanceof Error ? err.message : String(err)}`
    });
    return fallback;
  }
}

export function paginateAndFilterMatches(
  matches: GameHistoryItem[],
  options: MatchQueryOptions = {}
): MatchQueryPageResult {
  const pageSize = Math.max(1, Math.min(200, Math.floor(options.pageSize ?? 25)));
  const search = (options.search ?? '').trim().toLowerCase();
  const variantFilter = (options.variant ?? '').trim().toLowerCase();

  const filtered = matches.filter(game => {
    if (variantFilter && variantFilter !== 'all' && (game.variant || '').toLowerCase() !== variantFilter) {
      return false;
    }
    if (!search) return true;
    const hay = `${game.opponentName || ''} ${game.date || ''} ${game.variant || ''} ${game.timeControl || ''} ${game.result || ''}`.toLowerCase();
    return hay.includes(search);
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Math.floor(options.page ?? 1)));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages
  };
}

export async function queryMatchesPage(
  fallback: GameHistoryItem[],
  options: MatchQueryOptions = {}
): Promise<MatchQueryPageResult> {
  const all = await loadMatchesFromStorage(fallback);
  return paginateAndFilterMatches(all, options);
}

export async function loadMatchesFromStorage(fallback: GameHistoryItem[]): Promise<GameHistoryItem[]> {
  const legacy = readLegacyMatchesSync([]);
  try {
    const db = await openStudioDb();
    try {
      const indexedGames = await readIdbGames(db);
      const legacyIdbList = indexedGames.length === 0 ? await readLegacyIdbArray(db) : null;
      const baseList = indexedGames.length > 0 ? indexedGames : (legacyIdbList ?? []);

      if (baseList.length > 0) {
        let merged = baseList;
        if (legacy.length > 0) {
          const seen = new Set(baseList.map(g => g.id));
          merged = [...baseList, ...legacy.filter(g => !seen.has(g.id))];
        }
        if (indexedGames.length === 0 || merged.length > baseList.length) {
          await writeIdbMatchesAtomic(db, merged);
        }
        if (legacy.length > 0) {
          try {
            localStorage.removeItem(LEGACY_MATCHES_LOCALSTORAGE_KEY);
          } catch (rmErr) {
            reportStorageIssue({
              key: LEGACY_MATCHES_LOCALSTORAGE_KEY,
              quotaExceeded: false,
              message: `Could not clear migrated legacy matches key: ${rmErr instanceof Error ? rmErr.message : String(rmErr)}`
            });
          }
        }
        return merged;
      }

      if (legacy.length > 0) {
        await writeIdbMatchesAtomic(db, legacy);
        try {
          localStorage.removeItem(LEGACY_MATCHES_LOCALSTORAGE_KEY);
        } catch (rmErr) {
          reportStorageIssue({
            key: LEGACY_MATCHES_LOCALSTORAGE_KEY,
            quotaExceeded: false,
            message: `Could not clear migrated legacy matches key: ${rmErr instanceof Error ? rmErr.message : String(rmErr)}`
          });
        }
        return legacy;
      }

      return fallback;
    } finally {
      db.close();
    }
  } catch (err) {
    reportStorageIssue({
      key: MATCHES_KEY,
      quotaExceeded: isQuotaExceededError(err),
      message: `IndexedDB match read failed; using available local cache: ${err instanceof Error ? err.message : String(err)}`
    });
    return legacy.length > 0 ? legacy : fallback;
  }
}

export async function saveMatchesToStorage(matches: GameHistoryItem[]): Promise<StorageWriteResult> {
  try {
    const db = await openStudioDb();
    try {
      await writeIdbMatchesAtomic(db, matches);
      try {
        localStorage.removeItem(LEGACY_MATCHES_LOCALSTORAGE_KEY);
      } catch (rmErr) {
        reportStorageIssue({
          key: LEGACY_MATCHES_LOCALSTORAGE_KEY,
          quotaExceeded: false,
          message: `Could not remove legacy matches key after IndexedDB commit: ${rmErr instanceof Error ? rmErr.message : String(rmErr)}`
        });
      }
      broadcastCrossTabUpdate('matches');
      return { ok: true, quotaExceeded: false, key: GAMES_STORE_NAME, backend: 'indexedDB' };
    } finally {
      db.close();
    }
  } catch (idbErr) {
    // Fallback to localStorage only if IndexedDB itself is unavailable (restricted webview/private mode).
    try {
      localStorage.setItem(LEGACY_MATCHES_LOCALSTORAGE_KEY, JSON.stringify(matches));
      broadcastCrossTabUpdate('matches');
      return {
        ok: true,
        quotaExceeded: false,
        key: LEGACY_MATCHES_LOCALSTORAGE_KEY,
        backend: 'localStorage'
      };
    } catch (lsErr) {
      const quotaExceeded = isQuotaExceededError(lsErr) || isQuotaExceededError(idbErr);
      const rawMsg =
        lsErr instanceof Error
          ? lsErr.message
          : idbErr instanceof Error
          ? idbErr.message
          : 'Storage write failed';
      const friendly = quotaExceeded
        ? 'Browser storage quota exceeded while saving match history. Export a backup or clear older games.'
        : `Failed to save match history: ${rawMsg}`;
      reportStorageIssue({
        key: LEGACY_MATCHES_LOCALSTORAGE_KEY,
        quotaExceeded,
        message: friendly
      });
      return {
        ok: false,
        quotaExceeded,
        key: LEGACY_MATCHES_LOCALSTORAGE_KEY,
        backend: 'localStorage',
        error: friendly
      };
    }
  }
}

export async function clearMatchesStorage(): Promise<void> {
  try {
    localStorage.removeItem(LEGACY_MATCHES_LOCALSTORAGE_KEY);
  } catch (err) {
    reportStorageIssue({
      key: LEGACY_MATCHES_LOCALSTORAGE_KEY,
      quotaExceeded: false,
      message: `Failed to clear legacy matches key: ${err instanceof Error ? err.message : String(err)}`
    });
  }
  try {
    const db = await openStudioDb();
    try {
      await deleteIdbMatches(db);
    } finally {
      db.close();
    }
  } catch (err) {
    reportStorageIssue({
      key: GAMES_STORE_NAME,
      quotaExceeded: false,
      message: `Failed to clear IndexedDB matches store: ${err instanceof Error ? err.message : String(err)}`
    });
  }
}

import { GameHistoryItem } from '../types/chess';
import {
  StorageWriteResult,
  broadcastCrossTabUpdate,
  isQuotaExceededError,
  reportStorageIssue
} from './asyncStorage';

const DB_NAME = 'gm_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'studio_data';
const MATCHES_KEY = 'matches_v1';
export const LEGACY_MATCHES_LOCALSTORAGE_KEY = 'gm_chess_matches';
export const CORRUPT_MATCHES_BACKUP_KEY = 'gm_chess_matches_corrupt_backup_v1';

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
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readIdbMatches(db: IDBDatabase): Promise<GameHistoryItem[] | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(MATCHES_KEY);
    req.onsuccess = () => {
      const res = req.result;
      resolve(Array.isArray(res) ? (res as GameHistoryItem[]) : null);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read IndexedDB matches'));
  });
}

function writeIdbMatches(db: IDBDatabase, matches: GameHistoryItem[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(matches, MATCHES_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to write IndexedDB matches'));
  });
}

function deleteIdbMatches(db: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(MATCHES_KEY);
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
  } catch {
    if (raw) {
      try {
        localStorage.setItem(CORRUPT_MATCHES_BACKUP_KEY, raw);
      } catch {
        // ignore backup write errors
      }
    }
    return fallback;
  }
}

export async function loadMatchesFromStorage(fallback: GameHistoryItem[]): Promise<GameHistoryItem[]> {
  const legacy = readLegacyMatchesSync([]);
  try {
    const db = await openStudioDb();
    try {
      const idbList = await readIdbMatches(db);
      if (idbList && idbList.length > 0) {
        if (legacy.length > 0) {
          const seen = new Set(idbList.map(g => g.id));
          const merged = [...idbList, ...legacy.filter(g => !seen.has(g.id))];
          if (merged.length > idbList.length) {
            await writeIdbMatches(db, merged);
          }
          try {
            localStorage.removeItem(LEGACY_MATCHES_LOCALSTORAGE_KEY);
          } catch {
            // ignore storage errors
          }
          return merged;
        }
        return idbList;
      }

      if (legacy.length > 0) {
        await writeIdbMatches(db, legacy);
        try {
          localStorage.removeItem(LEGACY_MATCHES_LOCALSTORAGE_KEY);
        } catch {
          // ignore storage errors
        }
        return legacy;
      }

      return fallback;
    } finally {
      db.close();
    }
  } catch {
    return legacy.length > 0 ? legacy : fallback;
  }
}

export async function saveMatchesToStorage(matches: GameHistoryItem[]): Promise<StorageWriteResult> {
  try {
    const db = await openStudioDb();
    try {
      await writeIdbMatches(db, matches);
      try {
        localStorage.removeItem(LEGACY_MATCHES_LOCALSTORAGE_KEY);
      } catch {
        // ignore legacy cleanup errors
      }
      broadcastCrossTabUpdate('matches');
      return { ok: true, quotaExceeded: false, key: MATCHES_KEY, backend: 'indexedDB' };
    } finally {
      db.close();
    }
  } catch (idbErr) {
    // Fallback to localStorage if IndexedDB is unavailable (e.g. restricted webview/private mode)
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
  } catch {
    // ignore storage errors
  }
  try {
    const db = await openStudioDb();
    try {
      await deleteIdbMatches(db);
    } finally {
      db.close();
    }
  } catch {
    // ignore IDB errors
  }
}

export const CLOUD_SYNC_META_KEY = 'gm_firebase_sync_meta_v1';

export interface FirebaseSyncStatusMeta {
  lastSyncedAtMs: number;
  lastError: string | null;
}

export function loadSyncStatusMeta(): FirebaseSyncStatusMeta {
  if (typeof localStorage === 'undefined') {
    return { lastSyncedAtMs: 0, lastError: null };
  }
  try {
    const raw = localStorage.getItem(CLOUD_SYNC_META_KEY);
    if (!raw) return { lastSyncedAtMs: 0, lastError: null };
    const parsed = JSON.parse(raw) as Partial<FirebaseSyncStatusMeta>;
    return {
      lastSyncedAtMs: Number(parsed.lastSyncedAtMs || 0),
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : null
    };
  } catch {
    return { lastSyncedAtMs: 0, lastError: null };
  }
}

export function saveSyncStatusMeta(meta: FirebaseSyncStatusMeta): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CLOUD_SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage quota errors
  }
}

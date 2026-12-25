import { GameHistoryItem, UserProfile } from '../types/chess';

export const CROSS_TAB_CHANNEL_NAME = 'gm_studio_sync_v1';

export type CrossTabSyncTopic = 'profile' | 'matches' | 'studies' | 'active_match';

export interface CrossTabSyncMessage<T = unknown> {
  topic: CrossTabSyncTopic;
  tabId: string;
  updatedAt: number;
  payload?: T;
}

export interface StorageWriteResult {
  ok: boolean;
  quotaExceeded: boolean;
  key: string;
  backend: 'localStorage' | 'indexedDB' | 'memory';
  error?: string;
}

export interface StorageIssueEvent {
  key: string;
  quotaExceeded: boolean;
  message: string;
  timestamp: number;
}

type StorageIssueListener = (issue: StorageIssueEvent) => void;
type CrossTabListener = (msg: CrossTabSyncMessage) => void;

const issueListeners = new Set<StorageIssueListener>();
let lastStorageIssue: StorageIssueEvent | null = null;

const tabId = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function getTabSyncId(): string {
  return tabId;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && /quota/i.test(err);
  }
  const maybe = err as { name?: string; code?: number; message?: string };
  if (
    maybe.name === 'QuotaExceededError' ||
    maybe.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    maybe.code === 22 ||
    maybe.code === 1014
  ) {
    return true;
  }
  return typeof maybe.message === 'string' && /quota/i.test(maybe.message);
}

export function reportStorageIssue(issue: Omit<StorageIssueEvent, 'timestamp'>): StorageIssueEvent {
  const full: StorageIssueEvent = { ...issue, timestamp: Date.now() };
  lastStorageIssue = full;
  for (const listener of issueListeners) {
    try {
      listener(full);
    } catch (err) {
      console.warn('[asyncStorage] Cross-tab listener error:', err);
    }
  }
  return full;
}

export function getLastStorageIssue(): StorageIssueEvent | null {
  return lastStorageIssue;
}

export function clearLastStorageIssue(): void {
  lastStorageIssue = null;
}

export function subscribeStorageIssues(listener: StorageIssueListener): () => void {
  issueListeners.add(listener);
  return () => {
    issueListeners.delete(listener);
  };
}

export function safeLocalStorageGet(key: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch (err) {
    reportStorageIssue({
      key,
      quotaExceeded: false,
      message: `Could not read "${key}" from localStorage: ${err instanceof Error ? err.message : String(err)}`
    });
    return null;
  }
}

export function safeLocalStorageSet(key: string, value: string): StorageWriteResult {
  if (typeof localStorage === 'undefined') {
    return {
      ok: false,
      quotaExceeded: false,
      key,
      backend: 'memory',
      error: 'localStorage is unavailable in this environment.'
    };
  }
  try {
    localStorage.setItem(key, value);
    return { ok: true, quotaExceeded: false, key, backend: 'localStorage' };
  } catch (err) {
    const quotaExceeded = isQuotaExceededError(err);
    const rawMsg = err instanceof Error ? err.message : String(err || 'Storage write failed');
    const friendly = quotaExceeded
      ? `Browser storage quota exceeded while saving "${key}". Export backups or delete old games/studies to free space.`
      : `Could not persist "${key}": ${rawMsg}`;
    reportStorageIssue({
      key,
      quotaExceeded,
      message: friendly
    });
    return {
      ok: false,
      quotaExceeded,
      key,
      backend: 'localStorage',
      error: friendly
    };
  }
}

export function safeLocalStorageRemove(key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch (err) {
    reportStorageIssue({
      key,
      quotaExceeded: false,
      message: `Could not remove "${key}" from localStorage: ${err instanceof Error ? err.message : String(err)}`
    });
  }
}

function resolveBroadcastChannelCtor(): typeof BroadcastChannel | null {
  if (typeof BroadcastChannel !== 'undefined') return BroadcastChannel;
  return null;
}

let sharedChannel: BroadcastChannel | null = null;

function getSharedBroadcastChannel(): BroadcastChannel | null {
  const Ctor = resolveBroadcastChannelCtor();
  if (!Ctor) return null;
  if (!sharedChannel) {
    try {
      sharedChannel = new Ctor(CROSS_TAB_CHANNEL_NAME);
      const maybeUnref = (sharedChannel as unknown as { unref?: () => void }).unref;
      if (typeof maybeUnref === 'function') {
        maybeUnref.call(sharedChannel);
      }
    } catch {
      return null;
    }
  }
  return sharedChannel;
}

export function broadcastCrossTabUpdate<T = unknown>(topic: CrossTabSyncTopic, payload?: T): void {
  const ch = getSharedBroadcastChannel();
  if (!ch) return;
  const msg: CrossTabSyncMessage<T> = {
    topic,
    tabId,
    updatedAt: Date.now(),
    ...(payload !== undefined ? { payload } : {})
  };
  try {
    ch.postMessage(msg);
  } catch (err) {
    console.warn('[asyncStorage] Failed to broadcast cross-tab update:', err);
  }
}

const DEFAULT_KEY_TO_TOPIC: Record<string, CrossTabSyncTopic> = {
  gm_chess_profile: 'profile',
  gm_chess_matches: 'matches',
  gm_studies_v1: 'studies',
  gm_active_match_v1: 'active_match'
};

export function subscribeCrossTabUpdates(
  handler: (msg: CrossTabSyncMessage) => void,
  keyMap: Record<string, CrossTabSyncTopic> = DEFAULT_KEY_TO_TOPIC
): () => void {
  const cleanups: (() => void)[] = [];
  const Ctor = resolveBroadcastChannelCtor();
  if (Ctor) {
    try {
      const listenerChannel = new Ctor(CROSS_TAB_CHANNEL_NAME);
      const onMessage = (ev: MessageEvent) => {
        const data = ev.data as CrossTabSyncMessage | null;
        if (!data || !data.topic || data.tabId === tabId) return;
        handler(data);
      };
      listenerChannel.addEventListener('message', onMessage);
      cleanups.push(() => {
        listenerChannel.removeEventListener('message', onMessage);
        try {
          listenerChannel.close();
        } catch {
          // ignore
        }
      });
    } catch (err) {
      console.warn('[asyncStorage] BroadcastChannel unavailable in this environment:', err);
    }
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key) return;
      const topic = keyMap[ev.key];
      if (!topic) return;
      let parsedPayload: unknown = undefined;
      if (typeof ev.newValue === 'string' && ev.newValue.trim()) {
        try {
          parsedPayload = JSON.parse(ev.newValue);
        } catch {
          parsedPayload = ev.newValue;
        }
      }
      handler({
        topic,
        tabId: 'external-storage-event',
        updatedAt: Date.now(),
        payload: parsedPayload
      });
    };
    window.addEventListener('storage', onStorage);
    cleanups.push(() => window.removeEventListener('storage', onStorage));
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

/** Merge match lists across tabs without losing newer games or analyzed annotations. */
export function reconcileMatchesSnapshot(
  current: GameHistoryItem[],
  incoming: GameHistoryItem[]
): GameHistoryItem[] {
  if (!Array.isArray(incoming) || incoming.length === 0) return current;
  const byId = new Map<string, GameHistoryItem>();
  for (const item of incoming) {
    if (item && item.id) byId.set(item.id, item);
  }
  for (const item of current) {
    if (!item || !item.id) continue;
    const other = byId.get(item.id);
    if (!other) {
      byId.set(item.id, item);
      continue;
    }
    const localAnalyzed = item.analyzedMoves?.length ?? 0;
    const otherAnalyzed = other.analyzedMoves?.length ?? 0;
    byId.set(item.id, localAnalyzed >= otherAnalyzed ? item : other);
  }
  return Array.from(byId.values()).sort((a, b) => b.date.localeCompare(a.date));
}

/** Reconcile profile stats monotonically across tabs while adopting incoming theme/settings changes. */
export function reconcileProfileSnapshot(
  current: UserProfile,
  incoming: UserProfile
): UserProfile {
  if (!incoming || typeof incoming !== 'object' || !incoming.stats || !incoming.ratings) {
    return current;
  }
  const useIncomingPuzzleUncertainty =
    (incoming.stats.puzzlesAttempted || 0) >= (current.stats.puzzlesAttempted || 0);
  return {
    ...incoming,
    ratings: {
      bullet: Math.max(current.ratings.bullet, incoming.ratings.bullet),
      blitz: Math.max(current.ratings.blitz, incoming.ratings.blitz),
      rapid: Math.max(current.ratings.rapid, incoming.ratings.rapid),
      puzzles: useIncomingPuzzleUncertainty ? incoming.ratings.puzzles : current.ratings.puzzles,
      variants: Math.max(current.ratings.variants, incoming.ratings.variants)
    },
    stats: {
      ...incoming.stats,
      gamesPlayed: Math.max(current.stats.gamesPlayed, incoming.stats.gamesPlayed),
      wins: Math.max(current.stats.wins, incoming.stats.wins),
      draws: Math.max(current.stats.draws, incoming.stats.draws),
      losses: Math.max(current.stats.losses, incoming.stats.losses),
      puzzlesAttempted: Math.max(current.stats.puzzlesAttempted, incoming.stats.puzzlesAttempted),
      puzzlesSolved: Math.max(current.stats.puzzlesSolved, incoming.stats.puzzlesSolved),
      highestRating: Math.max(current.stats.highestRating, incoming.stats.highestRating),
      puzzleRd: useIncomingPuzzleUncertainty ? incoming.stats.puzzleRd : current.stats.puzzleRd,
      puzzleVolatility: useIncomingPuzzleUncertainty
        ? incoming.stats.puzzleVolatility
        : current.stats.puzzleVolatility
    }
  };
}

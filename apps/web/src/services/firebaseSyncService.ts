import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { GameHistoryItem, UserProfile, UserSettings } from '../types/chess';
import {
  CloudStudioStateDoc,
  MergeResolutionStrategy,
  StudioProgressSnapshot,
  applyProgressSnapshotToLocalStorage,
  buildFirestoreGameRecordPayload,
  buildFirestoreStudioStatePayload,
  collectLocalProgressSnapshot,
  detectExistingLocalData,
  mergeStudioData,
  toFirestoreSafeGameId
} from '../engine/cloudSyncMerge';
import {
  SrsCard,
  buildFirestoreSrsCardPayload,
  loadSrsCards,
  mergeSrsCardSets,
  saveSrsCards
} from '../engine/spacedRepetition';
import {
  OperationType,
  firebaseDb,
  handleFirestoreError
} from './firebaseClient';

export const CLOUD_SYNC_META_KEY = 'gm_firebase_sync_meta_v1';

export interface FirebaseCloudSnapshot {
  studioState: CloudStudioStateDoc | null;
  games: GameHistoryItem[];
  srsCards: SrsCard[];
  fetchedAtMs: number;
}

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

function isValidFirestoreUid(uid: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(uid);
}

export async function fetchFirebaseCloudSnapshot(uid: string): Promise<FirebaseCloudSnapshot> {
  if (!isValidFirestoreUid(uid)) {
    throw new Error('Invalid Firebase user identifier.');
  }

  const studioPath = `users/${uid}/cloud/studioState`;
  let studioState: CloudStudioStateDoc | null = null;
  try {
    const snap = await getDoc(doc(firebaseDb, 'users', uid, 'cloud', 'studioState'));
    if (snap.exists()) {
      studioState = snap.data() as CloudStudioStateDoc;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, studioPath);
  }

  const gamesPath = `users/${uid}/games`;
  const games: GameHistoryItem[] = [];
  try {
    const q = query(
      collection(firebaseDb, 'users', uid, 'games'),
      where('uid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    snap.forEach(docSnap => {
      const raw = docSnap.data() as GameHistoryItem;
      if (raw && typeof raw.id === 'string') {
        games.push(raw);
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, gamesPath);
  }

  const srsPath = `users/${uid}/srsCards`;
  const srsCards: SrsCard[] = [];
  try {
    const q = query(
      collection(firebaseDb, 'users', uid, 'srsCards'),
      where('uid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    snap.forEach(docSnap => {
      const raw = docSnap.data() as SrsCard;
      if (raw && typeof raw.id === 'string') {
        srsCards.push({
          ...raw,
          drillId: raw.id.startsWith('blunder_') ? raw.id.slice('blunder_'.length) : raw.id
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, srsPath);
  }

  return {
    studioState,
    games,
    srsCards,
    fetchedAtMs: Date.now()
  };
}

export async function pushUserStudioStateToCloud(
  uid: string,
  profile: UserProfile,
  progress?: StudioProgressSnapshot
): Promise<void> {
  if (!isValidFirestoreUid(uid)) return;
  const path = `users/${uid}/cloud/studioState`;
  const payload = buildFirestoreStudioStatePayload(
    uid,
    profile,
    progress ?? collectLocalProgressSnapshot()
  );
  try {
    await setDoc(doc(firebaseDb, 'users', uid, 'cloud', 'studioState'), {
      ...payload,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushGamesBatchToCloud(
  uid: string,
  games: GameHistoryItem[]
): Promise<void> {
  if (!isValidFirestoreUid(uid) || games.length === 0) return;
  const nonSeed = games
    .filter(g => g?.id && !g.id.startsWith('seed-') && !g.id.startsWith('seed_'))
    .slice(0, 60);
  if (nonSeed.length === 0) return;

  const chunkSize = 25;
  for (let i = 0; i < nonSeed.length; i += chunkSize) {
    const chunk = nonSeed.slice(i, i + chunkSize);
    const batch = writeBatch(firebaseDb);
    for (const game of chunk) {
      const safeId = toFirestoreSafeGameId(game.id);
      const ref = doc(firebaseDb, 'users', uid, 'games', safeId);
      const payload = buildFirestoreGameRecordPayload(uid, game);
      batch.set(ref, {
        ...payload,
        updatedAt: serverTimestamp()
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/games`);
    }
  }
}

export async function pushSrsCardsBatchToCloud(
  uid: string,
  cards: SrsCard[]
): Promise<void> {
  if (!isValidFirestoreUid(uid) || cards.length === 0) return;
  const bounded = cards.slice(0, 100);
  const chunkSize = 35;
  for (let i = 0; i < bounded.length; i += chunkSize) {
    const chunk = bounded.slice(i, i + chunkSize);
    const batch = writeBatch(firebaseDb);
    for (const card of chunk) {
      const payload = buildFirestoreSrsCardPayload(uid, card);
      const cardId = String(payload.id);
      const ref = doc(firebaseDb, 'users', uid, 'srsCards', cardId);
      batch.set(ref, {
        ...payload,
        updatedAt: serverTimestamp()
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/srsCards`);
    }
  }
}

export async function syncAllStudioDataWithCloud(params: {
  uid: string;
  googleDisplayName?: string | null;
  googleEmail?: string | null;
  localProfile: UserProfile;
  localMatches: GameHistoryItem[];
  defaultSettings: UserSettings;
  strategy?: MergeResolutionStrategy;
}): Promise<{
  mergedProfile: UserProfile;
  mergedMatches: GameHistoryItem[];
  mergedSrsCards: SrsCard[];
  syncedAtMs: number;
}> {
  const {
    uid,
    googleDisplayName,
    googleEmail,
    localProfile,
    localMatches,
    defaultSettings,
    strategy = 'merge'
  } = params;

  const cloud = await fetchFirebaseCloudSnapshot(uid);
  const localProgress = collectLocalProgressSnapshot();
  const localSrsCards = loadSrsCards();

  const merged = mergeStudioData({
    uid,
    googleDisplayName,
    googleEmail,
    localProfile,
    localMatches,
    localProgress,
    defaultSettings,
    cloudState: cloud.studioState,
    cloudGames: cloud.games,
    strategy
  });

  const mergedSrsCards =
    strategy === 'keep_local'
      ? localSrsCards
      : strategy === 'use_cloud'
      ? cloud.srsCards
      : mergeSrsCardSets(localSrsCards, cloud.srsCards);

  applyProgressSnapshotToLocalStorage(merged.mergedProgress);
  saveSrsCards(mergedSrsCards);

  if (merged.shouldWriteCloudState || strategy === 'keep_local' || !cloud.studioState) {
    await pushUserStudioStateToCloud(uid, merged.mergedProfile, merged.mergedProgress);
  }
  if (merged.gamesToUpload.length > 0) {
    await pushGamesBatchToCloud(uid, merged.gamesToUpload);
  }
  if (mergedSrsCards.length > 0 && strategy !== 'use_cloud') {
    await pushSrsCardsBatchToCloud(uid, mergedSrsCards);
  }

  const syncedAtMs = Date.now();
  saveSyncStatusMeta({ lastSyncedAtMs: syncedAtMs, lastError: null });

  return {
    mergedProfile: merged.mergedProfile,
    mergedMatches: merged.mergedMatches,
    mergedSrsCards,
    syncedAtMs
  };
}

export async function inspectCloudMergeConflict(params: {
  uid: string;
  localProfile: UserProfile;
  localMatches: GameHistoryItem[];
  defaultSettings: UserSettings;
  seedProfile: UserProfile;
}): Promise<{
  needsConflictChoice: boolean;
  localReasons: string[];
  cloudGamesCount: number;
  cloudUsername: string | null;
  cloudSnapshot: FirebaseCloudSnapshot;
}> {
  const cloudSnapshot = await fetchFirebaseCloudSnapshot(params.uid);
  const localCheck = detectExistingLocalData({
    localProfile: params.localProfile,
    localMatches: params.localMatches,
    defaultSettings: params.defaultSettings,
    seedProfile: params.seedProfile
  });
  const hasCloudData = Boolean(cloudSnapshot.studioState) || cloudSnapshot.games.length > 0;
  return {
    needsConflictChoice: localCheck.hasLocalData && hasCloudData,
    localReasons: localCheck.reasons,
    cloudGamesCount: cloudSnapshot.games.length,
    cloudUsername: cloudSnapshot.studioState?.username ?? null,
    cloudSnapshot
  };
}

export async function wipeUserCloudData(uid: string): Promise<void> {
  if (!isValidFirestoreUid(uid)) return;

  try {
    const gamesSnap = await getDocs(
      query(collection(firebaseDb, 'users', uid, 'games'), where('uid', '==', uid), limit(100))
    );
    if (!gamesSnap.empty) {
      const batch = writeBatch(firebaseDb);
      gamesSnap.forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/games`);
  }

  try {
    const cardsSnap = await getDocs(
      query(collection(firebaseDb, 'users', uid, 'srsCards'), where('uid', '==', uid), limit(100))
    );
    if (!cardsSnap.empty) {
      const batch = writeBatch(firebaseDb);
      cardsSnap.forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/srsCards`);
  }

  try {
    await deleteDoc(doc(firebaseDb, 'users', uid, 'cloud', 'studioState'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/cloud/studioState`);
  }
}

import {
  CustomBoardSquare,
  CustomVariantConfig,
  GameHistoryItem,
  UserProfile,
  UserSettings
} from '../types/chess';
import { sanitizeOnlineUsername } from './onlineClassic';
import { ACHIEVEMENTS_KEY } from './achievements';
import { DEFEATED_BOTS_STORAGE_KEY } from './adaptiveBot';
import { DAILY_STREAK_STORAGE_KEY, VISION_BEST_STORAGE_KEY } from './dailyPuzzleStreak';
import { ENDGAME_PROGRESS_KEY } from './endgameDrills';
import { OPENING_PROGRESS_KEY } from './openingRepertoire';
import { COURSES_PROGRESS_KEY } from './courses';

export const CLOUD_MERGED_UID_KEY = 'gm_cloud_merged_uid_v1';
export const CUSTOM_VARIANTS_STORAGE_KEY = 'gm_chess_custom_variants';
export const PUZZLE_RUSH_BEST_STORAGE_KEY = 'chess_puzzle_rush_best_v1';

export type MergeResolutionStrategy = 'merge' | 'keep_local' | 'use_cloud';

export interface FirestoreGridCellEntry {
  row: number;
  col: number;
  type: CustomBoardSquare['type'];
  color: CustomBoardSquare['color'];
  absorbed?: CustomBoardSquare['absorbed'];
}

export interface FirestoreSafeCustomVariant extends Omit<CustomVariantConfig, 'grid'> {
  gridRows: FirestoreGridCellEntry[];
}

export interface StudioProgressSnapshot {
  achievements: Record<string, string>;
  defeatedBots: string[];
  visionBest: number;
  puzzleRushBest: number;
  dailyStreak: number;
  endgameSolvedIds: string[];
  openingRepertoire: Record<string, unknown>;
  coursesProgress: Record<string, unknown>;
  customVariants: FirestoreSafeCustomVariant[];
}

export interface CloudStudioStateDoc {
  uid: string;
  username: string;
  title: string;
  avatarSeed: string;
  ratings: UserProfile['ratings'];
  ratingHistory: UserProfile['ratingHistory'];
  stats: UserProfile['stats'];
  settings: Partial<UserSettings>;
  progress?: Partial<StudioProgressSnapshot>;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface LocalDataDetectionResult {
  hasLocalData: boolean;
  realGamesCount: number;
  hasCustomUsername: boolean;
  hasCustomRatingsOrStats: boolean;
  hasCustomSettings: boolean;
  reasons: string[];
}

export function emptyProgressSnapshot(): StudioProgressSnapshot {
  return {
    achievements: {},
    defeatedBots: [],
    visionBest: 0,
    puzzleRushBest: 0,
    dailyStreak: 0,
    endgameSolvedIds: [],
    openingRepertoire: {},
    coursesProgress: {},
    customVariants: []
  };
}

export function toFirestoreSafeGameId(rawId: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const base = cleaned || `game_${Date.now()}`;
  return base.slice(0, 64);
}

export function toFirestoreSafeCustomVariant(config: CustomVariantConfig): FirestoreSafeCustomVariant {
  const { grid, ...rest } = config;
  const gridRows: FirestoreGridCellEntry[] = [];
  if (Array.isArray(grid)) {
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      if (!Array.isArray(row)) continue;
      for (let c = 0; c < row.length; c++) {
        const cell = row[c];
        if (!cell) continue;
        const entry: FirestoreGridCellEntry = {
          row: r,
          col: c,
          type: cell.type,
          color: cell.color
        };
        if (Array.isArray(cell.absorbed) && cell.absorbed.length > 0) {
          entry.absorbed = [...cell.absorbed];
        }
        gridRows.push(entry);
      }
    }
  }
  return {
    ...rest,
    gridRows
  };
}

export function fromFirestoreSafeCustomVariant(safe: FirestoreSafeCustomVariant): CustomVariantConfig {
  const { gridRows, ...rest } = safe;
  let maxRow = 0;
  let maxCol = 0;
  for (const entry of gridRows || []) {
    if (entry.row > maxRow) maxRow = entry.row;
    if (entry.col > maxCol) maxCol = entry.col;
  }
  const height = Math.max(maxRow + 1, 2);
  const width = Math.max(maxCol + 1, 2);
  const grid: (CustomBoardSquare | null)[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => null)
  );
  for (const entry of gridRows || []) {
    if (entry.row >= 0 && entry.row < height && entry.col >= 0 && entry.col < width) {
      const square: CustomBoardSquare = {
        type: entry.type,
        color: entry.color
      };
      if (Array.isArray(entry.absorbed) && entry.absorbed.length > 0) {
        square.absorbed = [...entry.absorbed];
      }
      grid[entry.row][entry.col] = square;
    }
  }
  // Trim trailing empty rows/cols only when square bounds came purely from row/col indices
  const actualRows = Math.max(2, maxRow + 1);
  const actualCols = Math.max(2, maxCol + 1);
  return {
    ...rest,
    grid: grid.slice(0, actualRows).map(r => r.slice(0, actualCols))
  };
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function collectLocalProgressSnapshot(): StudioProgressSnapshot {
  const base = emptyProgressSnapshot();
  if (typeof localStorage === 'undefined') return base;

  const achievements = safeReadJson<Record<string, string>>(ACHIEVEMENTS_KEY, {});
  const defeatedBots = safeReadJson<string[]>(DEFEATED_BOTS_STORAGE_KEY, []);
  const visionBest = Number(localStorage.getItem(VISION_BEST_STORAGE_KEY) || 0) || 0;
  const puzzleRushBest = Number(localStorage.getItem(PUZZLE_RUSH_BEST_STORAGE_KEY) || 0) || 0;
  const dailyStreakRaw = safeReadJson<{ currentStreak?: number } | number>(DAILY_STREAK_STORAGE_KEY, 0);
  const dailyStreak =
    typeof dailyStreakRaw === 'number'
      ? dailyStreakRaw
      : Number(dailyStreakRaw?.currentStreak || 0) || 0;
  const endgameRaw = safeReadJson<{ solvedIds?: string[] } | string[]>(ENDGAME_PROGRESS_KEY, []);
  const endgameSolvedIds = Array.isArray(endgameRaw)
    ? endgameRaw
    : Array.isArray(endgameRaw?.solvedIds)
    ? endgameRaw.solvedIds
    : [];
  const openingRepertoire = safeReadJson<Record<string, unknown>>(OPENING_PROGRESS_KEY, {});
  const coursesProgress = safeReadJson<Record<string, unknown>>(COURSES_PROGRESS_KEY, {});
  const rawVariants = safeReadJson<(CustomVariantConfig | FirestoreSafeCustomVariant)[]>(
    CUSTOM_VARIANTS_STORAGE_KEY,
    []
  );
  const customVariants = Array.isArray(rawVariants)
    ? rawVariants.map(v =>
        'gridRows' in v
          ? (v as FirestoreSafeCustomVariant)
          : toFirestoreSafeCustomVariant(v as CustomVariantConfig)
      )
    : [];

  return {
    achievements: achievements && typeof achievements === 'object' ? achievements : {},
    defeatedBots: Array.isArray(defeatedBots) ? defeatedBots : [],
    visionBest,
    puzzleRushBest,
    dailyStreak,
    endgameSolvedIds,
    openingRepertoire: openingRepertoire && typeof openingRepertoire === 'object' ? openingRepertoire : {},
    coursesProgress: coursesProgress && typeof coursesProgress === 'object' ? coursesProgress : {},
    customVariants
  };
}

export function applyProgressSnapshotToLocalStorage(progress: StudioProgressSnapshot): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(progress.achievements || {}));
    localStorage.setItem(DEFEATED_BOTS_STORAGE_KEY, JSON.stringify(progress.defeatedBots || []));
    localStorage.setItem(VISION_BEST_STORAGE_KEY, String(progress.visionBest || 0));
    localStorage.setItem(PUZZLE_RUSH_BEST_STORAGE_KEY, String(progress.puzzleRushBest || 0));
    if (progress.openingRepertoire && Object.keys(progress.openingRepertoire).length > 0) {
      localStorage.setItem(OPENING_PROGRESS_KEY, JSON.stringify(progress.openingRepertoire));
    }
    if (progress.coursesProgress && Object.keys(progress.coursesProgress).length > 0) {
      localStorage.setItem(COURSES_PROGRESS_KEY, JSON.stringify(progress.coursesProgress));
    }
    if (Array.isArray(progress.customVariants) && progress.customVariants.length > 0) {
      const converted = progress.customVariants.map(v =>
        'gridRows' in v ? fromFirestoreSafeCustomVariant(v) : (v as CustomVariantConfig)
      );
      localStorage.setItem(CUSTOM_VARIANTS_STORAGE_KEY, JSON.stringify(converted));
    }
  } catch (err) {
    console.warn('[cloudSyncMerge] Could not persist restored progress snapshot:', err);
  }
}

function isSeedGameId(id: string): boolean {
  return id.startsWith('seed-') || id.startsWith('seed_');
}

export function detectExistingLocalData(params: {
  localProfile: UserProfile;
  localMatches: GameHistoryItem[];
  defaultSettings: UserSettings;
  seedProfile: UserProfile;
}): LocalDataDetectionResult {
  const { localProfile, localMatches, defaultSettings, seedProfile } = params;
  const realGamesCount = localMatches.filter(m => !isSeedGameId(m.id)).length;
  const hasCustomUsername =
    Boolean(localProfile.username) && localProfile.username !== seedProfile.username;
  const hasCustomRatingsOrStats =
    localProfile.stats.gamesPlayed !== seedProfile.stats.gamesPlayed ||
    localProfile.stats.puzzlesSolved !== seedProfile.stats.puzzlesSolved ||
    localProfile.ratings.rapid !== seedProfile.ratings.rapid ||
    localProfile.ratings.blitz !== seedProfile.ratings.blitz ||
    localProfile.ratings.bullet !== seedProfile.ratings.bullet;
  const hasCustomSettings =
    localProfile.settings.appTheme !== defaultSettings.appTheme ||
    localProfile.settings.colorMode !== defaultSettings.colorMode ||
    localProfile.settings.boardTheme !== defaultSettings.boardTheme ||
    localProfile.settings.pieceSet !== defaultSettings.pieceSet;

  const reasons: string[] = [];
  if (realGamesCount > 0) reasons.push(`${realGamesCount} locally played game(s)`);
  if (hasCustomUsername) reasons.push(`custom handle "${localProfile.username}"`);
  if (hasCustomRatingsOrStats) reasons.push('updated local ratings & stats');
  if (hasCustomSettings) reasons.push('customized studio appearance & preferences');

  return {
    hasLocalData: reasons.length > 0,
    realGamesCount,
    hasCustomUsername,
    hasCustomRatingsOrStats,
    hasCustomSettings,
    reasons
  };
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function mergeRatingHistorySeries(
  a: { date: string; elo: number }[] = [],
  b: { date: string; elo: number }[] = []
): { date: string; elo: number }[] {
  const byDate = new Map<string, number>();
  for (const item of [...a, ...b]) {
    if (!item || typeof item.date !== 'string' || typeof item.elo !== 'number') continue;
    byDate.set(item.date, item.elo);
  }
  return Array.from(byDate.entries())
    .sort(([d1], [d2]) => d1.localeCompare(d2))
    .slice(-365)
    .map(([date, elo]) => ({ date, elo }));
}

function mergeProgressSnapshots(
  local: StudioProgressSnapshot,
  cloud?: Partial<StudioProgressSnapshot> | null
): StudioProgressSnapshot {
  const c = cloud || {};
  const achievements: Record<string, string> = { ...(local.achievements || {}) };
  for (const [k, v] of Object.entries(c.achievements || {})) {
    if (!achievements[k] || (v && v < achievements[k])) {
      achievements[k] = v;
    }
  }
  const defeatedBots = Array.from(
    new Set([...(local.defeatedBots || []), ...(c.defeatedBots || [])])
  );
  const endgameSolvedIds = Array.from(
    new Set([...(local.endgameSolvedIds || []), ...(c.endgameSolvedIds || [])])
  );
  const variantsById = new Map<string, FirestoreSafeCustomVariant>();
  for (const v of [...(c.customVariants || []), ...(local.customVariants || [])]) {
    if (v?.id) variantsById.set(v.id, v);
  }
  return {
    achievements,
    defeatedBots,
    visionBest: Math.max(local.visionBest || 0, c.visionBest || 0),
    puzzleRushBest: Math.max(local.puzzleRushBest || 0, c.puzzleRushBest || 0),
    dailyStreak: Math.max(local.dailyStreak || 0, c.dailyStreak || 0),
    endgameSolvedIds,
    openingRepertoire: { ...(c.openingRepertoire || {}), ...(local.openingRepertoire || {}) },
    coursesProgress: { ...(c.coursesProgress || {}), ...(local.coursesProgress || {}) },
    customVariants: Array.from(variantsById.values())
  };
}

function mergeGamesList(
  localGames: GameHistoryItem[],
  cloudGames: GameHistoryItem[]
): { mergedMatches: GameHistoryItem[]; gamesToUpload: GameHistoryItem[] } {
  const bySafeId = new Map<string, GameHistoryItem>();
  const cloudBySafeId = new Map<string, GameHistoryItem>();

  for (const g of cloudGames) {
    const safeId = toFirestoreSafeGameId(g.id);
    const normalized = { ...g, id: safeId };
    cloudBySafeId.set(safeId, normalized);
    bySafeId.set(safeId, normalized);
  }

  const gamesToUpload: GameHistoryItem[] = [];
  for (const g of localGames) {
    if (isSeedGameId(g.id)) continue;
    const safeId = toFirestoreSafeGameId(g.id);
    const normalized: GameHistoryItem = { ...g, id: safeId };
    const existingCloud = cloudBySafeId.get(safeId);
    if (!existingCloud) {
      bySafeId.set(safeId, normalized);
      gamesToUpload.push(normalized);
    } else {
      const localAnalysisLen = normalized.analyzedMoves?.length || 0;
      const cloudAnalysisLen = existingCloud.analyzedMoves?.length || 0;
      if (localAnalysisLen > cloudAnalysisLen) {
        bySafeId.set(safeId, normalized);
        gamesToUpload.push(normalized);
      }
    }
  }

  const mergedMatches = Array.from(bySafeId.values()).sort((a, b) =>
    (b.date || '').localeCompare(a.date || '')
  );
  return { mergedMatches, gamesToUpload };
}

function isLocalProfileUnmodifiedSeed(
  localProfile: UserProfile,
  localMatches: GameHistoryItem[],
  localProgress: StudioProgressSnapshot
): boolean {
  const realLocalGames = localMatches.filter(m => !isSeedGameId(m.id));
  if (realLocalGames.length > 0) return false;
  if (
    localProgress.visionBest > 0 ||
    localProgress.puzzleRushBest > 0 ||
    localProgress.defeatedBots.length > 0 ||
    Object.keys(localProgress.achievements).length > 0 ||
    localProgress.customVariants.length > 0
  ) {
    return false;
  }
  return (
    localProfile.id === 'local-user' ||
    localProfile.id === 'user-gm-1' ||
    localProfile.username === 'GrandmasterPilot'
  );
}

export function mergeStudioData(params: {
  uid: string;
  googleDisplayName?: string | null;
  googleEmail?: string | null;
  localProfile: UserProfile;
  localMatches: GameHistoryItem[];
  localProgress: StudioProgressSnapshot;
  defaultSettings: UserSettings;
  cloudState: CloudStudioStateDoc | null;
  cloudGames: GameHistoryItem[];
  alreadyMergedOnDevice?: boolean;
  strategy?: MergeResolutionStrategy;
}): {
  mergedProfile: UserProfile;
  mergedMatches: GameHistoryItem[];
  mergedProgress: StudioProgressSnapshot;
  shouldWriteCloudState: boolean;
  gamesToUpload: GameHistoryItem[];
} {
  const {
    uid,
    googleDisplayName,
    googleEmail,
    localProfile,
    localMatches,
    localProgress,
    defaultSettings,
    cloudState,
    cloudGames,
    strategy = 'merge'
  } = params;

  const fallbackHandle = sanitizeOnlineUsername(
    googleDisplayName || (googleEmail ? googleEmail.split('@')[0] : '') || localProfile.username,
    'GMPlayer'
  );

  // Explicit 'keep_local'
  if (strategy === 'keep_local') {
    const gamesToUpload = localMatches
      .filter(m => !isSeedGameId(m.id))
      .map(m => ({ ...m, id: toFirestoreSafeGameId(m.id) }));
    return {
      mergedProfile: {
        ...localProfile,
        id: uid,
        username: sanitizeOnlineUsername(localProfile.username, fallbackHandle),
        settings: { ...defaultSettings, ...localProfile.settings }
      },
      mergedMatches: gamesToUpload.length > 0 ? gamesToUpload : cloudGames,
      mergedProgress: localProgress,
      shouldWriteCloudState: true,
      gamesToUpload
    };
  }

  // First sign-in with no cloud document yet
  if (!cloudState) {
    const gamesToUpload = localMatches
      .filter(m => !isSeedGameId(m.id))
      .map(m => ({ ...m, id: toFirestoreSafeGameId(m.id) }));
    const mergedMatches = gamesToUpload.length > 0 ? gamesToUpload : [];
    const username =
      localProfile.username === 'GrandmasterPilot' && googleDisplayName
        ? sanitizeOnlineUsername(googleDisplayName, 'GMPlayer')
        : sanitizeOnlineUsername(localProfile.username, fallbackHandle);

    return {
      mergedProfile: {
        ...localProfile,
        id: uid,
        username,
        settings: { ...defaultSettings, ...localProfile.settings }
      },
      mergedMatches,
      mergedProgress: localProgress,
      shouldWriteCloudState: true,
      gamesToUpload
    };
  }

  // Returning device with unmodified local seed OR explicit 'use_cloud'
  if (
    strategy === 'use_cloud' ||
    isLocalProfileUnmodifiedSeed(localProfile, localMatches, localProgress)
  ) {
    const adoptedProfile: UserProfile = {
      id: uid,
      username: sanitizeOnlineUsername(cloudState.username, fallbackHandle),
      title: cloudState.title ?? '',
      avatarSeed: cloudState.avatarSeed || 'n',
      ratings: { ...localProfile.ratings, ...cloudState.ratings },
      ratingHistory: {
        bullet: cloudState.ratingHistory?.bullet || [],
        blitz: cloudState.ratingHistory?.blitz || [],
        rapid: cloudState.ratingHistory?.rapid || [],
        puzzles: cloudState.ratingHistory?.puzzles || [],
        variants: cloudState.ratingHistory?.variants || []
      },
      stats: { ...localProfile.stats, ...cloudState.stats },
      settings: { ...defaultSettings, ...cloudState.settings }
    };
    const mergedProgress = mergeProgressSnapshots(emptyProgressSnapshot(), cloudState.progress);
    return {
      mergedProfile: adoptedProfile,
      mergedMatches: [...cloudGames],
      mergedProgress,
      shouldWriteCloudState: false,
      gamesToUpload: []
    };
  }

  // Bi-directional conflict merge
  const mergedRatings: UserProfile['ratings'] = {
    bullet: Math.max(localProfile.ratings.bullet, cloudState.ratings.bullet),
    blitz: Math.max(localProfile.ratings.blitz, cloudState.ratings.blitz),
    rapid: Math.max(localProfile.ratings.rapid, cloudState.ratings.rapid),
    puzzles: Math.max(localProfile.ratings.puzzles, cloudState.ratings.puzzles),
    variants: Math.max(localProfile.ratings.variants, cloudState.ratings.variants)
  };
  const mergedHighest = Math.max(
    localProfile.stats.highestRating,
    cloudState.stats.highestRating,
    mergedRatings.bullet,
    mergedRatings.blitz,
    mergedRatings.rapid,
    mergedRatings.puzzles,
    mergedRatings.variants
  );
  const pickGlickoUncertainty = (
    local: UserProfile['stats'],
    cloud: UserProfile['stats']
  ): { puzzleRd?: number; puzzleVolatility?: number } => {
    const localAttempted = local.puzzlesAttempted || 0;
    const cloudAttempted = cloud.puzzlesAttempted || 0;
    const source =
      cloudAttempted > localAttempted
        ? cloud
        : localAttempted > cloudAttempted
        ? local
        : typeof local.puzzleRd === 'number' && typeof cloud.puzzleRd === 'number'
        ? local.puzzleRd <= cloud.puzzleRd
          ? local
          : cloud
        : typeof local.puzzleRd === 'number'
        ? local
        : cloud;
    const out: { puzzleRd?: number; puzzleVolatility?: number } = {};
    if (typeof source.puzzleRd === 'number' && Number.isFinite(source.puzzleRd)) {
      out.puzzleRd = Math.max(45, Math.min(350, source.puzzleRd));
    }
    if (typeof source.puzzleVolatility === 'number' && Number.isFinite(source.puzzleVolatility)) {
      out.puzzleVolatility = Math.max(0.01, Math.min(0.12, source.puzzleVolatility));
    }
    return out;
  };

  const mergedStats: UserProfile['stats'] = {
    gamesPlayed: Math.max(localProfile.stats.gamesPlayed, cloudState.stats.gamesPlayed),
    wins: Math.max(localProfile.stats.wins, cloudState.stats.wins),
    draws: Math.max(localProfile.stats.draws, cloudState.stats.draws),
    losses: Math.max(localProfile.stats.losses, cloudState.stats.losses),
    puzzlesSolved: Math.max(localProfile.stats.puzzlesSolved, cloudState.stats.puzzlesSolved),
    puzzlesAttempted: Math.max(localProfile.stats.puzzlesAttempted, cloudState.stats.puzzlesAttempted),
    highestRating: mergedHighest,
    currentStreak: Math.max(localProfile.stats.currentStreak, cloudState.stats.currentStreak),
    ...pickGlickoUncertainty(localProfile.stats, cloudState.stats)
  };

  const mergedProfile: UserProfile = {
    id: uid,
    username: sanitizeOnlineUsername(
      localProfile.username !== 'GrandmasterPilot' ? localProfile.username : cloudState.username,
      fallbackHandle
    ),
    title: cloudState.title || localProfile.title || '',
    avatarSeed: cloudState.avatarSeed || localProfile.avatarSeed || 'n',
    ratings: mergedRatings,
    ratingHistory: {
      bullet: mergeRatingHistorySeries(cloudState.ratingHistory?.bullet, localProfile.ratingHistory.bullet),
      blitz: mergeRatingHistorySeries(cloudState.ratingHistory?.blitz, localProfile.ratingHistory.blitz),
      rapid: mergeRatingHistorySeries(cloudState.ratingHistory?.rapid, localProfile.ratingHistory.rapid),
      puzzles: mergeRatingHistorySeries(cloudState.ratingHistory?.puzzles, localProfile.ratingHistory.puzzles),
      variants: mergeRatingHistorySeries(cloudState.ratingHistory?.variants, localProfile.ratingHistory.variants)
    },
    stats: mergedStats,
    settings: { ...defaultSettings, ...cloudState.settings, ...localProfile.settings }
  };

  const mergedProgress = mergeProgressSnapshots(localProgress, cloudState.progress);
  const { mergedMatches, gamesToUpload } = mergeGamesList(localMatches, cloudGames);

  return {
    mergedProfile,
    mergedMatches,
    mergedProgress,
    shouldWriteCloudState: true,
    gamesToUpload
  };
}

export function buildFirestoreStudioStatePayload(
  uid: string,
  profile: UserProfile,
  progress: StudioProgressSnapshot
): Record<string, unknown> {
  const settingsEntries = Object.entries(stripUndefined(profile.settings || {})).slice(0, 45);
  const cappedSettings: Record<string, unknown> = {};
  for (const [k, v] of settingsEntries) {
    cappedSettings[k] = v;
  }

  const progressEntries = Object.entries(stripUndefined(progress || emptyProgressSnapshot())).slice(0, 30);
  const cappedProgress: Record<string, unknown> = {};
  for (const [k, v] of progressEntries) {
    cappedProgress[k] = v;
  }

  return stripUndefined({
    uid,
    username: sanitizeOnlineUsername(profile.username, 'GMPlayer'),
    title: String(profile.title || '').slice(0, 8),
    avatarSeed: String(profile.avatarSeed || 'n').slice(0, 16),
    ratings: { ...profile.ratings },
    ratingHistory: {
      bullet: (profile.ratingHistory?.bullet || []).slice(-365),
      blitz: (profile.ratingHistory?.blitz || []).slice(-365),
      rapid: (profile.ratingHistory?.rapid || []).slice(-365),
      puzzles: (profile.ratingHistory?.puzzles || []).slice(-365),
      variants: (profile.ratingHistory?.variants || []).slice(-365)
    },
    stats: { ...profile.stats },
    settings: cappedSettings,
    progress: cappedProgress
  });
}

const FIRESTORE_ALLOWED_REASONS = new Set([
  'checkmate',
  'resignation',
  'timeout',
  'stalemate',
  'repetition',
  'variant_goal',
  'abandoned'
]);

export function normalizeFirestoreGameReason(
  rawReason?: string,
  result?: string
): 'checkmate' | 'resignation' | 'timeout' | 'stalemate' | 'repetition' | 'variant_goal' | 'abandoned' {
  const lower = String(rawReason || '').trim().toLowerCase();
  if (FIRESTORE_ALLOWED_REASONS.has(lower)) {
    return lower as
      | 'checkmate'
      | 'resignation'
      | 'timeout'
      | 'stalemate'
      | 'repetition'
      | 'variant_goal'
      | 'abandoned';
  }
  if (/threefold|repetition/.test(lower)) return 'repetition';
  if (/time|flag/.test(lower)) return 'timeout';
  if (/resign/.test(lower)) return 'resignation';
  if (/abandon/.test(lower)) return 'abandoned';
  if (/stalemate|insufficient|fifty|50-move|agreement|draw/.test(lower) || result === '1/2-1/2') {
    return 'stalemate';
  }
  if (/three checks|center hill|atomic|antichess|variant|captured|king of the hill|losing/.test(lower)) {
    return 'variant_goal';
  }
  if (/checkmate|mate/.test(lower)) return 'checkmate';
  return result === '*' ? 'abandoned' : 'checkmate';
}

export function buildFirestoreGameRecordPayload(
  uid: string,
  game: GameHistoryItem
): Record<string, unknown> {
  const safeId = toFirestoreSafeGameId(game.id);
  const payload: Record<string, unknown> = {
    uid,
    id: safeId,
    date: String(game.date || new Date().toISOString().split('T')[0]).slice(0, 32),
    variant: String(game.variant || 'standard').slice(0, 40),
    playerColor: game.playerColor === 'b' ? 'b' : 'w',
    opponentName: String(game.opponentName || 'Opponent').slice(0, 64),
    opponentElo: Math.max(100, Math.min(4000, Math.round(Number(game.opponentElo || 1200)))),
    timeControl: String(game.timeControl || 'Rapid 10 + 0').slice(0, 48),
    result: game.result || '*',
    reason: normalizeFirestoreGameReason(game.reason, game.result),
    movesCount: Math.max(0, Math.min(1000, Math.round(Number(game.movesCount || 0)))),
    pgn: String(game.pgn || '').slice(0, 32000)
  };

  if (game.startFen) payload.startFen = String(game.startFen).slice(0, 200);
  if (typeof game.accuracyWhite === 'number') payload.accuracyWhite = game.accuracyWhite;
  if (typeof game.accuracyBlack === 'number') payload.accuracyBlack = game.accuracyBlack;
  if (typeof game.playerAccuracy === 'number') payload.playerAccuracy = game.playerAccuracy;
  if (typeof game.blundersCount === 'number') payload.blundersCount = game.blundersCount;
  if (Array.isArray(game.analyzedMoves)) {
    payload.analyzedMoves = stripUndefined(game.analyzedMoves.slice(0, 400));
  }

  return stripUndefined(payload);
}

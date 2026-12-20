import { useCallback, useEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import {
  CustomVariantConfig,
  MoveAnalysis,
  OpponentMode,
  PieceColor,
  VariantId
} from '../types/chess';
import { CustomGameState } from '../engine/customVariantEngine';
import { loadChessLenient } from '../engine/variantReplay';
import { DropPieceType } from '../components/play/playSharedTypes';
import {
  StorageWriteResult,
  broadcastCrossTabUpdate,
  safeLocalStorageGet,
  safeLocalStorageRemove,
  safeLocalStorageSet
} from '../utils/asyncStorage';

export const ACTIVE_MATCH_STORAGE_KEY = 'gm_active_match_v1';
export const ACTIVE_MATCH_QUARANTINE_KEY = 'gm_active_match_quarantine_v1';

export interface PersistedActiveMatch {
  version: 1;
  savedAt: string;
  variant: VariantId;
  opponentMode: OpponentMode;
  botId?: string;
  playerColor: PieceColor;
  startFen: string;
  currentFen: string;
  moves: MoveAnalysis[];
  crazyhousePocket?: { w: DropPieceType[]; b: DropPieceType[] };
  checksWhite?: number;
  checksBlack?: number;
  duckSquare?: string | null;
  customConfig?: CustomVariantConfig | null;
  customState?: CustomGameState | null;
  timeControlName: string;
  selectedPresetId: string;
  initialTimeSec: number;
  incrementSec: number;
  isTimeless: boolean;
  whiteTime: number;
  blackTime: number;
}

export type ActiveMatchSnapshotInput = Omit<PersistedActiveMatch, 'version' | 'savedAt'>;

export function resolveBoardFlippedForMatch(
  opponentMode: OpponentMode,
  playerColor: PieceColor
): boolean {
  return opponentMode !== 'local_2p' && playerColor === 'b';
}

export function serializeActiveMatch(input: ActiveMatchSnapshotInput): PersistedActiveMatch {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    ...input
  };
}

export function parsePersistedActiveMatch(raw: string | null): {
  match: PersistedActiveMatch | null;
  quarantinedReason?: string;
} {
  if (!raw || !raw.trim()) {
    return { match: null };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      match: null,
      quarantinedReason: err instanceof Error ? `Corrupt active match JSON: ${err.message}` : 'Corrupt active match JSON'
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { match: null, quarantinedReason: 'Active match payload is not an object.' };
  }

  const rec = parsed as Partial<PersistedActiveMatch>;
  if (rec.version !== 1 || !rec.variant || !Array.isArray(rec.moves) || rec.moves.length === 0) {
    return {
      match: null,
      quarantinedReason: 'Active match payload missing version, variant, or moves.'
    };
  }

  if (rec.customConfig && rec.customState) {
    if (!Array.isArray(rec.customState.grid) || rec.customState.grid.length === 0) {
      return { match: null, quarantinedReason: 'Saved custom variant grid is malformed.' };
    }
    return { match: rec as PersistedActiveMatch };
  }

  const fenToProbe = rec.currentFen || rec.startFen;
  if (!fenToProbe || typeof fenToProbe !== 'string') {
    return { match: null, quarantinedReason: 'Saved match missing FEN state.' };
  }

  try {
    const chess = loadChessLenient(fenToProbe);
    // Double-check against a fresh Chess parse when standard
    if (!chess.fen()) {
      return { match: null, quarantinedReason: 'Saved FEN failed validation.' };
    }
  } catch {
    try {
      new Chess(fenToProbe, { skipValidation: true });
    } catch {
      return { match: null, quarantinedReason: 'Saved match FEN could not be parsed.' };
    }
  }

  return { match: rec as PersistedActiveMatch };
}

export function saveActiveMatchSnapshot(
  input: ActiveMatchSnapshotInput | null
): StorageWriteResult | null {
  if (!input || !Array.isArray(input.moves) || input.moves.length === 0) {
    safeLocalStorageRemove(ACTIVE_MATCH_STORAGE_KEY);
    return null;
  }
  const payload = serializeActiveMatch(input);
  const res = safeLocalStorageSet(ACTIVE_MATCH_STORAGE_KEY, JSON.stringify(payload));
  if (res.ok) {
    broadcastCrossTabUpdate('active_match', payload);
  }
  return res;
}

export function loadActiveMatchSnapshot(rawOverride?: string | null): {
  match: PersistedActiveMatch | null;
  quarantinedReason?: string;
} {
  const raw = rawOverride !== undefined ? rawOverride : safeLocalStorageGet(ACTIVE_MATCH_STORAGE_KEY);
  const parsed = parsePersistedActiveMatch(raw);
  if (parsed.quarantinedReason && raw) {
    if (rawOverride === undefined) {
      safeLocalStorageSet(
        ACTIVE_MATCH_QUARANTINE_KEY,
        JSON.stringify({
          quarantinedAt: new Date().toISOString(),
          reason: parsed.quarantinedReason,
          rawPayload: raw
        })
      );
      safeLocalStorageRemove(ACTIVE_MATCH_STORAGE_KEY);
    }
  }
  return parsed;
}

export function clearSavedActiveMatch(): void {
  safeLocalStorageRemove(ACTIVE_MATCH_STORAGE_KEY);
  broadcastCrossTabUpdate('active_match', null);
}

export function useActiveMatchPersistence(options: {
  buildSnapshot: () => ActiveMatchSnapshotInput | null;
  isMatchActive: () => boolean;
}): {
  persistNow: () => StorageWriteResult | null;
  clearSavedMatch: () => void;
} {
  const buildSnapshotRef = useRef(options.buildSnapshot);
  buildSnapshotRef.current = options.buildSnapshot;
  const isMatchActiveRef = useRef(options.isMatchActive);
  isMatchActiveRef.current = options.isMatchActive;

  const persistNow = useCallback((): StorageWriteResult | null => {
    if (!isMatchActiveRef.current()) {
      clearSavedActiveMatch();
      return null;
    }
    return saveActiveMatchSnapshot(buildSnapshotRef.current());
  }, []);

  const clearSavedMatch = useCallback(() => {
    clearSavedActiveMatch();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flushIfActive = () => {
      if (isMatchActiveRef.current()) {
        saveActiveMatchSnapshot(buildSnapshotRef.current());
      }
    };
    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        flushIfActive();
      }
    };

    window.addEventListener('pagehide', flushIfActive);
    window.addEventListener('beforeunload', flushIfActive);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    return () => {
      window.removeEventListener('pagehide', flushIfActive);
      window.removeEventListener('beforeunload', flushIfActive);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, []);

  return { persistNow, clearSavedMatch };
}

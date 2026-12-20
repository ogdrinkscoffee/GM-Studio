import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Eye,
  Flame,
  Lightbulb,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trophy,
  Undo2
} from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
import { ChessBoard, type CustomBoardMoveTarget, type CustomSquareBadge } from './ChessBoard';
import { BoardWorkspaceLayout } from './BoardWorkspaceLayout';
import { HorizontalScrollRow } from './HorizontalScrollRow';
import { useBoardContainerSize } from './play/useBoardContainerSize';
import { sounds } from '../utils/sound';
import { publishCrossTabChange, subscribeCrossTabChanges } from '../utils/storageEvents';
import { safeLocalStorageGet, safeLocalStorageSet } from '../utils/asyncStorage';
import {
  SOLO_CHESS_PROGRESS_STORAGE_KEY,
  SOLO_TIERS,
  SoloChessMove,
  SoloChessPuzzle,
  SoloChessState,
  SoloChessStats,
  SoloChessTier,
  coordsToSoloSquare,
  createSoloChessState,
  describeSoloPuzzle,
  evaluateSoloStatus,
  executeSoloChessMove,
  getSoloLegalMoves,
  resetSoloChessState,
  soloGridFromPieces,
  soloGridToBoardSquares,
  soloMovesToCustomTargets,
  undoSoloChessMove
} from '../engine/soloChessEngine';
import {
  getSoloSolution,
  getSoloWinningMove,
  isSoloBranchDeadEnd,
  isSoloSolvable,
  undoSoloToLastSolvableState
} from '../engine/soloChessSolver';
import {
  SOLO_CHESS_PACK,
  generateSeededSoloPuzzle,
  getDailySoloPuzzle,
  getSoloPackProgress
} from '../data/soloChessPacks';

type SoloSource = 'pack' | 'endless' | 'daily';

interface SoloProgress {
  solvedIds: string[];
  stats: SoloChessStats;
  tier: SoloChessTier;
  active?: { puzzle: SoloChessPuzzle; history: SoloChessMove[] };
}

interface PlaybackState {
  base: SoloChessState;
  moves: SoloChessMove[];
  index: number;
  playing: boolean;
}

const PLAYBACK_CADENCE_MS = 760;

function emptyStats(): SoloChessStats {
  return {
    generatedSolved: 0,
    currentStreak: 0,
    bestStreak: 0,
    solvedByTier: { Beginner: 0, Easy: 0, Medium: 0, Hard: 0, Expert: 0, Master: 0 }
  };
}

function defaultProgress(): SoloProgress {
  return { solvedIds: [], stats: emptyStats(), tier: 'Beginner' };
}

function isValidMoveShape(m: unknown): m is SoloChessMove {
  if (!m || typeof m !== 'object') return false;
  const anyM = m as Record<string, unknown>;
  return (
    typeof anyM.fromRow === 'number' &&
    typeof anyM.fromCol === 'number' &&
    typeof anyM.toRow === 'number' &&
    typeof anyM.toCol === 'number' &&
    typeof anyM.pieceType === 'string'
  );
}

function loadProgress(): { progress: SoloProgress; warning?: string } {
  const raw = safeLocalStorageGet(SOLO_CHESS_PROGRESS_STORAGE_KEY);
  if (!raw) return { progress: defaultProgress() };
  try {
    const parsed = JSON.parse(raw) as Partial<SoloProgress>;
    const solvedIds = Array.isArray(parsed.solvedIds)
      ? parsed.solvedIds.filter((v): v is string => typeof v === 'string')
      : [];
    const stats = parsed.stats && typeof parsed.stats === 'object' ? parsed.stats : emptyStats();
    const tier = SOLO_TIERS.includes(parsed.tier as SoloChessTier)
      ? (parsed.tier as SoloChessTier)
      : 'Beginner';
    const active =
      parsed.active &&
      typeof parsed.active === 'object' &&
      parsed.active.puzzle &&
      Array.isArray(parsed.active.puzzle.pieces) &&
      Array.isArray(parsed.active.history)
        ? {
            puzzle: parsed.active.puzzle as SoloChessPuzzle,
            history: (parsed.active.history as unknown[]).filter(isValidMoveShape)
          }
        : undefined;
    return {
      progress: {
        solvedIds,
        stats: {
          generatedSolved: Number(stats.generatedSolved) || 0,
          currentStreak: Number(stats.currentStreak) || 0,
          bestStreak: Number(stats.bestStreak) || 0,
          solvedByTier: { ...emptyStats().solvedByTier, ...(stats.solvedByTier || {}) }
        },
        tier,
        active
      }
    };
  } catch (err) {
    // Non-destructive quarantine: preserve the malformed payload under a backup key.
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(`${SOLO_CHESS_PROGRESS_STORAGE_KEY}_corrupt`, raw);
      }
    } catch {
      // Backup is best-effort; the warning below still surfaces the issue.
    }
    console.warn('[SoloChess] Malformed saved progress was quarantined.', err);
    return {
      progress: defaultProgress(),
      warning: 'Saved Solo Chess progress was malformed and could not be loaded. It was quarantined safely.'
    };
  }
}

function persistProgress(progress: SoloProgress): { ok: boolean; error?: string } {
  const res = safeLocalStorageSet(SOLO_CHESS_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  if (res.ok) {
    publishCrossTabChange('other', SOLO_CHESS_PROGRESS_STORAGE_KEY);
    return { ok: true };
  }
  return { ok: false, error: res.error || 'Could not save Solo Chess progress.' };
}

function restoreStateFromPuzzle(puzzle: SoloChessPuzzle, history: SoloChessMove[]): SoloChessState {
  let state = createSoloChessState(puzzle);
  for (const move of history) {
    const legal = getSoloLegalMoves(state.grid);
    const matched = legal.find(
      m =>
        m.fromRow === move.fromRow &&
        m.fromCol === move.fromCol &&
        m.toRow === move.toRow &&
        m.toCol === move.toCol
    );
    if (!matched) break;
    state = executeSoloChessMove(state, matched);
  }
  return state;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function buildSquareBadges(
  state: SoloChessState,
  hint: { move: SoloChessMove | null; level: 0 | 1 | 2 }
): Record<string, CustomSquareBadge> {
  const badges: Record<string, CustomSquareBadge> = {};
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = state.grid[r][c];
      if (!piece) continue;
      const sq = coordsToSoloSquare(r, c);
      if (piece.type === 'k') {
        if (piece.capturesRemaining === 0) {
          badges[sq] = { text: '0', tone: 'locked', title: 'Exhausted King: locked, cannot capture (must finish last)' };
        } else if (piece.capturesRemaining === 1) {
          badges[sq] = { text: '1', tone: 'amber', title: 'King: 1 capture left · must finish last' };
        } else {
          badges[sq] = { text: '♔', tone: 'king', title: 'King: must be the last piece standing · 2 captures left' };
        }
      } else if (piece.capturesRemaining === 1) {
        badges[sq] = { text: '1', tone: 'amber', title: '1 capture left' };
      } else if (piece.capturesRemaining === 0) {
        badges[sq] = { text: '0', tone: 'locked', title: 'Exhausted: locked, can still be captured' };
      }
    }
  }
  if (hint.move && hint.level >= 1) {
    const sq = coordsToSoloSquare(hint.move.fromRow, hint.move.fromCol);
    badges[sq] = {
      text: hint.level === 1 ? '!' : '→',
      tone: 'hint',
      title: hint.level === 1 ? 'Hint: move this piece' : 'Hint: follow the arrow'
    };
  }
  return badges;
}

export const SoloChessView: React.FC = () => {
  const { theme } = useAppTheme();
  const [initialLoad] = useState(() => loadProgress());
  const [progress, setProgress] = useState<SoloProgress>(() => {
    const loaded = initialLoad.progress;
    if (loaded.active && loaded.active.puzzle) return loaded;
    const next = getSoloPackProgress(loaded.solvedIds, loaded.tier).next;
    const firstPuzzle =
      next ||
      SOLO_CHESS_PACK.find(p => p.difficulty === loaded.tier) ||
      SOLO_CHESS_PACK[0];
    return { ...loaded, active: { puzzle: firstPuzzle, history: [] } };
  });
  const [puzzle, setPuzzle] = useState<SoloChessPuzzle>(() => progress.active!.puzzle);
  const [source, setSource] = useState<SoloSource>('pack');
  const [state, setState] = useState<SoloChessState>(() =>
    restoreStateFromPuzzle(progress.active!.puzzle, progress.active!.history)
  );
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [hintMove, setHintMove] = useState<SoloChessMove | null>(null);
  const [deadEnd, setDeadEnd] = useState<string | null>(null);
  const [playback, setPlayback] = useState<PlaybackState | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [storageWarning, setStorageWarning] = useState<string | null>(initialLoad.warning || null);
  const [seedInput, setSeedInput] = useState('');
  const [solvedFlash, setSolvedFlash] = useState(false);
  const revealedRef = useRef(false);
  const endlessCounterRef = useRef(1);
  const playbackCompletedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  const tier = puzzle.difficulty;

  // ---- Cross-tab awareness -------------------------------------------------
  useEffect(() => {
    const reload = () => {
      const loaded = loadProgress();
      setProgress(prev => ({
        ...prev,
        solvedIds: loaded.progress.solvedIds,
        stats: loaded.progress.stats
      }));
      if (loaded.warning) setStorageWarning(loaded.warning);
    };
    const unsubscribe = subscribeCrossTabChanges(msg => {
      if (msg.key === SOLO_CHESS_PROGRESS_STORAGE_KEY || msg.scope === 'other') reload();
    });
    const onStorage = (e: StorageEvent) => {
      if (e.key === SOLO_CHESS_PROGRESS_STORAGE_KEY) reload();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // ---- Persist progress + active in-progress state -------------------------
  useEffect(() => {
    setProgress(prev => {
      const solved = state.status === 'solved';
      const nextActive = solved ? undefined : { puzzle, history: state.history };
      const sameActive =
        (prev.active === undefined && nextActive === undefined) ||
        (prev.active &&
          nextActive &&
          prev.active.puzzle.id === nextActive.puzzle.id &&
          prev.active.history.length === nextActive.history.length);
      const sameTier = prev.tier === tier;
      if (sameActive && sameTier) return prev;
      return { ...prev, tier, active: nextActive };
    });
  }, [state, puzzle, tier]);

  useEffect(() => {
    const res = persistProgress(progress);
    if (!res.ok && res.error) {
      setStorageWarning(`${res.error} Your progress is kept for this session only.`);
    }
  }, [progress]);

  // ---- Timer ---------------------------------------------------------------
  useEffect(() => {
    if (state.status !== 'playing' || playback) return;
    const id = globalThis.setInterval(() => setElapsedSec(s => s + 1), 1000);
    return () => globalThis.clearInterval(id);
  }, [state.status, playback, puzzle.id]);

  // ---- In-board solution playback -----------------------------------------
  useEffect(() => {
    if (!playback || !playback.playing) return;
    if (playback.index >= playback.moves.length) {
      setPlayback(prev => (prev ? { ...prev, playing: false } : prev));
      if (!playbackCompletedRef.current) {
        playbackCompletedRef.current = true;
        sounds.playPuzzleSuccess();
      }
      return;
    }
    const id = globalThis.setTimeout(() => {
      setPlayback(prev => {
        if (!prev || !prev.playing) return prev;
        const nextIndex = Math.min(prev.moves.length, prev.index + 1);
        const nextMove = prev.moves[prev.index];
        if (nextMove) {
          sounds.playCapture(nextMove.capturedType);
        }
        return { ...prev, index: nextIndex };
      });
    }, PLAYBACK_CADENCE_MS);
    return () => globalThis.clearTimeout(id);
  }, [playback]);

  const displayState = useMemo(() => {
    if (!playback) return state;
    let cur = playback.base;
    for (let i = 0; i < playback.index; i++) {
      cur = executeSoloChessMove(cur, playback.moves[i]);
    }
    return cur;
  }, [playback, state]);

  const renderModel = useMemo(() => soloGridToBoardSquares(displayState.grid), [displayState]);
  const legalMoves = useMemo(
    () => (displayState.status === 'playing' && !playback ? getSoloLegalMoves(displayState.grid) : []),
    [displayState, playback]
  );
  const legalTargets = useMemo(() => soloMovesToCustomTargets(legalMoves), [legalMoves]);
  const squareBadges = useMemo(
    () => buildSquareBadges(displayState, { move: hintMove, level: hintLevel }),
    [displayState, hintMove, hintLevel]
  );

  const lastMoveTarget: CustomBoardMoveTarget | null = useMemo(() => {
    const h = displayState.history;
    if (h.length === 0) return null;
    const m = h[h.length - 1];
    return { fromRow: m.fromRow, fromCol: m.fromCol, toRow: m.toRow, toCol: m.toCol };
  }, [displayState]);

  const hintArrow = useMemo(() => {
    if (!hintMove || hintLevel < 2 || playback) return null;
    return {
      from: coordsToSoloSquare(hintMove.fromRow, hintMove.fromCol),
      to: coordsToSoloSquare(hintMove.toRow, hintMove.toCol)
    };
  }, [hintMove, hintLevel, playback]);

  const stopPlayback = useCallback(() => {
    playbackCompletedRef.current = false;
    setPlayback(null);
  }, []);

  const loadPuzzle = useCallback(
    (nextPuzzle: SoloChessPuzzle, nextSource: SoloSource, keepHistory?: SoloChessMove[]) => {
      stopPlayback();
      revealedRef.current = false;
      setPuzzle(nextPuzzle);
      setSource(nextSource);
      setState(restoreStateFromPuzzle(nextPuzzle, keepHistory || []));
      setHintLevel(0);
      setHintMove(null);
      setDeadEnd(null);
      setSolvedFlash(false);
      setElapsedSec(0);
    },
    [stopPlayback]
  );

  const loadNextPackOrEndless = useCallback(
    (forTier: SoloChessTier) => {
      const info = getSoloPackProgress(progress.solvedIds, forTier);
      if (info.next) {
        loadPuzzle(info.next, 'pack');
        return;
      }
      const seed = (Date.now() ^ (endlessCounterRef.current++ * 2654435761)) >>> 0;
      loadPuzzle(generateSeededSoloPuzzle(forTier, seed, endlessCounterRef.current), 'endless');
    },
    [loadPuzzle, progress.solvedIds]
  );

  const handleTierChange = (nextTier: SoloChessTier) => {
    if (nextTier === tier && !playback) return;
    const info = getSoloPackProgress(progress.solvedIds, nextTier);
    const candidate = info.next || SOLO_CHESS_PACK.find(p => p.difficulty === nextTier);
    if (candidate) loadPuzzle(candidate, 'pack');
  };

  const handleDaily = () => {
    loadPuzzle(getDailySoloPuzzle(todayKey(), tier), 'daily');
  };

  const handleSeededGenerate = () => {
    const trimmed = seedInput.trim();
    const seed = trimmed ? (/^\d+$/.test(trimmed) ? Number(trimmed) : trimmed) : Date.now() >>> 0;
    const next = generateSeededSoloPuzzle(tier, seed, endlessCounterRef.current++);
    loadPuzzle(next, 'endless');
  };

  const recordSolve = useCallback(
    (p: SoloChessPuzzle, src: SoloSource) => {
      if (revealedRef.current) return; // revealed solutions do not inflate streaks or solved counts
      setProgress(prev => {
        if (prev.solvedIds.includes(p.id)) return prev;
        const byTier = { ...prev.stats.solvedByTier };
        byTier[p.difficulty] = (byTier[p.difficulty] || 0) + 1;
        const nextStreak = prev.stats.currentStreak + 1;
        return {
          ...prev,
          solvedIds: [...prev.solvedIds, p.id],
          stats: {
            generatedSolved: prev.stats.generatedSolved + (src === 'endless' || src === 'daily' ? 1 : 0),
            currentStreak: nextStreak,
            bestStreak: Math.max(prev.stats.bestStreak, nextStreak),
            solvedByTier: byTier
          }
        };
      });
    },
    []
  );

  const handleCustomMove = (target: CustomBoardMoveTarget) => {
    if (playback || displayState.status !== 'playing') return;
    const matched = legalMoves.find(
      m =>
        m.fromRow === target.fromRow &&
        m.fromCol === target.fromCol &&
        m.toRow === target.toRow &&
        m.toCol === target.toCol
    );
    if (!matched) return;

    setHintLevel(0);
    setHintMove(null);
    sounds.playCapture(matched.capturedType);
    const next = executeSoloChessMove(state, matched);
    setState(next);

    if (next.status === 'solved') {
      setDeadEnd(null);
      setSolvedFlash(true);
      sounds.playPuzzleSuccess();
      recordSolve(puzzle, source);
      return;
    }
    if (next.status === 'stuck') {
      setDeadEnd('No legal captures remain — this branch is a dead end.');
      sounds.playBlunder();
      return;
    }
    if (isSoloBranchDeadEnd(next, 40_000)) {
      setDeadEnd('Current branch is a dead end — undo to the last solvable position.');
    } else {
      setDeadEnd(null);
    }
  };

  const handleUndo = () => {
    if (playback) {
      stopPlayback();
      return;
    }
    setHintLevel(0);
    setHintMove(null);
    setDeadEnd(null);
    setSolvedFlash(false);
    setState(prev => undoSoloChessMove(prev));
  };

  const handleUndoToSolvable = () => {
    if (playback) stopPlayback();
    setHintLevel(0);
    setHintMove(null);
    const result = undoSoloToLastSolvableState(state, 80_000);
    if (!result.found) {
      setDeadEnd('No solvable position found in the undo history. Reset the puzzle to start over.');
      return;
    }
    setState(result.state);
    setDeadEnd(result.undone > 0 ? null : null);
    if (result.undone > 0) sounds.playMove();
  };

  const handleReset = () => {
    stopPlayback();
    revealedRef.current = false;
    setHintLevel(0);
    setHintMove(null);
    setDeadEnd(null);
    setSolvedFlash(false);
    setElapsedSec(0);
    setState(prev => resetSoloChessState(prev));
  };

  const handleHint = () => {
    if (displayState.status !== 'playing' || playback) return;
    const winning = getSoloWinningMove(state, 60_000);
    if (!winning) {
      setDeadEnd('Current branch is a dead end — Undo to the last solvable position!');
      return;
    }
    setHintMove(winning);
    setHintLevel(prev => (prev === 0 ? 1 : prev === 1 ? 2 : 0));
    sounds.playMove();
  };

  const handleStartSolution = () => {
    stopPlayback();
    setHintLevel(0);
    setHintMove(null);
    setDeadEnd(null);
    revealedRef.current = true;

    let base: SoloChessState;
    if (state.status === 'solved' || state.status === 'stuck' || !isSoloSolvable(state.grid, state.hasKing, 80_000)) {
      const restored = undoSoloToLastSolvableState(state, 80_000);
      base = restored.found ? restored.state : resetSoloChessState(state);
    } else {
      base = state;
    }
    const moves = getSoloSolution(base, 120_000);
    if (!moves || moves.length === 0) {
      setDeadEnd('No solution could be found for this position.');
      return;
    }
    playbackCompletedRef.current = false;
    setState(base);
    setPlayback({ base, moves, index: 0, playing: true });
  };

  const handlePlaybackStep = (delta: number) => {
    setPlayback(prev => {
      if (!prev) return prev;
      const nextIndex = Math.max(0, Math.min(prev.moves.length, prev.index + delta));
      return { ...prev, index: nextIndex, playing: false };
    });
  };

  const handlePlaybackReplay = () => {
    setPlayback(prev => (prev ? { ...prev, index: 0, playing: true } : prev));
  };

  const packInfo = getSoloPackProgress(progress.solvedIds, tier);
  const totalSolved = progress.solvedIds.length;
  const totalPack = SOLO_CHESS_PACK.length;
  const isPlaybackActive = Boolean(playback);
  const isPlaybackEnd = Boolean(playback && playback.index >= playback.moves.length);
  const canInteract = displayState.status === 'playing' && !isPlaybackActive;
  const piecesLeft = displayState.grid.flat().filter(Boolean).length;
  const exhaustedCount = displayState.grid.flat().filter(p => p && p.capturesRemaining === 0).length;

  const boardStageRef = useRef<HTMLDivElement | null>(null);
  const { boardWidthPx } = useBoardContainerSize({
    containerRef: boardStageRef,
    gridCols: 8,
    gridRows: 8,
    evalHidden: true,
    platesAndGapsHeightPx: isPlaybackActive ? 156 : deadEnd ? 148 : 104,
    boardSizeSetting: 100,
    enabled: true
  });

  const headerContent = (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="font-display text-lg sm:text-xl font-extrabold tracking-tight flex items-center gap-1.5 shrink-0">
            <Crown className="w-5 h-5" style={{ color: theme.accentHex }} />
            Solo Chess
          </h1>
          <p className="hidden sm:block text-xs truncate" style={{ color: 'var(--gm-text-2)' }}>
            Capture-only · 2 captures per piece · King finishes last.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
          <span
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <Clock className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
            {formatClock(elapsedSec)}
          </span>
          <span
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <Flame className="w-3.5 h-3.5 text-orange-400" />
            {progress.stats.currentStreak} · Best {progress.stats.bestStreak}
          </span>
          <span
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <Trophy className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
            {totalSolved}/{totalPack}
          </span>
        </div>
      </div>

      {storageWarning && (
        <div className="mb-3 p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            {storageWarning}
          </span>
          <button type="button" onClick={() => setStorageWarning(null)} className="underline font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {/* Tier selector — strictly single-row HorizontalScrollRow */}
      <HorizontalScrollRow
        ariaLabel="Solo Chess difficulty tiers"
        activeKey={tier}
        fadeColor="var(--bg-color)"
        className="gap-1.5"
      >
        {SOLO_TIERS.map(t => {
          const info = getSoloPackProgress(progress.solvedIds, t);
          const active = t === tier;
          return (
            <button
              key={t}
              type="button"
              aria-pressed={active}
              onClick={() => handleTierChange(t)}
              className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition shrink-0 whitespace-nowrap cursor-pointer"
              style={
                active
                  ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                  : { backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex, color: 'var(--gm-text-2)' }
              }
            >
              {t} <span className="opacity-70 font-mono">{info.solved}/{info.total}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={handleDaily}
          className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer ml-auto"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          title="Deterministic Daily Solo Challenge"
        >
          <Calendar className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
          Daily
        </button>
      </HorizontalScrollRow>
    </div>
  );

  const boardStageContent = (
    <div ref={boardStageRef} className="w-full flex-1 min-h-0 flex flex-col items-center justify-center gap-2">
      <div
        className="w-full max-w-[620px] flex items-center justify-between px-3.5 py-1.5 rounded-lg border text-xs shrink-0"
        style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
      >
            <div className="min-w-0">
              <div className="font-bold text-sm truncate">{puzzle.title}</div>
              <div className="text-[11px]" style={{ color: 'var(--gm-text-2)' }}>
                {describeSoloPuzzle(puzzle)} · {source === 'pack' ? 'Curated Pack' : source === 'daily' ? 'Daily Challenge' : `Seeded ${puzzle.seed ?? ''}`}
              </div>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] shrink-0">
              <span>{piecesLeft} pieces</span>
              <span>·</span>
              <span>{exhaustedCount} locked</span>
            </div>
          </div>

          <div
            className="w-full shrink-0"
            style={{ maxWidth: `${Math.min(620, boardWidthPx)}px` }}
          >
            <ChessBoard
              isFlipped={false}
              customGrid={renderModel.boardGrid}
              customTurn="w"
              customLegalMoves={canInteract ? legalTargets : []}
              customLastMove={lastMoveTarget}
              customSquareBadges={squareBadges}
              onCustomMove={handleCustomMove}
              bestMoveArrow={hintArrow}
              disabled={!canInteract}
            />
          </div>

          {/* Status / feedback banner */}
          <div
            className="w-full max-w-[620px] px-3.5 py-2 rounded-lg border text-xs font-semibold flex items-center justify-between gap-2"
            style={{
              backgroundColor:
                displayState.status === 'solved'
                  ? `${theme.accentHex}18`
                  : deadEnd
                  ? 'rgba(244,63,94,0.12)'
                  : theme.cardSecondaryHex || theme.cardHex,
              borderColor:
                displayState.status === 'solved'
                  ? `${theme.accentHex}55`
                  : deadEnd
                  ? 'rgba(244,63,94,0.45)'
                  : theme.cardBorderHex
            }}
          >
            {displayState.status === 'solved' ? (
              <span className="flex items-center gap-2" style={{ color: theme.accentHex }}>
                <Sparkles className="w-4 h-4" />
                Solved{revealedRef.current ? ' (solution revealed)' : solvedFlash ? ' cleanly!' : '!'}
              </span>
            ) : isPlaybackActive ? (
              <span className="flex items-center gap-2">
                <Eye className="w-4 h-4" style={{ color: theme.accentHex }} />
                {isPlaybackEnd ? 'Solution playback finished' : playback?.playing ? 'Playing solution…' : 'Solution paused'}
              </span>
            ) : deadEnd ? (
              <span className="flex items-center gap-2 text-rose-400">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {deadEnd}
              </span>
            ) : (
              <span style={{ color: 'var(--gm-text-2)' }}>
                {hintLevel === 1
                  ? 'Hint: move the highlighted piece.'
                  : hintLevel === 2
                  ? 'Hint: follow the arrow to the winning capture.'
                  : displayState.hasKing
                  ? 'King-last-standing active: no piece can capture the King.'
                  : 'Every move must capture. Pieces lock after 2 captures.'}
              </span>
            )}
            {displayState.status === 'solved' && (
              <button
                type="button"
                onClick={() => loadNextPackOrEndless(tier)}
                className="px-3 py-1.5 rounded-lg font-bold text-[11px] inline-flex items-center gap-1 shrink-0"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                Next <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* In-board playback transport bar */}
          {isPlaybackActive && playback && (
            <div
              className="w-full max-w-[620px] p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePlaybackStep.bind(null, -1)}
                  disabled={playback.index <= 0}
                  aria-label="Step back"
                  className="p-1.5 rounded-md border disabled:opacity-40"
                  style={{ backgroundColor: theme.cardSecondaryHex || theme.cardHex, borderColor: theme.cardBorderHex }}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPlayback(prev => (prev ? { ...prev, playing: !prev.playing } : prev))}
                  aria-label={playback.playing ? 'Pause solution' : 'Resume solution'}
                  className="p-1.5 rounded-md border"
                  style={{ backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  {playback.playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => handlePlaybackStep(1)}
                  disabled={playback.index >= playback.moves.length}
                  aria-label="Step forward"
                  className="p-1.5 rounded-md border disabled:opacity-40"
                  style={{ backgroundColor: theme.cardSecondaryHex || theme.cardHex, borderColor: theme.cardBorderHex }}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handlePlaybackReplay}
                  className="px-2.5 py-1.5 rounded-md border text-[11px] font-bold inline-flex items-center gap-1"
                  style={{ backgroundColor: theme.cardSecondaryHex || theme.cardHex, borderColor: theme.cardBorderHex }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Replay
                </button>
              </div>
              <HorizontalScrollRow
                ariaLabel="Solution playback moves"
                activeKey={playback.index}
                fadeColor={theme.cardHex}
                className="gap-1 font-mono text-[10px] py-0.5 flex-1"
              >
                {playback.moves.map((m, idx) => (
                  <span
                    key={`${idx}-${m.san}`}
                    data-active={idx === playback.index - 1 ? 'true' : undefined}
                    className="px-1.5 py-0.5 rounded border font-bold shrink-0 whitespace-nowrap"
                    style={
                      idx < playback.index
                        ? {
                            backgroundColor: `${theme.accentHex}22`,
                            borderColor: theme.accentHex,
                            color: theme.accentHex
                          }
                        : { backgroundColor: 'transparent', borderColor: theme.cardBorderHex, color: 'var(--gm-text-2)' }
                    }
                  >
                    {m.san}
                  </span>
                ))}
              </HorizontalScrollRow>
              <button
                type="button"
                onClick={stopPlayback}
                className="px-2.5 py-1.5 rounded-md border text-[11px] font-bold"
                style={{ backgroundColor: theme.cardSecondaryHex || theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                Close
              </button>
            </div>
          )}

          {deadEnd && !isPlaybackActive && displayState.status !== 'solved' && (
            <div className="w-full max-w-[620px] flex gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={displayState.history.length === 0}
                className="flex-1 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 border disabled:opacity-40"
                style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                <Undo2 className="w-4 h-4" /> Undo Move
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="flex-1 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                <RotateCcw className="w-4 h-4" /> Reset Puzzle
              </button>
            </div>
          )}
    </div>
  );

  const railContent = (
    <>
          <div
            className="rounded-xl p-4 border flex flex-col gap-3"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.accentHex }}>
                Controls
              </span>
              <span className="text-[11px] font-mono" style={{ color: 'var(--gm-text-2)' }}>
                {displayState.history.length} / {Math.max(0, puzzle.pieces.length - 1)} captures
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={displayState.history.length === 0 && !isPlaybackActive}
                className="min-h-[42px] rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40"
                style={{ backgroundColor: theme.cardSecondaryHex || theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                <Undo2 className="w-4 h-4" /> Undo
              </button>
              <button
                type="button"
                onClick={handleUndoToSolvable}
                disabled={displayState.status === 'playing' && displayState.history.length === 0 && !deadEnd}
                className="min-h-[42px] rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40"
                style={{ backgroundColor: theme.cardSecondaryHex || theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                <SkipBack className="w-4 h-4" /> Undo to Solvable
              </button>
              <button
                type="button"
                onClick={handleHint}
                disabled={!canInteract}
                className="min-h-[42px] rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40"
                style={{ backgroundColor: theme.cardSecondaryHex || theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                <Lightbulb className="w-4 h-4 text-amber-400" />
                {hintLevel === 0 ? 'Hint' : hintLevel === 1 ? 'Show Arrow' : 'Hide Hint'}
              </button>
              <button
                type="button"
                onClick={handleStartSolution}
                disabled={displayState.status === 'solved' && !isPlaybackActive}
                className="min-h-[42px] rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-40"
                style={{ backgroundColor: theme.cardSecondaryHex || theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                <Eye className="w-4 h-4" /> Solution
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[42px] rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-2"
                style={{ backgroundColor: theme.cardSecondaryHex || theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                <RotateCcw className="w-4 h-4" /> Reset
              </button>
              <button
                type="button"
                onClick={() => loadNextPackOrEndless(tier)}
                className="min-h-[42px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                Next Puzzle <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={seedInput}
                onChange={e => setSeedInput(e.target.value)}
                placeholder="Seed (number or text)"
                aria-label="Seeded generator seed"
                className="flex-1 min-h-[38px] px-2.5 rounded-lg border text-xs"
                style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
              />
              <button
                type="button"
                onClick={handleSeededGenerate}
                className="min-h-[38px] px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5"
                style={{ backgroundColor: theme.cardSecondaryHex || theme.cardHex, borderColor: theme.cardBorderHex }}
              >
                <Shuffle className="w-3.5 h-3.5" /> Generate
              </button>
            </div>
          </div>

          <div
            className="rounded-xl p-4 border flex flex-col gap-2 text-xs"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.accentHex }}>
              Piece Budget Legend
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex w-5 h-5 items-center justify-center rounded-full bg-white text-black text-[10px] font-bold border border-black/20">♟</span>
              <span>White/active · 2 captures left</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex w-5 h-5 items-center justify-center rounded-full bg-amber-500 text-slate-900 text-[10px] font-extrabold border border-white/60">1</span>
              <span>1 capture left · amber ring</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex w-5 h-5 items-center justify-center rounded-full bg-slate-900 text-white text-[10px] font-extrabold border border-white/40">0</span>
              <span className="inline-flex items-center gap-1">
                <Lock className="w-3 h-3" /> Exhausted · dark &amp; locked, still capturable
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex w-5 h-5 items-center justify-center rounded-full bg-violet-600 text-white text-[10px] font-extrabold border border-white/50">♔</span>
              <span>King · must be the last piece standing</span>
            </div>
            <p className="pt-1" style={{ color: 'var(--gm-text-2)' }}>
              {puzzle.hint || 'Each move captures. Plan the order so no needed piece runs out of its 2-capture budget.'}
            </p>
          </div>

          <div
            className="rounded-xl p-4 border text-xs space-y-2"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.accentHex }}>
                {tier} Pack Progress
              </span>
              <span className="font-mono font-bold">
                {packInfo.solved}/{packInfo.total} {packInfo.complete && <Check className="inline w-3.5 h-3.5 text-emerald-400" />}
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--gm-card-2)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${packInfo.total ? Math.round((packInfo.solved / packInfo.total) * 100) : 0}%`,
                  backgroundColor: theme.accentHex
                }}
              />
            </div>
            <div className="flex justify-between text-[11px]" style={{ color: 'var(--gm-text-2)' }}>
              <span>Generated solved: {progress.stats.generatedSolved}</span>
              <span>Best streak: {progress.stats.bestStreak}</span>
            </div>
          </div>
    </>
  );

  return (
    <BoardWorkspaceLayout
      header={headerContent}
      boardStage={boardStageContent}
      rail={railContent}
      style={{ color: 'var(--gm-text)' }}
    />
  );
};

export default SoloChessView;

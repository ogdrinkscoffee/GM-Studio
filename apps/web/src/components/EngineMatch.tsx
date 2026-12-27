import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import {
  ArrowUpDown,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cpu,
  List,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Swords
} from 'lucide-react';
import { ChessBoard, getBoardMaxWidthPx } from './ChessBoard';
import { ChessPieceIcon } from './ChessPieces';
import { DlcPackBanner } from './DlcPackBanner';
import { EvalBar } from './EvalBar';
import {
  HorizontalMoveTicker,
  MobileActionBar,
  MobileBoardTopBar,
  MobileBottomSheet,
  TickerMoveItem,
  useImmersiveBoardMode,
  useMobileShell
} from './MobileNativeUI';
import { useAppTheme, useBoardRuntime } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import { engineGetAIMove, engineTopLines } from '../engine/engineClient';
import {
  EngineLine,
  GameOverResult,
  MATE_SCORE_BASE,
  createCustomBotProfile,
  formatEvaluation
} from '../engine/chessEngine';
import { detectOpening } from '../engine/openings';
import { PieceColor } from '../types/chess';
import { sounds } from '../utils/sound';

const INITIAL_FEN = new Chess().fen();
const ELO_OPTIONS = [600, 1000, 1400, 1800, 2200, 2600, 3000, 3300];
const SPEED_OPTIONS = [
  { label: 'Fast', ms: 300 },
  { label: 'Normal', ms: 700 },
  { label: 'Cinematic', ms: 1400 }
] as const;

interface PlayedMove {
  san: string;
  from: Square;
  to: Square;
  fenAfter: string;
  evalCp: number;
}

interface MatchOutcome {
  result: GameOverResult;
  text: string;
}

function formatNps(nps?: number): string | null {
  if (!nps || nps <= 0) return null;
  if (nps >= 1_000_000) return `${(nps / 1_000_000).toFixed(1)}M nps`;
  if (nps >= 1_000) return `${Math.round(nps / 1_000)}k nps`;
  return `${nps} nps`;
}

function resolveOutcome(board: Chess): MatchOutcome | null {
  if (!board.isGameOver()) return null;
  if (board.isCheckmate()) {
    const whiteWon = board.turn() === 'b';
    return {
      result: whiteWon ? '1-0' : '0-1',
      text: `Checkmate — ${whiteWon ? 'White' : 'Black'} wins`
    };
  }
  if (board.isStalemate()) return { result: '1/2-1/2', text: 'Draw — stalemate' };
  if (board.isThreefoldRepetition()) return { result: '1/2-1/2', text: 'Draw — threefold repetition' };
  if (board.isInsufficientMaterial()) return { result: '1/2-1/2', text: 'Draw — insufficient material' };
  return { result: '1/2-1/2', text: 'Draw' };
}

function computeMaterialSummary(board: Chess) {
  const startCounts: Record<'p' | 'n' | 'b' | 'r' | 'q', number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const currentW: Record<'p' | 'n' | 'b' | 'r' | 'q', number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const currentB: Record<'p' | 'n' | 'b' | 'r' | 'q', number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };

  for (const row of board.board()) {
    for (const sq of row) {
      if (!sq || sq.type === 'k') continue;
      const pt = sq.type as 'p' | 'n' | 'b' | 'r' | 'q';
      if (sq.color === 'w') currentW[pt] += 1;
      else currentB[pt] += 1;
    }
  }

  const weights: Record<'p' | 'n' | 'b' | 'r' | 'q', number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
  const order: Array<'q' | 'r' | 'b' | 'n' | 'p'> = ['q', 'r', 'b', 'n', 'p'];
  const whiteCap: Array<'p' | 'n' | 'b' | 'r' | 'q'> = [];
  const blackCap: Array<'p' | 'n' | 'b' | 'r' | 'q'> = [];
  let wPts = 0;
  let bPts = 0;

  for (const pt of order) {
    wPts += currentW[pt] * weights[pt];
    bPts += currentB[pt] * weights[pt];
    const lostB = Math.max(0, startCounts[pt] - currentB[pt]);
    const lostW = Math.max(0, startCounts[pt] - currentW[pt]);
    for (let i = 0; i < lostB; i++) whiteCap.push(pt);
    for (let i = 0; i < lostW; i++) blackCap.push(pt);
  }

  return {
    whiteCap,
    blackCap,
    whiteLead: Math.max(0, wPts - bPts),
    blackLead: Math.max(0, bPts - wPts)
  };
}

/** Watch two engines battle each other from any strength pairing with Play-AI parity. */
export const EngineMatch: React.FC = () => {
  const { theme, settings } = useAppTheme();
  const { hideBoardPlating } = useBoardRuntime();
  const { openMoreSheet } = useMobileShell();
  const viewRef = useSpatialView<HTMLDivElement>();
  const {
    height: viewportHeight,
    isPhone: isPhoneViewport,
    isTablet: isTabletViewport,
    isTabletLandscape
  } = useViewportInfo();
  useImmersiveBoardMode(isPhoneViewport);

  const [moves, setMoves] = useState<PlayedMove[]>([]);
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [whiteElo, setWhiteElo] = useState(2200);
  const [blackElo, setBlackElo] = useState(2200);
  const [speedMs, setSpeedMs] = useState<number>(700);
  const [running, setRunning] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const [outcome, setOutcome] = useState<MatchOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [liveEvalCp, setLiveEvalCp] = useState(0);
  const [liveEvalDepth, setLiveEvalDepth] = useState<number | undefined>(undefined);
  const [liveEvalNps, setLiveEvalNps] = useState<number | undefined>(undefined);
  const [liveTopLines, setLiveTopLines] = useState<EngineLine[]>([]);
  const [isEvaluating, setIsEvaluating] = useState(false);

  const [mobileSheet, setMobileSheet] = useState<'none' | 'setup' | 'moves'>('none');
  const [tabletRightTab, setTabletRightTab] = useState<'moves' | 'setup'>('moves');

  const matchSessionRef = useRef(0);
  const movesRef = useRef<PlayedMove[]>(moves);
  movesRef.current = moves;

  const liveFen = moves.length > 0 ? moves[moves.length - 1].fenAfter : INITIAL_FEN;
  const displayedPly =
    reviewPly === null ? moves.length : Math.max(0, Math.min(moves.length, reviewPly));
  const displayedFen = displayedPly > 0 ? moves[displayedPly - 1].fenAfter : INITIAL_FEN;
  const displayedBoard = useMemo(() => new Chess(displayedFen), [displayedFen]);
  const displayedLastMove = displayedPly > 0 ? moves[displayedPly - 1] : null;
  const isInspectingHistory = reviewPly !== null;

  const evalHidden = settings.evalBarPosition === 'hidden';
  const displayedEvalCp = isInspectingHistory
    ? displayedPly > 0
      ? moves[displayedPly - 1].evalCp
      : 0
    : liveEvalCp;
  const displayedGameOverResult: GameOverResult | null =
    outcome && (!isInspectingHistory || displayedPly >= moves.length) ? outcome.result : null;

  const activeTurn: PieceColor = displayedBoard.turn();
  const topSideColor: PieceColor = isFlipped ? 'w' : 'b';
  const bottomSideColor: PieceColor = isFlipped ? 'b' : 'w';

  const materialSummary = useMemo(() => computeMaterialSummary(displayedBoard), [displayedBoard]);
  const topCaptured = topSideColor === 'w' ? materialSummary.whiteCap : materialSummary.blackCap;
  const topLead = topSideColor === 'w' ? materialSummary.whiteLead : materialSummary.blackLead;
  const bottomCaptured = bottomSideColor === 'w' ? materialSummary.whiteCap : materialSummary.blackCap;
  const bottomLead = bottomSideColor === 'w' ? materialSummary.whiteLead : materialSummary.blackLead;

  const detectedOpening = useMemo(
    () => detectOpening(moves.map(m => m.san)),
    [moves]
  );

  const tickerMoves = useMemo<TickerMoveItem[]>(
    () =>
      moves.map((m, idx) => ({
        plyIndex: idx,
        moveNumberLabel: idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}.` : undefined,
        san: m.san
      })),
    [moves]
  );

  const evaluateMoveSnapshot = useCallback(
    (boardAfter: Chess, plyIndex: number, sessionId: number) => {
      if (settings.evalBarPosition === 'hidden') return;
      if (boardAfter.isCheckmate()) {
        const mateCp = boardAfter.turn() === 'w' ? -MATE_SCORE_BASE : MATE_SCORE_BASE;
        setLiveEvalCp(mateCp);
        setLiveTopLines([]);
        setMoves(prev =>
          prev.map((m, i) => (i === plyIndex ? { ...m, evalCp: mateCp } : m))
        );
        return;
      }
      if (boardAfter.isDraw()) {
        setLiveEvalCp(0);
        setLiveTopLines([]);
        setMoves(prev => prev.map((m, i) => (i === plyIndex ? { ...m, evalCp: 0 } : m)));
        return;
      }

      setIsEvaluating(true);
      void engineTopLines(boardAfter.fen(), 10, 3, 450, { variant: 'standard' })
        .then(lines => {
          if (matchSessionRef.current !== sessionId) return;
          if (lines.length > 0) {
            const top = lines[0];
            setLiveEvalCp(top.scoreCp);
            if (top.depth) setLiveEvalDepth(top.depth);
            setLiveEvalNps(top.nps);
            setLiveTopLines(lines.slice(0, 3));
            setMoves(prev =>
              prev.map((m, i) => (i === plyIndex ? { ...m, evalCp: top.scoreCp } : m))
            );
          }
        })
        .catch((err: unknown) => {
          console.warn('[EngineMatch] Live evaluation request failed:', err);
        })
        .finally(() => {
          if (matchSessionRef.current === sessionId) setIsEvaluating(false);
        });
    },
    [settings.evalBarPosition]
  );

  useEffect(() => {
    if (!running || outcome) return;
    let cancelled = false;
    const sessionId = matchSessionRef.current;

    const timer = window.setTimeout(async () => {
      if (cancelled || matchSessionRef.current !== sessionId) return;
      const currentList = movesRef.current;
      const fenNow = currentList.length > 0 ? currentList[currentList.length - 1].fenAfter : INITIAL_FEN;
      const game = new Chess(fenNow);
      const ended = resolveOutcome(game);
      if (ended) {
        setOutcome(ended);
        setRunning(false);
        return;
      }

      setThinking(true);
      try {
        const bot = createCustomBotProfile(game.turn() === 'w' ? whiteElo : blackElo);
        const move = await engineGetAIMove(game, bot);
        if (cancelled || matchSessionRef.current !== sessionId) return;
        if (!move) {
          setOutcome({ result: '1/2-1/2', text: 'Game over' });
          setRunning(false);
          return;
        }
        const played = game.move(move);
        const nextFen = game.fen();
        const nextIndex = currentList.length;
        const entry: PlayedMove = {
          san: played.san,
          from: played.from as Square,
          to: played.to as Square,
          fenAfter: nextFen,
          evalCp: liveEvalCp
        };
        setMoves(prev => [...prev, entry]);
        if (played.san.includes('#') || played.san.includes('+')) sounds.playCheck();
        else if (played.san.includes('x')) sounds.playCapture();
        else sounds.playMove();

        evaluateMoveSnapshot(game, nextIndex, sessionId);

        const finished = resolveOutcome(game);
        if (finished) {
          setOutcome(finished);
          setRunning(false);
        }
      } catch {
        if (!cancelled && matchSessionRef.current === sessionId) {
          setError('The engine stopped responding. Adjust strength and try again.');
          setRunning(false);
        }
      } finally {
        if (!cancelled && matchSessionRef.current === sessionId) {
          setThinking(false);
        }
      }
    }, speedMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [running, liveFen, whiteElo, blackElo, speedMs, outcome, liveEvalCp, evaluateMoveSnapshot]);

  const resetMatch = useCallback((startImmediately = false) => {
    matchSessionRef.current += 1;
    setRunning(startImmediately);
    setThinking(false);
    setIsEvaluating(false);
    setMoves([]);
    setReviewPly(null);
    setLiveEvalCp(0);
    setLiveEvalDepth(undefined);
    setLiveEvalNps(undefined);
    setLiveTopLines([]);
    setOutcome(null);
    setError(null);
  }, []);

  const handleToggleRun = () => {
    if (outcome) {
      resetMatch(true);
      return;
    }
    if (!running && isInspectingHistory) {
      setReviewPly(null);
    }
    setRunning(r => !r);
  };

  const handleSelectPly = (plyIndex: number) => {
    setRunning(false);
    setReviewPly(plyIndex + 1 >= moves.length ? null : plyIndex + 1);
  };

  const handlePrevPly = () => {
    setRunning(false);
    setReviewPly(Math.max(0, displayedPly - 1));
  };

  const handleNextPly = () => {
    setRunning(false);
    const next = Math.min(moves.length, displayedPly + 1);
    setReviewPly(next >= moves.length ? null : next);
  };

  const paceLabel = SPEED_OPTIONS.find(s => s.ms === speedMs)?.label ?? 'Normal';

  // Exact PlayView board sizing math so Phone, Tablet, and Desktop match 1:1
  const configuredBoardPx = getBoardMaxWidthPx(settings.boardSize);
  const effectiveConfiguredBoardPx = isTabletViewport
    ? Math.min(configuredBoardPx, isTabletLandscape ? 460 : 510)
    : configuredBoardPx;
  const viewportOffsetPx = isTabletViewport
    ? computeLockedBoardOffsetPx('tablet', viewportHeight, {
        hasEvalBar: !evalHidden,
        hasSecondaryBanner: Boolean(error),
        tabletLandscape: isTabletLandscape,
        hasNoPlating: hideBoardPlating
      })
    : 228;
  const phoneLockedBoardOffsetPx = computeLockedBoardOffsetPx('phone', viewportHeight, {
    hasEvalBar: !evalHidden,
    hasSecondaryBanner: Boolean(error),
    hasNoPlating: hideBoardPlating
  });
  const effectiveBoardMaxCss =
    !isPhoneViewport && (settings.boardSize || 100) <= 100
      ? `min(${effectiveConfiguredBoardPx}px, max(240px, calc(100dvh - ${viewportOffsetPx}px)))`
      : `${effectiveConfiguredBoardPx}px`;
  const boardPlateStyle: React.CSSProperties = isPhoneViewport
    ? {}
    : {
        maxWidth: `calc(${effectiveBoardMaxCss} + ${evalHidden || isTabletViewport ? 0 : 48}px)`
      };

  const renderSidePlate = (
    sideColor: PieceColor,
    captured: Array<'p' | 'n' | 'b' | 'r' | 'q'>,
    lead: number,
    compactEdge = false
  ) => {
    const isWhiteSide = sideColor === 'w';
    const isTurnActive = activeTurn === sideColor && !displayedGameOverResult;
    const sideElo = isWhiteSide ? whiteElo : blackElo;
    const avatarPx = compactEdge ? 28 : 34;

    const plateBackground = theme.cardHex;
    const plateTextPrimary = theme.textPrimary;
    const plateTextSecondary = theme.textSecondary;
    const plateTextMuted = theme.textMutedHex;
    const plateIdleBorder = theme.cardBorderHex;
    const plateInactiveBadgeBg = theme.cardSecondaryHex;
    const plateInactiveBadgeBorder = theme.cardBorderHex;

    const isTopPlate = sideColor === topSideColor;
    const isBottomPlate = sideColor === bottomSideColor;

    const statusBadgeText = displayedGameOverResult
      ? displayedGameOverResult === '1/2-1/2'
        ? 'DRAW'
        : (displayedGameOverResult === '1-0' && isWhiteSide) ||
          (displayedGameOverResult === '0-1' && !isWhiteSide)
        ? 'WINNER'
        : 'LOSS'
      : isTurnActive
      ? running
        ? 'TURN'
        : 'READY'
      : 'WAIT';

    return (
      <div
        className={`w-full flex items-center justify-between gap-2.5 transition-colors duration-150 relative z-20 ${
          compactEdge ? 'px-3 py-1.5 h-[48px]' : 'px-3.5 py-2 min-h-[54px] rounded-xl'
        }`}
        style={{
          ...(compactEdge ? {} : boardPlateStyle),
          backgroundColor: plateBackground,
          borderStyle: 'solid',
          borderTopWidth: compactEdge ? '1px' : '2px',
          borderRightWidth: compactEdge ? '0px' : '2px',
          borderBottomWidth: compactEdge ? '1px' : '2px',
          borderLeftWidth: '4px',
          borderTopColor: isTurnActive ? theme.accentHex : plateIdleBorder,
          borderRightColor: isTurnActive ? theme.accentHex : plateIdleBorder,
          borderBottomColor: isTurnActive ? theme.accentHex : plateIdleBorder,
          borderLeftColor: isWhiteSide ? '#EAE8E1' : '#55514b',
          boxShadow: !compactEdge && isTurnActive ? `inset 0 0 0 1px ${theme.accentHex}33` : 'none',
          height: '48px',
          ...(isTopPlate ? { marginTop: '-3px', marginBottom: '-5px' } : {}),
          ...(isBottomPlate ? { marginLeft: '0px', marginTop: '-5px' } : {})
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="shrink-0 rounded-lg border flex items-center justify-center p-1"
            style={{
              width: avatarPx,
              height: avatarPx,
              backgroundColor: isWhiteSide ? '#F0EFEA' : '#12110F',
              borderColor: isTurnActive ? theme.accentHex : plateIdleBorder
            }}
          >
            <ChessPieceIcon
              type="k"
              color={sideColor}
              set={settings.pieceSet}
              kingFinial={settings.kingFinial}
            />
          </div>

          <div className="min-w-0 flex flex-col justify-center">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="font-display font-bold text-[13px] sm:text-sm tracking-tight truncate leading-tight"
                style={{ color: plateTextPrimary }}
              >
                {isWhiteSide ? 'White Engine' : 'Black Engine'}
              </span>
              <span
                className="font-mono text-[11px] font-bold tabular-nums shrink-0"
                style={{ color: isTurnActive ? plateTextSecondary : plateTextMuted }}
              >
                {sideElo}
              </span>
            </div>

            {(captured.length > 0 || isTurnActive) && (
              <div className="flex items-center gap-1 mt-0.5 min-h-[14px]">
                {captured.length > 0 ? (
                  <div className="flex items-center gap-0.5 shrink-0">
                    {captured.slice(0, compactEdge ? 6 : 8).map((pt, idx) => (
                      <div key={idx} className="w-3.5 h-3.5">
                        <ChessPieceIcon
                          type={pt}
                          color={sideColor === 'w' ? 'b' : 'w'}
                          set={settings.pieceSet}
                        />
                      </div>
                    ))}
                    {lead > 0 && (
                      <span
                        className="text-[10px] font-mono font-bold ml-0.5 tabular-nums"
                        style={{ color: plateTextSecondary }}
                      >
                        +{lead}
                      </span>
                    )}
                  </div>
                ) : (
                  <span
                    className="text-[10px] font-semibold tracking-wide uppercase leading-none"
                    style={{
                      color: plateTextMuted
                    }}
                  >
                    {isTurnActive ? 'To move' : isWhiteSide ? 'White' : 'Black'}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div
          className="min-w-[78px] sm:min-w-[88px] px-3 sm:px-3.5 py-1.5 rounded-lg font-mono font-extrabold text-[12px] sm:text-xs tabular-nums tracking-wider shrink-0 flex items-center justify-center gap-1.5 transition-colors duration-150 border"
          style={{
            backgroundColor: isTurnActive ? theme.accentHex : plateInactiveBadgeBg,
            color: isTurnActive ? theme.accentTextHex : plateTextSecondary,
            borderColor: isTurnActive ? theme.accentHex : plateInactiveBadgeBorder
          }}
        >
          <span>{statusBadgeText}</span>
        </div>
      </div>
    );
  };

  const selectStyle: React.CSSProperties = {
    backgroundColor: theme.cardSecondaryHex,
    borderColor: theme.cardBorderHex,
    color: theme.textPrimary
  };

  const renderMatchupCard = () => (
    <div
      className="gm-panel rounded-xl p-3.5 border flex flex-col gap-3 shrink-0"
      style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider"
          style={{ color: theme.textMutedHex }}
        >
          <Swords className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
          <span>Engine Matchup</span>
        </span>
        <span className="text-[11px] font-mono font-bold tabular-nums" style={{ color: theme.accentHex }}>
          {whiteElo} vs {blackElo}
        </span>
      </div>

      <label className="flex items-center justify-between gap-2 text-xs" style={{ color: theme.textSecondary }}>
        <span className="font-semibold">White Engine</span>
        <select
          value={whiteElo}
          onChange={e => {
            setWhiteElo(Number(e.target.value));
            resetMatch(false);
          }}
          className="px-2.5 py-1.5 min-h-[38px] rounded-lg border text-xs font-mono font-bold cursor-pointer"
          style={selectStyle}
        >
          {ELO_OPTIONS.map(elo => (
            <option key={elo} value={elo}>
              {elo} Elo
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center justify-between gap-2 text-xs" style={{ color: theme.textSecondary }}>
        <span className="font-semibold">Black Engine</span>
        <select
          value={blackElo}
          onChange={e => {
            setBlackElo(Number(e.target.value));
            resetMatch(false);
          }}
          className="px-2.5 py-1.5 min-h-[38px] rounded-lg border text-xs font-mono font-bold cursor-pointer"
          style={selectStyle}
        >
          {ELO_OPTIONS.map(elo => (
            <option key={elo} value={elo}>
              {elo} Elo
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center justify-between gap-2 text-xs" style={{ color: theme.textSecondary }}>
        <span className="font-semibold">Pace</span>
        <div className="flex gap-1">
          {SPEED_OPTIONS.map(opt => (
            <button
              key={opt.ms}
              type="button"
              onClick={() => setSpeedMs(opt.ms)}
              className={`${
                speedMs === opt.ms ? 'gm-3d-btn gm-3d-compact' : 'gm-3d-btn-surface gm-3d-compact'
              } min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer`}
              style={
                speedMs === opt.ms
                  ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                  : { backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textSecondary }
              }
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <DlcPackBanner packId="maia3_79m" compact onOpenPacks={() => setMobileSheet('none')} />
    </div>
  );

  const renderMoveLedgerBody = () => (
    <>
      {moves.length === 0 ? (
        <p className="text-xs py-3 leading-relaxed" style={{ color: theme.textMutedHex }}>
          Press <strong>Start</strong> to watch the engines duel move by move. Adjust either engine rating anytime to reset.
        </p>
      ) : (
        <div className="grid grid-cols-[2.5rem_1fr_1fr] gap-x-1.5 gap-y-1 overflow-y-auto font-mono text-xs pr-1 flex-1 min-h-0">
          {Array.from({ length: Math.ceil(moves.length / 2) }).map((_, row) => {
            const wIdx = row * 2;
            const bIdx = row * 2 + 1;
            const wMove = moves[wIdx];
            const bMove = moves[bIdx];
            const wActive = displayedPly === wIdx + 1;
            const bActive = displayedPly === bIdx + 1;
            return (
              <React.Fragment key={row}>
                <span className="py-1 text-right pr-1 tabular-nums" style={{ color: theme.textMutedHex }}>
                  {row + 1}.
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectPly(wIdx)}
                  className="text-left px-2 py-1 rounded-md font-semibold transition cursor-pointer truncate"
                  style={{
                    backgroundColor: wActive ? theme.accentHex : 'transparent',
                    color: wActive ? theme.accentTextHex : theme.textPrimary
                  }}
                >
                  {wMove?.san}
                </button>
                {bMove ? (
                  <button
                    type="button"
                    onClick={() => handleSelectPly(bIdx)}
                    className="text-left px-2 py-1 rounded-md font-semibold transition cursor-pointer truncate"
                    style={{
                      backgroundColor: bActive ? theme.accentHex : 'transparent',
                      color: bActive ? theme.accentTextHex : theme.textSecondary
                    }}
                  >
                    {bMove.san}
                  </button>
                ) : (
                  <span />
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {outcome && (
        <div
          className="mt-2 pt-2.5 border-t flex items-center justify-between gap-2 text-xs font-bold shrink-0"
          style={{ borderColor: theme.cardBorderHex, color: theme.accentHex }}
        >
          <span className="truncate">{outcome.text}</span>
          <span className="font-mono shrink-0">{outcome.result}</span>
        </div>
      )}
    </>
  );

  // ---- PHONE IMMERSIVE WORKSPACE (<640px) ----
  if (isPhoneViewport) {
    const activePlyNum = displayedPly - 1;
    const statusSubtitle = error
      ? error
      : outcome
      ? outcome.text
      : isInspectingHistory
      ? `Review · Move ${displayedPly}/${moves.length}`
      : detectedOpening
      ? `${paceLabel} · ${detectedOpening.eco} ${detectedOpening.name}`
      : `${paceLabel} · ${activeTurn === 'w' ? 'White' : 'Black'} to move`;

    return (
      <div
        ref={viewRef}
        className="h-[100dvh] flex flex-col justify-between overflow-hidden select-none"
        style={{ color: theme.textPrimary }}
      >
        <MobileBoardTopBar
          backIcon="menu"
          backAriaLabel="Open navigation & tools"
          onBack={openMoreSheet}
          onTitleClick={() => setMobileSheet('setup')}
          title={
            <>
              <span className="truncate">Engine Match</span>
              <span className="font-mono text-[11px] font-bold shrink-0 tabular-nums" style={{ color: theme.accentHex }}>
                {whiteElo} vs {blackElo}
              </span>
            </>
          }
          subtitle={statusSubtitle}
          rightContent={
            <>
              <button
                type="button"
                onClick={() => setMobileSheet('setup')}
                aria-label="Engine Matchup Setup"
                className="w-11 h-11 rounded-xl flex items-center justify-center active:scale-95 transition-transform"
                style={{ color: theme.accentHex }}
              >
                <Cpu className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => resetMatch(false)}
                aria-label="Reset Engine Match"
                className="w-11 h-11 rounded-xl flex items-center justify-center active:scale-95 transition-transform"
                style={{ color: theme.accentHex }}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          }
        />

        {/* Horizontal Evaluation Bar */}
        {!evalHidden && (
          <div className="w-full px-2 pt-1 pb-0.5 shrink-0">
            <EvalBar
              scoreCp={displayedEvalCp}
              isFlipped={isFlipped}
              isEvaluating={isEvaluating || thinking}
              engineDepth={liveEvalDepth}
              gameOverResult={displayedGameOverResult}
              position={settings.evalBarPosition}
              horizontal
            />
          </div>
        )}

        {/* Horizontal SAN Move Ticker */}
        <HorizontalMoveTicker
          moves={tickerMoves}
          activePlyIndex={activePlyNum}
          emptyLabel={`Standard Chess · ${whiteElo} vs ${blackElo}`}
          onSelectPly={handleSelectPly}
          onPrev={handlePrevPly}
          onNext={handleNextPly}
          canPrev={displayedPly > 0}
          canNext={isInspectingHistory && displayedPly < moves.length}
          onOpenMoveList={() => setMobileSheet('moves')}
        />

        {/* Edge-to-Edge Board Stage */}
        <div className="flex-1 min-h-0 flex flex-col justify-start pt-0.5 gap-1 overflow-hidden">
          {renderSidePlate(topSideColor, topCaptured, topLead, true)}

          <div className="w-full flex items-center justify-center shrink-0">
            <ChessBoard
              chess={displayedBoard}
              isFlipped={isFlipped}
              theme={settings.boardTheme}
              basicClassicBoardId={settings.basicClassicBoardId}
              pieceSet={settings.pieceSet}
              showCoordinates={settings.showCoordinates}
              bestMoveArrow={displayedLastMove ? { from: displayedLastMove.from, to: displayedLastMove.to } : null}
              disabled
              maxViewportHeightOffsetPx={phoneLockedBoardOffsetPx}
              edgeToEdge
              isCheckmate={Boolean(displayedGameOverResult && displayedBoard.isCheckmate())}
            />
          </div>

          {renderSidePlate(bottomSideColor, bottomCaptured, bottomLead, true)}

          {error && (
            <div
              role="alert"
              className="mx-2 px-2.5 py-1 rounded-xl border flex items-center justify-between gap-2 text-xs shrink-0 min-h-[44px]"
              style={{
                backgroundColor: 'rgba(244, 63, 94, 0.14)',
                borderColor: 'rgba(244, 63, 94, 0.45)',
                color: '#fecdd3'
              }}
            >
              <span className="truncate font-semibold">{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold bg-rose-500/20 text-rose-200 shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        {/* Native 5-Button Contextual Dock (Setup, Start/Pause, Flip, Moves, Reset) */}
        <MobileActionBar
          items={[
            {
              id: 'setup',
              label: 'Setup',
              icon: <SlidersHorizontal className="w-4 h-4" />,
              active: mobileSheet === 'setup',
              onClick: () => setMobileSheet(s => (s === 'setup' ? 'none' : 'setup'))
            },
            {
              id: 'toggle',
              label: running ? 'Pause' : outcome ? 'New' : 'Start',
              icon: running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />,
              tone: 'accent',
              onClick: handleToggleRun
            },
            {
              id: 'flip',
              label: 'Flip',
              icon: <ArrowUpDown className="w-4 h-4" />,
              active: isFlipped,
              onClick: () => setIsFlipped(f => !f)
            },
            {
              id: 'moves',
              label: 'Moves',
              icon: <List className="w-4 h-4" />,
              active: mobileSheet === 'moves',
              badgeDot: moves.length > 0 && (isInspectingHistory || Boolean(outcome)),
              onClick: () => setMobileSheet(s => (s === 'moves' ? 'none' : 'moves'))
            },
            {
              id: 'reset',
              label: 'Reset',
              icon: <RotateCcw className="w-4 h-4" />,
              disabled: moves.length === 0 && !running && !outcome,
              onClick: () => resetMatch(false)
            }
          ]}
        />

        {/* Mobile Setup Bottom Sheet */}
        <MobileBottomSheet
          open={mobileSheet === 'setup'}
          onClose={() => setMobileSheet('none')}
          title="Engine Match Setup"
          subtitle={`${whiteElo} Elo vs ${blackElo} Elo · ${paceLabel}`}
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: theme.textSecondary }}>
                <span>White Engine</span>
                <span className="font-mono font-bold" style={{ color: theme.accentHex }}>{whiteElo} Elo</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {ELO_OPTIONS.map(elo => (
                  <button
                    key={elo}
                    type="button"
                    onClick={() => {
                      setWhiteElo(elo);
                      resetMatch(false);
                    }}
                    className="min-h-[40px] rounded-xl border text-xs font-mono font-bold transition"
                    style={
                      whiteElo === elo
                        ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                        : selectStyle
                    }
                  >
                    {elo}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: theme.textSecondary }}>
                <span>Black Engine</span>
                <span className="font-mono font-bold" style={{ color: theme.accentHex }}>{blackElo} Elo</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {ELO_OPTIONS.map(elo => (
                  <button
                    key={elo}
                    type="button"
                    onClick={() => {
                      setBlackElo(elo);
                      resetMatch(false);
                    }}
                    className="min-h-[40px] rounded-xl border text-xs font-mono font-bold transition"
                    style={
                      blackElo === elo
                        ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                        : selectStyle
                    }
                  >
                    {elo}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold" style={{ color: theme.textSecondary }}>
                Move Pace
              </span>
              <div className="grid grid-cols-3 gap-2">
                {SPEED_OPTIONS.map(opt => (
                  <button
                    key={opt.ms}
                    type="button"
                    onClick={() => setSpeedMs(opt.ms)}
                    className="min-h-[44px] rounded-xl border text-xs font-bold transition"
                    style={
                      speedMs === opt.ms
                        ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                        : selectStyle
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsFlipped(f => !f);
                  setMobileSheet('none');
                }}
                className="min-h-[46px] rounded-xl border flex items-center justify-center gap-2 text-xs font-bold"
                style={selectStyle}
              >
                <ArrowUpDown className="w-4 h-4" />
                <span>Flip Board</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileSheet('none');
                  if (outcome) resetMatch(true);
                  else setRunning(true);
                }}
                className="min-h-[46px] rounded-xl flex items-center justify-center gap-2 text-xs font-bold"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                <Play className="w-4 h-4" />
                <span>{outcome ? 'New Match' : running ? 'Continue' : 'Start Match'}</span>
              </button>
            </div>
          </div>
        </MobileBottomSheet>

        {/* Mobile Move List Bottom Sheet */}
        <MobileBottomSheet
          open={mobileSheet === 'moves'}
          onClose={() => setMobileSheet('none')}
          title={`Moves (${moves.length})`}
          subtitle={outcome ? outcome.text : `${whiteElo} vs ${blackElo}`}
          headerRight={
            isInspectingHistory ? (
              <button
                type="button"
                onClick={() => {
                  setReviewPly(null);
                  setMobileSheet('none');
                }}
                className="min-h-[36px] px-3 rounded-lg text-xs font-bold"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                Live
              </button>
            ) : undefined
          }
        >
          <div className="flex flex-col max-h-[56dvh]">{renderMoveLedgerBody()}</div>
        </MobileBottomSheet>
      </div>
    );
  }

  // ---- TABLET & DESKTOP ARENA (Play AI Two-Column Parity) ----
  return (
    <div
      ref={viewRef}
      className={`gm-stage flex flex-col gap-2.5 max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-2 ${
        isTabletViewport && isTabletLandscape
          ? 'h-[calc(100dvh-56px)] overflow-hidden'
          : 'lg:flex lg:items-center lg:justify-center lg:gap-6 lg:max-w-[1200px] lg:mx-auto lg:w-full lg:h-[calc(100dvh-80px)] lg:max-h-[calc(100dvh-80px)] lg:overflow-hidden lg:pb-2'
      }`}
      style={{ color: theme.textPrimary }}
    >
      {/* Top Match Summary & Quick Controls Bar (matches PlayView top setup bar) */}
      <div
        data-gm-enter
        className={`gm-panel flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-xl px-3.5 border lg:h-12 lg:py-1 lg:shrink-0 lg:max-w-[1200px] lg:mx-auto lg:w-full ${
          isTabletViewport ? 'py-1.5' : 'py-2'
        }`}
        style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: `${theme.accentHex}18`,
              borderColor: `${theme.accentHex}55`,
              color: theme.accentHex
            }}
          >
            <Cpu className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-display font-bold text-sm tracking-tight whitespace-nowrap">
                Engine vs Engine
              </span>
              <span className="font-mono text-xs font-bold tabular-nums whitespace-nowrap" style={{ color: theme.accentHex }}>
                {whiteElo} vs {blackElo}
              </span>
            </div>
            <p className="text-xs flex items-center gap-1.5 truncate" style={{ color: theme.textSecondary }}>
              <span className="font-mono font-semibold">{paceLabel}</span>
              <span>·</span>
              <span>
                {outcome
                  ? outcome.text
                  : isInspectingHistory
                  ? `Review Move ${displayedPly}/${moves.length}`
                  : `${activeTurn === 'w' ? 'White' : 'Black'} to move`}
              </span>
              {detectedOpening && (
                <span className="hidden md:inline-flex items-center gap-1 whitespace-nowrap">
                  <span>·</span>
                  <BookOpen className="w-3 h-3 shrink-0" style={{ color: theme.accentHex }} />
                  <span className="font-mono font-bold" style={{ color: theme.accentHex }}>
                    {detectedOpening.eco}
                  </span>
                  <span>{detectedOpening.name}</span>
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsFlipped(f => !f)}
            className="gm-3d-btn-surface flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition hover:opacity-85 whitespace-nowrap cursor-pointer"
            style={selectStyle}
            title="Flip Board"
          >
            <ArrowUpDown className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
            <span>Flip</span>
          </button>

          <button
            type="button"
            onClick={() => resetMatch(false)}
            disabled={moves.length === 0 && !running && !outcome}
            className="gm-3d-btn-surface flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition hover:opacity-85 disabled:opacity-40 whitespace-nowrap cursor-pointer"
            style={selectStyle}
            title="Reset Match"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleToggleRun}
            className="gm-3d-btn flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold text-xs transition hover:opacity-90 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{running ? 'Pause' : outcome ? 'New Match' : 'Start Match'}</span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Board Arena */}
      <div
        className={`grid grid-cols-1 md:grid-cols-12 gap-3 lg:gap-6 items-center justify-center lg:flex-1 lg:min-h-0 lg:w-full lg:flex lg:flex-row lg:items-center lg:justify-center lg:gap-6 ${
          isTabletViewport && isTabletLandscape ? 'flex-1 min-h-0 overflow-hidden' : ''
        }`}
      >
        {/* Left Board Column */}
        <div className="md:col-span-7 lg:w-fit lg:shrink-0 lg:h-full lg:flex lg:flex-col lg:items-stretch lg:justify-between lg:min-h-0 flex flex-col items-center gap-2">
          {/* Tablet Horizontal SAN Ribbon */}
          {isTabletViewport && (
            <div className="w-full rounded-xl overflow-hidden border" style={{ ...boardPlateStyle, borderColor: theme.cardBorderHex }}>
              <HorizontalMoveTicker
                moves={tickerMoves}
                activePlyIndex={displayedPly - 1}
                emptyLabel={`Standard Chess · ${whiteElo} vs ${blackElo}`}
                onSelectPly={handleSelectPly}
                onPrev={handlePrevPly}
                onNext={handleNextPly}
                canPrev={displayedPly > 0}
                canNext={isInspectingHistory && displayedPly < moves.length}
                onOpenMoveList={() => setTabletRightTab('moves')}
              />
            </div>
          )}

          {/* Top Engine Plate */}
          <div className="w-full shrink-0 h-11">{renderSidePlate(topSideColor, topCaptured, topLead, false)}</div>

          {/* EvalBar + ChessBoard */}
          <div
            className="flex flex-col items-center justify-center gap-1.5 w-fit mx-auto lg:flex-1 lg:min-h-0 lg:my-1 aspect-square lg:aspect-auto lg:h-auto lg:max-h-full"
            style={
              isTabletViewport
                ? {
                    width: '100%',
                    maxWidth: isTabletLandscape
                      ? `min(510px, max(240px, calc(100dvh - ${viewportOffsetPx + 142}px)))`
                      : '510px'
                  }
                : { width: `calc(${effectiveBoardMaxCss} + ${evalHidden ? 0 : 44}px)` }
            }
          >
            <div className="flex items-center justify-center gap-3 w-full lg:justify-between">
              {!isTabletViewport && !evalHidden && settings.evalBarPosition === 'left' && (
                <EvalBar
                  scoreCp={displayedEvalCp}
                  isFlipped={isFlipped}
                  isEvaluating={isEvaluating || thinking}
                  engineDepth={liveEvalDepth}
                  gameOverResult={displayedGameOverResult}
                  position={settings.evalBarPosition}
                />
              )}

              <ChessBoard
                chess={displayedBoard}
                isFlipped={isFlipped}
                theme={settings.boardTheme}
                basicClassicBoardId={settings.basicClassicBoardId}
                pieceSet={settings.pieceSet}
                showCoordinates={settings.showCoordinates}
                bestMoveArrow={displayedLastMove ? { from: displayedLastMove.from, to: displayedLastMove.to } : null}
                disabled
                maxViewportHeightOffsetPx={viewportOffsetPx}
                edgeToEdge={false}
                isCheckmate={Boolean(displayedGameOverResult && displayedBoard.isCheckmate())}
              />

              {!isTabletViewport && !evalHidden && settings.evalBarPosition === 'right' && (
                <EvalBar
                  scoreCp={displayedEvalCp}
                  isFlipped={isFlipped}
                  isEvaluating={isEvaluating || thinking}
                  engineDepth={liveEvalDepth}
                  gameOverResult={displayedGameOverResult}
                  position={settings.evalBarPosition}
                />
              )}
            </div>
          </div>

          {/* Bottom Engine Plate */}
          <div className="w-full shrink-0 h-11">{renderSidePlate(bottomSideColor, bottomCaptured, bottomLead, false)}</div>

          {error && (
            <div
              role="alert"
              className="w-full rounded-xl border px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
              style={{
                ...boardPlateStyle,
                backgroundColor: 'rgba(244, 63, 94, 0.12)',
                borderColor: 'rgba(244, 63, 94, 0.45)',
                color: '#fecdd3'
              }}
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-500/20 text-rose-200 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        {/* Right Telemetry, Matchup Controls & Move Ledger Column */}
        <div
          className={`md:col-span-5 lg:col-span-4 lg:w-[340px] lg:shrink-0 flex flex-col gap-3 ${
            isTabletViewport
              ? 'md:max-h-[calc(100dvh-136px)] md:min-h-0'
              : 'lg:h-full lg:max-h-[calc(100dvh-140px)] lg:overflow-y-auto'
          }`}
        >
          {/* 5-Button Action Strip (matches PlayView action strip) */}
          <div
            className="gm-panel rounded-xl p-1.5 sm:p-2 border grid grid-cols-5 gap-1 sm:gap-1.5 shrink-0"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <button
              type="button"
              onClick={handleToggleRun}
              className="gm-3d-tile min-h-[44px] sm:min-h-0 flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[11px] font-semibold transition hover:opacity-85 whitespace-nowrap cursor-pointer"
              style={{ color: theme.accentHex }}
              title={running ? 'Pause Match' : outcome ? 'Start New Match' : 'Start Match'}
            >
              {running ? (
                <Pause className="w-4 h-4" style={{ color: theme.accentHex }} />
              ) : (
                <Play className="w-4 h-4" style={{ color: theme.accentHex }} />
              )}
              <span>{running ? 'Pause' : outcome ? 'New' : 'Start'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFlipped(f => !f)}
              className="gm-3d-tile min-h-[44px] sm:min-h-0 flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[11px] font-semibold transition hover:opacity-80 whitespace-nowrap cursor-pointer"
              style={{ color: theme.textPrimary }}
              title="Flip Board"
            >
              <ArrowUpDown className="w-4 h-4" style={{ color: theme.textSecondary }} />
              <span>Flip</span>
            </button>

            <button
              type="button"
              onClick={handlePrevPly}
              disabled={displayedPly <= 0}
              className="gm-3d-tile min-h-[44px] sm:min-h-0 flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[11px] font-semibold transition hover:opacity-80 disabled:opacity-35 whitespace-nowrap cursor-pointer"
              style={{ color: theme.textPrimary }}
              title="Previous Move"
            >
              <ChevronLeft className="w-4 h-4" style={{ color: theme.textSecondary }} />
              <span>Prev</span>
            </button>

            <button
              type="button"
              onClick={handleNextPly}
              disabled={!isInspectingHistory || displayedPly >= moves.length}
              className="gm-3d-tile min-h-[44px] sm:min-h-0 flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[11px] font-semibold transition hover:opacity-80 disabled:opacity-35 whitespace-nowrap cursor-pointer"
              style={{ color: theme.textPrimary }}
              title="Next Move"
            >
              <ChevronRight className="w-4 h-4" style={{ color: theme.textSecondary }} />
              <span>Next</span>
            </button>

            <button
              type="button"
              onClick={() => resetMatch(false)}
              disabled={moves.length === 0 && !running && !outcome}
              className="gm-3d-tile min-h-[44px] sm:min-h-0 flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[11px] font-semibold transition hover:opacity-80 disabled:opacity-35 whitespace-nowrap cursor-pointer"
              style={{ color: theme.textPrimary }}
              title="Reset Match"
            >
              <RotateCcw className="w-4 h-4" style={{ color: theme.textSecondary }} />
              <span>Reset</span>
            </button>
          </div>

          {/* Tablet Horizontal Evaluation Bar */}
          {isTabletViewport && !evalHidden && (
            <div className="w-full px-1 shrink-0 mb-1">
              <EvalBar
                scoreCp={displayedEvalCp}
                isFlipped={isFlipped}
                isEvaluating={isEvaluating || thinking}
                engineDepth={liveEvalDepth}
                gameOverResult={displayedGameOverResult}
                position="left"
                horizontal
              />
            </div>
          )}

          {/* Tablet Segmented Switcher */}
          {isTabletViewport && (
            <div
              role="tablist"
              aria-label="Engine match workspace panels"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl border shrink-0"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tabletRightTab === 'moves'}
                onClick={() => setTabletRightTab('moves')}
                className="min-h-[38px] px-3 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
                style={
                  tabletRightTab === 'moves'
                    ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                    : { color: theme.textSecondary }
                }
              >
                Moves ({moves.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tabletRightTab === 'setup'}
                onClick={() => setTabletRightTab('setup')}
                className="min-h-[38px] px-3 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
                style={
                  tabletRightTab === 'setup'
                    ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                    : { color: theme.textSecondary }
                }
              >
                Matchup Setup
              </button>
            </div>
          )}

          {/* Engine Matchup Configuration */}
          {(!isTabletViewport || tabletRightTab === 'setup') && renderMatchupCard()}

          {/* Live MultiPV 3 Engine Telemetry */}
          {(!isTabletViewport || tabletRightTab === 'moves') && liveTopLines.length > 0 && !evalHidden && (
            <div
              className="gm-panel rounded-xl px-3.5 py-2.5 border flex flex-col gap-1.5 shrink-0"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                <span className="font-bold uppercase tracking-wider">MultiPV 3 Telemetry</span>
                <span>
                  {liveEvalDepth ? `d${liveEvalDepth}` : ''}
                  {formatNps(liveEvalNps) ? `${liveEvalDepth ? ' · ' : ''}${formatNps(liveEvalNps)}` : ''}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                {liveTopLines.slice(0, 3).map((line, i) => (
                  <div key={`${line.san}-${i}`} className="flex items-baseline gap-2 text-[11px] font-mono">
                    <span
                      className="font-bold tabular-nums min-w-[40px] shrink-0"
                      style={{ color: i === 0 ? theme.accentHex : theme.textSecondary }}
                    >
                      {formatEvaluation(line.scoreCp)}
                    </span>
                    <span className="truncate" style={{ color: theme.textPrimary }}>
                      {line.pvSan.slice(0, 5).join(' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Move Notation Ledger */}
          {(!isTabletViewport || tabletRightTab === 'moves') && (
            <div
              className="gm-panel rounded-xl p-3.5 border flex flex-col h-[244px] sm:flex-1 sm:min-h-[240px] lg:flex-none lg:h-[296px]"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <div
                className="flex items-center justify-between pb-2.5 border-b mb-2 shrink-0"
                style={{ borderColor: theme.cardBorderHex }}
              >
                <span
                  className="text-[11px] font-bold uppercase tracking-wider whitespace-nowrap"
                  style={{ color: theme.textMutedHex }}
                >
                  Moves ({moves.length})
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {isInspectingHistory && (
                    <button
                      type="button"
                      onClick={() => setReviewPly(null)}
                      className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                      style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                    >
                      Live
                    </button>
                  )}
                  <span className="text-[11px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                    {paceLabel}
                  </span>
                </div>
              </div>

              {renderMoveLedgerBody()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import {
  BookOpen,
  Check,
  ChevronRight,
  Cpu,
  Eye,
  GraduationCap,
  Plus,
  RotateCcw,
  Save,
  Star,
  Trash2,
  Undo2,
  X
} from 'lucide-react';
import { ChessBoard, getBoardMaxWidthPx } from './ChessBoard';
import { DlcPackBanner } from './DlcPackBanner';
import {
  InlineRefreshHairline,
  SkeletonText,
  SyncRegion
} from './ui/Skeleton';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import { sounds } from '../utils/sound';
import { formatEvaluation } from '../engine/chessEngine';
import { engineTopLines } from '../engine/engineClient';
import {
  MASTERY_TARGET,
  OPENING_REPERTOIRE,
  OpeningDeviationEvaluation,
  OpeningProgress,
  RepertoireLine,
  evaluateOpeningDeviation,
  isOpeningLineDue,
  loadCustomRepertoire,
  loadOpeningProgress,
  parseSanOrPgnMoves,
  saveCustomRepertoire,
  saveOpeningProgress,
  scheduleOpeningSm2
} from '../engine/openingRepertoire';
import { PieceColor } from '../types/chess';

type TrainerMode = 'learn' | 'drill';
type Feedback = { tone: 'good' | 'warn' | 'info'; text: string } | null;

const BOT_REPLY_DELAY_MS = 450;

function replay(moves: string[]): Chess {
  const board = new Chess();
  for (const san of moves) board.move(san);
  return board;
}

/** from/to squares of a SAN move in a position (for hint arrows). */
function squaresOf(board: Chess, san: string): { from: Square; to: Square } | null {
  try {
    const probe = new Chess(board.fen());
    const m = probe.move(san);
    return { from: m.from, to: m.to };
  } catch {
    return null;
  }
}

function playMoveSound(san: string) {
  if (san.includes('#') || san.includes('+')) sounds.playCheck();
  else if (san.startsWith('O-O')) sounds.playCastle();
  else if (san.includes('x')) sounds.playCapture();
  else sounds.playMove();
}

interface OpeningTrainerProps {
  initialLineRequest?: { lineId: string; contextLabel?: string; key: number } | null;
}

export const OpeningTrainer: React.FC<OpeningTrainerProps> = ({ initialLineRequest = null }) => {
  const { theme, settings } = useAppTheme();
  const { isPhone, isTablet, isTabletLandscape, height: viewportHeight } = useViewportInfo();
  const viewRef = useSpatialView<HTMLDivElement>();
  const [customLines, setCustomLines] = useState<RepertoireLine[]>(() => loadCustomRepertoire());
  const allLines = useMemo(() => [...customLines, ...OPENING_REPERTOIRE], [customLines]);

  const [lineId, setLineId] = useState<string>(() => initialLineRequest?.lineId || allLines[0].id);
  const [deviationBanner, setDeviationBanner] = useState<string | null>(() => initialLineRequest?.contextLabel ?? null);
  const [mode, setMode] = useState<TrainerMode>('learn');
  const [ply, setPly] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [wrongTries, setWrongTries] = useState(0);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isComplete, setIsComplete] = useState(false);
  const [progress, setProgress] = useState<Record<string, OpeningProgress>>(() => loadOpeningProgress());
  const botTimerRef = useRef<number | null>(null);
  const [runId, setRunId] = useState(0);
  const [deviationEval, setDeviationEval] = useState<OpeningDeviationEvaluation | null>(null);
  const [deviationLoading, setDeviationLoading] = useState(false);
  const evalTokenRef = useRef(0);
  const baselineEvalCacheRef = useRef<Map<string, number>>(new Map());

  // Personal Repertoire Builder state
  const [isBuilding, setIsBuilding] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftEco, setDraftEco] = useState('');
  const [draftSide, setDraftSide] = useState<PieceColor>('w');
  const [draftSummary, setDraftSummary] = useState('');
  const [draftMoves, setDraftMoves] = useState<string[]>([]);
  const [pgnPasteText, setPgnPasteText] = useState('');
  const [builderError, setBuilderError] = useState<string | null>(null);

  const line: RepertoireLine = allLines.find(l => l.id === lineId) ?? allLines[0];
  const board = useMemo(() => replay(line.moves.slice(0, ply)), [line, ply]);
  const builderBoard = useMemo(() => replay(draftMoves), [draftMoves]);
  const isUserTurn = !isBuilding && !isComplete && ply < line.moves.length && board.turn() === line.side;
  const userMovesTotal = line.moves.filter((_, i) => (i % 2 === 0 ? 'w' : 'b') === line.side).length;
  const userMovesDone = line.moves.slice(0, ply).filter((_, i) => (i % 2 === 0 ? 'w' : 'b') === line.side).length;

  const resetLine = () => {
    if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    evalTokenRef.current += 1;
    setDeviationLoading(false);
    setDeviationEval(null);
    setPly(0);
    setMistakes(0);
    setWrongTries(0);
    setIsComplete(false);
    setRunId(r => r + 1);
    setFeedback({
      tone: 'info',
      text: line.side === 'w' ? 'You have White. Play the first move of the line.' : 'You have Black. Watch White’s move, then reply.'
    });
  };

  const lastLineReqKeyRef = useRef<number>(initialLineRequest?.key ?? 0);
  useEffect(() => {
    if (!initialLineRequest || initialLineRequest.key === lastLineReqKeyRef.current) return;
    lastLineReqKeyRef.current = initialLineRequest.key;
    const match = allLines.find(l => l.id === initialLineRequest.lineId);
    if (match) {
      setIsBuilding(false);
      setLineId(match.id);
      setMode('drill');
      setDeviationBanner(initialLineRequest.contextLabel ?? `Practicing ${match.name}`);
    }
  }, [initialLineRequest, allLines]);

  useEffect(() => {
    resetLine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineId, mode]);

  useEffect(() => () => {
    evalTokenRef.current += 1;
    if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
  }, []);

  const completeLine = (finalMistakes: number) => {
    setIsComplete(true);
    const perfect = mode === 'drill' && finalMistakes === 0;
    setProgress(prev => {
      const current = prev[line.id];
      const next = {
        ...prev,
        [line.id]: scheduleOpeningSm2(current, finalMistakes, mode === 'drill')
      };
      saveOpeningProgress(next);
      return next;
    });
    setFeedback(
      perfect
        ? { tone: 'good', text: 'Perfect drill — the whole line from memory. Star earned & next SM-2 review scheduled.' }
        : mode === 'learn'
        ? { tone: 'good', text: 'Line complete. Switch to Drill to play it from memory and earn a star.' }
        : { tone: 'info', text: `Line complete with ${finalMistakes} mistake${finalMistakes === 1 ? '' : 's'}. Drill it again for a clean run.` }
    );
    sounds.playPuzzleSuccess();
  };

  useEffect(() => {
    if (isBuilding || isComplete) return;
    if (ply >= line.moves.length) {
      completeLine(mistakes);
      return;
    }
    if (board.turn() === line.side) return;
    botTimerRef.current = window.setTimeout(() => {
      botTimerRef.current = null;
      const san = line.moves[ply];
      playMoveSound(san);
      setPly(p => p + 1);
      setFeedback(prev =>
        !prev || prev.tone === 'info'
          ? { tone: 'info', text: `${line.side === 'w' ? 'Black' : 'White'} played ${san}. Your move.` }
          : prev
      );
    }, BOT_REPLY_DELAY_MS);
    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ply, line, isComplete, runId, isBuilding]);

  const expected = isUserTurn ? line.moves[ply] : null;
  const showHint = isUserTurn && (mode === 'learn' || wrongTries >= 2);
  const hintArrow = showHint && expected ? squaresOf(board, expected) : null;

  const evaluateDeviationLive = async (
    beforeFen: string,
    afterFen: string,
    playedSan: string,
    expectedSan: string,
    historySans: string[],
    moverColor: PieceColor
  ) => {
    const token = ++evalTokenRef.current;
    setDeviationLoading(true);
    setDeviationEval(null);
    try {
      let beforeCp = baselineEvalCacheRef.current.get(beforeFen);
      if (typeof beforeCp !== 'number') {
        const baseRes = await engineTopLines(beforeFen, 9, 1, 320, { variant: 'standard' });
        beforeCp = baseRes[0]?.scoreCp ?? 0;
        baselineEvalCacheRef.current.set(beforeFen, beforeCp);
      }
      if (token !== evalTokenRef.current) return;

      const afterRes = await engineTopLines(afterFen, 9, 1, 360, { variant: 'standard' });
      if (token !== evalTokenRef.current) return;
      const afterTop = afterRes[0];
      const afterCp = afterTop?.scoreCp ?? beforeCp;
      const bestReplySan = afterTop?.san || afterTop?.pvSan?.[0];

      setDeviationEval(
        evaluateOpeningDeviation({
          historySans,
          playedSan,
          expectedSan,
          moverColor,
          evalBeforeWhiteCp: beforeCp,
          evalAfterWhiteCp: afterCp,
          bestReplySan
        })
      );
    } catch {
      if (token === evalTokenRef.current) setDeviationEval(null);
    } finally {
      if (token === evalTokenRef.current) setDeviationLoading(false);
    }
  };

  const handleMove = ({ from, to, promotion = 'q' }: { from: Square; to: Square; promotion?: string }) => {
    if (!isUserTurn || !expected) return false;
    const beforeFen = board.fen();
    const afterProbe = new Chess(beforeFen);
    let san: string;
    try {
      san = afterProbe.move({ from, to, promotion }).san;
    } catch {
      return false;
    }

    if (san === expected) {
      evalTokenRef.current += 1;
      setDeviationLoading(false);
      setDeviationEval(null);
      playMoveSound(san);
      setWrongTries(0);
      setFeedback({ tone: 'good', text: `${san} — book move.` });
      setPly(p => p + 1);
      return true;
    }

    sounds.playBlunder();
    if (wrongTries === 0) setMistakes(m => m + 1);
    const tries = wrongTries + 1;
    setWrongTries(tries);
    setFeedback({
      tone: 'warn',
      text:
        tries >= 2 || mode === 'learn'
          ? `${san} isn’t the line. Follow the arrow: ${expected}.`
          : `${san} isn’t the repertoire move here. Evaluating deviation…`
    });
    void evaluateDeviationLive(beforeFen, afterProbe.fen(), san, expected, line.moves.slice(0, ply), line.side);
    return false;
  };

  const handleBuilderMove = ({ from, to, promotion = 'q' }: { from: Square; to: Square; promotion?: string }) => {
    try {
      const probe = new Chess(builderBoard.fen());
      const played = probe.move({ from, to, promotion });
      playMoveSound(played.san);
      setDraftMoves(prev => [...prev, played.san]);
      setBuilderError(null);
      return true;
    } catch {
      return false;
    }
  };

  const handleImportPgn = () => {
    const parsed = parseSanOrPgnMoves(pgnPasteText);
    if (parsed.error) {
      setBuilderError(parsed.error);
      return;
    }
    setDraftMoves(parsed.moves);
    setBuilderError(null);
  };

  const handleSaveCustomLine = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = draftName.trim();
    if (!trimmedName) {
      setBuilderError('Give your repertoire line a clear name.');
      return;
    }
    if (draftMoves.length < 2) {
      setBuilderError('Record or paste at least 2 moves on the board first.');
      return;
    }
    const newLine: RepertoireLine = {
      id: `custom-${Date.now()}`,
      name: trimmedName,
      eco: (draftEco.trim() || 'MY').toUpperCase().slice(0, 6),
      side: draftSide,
      moves: draftMoves,
      summary: draftSummary.trim() || 'Personal opening line recorded in your repertoire builder.',
      ideas: [`Play ${draftMoves.slice(0, 6).join(' ')} accurately from memory.`],
      isCustom: true,
      createdAt: new Date().toISOString().split('T')[0]
    };
    const nextLines = [newLine, ...customLines];
    setCustomLines(nextLines);
    saveCustomRepertoire(nextLines);
    setIsBuilding(false);
    setDraftName('');
    setDraftEco('');
    setDraftSummary('');
    setDraftMoves([]);
    setPgnPasteText('');
    setBuilderError(null);
    setLineId(newLine.id);
    setMode('learn');
    sounds.playPuzzleSuccess();
  };

  const handleDeleteCustomLine = (id: string) => {
    const nextLines = customLines.filter(l => l.id !== id);
    setCustomLines(nextLines);
    saveCustomRepertoire(nextLines);
    if (lineId === id) {
      const fallback = nextLines[0] ?? OPENING_REPERTOIRE[0];
      setLineId(fallback.id);
    }
  };

  const goToNextLine = () => {
    const idx = allLines.findIndex(l => l.id === line.id);
    setLineId(allLines[(idx + 1) % allLines.length].id);
  };

  const configuredBoardPx = getBoardMaxWidthPx(settings.boardSize);
  const plateMaxWidth = isPhone
    ? '100%'
    : isTablet
    ? `${configuredBoardPx}px`
    : `min(100%, min(${configuredBoardPx}px, max(240px, calc(100dvh - 210px))))`;
  const feedbackColor = feedback?.tone === 'good' ? '#10b981' : feedback?.tone === 'warn' ? '#f59e0b' : theme.textSecondary;

  const renderStars = (count: number, size = 'w-3 h-3') => (
    <span className="inline-flex items-center gap-0.5" aria-label={`${Math.min(count, MASTERY_TARGET)} of ${MASTERY_TARGET} stars`}>
      {Array.from({ length: MASTERY_TARGET }, (_, i) => (
        <Star
          key={i}
          className={size}
          style={{ color: i < count ? '#f59e0b' : theme.textMutedHex }}
          fill={i < count ? '#f59e0b' : 'none'}
        />
      ))}
    </span>
  );

  const renderLineGroup = (items: RepertoireLine[], label: string, allowDelete = false) => {
    if (items.length === 0) return null;
    return (
      <div className="flex flex-col gap-1">
        <div className="text-[10px] font-bold uppercase tracking-wider px-1 pt-1" style={{ color: theme.textMutedHex }}>
          {label}
        </div>
        {items.map(l => {
          const selected = !isBuilding && l.id === line.id;
          const p = progress[l.id];
          return (
            <div key={l.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setIsBuilding(false);
                  setLineId(l.id);
                }}
                className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition cursor-pointer"
                style={{
                  backgroundColor: selected ? `${theme.accentHex}1f` : 'transparent',
                  border: `1px solid ${selected ? `${theme.accentHex}66` : 'transparent'}`
                }}
              >
                <span className="min-w-0">
                  <span className="block text-xs font-bold truncate" style={{ color: selected ? theme.accentHex : theme.textPrimary }}>
                    {l.name}
                  </span>
                  <span className="block text-[10px] font-mono" style={{ color: theme.textMutedHex }}>
                    {l.eco} · {l.side === 'w' ? 'White' : 'Black'} · {l.moves.length} plies
                    {p && p.attempts > 0 && isOpeningLineDue(p) ? ' · Due' : ''}
                  </span>
                </span>
                {renderStars(p?.perfectDrills ?? 0)}
              </button>
              {allowDelete && (
                <button
                  type="button"
                  onClick={() => handleDeleteCustomLine(l.id)}
                  aria-label={`Delete custom line ${l.name}`}
                  title="Delete custom line"
                  className="p-2 rounded-lg border text-rose-400 hover:opacity-80 cursor-pointer shrink-0"
                  style={{ borderColor: theme.cardBorderHex, backgroundColor: theme.cardSecondaryHex }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const movePairs: { num: number; white?: string; black?: string }[] = [];
  const activeMoveList = isBuilding ? draftMoves : line.moves.slice(0, ply);
  for (let i = 0; i < activeMoveList.length; i++) {
    const num = Math.floor(i / 2) + 1;
    if (i % 2 === 0) movePairs.push({ num, white: activeMoveList[i] });
    else movePairs[movePairs.length - 1].black = activeMoveList[i];
  }

  return (
    <div ref={viewRef} className="gm-stage flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-stretch md:overflow-hidden">
      {/* Board */}
      <div className="md:col-span-7 min-h-0 flex flex-col items-center md:justify-center gap-2.5 md:overflow-hidden">
        <div
          className="gm-panel w-full flex items-center justify-between px-3.5 py-2 rounded-xl border text-xs font-semibold"
          style={{ maxWidth: plateMaxWidth, backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          <span style={{ color: theme.textPrimary }}>
            {isBuilding
              ? `Recording Moves (${draftSide === 'w' ? 'White' : 'Black'} Repertoire)`
              : isComplete
              ? 'Line complete'
              : isUserTurn
              ? 'Your move'
              : 'Opponent is replying…'}
          </span>
          <span className="font-mono tabular-nums" style={{ color: theme.accentHex }}>
            {isBuilding ? `${draftMoves.length} plies recorded` : `${userMovesDone}/${userMovesTotal} moves`}
          </span>
        </div>

        <ChessBoard
          chess={isBuilding ? builderBoard : board}
          isFlipped={isBuilding ? draftSide === 'b' : line.side === 'b'}
          playerColor={isBuilding ? undefined : line.side}
          premoveMode="off"
          bestMoveArrow={isBuilding ? null : hintArrow}
          onMakeMove={isBuilding ? handleBuilderMove : handleMove}
          disabled={!isBuilding && !isUserTurn}
          edgeToEdge={isPhone}
          maxViewportHeightOffsetPx={
            isPhone
              ? computeLockedBoardOffsetPx('phone', viewportHeight)
              : isTablet
              ? computeLockedBoardOffsetPx('tablet', viewportHeight, { tabletLandscape: isTabletLandscape })
              : computeLockedBoardOffsetPx('desktop', viewportHeight)
          }
        />

        {!isBuilding && (
          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ maxWidth: plateMaxWidth, backgroundColor: theme.cardSecondaryHex }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${(ply / line.moves.length) * 100}%`,
                backgroundImage: `linear-gradient(90deg, ${theme.accentHex}, ${theme.accent2Hex})`
              }}
            />
          </div>
        )}
      </div>

      {/* Right Control & Repertoire Panel */}
      <div className="md:col-span-5 min-h-0 flex flex-col gap-4 md:overflow-y-auto md:pr-1">
        {deviationBanner && (
          <div
            role="status"
            className="rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: `${theme.accentHex}14`,
              borderColor: `${theme.accentHex}44`,
              color: theme.textPrimary
            }}
          >
            <span className="truncate font-semibold">{deviationBanner}</span>
            <button
              type="button"
              onClick={() => setDeviationBanner(null)}
              aria-label="Dismiss deviation notice"
              className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <DlcPackBanner packId="book_full" compact />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setIsBuilding(b => !b);
              setBuilderError(null);
            }}
            className="w-full min-h-[40px] px-4 py-2 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 border transition hover:opacity-90 cursor-pointer whitespace-nowrap"
            style={
              isBuilding
                ? { backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }
                : { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
            }
          >
            {isBuilding ? (
              <>
                <X className="w-4 h-4 shrink-0" />
                <span>Back to Practice</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 shrink-0" />
                <span>Create Custom Repertoire Line</span>
              </>
            )}
          </button>
        </div>

        {isBuilding ? (
          <form
            onSubmit={handleSaveCustomLine}
            className="gm-panel rounded-xl p-4 flex flex-col gap-3 border text-xs"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div>
              <h2 className="font-display text-base font-bold" style={{ color: theme.textPrimary }}>
                Personal Opening Builder
              </h2>
              <p className="text-[11px] mt-0.5" style={{ color: theme.textSecondary }}>
                Play moves directly on the board to record a line, or paste SAN/PGN moves below.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: theme.textMutedHex }}>
                  Line Name
                </label>
                <input
                  type="text"
                  value={draftName}
                  onChange={e => setDraftName(e.target.value)}
                  placeholder="e.g. Vienna Gambit Accepted"
                  className="w-full px-3 py-2 rounded-lg border text-xs focus:outline-none"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase mb-1" style={{ color: theme.textMutedHex }}>
                  ECO
                </label>
                <input
                  type="text"
                  value={draftEco}
                  maxLength={6}
                  onChange={e => setDraftEco(e.target.value)}
                  placeholder="C29"
                  className="w-full px-3 py-2 rounded-lg border font-mono text-xs focus:outline-none"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold" style={{ color: theme.textSecondary }}>
                Your Side
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg border" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                {(['w', 'b'] as const).map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDraftSide(s)}
                    className="px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer whitespace-nowrap"
                    style={draftSide === s ? { backgroundColor: theme.accentHex, color: theme.accentTextHex } : { color: theme.textSecondary }}
                  >
                    {s === 'w' ? 'White' : 'Black'}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg px-3 py-2 font-mono text-xs min-h-[3rem] flex flex-wrap gap-x-3 gap-y-1" style={{ backgroundColor: theme.cardSecondaryHex, color: theme.textPrimary }}>
              {movePairs.length === 0 ? (
                <span style={{ color: theme.textMutedHex }}>Move pieces on the board to start recording…</span>
              ) : (
                movePairs.map(p => (
                  <span key={p.num}>
                    <span style={{ color: theme.textMutedHex }}>{p.num}.</span> {p.white} {p.black ?? ''}
                  </span>
                ))
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDraftMoves(m => m.slice(0, -1))}
                disabled={draftMoves.length === 0}
                className="flex-1 py-1.5 rounded-lg border font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo Move</span>
              </button>
              <button
                type="button"
                onClick={() => setDraftMoves([])}
                disabled={draftMoves.length === 0}
                className="flex-1 py-1.5 rounded-lg border font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                style={{ borderColor: theme.cardBorderHex, color: theme.textSecondary }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Moves</span>
              </button>
            </div>

            <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: theme.cardBorderHex }}>
              <label className="block text-[10px] font-bold uppercase" style={{ color: theme.textMutedHex }}>
                Or Paste PGN / Moves
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={pgnPasteText}
                  onChange={e => setPgnPasteText(e.target.value)}
                  placeholder="1. e4 e5 2. Nc3 Nf6 3. f4"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border font-mono text-xs focus:outline-none"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                />
                <button
                  type="button"
                  onClick={handleImportPgn}
                  className="px-3 py-1.5 rounded-lg border font-bold text-xs cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.accentHex }}
                >
                  Load Moves
                </button>
              </div>
            </div>

            <input
              type="text"
              value={draftSummary}
              onChange={e => setDraftSummary(e.target.value)}
              placeholder="Optional reminder note (e.g. Watch out for ...d5 central break)"
              className="w-full px-3 py-2 rounded-lg border text-xs focus:outline-none"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
            />

            {builderError && (
              <div className="text-xs font-semibold text-rose-400" role="alert">
                {builderError}
              </div>
            )}

            <button
              type="submit"
              className="gm-3d-btn w-full min-h-[40px] py-2 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 transition hover:opacity-90 cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              <Save className="w-4 h-4" />
              <span>Save to My Repertoire</span>
            </button>
          </form>
        ) : (
          <div data-gm-enter className="gm-panel rounded-xl p-4 flex flex-col gap-3" style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-mono font-bold" style={{ color: theme.accentHex }}>
                  {line.eco} · YOU PLAY {line.side === 'w' ? 'WHITE' : 'BLACK'}{line.isCustom ? ' · PERSONAL LINE' : ''}
                </div>
                <h2 className="font-display text-base font-bold leading-tight mt-0.5" style={{ color: theme.textPrimary }}>
                  {line.name}
                </h2>
              </div>
              {renderStars(progress[line.id]?.perfectDrills ?? 0, 'w-4 h-4')}
            </div>
            <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary }}>
              {line.summary}
            </p>
            <ul className="flex flex-col gap-1">
              {line.ideas.map(idea => (
                <li key={idea} className="text-[11px] flex gap-1.5" style={{ color: theme.textMutedHex }}>
                  <span style={{ color: theme.accentHex }}>•</span>
                  {idea}
                </li>
              ))}
            </ul>

            {/* Mode */}
            <div
              role="radiogroup"
              aria-label="Training mode"
              className="grid grid-cols-2 p-0.5 rounded-lg"
              style={{ backgroundColor: theme.cardSecondaryHex, border: `1px solid ${theme.cardBorderHex}` }}
            >
              {([
                { id: 'learn', label: 'Learn', hint: 'Arrows show each move', icon: <Eye className="w-3.5 h-3.5" /> },
                { id: 'drill', label: 'Drill', hint: 'From memory · earns ★', icon: <GraduationCap className="w-3.5 h-3.5" /> }
              ] as const).map(opt => {
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMode(opt.id)}
                    className={`${active ? 'gm-3d-btn gm-3d-compact' : ''} flex flex-col items-center py-1.5 rounded-md transition cursor-pointer`}
                    style={active ? { backgroundColor: theme.accentHex, color: theme.accentTextHex } : { color: theme.textSecondary }}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <span className="gm-icon3d">{opt.icon}</span>
                      {opt.label}
                    </span>
                    <span className="text-[10px] opacity-80">{opt.hint}</span>
                  </button>
                );
              })}
            </div>

            {/* Moves so far */}
            <div
              className="rounded-lg px-3 py-2 font-mono text-xs min-h-[3rem] flex flex-wrap gap-x-3 gap-y-1"
              style={{ backgroundColor: theme.cardSecondaryHex, color: theme.textPrimary }}
            >
              {movePairs.length === 0 && !isUserTurn && <span style={{ color: theme.textMutedHex }}>Waiting for the first move…</span>}
              {movePairs.map(p => (
                <span key={p.num}>
                  <span style={{ color: theme.textMutedHex }}>{p.num}.</span> {p.white} {p.black ?? ''}
                </span>
              ))}
              {isUserTurn && (
                <span className="font-bold" style={{ color: theme.accentHex }}>
                  {line.side === 'w' ? `${Math.floor(ply / 2) + 1}. ?` : '…?'}
                </span>
              )}
            </div>

            {feedback && (
              <div className="flex items-start gap-1.5 text-xs font-semibold" style={{ color: feedbackColor }} role="status">
                {feedback.tone === 'good' ? <Check className="w-4 h-4 shrink-0" /> : feedback.tone === 'warn' ? <X className="w-4 h-4 shrink-0" /> : <BookOpen className="w-4 h-4 shrink-0" />}
                <span>{feedback.text}</span>
              </div>
            )}

            {(deviationLoading || deviationEval) && (
              <SyncRegion
                isBusy={deviationLoading}
                label="Opening deviation evaluation"
                className="rounded-lg px-3 py-2 text-[11px] flex flex-col gap-1 border"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor:
                    deviationEval?.verdict === 'mistake'
                      ? '#f43f5e55'
                      : deviationEval?.verdict === 'inaccuracy'
                      ? '#f59e0b55'
                      : deviationEval?.verdict === 'book_sideline' || deviationEval?.verdict === 'playable'
                      ? '#10b98155'
                      : theme.cardBorderHex
                }}
              >
                {deviationLoading && !deviationEval ? (
                  <div aria-busy="true" aria-label="Evaluating opening deviation">
                    <SkeletonText lines={2} />
                  </div>
                ) : deviationEval ? (
                  <>
                    {deviationLoading && (
                      <InlineRefreshHairline active reserveSpace={false} label="Updating deviation eval" />
                    )}
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span
                        className="inline-flex items-center gap-1"
                        style={{
                          color:
                            deviationEval.verdict === 'book_sideline'
                              ? '#38bdf8'
                              : deviationEval.verdict === 'playable'
                              ? '#10b981'
                              : deviationEval.verdict === 'inaccuracy'
                              ? '#f59e0b'
                              : '#f43f5e'
                        }}
                      >
                        <Cpu className="w-3.5 h-3.5 shrink-0" />
                        {deviationEval.verdict === 'book_sideline'
                          ? 'Recognized ECO Sideline'
                          : deviationEval.verdict === 'playable'
                          ? 'Playable Alternative'
                          : deviationEval.verdict === 'inaccuracy'
                          ? 'Deviation Inaccuracy'
                          : 'Deviation Mistake'}
                      </span>
                      <span className="font-mono tabular-nums" style={{ color: theme.textPrimary }}>
                        {formatEvaluation(deviationEval.evalAfterWhiteCp)} · -{deviationEval.winLossPct.toFixed(1)}% Win
                      </span>
                    </div>
                    {deviationEval.matchedOpeningName && (
                      <div className="text-[10px]" style={{ color: theme.textSecondary }}>
                        ECO {deviationEval.matchedEco}: {deviationEval.matchedOpeningName}
                      </div>
                    )}
                    {deviationEval.bestReplySan && (
                      <div className="text-[10px] font-mono" style={{ color: theme.textMutedHex }}>
                        Engine reply: {deviationEval.bestReplySan} · Target move: {deviationEval.expectedSan}
                      </div>
                    )}
                  </>
                ) : null}
              </SyncRegion>
            )}

            <div className="flex items-center justify-between gap-2 text-[11px] font-mono" style={{ color: theme.textMutedHex }}>
              <span>Mistakes this run: {mistakes}</span>
              <span>
                Attempts: {progress[line.id]?.attempts ?? 0}
                {progress[line.id]?.nextReviewDate ? ` · Next ${progress[line.id]?.nextReviewDate}` : ''}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={resetLine}
                className="gm-3d-btn-surface flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold border transition hover:opacity-80 cursor-pointer"
                style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
              >
                <span className="gm-icon3d gm-icon-spin">
                  <RotateCcw className="w-3.5 h-3.5" />
                </span>
                Restart line
              </button>
              {isComplete && (
                <button
                  type="button"
                  onClick={goToNextLine}
                  className="gm-3d-btn flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition hover:opacity-90 cursor-pointer"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  Next opening
                  <span className="gm-icon3d">
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Repertoire */}
        <div className="gm-panel rounded-xl p-2 flex flex-col gap-2 max-h-[26rem] overflow-y-auto" style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}>
          {renderLineGroup(customLines, 'My Personal Repertoire', true)}
          {renderLineGroup(OPENING_REPERTOIRE.filter(l => l.side === 'w'), 'Play as White')}
          {renderLineGroup(OPENING_REPERTOIRE.filter(l => l.side === 'b'), 'Play as Black')}
        </div>
      </div>
    </div>
  );
};

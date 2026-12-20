import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Crown,
  Flame,
  Lightbulb,
  RotateCcw,
  SkipForward,
  Sparkles
} from 'lucide-react';
import { ChessBoard, getBoardMaxWidthPx } from './ChessBoard';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import { sounds } from '../utils/sound';
import {
  GuessGmRecord,
  MASTER_GAMES,
  MasterGame,
  loadGuessGmRecords,
  saveGuessGmRecord
} from '../engine/masterGames';
import { PieceColor } from '../types/chess';

type GuessFeedback =
  | {
      tone: 'exact' | 'alt' | 'miss' | 'info';
      headline: string;
      detail: string;
    }
  | null;

const REPLY_DELAY_MS = 420;

function replayToPly(moves: string[], ply: number): Chess {
  const board = new Chess();
  const limit = Math.min(ply, moves.length);
  for (let i = 0; i < limit; i++) {
    board.move(moves[i]);
  }
  return board;
}

function playSanAudio(san: string) {
  if (san.includes('#') || san.includes('+')) sounds.playCheck();
  else if (san.startsWith('O-O')) sounds.playCastle();
  else if (san.includes('x')) sounds.playCapture();
  else sounds.playMove();
}

function computeStartingPly(game: MasterGame, side: PieceColor, skipOpening: boolean): number {
  let ply = skipOpening ? Math.min(game.startPlyForGuess, Math.max(0, game.moves.length - 1)) : 0;
  // Advance to the selected side's turn if needed
  if (ply < game.moves.length) {
    const turn: PieceColor = ply % 2 === 0 ? 'w' : 'b';
    if (turn !== side) {
      ply += 1;
    }
  }
  return Math.min(ply, game.moves.length);
}

export const GuessTheMoveView: React.FC = () => {
  const { theme, settings } = useAppTheme();
  const { isPhone, isTablet, isTabletLandscape, height: viewportHeight } = useViewportInfo();
  const viewRef = useSpatialView<HTMLDivElement>();
  const boardPlateMaxWidth = `${getBoardMaxWidthPx(settings.boardSize)}px`;

  const [records, setRecords] = useState<Record<string, GuessGmRecord>>(() => loadGuessGmRecords());
  const [selectedId, setSelectedId] = useState<string>(MASTER_GAMES[0].id);
  const game = useMemo(
    () => MASTER_GAMES.find(g => g.id === selectedId) ?? MASTER_GAMES[0],
    [selectedId]
  );

  const [userSide, setUserSide] = useState<PieceColor>(game.defaultSide);
  const [skipOpening, setSkipOpening] = useState<boolean>(true);
  const [ply, setPly] = useState<number>(() => computeStartingPly(game, game.defaultSide, true));
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [bestStreak, setBestStreak] = useState<number>(0);
  const [exactHits, setExactHits] = useState<number>(0);
  const [altHits, setAltHits] = useState<number>(0);
  const [totalPrompts, setTotalPrompts] = useState<number>(0);
  const [hintStage, setHintStage] = useState<0 | 1 | 2>(0);
  const [feedback, setFeedback] = useState<GuessFeedback>(null);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);

  const plyAttemptedRef = useRef<boolean>(false);
  const plyAltScoredRef = useRef<boolean>(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  const resetRun = (targetGame: MasterGame, side: PieceColor, shouldSkipOpening: boolean) => {
    clearTimer();
    const startPly = computeStartingPly(targetGame, side, shouldSkipOpening);
    setUserSide(side);
    setSkipOpening(shouldSkipOpening);
    setPly(startPly);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setExactHits(0);
    setAltHits(0);
    setTotalPrompts(0);
    setHintStage(0);
    setIsCompleted(startPly >= targetGame.moves.length);
    plyAttemptedRef.current = false;
    plyAltScoredRef.current = false;
    setFeedback({
      tone: 'info',
      headline: `Playing as ${side === 'w' ? targetGame.white : targetGame.black}`,
      detail:
        shouldSkipOpening && startPly > 0
          ? `Jumped to Move ${Math.floor(startPly / 2) + 1} where the critical phase begins.`
          : 'Find the Grandmaster moves starting from Move 1.'
    });
  };

  const selectGame = (nextGame: MasterGame) => {
    setSelectedId(nextGame.id);
    resetRun(nextGame, nextGame.defaultSide, skipOpening);
  };

  const chess = useMemo(() => replayToPly(game.moves, ply), [game.moves, ply]);

  const expectedSan = ply < game.moves.length ? game.moves[ply] : null;
  const isUserTurn = !isCompleted && ply < game.moves.length && (ply % 2 === 0 ? 'w' : 'b') === userSide;

  const expectedSquares = useMemo<{ from: Square; to: Square; piece: string } | null>(() => {
    if (!expectedSan) return null;
    try {
      const probe = new Chess(chess.fen());
      const mv = probe.move(expectedSan);
      return { from: mv.from, to: mv.to, piece: mv.piece.toUpperCase() };
    } catch {
      return null;
    }
  }, [chess, expectedSan]);

  const finishGame = (finalScore: number, hits: number, alts: number, prompts: number) => {
    setIsCompleted(true);
    const weighted = hits + alts * 0.65;
    const accuracy = prompts > 0 ? Math.min(100, Math.round((weighted / prompts) * 100)) : 100;
    const updated = saveGuessGmRecord(game.id, finalScore, accuracy);
    setRecords(updated);
    sounds.playCheck();
  };

  const advancePastExpectedMove = (
    nextScore: number,
    nextHits: number,
    nextAlts: number,
    nextPrompts: number
  ) => {
    clearTimer();
    const afterUserPly = ply + 1;
    setPly(afterUserPly);
    setHintStage(0);
    plyAttemptedRef.current = false;
    plyAltScoredRef.current = false;

    if (afterUserPly >= game.moves.length) {
      finishGame(nextScore, nextHits, nextAlts, nextPrompts);
      return;
    }

    const oppTurn: PieceColor = afterUserPly % 2 === 0 ? 'w' : 'b';
    if (oppTurn !== userSide) {
      timerRef.current = window.setTimeout(() => {
        const oppSan = game.moves[afterUserPly];
        if (oppSan) playSanAudio(oppSan);
        const afterOppPly = afterUserPly + 1;
        setPly(afterOppPly);
        if (afterOppPly >= game.moves.length) {
          finishGame(nextScore, nextHits, nextAlts, nextPrompts);
        }
      }, REPLY_DELAY_MS);
    }
  };

  const handleUserMove = ({ from, to, promotion }: { from: Square; to: Square; promotion?: string }) => {
    if (!isUserTurn || !expectedSan) return false;
    const probe = new Chess(chess.fen());
    let played;
    try {
      played = probe.move({ from, to, promotion: promotion || 'q' });
    } catch {
      return false;
    }
    if (!played) return false;

    const commentary = game.highlights[ply];

    if (played.san === expectedSan) {
      playSanAudio(played.san);
      const firstTry = !plyAttemptedRef.current;
      const nextPrompts = totalPrompts + 1;
      const nextHits = firstTry ? exactHits + 1 : exactHits;
      const nextStreak = firstTry ? streak + 1 : 0;
      const nextBestStreak = Math.max(bestStreak, nextStreak);
      const pts = firstTry ? Math.max(50, 100 + streak * 15 - hintStage * 25) : 35;
      const nextScore = score + pts;

      setTotalPrompts(nextPrompts);
      setExactHits(nextHits);
      setStreak(nextStreak);
      setBestStreak(nextBestStreak);
      setScore(nextScore);

      setFeedback({
        tone: 'exact',
        headline: firstTry ? `Master Match! ${played.san} (+${pts} pts)` : `Found ${played.san} (+${pts} pts)`,
        detail: commentary?.comment ?? `${userSide === 'w' ? game.white : game.black} played ${played.san} in the game.`
      });

      advancePastExpectedMove(nextScore, nextHits, altHits, nextPrompts);
      return true;
    }

    // Check if move is one of the recognized strong alternatives
    const isStrongAlt = commentary?.goodAlternatives?.includes(played.san);
    if (isStrongAlt) {
      sounds.playMove();
      if (!plyAltScoredRef.current) {
        plyAltScoredRef.current = true;
        plyAttemptedRef.current = true;
        const pts = 65;
        setScore(prev => prev + pts);
        setAltHits(prev => prev + 1);
        setFeedback({
          tone: 'alt',
          headline: `Strong Alternative: ${played.san} (+${pts} pts)`,
          detail: `Also very playable! In the actual game, ${userSide === 'w' ? game.white : game.black} chose something sharper — keep looking or click Reveal GM Move.`
        });
      } else {
        setFeedback({
          tone: 'alt',
          headline: `Strong Alternative: ${played.san}`,
          detail: 'Try finding the exact master continuation, or click Reveal GM Move to continue.'
        });
      }
      return false;
    }

    // Other legal move
    sounds.playBlunder();
    plyAttemptedRef.current = true;
    setStreak(0);
    setFeedback({
      tone: 'miss',
      headline: `${played.san} wasn't the master's choice`,
      detail: 'Look for forcing checks, captures, or piece coordination — or use Hint.'
    });
    return false;
  };

  const handleRevealGmMove = () => {
    if (!isUserTurn || !expectedSan) return;
    playSanAudio(expectedSan);
    const nextPrompts = totalPrompts + 1;
    const commentary = game.highlights[ply];
    setTotalPrompts(nextPrompts);
    setStreak(0);
    setFeedback({
      tone: 'info',
      headline: `Master played ${expectedSan}`,
      detail: commentary?.comment ?? 'Stepping forward to continue the game.'
    });
    advancePastExpectedMove(score, exactHits, altHits, nextPrompts);
  };

  const handleHint = () => {
    if (!isUserTurn || !expectedSquares) return;
    const nextStage = hintStage === 0 ? 1 : 2;
    setHintStage(nextStage);
    if (nextStage === 1) {
      setFeedback({
        tone: 'info',
        headline: `Hint: Move the ${expectedSquares.piece === 'P' ? 'pawn' : `piece on ${expectedSquares.from}`}`,
        detail: `Look closely at the piece standing on ${expectedSquares.from.toUpperCase()}.`
      });
    } else {
      setFeedback({
        tone: 'info',
        headline: `Arrow Hint: ${expectedSquares.from.toUpperCase()} → ${expectedSquares.to.toUpperCase()}`,
        detail: 'Follow the highlighted arrow on the board to play the master move.'
      });
    }
  };

  const accuracyPct =
    totalPrompts > 0
      ? Math.min(100, Math.round(((exactHits + altHits * 0.65) / totalPrompts) * 100))
      : 100;

  const currentIdx = MASTER_GAMES.findIndex(g => g.id === game.id);
  const nextMasterGame = MASTER_GAMES[(currentIdx + 1) % MASTER_GAMES.length];

  const moveRows = useMemo(() => {
    const shown = game.moves.slice(0, ply);
    const rows: { num: number; w: string; b?: string }[] = [];
    for (let i = 0; i < shown.length; i += 2) {
      rows.push({ num: Math.floor(i / 2) + 1, w: shown[i], b: shown[i + 1] });
    }
    return rows;
  }, [game.moves, ply]);

  return (
    <div ref={viewRef} className="flex flex-col gap-4 pb-6" style={{ color: theme.textPrimary }}>
      {/* Game Selector Grid */}
      <section
        className="rounded-2xl border p-4"
        style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2">
              <Crown className="w-5 h-5" style={{ color: theme.accentHex }} />
              <span>Guess the Move · Legendary Games</span>
            </h2>
            <p className="text-xs" style={{ color: theme.textSecondary }}>
              Step into a Grandmaster’s shoes and find the winning moves played in history’s greatest games.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {MASTER_GAMES.map(g => {
            const active = g.id === game.id;
            const rec = records[g.id];
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => selectGame(g)}
                className="text-left p-3 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-1.5"
                style={{
                  backgroundColor: active ? `${theme.accentHex}18` : theme.cardSecondaryHex,
                  borderColor: active ? theme.accentHex : theme.cardBorderHex
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-xs sm:text-sm leading-snug" style={{ color: theme.textPrimary }}>
                    {g.title}
                  </div>
                  <span
                    className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0"
                    style={{ backgroundColor: theme.cardHex, color: theme.accentHex }}
                  >
                    {g.year}
                  </span>
                </div>
                <div className="text-[11px] truncate" style={{ color: theme.textSecondary }}>
                  {g.white} vs {g.black}
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                  <span>ECO {g.eco} · {g.result}</span>
                  {rec ? (
                    <span className="font-bold" style={{ color: theme.accentHex }}>
                      Best {rec.bestAccuracy}% · {rec.bestScore} pts
                    </span>
                  ) : (
                    <span>Unplayed</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Arena: Board + Live Commentary & Scoreboard */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Left: Interactive Board */}
        <div className="md:col-span-7 flex flex-col items-center">
          <div className="w-full" style={{ maxWidth: boardPlateMaxWidth }}>
            {/* Compact Game Header */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 mb-2 rounded-xl border text-xs"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <div className="min-w-0">
                <span className="font-bold">{game.title}</span>
                <span className="mx-1.5" style={{ color: theme.textMutedHex }}>·</span>
                <span style={{ color: theme.textSecondary }}>{game.event} ({game.year})</span>
              </div>
              <div className="font-mono font-bold tabular-nums shrink-0" style={{ color: theme.accentHex }}>
                Ply {ply} / {game.moves.length}
              </div>
            </div>

            <ChessBoard
              chess={chess}
              isFlipped={userSide === 'b'}
              disabled={!isUserTurn}
              onMakeMove={handleUserMove}
              bestMoveArrow={hintStage === 2 && expectedSquares ? { from: expectedSquares.from, to: expectedSquares.to } : null}
              threatenedSquares={hintStage === 1 && expectedSquares ? [expectedSquares.from] : []}
              edgeToEdge={isPhone}
              maxViewportHeightOffsetPx={
                isPhone
                  ? computeLockedBoardOffsetPx('phone', viewportHeight)
                  : isTablet
                  ? computeLockedBoardOffsetPx('tablet', viewportHeight, { tabletLandscape: isTabletLandscape })
                  : undefined
              }
            />
          </div>
        </div>

        {/* Right: Controls, Scoreboard, Feedback & Moves */}
        <div className="md:col-span-5 flex flex-col gap-3 md:max-h-[calc(100dvh-130px)] md:overflow-y-auto md:pr-1">
          {/* Scoreboard Metrics */}
          <div
            className="grid grid-cols-3 gap-2 p-3 rounded-2xl border"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div className="p-2 rounded-xl" style={{ backgroundColor: theme.cardSecondaryHex }}>
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                Score
              </div>
              <div className="font-mono text-lg font-extrabold tabular-nums" style={{ color: theme.accentHex }}>
                {score}
              </div>
            </div>
            <div className="p-2 rounded-xl" style={{ backgroundColor: theme.cardSecondaryHex }}>
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                Accuracy
              </div>
              <div className="font-mono text-lg font-extrabold tabular-nums">
                {accuracyPct}%
              </div>
            </div>
            <div className="p-2 rounded-xl" style={{ backgroundColor: theme.cardSecondaryHex }}>
              <div className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1" style={{ color: theme.textMutedHex }}>
                <Flame className="w-3 h-3 text-amber-400" />
                <span>Streak</span>
              </div>
              <div className="font-mono text-lg font-extrabold tabular-nums">
                {streak}
              </div>
            </div>
          </div>

          {/* Setup & Side Switcher */}
          <div
            className="p-3.5 rounded-2xl border flex flex-col gap-2.5"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary }}>
              {game.summary}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-xl border p-1"
                style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
              >
                {(['w', 'b'] as PieceColor[]).map(side => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => resetRun(game, side, skipOpening)}
                    className="px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition"
                    style={
                      userSide === side
                        ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                        : { color: theme.textSecondary }
                    }
                  >
                    Play {side === 'w' ? 'White' : 'Black'}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer ml-auto">
                <input
                  type="checkbox"
                  checked={skipOpening}
                  onChange={e => resetRun(game, userSide, e.target.checked)}
                />
                <span>Skip Opening</span>
              </label>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={!isUserTurn}
                onClick={handleHint}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                <span>{hintStage === 0 ? 'Hint' : 'Show Arrow'}</span>
              </button>

              <button
                type="button"
                disabled={!isUserTurn}
                onClick={handleRevealGmMove}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              >
                <SkipForward className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                <span>Reveal GM Move</span>
              </button>

              <button
                type="button"
                onClick={() => resetRun(game, userSide, skipOpening)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ml-auto"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textSecondary
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
            </div>
          </div>

          {/* Live Feedback / Commentary Card */}
          {feedback && (
            <div
              className="p-3.5 rounded-2xl border"
              style={{
                backgroundColor:
                  feedback.tone === 'exact'
                    ? 'rgba(16, 185, 129, 0.12)'
                    : feedback.tone === 'alt'
                    ? 'rgba(59, 130, 246, 0.12)'
                    : feedback.tone === 'miss'
                    ? 'rgba(244, 63, 94, 0.12)'
                    : theme.cardHex,
                borderColor:
                  feedback.tone === 'exact'
                    ? 'rgba(16, 185, 129, 0.45)'
                    : feedback.tone === 'alt'
                    ? 'rgba(59, 130, 246, 0.45)'
                    : feedback.tone === 'miss'
                    ? 'rgba(244, 63, 94, 0.45)'
                    : theme.cardBorderHex
              }}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold mb-1">
                {feedback.tone === 'exact' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                {feedback.tone === 'alt' && <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />}
                <span>{feedback.headline}</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary }}>
                {feedback.detail}
              </p>
            </div>
          )}

          {/* Post-Game Complete Scorecard */}
          {isCompleted && (
            <div
              className="p-4 rounded-2xl border flex flex-col gap-3"
              style={{
                backgroundColor: `${theme.accentHex}14`,
                borderColor: `${theme.accentHex}66`
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display font-extrabold text-sm">
                  <Award className="w-5 h-5" style={{ color: theme.accentHex }} />
                  <span>Master Game Complete!</span>
                </div>
                <span className="font-mono text-xs font-bold tabular-nums" style={{ color: theme.accentHex }}>
                  {game.result}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono tabular-nums">
                <div className="p-2 rounded-lg" style={{ backgroundColor: theme.cardHex }}>
                  <div className="text-[10px]" style={{ color: theme.textMutedHex }}>Accuracy</div>
                  <div className="font-bold">{accuracyPct}%</div>
                </div>
                <div className="p-2 rounded-lg" style={{ backgroundColor: theme.cardHex }}>
                  <div className="text-[10px]" style={{ color: theme.textMutedHex }}>Exact</div>
                  <div className="font-bold">{exactHits}/{totalPrompts}</div>
                </div>
                <div className="p-2 rounded-lg" style={{ backgroundColor: theme.cardHex }}>
                  <div className="text-[10px]" style={{ color: theme.textMutedHex }}>Max Streak</div>
                  <div className="font-bold">{bestStreak}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => resetRun(game, userSide, skipOpening)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer flex-1"
                  style={{
                    backgroundColor: theme.cardHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Replay Game</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectGame(nextMasterGame)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer flex-1"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <span>Next Master Game</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Compact Move Transcript */}
          <div
            className="p-3 rounded-2xl border max-h-48 overflow-y-auto"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: theme.textMutedHex }}>
              Game Moves Played
            </div>
            {moveRows.length === 0 ? (
              <div className="text-xs" style={{ color: theme.textSecondary }}>
                Play the opening move on the board to begin.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
                {moveRows.map(r => (
                  <div key={r.num} className="truncate">
                    <span style={{ color: theme.textMutedHex }}>{r.num}.</span>{' '}
                    <span>{r.w}</span>{' '}
                    {r.b && <span style={{ color: theme.textSecondary }}>{r.b}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

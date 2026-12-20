import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Check, Crosshair, Eye, EyeOff, Flame, Play, RotateCcw, Sparkles, Timer, Trophy } from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { resolveBoardTheme } from '../theme/themes';
import { ChessPieceIcon } from './ChessPieces';
import { VISION_BEST_STORAGE_KEY } from '../engine/dailyPuzzleStreak';
import { PROGRESS_EVENT } from '../engine/progressEvents';
import { sounds } from '../utils/sound';
import { HorizontalScrollRow } from './HorizontalScrollRow';

type VisionSuite = 'coordinates' | 'square_color' | 'knight_path' | 'blindfold';
type VisionMode = 'timed' | 'practice';
type VisionOrientation = 'white' | 'black' | 'random';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
const ALL_SQUARES: Square[] = RANKS.flatMap(r => FILES.map(f => `${f}${r}` as Square));

function isLightSquare(sq: Square): boolean {
  const fIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rNum = Number(sq[1]);
  // a1 -> fIdx=0, rNum=1 -> dark; a2 -> fIdx=0, rNum=2 -> light
  return (fIdx + rNum) % 2 !== 0;
}

function randomSquare(exclude?: Square | null): Square {
  const pool = exclude ? ALL_SQUARES.filter(s => s !== exclude) : ALL_SQUARES;
  return pool[Math.floor(Math.random() * pool.length)];
}

function knightDestinations(sq: Square): Square[] {
  const fx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const ry = Number(sq[1]) - 1;
  const deltas = [
    [1, 2], [2, 1], [-1, 2], [-2, 1],
    [1, -2], [2, -1], [-1, -2], [-2, -1]
  ];
  const out: Square[] = [];
  for (const [dx, dy] of deltas) {
    const nx = fx + dx;
    const ny = ry + dy;
    if (nx >= 0 && nx < 8 && ny >= 0 && ny < 8) {
      out.push(`${FILES[nx]}${ny + 1}` as Square);
    }
  }
  return out;
}

function buildKnightPuzzle(): { start: Square; via: Square; target: Square } {
  const start = randomSquare();
  const step1 = knightDestinations(start);
  const via = step1[Math.floor(Math.random() * step1.length)];
  const step2 = knightDestinations(via).filter(s => s !== start && !step1.includes(s));
  const target = step2.length > 0 ? step2[Math.floor(Math.random() * step2.length)] : step1[0];
  return { start, via, target };
}

interface BlindfoldChallenge {
  id: string;
  title: string;
  sideToMove: 'w' | 'b';
  piecesText: string[];
  fen: string;
  solutionSan: string;
  hint: string;
}

const BLINDFOLD_CHALLENGES: BlindfoldChallenge[] = [
  {
    id: 'bf-backrank',
    title: 'Back-Rank Mate in 1',
    sideToMove: 'w',
    piecesText: ['White: Kg1, Re1, Pawns f2, g2, h2', 'Black: Kg8, Pawns f7, g7, h7'],
    fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    solutionSan: 'Re8#',
    hint: 'Slide the rook all the way down the open e-file.'
  },
  {
    id: 'bf-royal-fork',
    title: 'Knight Royal Fork',
    sideToMove: 'w',
    piecesText: ['White: Kg1, Nf5', 'Black: Kg8, Qd8, Pawn h7'],
    fen: '3q2k1/7p/8/5N2/8/8/8/6K1 w - - 0 1',
    solutionSan: 'Ne7+',
    hint: 'Attack both g8 and d8 simultaneously with a knight jump.'
  },
  {
    id: 'bf-queen-skewer',
    title: 'Diagonal Queen Mate',
    sideToMove: 'w',
    piecesText: ['White: Kg1, Qf3, Bc4', 'Black: Kg8, Pawns f7, g6, h7'],
    fen: '6k1/5p1p/6p1/8/2B5/5Q2/8/6K1 w - - 0 1',
    solutionSan: 'Qxf7+',
    hint: 'Take on f7 supported by the bishop on c4.'
  },
  {
    id: 'bf-pawn-break',
    title: 'Rook Promotion Finisher',
    sideToMove: 'b',
    piecesText: ['White: Kh1, Pawn g2, h2', 'Black: Kg7, Re8, Pawn e2'],
    fen: '4r3/6k1/8/8/8/8/4p1PP/7K b - - 0 1',
    solutionSan: 'e1=Q+',
    hint: 'Promote the e2 pawn cleanly with check.'
  }
];

export function loadVisionBestScore(): number {
  try {
    const raw = localStorage.getItem(VISION_BEST_STORAGE_KEY);
    return raw ? Math.max(0, Number(raw) || 0) : 0;
  } catch {
    return 0;
  }
}

export const VisionTrainer: React.FC = () => {
  const { theme, pieceSet, settings } = useAppTheme();
  const viewRef = useSpatialView<HTMLDivElement>();
  const boardTheme = resolveBoardTheme(settings);

  const [suite, setSuite] = useState<VisionSuite>('coordinates');

  // --- Coordinates Sprint state ---
  const [mode, setMode] = useState<VisionMode>('timed');
  const [orientation, setOrientation] = useState<VisionOrientation>('white');
  const [showStartingPieces, setShowStartingPieces] = useState<boolean>(true);
  const [activeFlipped, setActiveFlipped] = useState<boolean>(false);

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [finished, setFinished] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(30);

  const [targetSquare, setTargetSquare] = useState<Square>(() => randomSquare());
  const [score, setScore] = useState<number>(0);
  const [attempts, setAttempts] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [bestScore, setBestScore] = useState<number>(() => loadVisionBestScore());
  const [feedback, setFeedback] = useState<{
    clicked: Square;
    correct: boolean;
    expected: Square;
  } | null>(null);

  const [avgMs, setAvgMs] = useState<number | null>(null);
  const targetShownAtRef = useRef<number>(Date.now());
  const reactionSumRef = useRef<number>(0);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- Square Color Quiz state ---
  const [colorSquare, setColorSquare] = useState<Square>(() => randomSquare());
  const [colorStreak, setColorStreak] = useState(0);
  const [colorCorrectCount, setColorCorrectCount] = useState(0);
  const [colorFeedback, setColorFeedback] = useState<string | null>(null);

  // --- Knight Path state ---
  const [knightPuzzle, setKnightPuzzle] = useState(() => buildKnightPuzzle());
  const [knightPos, setKnightPos] = useState<Square>(() => knightPuzzle.start);
  const [knightHops, setKnightHops] = useState<number>(0);
  const [knightMsg, setKnightMsg] = useState<string>('Click any legal L-shaped knight square to reach the target in 2 moves.');

  // --- Blindfold Tactics state ---
  const [blindfoldIdx, setBlindfoldIdx] = useState(0);
  const [blindfoldAnswer, setBlindfoldAnswer] = useState('');
  const [peekBoard, setPeekBoard] = useState(false);
  const [blindfoldResult, setBlindfoldResult] = useState<'idle' | 'correct' | 'wrong'>('idle');

  const startingPieces = useMemo(() => {
    const map = new Map<Square, { type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: 'w' | 'b' }>();
    if (!showStartingPieces) return map;
    const chess = new Chess();
    for (const row of chess.board()) {
      for (const piece of row) {
        if (piece) {
          map.set(piece.square, { type: piece.type, color: piece.color });
        }
      }
    }
    return map;
  }, [showStartingPieces]);

  useEffect(() => {
    if (orientation === 'white') setActiveFlipped(false);
    else if (orientation === 'black') setActiveFlipped(true);
  }, [orientation]);

  useEffect(() => {
    if (!isRunning || mode !== 'timed' || suite !== 'coordinates') return;
    const timer = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          setIsRunning(false);
          setFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning, mode, suite]);

  useEffect(() => {
    if (mode === 'timed' && score > bestScore) {
      setBestScore(score);
      try {
        localStorage.setItem(VISION_BEST_STORAGE_KEY, String(score));
        window.dispatchEvent(new Event(PROGRESS_EVENT));
      } catch {
        // ignore storage errors
      }
    }
  }, [score, bestScore, mode]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const startSession = (nextMode: VisionMode = mode) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setMode(nextMode);
    setScore(0);
    setAttempts(0);
    setStreak(0);
    setAvgMs(null);
    reactionSumRef.current = 0;
    setSecondsLeft(30);
    setFinished(false);
    setFeedback(null);
    setTargetSquare(randomSquare());
    targetShownAtRef.current = Date.now();
    if (orientation === 'random') {
      setActiveFlipped(Math.random() < 0.5);
    }
    setIsRunning(true);
  };

  const handleSquareClick = (sq: Square) => {
    if (finished) return;
    if (!isRunning) {
      setIsRunning(true);
      targetShownAtRef.current = Date.now();
    }

    const now = Date.now();
    const reaction = Math.max(80, Math.min(8000, now - targetShownAtRef.current));
    const isCorrect = sq === targetSquare;
    setAttempts(prev => prev + 1);

    if (isCorrect) {
      sounds.playMove();
      const nextScore = score + 1;
      setScore(nextScore);
      setStreak(prev => prev + 1);
      reactionSumRef.current += reaction;
      setAvgMs(Math.round(reactionSumRef.current / nextScore));
      setFeedback({ clicked: sq, correct: true, expected: targetSquare });
      setTargetSquare(randomSquare(targetSquare));
      targetShownAtRef.current = now;
      if (orientation === 'random' && nextScore % 3 === 0) {
        setActiveFlipped(f => !f);
      }
    } else {
      sounds.playBlunder();
      setStreak(0);
      setFeedback({ clicked: sq, correct: false, expected: targetSquare });
    }

    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      setFeedback(null);
    }, 420);
  };

  const handleKnightBoardClick = (sq: Square) => {
    const legal = knightDestinations(knightPos);
    if (!legal.includes(sq)) return;
    sounds.playMove();
    const nextHops = knightHops + 1;
    setKnightPos(sq);
    setKnightHops(nextHops);
    if (sq === knightPuzzle.target) {
      sounds.playPuzzleSuccess();
      setKnightMsg(`Target ${knightPuzzle.target} reached in ${nextHops} ${nextHops === 1 ? 'hop' : 'hops'}!`);
    } else if (nextHops >= 3) {
      setKnightMsg(`Reached ${sq} (${nextHops} hops). Keep going or generate a new Knight Path.`);
    } else {
      setKnightMsg(`Knight hopped to ${sq}. 1 hop away from ${knightPuzzle.target}?`);
    }
  };

  const nextKnightChallenge = () => {
    const p = buildKnightPuzzle();
    setKnightPuzzle(p);
    setKnightPos(p.start);
    setKnightHops(0);
    setKnightMsg(`Move the knight from ${p.start} to ${p.target} in 2 hops.`);
  };

  const answerSquareColor = (guess: 'light' | 'dark') => {
    const actual = isLightSquare(colorSquare) ? 'light' : 'dark';
    if (guess === actual) {
      sounds.playMove();
      setColorStreak(s => s + 1);
      setColorCorrectCount(c => c + 1);
      setColorFeedback(`${colorSquare} is ${actual.toUpperCase()}!`);
      setColorSquare(randomSquare(colorSquare));
    } else {
      sounds.playBlunder();
      setColorStreak(0);
      setColorFeedback(`Not ${guess} — ${colorSquare} is ${actual.toUpperCase()}.`);
    }
  };

  const activeBlindfold = BLINDFOLD_CHALLENGES[blindfoldIdx % BLINDFOLD_CHALLENGES.length];
  const blindfoldBoard = useMemo(() => new Chess(activeBlindfold.fen), [activeBlindfold.fen]);

  const submitBlindfold = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = blindfoldAnswer.trim().replace(/[+#!?]/g, '').toLowerCase();
    const targetNorm = activeBlindfold.solutionSan.replace(/[+#!?]/g, '').toLowerCase();
    if (normalized === targetNorm) {
      sounds.playPuzzleSuccess();
      setBlindfoldResult('correct');
      setPeekBoard(true);
    } else {
      sounds.playBlunder();
      setBlindfoldResult('wrong');
    }
  };

  const displayRanks = activeFlipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = activeFlipped ? [...FILES].reverse() : FILES;
  const accuracy = attempts > 0 ? Math.round((score / attempts) * 100) : 100;

  return (
    <div ref={viewRef} className="gm-stage flex-1 min-h-0 flex flex-col gap-3 lg:overflow-hidden">
      {/* Drill Suite Selector */}
      <HorizontalScrollRow
        ariaLabel="Vision drill suites"
        activeKey={suite}
        fadeColor={theme.cardHex}
        className="gm-panel rounded-xl p-2 border"
        style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
      >
        {([
          { id: 'coordinates', label: 'Coordinates Sprint' },
          { id: 'square_color', label: 'Square Color Quiz' },
          { id: 'knight_path', label: 'Knight Path' },
          { id: 'blindfold', label: 'Blindfold Tactics' }
        ] as const).map(tab => {
          const active = suite === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSuite(tab.id)}
              className="px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
              style={
                active
                  ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                  : { color: theme.textSecondary }
              }
            >
              {tab.label}
            </button>
          );
        })}
      </HorizontalScrollRow>

      {/* Mode 1: Original Coordinate Vision Sprint */}
      {suite === 'coordinates' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch lg:overflow-hidden">
          <div className="lg:col-span-7 min-h-0 flex flex-col items-center lg:justify-center gap-3 lg:overflow-hidden">
            <div
              className="gm-panel w-full max-w-[520px] rounded-xl px-4 py-3 border flex items-center justify-between gap-3"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  {finished ? 'Sprint Complete' : 'Find Square'}
                </div>
                <div className="font-mono text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: theme.accentHex }}>
                  {finished ? `${score} Squares` : targetSquare}
                </div>
              </div>

              <div className="flex items-center gap-4 font-mono text-xs font-bold tabular-nums">
                {mode === 'timed' && (
                  <div className="flex items-center gap-1.5">
                    <Timer className="w-4 h-4" style={{ color: secondsLeft <= 8 && isRunning ? '#f43f5e' : theme.accentHex }} />
                    <span style={{ color: secondsLeft <= 8 && isRunning ? '#f43f5e' : theme.textPrimary }}>
                      0:{String(secondsLeft).padStart(2, '0')}
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-orange-500" />
                  <span>{streak}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <span>Best {bestScore}</span>
                </div>
              </div>
            </div>

            <div
              className="relative w-full max-w-[520px] aspect-square rounded-xl overflow-hidden shadow-2xl border select-none grid grid-cols-8 grid-rows-8"
              style={{ borderColor: theme.cardBorderHex }}
              aria-label="Coordinate Vision Training Board"
            >
              {displayRanks.map(rank =>
                displayFiles.map(file => {
                  const sq = `${file}${rank}` as Square;
                  const origFileIdx = FILES.indexOf(file);
                  const origRankIdx = RANKS.indexOf(rank);
                  const isLight = (origFileIdx + origRankIdx) % 2 === 0;
                  const piece = startingPieces.get(sq);
                  const isClickedFeedback = feedback?.clicked === sq;
                  const isExpectedHint = feedback && !feedback.correct && feedback.expected === sq;

                  return (
                    <button
                      key={sq}
                      type="button"
                      onClick={() => handleSquareClick(sq)}
                      aria-label={`Square ${sq}`}
                      className={`chess-square-btn ${
                        isClickedFeedback || isExpectedHint ? '' : isLight ? 'chess-sq-light' : 'chess-sq-dark'
                      } relative w-full h-full flex items-center justify-center focus:outline-none`}
                      style={
                        isClickedFeedback || isExpectedHint
                          ? {
                              backgroundColor: isClickedFeedback
                                ? feedback.correct
                                  ? '#10b981'
                                  : '#f43f5e'
                                : `${theme.accentHex}88`
                            }
                          : undefined
                      }
                    >
                      {piece && (
                        <span className="w-[74%] h-[74%] opacity-85 pointer-events-none">
                          <ChessPieceIcon type={piece.type} color={piece.color} set={pieceSet} />
                        </span>
                      )}
                      {isClickedFeedback && (
                        <span className="absolute inset-0 flex items-center justify-center font-mono text-xs font-extrabold text-white drop-shadow">
                          {sq}
                        </span>
                      )}
                    </button>
                  );
                })
              )}

              {!finished && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
                  <span
                    className="font-mono text-4xl sm:text-5xl font-black tracking-tight px-4 py-1.5 rounded-xl opacity-30"
                    style={{ color: theme.textPrimary, backgroundColor: `${theme.cardHex}85` }}
                  >
                    {targetSquare}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 min-h-0 flex flex-col gap-4 lg:overflow-y-auto lg:pr-1">
            <div
              data-gm-enter
              className="gm-panel rounded-xl p-5 border flex flex-col gap-4"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <div>
                <h2 className="font-display text-lg font-bold flex items-center gap-2" style={{ color: theme.textPrimary }}>
                  <Crosshair className="w-5 h-5" style={{ color: theme.accentHex }} />
                  Coordinate Vision Trainer
                </h2>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: theme.textSecondary }}>
                  Spot target squares instantaneously without rank or file labels.
                </p>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  Drill Format
                </span>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg border" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                  <button
                    type="button"
                    onClick={() => startSession('timed')}
                    className="py-2 px-3 rounded-md text-xs font-bold transition cursor-pointer"
                    style={mode === 'timed' ? { backgroundColor: theme.accentHex, color: theme.accentTextHex } : { color: theme.textSecondary }}
                  >
                    30s Speed Sprint
                  </button>
                  <button
                    type="button"
                    onClick={() => startSession('practice')}
                    className="py-2 px-3 rounded-md text-xs font-bold transition cursor-pointer"
                    style={mode === 'practice' ? { backgroundColor: theme.accentHex, color: theme.accentTextHex } : { color: theme.textSecondary }}
                  >
                    Endless Practice
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  Board Perspective
                </span>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg border" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                  {([
                    { id: 'white', label: 'White' },
                    { id: 'black', label: 'Black' },
                    { id: 'random', label: 'Auto-Flip' }
                  ] as const).map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOrientation(opt.id)}
                      className="py-1.5 px-2.5 rounded-md text-xs font-bold transition cursor-pointer"
                      style={orientation === opt.id ? { backgroundColor: theme.accentHex, color: theme.accentTextHex } : { color: theme.textSecondary }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between text-xs py-1 cursor-pointer">
                <span className="font-semibold" style={{ color: theme.textSecondary }}>
                  Show Starting Chess Pieces
                </span>
                <input
                  type="checkbox"
                  checked={showStartingPieces}
                  onChange={e => setShowStartingPieces(e.target.checked)}
                  className="w-4 h-4 rounded cursor-pointer"
                  style={{ accentColor: theme.accentHex }}
                />
              </label>

              <div className="grid grid-cols-3 gap-2 pt-3 border-t text-center" style={{ borderColor: theme.cardBorderHex }}>
                <div>
                  <div className="text-[11px]" style={{ color: theme.textMutedHex }}>Score</div>
                  <div className="font-mono text-lg font-extrabold tabular-nums" style={{ color: theme.accentHex }}>{score}</div>
                </div>
                <div>
                  <div className="text-[11px]" style={{ color: theme.textMutedHex }}>Accuracy</div>
                  <div className="font-mono text-lg font-extrabold tabular-nums" style={{ color: theme.textPrimary }}>{accuracy}%</div>
                </div>
                <div>
                  <div className="text-[11px]" style={{ color: theme.textMutedHex }}>Avg Speed</div>
                  <div className="font-mono text-lg font-extrabold tabular-nums" style={{ color: theme.textPrimary }}>
                    {avgMs !== null ? `${(avgMs / 1000).toFixed(2)}s` : '—'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => startSession(mode)}
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition hover:opacity-90 cursor-pointer"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                {isRunning || finished ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{finished ? 'Play Again' : isRunning ? 'Restart Sprint' : 'Start 30s Challenge'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Square Color Visualization Quiz */}
      {suite === 'square_color' && (
        <div
          className="gm-panel rounded-xl p-6 border max-w-2xl mx-auto w-full flex flex-col items-center gap-5 text-center"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold" style={{ color: theme.textPrimary }}>
              Mental Square Color Quiz
            </h2>
            <p className="text-xs" style={{ color: theme.textMutedHex }}>
              Visualize the board in your head — is this coordinate a Light or Dark square?
            </p>
          </div>

          <div
            className="w-36 h-36 rounded-2xl border flex items-center justify-center font-mono text-5xl font-black"
            style={{ backgroundColor: theme.cardSecondaryHex, borderColor: `${theme.accentHex}55`, color: theme.accentHex }}
          >
            {colorSquare}
          </div>

          {colorFeedback && (
            <div className="text-xs font-bold" style={{ color: colorStreak > 0 ? '#10b981' : '#f43f5e' }}>
              {colorFeedback}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 w-full max-w-sm">
            <button
              type="button"
              onClick={() => answerSquareColor('light')}
              className="py-3.5 px-4 rounded-xl border font-bold text-sm cursor-pointer transition hover:opacity-90"
              style={{ backgroundColor: boardTheme.lightHex, borderColor: theme.cardBorderHex, color: '#0f172a' }}
            >
              Light Square
            </button>
            <button
              type="button"
              onClick={() => answerSquareColor('dark')}
              className="py-3.5 px-4 rounded-xl border font-bold text-sm cursor-pointer transition hover:opacity-90"
              style={{ backgroundColor: boardTheme.darkHex, borderColor: theme.cardBorderHex, color: '#ffffff' }}
            >
              Dark Square
            </button>
          </div>

          <div className="flex items-center gap-6 font-mono text-xs font-bold tabular-nums" style={{ color: theme.textSecondary }}>
            <span>Streak: <strong style={{ color: theme.accentHex }}>{colorStreak}</strong></span>
            <span>Solved: <strong style={{ color: theme.textPrimary }}>{colorCorrectCount}</strong></span>
          </div>
        </div>
      )}

      {/* Mode 3: Knight Path Planner */}
      {suite === 'knight_path' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch lg:overflow-hidden">
          <div className="lg:col-span-7 min-h-0 flex flex-col items-center lg:justify-center gap-3 lg:overflow-hidden">
            <div
              className="w-full max-w-[480px] aspect-square rounded-xl overflow-hidden border grid grid-cols-8 grid-rows-8"
              style={{ borderColor: theme.cardBorderHex }}
            >
              {RANKS.map((rank, rIdx) =>
                FILES.map((file, fIdx) => {
                  const sq = `${file}${rank}` as Square;
                  const isLight = (rIdx + fIdx) % 2 === 0;
                  const isKnightHere = sq === knightPos;
                  const isTarget = sq === knightPuzzle.target;
                  const isReachable = knightDestinations(knightPos).includes(sq);
                  return (
                    <button
                      key={sq}
                      type="button"
                      onClick={() => handleKnightBoardClick(sq)}
                      className="relative flex items-center justify-center cursor-pointer"
                      style={{
                        backgroundColor: isTarget
                          ? '#10b98166'
                          : isLight
                          ? boardTheme.lightHex
                          : boardTheme.darkHex
                      }}
                    >
                      {isReachable && !isKnightHere && (
                        <span
                          className="w-3.5 h-3.5 rounded-full"
                          style={{ backgroundColor: `${theme.accentHex}aa` }}
                        />
                      )}
                      {isKnightHere && (
                        <span className="w-[78%] h-[78%]">
                          <ChessPieceIcon type="n" color="w" set={pieceSet} />
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-5 min-h-0 lg:overflow-y-auto gm-panel rounded-xl p-5 border flex flex-col gap-4" style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}>
            <h2 className="font-display text-lg font-bold flex items-center gap-2" style={{ color: theme.textPrimary }}>
              <Sparkles className="w-5 h-5" style={{ color: theme.accentHex }} />
              Knight Path Calculator
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary }}>
              Navigate the knight from <strong className="font-mono">{knightPuzzle.start}</strong> to <strong className="font-mono">{knightPuzzle.target}</strong> in as few hops as possible.
            </p>
            <div className="p-3 rounded-lg border text-xs font-semibold" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.accentHex }}>
              {knightMsg}
            </div>
            <div className="font-mono text-xs tabular-nums" style={{ color: theme.textMutedHex }}>
              Hops taken: <strong style={{ color: theme.textPrimary }}>{knightHops}</strong> · Par: 2
            </div>
            <button
              type="button"
              onClick={nextKnightChallenge}
              className="gm-3d-btn py-2.5 px-4 rounded-xl text-xs font-bold cursor-pointer"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              New Knight Challenge
            </button>
          </div>
        </div>
      )}

      {/* Mode 4: Blindfold Tactics Visualization */}
      {suite === 'blindfold' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch lg:overflow-hidden">
          <div
            className="lg:col-span-6 min-h-0 lg:overflow-y-auto gm-panel rounded-xl p-5 border flex flex-col gap-4"
            style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono font-bold uppercase" style={{ color: theme.accentHex }}>
                  {activeBlindfold.sideToMove === 'w' ? 'White to move' : 'Black to move'}
                </div>
                <h2 className="font-display text-lg font-bold" style={{ color: theme.textPrimary }}>
                  {activeBlindfold.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPeekBoard(p => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer"
                style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary, backgroundColor: theme.cardSecondaryHex }}
              >
                {peekBoard ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{peekBoard ? 'Hide Board' : 'Peek Board'}</span>
              </button>
            </div>

            <div className="rounded-xl p-3.5 border space-y-1.5 font-mono text-xs" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
              {activeBlindfold.piecesText.map(line => (
                <div key={line} style={{ color: theme.textPrimary }}>
                  {line}
                </div>
              ))}
            </div>

            <form onSubmit={submitBlindfold} className="flex gap-2">
              <input
                type="text"
                value={blindfoldAnswer}
                onChange={e => setBlindfoldAnswer(e.target.value)}
                placeholder="Type winning move in SAN (e.g. Re8#)"
                className="flex-1 px-3 py-2 rounded-lg border text-xs font-mono focus:outline-none"
                style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
              />
              <button
                type="submit"
                className="gm-3d-btn px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                Verify
              </button>
            </form>

            {blindfoldResult === 'correct' && (
              <div className="flex items-center gap-2 text-xs font-bold" style={{ color: '#10b981' }}>
                <Check className="w-4 h-4" />
                <span>Spot on! {activeBlindfold.solutionSan} solves the position cleanly.</span>
              </div>
            )}
            {blindfoldResult === 'wrong' && (
              <div className="text-xs font-semibold" style={{ color: '#f97316' }}>
                Hint: {activeBlindfold.hint}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setBlindfoldIdx(i => (i + 1) % BLINDFOLD_CHALLENGES.length);
                setBlindfoldAnswer('');
                setBlindfoldResult('idle');
                setPeekBoard(false);
              }}
              className="py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer self-start"
              style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary, backgroundColor: theme.cardSecondaryHex }}
            >
              Next Blindfold Position →
            </button>
          </div>

          <div className="lg:col-span-6 min-h-0 flex items-center justify-center lg:overflow-hidden">
            {peekBoard ? (
              <div
                className="w-full max-w-[420px] aspect-square rounded-xl overflow-hidden border grid grid-cols-8 grid-rows-8"
                style={{ borderColor: theme.cardBorderHex }}
              >
                {RANKS.map((rank, rIdx) =>
                  FILES.map((file, fIdx) => {
                    const sq = `${file}${rank}` as Square;
                    const isLight = (rIdx + fIdx) % 2 === 0;
                    const p = blindfoldBoard.get(sq);
                    return (
                      <div
                        key={sq}
                        className="flex items-center justify-center"
                        style={{ backgroundColor: isLight ? boardTheme.lightHex : boardTheme.darkHex }}
                      >
                        {p && (
                          <div className="w-[80%] h-[80%]">
                            <ChessPieceIcon type={p.type} color={p.color} set={pieceSet} />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div
                className="w-full max-w-[420px] aspect-square rounded-xl border flex flex-col items-center justify-center gap-2 p-6 text-center"
                style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
              >
                <EyeOff className="w-8 h-8" style={{ color: theme.accentHex }} />
                <div className="font-display text-sm font-bold" style={{ color: theme.textPrimary }}>
                  Board Hidden for Pure Calculation
                </div>
                <p className="text-xs max-w-xs" style={{ color: theme.textMutedHex }}>
                  Picture the piece coordinates listed on the left and enter your winning move, or press Peek Board to verify.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

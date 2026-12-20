import { Chess, Square } from 'chess.js';
import { GameHistoryItem, MoveAnalysis, UserProfile } from '../types/chess';
import { isGameUnreviewed } from './batchAudit';
import { computeGamePhaseAccuracy, winChanceFromCp } from './chessEngine';
import { detectOpening } from './openings';

export type PillarId =
  | 'openings'
  | 'tactics'
  | 'capitalization'
  | 'resourcefulness'
  | 'timeManagement'
  | 'endgame';

export interface ScoutingPillar {
  id: PillarId;
  label: string;
  shortLabel: string;
  score: number;
  benchmark: number;
  sampleCount: number;
  summary: string;
  actionLabel: string;
}

export type WorkoutCategory = 'retry_mistake' | 'convert_edge' | 'defend_pressure';

export interface WeaknessWorkout {
  id: string;
  category: WorkoutCategory;
  categoryLabel: string;
  gameId: string;
  gameTitle: string;
  fen: string;
  sideToMove: 'w' | 'b';
  playedSan: string;
  bestMoveSan: string;
  bestFrom: Square;
  bestTo: Square;
  evalBeforeCp: number;
  evalLossCp: number;
  winLossPct: number;
  explanation: string;
}

export interface OpeningTelemetryRow {
  eco: string;
  openingName: string;
  gamesCount: number;
  wins: number;
  draws: number;
  losses: number;
  winRatePct: number;
  avgOpeningAccuracy: number;
  earliestMistakePly: number | null;
  earliestMistakeSan: string | null;
}

export interface BlunderTimelineBucket {
  bucketLabel: string;
  blunderCount: number;
  moveCount: number;
  blunderRatePct: number;
}

export interface ScoutingReport360 {
  overallScore: number;
  peerRating: number;
  analyzedGamesCount: number;
  unreviewedGamesCount: number;
  totalMovesSampled: number;
  phaseAccuracy: {
    opening: number | null;
    middlegame: number | null;
    endgame: number | null;
  };
  pillars: ScoutingPillar[];
  weakestPillar: ScoutingPillar;
  strongestPillar: ScoutingPillar;
  workouts: WeaknessWorkout[];
  openingFirstMistakes: OpeningTelemetryRow[];
  blunderTimeline: BlunderTimelineBucket[];
  blunderMotifs: { motif: string; count: number }[];
}

export const WORKOUTS_SOLVED_STORAGE_KEY = 'gm_360_workouts_solved_v1';

export function loadSolvedWorkouts(): Set<string> {
  try {
    const raw = localStorage.getItem(WORKOUTS_SOLVED_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function markWorkoutSolved(id: string): Set<string> {
  const next = loadSolvedWorkouts();
  next.add(id);
  try {
    localStorage.setItem(WORKOUTS_SOLVED_STORAGE_KEY, JSON.stringify([...next]));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

function average(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function moveAccuracyOf(m: MoveAnalysis): number {
  if (typeof m.moveAccuracy === 'number') return m.moveAccuracy;
  switch (m.classification) {
    case 'brilliant':
    case 'great':
    case 'best':
    case 'book':
      return 98;
    case 'good':
      return 84;
    case 'inaccuracy':
      return 64;
    case 'mistake':
      return 38;
    case 'missed_win':
      return 35;
    case 'blunder':
      return 12;
    default:
      return 78;
  }
}

export function classifyBlunderMotif(m: MoveAnalysis): string {
  const comment = (m.commentary || '').toLowerCase();
  if (comment.includes('mate')) return 'Missed Checkmate / Mate Threat';
  if (comment.includes('fork') || comment.includes('check')) return 'Missed Fork or Check';
  if (comment.includes('hang') || comment.includes('capture') || comment.includes('undefended')) {
    return 'Hanging Piece / Loose Square';
  }
  if (m.classification === 'missed_win') return 'Missed Winning Shot';
  const before = m.evalBefore ?? 0;
  const after = m.evalAfter ?? 0;
  if (Math.abs(before - after) >= 350) return 'Major Tactical Oversight';
  return 'Positional / Calculation Slip';
}

export function buildScoutingReport360(
  profile: UserProfile,
  matches: GameHistoryItem[]
): ScoutingReport360 {
  const peerRating = clamp(Math.round((profile.ratings.rapid + 100) / 50) * 50, 800, 2600);
  const benchmark = clamp(Math.round(52 + (peerRating - 1000) * 0.022), 54, 88);

  const openingScores: number[] = [];
  const middlegameScores: number[] = [];
  const tacticScores: number[] = [];
  const capitalizationScores: number[] = [];
  const resourcefulnessScores: number[] = [];
  const lateGameScores: number[] = [];
  const endgameScores: number[] = [];

  const openingGroups = new Map<
    string,
    {
      eco: string;
      openingName: string;
      gamesCount: number;
      wins: number;
      draws: number;
      losses: number;
      accs: number[];
      earliestMistakePly: number | null;
      earliestMistakeSan: string | null;
    }
  >();

  const timelineBuckets = [
    { label: 'Moves 1–10', minMove: 1, maxMove: 10, blunders: 0, moves: 0 },
    { label: 'Moves 11–20', minMove: 11, maxMove: 20, blunders: 0, moves: 0 },
    { label: 'Moves 21–30', minMove: 21, maxMove: 30, blunders: 0, moves: 0 },
    { label: 'Moves 31+', minMove: 31, maxMove: Infinity, blunders: 0, moves: 0 }
  ];

  const motifCounts = new Map<string, number>();
  const workouts: WeaknessWorkout[] = [];

  let analyzedGamesCount = 0;
  let unreviewedGamesCount = 0;
  let totalMovesSampled = 0;

  for (const g of matches) {
    const moves = g.analyzedMoves ?? [];
    if (moves.length === 0 || isGameUnreviewed(g)) {
      if (moves.length > 0 || Boolean(g.pgn)) {
        unreviewedGamesCount += 1;
      }
      continue;
    }

    analyzedGamesCount += 1;
    const isWhite = g.playerColor === 'w';
    const sign = isWhite ? 1 : -1;

    const phaseAcc = computeGamePhaseAccuracy(moves, g.playerColor);
    if (phaseAcc.opening !== null) openingScores.push(phaseAcc.opening);
    if (phaseAcc.middlegame !== null) middlegameScores.push(phaseAcc.middlegame);
    if (phaseAcc.endgame !== null) endgameScores.push(phaseAcc.endgame);

    const sanList = moves.map((m) => m.san);
    const detected = detectOpening(sanList.slice(0, 14)) ?? { eco: 'A00', name: 'Irregular Opening' };
    const opKey = `${detected.eco}::${detected.name}`;
    const opEntry = openingGroups.get(opKey) ?? {
      eco: detected.eco,
      openingName: detected.name,
      gamesCount: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      accs: [] as number[],
      earliestMistakePly: null as number | null,
      earliestMistakeSan: null as string | null
    };
    opEntry.gamesCount += 1;
    if ((g.result === '1-0' && isWhite) || (g.result === '0-1' && !isWhite)) {
      opEntry.wins += 1;
    } else if (g.result === '1/2-1/2') {
      opEntry.draws += 1;
    } else {
      opEntry.losses += 1;
    }

    let replayChess: Chess | null = null;
    if (g.variant === 'standard') {
      try {
        replayChess = g.startFen ? new Chess(g.startFen) : new Chess();
      } catch {
        replayChess = null;
      }
    }

    let prevAdvantage = false;
    let gameCapitalizationHits = 0;
    let gameCapitalizationChances = 0;

    moves.forEach((m, idx) => {
      const fenBeforeReplay = replayChess ? replayChess.fen() : undefined;
      if (replayChess) {
        try {
          replayChess.move(m.san);
        } catch {
          try {
            replayChess.move({ from: m.from, to: m.to, promotion: m.promotion });
          } catch {
            replayChess = null;
          }
        }
      }

      const plyMoverIsPlayer = (idx % 2 === 0) === isWhite;
      if (!plyMoverIsPlayer) return;

      totalMovesSampled += 1;
      const moveNum = Math.floor(idx / 2) + 1;
      const acc = moveAccuracyOf(m);
      const beforeForPlayer = (m.evalBefore ?? 0) * sign;
      const afterForPlayer = (m.evalAfter ?? m.evalBefore ?? 0) * sign;
      const evalLossCp = Math.max(0, Math.round(beforeForPlayer - afterForPlayer));

      const winBeforeWhite = winChanceFromCp(m.evalBefore ?? 0);
      const winAfterWhite = winChanceFromCp(m.evalAfter ?? m.evalBefore ?? 0);
      const moverWinBefore = isWhite ? winBeforeWhite : 100 - winBeforeWhite;
      const moverWinAfter = isWhite ? winAfterWhite : 100 - winAfterWhite;
      const winLossPct = Math.max(0, Number((moverWinBefore - moverWinAfter).toFixed(1)));
      const isBlunderMove = winLossPct > 25 || m.classification === 'blunder';

      const bucket = timelineBuckets.find((b) => moveNum >= b.minMove && moveNum <= b.maxMove);
      if (bucket) {
        bucket.moves += 1;
        if (isBlunderMove) bucket.blunders += 1;
      }

      if (idx < 14) {
        opEntry.accs.push(acc);
        if (
          (m.classification === 'mistake' || isBlunderMove) &&
          (opEntry.earliestMistakePly === null || idx + 1 < opEntry.earliestMistakePly)
        ) {
          opEntry.earliestMistakePly = idx + 1;
          opEntry.earliestMistakeSan = m.san;
        }
      }

      if (m.classification === 'mistake' || isBlunderMove || m.classification === 'missed_win') {
        tacticScores.push(acc);
        if (isBlunderMove || m.classification === 'mistake') {
          const motif = classifyBlunderMotif(m);
          motifCounts.set(motif, (motifCounts.get(motif) ?? 0) + 1);
        }
      } else {
        tacticScores.push(acc);
      }

      if (beforeForPlayer >= 180) {
        gameCapitalizationChances += 1;
        prevAdvantage = true;
        if (afterForPlayer >= 140) {
          gameCapitalizationHits += 1;
          capitalizationScores.push(acc);
        } else {
          capitalizationScores.push(Math.min(acc, 35));
        }
      } else if (prevAdvantage && afterForPlayer >= 150) {
        capitalizationScores.push(acc);
      }

      if (beforeForPlayer <= -140 && beforeForPlayer >= -650) {
        resourcefulnessScores.push(acc);
      }

      if (idx >= 36) {
        lateGameScores.push(acc);
      }

      // Extract real Weakness Workout drill from mistakes/blunders/missed wins
      if (
        fenBeforeReplay &&
        m.bestMoveSan &&
        m.bestMoveFrom &&
        m.bestMoveTo &&
        m.bestMoveSan !== m.san &&
        (isBlunderMove || m.classification === 'mistake' || m.classification === 'missed_win') &&
        workouts.length < 24
      ) {
        const category: WorkoutCategory =
          beforeForPlayer >= 180
            ? 'convert_edge'
            : beforeForPlayer <= -140
            ? 'defend_pressure'
            : 'retry_mistake';
        const categoryLabel =
          category === 'convert_edge'
            ? 'Convert Winning Edge'
            : category === 'defend_pressure'
            ? 'Defend Under Pressure'
            : 'Retry Mistakes';

        workouts.push({
          id: `${g.id}-ply-${idx}`,
          category,
          categoryLabel,
          gameId: g.id,
          gameTitle: `vs ${g.opponentName} · Move ${moveNum}`,
          fen: fenBeforeReplay,
          sideToMove: g.playerColor,
          playedSan: m.san,
          bestMoveSan: m.bestMoveSan,
          bestFrom: m.bestMoveFrom as Square,
          bestTo: m.bestMoveTo as Square,
          evalBeforeCp: Math.round(beforeForPlayer),
          evalLossCp,
          winLossPct,
          explanation:
            m.commentary ||
            `${m.bestMoveSan} kept ${(Math.round(beforeForPlayer) / 100).toFixed(1)} instead of dropping ${winLossPct.toFixed(1)}% win probability with ${m.san}.`
        });
      }
    });

    if (gameCapitalizationChances === 0 && (g.result === (isWhite ? '1-0' : '0-1'))) {
      capitalizationScores.push(90);
    } else if (gameCapitalizationChances > 0 && gameCapitalizationHits === gameCapitalizationChances) {
      capitalizationScores.push(94);
    }

    openingGroups.set(opKey, opEntry);
  }

  const openingAvg = average(openingScores);
  const middleAvg = average(middlegameScores);
  const tacticsAvg = average(tacticScores);
  const capAvg = average(capitalizationScores);
  const resAvg = average(resourcefulnessScores);
  const timeAvg = average(lateGameScores);
  const endgameAvg = average(endgameScores);

  const hasData = analyzedGamesCount > 0;
  const fallbackNeutral = hasData ? Math.round(tacticsAvg ?? 0) : 0;

  const pillars: ScoutingPillar[] = [
    {
      id: 'openings',
      label: 'Opening Preparation',
      shortLabel: 'Openings',
      score: hasData ? clamp(Math.round(openingAvg ?? fallbackNeutral), 0, 100) : 0,
      benchmark,
      sampleCount: openingScores.length,
      summary: 'Accuracy across the first 10 moves and theory survival.',
      actionLabel: 'Drill Repertoire'
    },
    {
      id: 'tactics',
      label: 'Tactical Alertness',
      shortLabel: 'Tactics',
      score: hasData ? clamp(Math.round(tacticsAvg ?? 0), 0, 100) : 0,
      benchmark: clamp(benchmark + 2, 50, 92),
      sampleCount: tacticScores.length,
      summary: 'Blunder avoidance (>25% Win% drop) and tactical shot precision.',
      actionLabel: 'Solve Tactical Drills'
    },
    {
      id: 'capitalization',
      label: 'Advantage Capitalization',
      shortLabel: 'Convert Edge',
      score: hasData ? clamp(Math.round(capAvg ?? fallbackNeutral), 0, 100) : 0,
      benchmark: clamp(benchmark + 1, 50, 90),
      sampleCount: capitalizationScores.length,
      summary: 'Converting ≥ +1.8 pawn edges into clean wins.',
      actionLabel: 'Practice Conversions'
    },
    {
      id: 'resourcefulness',
      label: 'Resourcefulness & Defense',
      shortLabel: 'Defense',
      score: hasData ? clamp(Math.round(resAvg ?? fallbackNeutral), 0, 100) : 0,
      benchmark: clamp(benchmark - 3, 46, 86),
      sampleCount: resourcefulnessScores.length,
      summary: 'Holding difficult positions and finding active counter-chances.',
      actionLabel: 'Practice Defense'
    },
    {
      id: 'timeManagement',
      label: 'Late-Middlegame Composure',
      shortLabel: 'Composure',
      score: hasData ? clamp(Math.round(timeAvg ?? fallbackNeutral), 0, 100) : 0,
      benchmark: clamp(benchmark - 1, 48, 88),
      sampleCount: lateGameScores.length,
      summary: 'Move quality beyond move 18 when calculation deepens.',
      actionLabel: 'Play Blitz Timed Drills'
    },
    {
      id: 'endgame',
      label: 'Endgame Technique',
      shortLabel: 'Endgame',
      score: hasData ? clamp(Math.round(endgameAvg ?? fallbackNeutral), 0, 100) : 0,
      benchmark,
      sampleCount: endgameScores.length,
      summary: 'King activity, pawn conversion, and precision after move 24.',
      actionLabel: 'Open Endgame Lab'
    }
  ];

  const sortedByScore = [...pillars].sort((a, b) => a.score - b.score);
  const weakestPillar = sortedByScore[0];
  const strongestPillar = sortedByScore[sortedByScore.length - 1];
  const populatedPillars = pillars.filter((p) => p.sampleCount > 0 || hasData);
  const overallScore =
    hasData && populatedPillars.length > 0
      ? Math.round(populatedPillars.reduce((acc, p) => acc + p.score, 0) / populatedPillars.length)
      : 0;

  const openingFirstMistakes: OpeningTelemetryRow[] = [...openingGroups.values()]
    .map((g) => ({
      eco: g.eco,
      openingName: g.openingName,
      gamesCount: g.gamesCount,
      wins: g.wins,
      draws: g.draws,
      losses: g.losses,
      winRatePct: g.gamesCount > 0 ? Math.round(((g.wins + g.draws * 0.5) / g.gamesCount) * 100) : 0,
      avgOpeningAccuracy: Math.round(average(g.accs) ?? 0),
      earliestMistakePly: g.earliestMistakePly,
      earliestMistakeSan: g.earliestMistakeSan
    }))
    .sort((a, b) => b.gamesCount - a.gamesCount || a.avgOpeningAccuracy - b.avgOpeningAccuracy);

  const blunderTimeline: BlunderTimelineBucket[] = timelineBuckets.map((b) => ({
    bucketLabel: b.label,
    blunderCount: b.blunders,
    moveCount: b.moves,
    blunderRatePct: b.moves > 0 ? Number(((b.blunders / b.moves) * 100).toFixed(1)) : 0
  }));

  const blunderMotifs = [...motifCounts.entries()]
    .map(([motif, count]) => ({ motif, count }))
    .sort((a, b) => b.count - a.count);

  return {
    overallScore,
    peerRating,
    analyzedGamesCount,
    unreviewedGamesCount,
    totalMovesSampled,
    phaseAccuracy: {
      opening: openingAvg !== null ? Number(openingAvg.toFixed(1)) : null,
      middlegame: middleAvg !== null ? Number(middleAvg.toFixed(1)) : null,
      endgame: endgameAvg !== null ? Number(endgameAvg.toFixed(1)) : null
    },
    pillars,
    weakestPillar,
    strongestPillar,
    workouts,
    openingFirstMistakes,
    blunderTimeline,
    blunderMotifs
  };
}

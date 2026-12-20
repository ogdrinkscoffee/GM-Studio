/**
 * Genuine playstyle shaping on top of the Elo calibration pipeline.
 *
 * All candidate moves must already lie inside the Elo-bounded acceptable
 * expected-points window before style heuristics can reorder them, so a
 * 2200-rated "Aggressive" bot never plays a 400-rated blunder just to attack.
 */
import { Chess } from 'chess.js';
import type { BotPlayStyle } from './chessEngine';
import { centipawnsToExpectedPoints } from './moveClassifier';
import {
  type EloBounds,
  type EloMoveCandidate,
  type EloProfile,
  createRng,
  getEloProfile,
  resolveEloStrength
} from './eloCalibration';

export type CanonicalPlayStyle = 'aggressive' | 'solid' | 'tactical' | 'gambiteer' | 'endgame' | 'balanced';

export interface PlayStyleDefinition {
  id: CanonicalPlayStyle;
  label: string;
  description: string;
  aliases: string[];
}

export const PLAYSTYLE_PROFILES: Record<CanonicalPlayStyle, PlayStyleDefinition> = {
  aggressive: {
    id: 'aggressive',
    label: 'Aggressive / Attacking',
    description: 'Hunts the enemy king, keeps queens on, and pushes attacking pawns.',
    aliases: ['aggressive', 'attacking', 'attacker']
  },
  solid: {
    id: 'solid',
    label: 'Solid / Positional',
    description: 'Castles early, protects the king, avoids pawn weaknesses and speculation.',
    aliases: ['solid', 'positional', 'defensive', 'classical-solid']
  },
  tactical: {
    id: 'tactical',
    label: 'Tactical / Sharp',
    description: 'Forcing checks, captures, forks, and high-complexity imbalances.',
    aliases: ['tactical', 'sharp', 'forcing']
  },
  gambiteer: {
    id: 'gambiteer',
    label: 'Gambiteer / Dynamic',
    description: 'Sacrifices material for development, open lines, and initiative.',
    aliases: ['gambiteer', 'gambit', 'dynamic', 'chaotic']
  },
  endgame: {
    id: 'endgame',
    label: 'Endgame Technician / Grinder',
    description: 'Trades into favorable endgames, activates the king, and pushes passed pawns.',
    aliases: ['endgame', 'grinder', 'technician']
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced / Classical',
    description: 'Minimal style bias; follows the engine principal variation closely.',
    aliases: ['balanced', 'adaptive', 'classical', 'default']
  }
};

export const PLAYSTYLE_IDS: CanonicalPlayStyle[] = [
  'aggressive',
  'solid',
  'tactical',
  'gambiteer',
  'endgame',
  'balanced'
];

export function normalizePlayStyle(style?: BotPlayStyle | string | null): CanonicalPlayStyle {
  if (!style) return 'balanced';
  const key = String(style).toLowerCase().trim();
  if (key in PLAYSTYLE_PROFILES) return key as CanonicalPlayStyle;
  for (const id of PLAYSTYLE_IDS) {
    if (PLAYSTYLE_PROFILES[id].aliases.includes(key)) return id;
  }
  return 'balanced';
}

export function getPlaystyleEvalWindow(targetElo: number): {
  maxEpDrop: number;
  temperatureEp: number;
  styleWeight: number;
  maxDropCpApprox: number;
} {
  const profile = getEloProfile(targetElo);
  // Approximate centipawn equivalent near 0.5 EP using derivative k/4 ≈ 0.00092052 per cp.
  const maxDropCpApprox = Math.round(profile.maxEpDrop / 0.00092052);
  return {
    maxEpDrop: profile.maxEpDrop,
    temperatureEp: profile.temperatureEp,
    styleWeight: profile.styleWeight,
    maxDropCpApprox
  };
}

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const CENTER = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set(['c3', 'c4', 'c5', 'c6', 'd3', 'd6', 'e3', 'e6', 'f3', 'f4', 'f5', 'f6']);
const FILES = 'abcdefgh';

function clampBias(n: number): number {
  return Math.max(-150, Math.min(150, Math.round(n)));
}

function squareToCoords(sq: string): { file: number; rank: number } {
  return { file: FILES.indexOf(sq[0] ?? 'a'), rank: Number(sq[1] ?? '1') };
}

function chebyshev(a: string, b: string): number {
  const ca = squareToCoords(a);
  const cb = squareToCoords(b);
  return Math.max(Math.abs(ca.file - cb.file), Math.abs(ca.rank - cb.rank));
}

function findKing(board: Chess, color: 'w' | 'b'): string | null {
  for (const row of board.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === color) return cell.square;
    }
  }
  return null;
}

function countKingZoneAttackers(board: Chess, attackerColor: 'w' | 'b', kingSq: string): number {
  const kc = squareToCoords(kingSq);
  const attacked = new Set<string>();
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const file = kc.file + df;
      const rank = kc.rank + dr;
      if (file < 0 || file > 7 || rank < 1 || rank > 8) continue;
      const sq = `${FILES[file]}${rank}`;
      for (const attacker of board.attackers(sq as never, attackerColor)) {
        attacked.add(attacker);
      }
    }
  }
  return attacked.size;
}

function materialFor(board: Chess, color: 'w' | 'b'): number {
  let total = 0;
  for (const row of board.board()) {
    for (const cell of row) {
      if (cell && cell.color === color) total += PIECE_VALUES[cell.type] ?? 0;
    }
  }
  return total;
}

function pawnStructurePenalty(board: Chess, color: 'w' | 'b'): number {
  const counts = new Array<number>(8).fill(0);
  for (const row of board.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type === 'p') {
        counts[FILES.indexOf(cell.square[0])] += 1;
      }
    }
  }
  let penalty = 0;
  for (let f = 0; f < 8; f++) {
    if (counts[f] > 1) penalty += 2 * (counts[f] - 1);
    if (counts[f] > 0) {
      const left = f > 0 ? counts[f - 1] : 0;
      const right = f < 7 ? counts[f + 1] : 0;
      if (left === 0 && right === 0) penalty += 1.5;
    }
  }
  return penalty;
}

function hasPassedPawn(board: Chess, color: 'w' | 'b', file: number, rank: number): boolean {
  for (const row of board.board()) {
    for (const cell of row) {
      if (!cell || cell.color === color || cell.type !== 'p') continue;
      const cf = FILES.indexOf(cell.square[0]);
      const cr = Number(cell.square[1]);
      if (Math.abs(cf - file) <= 1) {
        if (color === 'w' ? cr > rank : cr < rank) return false;
      }
    }
  }
  return true;
}

function onLineToward(to: string, target: string): boolean {
  const a = squareToCoords(to);
  const b = squareToCoords(target);
  const df = Math.abs(a.file - b.file);
  const dr = Math.abs(a.rank - b.rank);
  return a.file === b.file || a.rank === b.rank || df === dr;
}

function ownThreats(boardAfter: Chess, moverColor: 'w' | 'b'): Array<{ to: string; captured?: string; san: string; from: string }> {
  try {
    const parts = boardAfter.fen().split(' ');
    parts[1] = moverColor;
    const probe = new Chess(parts.join(' '));
    return probe.moves({ verbose: true }) as Array<{ to: string; captured?: string; san: string; from: string }>;
  } catch {
    return [];
  }
}

/**
 * Score a single candidate move for the requested playstyle. Returns a bias in
 * centipawn-like points, clamped to ±150. For positions chess.js cannot parse
 * (custom grids / some variants) returns a small style-consistent fallback.
 */
export function scorePlaystyleCandidate(
  fen: string | undefined,
  uci: string,
  styleInput?: BotPlayStyle | string
): number {
  const style = normalizePlayStyle(styleInput);
  if (style === 'balanced') return 0;

  if (uci.includes('@')) {
    // Crazyhouse drop: no standard board simulation; nudge by style.
    if (style === 'aggressive' || style === 'tactical') return 12;
    if (style === 'gambiteer') return 9;
    if (style === 'endgame') return 4;
    return 0;
  }
  if (!fen) return 0;

  let before: Chess;
  let sim: Chess;
  let executed: ReturnType<Chess['move']>;
  try {
    before = new Chess(fen);
    sim = new Chess(fen);
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    executed = sim.move({ from, to, promotion });
    if (!executed) return 0;
  } catch {
    return 0;
  }

  const moverColor = executed.color;
  const enemyColor: 'w' | 'b' = moverColor === 'w' ? 'b' : 'w';
  const isCheck = sim.inCheck();
  const isMate = sim.isCheckmate();
  const isCapture = Boolean(executed.captured);
  const capturedVal = executed.captured ? PIECE_VALUES[executed.captured] ?? 0 : 0;
  const movedVal = PIECE_VALUES[executed.piece] ?? 0;
  const isQueenTrade = executed.piece === 'q' && executed.captured === 'q';
  const isCastle = executed.flags.includes('k') || executed.flags.includes('q');
  const isPromotion = Boolean(executed.promotion);
  const toRank = Number(executed.to[1]);
  const fromRank = Number(executed.from[1]);
  const forwardAdvance = moverColor === 'w' ? toRank - fromRank : fromRank - toRank;
  const enemyKing = findKing(sim, enemyColor);
  const attackersOnDest = sim.attackers(executed.to as never, enemyColor).length;
  const defendersOnDest = sim.attackers(executed.to as never, moverColor).length;
  const isEnPrise = attackersOnDest > defendersOnDest;
  const matDiffBefore = materialFor(before, moverColor) - materialFor(before, enemyColor);
  const isEqualMaterial = Math.abs(matDiffBefore) < 1;
  const moveNumber = (before.moveNumber?.() ?? 1) as number;
  const ownThreatMoves = ownThreats(sim, moverColor);
  const captureThreats = ownThreatMoves.filter(m => m.from === executed.to && m.captured);
  const pawnPenaltyBefore = pawnStructurePenalty(before, moverColor);
  const pawnPenaltyAfter = pawnStructurePenalty(sim, moverColor);
  const pawnPenaltyDelta = pawnPenaltyAfter - pawnPenaltyBefore;
  const kingZoneAttackers = enemyKing ? countKingZoneAttackers(sim, moverColor, enemyKing) : 0;
  const nearEnemyKing = enemyKing ? chebyshev(executed.to, enemyKing) : 9;
  const inCenter = CENTER.has(executed.to);
  const inExtCenter = EXTENDED_CENTER.has(executed.to);
  const centerAttackers =
    sim.attackers('d4', moverColor).length +
    sim.attackers('e4', moverColor).length +
    sim.attackers('d5', moverColor).length +
    sim.attackers('e5', moverColor).length;

  let bias = 0;

  switch (style) {
    case 'aggressive': {
      if (isMate) bias += 70;
      else if (isCheck) bias += 22;
      if (isCapture) bias += 12;
      bias += Math.max(-6, Math.min(12, forwardAdvance * 3));
      bias += Math.min(24, kingZoneAttackers * 5);
      if (nearEnemyKing <= 2) bias += 12;
      if (nearEnemyKing === 1) bias += 6;
      if ((executed.piece === 'q' || executed.piece === 'r' || executed.piece === 'b') && enemyKing && onLineToward(executed.to, enemyKing)) {
        bias += 10;
      }
      if (executed.piece === 'p' && ['f', 'g', 'h'].includes(executed.to[0])) bias += 7;
      if (isQueenTrade) bias -= isEqualMaterial ? 26 : 18;
      if (executed.piece === 'q' && forwardAdvance >= 2) bias += 6;
      break;
    }
    case 'solid': {
      if (isCastle) bias += 28;
      if (inCenter) bias += 8;
      else if (inExtCenter) bias += 4;
      bias += Math.min(12, centerAttackers * 3);
      if (isEnPrise) bias -= movedVal >= 3 ? 38 : 16;
      if (executed.captured && capturedVal + 1 < movedVal && isEnPrise) bias -= 24;
      bias -= Math.round(pawnPenaltyDelta * 6);
      if (isCheck && !isCapture) bias -= 4;
      if (moveNumber <= 8 && executed.piece === 'q') bias -= 8;
      if ((executed.piece === 'n' || executed.piece === 'b') && ['1', '8'].includes(executed.from[1])) bias += 8;
      if (executed.piece === 'r' && ['c', 'd', 'e'].includes(executed.to[0]) && !isCastle) bias += 5;
      if (isQueenTrade && isEqualMaterial) bias += 6; // simplifying is solid, not flashy
      break;
    }
    case 'tactical': {
      if (isMate) bias += 75;
      else if (isCheck) bias += 18;
      if (isCapture) bias += 12 + (capturedVal > movedVal ? 8 : 0);
      if (captureThreats.length >= 2) bias += 18;
      if (captureThreats.some(m => m.captured === 'q' || m.captured === 'k')) bias += 12;
      if (isPromotion) bias += 20;
      if (isEnPrise && movedVal <= 3) bias += 6;
      if (isQueenTrade && isEqualMaterial) bias -= 10;
      bias += Math.min(8, kingZoneAttackers * 2);
      break;
    }
    case 'gambiteer': {
      if (isMate) bias += 65;
      else if (isCheck) bias += 15;
      if (isCapture) bias += 8;
      // Material investment for initiative.
      if (isEnPrise && movedVal >= 3 && capturedVal < movedVal) bias += 22;
      if (executed.captured && capturedVal + 1 < movedVal) bias += 14;
      if (moveNumber <= 12) {
        if ((executed.piece === 'n' || executed.piece === 'b') && ['1', '8'].includes(executed.from[1])) bias += 12;
        if (executed.piece === 'p' && forwardAdvance === 2) bias += 12;
        if (['c', 'd', 'e', 'f'].includes(executed.from[0]) && executed.piece === 'p') bias += 7;
      }
      if (executed.piece === 'q' && forwardAdvance >= 2) bias += 8;
      if (isCastle) bias -= 5;
      if (isQueenTrade) bias -= 12;
      bias += Math.min(12, kingZoneAttackers * 3);
      break;
    }
    case 'endgame': {
      if (isQueenTrade) bias += 28;
      else if (isCapture && capturedVal >= 3) bias += 10;
      if (isCapture || isQueenTrade) {
        if (matDiffBefore > 0) bias += 14; // ahead: simplify
        else if (matDiffBefore < -2) bias -= 12; // behind: keep pieces
      }
      if (executed.piece === 'p') {
        const file = FILES.indexOf(executed.to[0]);
        const passed = hasPassedPawn(sim, moverColor, file, toRank);
        if (passed) bias += 10;
        if (passed && ((moverColor === 'w' && toRank >= 5) || (moverColor === 'b' && toRank <= 4))) bias += 8;
      }
      if (executed.piece === 'k' && !isCastle) {
        if (inExtCenter || inCenter) bias += 12;
        else bias += 4;
      }
      if (executed.piece === 'r' && enemyKing) {
        // Rook on a file with a friendly passed pawn.
        const file = FILES.indexOf(executed.to[0]);
        let ownPassed = false;
        for (const row of sim.board()) {
          for (const cell of row) {
            if (cell && cell.color === moverColor && cell.type === 'p' && FILES.indexOf(cell.square[0]) === file) {
              if (hasPassedPawn(sim, moverColor, file, Number(cell.square[1]))) ownPassed = true;
            }
          }
        }
        if (ownPassed) bias += 14;
      }
      if (isEnPrise) bias -= movedVal >= 3 ? 34 : 14;
      bias -= Math.round(pawnPenaltyDelta * 4);
      if (isCheck && !isCapture) bias -= 3;
      if (isCastle) bias += 6;
      break;
    }
  }

  if (isMate && style !== 'aggressive' && style !== 'tactical' && style !== 'gambiteer') {
    bias += 20;
  }
  return clampBias(bias);
}

export interface PlaystyleSelectionParams {
  candidates: EloMoveCandidate[];
  targetElo: number;
  playStyle?: BotPlayStyle | string;
  fen?: string;
  bounds?: EloBounds;
  seed?: number;
  rng?: () => number;
  applyMateFloor?: boolean;
}

/**
 * Full engine move-selection pipeline: Elo-bounded window + playstyle heuristics
 * + Elo-tuned softmax. Deterministic when `seed` is supplied.
 */
export function selectMoveWithEloAndPlaystyle(params: PlaystyleSelectionParams): string | null {
  const { candidates, targetElo, fen, bounds, playStyle } = params;
  if (!candidates || candidates.length === 0) return null;

  const valid: EloMoveCandidate[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (!c || !c.uci || seen.has(c.uci)) continue;
    if (!Number.isFinite(c.expectedPoints)) continue;
    seen.add(c.uci);
    valid.push(c);
  }
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0].uci;

  const resolved = resolveEloStrength(targetElo, bounds, valid.length);
  const profile: EloProfile = resolved.profile;
  const style = normalizePlayStyle(playStyle);
  const rng = createRng(params.seed, params.rng);

  // Mate-in-1 oversight floor before style shaping.
  let pool = valid;
  if (params.applyMateFloor !== false) {
    const mating = valid.filter(c => c.mate === 1);
    if (mating.length > 0) {
      if (rng() < profile.mateIn1Accuracy) {
        const bestMate = mating.reduce((a, b) => (b.expectedPoints > a.expectedPoints ? b : a));
        return bestMate.uci;
      }
      const nonMating = valid.filter(c => c.mate !== 1);
      if (nonMating.length > 0) pool = nonMating;
    }
  }

  const bestEp = Math.max(...pool.map(c => c.expectedPoints));
  let eligible = pool.filter(c => bestEp - c.expectedPoints <= profile.maxEpDrop + 1e-9);
  if (eligible.length === 0) {
    eligible = [pool.reduce((a, b) => (b.expectedPoints > a.expectedPoints ? b : a))];
  }
  if (eligible.length === 1) return eligible[0].uci;

  if (profile.useFullStrength && style === 'balanced') {
    return eligible.reduce((a, b) => (b.expectedPoints > a.expectedPoints ? b : a)).uci;
  }

  const tempEp = Math.max(profile.temperatureEp, 0.0001);
  const styled = eligible.map(c => {
    const biasCp = style === 'balanced' ? 0 : scorePlaystyleCandidate(fen, c.uci, style);
    return {
      uci: c.uci,
      ep: c.expectedPoints,
      styleScore: c.expectedPoints + biasCp * profile.styleWeight
    };
  });

  // At full strength the Elo window is extremely tight; prefer pure ep there.
  const scoreOf = (s: (typeof styled)[number]) => (profile.useFullStrength ? s.ep : s.styleScore);
  const maxScore = Math.max(...styled.map(scoreOf));
  const weights = styled.map(s => Math.exp((scoreOf(s) - maxScore) / tempEp));
  const total = weights.reduce((acc, w) => acc + w, 0);
  if (!Number.isFinite(total) || total <= 0) {
    return styled.reduce((a, b) => (scoreOf(b) > scoreOf(a) ? b : a)).uci;
  }
  let roll = rng() * total;
  for (let i = 0; i < styled.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return styled[i].uci;
  }
  return styled[styled.length - 1].uci;
}

/** Convert a mover-perspective centipawn score into expected points. */
export function candidateFromCp(
  uci: string,
  moverCp: number,
  moverColor: 'w' | 'b',
  mate?: number
): EloMoveCandidate {
  return {
    uci,
    cp: moverCp,
    mate,
    expectedPoints: centipawnsToExpectedPoints(moverColor === 'w' ? moverCp : -moverCp, moverColor)
  };
}

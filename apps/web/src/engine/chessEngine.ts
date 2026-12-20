import { Chess, Square, PieceSymbol, Color, Move } from 'chess.js';
import { MoveClassification, MoveAnalysis } from '../types/chess';
import {
  calculateGameAccuracy,
  calculateGameAccuracyFromPlayerMoves,
  calculateMoveAccuracy,
  centipawnsToExpectedPoints,
  classifyAndFormatMove,
  classifyMove,
  formatGameAnalysisJsonReport,
  STANDARD_BADGE_TOKENS
} from './moveClassifier';
import { isSanSequenceInOpeningBook } from './openings';
import { getEloProfile } from './eloCalibration';
import { getPlaystyleEvalWindow } from './playstyleSelector';

export {
  calculateGameAccuracy,
  calculateMoveAccuracy,
  centipawnsToExpectedPoints,
  classifyAndFormatMove,
  classifyMove,
  formatGameAnalysisJsonReport,
  STANDARD_BADGE_TOKENS
};
export type { ClassifyMoveOptions } from './moveClassifier';

export const MIN_AI_ELO = 100;
export const MAX_AI_ELO = 3600;

export const MATE_SCORE_BASE = 20000;
export const MATE_SCORE_THRESHOLD = 18000;
export const NON_MATE_CP_LIMIT = 15000;

export type GameOverResult = '1-0' | '0-1' | '1/2-1/2';

/** Clamp non-mate centipawn scores safely away from the forced-mate band [18000..20000]. */
export function clampCentipawns(cp: number): number {
  if (!Number.isFinite(cp)) return 0;
  if (Math.abs(cp) >= MATE_SCORE_THRESHOLD) {
    return Math.max(-MATE_SCORE_BASE, Math.min(MATE_SCORE_BASE, Math.round(cp)));
  }
  return Math.max(-NON_MATE_CP_LIMIT, Math.min(NON_MATE_CP_LIMIT, Math.round(cp)));
}

/** Encode forced mate in `mateInMoves` full moves from White's perspective (`±(20000 - 2n)`). */
export function encodeMateCp(mateInMoves: number, winner: Color): number {
  const safeMoves = Math.max(1, Math.min(999, Math.round(Math.abs(mateInMoves))));
  const mag = MATE_SCORE_BASE - 2 * safeMoves;
  return winner === 'w' ? mag : -mag;
}

/** Decode forced mate distance in full moves from White-perspective scoreCp, or null for non-mate scores. */
export function decodeMateMoves(cp: number): { winner: Color; moves: number } | null {
  if (!Number.isFinite(cp) || Math.abs(cp) < MATE_SCORE_THRESHOLD) return null;
  const diff = Math.max(0, MATE_SCORE_BASE - Math.abs(cp));
  const moves = Math.max(1, Math.ceil(diff / 2));
  return { winner: cp > 0 ? 'w' : 'b', moves };
}

/** Adjust a forced-mate score after `movedColor` plays the engine's top move (decrements by 1 move only when the winning side moved). */
export function advanceMateAfterMove(scoreCp: number, movedColor: Color): number {
  const mate = decodeMateMoves(scoreCp);
  if (!mate) return scoreCp;
  if (mate.winner !== movedColor) return scoreCp;
  if (mate.moves <= 1) return mate.winner === 'w' ? MATE_SCORE_BASE : -MATE_SCORE_BASE;
  return encodeMateCp(mate.moves - 1, mate.winner);
}

// Piece values in centipawns
export const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000
};

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king'
};

// Piece Square Tables (From White's perspective, index 0 is a8, 63 is h1)
const PAWN_TABLE = [
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
   5,  5, 10, 25, 25, 10,  5,  5,
   0,  0,  0, 20, 20,  0,  0,  0,
   5, -5,-10,  0,  0,-10, -5,  5,
   5, 10, 10,-20,-20, 10, 10,  5,
   0,  0,  0,  0,  0,  0,  0,  0
];

const KNIGHT_TABLE = [
 -50,-40,-30,-30,-30,-30,-40,-50,
 -40,-20,  0,  0,  0,  0,-20,-40,
 -30,  0, 10, 15, 15, 10,  0,-30,
 -30,  5, 15, 20, 20, 15,  5,-30,
 -30,  0, 15, 20, 20, 15,  0,-30,
 -30,  5, 10, 15, 15, 10,  5,-30,
 -40,-20,  0,  5,  5,  0,-20,-40,
 -50,-40,-30,-30,-30,-30,-40,-50
];

const BISHOP_TABLE = [
 -20,-10,-10,-10,-10,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5, 10, 10,  5,  0,-10,
 -10,  5,  5, 10, 10,  5,  5,-10,
 -10,  0, 10, 10, 10, 10,  0,-10,
 -10, 10, 10, 10, 10, 10, 10,-10,
 -10,  5,  0,  0,  0,  0,  5,-10,
 -20,-10,-10,-10,-10,-10,-10,-20
];

const ROOK_TABLE = [
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0
];

const QUEEN_TABLE = [
 -20,-10,-10, -5, -5,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5,  5,  5,  5,  0,-10,
  -5,  0,  5,  5,  5,  5,  0, -5,
   0,  0,  5,  5,  5,  5,  0, -5,
 -10,  5,  5,  5,  5,  5,  0,-10,
 -10,  0,  5,  0,  0,  0,  0,-10,
 -20,-10,-10, -5, -5,-10,-10,-20
];

const KING_MIDGAME_TABLE = [
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -20,-30,-30,-40,-40,-30,-30,-20,
 -10,-20,-20,-20,-20,-20,-20,-10,
  20, 20,  0,  0,  0,  0, 20, 20,
  20, 30, 10,  0,  0, 10, 30, 20
];

const KING_ENDGAME_TABLE = [
 -50,-40,-30,-20,-20,-30,-40,-50,
 -30,-20,-10,  0,  0,-10,-20,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-30,  0,  0,  0,  0,-30,-30,
 -50,-30,-30,-30,-30,-30,-30,-50
];

function getSquareIndex(square: Square, color: Color): number {
  const file = square.charCodeAt(0) - 97; // a=0, h=7
  const rank = parseInt(square[1], 10) - 1; // 1=0, 8=7
  if (color === 'w') {
    return (7 - rank) * 8 + file;
  } else {
    return rank * 8 + file;
  }
}

/**
 * Static positional evaluation of a position from White's perspective in centipawns.
 * Incorporates material, PSTs, bishop pair, pawn structure (doubled, isolated, passed),
 * and rook open/semi-open file activity.
 */
export function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -MATE_SCORE_BASE : MATE_SCORE_BASE;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  let whiteMaterial = 0;
  let blackMaterial = 0;
  let whitePst = 0;
  let blackPst = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  const whitePawnsPerFile = [0, 0, 0, 0, 0, 0, 0, 0];
  const blackPawnsPerFile = [0, 0, 0, 0, 0, 0, 0, 0];
  const whitePawnRanks: { r: number; c: number }[] = [];
  const blackPawnRanks: { r: number; c: number }[] = [];
  const whiteRooks: number[] = [];
  const blackRooks: number[] = [];

  const board = chess.board();

  let totalNonPawns = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type !== 'p' && p.type !== 'k') {
        totalNonPawns++;
      }
    }
  }
  const isEndgame = totalNonPawns <= 4;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;

      const val = PIECE_VALUES[piece.type];
      const sq = (String.fromCharCode(97 + c) + (8 - r)) as Square;
      const idx = getSquareIndex(sq, piece.color);

      let pstBonus = 0;
      switch (piece.type) {
        case 'p':
          pstBonus = PAWN_TABLE[idx];
          if (piece.color === 'w') {
            whitePawnsPerFile[c]++;
            whitePawnRanks.push({ r, c });
          } else {
            blackPawnsPerFile[c]++;
            blackPawnRanks.push({ r, c });
          }
          break;
        case 'n':
          pstBonus = KNIGHT_TABLE[idx];
          break;
        case 'b':
          pstBonus = BISHOP_TABLE[idx];
          if (piece.color === 'w') whiteBishops++;
          else blackBishops++;
          break;
        case 'r':
          pstBonus = ROOK_TABLE[idx];
          if (piece.color === 'w') whiteRooks.push(c);
          else blackRooks.push(c);
          break;
        case 'q':
          pstBonus = QUEEN_TABLE[idx];
          break;
        case 'k':
          pstBonus = isEndgame ? KING_ENDGAME_TABLE[idx] : KING_MIDGAME_TABLE[idx];
          break;
      }

      if (piece.color === 'w') {
        whiteMaterial += val;
        whitePst += pstBonus;
      } else {
        blackMaterial += val;
        blackPst += pstBonus;
      }
    }
  }

  let positionalScore = 0;

  // Bishop pair advantage
  if (whiteBishops >= 2) positionalScore += 35;
  if (blackBishops >= 2) positionalScore -= 35;

  // Doubled & isolated pawn structure penalties
  for (let f = 0; f < 8; f++) {
    if (whitePawnsPerFile[f] > 1) positionalScore -= 14 * (whitePawnsPerFile[f] - 1);
    if (blackPawnsPerFile[f] > 1) positionalScore += 14 * (blackPawnsPerFile[f] - 1);

    if (whitePawnsPerFile[f] > 0) {
      const hasLeft = f > 0 && whitePawnsPerFile[f - 1] > 0;
      const hasRight = f < 7 && whitePawnsPerFile[f + 1] > 0;
      if (!hasLeft && !hasRight) positionalScore -= 12 * whitePawnsPerFile[f];
    }
    if (blackPawnsPerFile[f] > 0) {
      const hasLeft = f > 0 && blackPawnsPerFile[f - 1] > 0;
      const hasRight = f < 7 && blackPawnsPerFile[f + 1] > 0;
      if (!hasLeft && !hasRight) positionalScore += 12 * blackPawnsPerFile[f];
    }
  }

  // Passed pawn bonus (row 0 = rank 8, row 7 = rank 1)
  const passedBonusByAdvancement = [0, 12, 18, 28, 44, 68, 95, 0];
  for (const wp of whitePawnRanks) {
    let isPassed = true;
    for (const bp of blackPawnRanks) {
      if (Math.abs(bp.c - wp.c) <= 1 && bp.r < wp.r) {
        isPassed = false;
        break;
      }
    }
    if (isPassed) {
      const advancement = 7 - wp.r;
      positionalScore += passedBonusByAdvancement[advancement] || 20;
    }
  }
  for (const bp of blackPawnRanks) {
    let isPassed = true;
    for (const wp of whitePawnRanks) {
      if (Math.abs(wp.c - bp.c) <= 1 && wp.r > bp.r) {
        isPassed = false;
        break;
      }
    }
    if (isPassed) {
      const advancement = bp.r;
      positionalScore -= passedBonusByAdvancement[advancement] || 20;
    }
  }

  // Rooks on open / semi-open files
  for (const file of whiteRooks) {
    if (whitePawnsPerFile[file] === 0) {
      positionalScore += blackPawnsPerFile[file] === 0 ? 22 : 12;
    }
  }
  for (const file of blackRooks) {
    if (blackPawnsPerFile[file] === 0) {
      positionalScore -= whitePawnsPerFile[file] === 0 ? 22 : 12;
    }
  }

  // Mobility bonus (mild, normalized by turn)
  const currentTurn = chess.turn();
  const legalMoves = chess.moves().length;
  const tempo = currentTurn === 'w' ? 10 : -10;
  const mobility = (legalMoves - 20) * 1.5 * (currentTurn === 'w' ? 1 : -1);

  const rawEval = (whiteMaterial - blackMaterial) + (whitePst - blackPst) + positionalScore + tempo + mobility;
  return Math.max(-NON_MATE_CP_LIMIT, Math.min(NON_MATE_CP_LIMIT, Math.round(rawEval)));
}

/**
 * Quiescence search to avoid horizon effect on sharp tactical captures (Negamax perspective)
 */
function quiescence(chess: Chess, alpha: number, beta: number, depthLeft: number, ply = 0): number {
  if (chess.isCheckmate()) return -(MATE_SCORE_BASE - Math.max(1, ply));
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  const standPat = chess.turn() === 'w' ? evaluateBoard(chess) : -evaluateBoard(chess);

  if (depthLeft <= 0) return standPat;
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;

  const captureMoves = chess.moves({ verbose: true }).filter(m => m.captured);
  captureMoves.sort((a, b) => {
    const valA = (a.captured ? PIECE_VALUES[a.captured] : 0) * 10 - PIECE_VALUES[a.piece];
    const valB = (b.captured ? PIECE_VALUES[b.captured] : 0) * 10 - PIECE_VALUES[b.piece];
    return valB - valA;
  });

  for (const move of captureMoves) {
    chess.move(move);
    const score = -quiescence(chess, -beta, -alpha, depthLeft - 1, ply + 1);
    chess.undo();

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function orderMoves(moves: Move[], preferredMoveSan?: string): Move[] {
  return [...moves].sort((a, b) => {
    let scoreA = 0;
    let scoreB = 0;
    if (preferredMoveSan) {
      if (a.san === preferredMoveSan) scoreA += 50000;
      if (b.san === preferredMoveSan) scoreB += 50000;
    }
    if (a.captured) scoreA += 1000 + PIECE_VALUES[a.captured] * 10 - PIECE_VALUES[a.piece];
    if (b.captured) scoreB += 1000 + PIECE_VALUES[b.captured] * 10 - PIECE_VALUES[b.piece];
    if (a.promotion) scoreA += 850 + PIECE_VALUES[a.promotion];
    if (b.promotion) scoreB += 850 + PIECE_VALUES[b.promotion];
    if (a.san.includes('+')) scoreA += 300;
    if (b.san.includes('+')) scoreB += 300;
    if (a.flags.includes('k') || a.flags.includes('q')) scoreA += 90;
    if (b.flags.includes('k') || b.flags.includes('q')) scoreB += 90;
    return scoreB - scoreA;
  });
}

/**
 * Minimax with Alpha-Beta pruning and optional search deadline
 */
export function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  isMaximizingTurn: boolean,
  nodesCount = { count: 0 },
  deadlineMs?: number,
  quiescenceDepth = 3,
  preferredRootSan?: string,
  ply = 0
): { score: number; bestMove?: Move; timedOut?: boolean } {
  nodesCount.count++;

  if (deadlineMs && nodesCount.count % 128 === 0 && Date.now() >= deadlineMs) {
    const evalNow = evaluateBoard(chess);
    return { score: evalNow, timedOut: true };
  }

  if (chess.isGameOver()) {
    if (chess.isCheckmate()) {
      const mateMag = MATE_SCORE_BASE - Math.max(1, ply);
      return { score: isMaximizingTurn ? -mateMag : mateMag };
    }
    return { score: 0 };
  }

  if (depth <= 0) {
    if (isMaximizingTurn) {
      return { score: quiescence(chess, alpha, beta, quiescenceDepth, ply) };
    }
    return { score: -quiescence(chess, -beta, -alpha, quiescenceDepth, ply) };
  }

  const rawMoves = chess.moves({ verbose: true });
  if (rawMoves.length === 0) return { score: 0 };

  const moves = orderMoves(rawMoves, preferredRootSan);
  let bestMove: Move = moves[0];

  if (isMaximizingTurn) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const child = minimax(chess, depth - 1, alpha, beta, false, nodesCount, deadlineMs, quiescenceDepth, undefined, ply + 1);
      chess.undo();

      if (child.timedOut) {
        return { score: maxEval === -Infinity ? evaluateBoard(chess) : maxEval, bestMove, timedOut: true };
      }

      if (child.score > maxEval) {
        maxEval = child.score;
        bestMove = move;
      }
      alpha = Math.max(alpha, child.score);
      if (beta <= alpha) break;
    }
    return { score: maxEval, bestMove };
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const child = minimax(chess, depth - 1, alpha, beta, true, nodesCount, deadlineMs, quiescenceDepth, undefined, ply + 1);
      chess.undo();

      if (child.timedOut) {
        return { score: minEval === Infinity ? evaluateBoard(chess) : minEval, bestMove, timedOut: true };
      }

      if (child.score < minEval) {
        minEval = child.score;
        bestMove = move;
      }
      beta = Math.min(beta, child.score);
      if (beta <= alpha) break;
    }
    return { score: minEval, bestMove };
  }
}

/**
 * Time-bounded Iterative Deepening search for maximum local strength without locking UI.
 */
export function iterativeDeepeningSearch(
  chess: Chess,
  maxDepth: number,
  timeLimitMs = 700,
  quiescenceDepth = 4
): { score: number; bestMove?: Move; completedDepth: number; nodes: number } {
  const isMaximizing = chess.turn() === 'w';
  const deadlineMs = Date.now() + timeLimitMs;
  const nodesCount = { count: 0 };

  let completedDepth = 0;
  let bestResult: { score: number; bestMove?: Move } = minimax(
    chess,
    1,
    -Infinity,
    Infinity,
    isMaximizing,
    nodesCount,
    undefined,
    quiescenceDepth
  );
  completedDepth = 1;

  for (let d = 2; d <= maxDepth; d++) {
    if (Date.now() >= deadlineMs) break;
    const candidate = minimax(
      chess,
      d,
      -Infinity,
      Infinity,
      isMaximizing,
      nodesCount,
      deadlineMs,
      quiescenceDepth,
      bestResult.bestMove?.san
    );
    if (!candidate.timedOut && candidate.bestMove) {
      bestResult = candidate;
      completedDepth = d;
    } else {
      break;
    }
  }

  return {
    score: bestResult.score,
    bestMove: bestResult.bestMove,
    completedDepth,
    nodes: nodesCount.count
  };
}

// Unified win probability curve constant (Lichess / Stockfish standard):
// Win% = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)
export const UNIFIED_WIN_SIGMOID_K = 0.00368208;

/**
 * Calculate win chance (0 to 100) from White's perspective given centipawns score
 * using the unified Win% sigmoid curve: 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1).
 */
export function winChanceFromCp(cp: number): number {
  if (!Number.isFinite(cp)) return 50;
  if (cp >= MATE_SCORE_THRESHOLD) return 100;
  if (cp <= -MATE_SCORE_THRESHOLD) return 0;
  return Math.round(50 + 50 * (2 / (1 + Math.exp(-UNIFIED_WIN_SIGMOID_K * cp)) - 1));
}

/**
 * Continuous White bar fill percentage (0..100) for Eval Bar & Game Review evaluation graph.
 * Uses the unified Win% sigmoid curve: 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1),
 * keeping a subtle [3%, 97%] visual sliver for non-mate scores while forced mates and
 * completed games snap cleanly to 100% / 0% / 50%.
 */
export function evalBarPercentFromCp(cp: number, gameOverResult?: GameOverResult | null): number {
  if (gameOverResult === '1-0') return 100;
  if (gameOverResult === '0-1') return 0;
  if (gameOverResult === '1/2-1/2') return 50;
  if (!Number.isFinite(cp)) return 50;
  if (cp >= MATE_SCORE_THRESHOLD) return 100;
  if (cp <= -MATE_SCORE_THRESHOLD) return 0;
  const pct = 50 + 50 * (2 / (1 + Math.exp(-UNIFIED_WIN_SIGMOID_K * cp)) - 1);
  return Math.max(3, Math.min(97, Number(pct.toFixed(2))));
}

/**
 * Chess.com Eval Bar text: unsigned 1-decimal ('0.4', '0.0', '12.5'), unsigned mate ('M3'),
 * or game-over result ('1-0', '0-1', '1/2').
 */
export function formatEvalBar(cp: number, gameOverResult?: GameOverResult | null): string {
  if (gameOverResult === '1-0') return '1-0';
  if (gameOverResult === '0-1') return '0-1';
  if (gameOverResult === '1/2-1/2') return '1/2';
  if (!Number.isFinite(cp)) return '0.0';
  const mate = decodeMateMoves(cp);
  if (mate) return `M${mate.moves}`;
  const absPawns = Math.abs(cp) / 100;
  if (absPawns < 0.05) return '0.0';
  if (absPawns >= 100) return String(Math.round(absPawns));
  return absPawns.toFixed(1);
}

/**
 * Chess.com Engine Line / Badge text: signed 2-decimal ('+0.42', '-1.15', '0.00'),
 * signed mate ('+M3', '-M3'), or game-over result ('1-0', '0-1', '1/2').
 */
export function formatEvalLine(cp: number, gameOverResult?: GameOverResult | null): string {
  if (gameOverResult === '1-0') return '1-0';
  if (gameOverResult === '0-1') return '0-1';
  if (gameOverResult === '1/2-1/2') return '1/2';
  if (!Number.isFinite(cp)) return '0.00';
  const mate = decodeMateMoves(cp);
  if (mate) return `${mate.winner === 'w' ? '+' : '-'}M${mate.moves}`;
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.005) return '0.00';
  return pawns > 0 ? `+${pawns.toFixed(2)}` : pawns.toFixed(2);
}

/**
 * Format evaluation centipawn for engine lines, move annotations, and badges.
 */
export function formatEvaluation(cp: number, gameOverResult?: GameOverResult | null): string {
  return formatEvalLine(cp, gameOverResult);
}

export function calculateSingleMoveAccuracy(
  evalBefore: number,
  evalAfter: number,
  turn: Color,
  _isBestMove: boolean,
  _classification: MoveClassification
): number {
  const epBefore = centipawnsToExpectedPoints(evalBefore, turn);
  const epAfter = centipawnsToExpectedPoints(evalAfter, turn);
  return calculateMoveAccuracy(Math.max(0, epBefore - epAfter));
}

/**
 * Calculate canonical game accuracy (0-100%) from analyzed moves for White or Black.
 * Delegates to the single canonical calculator in moveClassifier.ts.
 */
export function calculateAccuracyFromMoves(moves: MoveAnalysis[], color: Color): number {
  return calculateGameAccuracy(moves, color);
}

export type BotCategory = 'beginner' | 'casual' | 'intermediate' | 'advanced' | 'master' | 'special';

export type BotPlayStyle =
  | 'balanced'
  | 'aggressive'
  | 'positional'
  | 'tactical'
  | 'defensive'
  | 'endgame'
  | 'chaotic'
  | 'adaptive';

export interface BotProfile {
  id: string;
  name: string;
  title?: string;
  accentHex?: string;
  avatar: string;
  elo: number;
  depth: number;
  blunderRate: number;
  timeLimitMs?: number;
  quiescenceDepth?: number;
  isCustom?: boolean;
  isAdaptive?: boolean;
  adaptivePosture?: 'auto' | 'easy' | 'hard';
  category?: BotCategory;
  playStyle?: BotPlayStyle;
  styleLabel?: string;
  quote?: string;
  openingPreference?: string;
  description: string;
}

export const AI_BOT_PROFILES: BotProfile[] = [
  // ---- 5 Specialized Adaptive Coaches ----
  {
    id: 'coach_mateo',
    name: 'Mateo · Tactician',
    title: 'Coach · Tactician',
    accentHex: '#F97316',
    avatar: 'MT',
    elo: 1525,
    depth: 4,
    blunderRate: 0,
    category: 'special',
    playStyle: 'tactical',
    styleLabel: 'Sharp Tactician (+50)',
    isAdaptive: true,
    adaptivePosture: 'auto',
    openingPreference: 'Sicilian Najdorf, King’s Gambit & Fried Liver lines',
    quote: 'Calculate one forcing check deeper than feels comfortable—that is where brilliancies live.',
    description:
      'Dynamic tactical coach (+50 Elo bias) who tests forcing checks, pins, and sacrifice calculation.'
  },
  {
    id: 'coach_helena',
    name: 'Helena · Strategist',
    title: 'Coach · Strategist',
    accentHex: '#38BDF8',
    avatar: 'HL',
    elo: 1475,
    depth: 4,
    blunderRate: 0,
    category: 'special',
    playStyle: 'positional',
    styleLabel: 'Positional Prophylaxis (+25)',
    isAdaptive: true,
    adaptivePosture: 'auto',
    openingPreference: 'Queen’s Gambit, Ruy Lopez & Carlsbad structures',
    quote: 'Ask what your opponent plans next move, stop it first, and their position collapses by itself.',
    description:
      'Classical strategist (+25 Elo bias) focused on outposts, prophylaxis, and squeezing dry structures.'
  },
  {
    id: 'coach_kenji',
    name: 'Kenji · Opening Lab',
    title: 'Coach · Opening Specialist',
    accentHex: '#A855F7',
    avatar: 'KJ',
    elo: 1450,
    depth: 4,
    blunderRate: 0,
    category: 'special',
    playStyle: 'aggressive',
    styleLabel: 'Repertoire & Tempo (0)',
    isAdaptive: true,
    adaptivePosture: 'auto',
    openingPreference: 'Catalan, Vienna Gambit & Nimzo-Indian move orders',
    quote: 'You do not need thirty moves of theory—you need to understand why move seven points at move seventeen.',
    description:
      'Repertoire specialist (matched Elo) probing opening move orders, gambit traps, and early transitions.'
  },
  {
    id: 'coach_soraya',
    name: 'Soraya · Endgame',
    title: 'Coach · Endgame Master',
    accentHex: '#EAB308',
    avatar: 'SR',
    elo: 1575,
    depth: 4,
    blunderRate: 0,
    category: 'special',
    playStyle: 'endgame',
    styleLabel: 'Endgame Conversion (+75)',
    isAdaptive: true,
    adaptivePosture: 'auto',
    openingPreference: 'Exchange Ruy Lopez, Berlin & endgame simplifications',
    quote: 'Once the queens leave the board, your king ceases to be a passenger and becomes your strongest striker.',
    description:
      'Clinical endgame master (+75 Elo bias) who steers toward queenless technical battles and rook endings.'
  },
  {
    id: 'coach_clara',
    name: 'Clara · Mentor',
    title: 'Coach · Practical Mentor',
    accentHex: '#C6F432',
    avatar: 'CL',
    elo: 1325,
    depth: 2,
    blunderRate: 0.14,
    category: 'special',
    playStyle: 'balanced',
    styleLabel: 'Calm Mentor (-75)',
    isAdaptive: true,
    adaptivePosture: 'auto',
    openingPreference: 'Italian Game, London System & Caro-Kann',
    quote: 'Strong chess is mostly good habits repeated calmly—especially when the position gets messy.',
    description:
      'Practical mentor (-75 Elo bias) who sets forgiving tempo to build 3-second blunder-check discipline.'
  },

  // ---- Beginner Tier (250 - 550 Elo) ----
  {
    id: 'bot_milo',
    name: 'Milo',
    title: 'Curious Pawn',
    accentHex: '#10b981',
    avatar: 'MI',
    elo: 250,
    depth: 1,
    blunderRate: 0.65,
    category: 'beginner',
    playStyle: 'balanced',
    styleLabel: 'All-Round Novice',
    openingPreference: 'Random pawn advances',
    quote: 'Wait, can knights really jump over my own pawns?',
    description: 'Cheerful beginner who loves pushing pawns and often misses hanging pieces.'
  },
  {
    id: 'bot_sunny',
    name: 'Sunny',
    title: 'Wild Sprinter',
    accentHex: '#fb923c',
    avatar: 'SN',
    elo: 400,
    depth: 1,
    blunderRate: 0.54,
    category: 'beginner',
    playStyle: 'chaotic',
    styleLabel: 'Early Queen & Flank Raids',
    openingPreference: 'Early Queen sorties & wing pawns',
    quote: 'Defense is boring—let us race straight at the king!',
    description: 'Fearless beginner who launches early queen attacks and wild flank pushes.'
  },
  {
    id: 'bot_bram',
    name: 'Bram',
    title: 'Cautious Builder',
    accentHex: '#60a5fa',
    avatar: 'BR',
    elo: 400,
    depth: 1,
    blunderRate: 0.52,
    category: 'beginner',
    playStyle: 'defensive',
    styleLabel: 'Defensive Shell',
    openingPreference: 'Compact pawn chains & early castling',
    quote: 'Keep the king tucked away and nothing can go wrong.',
    description: 'Same 400 Elo as Sunny, but plays patiently behind solid pawn shields and early castling.'
  },
  {
    id: 'bot_pip',
    name: 'Pip',
    title: 'Café Tactician',
    accentHex: '#38bdf8',
    avatar: 'PI',
    elo: 550,
    depth: 1,
    blunderRate: 0.42,
    category: 'beginner',
    playStyle: 'tactical',
    styleLabel: 'Fork Hunter',
    openingPreference: 'Open center & quick knight hops',
    quote: 'Espresso first, sneaky knight forks second.',
    description: 'Casual street-café player who hunts checks and forks with occasional tactical slips.'
  },

  // ---- Casual & Club Tier (850 - 1250 Elo) ----
  {
    id: 'bot_aria',
    name: 'Aria',
    title: 'Scholastic Ace',
    accentHex: '#f59e0b',
    avatar: 'AR',
    elo: 850,
    depth: 2,
    blunderRate: 0.25,
    category: 'casual',
    playStyle: 'tactical',
    styleLabel: 'Tactical Trickster',
    openingPreference: 'Italian Game & Fried Liver ideas',
    quote: 'Did you remember to guard your back rank?',
    description: 'Sharp club junior who spots simple forks, pins, and scholar traps.'
  },
  {
    id: 'bot_felix',
    name: 'Felix',
    title: 'Gambit Spark',
    accentHex: '#f97316',
    avatar: 'FX',
    elo: 850,
    depth: 2,
    blunderRate: 0.27,
    category: 'casual',
    playStyle: 'aggressive',
    styleLabel: 'All-Out Aggressor',
    openingPreference: 'Danish & King’s Gambit rushes',
    quote: 'Who cares about one pawn when all my files are open?',
    description: 'Same 850 Elo as Aria, but throws pawns forward relentlessly for open attacking lines.'
  },
  {
    id: 'bot_claire',
    name: 'Claire',
    title: 'Quiet Wall',
    accentHex: '#94a3b8',
    avatar: 'CL',
    elo: 1050,
    depth: 2,
    blunderRate: 0.19,
    category: 'casual',
    playStyle: 'defensive',
    styleLabel: 'Solid Fortress',
    openingPreference: 'London System & Caro-Kann',
    quote: 'Take your time—try breaking through my dark-square wall.',
    description: 'Calm defensive club regular who trades off threats and shuts down cheap attacks.'
  },
  {
    id: 'bot_viktor',
    name: 'Viktor',
    title: 'Club Maestro',
    accentHex: '#f43f5e',
    avatar: 'VK',
    elo: 1250,
    depth: 3,
    blunderRate: 0.14,
    category: 'casual',
    playStyle: 'positional',
    styleLabel: 'Positional Classical',
    openingPreference: 'Ruy Lopez & Queen’s Gambit',
    quote: 'Control the center, develop every piece, then strike.',
    description: 'Disciplined classical regular who fights for central squares and punishes loose pieces.'
  },
  {
    id: 'bot_rocco',
    name: 'Rocco',
    title: 'Kingside Brawler',
    accentHex: '#ef4444',
    avatar: 'RC',
    elo: 1250,
    depth: 3,
    blunderRate: 0.14,
    category: 'casual',
    playStyle: 'aggressive',
    styleLabel: 'Aggressive Attacker',
    openingPreference: 'Sicilian Dragon & opposite-side storms',
    quote: 'Castle kingside—I already have my rook-lift planned.',
    description: 'Same 1250 Elo as Viktor, tuned for pawn storms, aggressive checks, and sharp kingside pressure.'
  },
  {
    id: 'bot_lyra',
    name: 'Lyra',
    title: 'Trap Weaver',
    accentHex: '#a855f7',
    avatar: 'LY',
    elo: 1250,
    depth: 3,
    blunderRate: 0.14,
    category: 'casual',
    playStyle: 'tactical',
    styleLabel: 'Pin & Double-Attack',
    openingPreference: 'Scotch Gambit & tactical traps',
    quote: 'Look twice before taking that seemingly free pawn.',
    description: 'Same 1250 Elo as Viktor & Rocco, specializing in pins, skewers, and double attacks.'
  },

  // ---- Intermediate Tier (1600 Elo Trio) ----
  {
    id: 'bot_nadia',
    name: 'Nadia',
    title: 'Quiet Strategist',
    accentHex: '#14b8a6',
    avatar: 'ND',
    elo: 1600,
    depth: 4,
    blunderRate: 0,
    category: 'intermediate',
    playStyle: 'positional',
    styleLabel: 'Outpost Strategist',
    openingPreference: 'Catalan & Queen’s Indian setups',
    quote: 'One weak square in your camp is all I need.',
    description: 'Patient positional specialist focused on knight outposts, minor-piece harmony, and clean structures.'
  },
  {
    id: 'bot_dante',
    name: 'Dante',
    title: 'Tal Disciple',
    accentHex: '#ec4899',
    avatar: 'DN',
    elo: 1600,
    depth: 4,
    blunderRate: 0,
    category: 'intermediate',
    playStyle: 'chaotic',
    styleLabel: 'Chaotic Tactician',
    openingPreference: 'King’s Indian Attack & sharp gambits',
    quote: 'Every complication favors the player who loves chaos.',
    description: 'Same 1600 Elo as Nadia, steering games into messy tactics, piece tension, and daring checks.'
  },
  {
    id: 'bot_hugo',
    name: 'Hugo',
    title: 'Endgame Grinder',
    accentHex: '#eab308',
    avatar: 'HG',
    elo: 1600,
    depth: 4,
    blunderRate: 0,
    category: 'intermediate',
    playStyle: 'endgame',
    styleLabel: 'Simplification & Endings',
    openingPreference: 'Berlin & Exchange structures',
    quote: 'Queens off the board—now the real chess begins.',
    description: 'Same 1600 Elo as Nadia & Dante, eagerly trading queens to grind technical endgames.'
  },

  // ---- Advanced Tier (1950 - 2150 Elo) ----
  {
    id: 'bot_kael',
    name: 'Kael',
    title: 'Gambit Knight',
    accentHex: '#818cf8',
    avatar: 'KL',
    elo: 1950,
    depth: 5,
    blunderRate: 0,
    timeLimitMs: 1000,
    quiescenceDepth: 4,
    category: 'advanced',
    playStyle: 'aggressive',
    styleLabel: 'Sacrificial Attacker',
    openingPreference: 'Sicilian Najdorf & Marshall attacks',
    quote: 'Your king will never find shelter in the middlegame.',
    description: 'Aggressive attacker hunting open files, kingside storms, and tactical sacrifices.'
  },
  {
    id: 'bot_selene',
    name: 'Selene',
    title: 'Iron Fortress',
    accentHex: '#64748b',
    avatar: 'SL',
    elo: 1950,
    depth: 5,
    blunderRate: 0,
    timeLimitMs: 1000,
    quiescenceDepth: 4,
    category: 'advanced',
    playStyle: 'defensive',
    styleLabel: 'Prophylactic Defender',
    openingPreference: 'Petroff & Nimzo-Indian',
    quote: 'Attack all you want. Every square in my camp is covered.',
    description: 'Same 1950 Elo as Kael, neutralizing initiative with iron prophylaxis and accurate counter-pins.'
  },
  {
    id: 'bot_arthur',
    name: 'Arthur',
    title: 'Classical Technician',
    accentHex: '#0ea5e9',
    avatar: 'AT',
    elo: 2150,
    depth: 5,
    blunderRate: 0,
    timeLimitMs: 1000,
    quiescenceDepth: 4,
    category: 'advanced',
    playStyle: 'endgame',
    styleLabel: 'Minor-Piece Technique',
    openingPreference: 'Queen’s Gambit Declined & Ruy Lopez',
    quote: 'An extra tempo on move 12 decides the rook ending on move 45.',
    description: 'Clinical expert converting bishop-pair edges, passed pawns, and technical endings.'
  },

  // ---- Master & Apex Tier (2350 - 3600 Elo) ----
  {
    id: 'bot_magnus',
    name: 'Magnus',
    title: 'Grandmaster Sovereign',
    accentHex: '#eab308',
    avatar: 'MG',
    elo: 2350,
    depth: 5,
    blunderRate: 0.0,
    timeLimitMs: 420,
    quiescenceDepth: 4,
    category: 'master',
    playStyle: 'positional',
    styleLabel: 'Universal Squeeze',
    openingPreference: 'Flexible 1.d4 / 1.c4 universal theory',
    quote: 'Tiny positional edges compound into inevitable victory.',
    description: 'Master-level precision across balanced middlegames and relentless endgame squeezes.'
  },
  {
    id: 'bot_tessa',
    name: 'Tessa',
    title: 'Tactical Tempest',
    accentHex: '#f43f5e',
    avatar: 'TS',
    elo: 2350,
    depth: 5,
    blunderRate: 0.0,
    timeLimitMs: 420,
    quiescenceDepth: 4,
    category: 'master',
    playStyle: 'tactical',
    styleLabel: 'Forcing Calculation',
    openingPreference: 'Sharp Sicilian & Grünfeld lines',
    quote: 'Every undefended piece is a tactical target.',
    description: 'Same 2350 GM Elo as Magnus, wired for razor-sharp forcing variations and double attacks.'
  },
  {
    id: 'bot_evelyn',
    name: 'Evelyn',
    title: 'Endgame Empress',
    accentHex: '#c084fc',
    avatar: 'EV',
    elo: 2750,
    depth: 5,
    blunderRate: 0.0,
    timeLimitMs: 560,
    quiescenceDepth: 4,
    category: 'master',
    playStyle: 'endgame',
    styleLabel: 'Clinical Conversion',
    openingPreference: 'Solid classical & Berlin endings',
    quote: 'Survive the opening and you will still have to solve move 60.',
    description: 'Super-GM calculation that simplifies cleanly and squeezes microscopic endgame edges.'
  },
  {
    id: 'bot_aegis',
    name: 'Aegis',
    title: 'Apex Neural Core',
    accentHex: '#22d3ee',
    avatar: 'AG',
    elo: 3600,
    depth: 7,
    blunderRate: 0.0,
    timeLimitMs: 750,
    quiescenceDepth: 4,
    category: 'master',
    playStyle: 'tactical',
    styleLabel: 'Maximum Engine',
    openingPreference: 'Full engine preparation',
    quote: 'Calculation depth optimal. Searching all forcing continuations.',
    description: 'Maximum local engine strength using iterative deepening & full quiescence.'
  },

  // ---- Expanded Beginner, Opening Specialist & Historical Echo Personalities ----
  {
    id: 'bot_pippin',
    name: 'Pippin',
    title: 'First-Step Bot',
    accentHex: '#34d399',
    avatar: 'PP',
    elo: 150,
    depth: 1,
    blunderRate: 0.78,
    category: 'beginner',
    playStyle: 'balanced',
    styleLabel: 'Friendly Starter',
    openingPreference: 'Casual center pushes',
    quote: 'Wait—did I leave my rook on an open file again?',
    description: 'Ultra-approachable starter bot designed for players learning piece movement and simple captures.'
  },
  {
    id: 'bot_biscuit',
    name: 'Biscuit',
    title: 'Weekend Hobbyist',
    accentHex: '#fbbf24',
    avatar: 'BS',
    elo: 320,
    depth: 1,
    blunderRate: 0.58,
    category: 'beginner',
    playStyle: 'chaotic',
    styleLabel: 'Playful Improviser',
    openingPreference: 'Edge pawns & knight hops',
    quote: 'Knights move in an L, which stands for Lucky!',
    description: 'Lighthearted casual bot who develops knights early and occasionally leaves undefended pieces.'
  },
  {
    id: 'bot_scout',
    name: 'Scout',
    title: 'Tactical Apprentice',
    accentHex: '#2dd4bf',
    avatar: 'SC',
    elo: 650,
    depth: 2,
    blunderRate: 0.36,
    category: 'beginner',
    playStyle: 'tactical',
    styleLabel: 'Check & Capture Hunter',
    openingPreference: 'Scotch & Italian basics',
    quote: 'Watch out for double attacks on your rook and king!',
    description: 'Spotting one-move threats and simple forks while still slipping against deeper 2-move combinations.'
  },
  {
    id: 'bot_gus',
    name: 'Gambit Gus',
    title: 'Open-File Brawler',
    accentHex: '#f97316',
    avatar: 'GG',
    elo: 1100,
    depth: 2,
    blunderRate: 0.18,
    category: 'casual',
    playStyle: 'aggressive',
    styleLabel: 'Gambit Specialist',
    openingPreference: 'Evans Gambit, Vienna & Smith-Morra',
    quote: 'Pawns are just kindling for a faster attack on f7.',
    description: 'Relentless club gambiteer who gladly sacrifices pawns to accelerate development and attack.'
  },
  {
    id: 'bot_lucy',
    name: 'London Lucy',
    title: 'Pyramid Specialist',
    accentHex: '#38bdf8',
    avatar: 'LL',
    elo: 1350,
    depth: 3,
    blunderRate: 0.11,
    category: 'casual',
    playStyle: 'positional',
    styleLabel: 'System Builder',
    openingPreference: 'London & Jobava London systems',
    quote: 'Bishop to f4, pawn to c3 and e3—solid every single game.',
    description: 'Disciplined system specialist who builds an iron pyramid before launching kingside attacks.'
  },
  {
    id: 'bot_camille',
    name: 'Caro Camille',
    title: 'Endgame Wall',
    accentHex: '#a3e635',
    avatar: 'CC',
    elo: 1450,
    depth: 4,
    blunderRate: 0,
    category: 'intermediate',
    playStyle: 'defensive',
    styleLabel: 'Caro-Kann Defender',
    openingPreference: 'Caro-Kann Classical & Slav Defense',
    quote: 'Enjoy your initiative—I am already preparing the endgame.',
    description: 'Calm, structured defender aiming for healthy c6-d5 pawn chains and clean bishop trades.'
  },
  {
    id: 'bot_soren',
    name: 'Sicilian Soren',
    title: 'Counterpuncher',
    accentHex: '#f43f5e',
    avatar: 'SS',
    elo: 1550,
    depth: 4,
    blunderRate: 0,
    category: 'intermediate',
    playStyle: 'tactical',
    styleLabel: 'Asymmetric Attacker',
    openingPreference: 'Sicilian Dragon & Najdorf counterplay',
    quote: 'You attack on the kingside; my rook on the c-file arrives first.',
    description: 'Loves imbalanced Sicilian battles with fierce counterattacks on the queenside dark squares.'
  },
  {
    id: 'bot_catalan_clara',
    name: 'Catalan Vera',
    title: 'Long-Diagonal Maestro',
    accentHex: '#06b6d4',
    avatar: 'CV',
    elo: 1750,
    depth: 4,
    blunderRate: 0,
    category: 'intermediate',
    playStyle: 'positional',
    styleLabel: 'Squeeze & Fianchetto',
    openingPreference: 'Catalan Open & English Opening',
    quote: 'My bishop on g2 rules the entire queenside from move five.',
    description: 'Patient fianchetto strategist turning queenside light-square pressure into long-term edges.'
  },
  {
    id: 'bot_francois',
    name: 'French Francois',
    title: 'Chain Breaker',
    accentHex: '#8b5cf6',
    avatar: 'FF',
    elo: 1850,
    depth: 4,
    blunderRate: 0,
    timeLimitMs: 800,
    category: 'advanced',
    playStyle: 'positional',
    styleLabel: 'Counterattacking Strategist',
    openingPreference: 'French Winawer & Advance …c5 breaks',
    quote: 'Push your e-pawn—I will undermine its d4 base all afternoon.',
    description: 'Master of locked pawn chains, dark-square outposts, and timely …c5 / …f6 strikes.'
  },
  {
    id: 'bot_bruno',
    name: 'Benoni Bruno',
    title: 'Dynamic Rebel',
    accentHex: '#ec4899',
    avatar: 'BN',
    elo: 2000,
    depth: 5,
    blunderRate: 0,
    timeLimitMs: 1000,
    category: 'advanced',
    playStyle: 'chaotic',
    styleLabel: 'Hypermodern Tactician',
    openingPreference: 'Benko Gambit, Modern Benoni & King’s Indian',
    quote: 'Why share the center when I can blow up your queenside?',
    description: 'Dynamic counterattacker thriving in sharp, asymmetrical pawn-majority battles.'
  },
  {
    id: 'bot_morphy',
    name: 'Morphy Echo',
    title: 'Romantic Virtuoso',
    accentHex: '#f59e0b',
    avatar: 'MP',
    elo: 2100,
    depth: 5,
    blunderRate: 0,
    timeLimitMs: 1000,
    category: 'advanced',
    playStyle: 'aggressive',
    styleLabel: 'Rapid Development',
    openingPreference: 'Evans Gambit, Italian & Open Games',
    quote: 'Help every piece join the fight before touching a single pawn twice.',
    description: 'Inspired by Paul Morphy: prizes tempo, open files, and swift central strikes above extra pawns.'
  },
  {
    id: 'bot_capablanca',
    name: 'Capablanca Echo',
    title: 'Crystal Strategist',
    accentHex: '#cbd5e1',
    avatar: 'CP',
    elo: 2250,
    depth: 5,
    blunderRate: 0,
    timeLimitMs: 1100,
    category: 'master',
    playStyle: 'endgame',
    styleLabel: 'Effortless Clarity',
    openingPreference: 'Queen’s Gambit & Ruy Lopez simplifications',
    quote: 'Good positions play themselves cleanly into winning endings.',
    description: 'Inspired by José Raúl Capablanca: spotless coordination, minimal weaknesses, razor endgame touch.'
  },
  {
    id: 'bot_tal',
    name: 'Tal Echo',
    title: 'Magician of Riga',
    accentHex: '#ef4444',
    avatar: 'TL',
    elo: 2400,
    depth: 5,
    blunderRate: 0.0,
    timeLimitMs: 420,
    quiescenceDepth: 4,
    category: 'master',
    playStyle: 'chaotic',
    styleLabel: 'Intuitive Sacrifice',
    openingPreference: 'Sicilian Najdorf, Benoni & King’s Indian',
    quote: 'Lead your opponent into a deep dark forest where 2+2 equals 5.',
    description: 'Inspired by Mikhail Tal: relentless piece sacrifices, tactical fireworks, and king hunts.'
  },
  {
    id: 'bot_fischer',
    name: 'Fischer Echo',
    title: 'Precision Hurricane',
    accentHex: '#3b82f6',
    avatar: 'BF',
    elo: 2550,
    depth: 5,
    blunderRate: 0.0,
    timeLimitMs: 460,
    quiescenceDepth: 4,
    category: 'master',
    playStyle: 'tactical',
    styleLabel: 'Relentless Truth',
    openingPreference: 'Ruy Lopez, Najdorf Poisoned Pawn & King’s Indian',
    quote: 'I do not believe in psychology—I believe in good moves.',
    description: 'Inspired by Bobby Fischer: concrete calculation, crystal-clear opening edges, total will to win.'
  },
  {
    id: 'bot_botvinnik',
    name: 'Botvinnik Echo',
    title: 'Patriarch of Preparation',
    accentHex: '#84cc16',
    avatar: 'BT',
    elo: 2650,
    depth: 5,
    blunderRate: 0.0,
    timeLimitMs: 520,
    quiescenceDepth: 4,
    category: 'master',
    playStyle: 'positional',
    styleLabel: 'Scientific Strategy',
    openingPreference: 'English Opening, French Winawer & Nimzo-Indian',
    quote: 'Chess is logic, preparation, and iron nerves in equal measure.',
    description: 'Inspired by Mikhail Botvinnik: deep structural plans, central bind, and endgame mastery.'
  },
  {
    id: 'bot_titan',
    name: 'Titan',
    title: 'Grandmaster Neural',
    accentHex: '#0ea5e9',
    avatar: 'TT',
    elo: 3100,
    depth: 6,
    blunderRate: 0.0,
    timeLimitMs: 650,
    quiescenceDepth: 4,
    category: 'master',
    playStyle: 'balanced',
    styleLabel: 'Super-GM Neural',
    openingPreference: 'Full Grandmaster Theory',
    quote: 'Zero unforced errors across opening, middlegame, and endgame.',
    description: 'Elite near-apex engine personality bridging Evelyn and Aegis with surgical universal precision.'
  }
];

/**
 * Create a calibrated custom AI opponent profile for any rating from 100 to 3600 (Max local strength).
 */
export function createCustomBotProfile(requestedElo: number): BotProfile {
  const elo = Math.max(MIN_AI_ELO, Math.min(MAX_AI_ELO, Math.round(requestedElo)));

  let depth = 1;
  let blunderRate = 0;
  let tierLabel = 'Novice';
  let timeLimitMs: number | undefined;
  let quiescenceDepth = 3;

  if (elo < 250) {
    depth = 1;
    blunderRate = 0.78;
    tierLabel = 'Beginner';
  } else if (elo < 500) {
    depth = 1;
    blunderRate = 0.52;
    tierLabel = 'Novice';
  } else if (elo < 850) {
    depth = 2;
    blunderRate = 0.34;
    tierLabel = 'Casual';
  } else if (elo < 1200) {
    depth = 2;
    blunderRate = 0.20;
    tierLabel = 'Club';
  } else if (elo < 1400) {
    depth = 3;
    blunderRate = 0.09;
    tierLabel = 'Intermediate';
  } else if (elo < 1800) {
    depth = 4;
    blunderRate = 0;
    timeLimitMs = 700;
    tierLabel = 'Intermediate';
  } else if (elo < 2100) {
    depth = 5;
    blunderRate = 0;
    timeLimitMs = 1000;
    quiescenceDepth = 4;
    tierLabel = 'Expert';
  } else if (elo < 2500) {
    depth = 5;
    blunderRate = 0;
    timeLimitMs = 1100;
    quiescenceDepth = 4;
    tierLabel = 'Master';
  } else if (elo < 3100) {
    depth = 6;
    blunderRate = 0;
    timeLimitMs = 1250;
    quiescenceDepth = 4;
    tierLabel = 'Grandmaster';
  } else {
    depth = 7;
    blunderRate = 0;
    timeLimitMs = 1400;
    quiescenceDepth = 4;
    tierLabel = 'Apex Core';
  }

  return {
    id: 'custom_elo',
    name: `Custom · ${tierLabel}`,
    title: 'Custom Challenger',
    accentHex: '#10b981',
    avatar: 'AI',
    elo,
    depth,
    blunderRate,
    timeLimitMs,
    quiescenceDepth,
    isCustom: true,
    category: 'special',
    playStyle: 'balanced',
    styleLabel: 'Calibrated Balanced',
    quote: `Dialed to ${elo} Elo — ready whenever you are.`,
    description:
      elo >= 3200
        ? 'Peak local engine using iterative deepening up to depth 7 and extended quiescence search.'
        : elo <= 300
        ? 'Entry-level trainer calibrated to simulate 100–300 Elo tactical oversights.'
        : `Calibrated ${elo} Elo opponent balancing search depth ${depth} and natural precision.`
  };
}

/**
 * Compute a small playstyle tie-breaker bonus (in centipawns) so bots sharing
 * the same Elo rating exhibit genuinely distinct playing personalities without
 * throwing away material unnecessarily.
 */
export function scoreMoveStyleBias(
  chessBefore: Chess,
  move: Move,
  playStyle: BotPlayStyle = 'balanced'
): number {
  if (playStyle === 'balanced' || playStyle === 'adaptive') return 0;

  const sim = new Chess(chessBefore.fen());
  const executed = sim.move({ from: move.from, to: move.to, promotion: move.promotion });
  if (!executed) return 0;

  const isCheck = sim.inCheck();
  const isCapture = Boolean(executed.captured);
  const isQueenTrade = executed.piece === 'q' && executed.captured === 'q';
  const isCastle = executed.flags.includes('k') || executed.flags.includes('q');
  const toRank = Number(executed.to[1]);
  const fromRank = Number(executed.from[1]);
  const forwardAdvance = executed.color === 'w' ? toRank - fromRank : fromRank - toRank;
  const inCenter = CENTER_SQUARES.has(executed.to);
  const inExtCenter = EXTENDED_CENTER.has(executed.to);
  const attackedTargets = sim.moves({ verbose: true }).filter(m => m.from === executed.to && m.captured).length;

  let bias = 0;
  switch (playStyle) {
    case 'aggressive': {
      if (isCheck) bias += 10;
      if (isCapture) bias += 8;
      if (forwardAdvance > 0) bias += Math.min(6, forwardAdvance * 2);
      if (executed.piece === 'p' && (executed.to[0] === 'f' || executed.to[0] === 'g' || executed.to[0] === 'h')) {
        bias += 5;
      }
      if (isQueenTrade) bias -= 8;
      break;
    }
    case 'positional': {
      if (inCenter) bias += 10;
      else if (inExtCenter && (executed.piece === 'n' || executed.piece === 'b')) bias += 7;
      if (isCastle) bias += 11;
      if (executed.piece === 'r' && (executed.to[0] === 'd' || executed.to[0] === 'e' || executed.to[0] === 'c')) {
        bias += 5;
      }
      if (isCheck && !isCapture) bias -= 3;
      break;
    }
    case 'tactical': {
      if (isCheck) bias += 9;
      if (attackedTargets >= 2) bias += 10;
      if (isCapture) bias += 6;
      if (executed.promotion) bias += 10;
      break;
    }
    case 'defensive': {
      if (isCastle) bias += 12;
      if (isCapture && (PIECE_VALUES[executed.captured!] >= PIECE_VALUES[executed.piece] || isQueenTrade)) {
        bias += 8;
      }
      if (executed.piece === 'p' && forwardAdvance === 1 && !isCapture) bias += 4;
      if (forwardAdvance >= 3 && !isCapture) bias -= 6;
      break;
    }
    case 'endgame': {
      if (isQueenTrade) bias += 12;
      else if (isCapture && PIECE_VALUES[executed.captured!] >= 300) bias += 7;
      if (executed.piece === 'p' && ((executed.color === 'w' && toRank >= 5) || (executed.color === 'b' && toRank <= 4))) {
        bias += 6;
      }
      if (executed.piece === 'k' && !isCastle && inExtCenter) bias += 5;
      break;
    }
    case 'chaotic': {
      if (isCheck) bias += 11;
      if (isCapture) bias += 9;
      if (executed.piece === 'q' && forwardAdvance >= 2) bias += 5;
      if (executed.piece === 'p' && (executed.to[0] === 'a' || executed.to[0] === 'b' || executed.to[0] === 'g' || executed.to[0] === 'h')) {
        bias += 5;
      }
      if (isCastle) bias -= 5;
      break;
    }
  }

  // Strict <= 15cp tie-breaking ceiling across all styles
  return Math.max(-15, Math.min(15, bias));
}

/**
 * Compute the best AI move for the given bot profile
 */
export function getAIMove(chess: Chess, bot: BotProfile): Move | null {
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;

  // Mate-in-1 probability is calibrated by Elo (Max / GM always converts).
  const calibration = getEloProfile(bot.elo);
  if (Math.random() < calibration.mateIn1Accuracy) {
    for (const m of moves) {
      chess.move(m);
      const mated = chess.isCheckmate();
      chess.undo();
      if (mated) return m;
    }
  }

  // Calibrated error simulation for sub-master bots
  if (bot.blunderRate > 0 && Math.random() < bot.blunderRate && moves.length > 1) {
    // At very low Elo (<300), pick heavily suboptimal or random moves; around 800-1400 pick from top half
    const isVeryWeak = bot.elo < 350;
    if (isVeryWeak) {
      const randomIdx = Math.floor(Math.random() * moves.length);
      return moves[randomIdx];
    }
    const isMax = chess.turn() === 'w';
    const style = bot.playStyle || 'balanced';
    const scored = moves.map(m => {
      chess.move(m);
      const val = evaluateBoard(chess);
      chess.undo();
      const bias = scoreMoveStyleBias(chess, m, style);
      return { move: m, val: val + (isMax ? bias : -bias) };
    });
    scored.sort((a, b) => (isMax ? b.val - a.val : a.val - b.val));
    const poolEnd = Math.min(scored.length, Math.max(2, Math.ceil(scored.length * 0.45)));
    const pickIdx = Math.floor(Math.random() * poolEnd);
    return scored[pickIdx].move;
  }

  const style = bot.playStyle || 'balanced';
  const useStyleVariety = style !== 'balanced' && style !== 'adaptive' && moves.length > 1 && bot.elo < 3100;

  if (useStyleVariety) {
    const isMax = chess.turn() === 'w';
    const budgetMs =
      bot.timeLimitMs ??
      (bot.depth === 1 ? 45 : bot.depth === 2 ? 150 : bot.depth === 3 ? 240 : bot.depth === 4 ? 340 : 600);
    const ordered = orderMoves(moves).slice(0, Math.min(8, moves.length));
    const deadline = Date.now() + budgetMs;
    const subDepth = Math.max(0, bot.depth - 1);
    const evals = ordered.map(m => {
      const sim = new Chess(chess.fen());
      sim.move(m);
      if (sim.isCheckmate()) {
        return { move: m, score: isMax ? 20000 : -20000 };
      }
      if (sim.isDraw()) {
        return { move: m, score: 0 };
      }
      const res = minimax(sim, subDepth, -Infinity, Infinity, !isMax, { count: 0 }, deadline, bot.quiescenceDepth || 2);
      return { move: m, score: res.score };
    });

    evals.sort((a, b) => (isMax ? b.score - a.score : a.score - b.score));
    const bestScore = evals[0].score;
    const styleWindow = getPlaystyleEvalWindow(bot.elo);
    const toleranceCp = Math.max(8, Math.min(85, styleWindow.maxDropCpApprox));

    const nearTop = evals.filter(e =>
      isMax ? bestScore - e.score <= toleranceCp : e.score - bestScore <= toleranceCp
    );
    if (nearTop.length > 1) {
      let chosen = nearTop[0].move;
      let bestCombined = -Infinity;
      for (const item of nearTop) {
        const directionalEval = isMax ? item.score : -item.score;
        const combined = directionalEval + scoreMoveStyleBias(chess, item.move, style);
        if (combined > bestCombined) {
          bestCombined = combined;
          chosen = item.move;
        }
      }
      return chosen;
    }
    return evals[0].move;
  }

  // Bounded iterative deepening for all depth >= 2 bots so search stays responsive and never stalls premoves
  if (bot.depth >= 2 || bot.timeLimitMs) {
    const budgetMs =
      bot.timeLimitMs ??
      (bot.depth === 2 ? 150 : bot.depth === 3 ? 240 : bot.depth === 4 ? 340 : 600);
    const result = iterativeDeepeningSearch(
      chess,
      bot.depth,
      budgetMs,
      bot.quiescenceDepth || 3
    );
    return result.bestMove || moves[0];
  }

  const isMaximizing = chess.turn() === 'w';
  const result = minimax(chess, bot.depth, -Infinity, Infinity, isMaximizing);
  return result.bestMove || moves[0];
}

/**
 * Estimate a realistic human-like think duration (in ms) for an AI move based on
 * time control, remaining bot clock scramble, game phase, forcingness, and position complexity.
 */
export function computeHumanThinkDelayMs(
  chess: Chess,
  bot: BotProfile,
  initialTimeSec = 600,
  botRemainingSec = 600,
  jitterSample = Math.random()
): number {
  const moves = chess.moves({ verbose: true });
  const clampedJitter = Math.max(0, Math.min(1, jitterSample));

  const isBullet = initialTimeSec > 0 && initialTimeSec <= 120;
  const isBlitz = initialTimeSec > 0 && !isBullet && initialTimeSec <= 300;
  const scrambleThreshold = isBullet ? 8 : 12;

  // In emergency low clock scramble (<8-12s remaining in timed game), scale down to prevent flagging
  if (initialTimeSec > 0 && botRemainingSec <= scrambleThreshold) {
    const scrambleRatio = Math.max(0.2, botRemainingSec / scrambleThreshold);
    return Math.round(
      Math.max(240, Math.min(700, (260 + scrambleRatio * 380) * (0.85 + clampedJitter * 0.3)))
    );
  }

  if (moves.length <= 1) {
    // Only one legal move (forced): quick response, minimum 2000ms
    return Math.round(2000 + clampedJitter * 250);
  }

  // Base human think delay centered in the 2.0s to 5.0s window:
  // Rapid/Classical: base ~3600ms (ranges 2800ms - 5000ms)
  // Blitz: base ~3000ms (ranges 2400ms - 4200ms)
  // Bullet: base ~2400ms (ranges 2000ms - 3400ms)
  let baseMs = isBullet ? 2400 : isBlitz ? 3000 : 3600;

  const history = chess.history({ verbose: true });
  if (history.length <= 4) {
    baseMs *= 0.85; // Opening moves still deliberate (2.0s - 3.2s)
  }

  const lastMove = history.length > 0 ? history[history.length - 1] : null;
  if (lastMove?.captured && moves.some(m => m.to === lastMove.to && m.captured)) {
    // Obvious recapture: slightly quicker but still deliberate
    baseMs *= 0.88;
  }

  if (moves.length <= 4) {
    baseMs *= 0.82;
  } else if (chess.inCheck()) {
    baseMs *= 1.25; // Checking moves require careful calculation
  } else if (moves.length >= 30) {
    baseMs *= 1.28; // High branching factor middlegames
  }

  const eloPace = bot.elo < 700 ? 0.9 : bot.elo >= 1800 ? 1.12 : 1.0;
  baseMs *= eloPace;

  const jittered = baseMs * (0.88 + clampedJitter * 0.24);
  // Hard clamp within user-requested 2 to 5 seconds (2000ms to 5000ms)
  return Math.round(Math.max(2000, Math.min(5000, jittered)));
}

export interface EngineLine {
  san: string;
  from: Square;
  to: Square;
  promotion?: string;
  pvSan: string[];
  scoreCp: number;
  formattedEval: string;
  reasons: string[];
  depth?: number;
  nodes?: number;
  nps?: number;
}

const CENTER_SQUARES = new Set<string>(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set<string>(['c3', 'c4', 'c5', 'c6', 'd3', 'd6', 'e3', 'e6', 'f3', 'f4', 'f5', 'f6']);

/**
 * DecodeChess-style plain-English tactical & positional explanation for a move.
 */
export function decodeMoveReasons(chessBefore: Chess, move: Move, scoreCp?: number): string[] {
  const reasons: string[] = [];
  const sim = new Chess(chessBefore.fen());
  const executed = sim.move(move);
  if (!executed) return ['Improves piece coordination and board presence.'];

  if (sim.isCheckmate()) {
    reasons.push('Delivers immediate checkmate against the enemy king.');
    return reasons;
  }

  if (sim.inCheck()) {
    reasons.push('Delivers check, forcing the opponent into a defensive response.');
  }

  if (executed.flags.includes('k') || executed.flags.includes('q')) {
    reasons.push('Castles to safeguard the king and activate the corner rook.');
  }

  if (executed.promotion) {
    reasons.push(`Promotes a pawn into a ${PIECE_NAMES[executed.promotion as PieceSymbol] || 'queen'} for decisive material gain.`);
  }

  if (executed.captured) {
    const capturedName = PIECE_NAMES[executed.captured];
    const moverName = PIECE_NAMES[executed.piece];
    const valDiff = PIECE_VALUES[executed.captured] - PIECE_VALUES[executed.piece];
    if (valDiff > 50) {
      reasons.push(`Wins a higher-value ${capturedName} (+${(valDiff / 100).toFixed(1)} net material trade).`);
    } else if (valDiff === 0) {
      reasons.push(`Initiates a balanced ${moverName}-for-${capturedName} exchange to simplify.`);
    } else {
      reasons.push(`Removes an active ${capturedName} defending key lines.`);
    }
  }

  if (CENTER_SQUARES.has(executed.to)) {
    reasons.push(`Seizes direct control over central square ${executed.to}.`);
  } else if (EXTENDED_CENTER.has(executed.to) && (executed.piece === 'n' || executed.piece === 'b')) {
    reasons.push(`Develops ${PIECE_NAMES[executed.piece]} toward an active central outpost on ${executed.to}.`);
  }

  // Passed pawn advancement check
  if (executed.piece === 'p') {
    const rank = parseInt(executed.to[1], 10);
    if ((executed.color === 'w' && rank >= 6) || (executed.color === 'b' && rank <= 3)) {
      reasons.push(`Advances pawn deep to ${executed.to}, creating dangerous promotion threats.`);
    }
  }

  // Check if the moved piece attacks high-value enemy pieces
  const attackers = sim.moves({ verbose: true }).filter(m => m.from === executed.to && m.captured);
  if (attackers.length >= 2) {
    reasons.push('Creates simultaneous pressure against multiple enemy targets.');
  }

  if (reasons.length === 0) {
    if (typeof scoreCp === 'number') {
      const sideWinning = executed.color === 'w' ? scoreCp > 120 : scoreCp < -120;
      reasons.push(
        sideWinning
          ? 'Consolidates an existing advantage and restricts enemy counterplay.'
          : 'Improves piece harmony and prepares future pawn breaks.'
      );
    } else {
      reasons.push('Improves piece harmony and maintains structural flexibility.');
    }
  }

  return reasons.slice(0, 3);
}

/**
 * Compute top N candidate lines with PV continuation & plain-English move decoding.
 */
export function analyzeTopLines(
  chess: Chess,
  depth = 3,
  count = 3,
  timeLimitMs = 600
): EngineLine[] {
  const legalMoves = orderMoves(chess.moves({ verbose: true }));
  if (legalMoves.length === 0) return [];

  const isMaximizing = chess.turn() === 'w';
  const deadline = Date.now() + timeLimitMs;

  // Stage 1: Fast static + capture screening over ALL legal moves (~8ms total)
  const quickScreened = legalMoves.map(move => {
    const sim = new Chess(chess.fen());
    sim.move(move);
    if (sim.isCheckmate()) {
      return { move, scoreCp: encodeMateCp(1, isMaximizing ? 'w' : 'b'), isMate: true };
    }
    const res = minimax(sim, 0, -Infinity, Infinity, !isMaximizing, { count: 0 }, undefined, 1, undefined, 1);
    return { move, scoreCp: res.score, isMate: false };
  });

  quickScreened.sort((a, b) => (isMaximizing ? b.scoreCp - a.scoreCp : a.scoreCp - b.scoreCp));

  // Stage 2: Deepen top candidates within time budget
  const candidateSlice = quickScreened.slice(0, Math.min(8, quickScreened.length));
  const deepResults: { move: Move; scoreCp: number; depth: number }[] = [];

  for (let i = 0; i < candidateSlice.length; i++) {
    const item = candidateSlice[i];
    if (item.isMate) {
      deepResults.push({ move: item.move, scoreCp: item.scoreCp, depth: 1 });
      continue;
    }

    if (i >= count && Date.now() >= deadline) {
      deepResults.push({ move: item.move, scoreCp: item.scoreCp, depth: 1 });
      continue;
    }

    const sim = new Chess(chess.fen());
    sim.move(item.move);
    const searchDepth = Math.max(1, depth - 1);
    const res = minimax(sim, searchDepth, -Infinity, Infinity, !isMaximizing, { count: 0 }, deadline, 3, undefined, 1);
    deepResults.push({
      move: item.move,
      scoreCp: res.timedOut ? item.scoreCp : res.score,
      depth: res.timedOut ? 1 : searchDepth + 1
    });
  }

  deepResults.sort((a, b) => (isMaximizing ? b.scoreCp - a.scoreCp : a.scoreCp - b.scoreCp));

  return deepResults.slice(0, count).map(entry => {
    const pvSan: string[] = [entry.move.san];
    const pvBoard = new Chess(chess.fen());
    pvBoard.move(entry.move);
    for (let ply = 0; ply < 2; ply++) {
      if (pvBoard.isGameOver()) break;
      const follow = minimax(pvBoard, 2, -Infinity, Infinity, pvBoard.turn() === 'w', { count: 0 }, Date.now() + 100, 2);
      if (!follow.bestMove) break;
      pvSan.push(follow.bestMove.san);
      pvBoard.move(follow.bestMove);
    }

    const normalizedScore = clampCentipawns(entry.scoreCp);
    return {
      san: entry.move.san,
      from: entry.move.from,
      to: entry.move.to,
      promotion: entry.move.promotion,
      pvSan,
      scoreCp: normalizedScore,
      formattedEval: formatEvaluation(normalizedScore),
      reasons: decodeMoveReasons(chess, entry.move, normalizedScore),
      depth: entry.depth
    };
  });
}

/**
 * Detect undefended or under-defended non-king pieces currently threatened by the opponent.
 */
export function getThreatenedSquares(chess: Chess, targetColor: Color = chess.turn()): Square[] {
  const oppColor: Color = targetColor === 'w' ? 'b' : 'w';
  const board = chess.board();
  const threatened: Square[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece.color !== targetColor || piece.type === 'k') continue;
      const sq = `${String.fromCharCode(97 + c)}${8 - r}` as Square;
      const enemyAttackers = chess.attackers(sq, oppColor);
      if (enemyAttackers.length === 0) continue;

      const defenders = chess.attackers(sq, targetColor);
      if (defenders.length === 0) {
        threatened.push(sq);
        continue;
      }

      const lowestAttackerVal = Math.min(
        ...enemyAttackers.map(atkSq => {
          const atkPiece = chess.get(atkSq);
          return atkPiece ? PIECE_VALUES[atkPiece.type] : 9999;
        })
      );
      if (lowestAttackerVal < PIECE_VALUES[piece.type]) {
        threatened.push(sq);
      }
    }
  }

  return threatened;
}

export interface MoveQualityAnalysis {
  classification: MoveClassification;
  evalBefore: number;
  evalAfter: number;
  expectedPointsBefore?: number;
  expectedPointsAfter?: number;
  epl?: number;
  legalMoveCount?: number;
  isBookMove?: boolean;
  reason?: string;
  moveAccuracy: number;
  bestMoveSan: string;
  bestMoveFrom: Square;
  bestMoveTo: Square;
  pvSan: string[];
  commentary: string;
  isSacrifice: boolean;
}

/**
 * Evaluate the quality of a specific move played from `chessBefore` with fast bounded search.
 * Catches tactical blunders (hanging pieces, mate threats), best/great/brilliant finds,
 * and produces a best-move refutation + PV line + plain-English explanation.
 */
export function analyzeMoveInPosition(
  chessBefore: Chess,
  executedMove: Move,
  budgetMs = 45,
  plyIndex = 99
): MoveQualityAnalysis {
  const turn = executedMove.color;
  const isMax = turn === 'w';
  const deadline = Date.now() + budgetMs;

  // 1. Evaluate position BEFORE move using bounded depth-2 search for best baseline & second-best comparison
  const legalBefore = orderMoves(chessBefore.moves({ verbose: true }));
  let bestMoveObj = executedMove;
  let bestScore = isMax ? -Infinity : Infinity;
  let secondBestScore = isMax ? -Infinity : Infinity;

  if (legalBefore.length > 0) {
    const topSlice = legalBefore.slice(0, Math.min(10, legalBefore.length));
    // Ensure executedMove is included in evaluation slice
    if (!topSlice.some(m => m.from === executedMove.from && m.to === executedMove.to && m.promotion === executedMove.promotion)) {
      topSlice.push(executedMove);
    }

    const candidateScores: { move: Move; score: number }[] = [];
    for (let i = 0; i < topSlice.length; i++) {
      const m = topSlice[i];
      const sim = new Chess(chessBefore.fen());
      sim.move(m);
      let s: number;
      if (sim.isCheckmate()) {
        s = encodeMateCp(1, isMax ? 'w' : 'b');
      } else if (sim.isDraw()) {
        s = 0;
      } else {
        const useDepth = i < 5 && Date.now() < deadline ? 1 : 0;
        const res = minimax(sim, useDepth, -Infinity, Infinity, !isMax, { count: 0 }, deadline, 2, undefined, 1);
        s = clampCentipawns(res.score);
      }
      candidateScores.push({ move: m, score: s });
    }

    candidateScores.sort((a, b) => (isMax ? b.score - a.score : a.score - b.score));
    bestMoveObj = candidateScores[0].move;
    bestScore = candidateScores[0].score;
    secondBestScore = candidateScores.length > 1 ? candidateScores[1].score : bestScore;
  } else {
    bestScore = evaluateBoard(chessBefore);
    secondBestScore = bestScore;
  }

  // 2. Evaluate resulting position AFTER executedMove (depth 1 + quiescence 2 catches hanging pieces & mates)
  const chessAfter = new Chess(chessBefore.fen());
  chessAfter.move({
    from: executedMove.from,
    to: executedMove.to,
    promotion: executedMove.promotion
  });

  const isBestExecuted =
    executedMove.from === bestMoveObj.from &&
    executedMove.to === bestMoveObj.to &&
    (executedMove.promotion || undefined) === (bestMoveObj.promotion || undefined);

  let evalAfter: number;
  if (chessAfter.isCheckmate()) {
    evalAfter = isMax ? MATE_SCORE_BASE : -MATE_SCORE_BASE;
  } else if (chessAfter.isDraw() || chessAfter.isStalemate()) {
    evalAfter = 0;
  } else if (isBestExecuted && Number.isFinite(bestScore)) {
    evalAfter = advanceMateAfterMove(clampCentipawns(bestScore), turn);
  } else {
    const afterRes = minimax(
      chessAfter,
      1,
      -Infinity,
      Infinity,
      !isMax,
      { count: 0 },
      Date.now() + Math.max(20, Math.floor(budgetMs * 0.6)),
      2,
      undefined,
      1
    );
    evalAfter = clampCentipawns(afterRes.score);
  }

  return buildMoveQuality(
    chessBefore,
    executedMove,
    {
      bestMove: bestMoveObj,
      bestScore: Number.isFinite(bestScore) ? clampCentipawns(bestScore) : evaluateBoard(chessBefore),
      secondBestScore: Number.isFinite(secondBestScore) ? clampCentipawns(secondBestScore) : bestScore,
      evalAfter,
      legalMoveCount: legalBefore.length
    },
    plyIndex
  );
}

/** Engine scores for a played move, from any search (built-in minimax or Stockfish). Scores are White-perspective centipawns. */
export interface MoveQualityInputs {
  bestMove: Move;
  bestScore: number;
  secondBestScore: number;
  evalAfter: number;
  legalMoveCount: number;
  /** Principal variation starting with the best move; computed with a quick search when omitted. */
  pvSan?: string[];
  variant?: string;
  isBookMove?: boolean;
  variantStateShift?: boolean;
  missedOpportunityForMover?: boolean;
}

/**
 * Turn engine scores into a graded move: classification, accuracy, best-move PV and commentary.
 */
export function buildMoveQuality(
  chessBefore: Chess,
  executedMove: Move,
  inputs: MoveQualityInputs,
  plyIndex = 99
): MoveQualityAnalysis {
  const turn = executedMove.color;
  const { bestMove: bestMoveObj, bestScore, secondBestScore, evalAfter, legalMoveCount } = inputs;
  const chessAfter = new Chess(chessBefore.fen());
  chessAfter.move({
    from: executedMove.from,
    to: executedMove.to,
    promotion: executedMove.promotion
  });

  const evalBefore = bestScore;
  const isBestMove =
    executedMove.from === bestMoveObj.from &&
    executedMove.to === bestMoveObj.to &&
    (executedMove.promotion || undefined) === (bestMoveObj.promotion || undefined);

  // Detect real tactical sacrifice (captures lower-value piece OR lands on square attacked by enemy with value > pawn)
  const oppColor: Color = turn === 'w' ? 'b' : 'w';
  const movedValue = PIECE_VALUES[executedMove.piece];
  const capturedValue = executedMove.captured ? PIECE_VALUES[executedMove.captured] : 0;
  const isRiskyLanding =
    movedValue >= 320 &&
    chessAfter.attackers(executedMove.to, oppColor).length > chessAfter.attackers(executedMove.to, turn).length;
  const isCaptureSacrifice =
    (Boolean(executedMove.captured) && movedValue > capturedValue + 100) || isRiskyLanding;
  const moverMaterialLost = isCaptureSacrifice
    ? Math.max(100, movedValue - capturedValue)
    : 0;

  const classified = classifyAndFormatMove({
    gameContext: { variant: inputs.variant ?? 'standard' },
    color: turn,
    san: executedMove.san,
    bestMoveSan: bestMoveObj.san,
    evalBeforeCp: evalBefore,
    evalAfterCp: evalAfter,
    secondBestEvalCp: secondBestScore,
    legalMoveCount,
    isBookMove: inputs.isBookMove ?? false,
    isBestMove,
    plyIndex,
    opponentNextReply: inputs.missedOpportunityForMover
      ? { missedOpportunityForMover: true }
      : undefined,
    isSacrifice: isCaptureSacrifice,
    materialChange: isCaptureSacrifice
      ? {
          moverMaterialLost,
          isUnfavorableTrade: Boolean(executedMove.captured && movedValue > capturedValue + 100),
          hasTacticalCompensation: true
        }
      : undefined,
    variantStateShift: inputs.variantStateShift
  });
  const classification = classified.classificationKey;

  const moveAccuracy = calculateSingleMoveAccuracy(
    evalBefore,
    evalAfter,
    turn,
    isBestMove,
    classification
  );

  // 3. Build 2-3 ply PV continuation from best move (supplied by the caller's search when available)
  const pvSan: string[] = inputs.pvSan && inputs.pvSan.length > 0 ? inputs.pvSan.slice(0, 3) : [bestMoveObj.san];
  if (!inputs.pvSan || inputs.pvSan.length === 0) {
    const pvCursor = new Chess(chessBefore.fen());
    pvCursor.move(bestMoveObj);
    for (let p = 0; p < 2; p++) {
      if (pvCursor.isGameOver()) break;
      const reply = minimax(pvCursor, 1, -Infinity, Infinity, pvCursor.turn() === 'w', { count: 0 }, Date.now() + 18, 1);
      if (!reply.bestMove) break;
      pvSan.push(reply.bestMove.san);
      pvCursor.move(reply.bestMove);
    }
  }

  // 4. Plain-English commentary explaining played move vs best move
  const playedReasons = decodeMoveReasons(chessBefore, executedMove, evalAfter);
  const bestReasons = isBestMove ? playedReasons : decodeMoveReasons(chessBefore, bestMoveObj, evalBefore);

  let commentary: string;
  if (classification === 'brilliant') {
    commentary = `${classified.reason} ${playedReasons[0] || ''}`.trim();
  } else if (classification === 'great') {
    commentary = `${classified.reason} ${playedReasons[0] || ''}`.trim();
  } else if (classification === 'best' || classification === 'book') {
    commentary = `${classified.reason} ${playedReasons[0] || ''}`.trim();
  } else if (classification === 'excellent' || classification === 'good') {
    commentary = `${classified.reason} ${playedReasons[0] || ''}`.trim();
  } else if (classification === 'inaccuracy') {
    commentary = `${classified.reason} ${bestMoveObj.san} (${formatEvaluation(evalBefore)}) was stronger: ${bestReasons[0] || 'improves piece coordination.'}`;
  } else if (classification === 'missed_win') {
    commentary = `${classified.reason} ${bestMoveObj.san} converted the decisive advantage (${pvSan.join(' ')}).`;
  } else {
    commentary = `${classified.reason} Best was ${bestMoveObj.san} (${formatEvaluation(evalBefore)}): ${bestReasons[0] || 'defends key squares.'}`;
  }

  return {
    classification,
    evalBefore,
    evalAfter,
    expectedPointsBefore: classified.expectedPointsBefore,
    expectedPointsAfter: classified.expectedPointsAfter,
    epl: classified.epl,
    legalMoveCount: classified.legalMoveCount,
    isBookMove: classification === 'book',
    reason: classified.reason,
    moveAccuracy,
    bestMoveSan: bestMoveObj.san,
    bestMoveFrom: bestMoveObj.from,
    bestMoveTo: bestMoveObj.to,
    pvSan,
    commentary,
    isSacrifice: isCaptureSacrifice
  };
}

/**
 * Enrich or compute full per-move analysis across a completed game's move list.
 */
export function analyzeCompletedGame(
  moves: MoveAnalysis[],
  startFen?: string,
  options?: { variant?: string }
): MoveAnalysis[] {
  const variant = options?.variant ?? 'standard';
  const board = startFen ? new Chess(startFen) : new Chess();
  const enriched: MoveAnalysis[] = [];
  const sanHistory: string[] = [];

  for (let i = 0; i < moves.length; i++) {
    const item = moves[i];
    const alreadyRich =
      typeof item.moveAccuracy === 'number' &&
      typeof item.expectedPointsAfter === 'number' &&
      Boolean(item.reason) &&
      Boolean(item.bestMoveSan) &&
      Boolean(item.commentary) &&
      Array.isArray(item.pvSan) &&
      item.pvSan.length > 0;

    const turnBefore = board.turn();
    const legalCountBefore = Math.max(1, board.moves().length);

    let played: Move | null = null;
    try {
      played = board.move({ from: item.from, to: item.to, promotion: item.promotion || 'q' });
    } catch {
      try {
        played = board.move(item.san);
      } catch {
        played = null;
      }
    }

    if (!played) {
      enriched.push(item);
      continue;
    }

    sanHistory.push(played.san);
    const isBookMove = !startFen && variant === 'standard' && isSanSequenceInOpeningBook(sanHistory);

    if (alreadyRich) {
      enriched.push(item);
      continue;
    }

    board.undo();
    const q = analyzeMoveInPosition(board, played, 28, i);
    board.move(played);

    const prevItem = i > 0 ? enriched[i - 1] : undefined;
    const prevWasOpponentBlunder =
      prevItem && (prevItem.classification === 'blunder' || prevItem.classification === 'mistake');
    const epBefore = centipawnsToExpectedPoints(q.evalBefore, turnBefore);
    const epAfter = centipawnsToExpectedPoints(q.evalAfter, turnBefore);
    const missedOpp = Boolean(prevWasOpponentBlunder && epBefore >= 0.78 && epAfter <= 0.62);

    const classified = classifyAndFormatMove({
      gameContext: { variant },
      color: turnBefore,
      san: played.san,
      bestMoveSan: q.bestMoveSan,
      evalBeforeCp: q.evalBefore,
      evalAfterCp: q.evalAfter,
      legalMoveCount: legalCountBefore,
      isBookMove,
      isBestMove: played.san === q.bestMoveSan,
      plyIndex: i,
      opponentNextReply: missedOpp ? { missedOpportunityForMover: true } : undefined,
      isSacrifice: q.isSacrifice
    });

    enriched.push({
      ...item,
      classification: classified.classificationKey,
      evalBefore: q.evalBefore,
      evalAfter: q.evalAfter,
      expectedPointsBefore: classified.expectedPointsBefore,
      expectedPointsAfter: classified.expectedPointsAfter,
      epl: classified.epl,
      legalMoveCount: classified.legalMoveCount,
      isBookMove: classified.classificationKey === 'book',
      reason: classified.reason,
      moveAccuracy: calculateSingleMoveAccuracy(
        q.evalBefore,
        q.evalAfter,
        turnBefore,
        played.san === q.bestMoveSan,
        classified.classificationKey
      ),
      bestMoveSan: q.bestMoveSan,
      bestMoveFrom: q.bestMoveFrom,
      bestMoveTo: q.bestMoveTo,
      pvSan: q.pvSan,
      commentary: q.commentary
    });
  }

  return enriched;
}

/**
 * Compute Opening / Middlegame / Endgame phase accuracies for a player.
 */
export function computeGamePhaseAccuracy(
  moves: MoveAnalysis[],
  color: Color
): { opening: number | null; middlegame: number | null; endgame: number | null } {
  const playerPlies = moves
    .map((m, idx) => ({ m, idx }))
    .filter(item => (color === 'w' ? item.idx % 2 === 0 : item.idx % 2 === 1));

  const avg = (list: typeof playerPlies): number | null => {
    if (list.length === 0) return null;
    return calculateGameAccuracyFromPlayerMoves(list.map(item => item.m), color);
  };

  return {
    opening: avg(playerPlies.filter(p => p.idx < 16)),
    middlegame: avg(playerPlies.filter(p => p.idx >= 16 && p.idx < 48)),
    endgame: avg(playerPlies.filter(p => p.idx >= 48))
  };
}

/**
 * Chess.com-style single-game Performance Rating ("Game Rating") estimate.
 */
export function estimatePerformanceElo(
  accuracy: number,
  opponentElo: number,
  resultScore: 1 | 0.5 | 0
): number {
  const baseOpp = opponentElo > 0 ? opponentElo : 1200;
  const accDelta = (accuracy - 75) * 18;
  const resultBonus = resultScore === 1 ? 140 : resultScore === 0.5 ? 0 : -110;
  const raw = Math.round((baseOpp + accDelta + resultBonus) / 25) * 25;
  return Math.max(200, Math.min(3400, raw));
}

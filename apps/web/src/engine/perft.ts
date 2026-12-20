import { Chess, PieceSymbol, Square } from 'chess.js';
import { CustomGameState, executeCustomMove, getAllLegalMoves } from './customVariantEngine';
import {
  CrazyhousePockets,
  addPocketPiece,
  applyCrazyhouseDropToChess,
  loadChessLenient
} from './variantReplay';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
const ALL_SQUARES: Square[] = RANKS.flatMap(r => FILES.map(f => `${f}${r}` as Square));
const DROP_PIECE_TYPES: ('p' | 'n' | 'b' | 'r' | 'q')[] = ['p', 'n', 'b', 'r', 'q'];

function perftNode(probe: Chess, depth: number): number {
  if (depth <= 0) return 1;
  const legal = probe.moves({ verbose: true });
  if (depth === 1) {
    return legal.length;
  }

  let nodes = 0;
  for (const mv of legal) {
    probe.move(mv);
    nodes += perftNode(probe, depth - 1);
    probe.undo();
  }
  return nodes;
}

/**
 * Deterministic standard/Chess960 move-generation node count (`perft`).
 * For `depth === 0`, returns `1`. Uses `chess.js` native legal move generation.
 */
export function perftChess(board: Chess, depth: number): number {
  if (depth <= 0) return 1;
  if (depth === 1) {
    return board.moves().length;
  }
  const probe = loadChessLenient(board.fen());
  return perftNode(probe, depth);
}

export function perftFromFen(fen: string, depth: number): number {
  return perftChess(loadChessLenient(fen), depth);
}

/**
 * Deterministic Crazyhouse `perft` accounting for both regular legal moves
 * (including captures replenishing the mover's reserve pocket) and legal `@`
 * piece/pawn drops (disallowing pawn drops on rank 1 or 8, and disallowing
 * drops that leave the mover's king in check).
 */
export function perftCrazyhouse(
  board: Chess,
  pockets: CrazyhousePockets,
  depth: number
): number {
  if (depth <= 0) return 1;

  const side = board.turn();
  const legalMoves = board.moves({ verbose: true });
  const uniquePocketPieces = DROP_PIECE_TYPES.filter(pt => pockets[side].includes(pt));

  let nodes = 0;

  // 1. Standard board moves (and capture pocket updates)
  for (const mv of legalMoves) {
    if (depth === 1) {
      nodes += 1;
      continue;
    }
    const nextBoard = loadChessLenient(board.fen());
    const played = nextBoard.move(mv);
    let nextPockets: CrazyhousePockets = {
      w: [...pockets.w],
      b: [...pockets.b]
    };
    if (played.captured) {
      nextPockets = addPocketPiece(nextPockets, side, played.captured as PieceSymbol);
    }
    nodes += perftCrazyhouse(nextBoard, nextPockets, depth - 1);
  }

  // 2. Legal Crazyhouse drops from reserve pocket
  if (uniquePocketPieces.length > 0) {
    for (const sq of ALL_SQUARES) {
      if (board.get(sq)) continue;
      for (const piece of uniquePocketPieces) {
        if (piece === 'p' && (sq[1] === '1' || sq[1] === '8')) continue;
        const dropNotation = `${piece.toUpperCase()}@${sq}`;
        const dropAttempt = applyCrazyhouseDropToChess(board, dropNotation, pockets);
        if (!dropAttempt) continue;
        // Disallow drops that leave the mover's own king in check
        const selfCheckParts = dropAttempt.chess.fen().split(' ');
        selfCheckParts[1] = side;
        try {
          if (loadChessLenient(selfCheckParts.join(' ')).inCheck()) {
            continue;
          }
        } catch {
          // ignore if custom board lacks king
        }
        if (depth === 1) {
          nodes += 1;
        } else {
          nodes += perftCrazyhouse(dropAttempt.chess, dropAttempt.pockets, depth - 1);
        }
      }
    }
  }

  return nodes;
}

/**
 * Deterministic custom variant `perft` over `customVariantEngine` rules
 * (`chaturanga`, `miniature_3x3`, `diana_6x6`, `checkers`, custom grids).
 */
export function perftCustomVariant(state: CustomGameState, depth: number): number {
  if (depth <= 0) return 1;
  if (state.winner) return 0;

  const legal = getAllLegalMoves(state);
  if (depth === 1) return legal.length;

  let nodes = 0;
  for (const mv of legal) {
    const next = executeCustomMove(state, mv);
    nodes += perftCustomVariant(next, depth - 1);
  }
  return nodes;
}

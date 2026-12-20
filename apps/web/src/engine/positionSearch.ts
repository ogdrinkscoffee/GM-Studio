import { Chess } from 'chess.js';
import { GameHistoryItem } from '../types/chess';

export interface PositionSearchHit {
  game: GameHistoryItem;
  /** 1-based ply where the position first occurs. */
  ply: number;
  fen: string;
}

/** Piece-placement key of a FEN (fields 1–4: board, turn, castling, en passant). */
export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

/**
 * Accept a full FEN, or a bare piece placement (e.g. "8/8/8/8/8/8/8/8") and pad it
 * with the default turn/castling/en-passant fields.
 */
export function normalizePositionQuery(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const candidate = text.split(/\s+/).length === 1 ? `${text} w - -` : text;
  try {
    const board = new Chess(candidate, { skipValidation: true });
    return board.fen();
  } catch {
    return null;
  }
}

function replayGame(game: GameHistoryItem): { board: Chess; moves: { from: string; to: string; promotion?: string; san: string }[] } | null {
  let board: Chess;
  try {
    board = game.startFen ? new Chess(game.startFen, { skipValidation: true }) : new Chess();
  } catch {
    return null;
  }
  const moves: { from: string; to: string; promotion?: string; san: string }[] = game.analyzedMoves?.length
    ? game.analyzedMoves.map(m => ({ from: m.from, to: m.to, promotion: m.promotion, san: m.san }))
    : [];
  if (moves.length === 0 && game.pgn) {
    const parser = new Chess();
    try {
      parser.loadPgn(game.pgn);
      const history = parser.history({ verbose: true });
      return {
        board,
        moves: history.map(m => ({ from: m.from, to: m.to, promotion: m.promotion, san: m.san }))
      };
    } catch {
      return null;
    }
  }
  return { board, moves };
}

/** Search every saved game for a position (piece placement, side to move, castling, en passant). */
export function findGamesWithPosition(games: GameHistoryItem[], rawQuery: string): PositionSearchHit[] {
  const normalized = normalizePositionQuery(rawQuery);
  if (!normalized) return [];
  const target = positionKey(normalized);
  const hits: PositionSearchHit[] = [];

  for (const game of games) {
    const replay = replayGame(game);
    if (!replay) continue;
    const { board, moves } = replay;
    if (positionKey(board.fen()) === target) {
      hits.push({ game, ply: 0, fen: board.fen() });
      continue;
    }
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      try {
        board.move({ from: m.from, to: m.to, promotion: m.promotion });
      } catch {
        try {
          board.move(m.san);
        } catch {
          break;
        }
      }
      if (positionKey(board.fen()) === target) {
        hits.push({ game, ply: i + 1, fen: board.fen() });
        break;
      }
    }
  }

  return hits;
}

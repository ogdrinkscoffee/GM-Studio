import { ChessRulesAdapter } from '../rules/chessRulesAdapter';
import { SubsystemStore, studioSubsystemStore } from '../types/subsystem';

/**
 * Clean-room Pre-Indexed Lichess Puzzle DB Adapter.
 *
 * - Targets a pre-indexed SQLite DB derived from lichess_db_puzzle.csv.zst (~6.2M puzzles).
 * - NEVER decompresses/indexes raw .csv.zst on first app launch.
 * - Strictly enforces the Lichess format invariant:
 *   FEN is the position BEFORE the opponent move -> apply Moves[0] first!
 *   Player solutions start at Moves[1] (odd indices).
 *   On mate-in-1 (final move checkmate), ANY legal checkmate is accepted!
 * - Separates full 6.2M SQLite READY state from explicit starter_bank_legacy fallback notice.
 */

export const PUZZLE_DB_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS puzzles (
  id TEXT PRIMARY KEY,
  fen TEXT NOT NULL,
  moves TEXT NOT NULL,
  rating INTEGER NOT NULL,
  rating_deviation INTEGER NOT NULL,
  popularity INTEGER NOT NULL,
  nb_plays INTEGER NOT NULL,
  themes TEXT NOT NULL,
  game_url TEXT
);
CREATE INDEX IF NOT EXISTS idx_puzzles_rating ON puzzles(rating);
CREATE INDEX IF NOT EXISTS idx_puzzles_popularity ON puzzles(popularity DESC);

CREATE TABLE IF NOT EXISTS puzzle_themes (
  theme TEXT NOT NULL,
  puzzle_id TEXT NOT NULL,
  rating INTEGER NOT NULL,
  PRIMARY KEY (theme, rating, puzzle_id)
);

CREATE TABLE IF NOT EXISTS puzzle_progress (
  puzzle_id TEXT PRIMARY KEY,
  reps INTEGER NOT NULL DEFAULT 0,
  interval_days INTEGER NOT NULL DEFAULT 0,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  due_at INTEGER NOT NULL,
  last_solved INTEGER
);
CREATE INDEX IF NOT EXISTS idx_puzzle_progress_due ON puzzle_progress(due_at);
`.trim();

export interface RawLichessPuzzleRow {
  id: string;
  fen: string;
  moves: string; // space-separated UCI moves starting with opponent setup move Moves[0]
  rating: number;
  ratingDeviation: number;
  popularity: number;
  themes: string[];
}

export interface PreparedLichessPuzzle {
  id: string;
  rawFen: string;
  opponentMoveUci: string;
  opponentMoveSan: string;
  startFen: string;
  expectedMovesUci: string[]; // starts at Moves[1]
  rating: number;
  themes: string[];
  isMateInOne: boolean;
}

/**
 * Enforce the Lichess Moves[0] offset invariant before showing a puzzle to the user.
 */
export function prepareLichessPuzzle(row: RawLichessPuzzleRow): PreparedLichessPuzzle {
  const moveTokens = row.moves.trim().split(/\s+/).filter(Boolean);
  if (moveTokens.length < 2) {
    throw new Error(`Puzzle "${row.id}" must have at least 2 moves (Moves[0] opponent + Moves[1] answer).`);
  }

  const rules = new ChessRulesAdapter(row.fen);
  const setupRes = rules.applyMoveUci(moveTokens[0]);
  if (!setupRes.ok || !setupRes.san || !setupRes.fen) {
    throw new Error(`Puzzle "${row.id}" has illegal Moves[0] "${moveTokens[0]}": ${setupRes.reason}`);
  }

  const expectedMovesUci = moveTokens.slice(1).map(m => m.toLowerCase());
  const isMateInOne =
    expectedMovesUci.length === 1 ||
    row.themes.some(t => t.toLowerCase() === 'matein1');

  return {
    id: row.id,
    rawFen: row.fen,
    opponentMoveUci: moveTokens[0].toLowerCase(),
    opponentMoveSan: setupRes.san,
    startFen: setupRes.fen,
    expectedMovesUci,
    rating: row.rating,
    themes: row.themes,
    isMateInOne
  };
}

export interface PuzzleGradeResult {
  correct: boolean;
  reason: 'exact_solution' | 'alternate_checkmate' | 'illegal_move' | 'wrong_move';
  autoOpponentReplyUci?: string;
  completed: boolean;
}

/**
 * Grade a player's UCI move at stepIndex (0 = first player move, i.e. Moves[1]).
 * Accepts ANY legal checkmate when on a mate-in-1 final move!
 */
export function gradePuzzleMove(
  puzzle: PreparedLichessPuzzle,
  currentFen: string,
  playerUci: string,
  playerStepIndex: number
): PuzzleGradeResult {
  const rules = new ChessRulesAdapter(currentFen);
  const clean = playerUci.trim().toLowerCase();
  const moveRes = rules.applyMoveUci(clean);
  if (!moveRes.ok) {
    return { correct: false, reason: 'illegal_move', completed: false };
  }

  const moveIdx = playerStepIndex * 2;
  const expected = puzzle.expectedMovesUci[moveIdx];
  const isFinalPlayerMove = moveIdx >= puzzle.expectedMovesUci.length - 1;

  if (clean === expected) {
    const autoOpponentReplyUci = !isFinalPlayerMove ? puzzle.expectedMovesUci[moveIdx + 1] : undefined;
    return {
      correct: true,
      reason: 'exact_solution',
      autoOpponentReplyUci,
      completed: isFinalPlayerMove
    };
  }

  // Lichess invariant: any legal checkmate passes on mate-in-1 / final mating ply.
  if (isFinalPlayerMove && moveRes.isCheckmate) {
    return {
      correct: true,
      reason: 'alternate_checkmate',
      completed: true
    };
  }

  return { correct: false, reason: 'wrong_move', completed: false };
}

export interface SpacedRepetitionState {
  puzzleId: string;
  reps: number;
  intervalDays: number;
  easeFactor: number;
  dueAt: number;
}

/**
 * SM-2-inspired spaced repetition schedule update for solved/failed puzzles.
 */
export function advanceSpacedRepetition(
  prev: SpacedRepetitionState | null,
  puzzleId: string,
  solvedCleanly: boolean,
  nowMs = Date.now()
): SpacedRepetitionState {
  const dayMs = 86_400_000;
  const baseEase = prev?.easeFactor ?? 2.5;
  if (!solvedCleanly) {
    return {
      puzzleId,
      reps: 0,
      intervalDays: 1,
      easeFactor: Math.max(1.3, Number((baseEase - 0.2).toFixed(2))),
      dueAt: nowMs + dayMs
    };
  }
  const reps = (prev?.reps ?? 0) + 1;
  const intervalDays =
    reps === 1
      ? 1
      : reps === 2
      ? 3
      : Math.max(4, Math.round((prev?.intervalDays ?? 3) * baseEase));
  const easeFactor = Math.min(3.2, Number((baseEase + 0.08).toFixed(2)));
  return {
    puzzleId,
    reps,
    intervalDays,
    easeFactor,
    dueAt: nowMs + intervalDays * dayMs
  };
}

export interface PuzzleQueryFilter {
  minRating?: number;
  maxRating?: number;
  theme?: string;
  limit?: number;
}

export interface PuzzleSqliteDriver {
  readonly totalPuzzles: number;
  query(filter: PuzzleQueryFilter): Promise<RawLichessPuzzleRow[]>;
  close(): void;
}

export class PuzzleDbAdapter {
  private readonly store: SubsystemStore;
  private driver: PuzzleSqliteDriver | null;

  constructor(options: {
    store?: SubsystemStore;
    driver?: PuzzleSqliteDriver | null;
  } = {}) {
    this.store = options.store ?? studioSubsystemStore;
    this.driver = options.driver ?? null;
  }

  init(): void {
    if (!this.driver) {
      this.store.update('puzzleDb', {
        state: 'DEGRADED',
        mode: 'starter_bank_legacy (1,620)',
        reason: 'Full 6.2M pre-indexed Lichess SQLite DB is not staged locally; legacy 1,620 starter bank remains clearly labeled.',
        error: {
          code: 'FULL_PUZZLE_DB_MISSING',
          message: 'lichess_puzzles.sqlite not found in staged assets.',
          retryable: true,
          hint: 'Run scripts/build-lichess-puzzle-db.py after downloading lichess_db_puzzle.csv.zst.'
        },
        meta: { bundledStarterCount: 1620, schemaDefined: true }
      });
      return;
    }

    const count = this.driver.totalPuzzles;
    this.store.update('puzzleDb', {
      state: count >= 5_000_000 ? 'READY' : 'DEGRADED',
      mode: count >= 5_000_000 ? 'sqlite_full_6m' : `sqlite_subset (${count.toLocaleString()})`,
      reason: `Pre-indexed SQLite puzzle DB ready (${count.toLocaleString()} puzzles).`,
      error: null,
      meta: { totalPuzzles: count, license: 'CC0-1.0' }
    });
  }

  async nextPuzzles(filter: PuzzleQueryFilter): Promise<PreparedLichessPuzzle[]> {
    if (!this.driver) {
      throw new Error('Full pre-indexed SQLite puzzle DB is not staged.');
    }
    const rows = await this.driver.query(filter);
    return rows.map(prepareLichessPuzzle);
  }

  dispose(): void {
    this.driver?.close();
    this.driver = null;
  }
}

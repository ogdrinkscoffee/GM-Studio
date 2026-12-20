import { Chess, Square } from 'chess.js';
import { PieceColor } from '../types/chess';

/**
 * Pure, deterministic Puzzle Mode state machine.
 *
 * Checkpoint semantics:
 *  - `checkpointPly` is the number of verified plies from the initial FEN
 *    (i.e. the index of the next solution ply to play). Player moves are at
 *    even plies (0, 2, 4, ...) and opponent auto-replies at odd plies.
 *  - A wrong player move NEVER decrements `checkpointPly`. The board briefly
 *    shows the attempted move, then snaps back to `checkpointFen`.
 *  - `pendingReplyToken` is a monotonic cancellation token shared by the
 *    opponent auto-reply timer and the wrong-move snapback timer. Any stale
 *    callback carrying an older token is ignored by the reducer.
 */

export type PuzzleSessionStatus =
  | 'setup'
  | 'awaiting_player'
  | 'wrong_move_feedback'
  | 'opponent_replying'
  | 'playing_solution'
  | 'solved'
  | 'failed_revealed';

export interface WrongMoveAttempt {
  from: string;
  to: string;
  uci: string;
  san?: string;
  evalLoss?: number;
}

export interface PuzzleSessionInput {
  puzzleId: string;
  initialFen: string;
  moves: string[];
  playerColor?: PieceColor;
}

export interface PuzzleSessionState {
  puzzleId: string;
  initialFen: string;
  solutionUci: string[];
  solutionSan: string[];
  playerColor: PieceColor;
  /** Verified progress: index of the next solution ply to play (never decremented by a mistake). */
  checkpointPly: number;
  checkpointFen: string;
  currentPly: number;
  currentFen: string;
  status: PuzzleSessionStatus;
  wrongMoveAttempt: WrongMoveAttempt | null;
  mistakesAtCurrentCheckpoint: number;
  totalMistakes: number;
  hintsUsed: number;
  pendingReplyToken: number;
  /** Solutions/tactical hints revealed by the player (used to invalidate streaks/SRS). */
  solutionRevealed: boolean;
  /** In-board animated solution playback. */
  playbackPly: number;
  playbackPlaying: boolean;
  /** Last move actually shown on the board (for highlights / move list). */
  lastMove: { from: string; to: string; san: string; ply: number; isPlayer: boolean } | null;
  lastSolvedBy: 'mainline' | 'alternate_mate' | null;
}

export type PuzzleSessionAction =
  | { type: 'PLAYER_MOVE'; from: string; to: string; promotion?: string; evalLoss?: number }
  | { type: 'OPPONENT_REPLY'; token: number }
  | { type: 'SNAPBACK'; token: number }
  | { type: 'RETRY_CHECKPOINT' }
  | { type: 'RESTART_PUZZLE' }
  | { type: 'HINT' }
  | { type: 'START_SOLUTION' }
  | { type: 'PLAYBACK_TICK' }
  | { type: 'PLAYBACK_PAUSE' }
  | { type: 'PLAYBACK_RESUME' }
  | { type: 'PLAYBACK_STEP'; delta: number }
  | { type: 'PLAYBACK_SEEK'; ply: number }
  | { type: 'PLAYBACK_REPLAY'; fromPly?: number }
  | { type: 'CANCEL_TIMERS' };

export interface ResolvedPuzzleSolution {
  solutionUci: string[];
  solutionSan: string[];
  /** fens[i] is the position after i verified plies. fens[0] === initialFen. */
  fens: string[];
  playerColor: PieceColor;
}

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/i;

function safeChess(fen: string): Chess {
  return new Chess(fen);
}

/** Normalize castling UCI (king-to-rook form) to king-to-target form used by chess.js. */
export function normalizeCastlingUci(uci: string): string {
  const lower = uci.toLowerCase();
  if (lower === 'e1h1') return 'e1g1';
  if (lower === 'e1a1') return 'e1c1';
  if (lower === 'e8h8') return 'e8g8';
  if (lower === 'e8a8') return 'e8c8';
  return lower;
}

/** Normalize SAN for equivalence checks: handles O-O vs 0-0, check/mate and annotation suffixes. */
export function normalizeSanForCompare(san: string | undefined): string {
  if (!san) return '';
  return san
    .trim()
    .replace(/0-0-0/g, 'O-O-O')
    .replace(/0-0/g, 'O-O')
    .replace(/[+#!?]+$/g, '')
    .replace(/\s+/g, '');
}

export function moveToUci(move: { from: string; to: string; promotion?: string }): string {
  return `${move.from.toLowerCase()}${move.to.toLowerCase()}${(move.promotion || '').toLowerCase()}`;
}

/**
 * Replay a puzzle's move list (UCI or SAN) from its FEN and return canonical
 * UCI/SAN plus the FEN after every ply. Never throws for malformed trailing moves:
 * it stops at the last legal move so partially corrupt data cannot crash a session.
 */
export function resolvePuzzleSolution(input: {
  initialFen: string;
  moves: string[];
  playerColor?: PieceColor;
}): ResolvedPuzzleSolution {
  let board: Chess;
  try {
    board = safeChess(input.initialFen);
  } catch {
    board = new Chess();
  }
  const playerColor: PieceColor = input.playerColor ?? board.turn();
  const solutionUci: string[] = [];
  const solutionSan: string[] = [];
  const fens: string[] = [board.fen()];

  for (const raw of input.moves || []) {
    const token = String(raw || '').trim();
    if (!token) continue;
    let played: ReturnType<Chess['move']> | null = null;
    try {
      if (UCI_RE.test(token)) {
        const normalized = normalizeCastlingUci(token);
        const from = normalized.slice(0, 2) as Square;
        const to = normalized.slice(2, 4) as Square;
        const promotion = normalized.length > 4 ? normalized[4] : undefined;
        try {
          played = board.move({ from, to, promotion });
        } catch {
          // Some PGN sources use king-to-rook castling notation (e1h1) while chess.js rejects it.
          const kingSide = /^e[18][hg][18]$/.test(normalized);
          const queenSide = /^e[18][ac][18]$/.test(normalized);
          if (kingSide) played = board.move('O-O');
          else if (queenSide) played = board.move('O-O-O');
        }
      } else {
        played = board.move(token);
      }
    } catch {
      played = null;
    }
    if (!played) break;
    solutionUci.push(moveToUci({ from: played.from, to: played.to, promotion: played.promotion }));
    solutionSan.push(played.san);
    fens.push(board.fen());
  }

  return { solutionUci, solutionSan, fens, playerColor };
}

function isPlayerPly(ply: number): boolean {
  return ply % 2 === 0;
}

export function createPuzzleSession(input: PuzzleSessionInput): PuzzleSessionState {
  const resolved = resolvePuzzleSolution(input);
  const initialFen = resolved.fens[0] || input.initialFen;
  return {
    puzzleId: input.puzzleId,
    initialFen,
    solutionUci: resolved.solutionUci,
    solutionSan: resolved.solutionSan,
    playerColor: resolved.playerColor,
    checkpointPly: 0,
    checkpointFen: initialFen,
    currentPly: 0,
    currentFen: initialFen,
    status: resolved.solutionUci.length === 0 ? 'failed_revealed' : 'awaiting_player',
    wrongMoveAttempt: null,
    mistakesAtCurrentCheckpoint: 0,
    totalMistakes: 0,
    hintsUsed: 0,
    pendingReplyToken: 0,
    solutionRevealed: false,
    playbackPly: 0,
    playbackPlaying: false,
    lastMove: null,
    lastSolvedBy: null
  };
}

/** Rebuild FEN at an arbitrary verified ply. */
export function fenAtPly(state: Pick<PuzzleSessionState, 'initialFen' | 'solutionUci'>, ply: number): string {
  const clamped = Math.max(0, Math.min(state.solutionUci.length, ply));
  if (clamped === 0) return state.initialFen;
  try {
    const board = safeChess(state.initialFen);
    for (let i = 0; i < clamped; i++) {
      const uci = state.solutionUci[i];
      const played = board.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length > 4 ? uci[4] : undefined
      });
      if (!played) break;
    }
    return board.fen();
  } catch {
    return state.initialFen;
  }
}

/** The player's next expected solution move (or null if the player is not to move / solved). */
export function getExpectedPlayerMove(
  state: Pick<PuzzleSessionState, 'solutionUci' | 'checkpointPly' | 'solutionSan' | 'status'>
): { uci: string; san: string; ply: number } | null {
  if (state.status !== 'awaiting_player' && state.status !== 'wrong_move_feedback') return null;
  if (!isPlayerPly(state.checkpointPly)) return null;
  const uci = state.solutionUci[state.checkpointPly];
  if (!uci) return null;
  return { uci, san: state.solutionSan[state.checkpointPly] || uci, ply: state.checkpointPly };
}

/** Remaining solution moves starting at checkpointPly. */
export function getRemainingSolutionUci(state: Pick<PuzzleSessionState, 'solutionUci' | 'checkpointPly'>): string[] {
  return state.solutionUci.slice(state.checkpointPly);
}

export function isFirstTryClean(state: PuzzleSessionState): boolean {
  return (
    state.status === 'solved' &&
    state.totalMistakes === 0 &&
    state.hintsUsed === 0 &&
    !state.solutionRevealed
  );
}

/** True when the board should ignore user input (opponent replying, solution playback, terminal states). */
export function isBoardLocked(state: PuzzleSessionState): boolean {
  return (
    state.status === 'setup' ||
    state.status === 'opponent_replying' ||
    state.status === 'playing_solution' ||
    state.status === 'solved' ||
    state.status === 'failed_revealed'
  );
}

function applyUciToFen(fen: string, uci: string): { fen: string; san: string; from: string; to: string } | null {
  try {
    const board = safeChess(fen);
    const normalized = normalizeCastlingUci(uci);
    const played = board.move({
      from: normalized.slice(0, 2) as Square,
      to: normalized.slice(2, 4) as Square,
      promotion: normalized.length > 4 ? normalized[4] : undefined
    });
    if (!played) return null;
    return { fen: board.fen(), san: played.san, from: played.from, to: played.to };
  } catch {
    return null;
  }
}

function snapToCheckpoint(state: PuzzleSessionState): PuzzleSessionState {
  return {
    ...state,
    currentPly: state.checkpointPly,
    currentFen: state.checkpointFen,
    status: state.status === 'failed_revealed' ? 'failed_revealed' : 'awaiting_player',
    wrongMoveAttempt: null
  };
}

export function puzzleSessionReducer(
  state: PuzzleSessionState,
  action: PuzzleSessionAction
): PuzzleSessionState {
  switch (action.type) {
    case 'CANCEL_TIMERS':
      return { ...state, pendingReplyToken: state.pendingReplyToken + 1 };

    case 'RETRY_CHECKPOINT':
      return {
        ...state,
        pendingReplyToken: state.pendingReplyToken + 1,
        currentPly: state.checkpointPly,
        currentFen: state.checkpointFen,
        status: 'awaiting_player',
        wrongMoveAttempt: null,
        playbackPlaying: false
      };

    case 'RESTART_PUZZLE':
      return {
        ...state,
        pendingReplyToken: state.pendingReplyToken + 1,
        checkpointPly: 0,
        checkpointFen: state.initialFen,
        currentPly: 0,
        currentFen: state.initialFen,
        status: state.solutionUci.length === 0 ? 'failed_revealed' : 'awaiting_player',
        wrongMoveAttempt: null,
        mistakesAtCurrentCheckpoint: 0,
        totalMistakes: 0,
        hintsUsed: 0,
        solutionRevealed: false,
        playbackPly: 0,
        playbackPlaying: false,
        lastMove: null,
        lastSolvedBy: null
      };

    case 'HINT': {
      if (state.status !== 'awaiting_player' && state.status !== 'wrong_move_feedback') return state;
      return {
        ...state,
        hintsUsed: Math.min(2, state.hintsUsed + 1),
        pendingReplyToken: state.pendingReplyToken + 1,
        ...(state.status === 'wrong_move_feedback'
          ? {
              currentPly: state.checkpointPly,
              currentFen: state.checkpointFen,
              status: 'awaiting_player' as const,
              wrongMoveAttempt: null
            }
          : {})
      };
    }

    case 'PLAYER_MOVE': {
      if (state.status !== 'awaiting_player') return state;
      const expected = getExpectedPlayerMove(state);
      if (!expected) return state;

      let board: Chess = new Chess();
      let played: ReturnType<Chess['move']> | null = null;
      try {
        board = safeChess(state.currentFen);
        played = board.move({
          from: action.from as Square,
          to: action.to as Square,
          promotion: action.promotion
        });
      } catch {
        played = null;
      }
      if (!played) return state;

      const playedUci = moveToUci({ from: played.from, to: played.to, promotion: played.promotion });
      const playedSan = played.san;
      const expectedUci = normalizeCastlingUci(state.solutionUci[state.checkpointPly] || '');
      const expectedSan = state.solutionSan[state.checkpointPly] || '';
      const matchesUci = playedUci === expectedUci;
      const matchesSan =
        normalizeSanForCompare(playedSan) !== '' &&
        normalizeSanForCompare(playedSan) === normalizeSanForCompare(expectedSan);

      // Alternate forced checkmate on the board is always accepted as a valid tactical solve.
      const isMate = board.isCheckmate();
      const nextPly = state.checkpointPly + 1;
      const isEndOfLine = nextPly >= state.solutionUci.length;

      if (matchesUci || matchesSan || isMate) {
        const solvedBy: 'mainline' | 'alternate_mate' | null = isMate
          ? matchesUci || matchesSan
            ? 'mainline'
            : 'alternate_mate'
          : null;
        const lastMove = {
          from: played.from,
          to: played.to,
          san: playedSan,
          ply: state.checkpointPly,
          isPlayer: true
        };
        const afterFen = board.fen();

        if (isMate || isEndOfLine) {
          const finalPly = Math.max(nextPly, isEndOfLine ? state.solutionUci.length : nextPly);
          return {
            ...state,
            checkpointPly: isEndOfLine ? state.solutionUci.length : nextPly,
            checkpointFen: afterFen,
            currentPly: isEndOfLine ? state.solutionUci.length : nextPly,
            currentFen: afterFen,
            status: 'solved',
            wrongMoveAttempt: null,
            pendingReplyToken: state.pendingReplyToken + 1,
            lastMove,
            lastSolvedBy: solvedBy
          };
        }

        // Correct player move: advance checkpoint immediately and wait for the opponent reply.
        return {
          ...state,
          checkpointPly: nextPly,
          checkpointFen: afterFen,
          currentPly: nextPly,
          currentFen: afterFen,
          status: 'opponent_replying',
          wrongMoveAttempt: null,
          pendingReplyToken: state.pendingReplyToken + 1,
          lastMove
        };
      }

      // Wrong move: show the attempted move briefly, never reset checkpointPly.
      return {
        ...state,
        status: 'wrong_move_feedback',
        wrongMoveAttempt: {
          from: played.from,
          to: played.to,
          uci: playedUci,
          san: playedSan,
          evalLoss: action.evalLoss
        },
        currentFen: board.fen(),
        mistakesAtCurrentCheckpoint: state.mistakesAtCurrentCheckpoint + 1,
        totalMistakes: state.totalMistakes + 1,
        pendingReplyToken: state.pendingReplyToken + 1,
        lastMove: {
          from: played.from,
          to: played.to,
          san: playedSan,
          ply: state.checkpointPly,
          isPlayer: true
        }
      };
    }

    case 'OPPONENT_REPLY': {
      if (state.status !== 'opponent_replying') return state;
      if (action.token !== state.pendingReplyToken) return state; // stale timer
      const replyUci = state.solutionUci[state.checkpointPly];
      if (!replyUci) return state;
      const applied = applyUciToFen(state.currentFen, replyUci);
      if (!applied) {
        return {
          ...state,
          status: 'awaiting_player',
          pendingReplyToken: state.pendingReplyToken + 1
        };
      }
      const nextPly = state.checkpointPly + 1;
      const done = nextPly >= state.solutionUci.length;
      return {
        ...state,
        checkpointPly: nextPly,
        checkpointFen: applied.fen,
        currentPly: nextPly,
        currentFen: applied.fen,
        status: done ? 'solved' : 'awaiting_player',
        wrongMoveAttempt: null,
        pendingReplyToken: state.pendingReplyToken + 1,
        lastMove: {
          from: applied.from,
          to: applied.to,
          san: applied.san,
          ply: state.checkpointPly,
          isPlayer: false
        },
        lastSolvedBy: done ? 'mainline' : state.lastSolvedBy
      };
    }

    case 'SNAPBACK': {
      if (state.status !== 'wrong_move_feedback') return state;
      if (action.token !== state.pendingReplyToken) return state; // stale snapback timer
      return snapToCheckpoint(state);
    }

    case 'START_SOLUTION': {
      const base = snapToCheckpoint(state);
      const startPly = base.checkpointPly;
      return {
        ...base,
        status: 'playing_solution',
        solutionRevealed: true,
        pendingReplyToken: state.pendingReplyToken + 1,
        playbackPly: startPly,
        playbackPlaying: true,
        currentPly: startPly,
        currentFen: base.checkpointFen,
        wrongMoveAttempt: null
      };
    }

    case 'PLAYBACK_TICK': {
      if (state.status !== 'playing_solution' || !state.playbackPlaying) return state;
      const total = state.solutionUci.length;
      if (state.playbackPly >= total) {
        return { ...state, status: 'failed_revealed', playbackPlaying: false };
      }
      const nextPly = state.playbackPly + 1;
      const uci = state.solutionUci[nextPly - 1];
      const applied = applyUciToFen(state.currentFen, uci);
      const fen = applied ? applied.fen : fenAtPly(state, nextPly);
      const reachedEnd = nextPly >= total;
      return {
        ...state,
        playbackPly: nextPly,
        currentPly: nextPly,
        currentFen: fen,
        status: reachedEnd ? 'failed_revealed' : 'playing_solution',
        playbackPlaying: !reachedEnd,
        lastMove: applied
          ? {
              from: applied.from,
              to: applied.to,
              san: applied.san,
              ply: nextPly - 1,
              isPlayer: isPlayerPly(nextPly - 1)
            }
          : state.lastMove
      };
    }

    case 'PLAYBACK_PAUSE':
      if (state.status !== 'playing_solution') return state;
      return { ...state, playbackPlaying: false };

    case 'PLAYBACK_RESUME':
      if (state.status !== 'playing_solution') return state;
      return { ...state, playbackPlaying: true };

    case 'PLAYBACK_STEP': {
      if (state.status !== 'playing_solution' && state.status !== 'failed_revealed') return state;
      const target = Math.max(0, Math.min(state.solutionUci.length, state.playbackPly + action.delta));
      return applyPlaybackSeek(state, target, false);
    }

    case 'PLAYBACK_SEEK': {
      if (state.status !== 'playing_solution' && state.status !== 'failed_revealed') return state;
      const target = Math.max(0, Math.min(state.solutionUci.length, action.ply));
      return applyPlaybackSeek(state, target, false);
    }

    case 'PLAYBACK_REPLAY': {
      if (state.status !== 'playing_solution' && state.status !== 'failed_revealed') return state;
      const total = state.solutionUci.length;
      const requested = action.fromPly ?? state.checkpointPly;
      const fromPly = Math.max(0, Math.min(total, requested));
      return {
        ...state,
        status: 'playing_solution',
        solutionRevealed: true,
        pendingReplyToken: state.pendingReplyToken + 1,
        playbackPly: fromPly,
        playbackPlaying: fromPly < total,
        currentPly: fromPly,
        currentFen: fenAtPly(state, fromPly),
        lastMove: null
      };
    }
  }
}

function applyPlaybackSeek(
  state: PuzzleSessionState,
  targetPly: number,
  playing: boolean
): PuzzleSessionState {
  const total = state.solutionUci.length;
  const reachedEnd = targetPly >= total;
  const fen = fenAtPly(state, targetPly);
  let lastMove = state.lastMove;
  if (targetPly > 0) {
    const prevFen = fenAtPly(state, targetPly - 1);
    const applied = applyUciToFen(prevFen, state.solutionUci[targetPly - 1]);
    if (applied) {
      lastMove = {
        from: applied.from,
        to: applied.to,
        san: applied.san,
        ply: targetPly - 1,
        isPlayer: isPlayerPly(targetPly - 1)
      };
    }
  } else {
    lastMove = null;
  }
  return {
    ...state,
    playbackPly: targetPly,
    playbackPlaying: playing && !reachedEnd && state.playbackPlaying,
    currentPly: targetPly,
    currentFen: fen,
    status: reachedEnd ? 'failed_revealed' : 'playing_solution',
    lastMove
  };
}

/** Current hint level: 0 none, 1 piece pulse, 2 piece pulse + arrow. */
export function getHintLevel(state: PuzzleSessionState): 0 | 1 | 2 {
  if (state.hintsUsed <= 0) return 0;
  return state.hintsUsed === 1 ? 1 : 2;
}

/** The move currently highlighted on the board (for arrows, badges and move-list highlighting). */
export function getDisplayedMove(
  state: PuzzleSessionState
): { from: string; to: string; san: string; ply: number; type: 'wrong' | 'played' | 'playback' } | null {
  if (state.status === 'wrong_move_feedback' && state.wrongMoveAttempt) {
    return {
      from: state.wrongMoveAttempt.from,
      to: state.wrongMoveAttempt.to,
      san: state.wrongMoveAttempt.san || state.wrongMoveAttempt.uci,
      ply: state.checkpointPly,
      type: 'wrong'
    };
  }
  if ((state.status === 'playing_solution' || state.status === 'failed_revealed') && state.lastMove) {
    return { ...state.lastMove, type: 'playback' };
  }
  if (state.lastMove) return { ...state.lastMove, type: 'played' };
  return null;
}

/** Expose a FEN at any ply from the initial position (for "Analyze in Analysis Board"). */
export function getInitialAnalysisFen(state: PuzzleSessionState): string {
  return state.initialFen;
}

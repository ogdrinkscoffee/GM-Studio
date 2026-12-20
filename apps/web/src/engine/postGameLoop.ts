import { Chess, Square } from 'chess.js';
import { GameHistoryItem, MoveAnalysis, PieceColor } from '../types/chess';
import {
  OPENING_REPERTOIRE,
  OpeningDeviationEvaluation,
  RepertoireLine,
  evaluateOpeningDeviation
} from './openingRepertoire';
import { BlunderDrill, extractBlunderDrills } from './blunderBuster';
import { positionKey } from './positionSearch';

/* -------------------------------------------------------------------------- */
/* 1. Repertoire Deviation Detection (Game Review -> Opening Trainer)          */
/* -------------------------------------------------------------------------- */

export interface RepertoireDeviationReport {
  lineId: string;
  lineName: string;
  eco: string;
  side: PieceColor;
  isCustom: boolean;
  /** 0-based ply index in the game's move list where the player left the line. */
  deviationPly: number;
  moveNumber: number;
  prefixMatchedPlies: number;
  playedSan: string;
  expectedSan: string;
  evaluation: OpeningDeviationEvaluation;
}

function extractStandardSans(game: GameHistoryItem): string[] {
  if (game.analyzedMoves && game.analyzedMoves.length > 0) {
    return game.analyzedMoves.map(m => m.san);
  }
  if (!game.pgn) return [];
  try {
    const parser = new Chess();
    parser.loadPgn(game.pgn);
    return parser.history();
  } catch {
    return [];
  }
}

/**
 * Normalizes SAN strings slightly for repertoire matching (castling zeros and check/mate glyphs).
 */
function normalizeSanToken(san: string): string {
  return san
    .trim()
    .replace(/0-0-0/g, 'O-O-O')
    .replace(/0-0/g, 'O-O')
    .replace(/[+#!?]+$/g, '');
}

/**
 * Finds the best-matching built-in or custom opening repertoire line for the player's
 * side and flags the exact ply where the player first deviated from it.
 */
export function findRepertoireDeviation(
  game: GameHistoryItem,
  customLines: RepertoireLine[] = []
): RepertoireDeviationReport | null {
  if (game.variant !== 'standard' || game.startCustomConfig) return null;
  if (game.startFen && !game.startFen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')) {
    return null;
  }

  const gameSans = extractStandardSans(game);
  if (gameSans.length < 3) return null;

  const side = game.playerColor;
  // Prefer user custom lines over built-ins when prefix depth ties.
  const candidates: RepertoireLine[] = [
    ...customLines.filter(l => l.side === side),
    ...OPENING_REPERTOIRE.filter(l => l.side === side)
  ];

  let best: {
    line: RepertoireLine;
    prefixLen: number;
    deviationPly: number;
  } | null = null;

  for (const line of candidates) {
    if (line.moves.length < 3) continue;
    const maxCheck = Math.min(gameSans.length, line.moves.length);
    let prefixLen = 0;
    while (
      prefixLen < maxCheck &&
      normalizeSanToken(gameSans[prefixLen]) === normalizeSanToken(line.moves[prefixLen])
    ) {
      prefixLen += 1;
    }

    // Require at least 2 shared plies (1 full move pair) and an actual deviation inside the line
    if (prefixLen < 2 || prefixLen >= line.moves.length || prefixLen >= gameSans.length) {
      continue;
    }

    // Only flag when it was the PLAYER's turn to move at the deviation ply
    const plySide: PieceColor = prefixLen % 2 === 0 ? 'w' : 'b';
    if (plySide !== side) continue;

    if (
      !best ||
      prefixLen > best.prefixLen ||
      (prefixLen === best.prefixLen && line.isCustom && !best.line.isCustom)
    ) {
      best = { line, prefixLen, deviationPly: prefixLen };
    }
  }

  if (!best) return null;

  const moveMeta: MoveAnalysis | undefined = game.analyzedMoves?.[best.deviationPly];
  const playedSan = gameSans[best.deviationPly];
  const expectedSan = best.line.moves[best.deviationPly];
  const historySans = gameSans.slice(0, best.deviationPly);

  const evalBefore = moveMeta?.evalBefore ?? 0;
  const evalAfter = moveMeta?.evalAfter ?? evalBefore;

  const evaluation = evaluateOpeningDeviation({
    historySans,
    playedSan,
    expectedSan,
    moverColor: side,
    evalBeforeWhiteCp: evalBefore,
    evalAfterWhiteCp: evalAfter,
    bestReplySan: moveMeta?.bestMoveSan
  });

  return {
    lineId: best.line.id,
    lineName: best.line.name,
    eco: best.line.eco,
    side,
    isCustom: Boolean(best.line.isCustom),
    deviationPly: best.deviationPly,
    moveNumber: Math.floor(best.deviationPly / 2) + 1,
    prefixMatchedPlies: best.prefixLen,
    playedSan,
    expectedSan,
    evaluation
  };
}

/* -------------------------------------------------------------------------- */
/* 2. Personal Opening Explorer (My Games W/L/D in Analysis Board)            */
/* -------------------------------------------------------------------------- */

export interface PersonalExplorerMoveStat {
  san: string;
  uci: string;
  totalGames: number;
  wins: number;
  draws: number;
  losses: number;
  winPct: number;
  drawPct: number;
  lossPct: number;
  averageOpponentElo: number | null;
  lastPlayedDate: string;
}

export interface PersonalExplorerResult {
  totalGames: number;
  wins: number;
  draws: number;
  losses: number;
  moves: PersonalExplorerMoveStat[];
}

function outcomeForPlayer(
  result: GameHistoryItem['result'],
  playerColor: PieceColor
): 'win' | 'draw' | 'loss' | null {
  if (result === '1/2-1/2') return 'draw';
  if (result === '1-0') return playerColor === 'w' ? 'win' : 'loss';
  if (result === '0-1') return playerColor === 'b' ? 'win' : 'loss';
  return null;
}

function replayMovesForExplorer(
  game: GameHistoryItem
): { start: Chess; moves: { from: string; to: string; promotion?: string; san: string }[] } | null {
  if (game.variant !== 'standard' || game.startCustomConfig) return null;
  let start: Chess;
  try {
    start = game.startFen ? new Chess(game.startFen, { skipValidation: true }) : new Chess();
  } catch {
    return null;
  }

  if (game.analyzedMoves && game.analyzedMoves.length > 0) {
    return {
      start,
      moves: game.analyzedMoves.map(m => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        san: m.san
      }))
    };
  }

  if (!game.pgn) return null;
  try {
    const parser = new Chess();
    parser.loadPgn(game.pgn);
    const history = parser.history({ verbose: true });
    return {
      start,
      moves: history.map(m => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        san: m.san
      }))
    };
  } catch {
    return null;
  }
}

/**
 * Aggregates exact position-key (transposition-aware) W/L/D statistics from the
 * player's saved standard chess games, from the player's own perspective.
 */
export function buildPersonalOpeningExplorer(
  matches: GameHistoryItem[],
  currentFen: string
): PersonalExplorerResult {
  const targetKey = positionKey(currentFen);
  let totalGames = 0;
  let totalWins = 0;
  let totalDraws = 0;
  let totalLosses = 0;

  const byMove = new Map<
    string,
    {
      san: string;
      uci: string;
      total: number;
      wins: number;
      draws: number;
      losses: number;
      eloSum: number;
      eloCount: number;
      lastDate: string;
    }
  >();

  for (const game of matches) {
    const outcome = outcomeForPlayer(game.result, game.playerColor);
    if (!outcome) continue;

    const replay = replayMovesForExplorer(game);
    if (!replay) continue;

    const { start: board, moves } = replay;
    for (let i = 0; i < moves.length; i++) {
      if (positionKey(board.fen()) === targetKey) {
        const next = moves[i];
        let san = next.san;
        let uci = `${next.from}${next.to}${next.promotion ?? ''}`;
        try {
          const probe = new Chess(board.fen());
          const applied = probe.move({
            from: next.from as Square,
            to: next.to as Square,
            promotion: next.promotion
          });
          san = applied.san;
          uci = `${applied.from}${applied.to}${applied.promotion ?? ''}`;
        } catch {
          try {
            const probe = new Chess(board.fen());
            const applied = probe.move(next.san);
            san = applied.san;
            uci = `${applied.from}${applied.to}${applied.promotion ?? ''}`;
          } catch {
            break;
          }
        }

        totalGames += 1;
        if (outcome === 'win') totalWins += 1;
        else if (outcome === 'draw') totalDraws += 1;
        else totalLosses += 1;

        const existing = byMove.get(san) ?? {
          san,
          uci,
          total: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          eloSum: 0,
          eloCount: 0,
          lastDate: ''
        };

        existing.total += 1;
        if (outcome === 'win') existing.wins += 1;
        else if (outcome === 'draw') existing.draws += 1;
        else existing.losses += 1;

        if (typeof game.opponentElo === 'number' && Number.isFinite(game.opponentElo) && game.opponentElo > 0) {
          existing.eloSum += game.opponentElo;
          existing.eloCount += 1;
        }
        if (!existing.lastDate || game.date > existing.lastDate) {
          existing.lastDate = game.date;
        }

        byMove.set(san, existing);
        // Count each game at most once per position key
        break;
      }

      const m = moves[i];
      try {
        board.move({ from: m.from as Square, to: m.to as Square, promotion: m.promotion });
      } catch {
        try {
          board.move(m.san);
        } catch {
          break;
        }
      }
    }
  }

  const moves: PersonalExplorerMoveStat[] = [...byMove.values()]
    .map(entry => {
      const winPct = Math.round((entry.wins / entry.total) * 100);
      const drawPct = Math.round((entry.draws / entry.total) * 100);
      const lossPct = Math.max(0, 100 - winPct - drawPct);
      return {
        san: entry.san,
        uci: entry.uci,
        totalGames: entry.total,
        wins: entry.wins,
        draws: entry.draws,
        losses: entry.losses,
        winPct,
        drawPct,
        lossPct,
        averageOpponentElo: entry.eloCount > 0 ? Math.round(entry.eloSum / entry.eloCount) : null,
        lastPlayedDate: entry.lastDate
      };
    })
    .sort((a, b) => {
      if (b.totalGames !== a.totalGames) return b.totalGames - a.totalGames;
      return b.winPct - a.winPct;
    });

  return {
    totalGames,
    wins: totalWins,
    draws: totalDraws,
    losses: totalLosses,
    moves
  };
}

/* -------------------------------------------------------------------------- */
/* 3. One-Tap Refutation & Threat Line Playback (Game Review)                 */
/* -------------------------------------------------------------------------- */

export interface RefutationStep {
  plyOffset: number;
  san: string;
  from: Square;
  to: Square;
  promotion?: string;
  fenBefore: string;
  fenAfter: string;
}

const UCI_MOVE_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/i;

/**
 * Resolves a validated step-by-step refutation/threat playback sequence from a
 * starting position (e.g., after a blunder to show the opponent's punishment, or
 * from before the move to show the best continuation).
 */
export function buildRefutationSteps(params: {
  startFen: string;
  uciLine?: string[];
  sanLine?: string[];
  fallbackFrom?: string;
  fallbackTo?: string;
  fallbackSan?: string;
  maxPlies?: number;
}): RefutationStep[] {
  const { startFen, uciLine, sanLine, fallbackFrom, fallbackTo, fallbackSan, maxPlies = 5 } = params;
  let board: Chess;
  try {
    board = new Chess(startFen);
  } catch {
    return [];
  }

  const steps: RefutationStep[] = [];

  if (uciLine && uciLine.length > 0) {
    for (let i = 0; i < Math.min(uciLine.length, maxPlies); i++) {
      const token = uciLine[i].trim().toLowerCase();
      if (!UCI_MOVE_RE.test(token)) break;
      const fenBefore = board.fen();
      try {
        const applied = board.move({
          from: token.slice(0, 2) as Square,
          to: token.slice(2, 4) as Square,
          promotion: token[4] as 'q' | 'r' | 'b' | 'n' | undefined
        });
        steps.push({
          plyOffset: i + 1,
          san: applied.san,
          from: applied.from,
          to: applied.to,
          promotion: applied.promotion,
          fenBefore,
          fenAfter: board.fen()
        });
      } catch {
        break;
      }
    }
    if (steps.length > 0) return steps;
  }

  if (sanLine && sanLine.length > 0) {
    for (let i = 0; i < Math.min(sanLine.length, maxPlies); i++) {
      const token = sanLine[i].trim();
      if (!token) break;
      const fenBefore = board.fen();
      try {
        const applied = board.move(token);
        steps.push({
          plyOffset: i + 1,
          san: applied.san,
          from: applied.from,
          to: applied.to,
          promotion: applied.promotion,
          fenBefore,
          fenAfter: board.fen()
        });
      } catch {
        break;
      }
    }
    if (steps.length > 0) return steps;
  }

  const fenBefore = board.fen();
  try {
    if (fallbackSan) {
      const applied = board.move(fallbackSan);
      return [
        {
          plyOffset: 1,
          san: applied.san,
          from: applied.from,
          to: applied.to,
          promotion: applied.promotion,
          fenBefore,
          fenAfter: board.fen()
        }
      ];
    }
    if (fallbackFrom && fallbackTo) {
      const applied = board.move({
        from: fallbackFrom as Square,
        to: fallbackTo as Square,
        promotion: 'q'
      });
      return [
        {
          plyOffset: 1,
          san: applied.san,
          from: applied.from,
          to: applied.to,
          promotion: applied.promotion,
          fenBefore,
          fenAfter: board.fen()
        }
      ];
    }
  } catch {
    return [];
  }

  return [];
}

/* -------------------------------------------------------------------------- */
/* 4. Unified Daily Review Queue (Failed Puzzles + Reviewed Game Blunders)    */
/* -------------------------------------------------------------------------- */

export type UnifiedQueueFilter = 'all' | 'puzzles' | 'blunders';

export interface UnifiedPuzzleQueueItem {
  kind: 'puzzle';
  id: string;
  puzzleId: string;
  sourceLabel: string;
  urgencyScore: number;
  solved: false;
}

export interface UnifiedBlunderQueueItem {
  kind: 'blunder';
  id: string;
  blunder: BlunderDrill;
  sourceLabel: string;
  urgencyScore: number;
  solved: false;
}

export type UnifiedReviewQueueItem = UnifiedPuzzleQueueItem | UnifiedBlunderQueueItem;

export interface BuildUnifiedReviewQueueResult {
  items: UnifiedReviewQueueItem[];
  puzzleCount: number;
  blunderCount: number;
  totalCount: number;
}

/**
 * Merges missed puzzles and unsolved real game blunders into a single daily queue.
 * Blunders are prioritized by Win% drop, interleaved cleanly with due puzzles.
 */
export function buildUnifiedReviewQueue(params: {
  puzzleQueueIds: string[];
  matches: GameHistoryItem[];
  solvedBlunderIds: Set<string>;
  puzzleLabelResolver?: (puzzleId: string) => string;
}): BuildUnifiedReviewQueueResult {
  const { puzzleQueueIds, matches, solvedBlunderIds, puzzleLabelResolver } = params;

  const seenPuzzleIds = new Set<string>();
  const puzzleItems: UnifiedPuzzleQueueItem[] = [];
  for (let i = 0; i < puzzleQueueIds.length; i++) {
    const pid = puzzleQueueIds[i];
    if (!pid || seenPuzzleIds.has(pid)) continue;
    seenPuzzleIds.add(pid);
    puzzleItems.push({
      kind: 'puzzle',
      id: `puzzle:${pid}`,
      puzzleId: pid,
      sourceLabel: puzzleLabelResolver ? puzzleLabelResolver(pid) : 'Missed Tactic',
      // Slight bonus for earlier queue items
      urgencyScore: 40 - Math.min(i, 20),
      solved: false
    });
  }

  const allBlunders = extractBlunderDrills(matches);
  const blunderItems: UnifiedBlunderQueueItem[] = allBlunders
    .filter(b => !solvedBlunderIds.has(b.id))
    .sort((a, b) => b.winLossPct - a.winLossPct)
    .map(b => ({
      kind: 'blunder',
      id: `blunder:${b.id}`,
      blunder: b,
      sourceLabel: `${b.sourceLabel} · Move ${b.moveNumber}`,
      urgencyScore: Math.min(100, b.winLossPct),
      solved: false
    }));

  // Interleave high-impact blunders with missed puzzles for balanced daily training
  const items: UnifiedReviewQueueItem[] = [];
  const maxLen = Math.max(puzzleItems.length, blunderItems.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < blunderItems.length) items.push(blunderItems[i]);
    if (i < puzzleItems.length) items.push(puzzleItems[i]);
  }

  return {
    items,
    puzzleCount: puzzleItems.length,
    blunderCount: blunderItems.length,
    totalCount: items.length
  };
}

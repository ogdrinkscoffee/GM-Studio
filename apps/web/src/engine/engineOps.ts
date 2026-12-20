import { Chess, Move, Square } from 'chess.js';
import { CustomVariantConfig, MoveAnalysis, VariantId } from '../types/chess';
import {
  BotProfile,
  EngineLine,
  MoveQualityAnalysis,
  analyzeCompletedGame,
  analyzeMoveInPosition,
  analyzeTopLines,
  buildMoveQuality,
  calculateSingleMoveAccuracy,
  classifyAndFormatMove,
  decodeMoveReasons,
  formatEvaluation,
  getAIMove,
  iterativeDeepeningSearch
} from './chessEngine';
import {
  CustomGameState,
  CustomMove,
  CustomMoveQualityResult,
  CustomSearchResult,
  analyzeCustomMoveInPosition,
  evaluateCustomState,
  getCustomAIMove,
  searchCustomState
} from './customVariantEngine';
import {
  applyCrazyhouseDropToChess,
  isCrazyhouseDropNotation,
  replayCustomHistory
} from './variantReplay';

/**
 * Serializable engine requests. These run inside the engine Web Worker (see engine.worker.ts)
 * so heavy search never blocks rendering; `runEngineRequest` is also the synchronous fallback.
 */

export interface MoveInput {
  from: string;
  to: string;
  promotion?: string;
}

/** Plain-data copy of a chess.js Move (class instances don't survive postMessage). */
export interface PlainMove {
  from: string;
  to: string;
  promotion?: string;
  san: string;
  piece: string;
  color: 'w' | 'b';
  flags: string;
  captured?: string;
}

/** A position plus its move history, so repetition-aware search sees the same game. */
export interface PositionSnapshot {
  fen: string;
  startFen?: string;
  moves?: MoveInput[];
}

export type EngineRequest =
  | { op: 'aiMove'; position: PositionSnapshot; bot: BotProfile }
  | { op: 'analyzeMove'; fenBefore: string; move: MoveInput; budgetMs: number; plyIndex: number; variant?: VariantId; isBookMove?: boolean }
  | { op: 'search'; position: PositionSnapshot; maxDepth: number; timeLimitMs: number; quiescenceDepth?: number; withReasons?: boolean }
  | { op: 'topLines'; fen: string; depth: number; count: number; timeLimitMs: number }
  | { op: 'completedGame'; moves: MoveAnalysis[]; startFen?: string; variant?: VariantId }
  | { op: 'customAIMove'; state: CustomGameState; bot?: { elo: number; blunderRate: number; playStyle?: string } }
  | { op: 'customSearch'; state: CustomGameState; maxDepth?: number; timeLimitMs?: number; count?: number }
  | { op: 'customAnalyzeMove'; stateBefore: CustomGameState; move: CustomMove; budgetMs: number; variant?: VariantId }
  | { op: 'customCompletedGame'; moves: MoveAnalysis[]; variant: VariantId; startCustomConfig?: CustomVariantConfig; budgetMs?: number }
  /** Grade a move from externally computed (Stockfish / Fairy-Stockfish) scores. Scores are White-perspective centipawns. */
  | {
      op: 'gradeFromScores';
      fenBefore: string;
      move: MoveInput;
      best: MoveInput;
      bestScore: number;
      secondBestScore: number;
      evalAfter: number;
      pvSan: string[];
      legalMoveCount: number;
      plyIndex: number;
      depth?: number;
      dropSan?: string;
      variant?: VariantId;
      isBookMove?: boolean;
      variantStateShift?: boolean;
      missedOpportunityForMover?: boolean;
    }
  /** Plain-English reasons for a batch of moves. */
  | { op: 'reasons'; items: { fen: string; move: MoveInput; score: number }[] };

export interface SearchResult {
  score: number;
  bestMove: PlainMove | null;
  reasons: string[];
  depth?: number;
}

export type AnalyzeMoveResult = MoveQualityAnalysis & { reasons: string[]; depth?: number };

export function toPlainMove(m: Move): PlainMove {
  return {
    from: m.from,
    to: m.to,
    promotion: m.promotion,
    san: m.san,
    piece: m.piece,
    color: m.color,
    flags: m.flags,
    captured: m.captured
  };
}

export function snapshotPosition(chess: Chess): PositionSnapshot {
  const fen = chess.fen();
  try {
    const hist = chess.history({ verbose: true });
    if (hist.length === 0) return { fen };
    return {
      fen,
      startFen: hist[0].before,
      moves: hist.map(m => ({ from: m.from, to: m.to, promotion: m.promotion }))
    };
  } catch {
    return { fen };
  }
}

function loadFen(fen: string): Chess {
  try {
    return new Chess(fen);
  } catch {
    // Variant positions (e.g. atomic explosions) may not pass standard validation
    return new Chess(fen, { skipValidation: true });
  }
}

export function restorePosition(snapshot: PositionSnapshot): Chess {
  if (snapshot.startFen && snapshot.moves) {
    try {
      const replay = loadFen(snapshot.startFen);
      for (const m of snapshot.moves) replay.move(m);
      if (replay.fen() === snapshot.fen) return replay;
    } catch {
      // fall through to the bare FEN
    }
  }
  return loadFen(snapshot.fen);
}

function gradeDropFromScores(req: Extract<EngineRequest, { op: 'gradeFromScores' }>): AnalyzeMoveResult {
  const before = loadFen(req.fenBefore);
  const turn = before.turn();
  const playedSan = req.dropSan || `${req.move.from}@${req.move.to}`;
  const bestIsDrop = isCrazyhouseDropNotation(`${req.best.from}@${req.best.to}`);
  const bestSan = bestIsDrop
    ? `${req.best.from.toUpperCase()}@${req.best.to}`
    : (() => {
        try {
          return loadFen(req.fenBefore).move(req.best).san;
        } catch {
          return `${req.best.from}${req.best.to}`;
        }
      })();
  const isBest =
    bestIsDrop
      ? req.best.from.toLowerCase() === req.move.from.toLowerCase() && req.best.to === req.move.to
      : false;

  const dropped = applyCrazyhouseDropToChess(before, playedSan);
  const classified = classifyAndFormatMove({
    gameContext: { variant: req.variant ?? 'crazyhouse' },
    color: turn,
    san: playedSan,
    bestMoveSan: bestSan,
    evalBeforeCp: req.bestScore,
    evalAfterCp: req.evalAfter,
    secondBestEvalCp: req.secondBestScore,
    legalMoveCount: req.legalMoveCount,
    isBookMove: false,
    isBestMove: isBest,
    plyIndex: req.plyIndex,
    opponentNextReply: req.missedOpportunityForMover ? { missedOpportunityForMover: true } : undefined,
    variantStateShift: req.variantStateShift ?? Boolean(dropped && (dropped.chess.inCheck() || dropped.chess.isCheckmate()))
  });
  const classification = classified.classificationKey;
  const moveAccuracy = calculateSingleMoveAccuracy(req.bestScore, req.evalAfter, turn, isBest, classification);
  const evalStr = formatEvaluation(req.evalAfter);

  const reasons = [
    classified.reason,
    isBest ? `Matches top reserve drop (${evalStr})` : `Engine preferred ${bestSan} (${formatEvaluation(req.bestScore)})`,
    dropped ? `Drops piece onto ${dropped.to}` : `Places reserve piece onto ${req.move.to}`
  ];

  return {
    classification,
    evalBefore: req.bestScore,
    evalAfter: req.evalAfter,
    expectedPointsBefore: classified.expectedPointsBefore,
    expectedPointsAfter: classified.expectedPointsAfter,
    epl: classified.epl,
    legalMoveCount: classified.legalMoveCount,
    isBookMove: false,
    reason: classified.reason,
    moveAccuracy,
    bestMoveSan: bestSan,
    bestMoveFrom: req.best.from as Square,
    bestMoveTo: req.best.to as Square,
    pvSan: req.pvSan.length > 0 ? req.pvSan : [bestSan],
    commentary: classified.reason,
    reasons,
    depth: req.depth,
    isSacrifice: false
  };
}

export function runEngineRequest(req: EngineRequest): unknown {
  switch (req.op) {
    case 'aiMove': {
      const board = restorePosition(req.position);
      const move = getAIMove(board, req.bot);
      return move ? toPlainMove(move) : null;
    }
    case 'analyzeMove': {
      const before = loadFen(req.fenBefore);
      const probe = loadFen(req.fenBefore);
      const executed = probe.move(req.move);
      const quality = analyzeMoveInPosition(before, executed, req.budgetMs, req.plyIndex);
      let finalQuality = quality;
      if (req.variant && req.variant !== 'standard') {
        const turn = before.turn();
        const classified = classifyAndFormatMove({
          gameContext: { variant: req.variant },
          color: turn,
          san: executed.san,
          bestMoveSan: quality.bestMoveSan,
          evalBeforeCp: quality.evalBefore,
          evalAfterCp: quality.evalAfter,
          legalMoveCount: quality.legalMoveCount,
          isBookMove: req.isBookMove ?? false,
          isBestMove: executed.san === quality.bestMoveSan,
          plyIndex: req.plyIndex,
          isSacrifice: quality.isSacrifice
        });
        finalQuality = {
          ...quality,
          classification: classified.classificationKey,
          expectedPointsBefore: classified.expectedPointsBefore,
          expectedPointsAfter: classified.expectedPointsAfter,
          epl: classified.epl,
          reason: classified.reason,
          commentary: classified.reason,
          moveAccuracy: calculateSingleMoveAccuracy(
            quality.evalBefore,
            quality.evalAfter,
            turn,
            executed.san === quality.bestMoveSan,
            classified.classificationKey
          )
        };
      }
      const reasons = decodeMoveReasons(loadFen(req.fenBefore), executed, finalQuality.evalAfter);
      const result: AnalyzeMoveResult = { ...finalQuality, reasons, depth: 2 };
      return result;
    }
    case 'search': {
      const board = restorePosition(req.position);
      const result = iterativeDeepeningSearch(board, req.maxDepth, req.timeLimitMs, req.quiescenceDepth ?? 3);
      const out: SearchResult = {
        score: result.score,
        bestMove: result.bestMove ? toPlainMove(result.bestMove) : null,
        reasons: req.withReasons && result.bestMove ? decodeMoveReasons(board, result.bestMove, result.score) : [],
        depth: result.completedDepth
      };
      return out;
    }
    case 'topLines': {
      const lines: EngineLine[] = analyzeTopLines(loadFen(req.fen), req.depth, req.count, req.timeLimitMs).map(l => ({
        ...l,
        depth: l.depth ?? req.depth
      }));
      return lines;
    }
    case 'completedGame': {
      return analyzeCompletedGame(req.moves, req.startFen, { variant: req.variant });
    }
    case 'gradeFromScores': {
      if (req.dropSan || isCrazyhouseDropNotation(`${req.move.from}@${req.move.to}`)) {
        return gradeDropFromScores(req);
      }
      const executed = loadFen(req.fenBefore).move(req.move);
      let bestMove: Move;
      if (isCrazyhouseDropNotation(`${req.best.from}@${req.best.to}`)) {
        return gradeDropFromScores({
          ...req,
          dropSan: executed.san
        });
      }
      try {
        bestMove = loadFen(req.fenBefore).move(req.best);
      } catch {
        bestMove = executed;
      }
      const quality = buildMoveQuality(
        loadFen(req.fenBefore),
        executed,
        {
          bestMove,
          bestScore: req.bestScore,
          secondBestScore: req.secondBestScore,
          evalAfter: req.evalAfter,
          legalMoveCount: req.legalMoveCount,
          pvSan: req.pvSan,
          variant: req.variant,
          isBookMove: req.isBookMove,
          variantStateShift: req.variantStateShift,
          missedOpportunityForMover: req.missedOpportunityForMover
        },
        req.plyIndex
      );
      const reasons = decodeMoveReasons(loadFen(req.fenBefore), executed, quality.evalAfter);
      const result: AnalyzeMoveResult = { ...quality, reasons, depth: req.depth };
      return result;
    }
    case 'reasons': {
      return req.items.map(item => {
        try {
          if (isCrazyhouseDropNotation(`${item.move.from}@${item.move.to}`)) {
            return [`Drops reserve piece onto ${item.move.to} (${formatEvaluation(item.score)})`];
          }
          const moved = loadFen(item.fen).move(item.move);
          return decodeMoveReasons(loadFen(item.fen), moved, item.score);
        } catch {
          return [];
        }
      });
    }
    case 'customAIMove': {
      const move: CustomMove | null = getCustomAIMove(req.state, req.bot);
      return move;
    }
    case 'customSearch': {
      const res: CustomSearchResult = searchCustomState(req.state, req.maxDepth ?? 4, req.timeLimitMs ?? 200, req.count ?? 1);
      return res;
    }
    case 'customAnalyzeMove': {
      const res: CustomMoveQualityResult = analyzeCustomMoveInPosition(req.stateBefore, req.move, req.budgetMs, req.variant);
      return res;
    }
    case 'customCompletedGame': {
      const budgetMs = req.budgetMs ?? 120;
      const out: MoveAnalysis[] = [];
      let state = replayCustomHistory(req.startCustomConfig, req.variant, [], 0);
      for (let i = 0; i < req.moves.length; i++) {
        const item = req.moves[i];
        const nextState = replayCustomHistory(req.startCustomConfig, req.variant, req.moves, i + 1);
        const matched = nextState.history[nextState.history.length - 1];
        if (!matched) {
          out.push(item);
          continue;
        }
        const q = analyzeCustomMoveInPosition(state, matched, budgetMs, req.variant);
        out.push({
          ...item,
          from: matched ? `${String.fromCharCode(97 + matched.fromCol)}${state.grid.length - matched.fromRow}` : item.from,
          to: matched ? `${String.fromCharCode(97 + matched.toCol)}${state.grid.length - matched.toRow}` : item.to,
          classification: q.classification,
          evalBefore: q.evalBefore,
          evalAfter: q.evalAfter,
          expectedPointsBefore: q.expectedPointsBefore,
          expectedPointsAfter: q.expectedPointsAfter,
          epl: q.epl,
          legalMoveCount: q.legalMoveCount,
          reason: q.reason,
          moveAccuracy: q.moveAccuracy,
          bestMoveSan: q.bestMoveSan,
          bestMoveFrom: q.bestMoveFrom,
          bestMoveTo: q.bestMoveTo,
          pvSan: q.pvSan,
          commentary: q.commentary
        });
        state = nextState;
      }
      if (out.length === 0 && req.moves.length > 0) {
        evaluateCustomState(state);
      }
      return out;
    }
  }
}

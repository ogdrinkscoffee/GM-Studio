import { Chess } from 'chess.js';
import { GameHistoryItem, MoveAnalysis } from '../types/chess';
import { calculateAccuracyFromMoves, winChanceFromCp } from './chessEngine';
import { engineAnalyzeCompletedGame } from './engineClient';

/**
 * Returns true if a game has not yet been evaluated by the chess engine.
 */
export function isGameUnreviewed(game: GameHistoryItem): boolean {
  const moves = game.analyzedMoves ?? [];
  if (moves.length === 0) return true;
  if (typeof game.playerAccuracy !== 'number') return true;
  const hasNonZeroEval = moves.some(
    (m) => (m.evalBefore ?? 0) !== 0 || (m.evalAfter ?? 0) !== 0 || Boolean(m.bestMoveSan)
  );
  return !hasNonZeroEval;
}

export interface BatchAuditProgress {
  currentIndex: number;
  totalCount: number;
  game: GameHistoryItem;
}

/**
 * Runs sequential Stockfish/engine analysis across queued games and persists
 * accuracy, move classifications, and Win% drop blunder counts via onUpdateMatch.
 */
export async function auditSavedGamesSequentially(
  games: GameHistoryItem[],
  onUpdateMatch: ((updatedGame: GameHistoryItem) => void) | undefined,
  options: {
    depthMs?: number;
    isCancelled?: () => boolean;
    onProgress?: (progress: BatchAuditProgress) => void;
  } = {}
): Promise<GameHistoryItem[]> {
  const depthMs = options.depthMs ?? 110;
  const isCancelled = options.isCancelled ?? (() => false);
  const updatedGames: GameHistoryItem[] = [];

  for (let i = 0; i < games.length; i++) {
    if (isCancelled()) break;
    const g = games[i];
    options.onProgress?.({ currentIndex: i, totalCount: games.length, game: g });

    let baseMoves: MoveAnalysis[] = g.analyzedMoves ?? [];
    if (baseMoves.length === 0 && g.pgn) {
      try {
        const probe = new Chess();
        probe.loadPgn(g.pgn);
        baseMoves = probe.history({ verbose: true }).map((h) => ({
          san: h.san,
          from: h.from,
          to: h.to,
          promotion: h.promotion,
          classification: 'good',
          evalBefore: 0,
          evalAfter: 0
        }));
      } catch {
        continue;
      }
    }

    if (baseMoves.length === 0) continue;

    const analyzed = await engineAnalyzeCompletedGame(
      baseMoves,
      g.startFen,
      depthMs,
      true,
      isCancelled,
      { variant: g.variant, startCustomConfig: g.startCustomConfig }
    );
    if (isCancelled()) break;

    const accuracyWhite = Number(calculateAccuracyFromMoves(analyzed, 'w').toFixed(1));
    const accuracyBlack = Number(calculateAccuracyFromMoves(analyzed, 'b').toFixed(1));
    const playerAccuracy = g.playerColor === 'w' ? accuracyWhite : accuracyBlack;
    const isWhite = g.playerColor === 'w';

    const blundersCount = analyzed.filter((m, idx) => {
      const isPlayerMove = (idx % 2 === 0) === isWhite;
      if (!isPlayerMove) return false;
      if (m.classification === 'blunder') return true;
      const winBeforeWhite = winChanceFromCp(m.evalBefore ?? 0);
      const winAfterWhite = winChanceFromCp(m.evalAfter ?? m.evalBefore ?? 0);
      const moverWinBefore = isWhite ? winBeforeWhite : 100 - winBeforeWhite;
      const moverWinAfter = isWhite ? winAfterWhite : 100 - winAfterWhite;
      return moverWinBefore - moverWinAfter > 25;
    }).length;

    const updated: GameHistoryItem = {
      ...g,
      analyzedMoves: analyzed,
      accuracyWhite,
      accuracyBlack,
      playerAccuracy,
      blundersCount
    };

    updatedGames.push(updated);
    onUpdateMatch?.(updated);
  }

  return updatedGames;
}

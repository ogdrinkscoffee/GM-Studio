import { Chess, Square } from 'chess.js';
import { GameHistoryItem, MoveClassification, PieceColor } from '../types/chess';
import { winChanceFromCp } from './chessEngine';
import { notifyProgressUpdated } from './progressEvents';

export interface BlunderDrill {
  id: string;
  gameId: string;
  sourceLabel: string;
  date: string;
  moveNumber: number;
  sideToMove: PieceColor;
  fen: string;
  playedSan: string;
  bestSan: string;
  bestFrom: Square;
  bestTo: Square;
  bestPromotion?: string;
  severity: Extract<MoveClassification, 'blunder' | 'missed_win' | 'mistake'>;
  evalLossCp: number;
  winLossPct: number;
  explanation: string;
}

export const BLUNDER_BUSTER_SOLVED_KEY = 'gm_blunder_buster_solved_v1';

/**
 * Computes the mover's expected Win% loss (0–100) using the unified 0.00368208 curve.
 */
export function computeMoverWinDropPct(
  evalBeforeWhiteCp: number,
  evalAfterWhiteCp: number,
  moverColor: PieceColor
): number {
  const winBeforeWhite = winChanceFromCp(evalBeforeWhiteCp);
  const winAfterWhite = winChanceFromCp(evalAfterWhiteCp);
  const moverBefore = moverColor === 'w' ? winBeforeWhite : 100 - winBeforeWhite;
  const moverAfter = moverColor === 'w' ? winAfterWhite : 100 - winAfterWhite;
  return Math.max(0, Number((moverBefore - moverAfter).toFixed(1)));
}

export interface ExtractBlunderDrillsOptions {
  includeMistakes?: boolean;
  minWinDropPct?: number;
}

/**
 * Extracts real blunders (and optionally significant mistakes / missed wins) from the user's
 * stored game history, loading the exact pre-blunder FEN and #1 engine refutation move.
 */
export function extractBlunderDrills(
  matches: GameHistoryItem[],
  options: ExtractBlunderDrillsOptions = {}
): BlunderDrill[] {
  const { includeMistakes = false, minWinDropPct = includeMistakes ? 12 : 25 } = options;
  const drills: BlunderDrill[] = [];
  const seenIds = new Set<string>();

  for (const g of matches) {
    const analyzed = g.analyzedMoves ?? [];
    if (analyzed.length === 0 || g.variant !== 'standard' || g.startCustomConfig) continue;

    let cursor: Chess;
    try {
      cursor = g.startFen ? new Chess(g.startFen) : new Chess();
    } catch {
      continue;
    }

    const isWhite = g.playerColor === 'w';
    const sign = isWhite ? 1 : -1;

    for (let idx = 0; idx < analyzed.length; idx++) {
      const m = analyzed[idx];
      const fenBefore = cursor.fen();
      const plySide: PieceColor = cursor.turn();

      // Advance replay board safely
      try {
        cursor.move(m.san);
      } catch {
        try {
          cursor.move({ from: m.from as Square, to: m.to as Square, promotion: m.promotion });
        } catch {
          break;
        }
      }

      if (plySide !== g.playerColor) continue;

      const winLossPct = computeMoverWinDropPct(
        m.evalBefore ?? 0,
        m.evalAfter ?? m.evalBefore ?? 0,
        plySide
      );
      const isSeriousDrop = winLossPct > minWinDropPct;
      const isBlunderOrMissed = m.classification === 'blunder' || m.classification === 'missed_win';
      const isMistake = includeMistakes && m.classification === 'mistake';
      if (!isSeriousDrop && !isBlunderOrMissed && !isMistake) {
        continue;
      }

      // Resolve #1 engine refutation move cleanly from fenBefore
      let resolvedBest: { san: string; from: Square; to: Square; promotion?: string } | null = null;
      try {
        const probe = new Chess(fenBefore);
        if (m.bestMoveSan) {
          const mv = probe.move(m.bestMoveSan);
          resolvedBest = { san: mv.san, from: mv.from, to: mv.to, promotion: mv.promotion };
        } else if (m.bestMoveFrom && m.bestMoveTo) {
          const mv = probe.move({
            from: m.bestMoveFrom as Square,
            to: m.bestMoveTo as Square,
            promotion: 'q'
          });
          resolvedBest = { san: mv.san, from: mv.from, to: mv.to, promotion: mv.promotion };
        }
      } catch {
        resolvedBest = null;
      }

      if (!resolvedBest || resolvedBest.san === m.san) continue;

      const id = `${g.id}-ply-${idx}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const beforeForPlayer = (m.evalBefore ?? 0) * sign;
      const afterForPlayer = (m.evalAfter ?? m.evalBefore ?? 0) * sign;
      const evalLossCp = Math.max(0, Math.round(beforeForPlayer - afterForPlayer));
      const severity: BlunderDrill['severity'] =
        m.classification === 'missed_win'
          ? 'missed_win'
          : m.classification === 'mistake' && winLossPct <= 25
          ? 'mistake'
          : 'blunder';

      drills.push({
        id,
        gameId: g.id,
        sourceLabel: `vs ${g.opponentName} (${g.timeControl})`,
        date: g.date,
        moveNumber: Math.floor(idx / 2) + 1,
        sideToMove: plySide,
        fen: fenBefore,
        playedSan: m.san,
        bestSan: resolvedBest.san,
        bestFrom: resolvedBest.from,
        bestTo: resolvedBest.to,
        bestPromotion: resolvedBest.promotion,
        severity,
        evalLossCp,
        winLossPct,
        explanation:
          m.commentary ||
          `${resolvedBest.san} refutes the threat instead of dropping ${winLossPct.toFixed(1)}% win probability with ${m.san}.`
      });
    }
  }

  return drills;
}

export function loadBustedBlunderIds(): Set<string> {
  try {
    const raw = localStorage.getItem(BLUNDER_BUSTER_SOLVED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function saveBustedBlunderId(id: string): Set<string> {
  const next = loadBustedBlunderIds();
  next.add(id);
  try {
    localStorage.setItem(BLUNDER_BUSTER_SOLVED_KEY, JSON.stringify([...next]));
  } catch {
    // ignore storage quota errors
  }
  notifyProgressUpdated();
  return next;
}

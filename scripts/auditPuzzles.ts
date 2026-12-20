import { Chess, Square } from 'chess.js';
import { analyzeTopLines, MATE_SCORE_BASE, MATE_SCORE_THRESHOLD } from '../apps/web/src/engine/chessEngine';
import { PUZZLE_DATABASE } from '../apps/web/src/engine/puzzles';

interface AuditIssue {
  id: string;
  reason: string;
}

function uciFromLine(from: string, to: string, promotion?: string): string {
  return `${from}${to}${promotion ?? ''}`;
}

async function main() {
  const strictMode = process.argv.includes('--strict');
  const auditAllEngine = process.argv.includes('--all');
  const limitArg = process.argv.find(a => a.startsWith('--limit='));
  const maxEngineCount = auditAllEngine
    ? PUZZLE_DATABASE.length
    : limitArg
      ? Math.max(1, Number.parseInt(limitArg.split('=')[1], 10) || 25)
      : 25;

  const structuralFailures: AuditIssue[] = [];
  const tacticalWarnings: AuditIssue[] = [];
  let structuralValidCount = 0;

  // Phase 1: Full structural & legal-sequence validation across 100% of PUZZLE_DATABASE
  for (const puzzle of PUZZLE_DATABASE) {
    let chess: Chess;
    try {
      chess = new Chess(puzzle.fen);
    } catch {
      structuralFailures.push({ id: puzzle.id, reason: `Invalid FEN: ${puzzle.fen}` });
      continue;
    }

    if (chess.turn() !== puzzle.playerColor) {
      structuralFailures.push({
        id: puzzle.id,
        reason: `Turn mismatch: FEN has ${chess.turn()}, playerColor is ${puzzle.playerColor}`
      });
      continue;
    }

    if (!puzzle.moves || puzzle.moves.length === 0) {
      structuralFailures.push({ id: puzzle.id, reason: 'Empty solution moves array' });
      continue;
    }

    const replay = new Chess(puzzle.fen);
    let sequenceLegal = true;
    for (let i = 0; i < puzzle.moves.length; i++) {
      const uci = puzzle.moves[i];
      if (!uci || uci.length < 4) {
        structuralFailures.push({ id: puzzle.id, reason: `Malformed UCI move at ply ${i}: ${uci}` });
        sequenceLegal = false;
        break;
      }
      try {
        replay.move({
          from: uci.slice(0, 2) as Square,
          to: uci.slice(2, 4) as Square,
          promotion: uci.length > 4 ? uci[4] : 'q'
        });
      } catch {
        structuralFailures.push({ id: puzzle.id, reason: `Illegal UCI move at ply ${i}: ${uci}` });
        sequenceLegal = false;
        break;
      }
    }
    if (sequenceLegal) {
      structuralValidCount += 1;
    }
  }

  // Phase 2: MultiPV-2 engine audit over curated/sampled puzzles (use --all for exhaustive run)
  const engineSample = PUZZLE_DATABASE.slice(0, maxEngineCount);
  let passedEngine = 0;

  for (const puzzle of engineSample) {
    let chess: Chess;
    try {
      chess = new Chess(puzzle.fen);
    } catch {
      continue;
    }

    const lines = analyzeTopLines(chess, 4, 2, 160);
    if (lines.length === 0) {
      structuralFailures.push({ id: puzzle.id, reason: 'No legal moves in starting position' });
      continue;
    }

    const sign = chess.turn() === 'w' ? 1 : -1;
    const topScoreCp = Math.round(lines[0].scoreCp * sign);
    const secondScoreCp = lines.length > 1 ? Math.round(lines[1].scoreCp * sign) : -MATE_SCORE_BASE;
    const gapCp = lines.length > 1 ? topScoreCp - secondScoreCp : 999;
    const topUci = uciFromLine(lines[0].from, lines[0].to, lines[0].promotion);
    const isMate = topScoreCp >= MATE_SCORE_THRESHOLD;

    if (topUci !== puzzle.moves[0]) {
      tacticalWarnings.push({
        id: puzzle.id,
        reason: `Depth-4 top move ${topUci} (${topScoreCp}cp) differs from stored ${puzzle.moves[0]}`
      });
    } else if (!isMate && topScoreCp < 200) {
      tacticalWarnings.push({
        id: puzzle.id,
        reason: `Advantage below +200cp threshold (${topScoreCp}cp)`
      });
    } else if (lines.length > 1 && gapCp < 150) {
      tacticalWarnings.push({
        id: puzzle.id,
        reason: `MultiPV-2 uniqueness gap below 150cp (${gapCp}cp)`
      });
    } else {
      passedEngine += 1;
    }
  }

  console.log(`[Puzzle Audit] Structural legality verified: ${structuralValidCount}/${PUZZLE_DATABASE.length}`);
  console.log(`[Puzzle Audit] MultiPV-2 engine audit (${engineSample.length} sampled): ${passedEngine}/${engineSample.length} clean`);
  console.log(`[Puzzle Audit] Structural errors: ${structuralFailures.length}`);
  console.log(`[Puzzle Audit] Shallow depth-4 heuristic advisories: ${tacticalWarnings.length}`);

  if (structuralFailures.length > 0) {
    console.error('[Puzzle Audit] Structural failures:');
    for (const f of structuralFailures.slice(0, 20)) {
      console.error(`  - ${f.id}: ${f.reason}`);
    }
    process.exit(1);
  }

  if (strictMode && tacticalWarnings.length > 0) {
    console.error('[Puzzle Audit] Strict tactical warnings:');
    for (const w of tacticalWarnings.slice(0, 20)) {
      console.error(`  - ${w.id}: ${w.reason}`);
    }
    process.exit(1);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

import { Chess } from 'chess.js';
import { PieceColor } from '../types/chess';
import { BotProfile } from './chessEngine';
import { notifyProgressUpdated } from './progressEvents';

/**
 * Classic endgame technique drills. The user plays `side` from `fen` against the engine.
 *  - mate:    deliver checkmate
 *  - promote: promote a pawn
 *  - draw:    reach a draw, or survive `surviveMoves` of your own moves without losing / letting a pawn queen
 */
export type DrillGoal = 'mate' | 'promote' | 'draw';

export type EndgameTier = 'Foundations' | 'Technical Endings' | 'Master Conversions';

export interface EndgameDrill {
  id: string;
  name: string;
  difficulty: 'Basic' | 'Intermediate' | 'Advanced';
  tier: EndgameTier;
  side: PieceColor;
  fen: string;
  goal: DrillGoal;
  /** Your-move budget for 3 stars (mate/promote drills). */
  par?: number;
  /** Your moves to survive for a draw drill. */
  surviveMoves?: number;
  summary: string;
  tips: string[];
}

export const ENDGAME_DRILLS: EndgameDrill[] = [
  // ---- Tier 1: Foundations (7 Drills) ----
  {
    id: 'kq-vs-k',
    name: 'Queen Mate',
    difficulty: 'Basic',
    tier: 'Foundations',
    side: 'w',
    fen: '8/8/8/8/3k4/8/8/4K2Q w - - 0 1',
    goal: 'mate',
    par: 10,
    summary: 'Checkmate the lone king with king and queen.',
    tips: ['Use the queen a knight’s move away to shrink the king’s box', 'Bring your king up before mating — and watch for stalemate']
  },
  {
    id: 'kr-vs-k',
    name: 'Rook Mate',
    difficulty: 'Basic',
    tier: 'Foundations',
    side: 'w',
    fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
    goal: 'mate',
    par: 16,
    summary: 'Checkmate with king and rook using the box method.',
    tips: ['Cut the king off along a rank or file with the rook', 'Use your king to take opposition, then check from the side']
  },
  {
    id: 'two-rooks',
    name: 'Two-Rook Ladder',
    difficulty: 'Basic',
    tier: 'Foundations',
    side: 'w',
    fen: '8/8/3k4/8/8/8/8/R3K2R w - - 0 1',
    goal: 'mate',
    par: 7,
    summary: 'Roll the king to the edge with the two rooks taking turns.',
    tips: ['One rook cuts off a rank, the other checks on the next', 'If the king attacks a rook, swing it to the far side']
  },
  {
    id: 'two-bishops-mate',
    name: 'Two Bishops Mate',
    difficulty: 'Intermediate',
    tier: 'Foundations',
    side: 'w',
    fen: '8/8/8/4k3/8/8/2BB4/4K3 w - - 0 1',
    goal: 'mate',
    par: 18,
    summary: 'Drive the enemy king to any corner using paired bishop diagonals and king support.',
    tips: ['Keep your two bishops side by side to slice the board in half', 'Bring your king to the 6th rank to force the defender into a corner']
  },
  {
    id: 'kp-key-squares',
    name: 'King in Front of the Pawn',
    difficulty: 'Basic',
    tier: 'Foundations',
    side: 'w',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    goal: 'promote',
    par: 6,
    summary: 'Your king on the 6th in front of its pawn always wins. Escort it home.',
    tips: ['Step the king aside to gain the opposition', 'Don’t push the pawn to e7 with check if it lets Black stalemate']
  },
  {
    id: 'square-of-the-pawn',
    name: 'Square of the Pawn',
    difficulty: 'Intermediate',
    tier: 'Foundations',
    side: 'w',
    fen: '7k/8/8/8/1p6/8/8/5K2 w - - 0 1',
    goal: 'draw',
    surviveMoves: 8,
    summary: 'Catch the runaway pawn before it queens.',
    tips: ['Draw the square from the pawn to its queening rank — your king must step inside it', 'Head diagonally: it covers distance on both files and ranks']
  },
  {
    id: 'opposition-defence',
    name: 'Hold with Opposition',
    difficulty: 'Intermediate',
    tier: 'Foundations',
    side: 'b',
    fen: '4k3/8/8/4P3/4K3/8/8/8 b - - 0 1',
    goal: 'draw',
    surviveMoves: 15,
    summary: 'Defend king and pawn vs king: keep the opposition and the draw is yours.',
    tips: ['Stay directly in front of the pawn', 'When the kings face off, the side NOT to move holds the opposition']
  },

  // ---- Tier 2: Technical Endings (7 Drills) ----
  {
    id: 'distant-opposition',
    name: 'Distant Opposition',
    difficulty: 'Intermediate',
    tier: 'Technical Endings',
    side: 'w',
    fen: '4k3/8/8/8/8/4P3/8/4K3 w - - 0 1',
    goal: 'promote',
    par: 12,
    summary: 'Seize the distant opposition on e2/c2/g2 first to shoulder your king onto key squares.',
    tips: ['Advance the king ahead of the pawn rather than pushing e4 early', 'Keep an odd number of squares between the kings']
  },
  {
    id: 'wrong-bishop-rook-pawn',
    name: 'Wrong-Color Bishop Fortress',
    difficulty: 'Intermediate',
    tier: 'Technical Endings',
    side: 'b',
    fen: '7k/8/8/8/5B2/7P/6K1/8 b - - 0 1',
    goal: 'draw',
    surviveMoves: 14,
    summary: 'The corner h8 is dark, while White holds a light-squared bishop — plant your king in the corner!',
    tips: ['Never abandon the h8 corner square', 'Stalemate awaits if White pushes the h-pawn all the way']
  },
  {
    id: 'pawn-breakthrough-3v3',
    name: 'Three-Pawn Breakthrough',
    difficulty: 'Intermediate',
    tier: 'Technical Endings',
    side: 'w',
    fen: '8/5ppp/8/5PPP/8/8/6K1/6k1 w - - 0 1',
    goal: 'promote',
    par: 8,
    summary: 'Use the classic 3v3 pawn sacrifice to burst a passed pawn free.',
    tips: ['Sacrifice the center pawn with g6! to open the wings', 'Calculate which pawn queens first — ignore Black’s slow king']
  },
  {
    id: 'lucena',
    name: 'Lucena Position',
    difficulty: 'Advanced',
    tier: 'Technical Endings',
    side: 'w',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    goal: 'promote',
    par: 10,
    summary: 'The most important winning rook endgame: build a bridge and queen the pawn.',
    tips: ['Cut the black king off with Rd1+ first', 'Lift the rook to the 4th rank so it can block checks — "building a bridge"']
  },
  {
    id: 'philidor',
    name: 'Philidor Defence',
    difficulty: 'Advanced',
    tier: 'Technical Endings',
    side: 'b',
    fen: '4k3/8/r7/4PK2/8/8/8/1R6 b - - 0 1',
    goal: 'draw',
    surviveMoves: 20,
    summary: 'The fundamental rook-endgame draw: guard your 3rd rank, then check from behind.',
    tips: ['Keep your rook on the 6th rank so the white king can’t advance', 'Once the pawn reaches e6, drop the rook back and check from behind']
  },
  {
    id: 'seventh-rank-rook-shield',
    name: 'Vancura-Style Side Checks',
    difficulty: 'Advanced',
    tier: 'Technical Endings',
    side: 'b',
    fen: '8/8/R7/1k6/P7/8/1K6/6r1 b - - 0 1',
    goal: 'draw',
    surviveMoves: 16,
    summary: 'Stop a 6th-rank rook pawn from queening by attacking the pawn laterally and checking from the side.',
    tips: ['Attack the a4 pawn from the rook-side rather than sitting passively on a7', 'Switch between side checks and attacking a-file pawns']
  },
  {
    id: 'rook-knight-pawn-short-side',
    name: 'Short-Side Rook Defense',
    difficulty: 'Advanced',
    tier: 'Technical Endings',
    side: 'b',
    fen: '6k1/8/6K1/6P1/8/8/8/R6r b - - 0 1',
    goal: 'draw',
    surviveMoves: 15,
    summary: 'Keep your king on the short side of the g-pawn and harass the White king from the long side.',
    tips: ['Put your king on g8/h8 (short side) and swing your rook to the a-file', 'Give relentless lateral checks whenever White leaves the pawn']
  },

  // ---- Tier 3: Master Conversions (6 Drills) ----
  {
    id: 'bn-vs-k-mate',
    name: 'Bishop & Knight Checkmate',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'w',
    fen: '8/8/8/3k4/8/8/3BN3/4K3 w - - 0 1',
    goal: 'mate',
    par: 28,
    summary: 'Master the hardest forced mate: herd the king into the corner matching your bishop’s color (a1 or h8).',
    tips: ['With a dark-squared bishop, mate ONLY happens in a1 or h8', 'Use the W-maneuver with your knight to close the escape net']
  },
  {
    id: 'queen-vs-rook',
    name: 'Queen vs Rook (Philidor Extraction)',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'w',
    fen: '8/8/8/4k3/4r3/8/8/4K2Q w - - 0 1',
    goal: 'mate',
    par: 24,
    summary: 'Break the third-rank defense with triangulating checks to win the rook or deliver mate.',
    tips: ['Avoid stalemate tricks where the rook keeps checking indefinitely', 'Force the rook away from its king and fork both with the Queen']
  },
  {
    id: 'queen-vs-bishop-pawn',
    name: 'Queen vs 7th-Rank Pawn',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'w',
    fen: '8/8/8/8/8/3k4/2p5/4K2Q w - - 0 1',
    goal: 'mate',
    par: 14,
    summary: 'Force the enemy king in front of its c2-pawn with checks so your king walks up closer.',
    tips: ['Pin the pawn or check from behind to step your king one square closer each cycle', 'Central pawns (c/d/e/f) always lose to a Queen when the attacker’s king marches in']
  },
  {
    id: 'queen-vs-knight-pawn-draw',
    name: 'Stalemate Trick vs Queen',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'b',
    fen: '8/8/8/8/8/6k1/7p/4K2Q b - - 0 1',
    goal: 'draw',
    surviveMoves: 10,
    summary: 'Hold the notorious rook-pawn draw against a queen by slipping into stalemate in the corner!',
    tips: ['Tuck your king right onto h1/g2 next to the pawn', 'If White moves their king closer, stalemate forces an immediate draw']
  },
  {
    id: 'two-bishops-plus-pawn',
    name: 'Bishop Pair Dominance',
    difficulty: 'Intermediate',
    tier: 'Master Conversions',
    side: 'w',
    fen: '6k1/5p2/8/8/3BB3/6P1/8/6K1 w - - 0 1',
    goal: 'promote',
    par: 15,
    summary: 'Coordinate your two bishops to slice open the dark squares and escort the g-pawn.',
    tips: ['Keep your bishops central and uncrossed', 'Bring your king aggressively up to f5/g5']
  },
  {
    id: 'knight-blockade-fortress',
    name: 'Knight vs Two Connected Pawns',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'b',
    fen: '8/8/8/8/4k3/2n5/2PP4/3K4 b - - 0 1',
    goal: 'draw',
    surviveMoves: 12,
    summary: 'Freeze passed pawns with knight forks and king blockade to stop promotion.',
    tips: ['Plant your king in front of the pawns on dark squares', 'Keep your knight checking or attacking the rear pawn']
  },

  // ---- Expanded Foundations (+4 Drills) ----
  {
    id: 'queen-plus-pawn-mating-net',
    name: 'Queen & Pawn Corner Net',
    difficulty: 'Basic',
    tier: 'Foundations',
    side: 'w',
    fen: '6k1/8/5K2/6P1/8/8/8/3Q4 w - - 0 1',
    goal: 'mate',
    par: 6,
    summary: 'Use your advanced king and pawn to trap the defender on the back rank for a rapid Queen mate.',
    tips: ['Slide the queen onto the h-file or 7th rank to cut off escapes', 'Keep an eye on stalemate if the king gets boxed into h8']
  },
  {
    id: 'outside-passed-pawn-decoy',
    name: 'Outside Passed Pawn Decoy',
    difficulty: 'Basic',
    tier: 'Foundations',
    side: 'w',
    fen: '8/8/3k4/5p2/P2K1P2/8/8/8 w - - 0 1',
    goal: 'promote',
    par: 12,
    summary: 'Push the remote a-pawn to lure the enemy king away from the kingside, then raid the f5 pawn.',
    tips: ['Advance a5 at the right moment so Black must chase it', 'Once the enemy king commits to the queenside, strike Ke5 and harvest f5']
  },
  {
    id: 'pawn-race-tempo',
    name: 'Pawn Race with Check',
    difficulty: 'Basic',
    tier: 'Foundations',
    side: 'w',
    fen: '7k/8/8/p7/7P/8/2K5/8 w - - 0 1',
    goal: 'promote',
    par: 6,
    summary: 'Win a pure opposite-wing pawn race where pushing aggressively delivers promotion with tempo.',
    tips: ['Count tempos directly — h5 to h8 is just four moves', 'Do not waste a move chasing the a-pawn when your h-pawn promotes first']
  },
  {
    id: 'knight-stops-rook-pawn',
    name: 'Knight Barrier vs Rook Pawn',
    difficulty: 'Intermediate',
    tier: 'Foundations',
    side: 'b',
    fen: '8/8/8/6K1/7P/6n1/8/k7 b - - 0 1',
    goal: 'draw',
    surviveMoves: 12,
    summary: 'Use your lone knight from a distance to blockade the advancing rook pawn until help arrives.',
    tips: ['Aim the knight for f6 or f8/h7 to control the h7/h8 promotion squares', 'Give well-timed knight checks when the white king approaches your steed']
  },

  // ---- Expanded Technical Endings (+5 Drills) ----
  {
    id: 'opposite-bishops-fortress',
    name: 'Opposite-Colored Bishops Draw',
    difficulty: 'Intermediate',
    tier: 'Technical Endings',
    side: 'b',
    fen: '8/3k4/2b5/4PP2/8/4K3/3B4/8 b - - 0 1',
    goal: 'draw',
    surviveMoves: 14,
    summary: 'Hold a 2-pawn deficit by locking your king and light-squared bishop onto the dark-square blockade.',
    tips: ['Plant your king in front of the pawns on e7/d6', 'Keep your light-squared bishop patrolling the a2–g8 diagonal so neither pawn can advance safely']
  },
  {
    id: 'same-color-bishop-break',
    name: 'Same-Color Bishop Outflanking',
    difficulty: 'Intermediate',
    tier: 'Technical Endings',
    side: 'w',
    fen: '5b2/2k5/8/1P6/2P1K3/2B5/8/8 w - - 0 1',
    goal: 'promote',
    par: 14,
    summary: 'Shoulder the defending king out with your central king and dark-squared bishop to push the queenside duo.',
    tips: ['Advance Kd5 and drive Black off the dark blockade squares', 'Use Ba5+ to win crucial space before pushing c5 and b6']
  },
  {
    id: 'reti-geometry-study',
    name: 'Réti Dual-Threat Geometry',
    difficulty: 'Advanced',
    tier: 'Technical Endings',
    side: 'w',
    fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1',
    goal: 'draw',
    surviveMoves: 8,
    summary: 'Richard Réti’s immortal 1921 study: march diagonally toward BOTH the runaway h-pawn and your c-pawn at once.',
    tips: ['Play Kg7! — moving diagonally closes distance on h5 AND c6 simultaneously', 'Once Black must stop c6, step into the square of the h-pawn in time']
  },
  {
    id: 'trebuchet-zugzwang',
    name: 'Mutual Zugzwang Triangulation',
    difficulty: 'Intermediate',
    tier: 'Technical Endings',
    side: 'w',
    fen: '8/8/3p4/3P4/1k2K3/8/8/8 w - - 0 1',
    goal: 'promote',
    par: 10,
    summary: 'Step into the key square to hand the move—and the burden of zugzwang—directly to your opponent.',
    tips: ['Play Kd4 to reach the Trebuchet square, forcing Black’s king away from d6', 'Capture the d6 pawn and take the opposition ahead of your passed d-pawn']
  },
  {
    id: 'corner-rook-pawn-stalemate',
    name: 'Rook-Pawn Corner Stalemate',
    difficulty: 'Basic',
    tier: 'Technical Endings',
    side: 'b',
    fen: '7k/8/5K1P/8/8/8/8/8 b - - 0 1',
    goal: 'draw',
    surviveMoves: 8,
    summary: 'Hold a theoretically drawn rook-pawn ending from the defender’s perspective by guarding h8/g8.',
    tips: ['Keep shuffling between g8 and h8 in front of the pawn', 'If White plays Kg6, stay on h8 so h7 delivers instant stalemate']
  },

  // ---- Expanded Master Conversions (+6 Drills) ----
  {
    id: 'queen-vs-knight-pawn-7th',
    name: 'Queen vs 7th-Rank Knight Pawn',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'w',
    fen: '8/8/8/8/8/2k5/1p6/4K2Q w - - 0 1',
    goal: 'mate',
    par: 16,
    summary: 'Unlike rook or bishop pawns, a knight pawn on the 7th always loses to a Queen—force the enemy king onto b1 and close in.',
    tips: ['Give staircase checks to herd Black’s king in front of b2', 'Use every moment Black’s king sits on b1 to step your own king one square closer']
  },
  {
    id: 'queen-pawn-vs-queen-win',
    name: 'Queen & 7th-Rank Pawn Conversion',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'w',
    fen: '8/1P6/8/1K6/8/6q1/4Q3/6k1 w - - 0 1',
    goal: 'promote',
    par: 12,
    summary: 'Shield your king from perpetual checks while using cross-checks to escort the b7 pawn home.',
    tips: ['Look for Queen checks that force a Queen trade on your terms', 'Tuck your king behind the b7 pawn or open diagonals for discovered protection']
  },
  {
    id: 'bishop-knight-coordination',
    name: 'Minor-Piece Fork & Promotion',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'w',
    fen: '8/1n6/1Pk5/8/2N1KB2/8/8/8 w - - 0 1',
    goal: 'promote',
    par: 10,
    summary: 'Combine a bishop blockade with a decisive knight check to dislodge the defending knight and queen the b-pawn.',
    tips: ['Strike with Na5+ to fork the king and b7 knight immediately', 'If Black retreats, recapture on b7 with tempo and march to b8']
  },
  {
    id: 'crazy-rook-stalemate',
    name: 'Desperado Crazy Rook',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'b',
    fen: '7k/5K2/6Pp/7P/Q7/8/1r6/8 b - - 0 1',
    goal: 'draw',
    surviveMoves: 10,
    summary: 'Your king is boxed into stalemate in the corner—launch relentless checks with your “crazy rook” so White can never safely capture it.',
    tips: ['Keep checking along the 7th rank or b-file (`Rb7+`)', 'Whenever White threatens escape, aim checks where capturing the rook leaves Black completely stalemated']
  },
  {
    id: 'bishop-pawn-stalemate-defense',
    name: 'Bishop-Pawn Stalemate Defense',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'b',
    fen: '8/8/8/8/5Q2/2k5/2p5/6K1 b - - 0 1',
    goal: 'draw',
    surviveMoves: 12,
    summary: 'Survive a Queen vs 7th-rank c-pawn by dodging into the a1 corner where capturing the pawn triggers instant stalemate.',
    tips: ['Walk toward a1/b1 beside your c2 pawn rather than blocking c1 unless forced', 'Leave c2 undefended when tucked on a1—Qxc2 is stalemate!']
  },
  {
    id: 'underpromotion-knight-fork',
    name: 'Knight Underpromotion Fork',
    difficulty: 'Advanced',
    tier: 'Master Conversions',
    side: 'w',
    fen: '8/4P1k1/3q4/1P4K1/8/8/8/8 w - - 0 1',
    goal: 'mate',
    par: 14,
    summary: 'Promoting to a Queen lets Black escape with perpetual checks—promote to a Knight instead to fork King and Queen, then win with your b-pawn!',
    tips: ['Underpromote with e8=N+ to win the Queen on d6 on the very next move', 'After capturing d6, escort the b5 pawn cleanly to mate']
  }
];

/** The engine opponent for drills: strong, no deliberate blunders, quick replies. */
export const DRILL_OPPONENT: BotProfile = {
  id: 'drill-engine',
  name: 'Endgame Engine',
  avatar: '♚',
  // ≥3190 = Stockfish at full strength (built-in engine fallback uses depth 5)
  elo: 3600,
  depth: 5,
  blunderRate: 0,
  timeLimitMs: 500,
  quiescenceDepth: 3,
  description: 'Defends and attacks endgames accurately'
};

function countQueens(board: Chess, color: PieceColor): number {
  return board
    .board()
    .flat()
    .filter(sq => sq && sq.type === 'q' && sq.color === color).length;
}

export type DrillOutcome ={ status: 'success' | 'failed'; reason: string } | null;

/**
 * Decide whether a drill has finished after a move.
 * `userMovesMade` counts the user's own moves so far; `promotedBy` is the colour that just promoted (if any).
 */
export function evaluateDrill(
  drill: EndgameDrill,
  board: Chess,
  userMovesMade: number,
  promotedBy: PieceColor | null
): DrillOutcome {
  const me = drill.side;
  const them: PieceColor = me === 'w' ? 'b' : 'w';

  if (board.isCheckmate()) {
    const loser = board.turn();
    if (loser === them) {
      return drill.goal === 'draw'
        ? { status: 'success', reason: 'You even found a checkmate!' }
        : { status: 'success', reason: 'Checkmate!' };
    }
    return { status: 'failed', reason: 'You were checkmated.' };
  }

  if (drill.goal === 'promote' && promotedBy === me) {
    return { status: 'success', reason: 'Pawn promoted — winning technique complete.' };
  }

  if (drill.goal === 'draw') {
    if (board.isDraw() || board.isStalemate()) return { status: 'success', reason: 'Draw secured.' };
    // A pawn that queens only counts once you've had your reply (you may simply capture the new queen)
    if (board.turn() === them && countQueens(board, them) > countQueens(new Chess(drill.fen), them)) {
      return { status: 'failed', reason: 'The pawn queened.' };
    }
    if (drill.surviveMoves && userMovesMade >= drill.surviveMoves) {
      return { status: 'success', reason: `Held for ${drill.surviveMoves} moves — the draw is safe.` };
    }
    return null;
  }

  // mate / promote goals
  if (board.isStalemate()) return { status: 'failed', reason: 'Stalemate — the win slipped away.' };
  if (board.isInsufficientMaterial()) return { status: 'failed', reason: 'Not enough material left to win.' };
  if (board.isDraw()) return { status: 'failed', reason: 'The game was drawn.' };
  return null;
}

/** 3 stars at or under par, 2 within 1.5× par, otherwise 1. Draw drills: 3 stars for a clean hold. */
export function starsFor(drill: EndgameDrill, userMovesMade: number, hintsUsed: number): number {
  let stars = 3;
  if (drill.par) {
    if (userMovesMade > drill.par * 1.5) stars = 1;
    else if (userMovesMade > drill.par) stars = 2;
  }
  return Math.max(1, stars - hintsUsed);
}

export const ENDGAME_PROGRESS_KEY = 'gm_endgame_drill_progress';

export interface DrillProgress {
  bestStars: number;
  completions: number;
}

export function loadDrillProgress(): Record<string, DrillProgress> {
  try {
    const raw = localStorage.getItem(ENDGAME_PROGRESS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, DrillProgress>) : {};
  } catch {
    return {};
  }
}

export function saveDrillProgress(progress: Record<string, DrillProgress>) {
  try {
    localStorage.setItem(ENDGAME_PROGRESS_KEY, JSON.stringify(progress));
    notifyProgressUpdated();
  } catch {
    // storage unavailable
  }
}

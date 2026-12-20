import { Chess } from 'chess.js';
import { PieceColor } from '../types/chess';
import { winChanceFromCp } from './chessEngine';
import { detectOpening, isSanSequenceInOpeningBook } from './openings';
import { notifyProgressUpdated } from './progressEvents';

/** A main line to drill in the Opening Trainer. The user plays `side`; the trainer plays the other side's book replies. */
export interface RepertoireLine {
  id: string;
  name: string;
  eco: string;
  side: PieceColor;
  moves: string[];
  summary: string;
  ideas: string[];
  isCustom?: boolean;
  createdAt?: string;
}

export const OPENING_REPERTOIRE: RepertoireLine[] = [
  // ---- Play as White ----
  {
    id: 'italian-pianissimo',
    name: 'Italian Game: Giuoco Pianissimo',
    eco: 'C50',
    side: 'w',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O', 'Re1', 'a6', 'Bb3', 'Ba7'],
    summary: 'A slow, solid Italian: build with c3 and d3, castle, then manoeuvre before breaking with d4.',
    ideas: ['c3 prepares a later d4 and gives the bishop a b3 retreat', 'Re1 supports e4 and the Nbd2–f1–g3 manoeuvre']
  },
  {
    id: 'ruy-lopez-closed',
    name: 'Ruy Lopez: Closed',
    eco: 'C84',
    side: 'w',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3'],
    summary: 'Pressure on e5 through the c6 knight, then a slow central build-up with c3 and h3.',
    ideas: ['Bb5 pins down the e5 defender', 'h3 stops …Bg4 before White plays d4']
  },
  {
    id: 'qgd-classical',
    name: "Queen's Gambit Declined",
    eco: 'D63',
    side: 'w',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'Nbd7', 'Rc1', 'c6', 'Bd3'],
    summary: 'Classical queen-side pressure: pin the f6 knight and aim the rook at the c-file.',
    ideas: ['Bg5 pins the knight that defends d5', 'Rc1 prepares play on the half-open c-file after cxd5']
  },
  {
    id: 'london-system',
    name: 'London System',
    eco: 'D02',
    side: 'w',
    moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6', 'Bg3', 'O-O', 'Bd3'],
    summary: 'A system setup: bishop out to f4 before e3, then the pyramid c3–d4–e3.',
    ideas: ['Develop the dark-squared bishop before locking it in with e3', 'Bg3 keeps the bishop when Black offers …Bd6']
  },
  {
    id: 'scotch-game',
    name: 'Scotch Game: Mieses',
    eco: 'C45',
    side: 'w',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7', 'Qe2', 'Nd5', 'c4'],
    summary: 'Open the centre at once with d4, then gain space with e5 and c4.',
    ideas: ['Nxc6 doubles Black’s pawns', 'e5 and c4 kick the knight and grab space']
  },
  {
    id: 'english-reversed-dragon',
    name: 'English Opening: Reversed Dragon',
    eco: 'A29',
    side: 'w',
    moves: ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5', 'cxd5', 'Nxd5', 'Bg2', 'Nb6', 'Nf3', 'Nc6', 'O-O', 'Be7'],
    summary: 'A Sicilian Dragon with an extra tempo: fianchetto and pressure down the long diagonal.',
    ideas: ['The g2 bishop eyes b7 and the queen-side', 'cxd5 trades a wing pawn for Black’s centre pawn']
  },

  // ---- Play as Black ----
  {
    id: 'sicilian-najdorf',
    name: 'Sicilian Defense: Najdorf',
    eco: 'B90',
    side: 'b',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3', 'Be6', 'f3', 'Be7'],
    summary: 'The sharpest Sicilian: …a6 keeps pieces off b5, then …e5 grabs central space.',
    ideas: ['…a6 prepares …e5 and …b5', '…Be6 contests d5, the key square of the structure']
  },
  {
    id: 'caro-kann-classical',
    name: 'Caro-Kann: Classical',
    eco: 'B19',
    side: 'b',
    moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7', 'h5', 'Bh7', 'Bd3', 'Bxd3', 'Qxd3'],
    summary: 'Solid and sound: develop the light-squared bishop outside the pawn chain before …e6.',
    ideas: ['…Bf5 gets the "bad" bishop out early', '…h6 gives the bishop a safe retreat on h7']
  },
  {
    id: 'french-advance',
    name: 'French Defense: Advance',
    eco: 'C02',
    side: 'b',
    moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'a3', 'c4', 'Nbd2', 'Na5'],
    summary: 'Attack White’s pawn chain at its base with …c5, …Nc6 and …Qb6.',
    ideas: ['Pressure on d4 is the whole plan', '…c4 and …Na5 clamp the queen-side and eye b3']
  },
  {
    id: 'kings-indian-classical',
    name: "King's Indian Defense: Classical",
    eco: 'E97',
    side: 'b',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7'],
    summary: 'Let White take the centre, then strike with …e5 and attack on the king-side.',
    ideas: ['…e5 challenges the big centre', 'After d5, …Ne7 heads for the …f5 king-side push']
  },
  {
    id: 'slav-main',
    name: 'Slav Defense: Main Line',
    eco: 'D17',
    side: 'b',
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5', 'e3', 'e6', 'Bxc4', 'Bb4', 'O-O', 'O-O'],
    summary: 'Support d5 with a pawn, take on c4, and develop the light-squared bishop before …e6.',
    ideas: ['…c6 keeps the c8 bishop’s diagonal open', '…Bb4 pins and pressures e4']
  },
  {
    id: 'scandinavian-main',
    name: 'Scandinavian Defense: Main Line',
    eco: 'B01',
    side: 'b',
    moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'c6', 'Bc4', 'Bf5', 'Bd2', 'e6'],
    summary: 'Challenge e4 immediately; the queen settles on a5 and Black builds a Caro-like setup.',
    ideas: ['…Qa5 avoids losing time and pins along the a5–e1 diagonal', '…c6 gives the queen a retreat and supports d5']
  },
  // ---- Expanded White Repertoire ----
  {
    id: 'vienna-gambit',
    name: 'Vienna Gambit: Main Line',
    eco: 'C29',
    side: 'w',
    moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5', 'Nxe4', 'Nf3', 'Bc5', 'd4', 'Bb4', 'Bd2', 'Nxd2', 'Qxd2'],
    summary: 'Strike the kingside immediately with f4 while keeping the central d4 advance ready.',
    ideas: ['fxe5 kicks the knight or forces central concessions', 'Qxd2 connects rooks and safeguards queenside castling']
  },
  {
    id: 'evans-gambit',
    name: 'Italian: Evans Gambit',
    eco: 'C52',
    side: 'w',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5', 'd4', 'exd4', 'O-O', 'Nge7', 'cxd4'],
    summary: 'Sacrifice the b-pawn to gain two central tempi with c3 and d4 and rapid open files.',
    ideas: ['c3 and d4 build an overpowering pawn center', 'Ba3 stops Black from castling on the kingside']
  },
  {
    id: 'fried-liver-line',
    name: 'Italian: Knight Attack (Ng5)',
    eco: 'C57',
    side: 'w',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5', 'Bb5+', 'c6', 'dxc6', 'bxc6', 'Be2'],
    summary: 'Test Black’s Two Knights Defense immediately by swarming f7 with Ng5.',
    ideas: ['Black must sacrifice a pawn after Na5 Bb5+ c6', 'Keep the extra pawn cleanly while pushing Black’s pieces back']
  },
  {
    id: 'catalan-open',
    name: 'Catalan Opening: Open Mainline',
    eco: 'E04',
    side: 'w',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4', 'Nf3', 'Be7', 'O-O', 'O-O', 'Qc2', 'a6', 'Qxc4'],
    summary: 'Combine queen’s gambit pressure with a razor-sharp light-squared fianchetto bishop.',
    ideas: ['Bg2 slices across the entire queenside diagonal', 'Qc2 recovers c4 smoothly with active piece play']
  },
  {
    id: 'jobava-london',
    name: 'Jobava London System',
    eco: 'D00',
    side: 'w',
    moves: ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4', 'e6', 'Nb5', 'Bd6', 'Nxd6+', 'cxd6', 'e3', 'O-O', 'Nf3', 'Nc6'],
    summary: 'An aggressive twist on the London using Nc3 and Nb5 to target c7 and dark squares.',
    ideas: ['Nc3-b5 threatens the awkward Nxc7 fork', 'Follow up with h3, g4, or c4 depending on Black’s setup']
  },
  {
    id: 'birds-opening-main',
    name: "Bird's Opening: Classical Dutch Reversed",
    eco: 'A03',
    side: 'w',
    moves: ['f4', 'd5', 'Nf3', 'Nf6', 'e3', 'g6', 'b3', 'Bg7', 'Bb2', 'O-O', 'Be2', 'c5', 'O-O', 'Nc6'],
    summary: 'Clamp e5 from move 1 and aim a battery down the a1–h8 diagonal toward Black’s king.',
    ideas: ['Control e5 permanently with f4, Nf3, and Bb2', 'Bring the queen to e1-h4 for a kingside storm']
  },
  // ---- Expanded Black Repertoire ----
  {
    id: 'sicilian-dragon-yugoslav',
    name: 'Sicilian Dragon: Yugoslav Setup',
    eco: 'B77',
    side: 'b',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6'],
    summary: 'Fianchetto the dark-squared bishop and unleash ferocious counterplay down the c-file.',
    ideas: ['Bg7 targets White’s queenside castled king', 'Look for …Rxc3 exchange sacrifices at the right moment']
  },
  {
    id: 'sicilian-alapin-counter',
    name: 'Sicilian Alapin: 2...Nf6 Counter',
    eco: 'B22',
    side: 'b',
    moves: ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Nf3', 'Nc6', 'cxd4', 'd6', 'Bc4', 'Nb6', 'Bb5'],
    summary: 'Challenge White’s c3 setup head-on by attacking e4 and undermining the d4-e5 chain.',
    ideas: ['…d6 chips away at White’s overextended e5 pawn', 'Play actively against the isolated d4 pawn']
  },
  {
    id: 'french-winawer',
    name: 'French Defense: Winawer Poisoned Pawn',
    eco: 'C18',
    side: 'b',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3', 'Ne7', 'Qg4', 'Qc7'],
    summary: 'Shatter White’s queenside structure in exchange for dark-square kingside tension.',
    ideas: ['…c5 and …Nc6 pile onto d4', 'After bxc3, exploit the static doubled c-pawns in any endgame']
  },
  {
    id: 'nimzo-indian-rubinstein',
    name: 'Nimzo-Indian: Rubinstein Classical',
    eco: 'E54',
    side: 'b',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5', 'O-O', 'dxc4', 'Bxc4'],
    summary: 'Pin the c3 knight immediately and strike the center dynamically with …d5 and …c5.',
    ideas: ['…Bb4 prevents e4 and fights for central control', '…cxd4 and …b6 open lines for the light-squared bishop']
  },
  {
    id: 'benko-gambit',
    name: 'Benko Gambit Accepted',
    eco: 'A57',
    side: 'b',
    moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'cxb5', 'a6', 'bxa6', 'g6', 'Nc3', 'Bxa6', 'e4', 'Bxf1', 'Kxf1'],
    summary: 'Give up a flank pawn for permanent queenside pressure along the open a- and b-files.',
    ideas: ['Trade off White’s light-squared bishop cleanly with …Bxf1', 'Double rooks on the a- and b-files for endless endgame pressure']
  },
  {
    id: 'petrov-classical',
    name: 'Petrov Defense: Classical Main Line',
    eco: 'C42',
    side: 'b',
    moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3', 'Nc6', 'O-O', 'Be7'],
    summary: 'Rock-solid symmetrical counterattack neutralizing White’s 1.e4 initiative from move 2.',
    ideas: ['Always kick White’s e5 knight with …d6 before taking on e4', 'Anchor the e4 knight or trade smoothly toward equality']
  }
];

/** Per-line progress, persisted in localStorage. */
export interface OpeningProgress {
  attempts: number;
  perfectDrills: number;
  lastPracticed?: string;
  intervalDays?: number;
  easeFactor?: number;
  streak?: number;
  nextReviewDate?: string;
}

export const OPENING_PROGRESS_KEY = 'gm_opening_trainer_progress';
export const CUSTOM_REPERTOIRE_KEY = 'gm_custom_opening_repertoire';
export const MASTERY_TARGET = 3;

export function loadOpeningProgress(): Record<string, OpeningProgress> {
  try {
    const raw = localStorage.getItem(OPENING_PROGRESS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, OpeningProgress>) : {};
  } catch {
    return {};
  }
}

export function saveOpeningProgress(progress: Record<string, OpeningProgress>) {
  try {
    localStorage.setItem(OPENING_PROGRESS_KEY, JSON.stringify(progress));
    notifyProgressUpdated();
  } catch {
    // storage full or unavailable — progress just won't persist
  }
}

export function loadCustomRepertoire(): RepertoireLine[] {
  try {
    const raw = localStorage.getItem(CUSTOM_REPERTOIRE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RepertoireLine[];
    return Array.isArray(parsed)
      ? parsed.filter(l => l && l.id && l.name && Array.isArray(l.moves) && l.moves.length >= 2)
      : [];
  } catch {
    return [];
  }
}

export function saveCustomRepertoire(lines: RepertoireLine[]) {
  try {
    localStorage.setItem(CUSTOM_REPERTOIRE_KEY, JSON.stringify(lines));
    notifyProgressUpdated();
  } catch {
    // ignore storage quota errors
  }
}

/** Parses raw PGN or space-separated SAN text into validated legal SAN moves from the starting position. */
export function parseSanOrPgnMoves(rawText: string): { moves: string[]; error?: string } {
  const cleaned = rawText
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+\.(\.\.)?/g, ' ')
    .replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, ' ')
    .trim();

  if (!cleaned) {
    return { moves: [], error: 'Enter at least 2 chess moves (e.g. 1. e4 c5 2. Nf3 d6).' };
  }

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const board = new Chess();
  const validated: string[] = [];

  for (const tok of tokens) {
    const normalized = tok.replace(/[?!]+$/g, '');
    try {
      const m = board.move(normalized);
      validated.push(m.san);
    } catch {
      return { moves: [], error: `Could not parse move "${tok}" at ply ${validated.length + 1}.` };
    }
  }

  if (validated.length < 2) {
    return { moves: [], error: 'Add at least 2 moves (1 full opening turn) to save a repertoire line.' };
  }

  return { moves: validated };
}

function toIsoDateKey(date: Date): string {
  return date.toISOString().split('T')[0];
}

/**
 * Updates Opening Trainer spaced-repetition cadence using SuperMemo SM-2 rules
 * while preserving `attempts` and `perfectDrills` counters.
 */
export function scheduleOpeningSm2(
  prev: OpeningProgress | undefined,
  mistakes: number,
  isDrill: boolean,
  now: Date = new Date()
): OpeningProgress {
  const clean = isDrill && mistakes === 0;
  const attempts = (prev?.attempts ?? 0) + 1;
  const perfectDrills = (prev?.perfectDrills ?? 0) + (clean ? 1 : 0);
  const todayKey = toIsoDateKey(now);

  if (!isDrill) {
    return {
      attempts,
      perfectDrills,
      lastPracticed: todayKey,
      intervalDays: prev?.intervalDays ?? 0,
      easeFactor: prev?.easeFactor ?? 2.5,
      streak: prev?.streak ?? 0,
      nextReviewDate: prev?.nextReviewDate ?? todayKey
    };
  }

  const quality = mistakes === 0 ? 5 : mistakes === 1 ? 3 : 1;
  const prevEf = typeof prev?.easeFactor === 'number' ? prev.easeFactor : 2.5;
  const nextEf = Math.max(1.3, Number((prevEf + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2)));
  const prevStreak = prev?.streak ?? 0;
  const nextStreak = quality >= 3 ? prevStreak + 1 : 0;

  let intervalDays = 1;
  if (quality < 3) {
    intervalDays = 1;
  } else if (nextStreak === 1) {
    intervalDays = 1;
  } else if (nextStreak === 2) {
    intervalDays = 6;
  } else {
    intervalDays = Math.max(1, Math.round((prev?.intervalDays ?? 6) * nextEf));
  }

  const nextDate = new Date(now);
  nextDate.setUTCDate(nextDate.getUTCDate() + intervalDays);

  return {
    attempts,
    perfectDrills,
    lastPracticed: todayKey,
    intervalDays,
    easeFactor: nextEf,
    streak: nextStreak,
    nextReviewDate: toIsoDateKey(nextDate)
  };
}

export function isOpeningLineDue(progress: OpeningProgress | undefined, now: Date = new Date()): boolean {
  if (!progress || !progress.nextReviewDate) return true;
  return progress.nextReviewDate <= toIsoDateKey(now);
}

export type OpeningDeviationVerdict = 'book_sideline' | 'playable' | 'inaccuracy' | 'mistake';

export interface OpeningDeviationEvaluation {
  playedSan: string;
  expectedSan: string;
  inEcoBook: boolean;
  matchedEco?: string;
  matchedOpeningName?: string;
  verdict: OpeningDeviationVerdict;
  evalAfterWhiteCp: number;
  winLossPct: number;
  bestReplySan?: string;
}

/**
 * Classifies an off-repertoire opening deviation against the curated ECO tree
 * and live engine Win% evaluation on the unified 0.00368208 curve.
 */
export function evaluateOpeningDeviation(params: {
  historySans: string[];
  playedSan: string;
  expectedSan: string;
  moverColor: PieceColor;
  evalBeforeWhiteCp: number;
  evalAfterWhiteCp: number;
  bestReplySan?: string;
}): OpeningDeviationEvaluation {
  const { historySans, playedSan, expectedSan, moverColor, evalBeforeWhiteCp, evalAfterWhiteCp, bestReplySan } = params;
  const candidateSequence = [...historySans, playedSan];
  const inEcoBook = isSanSequenceInOpeningBook(candidateSequence);
  const openingMatch = inEcoBook ? detectOpening(candidateSequence) : null;

  const whiteWinBefore = winChanceFromCp(evalBeforeWhiteCp);
  const whiteWinAfter = winChanceFromCp(evalAfterWhiteCp);
  const moverWinBefore = moverColor === 'w' ? whiteWinBefore : 100 - whiteWinBefore;
  const moverWinAfter = moverColor === 'w' ? whiteWinAfter : 100 - whiteWinAfter;
  const winLossPct = Math.max(0, Number((moverWinBefore - moverWinAfter).toFixed(1)));

  let verdict: OpeningDeviationVerdict = 'playable';
  if (inEcoBook && winLossPct <= 15) {
    verdict = 'book_sideline';
  } else if (winLossPct > 15) {
    verdict = 'mistake';
  } else if (winLossPct > 5) {
    verdict = 'inaccuracy';
  }

  return {
    playedSan,
    expectedSan,
    inEcoBook,
    matchedEco: openingMatch?.eco,
    matchedOpeningName: openingMatch?.name,
    verdict,
    evalAfterWhiteCp,
    winLossPct,
    bestReplySan
  };
}


import { Chess, Square } from 'chess.js';
import { PROGRESS_EVENT } from './progressEvents';
import { COURSES_PROGRESS_KEY, COURSE_LIBRARY_COUNT } from './courseMeta';

export { COURSES_PROGRESS_KEY, COURSE_LIBRARY_COUNT };

export type CourseCategory = 'Openings' | 'Tactics' | 'Strategy' | 'Endgames' | 'Classics';
export type CourseLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Master';

export interface CourseChapter {
  id: string;
  title: string;
  concept: string;
  startFen: string;
  studentColor: 'w' | 'b';
  moves: string[];
  notes: Record<number, string>;
  takeaway: string;
  /** Optional ply index from which Implement sparring begins (defaults to after first 2 plies or end of chapter setup). */
  implementStartPly?: number;
}

export interface CourseBook {
  id: string;
  title: string;
  author: string;
  year: number;
  category: CourseCategory;
  level: CourseLevel;
  tagline: string;
  accentHex: string;
  chapters: CourseChapter[];
}

export interface ChapterProgressRecord {
  learned: boolean;
  streak: number;
  easeFactor: number;
  intervalDays: number;
  lastReviewedAt: string | null;
  dueAt: string | null;
  attempts: number;
  cleanRecalls: number;
  implementWins: number;
}

export type CoursesProgressMap = Record<string, ChapterProgressRecord>;

const STD_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const COURSE_LIBRARY: CourseBook[] = [
  // ===================== 1. STRATEGY (6 BOOKS) =====================
  {
    id: 'book-my-system',
    title: 'My System',
    author: 'Aron Nimzowitsch',
    year: 1925,
    category: 'Strategy',
    level: 'Intermediate',
    tagline: 'Overprotection, blockading passed pawns, and outpost domination.',
    accentHex: '#C6F432',
    chapters: [
      {
        id: 'ch-blockade-outpost',
        title: '01. Blockading the Isolated Queen Pawn',
        concept: 'Place a knight directly in front of an isolated pawn so it cannot push and your minor piece radiates into both flanks.',
        startFen: '2rq1rk1/pp2bppp/4pn2/3p4/3P4/2NBPN2/PP3PPP/2RQ1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Ne5', 'Nd7', 'Nxd7', 'Qxd7', 'Qb3'],
        notes: {
          0: 'Anchor a knight on e5 or blockade d4/d5 immediately before Black swaps pieces cleanly.',
          2: 'Eliminate the challenger fighting for the outpost and maintain pressure on b7 and d5.',
          4: 'Eye b7 and keep the dark-squared diagonal alive while controlling the c-file.'
        },
        takeaway: 'Never let an isolated pawn advance for free—arrest it with a piece blockade first.',
        implementStartPly: 2
      },
      {
        id: 'ch-seventh-rank',
        title: '02. Doubling Rooks on the 7th Rank',
        concept: 'Seize the open file and penetrate to the seventh rank where enemy pawns stand undefended.',
        startFen: '2r3k1/pp3ppp/4p3/3p4/3P4/4P3/PP3PPP/2R3K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Rc7', 'Rxc7', 'Kf1'],
        notes: {
          0: 'Occupy the open c-file and challenge the 7th rank immediately.',
          2: 'In rook and pawn endgames, centralize the king once rooks exit.'
        },
        takeaway: 'Open files exist to infiltrate the 7th and 8th ranks, not just to trade passively.',
        implementStartPly: 0
      }
    ]
  },
  {
    id: 'book-reassess-chess',
    title: 'How to Reassess Your Chess',
    author: 'Jeremy Silman',
    year: 1986,
    category: 'Strategy',
    level: 'Intermediate',
    tagline: 'Read board imbalances cleanly and steer play toward your best squares.',
    accentHex: '#38BDF8',
    chapters: [
      {
        id: 'ch-good-knight-bad-bishop',
        title: '01. Exploiting a Locked Bad Bishop',
        concept: 'Lock enemy pawns onto the color of their bishop and route your knight toward weak opposite-color outposts.',
        startFen: 'r3k2r/pp1qbppp/2p1pn2/3p4/2PP4/2N1PN2/PP2BPPP/R2Q1RK1 w kq - 0 1',
        studentColor: 'w',
        moves: ['c5', 'O-O', 'b4'],
        notes: {
          0: 'Fix Black’s light-squared structure and launch queenside space before Black breaks with ...c5.',
          2: 'Expand smoothly on the queenside with a4-b5 to create a permanent weak c6 pawn.'
        },
        takeaway: 'When your opponent has a hemmed-in bishop, lock the center and attack on their weak wing.',
        implementStartPly: 1
      },
      {
        id: 'ch-half-open-pressure',
        title: '02. Targeting Backward Pawns',
        concept: 'Pile heavy pieces onto an unguarded backward pawn before the defender can liquidate it.',
        startFen: 'r4rk1/pp2ppbp/2np1np1/8/3NP3/2N1B3/PPPQ1PPP/R4RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Rad1', 'Ng4', 'Nxc6', 'bxc6', 'Bd4'],
        notes: {
          0: 'Overprotect d4 and aim down the half-open d-file at d6.',
          2: 'Damage Black’s queenside structure and seize the long dark diagonal.',
          4: 'Trade off the strong dark-squared dragon bishop so Black’s king weakens.'
        },
        takeaway: 'Target fixed pawn weaknesses patiently and eliminate the opponent’s finest defender.',
        implementStartPly: 2
      }
    ]
  },
  {
    id: 'book-pawn-structure',
    title: 'Pawn Structure Chess',
    author: 'Andrew Soltis',
    year: 1976,
    category: 'Strategy',
    level: 'Intermediate',
    tagline: 'Master the Carlsbad minority attack, Maroczy bind, and central breaks.',
    accentHex: '#F97316',
    chapters: [
      {
        id: 'ch-minority-attack',
        title: '01. The Carlsbad Minority Attack',
        concept: 'Push a2-a4 and b4-b5 against Black’s c6/d5 pawn wall to shatter the queenside into backward c6 or isolated d5 weaknesses.',
        startFen: 'r2q1rk1/pp1nbppp/2p1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Rb1', 'Re8', 'b4', 'Bd6', 'b5'],
        notes: {
          0: 'Prepare b2-b4-b5 with rook support behind the b-pawn.',
          2: 'Begin marching the minority pawns to provoke structural concessions.',
          4: 'Hit c6 immediately; capturing creates an isolated c6 pawn, pushing leaves holes.'
        },
        takeaway: 'Attack a three-pawn wall with two pawns to manufacture an endgame target.',
        implementStartPly: 2
      },
      {
        id: 'ch-e4-break-qgd',
        title: '02. Centralizing with e3-e4',
        concept: 'Support the central break e4 when the opponent focuses exclusively on queenside defense.',
        startFen: 'r2q1rk1/pp2bppp/2p1pn2/3p4/3P4/2NBPN2/PPQ2PPP/R3R1K1 w - - 0 1',
        studentColor: 'w',
        moves: ['e4', 'dxe4', 'Nxe4'],
        notes: {
          0: 'Seize central space cleanly when Black cannot maintain control of e4.',
          2: 'Open lines toward h7 and gain dynamic piece play.'
        },
        takeaway: 'Always compare wing operations against the central e4/e5 counter-break.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-positional-handbook',
    title: 'Positional Chess Handbook',
    author: 'Israel Gelfer',
    year: 1991,
    category: 'Strategy',
    level: 'Advanced',
    tagline: 'Space advantage, prophylaxis, and neutralizing dynamic counterplay.',
    accentHex: '#10B981',
    chapters: [
      {
        id: 'ch-prophylaxis-a4',
        title: '01. Restraining Enemy Break Moves',
        concept: 'Play a2-a4 to prevent ...b5 queenside expansion before launching your own central plan.',
        startFen: 'r1bq1rk1/1p1nbppp/p2ppn2/8/2PNP3/2N1B3/PP2BPPP/R2Q1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['a4', 'b6', 'f4', 'Bb7', 'Bf3'],
        notes: {
          0: 'Clamp down on ...b5 before pushing f2-f4.',
          2: 'Now that queenside counterplay is restrained, advance smoothly on the kingside.',
          4: 'Guard e4 firmly while preparing Qe1-h4.'
        },
        takeaway: 'Prophylaxis first, attack second: deny counterplay before committing pawns.',
        implementStartPly: 2
      }
    ]
  },
  {
    id: 'book-secrets-modern',
    title: 'Secrets of Modern Chess Strategy',
    author: 'John Watson',
    year: 1998,
    category: 'Strategy',
    level: 'Advanced',
    tagline: 'Dynamic imbalances, flank pawn storms, and modern exchange sacrifices.',
    accentHex: '#A855F7',
    chapters: [
      {
        id: 'ch-harry-attack',
        title: '01. Flank Storm with h2-h4',
        concept: 'Use early h4-h5 thrusts to prize open files even before castling.',
        startFen: 'r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR1B1R w - - 0 1',
        studentColor: 'w',
        moves: ['h4', 'Nxd4', 'Bxd4', 'Be6', 'h5'],
        notes: {
          0: 'Strike straight toward Black’s g6 fianchetto hook.',
          2: 'Keep the dark-squared bishop poised to trade off g7.',
          4: 'Crack open the h-file or force weakening captures.'
        },
        takeaway: 'A fianchetto pawn on g6 creates an immediate contact hook for h4-h5.',
        implementStartPly: 2
      }
    ]
  },
  {
    id: 'book-think-like-gm',
    title: 'Think Like a Grandmaster',
    author: 'Alexander Kotov',
    year: 1971,
    category: 'Strategy',
    level: 'Advanced',
    tagline: 'Disciplined candidate move lists and single-pass tree calculation.',
    accentHex: '#EC4899',
    chapters: [
      {
        id: 'ch-candidate-moves',
        title: '01. Finding Quiet Candidate Moves',
        concept: 'Before settling on routine exchanges, inspect every forcing check and quiet improving move once cleanly.',
        startFen: 'r2q1rk1/pp2bppp/2n1bn2/3p4/3P4/2NBPN2/PP1B1PPP/R2Q1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Rc1', 'Rc8', 'Qb3'],
        notes: {
          0: 'Improve your rook to the half-open c-file first before declaring a flank plan.',
          2: 'Ask questions of b7 while connecting rooks and eyeing a3/b5.'
        },
        takeaway: 'List 2–3 candidate moves before calculating any variation deeply.',
        implementStartPly: 1
      }
    ]
  },

  // ===================== 2. TACTICS (6 BOOKS) =====================
  {
    id: 'book-art-of-attack',
    title: 'The Art of Attack in Chess',
    author: 'Vladimir Vuković',
    year: 1965,
    category: 'Tactics',
    level: 'Intermediate',
    tagline: 'Master the Greek Gift Bxh7+, classic focal points, and king hunts.',
    accentHex: '#F97316',
    chapters: [
      {
        id: 'ch-greek-gift',
        title: '01. The Classic Greek Gift (Bxh7+)',
        concept: 'When Black lacks a knight on f6 and White controls e5/g5/h5, Bxh7+ Kx Ng5+ Qh5 wins by force.',
        startFen: 'r1bq1rk1/pppn1ppp/4p3/3pP3/3P4/2NB1N2/PPP2PPP/R1BQ1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Bxh7+', 'Kxh7', 'Ng5+', 'Kg8', 'Qh5'],
        notes: {
          0: 'Sacrifice on h7 while no defender protects h7 cleanly.',
          2: 'Bring the knight in with tempo; Black faces mate threats or heavy losses.',
          4: 'Threaten Qh7# and Qxf7+ simultaneously.'
        },
        takeaway: 'Check four conditions before Bxh7+: knight reaches g5, queen reaches h5, e-pawn denies f6, no bishop guards h7.',
        implementStartPly: 2
      },
      {
        id: 'ch-f7-destruction',
        title: '02. Demolishing the Weak f7 Square',
        concept: 'Coordinate bishop and knight sacrifices against an uncastled central king.',
        startFen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 1',
        studentColor: 'w',
        moves: ['Bg5', 'h6', 'Bh4', 'Be7', 'Nc3'],
        notes: {
          0: 'Pin the f6 knight before Black settles safely.',
          2: 'Maintain pressure on the pin rather than relieving tension prematurely.',
          4: 'Deploy the final minor piece toward d5.'
        },
        takeaway: 'Pins win games when you pile additional pieces onto the pinned defender.',
        implementStartPly: 2
      }
    ]
  },
  {
    id: 'book-woodpecker-method',
    title: 'The Woodpecker Method',
    author: 'Axel Smith & Hans Tikkanen',
    year: 2018,
    category: 'Tactics',
    level: 'Intermediate',
    tagline: 'Spaced tactical pattern conditioning through repeatable forcing motifs.',
    accentHex: '#EF4444',
    chapters: [
      {
        id: 'ch-knight-fork-attraction',
        title: '01. Attraction + Knight Royal Fork',
        concept: 'Lure a key defender onto a square aligned with the king so a knight fork harvests material.',
        startFen: 'r2q2k1/pp3ppp/2p5/3p4/3P4/2N5/PP2QPPP/4R1K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Qe7', 'Qxe7', 'Rxe7'],
        notes: {
          0: 'Trade queens into an overwhelmingly active 7th-rank rook endgame.',
          2: 'Seize the 7th rank cleanly with tempo against b7 and f7.'
        },
        takeaway: 'Simplifying into a winning rook invasion is a crucial tactical finish.',
        implementStartPly: 0
      },
      {
        id: 'ch-discovered-tempo',
        title: '02. Discovered Check Tempo',
        concept: 'Use a discovered check to win a loose piece on the opposite flank.',
        startFen: '3r2k1/pp3ppp/8/3b4/8/2N1B3/PP3PPP/3R2K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Nxd5', 'Rxd5', 'Rxd5'],
        notes: {
          0: 'Eliminate the centralized bishop first—the back rank prevents Black from holding cleanly if misplayed.',
          2: 'Convert a clean minor-piece-ahead endgame.'
        },
        takeaway: 'Always verify back-rank pins before capturing central minor pieces.',
        implementStartPly: 0
      }
    ]
  },
  {
    id: 'book-bobby-fischer',
    title: 'Bobby Fischer Teaches Chess',
    author: 'Bobby Fischer',
    year: 1966,
    category: 'Tactics',
    level: 'Beginner',
    tagline: 'Sharp back-rank mates, smothered patterns, and decisive finishing blows.',
    accentHex: '#F59E0B',
    chapters: [
      {
        id: 'ch-back-rank-deflection',
        title: '01. Back-Rank Deflection Strike',
        concept: 'Overload or deflect the back-rank rook defender so your remaining heavy piece mates cleanly.',
        startFen: '3r2k1/5ppp/8/8/8/8/5PPP/3QR1K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Qxd8#'],
        notes: {
          0: 'Trade straight through the sole defender of the 8th rank for checkmate.'
        },
        takeaway: 'Whenever the enemy king lacks luft (escape square), check back-rank captures first.',
        implementStartPly: 0
      },
      {
        id: 'ch-luft-clearance',
        title: '02. Rook & Knight Back-Rank Combo',
        concept: 'Force the enemy rook off the back file before delivering Re8#.',
        startFen: '5rk1/5ppp/8/8/8/7N/5PPP/4R1K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Ng5', 'h6', 'Ne4'],
        notes: {
          0: 'Bring the knight closer to e4/f6 to attack key defensive squares.',
          2: 'Route toward d6/f6 to coordinate with e-file pressure.'
        },
        takeaway: 'Knights + Rooks generate unexpected back-rank mating nets.',
        implementStartPly: 0
      }
    ]
  },
  {
    id: 'book-1001-checkmates',
    title: '1001 Deadly Checkmates',
    author: 'John Nunn',
    year: 2011,
    category: 'Tactics',
    level: 'Beginner',
    tagline: 'Anastasia’s Mate, Boden’s Mate, Arabian Mate, and battery patterns.',
    accentHex: '#FB7185',
    chapters: [
      {
        id: 'ch-anastasia-mate',
        title: '01. Anastasia’s Mate Pattern',
        concept: 'Check with the knight to force the king to the corner, seal g8/g6, sacrifice the queen on h7, and finish down the h-file.',
        startFen: '5rk1/5ppp/8/3N3Q/8/4R3/5PPP/6K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Ne7+', 'Kh8', 'Qxh7+', 'Kxh7', 'Rh3#'],
        notes: {
          0: 'Check on e7! Black is forced into the h8 corner while e7 seals g8 and g6.',
          2: 'Drag the king onto the open h-file with a classic queen decoy sacrifice.',
          4: 'Swing the rook onto the h-file for a textbook Anastasia checkmate.'
        },
        takeaway: 'Knight on e7 + Queen sacrifice on h7 + Rook lift to h3 finishes castled kings without luft.',
        implementStartPly: 0
      }
    ]
  },
  {
    id: 'book-combinative-motifs',
    title: 'Encyclopedia of Chess Combinations',
    author: 'Aleksandar Matanović',
    year: 1980,
    category: 'Tactics',
    level: 'Advanced',
    tagline: 'Clearance, decoy, windmill, and double-attack combinations.',
    accentHex: '#F43F5E',
    chapters: [
      {
        id: 'ch-queen-skewer',
        title: '01. Diagonal Clearance & Pin',
        concept: 'Open lines by sacrificing a piece with tempo so heavy artillery strikes down the axis.',
        startFen: 'r2q1rk1/ppp2ppp/2n2n2/3p4/1b1P4/2N1PN2/PPQB1PPP/R3KB1R w KQ - 0 1',
        studentColor: 'w',
        moves: ['Bd3', 'Re8', 'O-O'],
        notes: {
          0: 'Develop cleanly toward h7 and free kingside castling.',
          2: 'Connect rooks and maintain the central tension.'
        },
        takeaway: 'Complete development before springing tactical sacrifices.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-attacking-castled',
    title: 'Attacking the Castled King',
    author: 'Classic Attacking Manual',
    year: 1985,
    category: 'Tactics',
    level: 'Intermediate',
    tagline: 'Fianchetto cracking, opposite-side castling storms, and bishop pairs.',
    accentHex: '#E11D48',
    chapters: [
      {
        id: 'ch-opposite-castling-storm',
        title: '01. Pawn Storm vs Fianchetto King',
        concept: 'Launch g4 and h4 in opposite-side castling setups to pry open files before Black breaks on c-file.',
        startFen: 'r2q1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR1B1R w - - 0 1',
        studentColor: 'w',
        moves: ['g4', 'Ne5', 'Be2'],
        notes: {
          0: 'Advance g4 immediately while Black has not challenged d4.',
          2: 'Keep bishops flexible and protect f3 before h4-h5.'
        },
        takeaway: 'Opposite-side castling is a speed race—open files toward the enemy king first.',
        implementStartPly: 1
      }
    ]
  },

  // ===================== 3. ENDGAMES (6 BOOKS) =====================
  {
    id: 'book-dvoretsky-manual',
    title: "Dvoretsky's Endgame Manual",
    author: 'Mark Dvoretsky',
    year: 2003,
    category: 'Endgames',
    level: 'Master',
    tagline: 'Key squares, corresponding squares, Lucena, and exact rook theory.',
    accentHex: '#06B6D4',
    chapters: [
      {
        id: 'ch-lucena-bridge-course',
        title: '01. The Lucena 4th-Rank Bridge',
        concept: 'Cut the opposing king off by one file, lift your rook to the 4th rank, march the king out, and shield checks.',
        startFen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
        studentColor: 'w',
        moves: ['Rd1+', 'Ke7', 'Rd4', 'Rb2', 'Kc7', 'Rc2+', 'Kb6', 'Rb2+', 'Kc6', 'Rc2+', 'Kb5', 'Rb2+', 'Rb4'],
        notes: {
          0: 'Force the enemy king away from the promoting pawn.',
          2: 'Lift the rook to the 4th rank cleanly to build the shielding bridge.',
          12: 'Block the final check on b4 so the pawn promotes safely.'
        },
        takeaway: 'Always verify the bridge lift rank before stepping your king out in front of the pawn.',
        implementStartPly: 2
      },
      {
        id: 'ch-opposition-basics',
        title: '02. Distant & Direct Opposition',
        concept: 'Maintain an odd number of squares between kings on the same file to seize key squares.',
        startFen: '4k3/8/8/8/4P3/4K3/8/8 w - - 0 1',
        studentColor: 'w',
        moves: ['Kf4', 'Kf7', 'Kf5'],
        notes: {
          0: 'Step forward without blocking your own passed pawn unnecessarily.',
          2: 'Outflank toward e6/g6 to win the key squares in front of the pawn.'
        },
        takeaway: 'Keep your king ahead of the pawn rather than pushing the pawn too early.',
        implementStartPly: 0
      }
    ]
  },
  {
    id: 'book-silman-endgame',
    title: "Silman's Complete Endgame Course",
    author: 'Jeremy Silman',
    year: 2007,
    category: 'Endgames',
    level: 'Beginner',
    tagline: 'Rating-tiered endgame essentials from beginner checkmates to expert technique.',
    accentHex: '#14B8A6',
    chapters: [
      {
        id: 'ch-fox-chicken-coop',
        title: '01. Outflanking King & Pawn Endgame',
        concept: 'Use opposition to invade sideways and sweep unguarded pawns.',
        startFen: '8/8/3k4/3p4/3P4/3K4/8/8 w - - 0 1',
        studentColor: 'w',
        moves: ['Ke3', 'Ke6', 'Kf4'],
        notes: {
          0: 'Wait calmly rather than surrendering direct opposition prematurely.',
          2: 'Step around the central blockade once the defending king commits.'
        },
        takeaway: 'In pawn endgames, the king is a fighting piece—use every tempo wisely.',
        implementStartPly: 0
      }
    ]
  },
  {
    id: 'book-fundamental-endings',
    title: 'Fundamental Chess Endings',
    author: 'Karsten Müller & Frank Lamprecht',
    year: 2001,
    category: 'Endgames',
    level: 'Advanced',
    tagline: 'Comprehensive minor-piece, rook, and queen endgame encyclopedia.',
    accentHex: '#0EA5E9',
    chapters: [
      {
        id: 'ch-outside-passed-pawn',
        title: '01. Creating an Outside Passed Pawn',
        concept: 'Push your pawn majority on the opposite wing to create a decoy passer that drags the enemy king away.',
        startFen: '8/pp3ppp/4k3/8/P7/1P2K3/5PPP/8 w - - 0 1',
        studentColor: 'w',
        moves: ['b4', 'Kd5', 'a5'],
        notes: {
          0: 'Advance the pawn majority steadily to force a queenside passed pawn.',
          2: 'Push a4-a5-b5 cleanly to create an irresistible decoy.'
        },
        takeaway: 'An outside passed pawn ties down the defending king while you raid the opposite wing.',
        implementStartPly: 0
      }
    ]
  },
  {
    id: 'book-endgame-strategy',
    title: 'Endgame Strategy',
    author: 'Mikhail Shereshevsky',
    year: 1985,
    category: 'Endgames',
    level: 'Intermediate',
    tagline: 'Do not hurry, schematic thinking, and the principle of two weaknesses.',
    accentHex: '#22C55E',
    chapters: [
      {
        id: 'ch-principle-two-weaknesses',
        title: '01. Principle of Two Weaknesses',
        concept: 'When one weakness is defended passively, open a second front on the opposite flank.',
        startFen: '4k3/1p3ppp/p7/P2p4/3P4/4K3/1P3PPP/8 w - - 0 1',
        studentColor: 'w',
        moves: ['Kf4', 'f6', 'h4'],
        notes: {
          0: 'Centralize the king to threaten invasion on e5 or g5.',
          2: 'Fix kingside targets so the defending king cannot cover both sides.'
        },
        takeaway: 'Probe on both flanks before breaking—do not rush when the opponent has no counterplay.',
        implementStartPly: 0
      }
    ]
  },
  {
    id: 'book-100-endgames',
    title: '100 Endgames You Must Know',
    author: 'Jesús de la Villa',
    year: 2008,
    category: 'Endgames',
    level: 'Intermediate',
    tagline: 'High-frequency practical rook, bishop, and knight endgames.',
    accentHex: '#84CC16',
    chapters: [
      {
        id: 'ch-philidor-defense',
        title: '01. Philidor 3rd-Rank Fortress',
        concept: 'Hold the rook passively on the 3rd/6th rank until the enemy pawn pushes—then drop behind it to check endlessly.',
        startFen: '4k3/8/4P3/4K3/8/1r6/8/5R2 b - - 0 1',
        studentColor: 'b',
        moves: ['Rb6', 'Kf6', 'Rb1'],
        notes: {
          0: 'Station the rook on the 6th rank first to keep the White king out of e6/f6/g6.',
          2: 'Once the White king steps up alongside or e7 is played, switch behind the king for endless checks.'
        },
        takeaway: 'Never check too early from the side—hold the 6th rank until the pawn commits.',
        implementStartPly: 0
      }
    ]
  },
  {
    id: 'book-practical-rook',
    title: 'Practical Rook Endings',
    author: 'Victor Korchnoi',
    year: 1999,
    category: 'Endgames',
    level: 'Advanced',
    tagline: 'Tarrasch’s rule: always put your rook behind passed pawns.',
    accentHex: '#0D9488',
    chapters: [
      {
        id: 'ch-tarrasch-rook-behind',
        title: '01. Rook Behind the Passed Pawn',
        concept: 'Place your rook behind your own passed pawn so every push expands its scope automatically.',
        startFen: '6k1/5ppp/8/8/P7/8/5PPP/R5K1 w - - 0 1',
        studentColor: 'w',
        moves: ['a5', 'Kf8', 'a6'],
        notes: {
          0: 'Advance immediately while Ra1 backs up a2-a5-a8 cleanly.',
          2: 'Keep pushing—only active rook defense can challenge a supported wing passer.'
        },
        takeaway: 'Rooks belong behind passed pawns—yours and your opponent’s.',
        implementStartPly: 0
      }
    ]
  },

  // ===================== 4. OPENINGS (6 BOOKS) =====================
  {
    id: 'book-ruy-lopez',
    title: 'Mastering the Spanish (Ruy Lopez)',
    author: 'Mikhail Marin',
    year: 2007,
    category: 'Openings',
    level: 'Intermediate',
    tagline: 'c3-d4 central mastery, Nb1-d2-f1-g3 maneuver, and Closed Spanish strategy.',
    accentHex: '#EAB308',
    chapters: [
      {
        id: 'ch-spanish-c3-d4',
        title: '01. Closed Ruy Lopez c3-d4 Center',
        concept: 'Build a rock-solid central pawn chain with c3 and d4 while preserving the Spanish bishop on b3/c2.',
        startFen: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1',
        studentColor: 'w',
        moves: ['Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3'],
        notes: {
          0: 'Keep tension on e5 by dropping cleanly back to a4.',
          2: 'Castle early and prepare Re1 to defend e4 so d2-d4 becomes possible.',
          8: 'Prepare c2-c3, h3 (stopping ...Bg4), and d4 to seize the center.'
        },
        takeaway: 'Do not rush d2-d4 before Re1 and c3 secure the e4 pawn.',
        implementStartPly: 4
      }
    ]
  },
  {
    id: 'book-najdorf-lab',
    title: 'The Sicilian Najdorf Manual',
    author: 'John Nunn',
    year: 1999,
    category: 'Openings',
    level: 'Advanced',
    tagline: 'Sharp counterpunching with ...e5, d5-outpost play, and c-file counterattacks.',
    accentHex: '#8B5CF6',
    chapters: [
      {
        id: 'ch-najdorf-e5',
        title: '01. Najdorf 6.Be2 e5 Counterpunch',
        concept: 'Strike the center with ...e5 to claim dynamic piece space despite leaving a backward d6 pawn.',
        startFen: 'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP1BPPP/R1BQK2R b KQkq - 0 1',
        studentColor: 'b',
        moves: ['e5', 'Nb3', 'Be6', 'O-O', 'Be7'],
        notes: {
          0: 'Seize central space and drive the White knight off d4.',
          2: 'Contest the weakened d5 square immediately with ...Be6 and ...Nbd7.'
        },
        takeaway: 'In the Najdorf ...e5 system, piece activity on the c-file and e6 bishop compensate for d6.',
        implementStartPly: 2
      }
    ]
  },
  {
    id: 'book-qgd-foundations',
    title: "Playing the Queen's Gambit",
    author: 'Lars Schandorff',
    year: 2009,
    category: 'Openings',
    level: 'Intermediate',
    tagline: 'Classical central pressure, exchange structure plans, and c4-c5 advances.',
    accentHex: '#6366F1',
    chapters: [
      {
        id: 'ch-qgd-exchange-plan',
        title: '01. Exchange Variation Nge2-f3 Plan',
        concept: 'Capture cxd5 early to fix a clear structural battlefield and choose minority attack or f3-e4 breaks.',
        startFen: 'rnbqkb1r/ppp2ppp/4pn2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 0 1',
        studentColor: 'w',
        moves: ['cxd5', 'exd5', 'Bg5', 'Be7', 'e3'],
        notes: {
          0: 'Fix the Carlsbad pawn chain immediately.',
          2: 'Pin f6 and prepare Bd3 + Qc2 + O-O.'
        },
        takeaway: 'The c4xd5 exchange gives White crisp, long-term structural plans.',
        implementStartPly: 2
      }
    ]
  },
  {
    id: 'book-london-system',
    title: 'Win with the London System',
    author: 'Sverre Johnsen & Vlatko Kovacevic',
    year: 2005,
    category: 'Openings',
    level: 'Beginner',
    tagline: 'Dependable pyramid structure with d4-Bf4-e3-c3 and effortless e5 outposts.',
    accentHex: '#2563EB',
    chapters: [
      {
        id: 'ch-london-pyramid',
        title: '01. Building the London Pyramid',
        concept: 'Keep the dark-squared bishop outside the pawn chain on f4/g3 before locking down with e3 and c3.',
        startFen: 'rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/5N2/PPP1PPPP/RN1QKB1R w KQkq - 0 1',
        studentColor: 'w',
        moves: ['e3', 'e6', 'Nbd2', 'Bd6', 'Bg3'],
        notes: {
          0: 'Reinforce d4 calmly with e3 and prepare Bd3.',
          4: 'Meet ...Bd6 with Bg3 so capturing opens the h-file for White’s rook!'
        },
        takeaway: 'Retreat Bf4 to g3 after ...Bd6—if Black trades on g3, hxg3 opens a fierce attack.',
        implementStartPly: 2
      }
    ]
  },
  {
    id: 'book-french-counter',
    title: 'The Flexible French',
    author: 'Viktor Moskalenko',
    year: 2008,
    category: 'Openings',
    level: 'Intermediate',
    tagline: 'Undermining White’s d4 pawn chain with ...c5, ...Nc6, and ...Qb6.',
    accentHex: '#D97706',
    chapters: [
      {
        id: 'ch-french-advance-c5',
        title: '01. Attacking the Advance Chain',
        concept: 'Never wait passively after 3.e5—strike the base d4 immediately with ...c5 and ...Qb6.',
        startFen: 'rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 1',
        studentColor: 'b',
        moves: ['c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
        notes: {
          0: 'Challenge the d4 base on move 3 immediately.',
          4: 'Pile pressure onto d4 and b2 simultaneously.'
        },
        takeaway: 'In pawn-chain battles, attack the base (d4) rather than the tip (e5).',
        implementStartPly: 2
      }
    ]
  },
  {
    id: 'book-caro-kann',
    title: 'The Caro-Kann Repertoire',
    author: 'Jovanka Houska',
    year: 2007,
    category: 'Openings',
    level: 'Intermediate',
    tagline: 'Rock-solid classical structures with ...Bf5 outside the pawn chain.',
    accentHex: '#059669',
    chapters: [
      {
        id: 'ch-caro-classical',
        title: '01. Classical 4...Bf5 Development',
        concept: 'Solve the light-squared bishop problem on move 4 before locking with ...e6.',
        startFen: 'rnbqkbnr/pp2pppp/2p5/8/3PN3/8/PPP2PPP/R1BQKBNR b KQkq - 0 1',
        studentColor: 'b',
        moves: ['Bf5', 'Ng3', 'Bg6', 'h4', 'h6'],
        notes: {
          0: 'Plant the light-squared bishop cleanly outside the c6/e6 chain.',
          4: 'Play ...h6 at once so h4-h5 never traps your bishop on g6.'
        },
        takeaway: 'Always answer h2-h4 with ...h6 so your g6 bishop has the h7 escape pocket.',
        implementStartPly: 2
      }
    ]
  },

  // ===================== 5. CLASSICS (6 BOOKS) =====================
  {
    id: 'book-zurich-1953',
    title: 'Zurich International Chess Tournament 1953',
    author: 'David Bronstein',
    year: 1956,
    category: 'Classics',
    level: 'Advanced',
    tagline: 'Grandmaster strategic depth from the most famous Candidates tournament in history.',
    accentHex: '#7C3AED',
    chapters: [
      {
        id: 'ch-zurich-kid-storm',
        title: '01. King’s Indian ...f5 Expansion',
        concept: 'Counter a queenside attack by transferring knights and erupting on the kingside with ...f5-f4.',
        startFen: 'r1bq1rk1/ppp1n1bp/3p2p1/3Pp3/2P1Pp2/2N2N2/PP2B1PP/R1BQ1RK1 b - - 0 1',
        studentColor: 'b',
        moves: ['g5', 'Ne1', 'Ng6'],
        notes: {
          0: 'Back up the f4 wedge with ...g5 and prepare ...g4.',
          2: 'Swing the e7 knight to g6 to reinforce ...g4 and ...Nh4.'
        },
        takeaway: 'With a locked center, mobilize every pawn and minor piece on your stronger flank.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-60-memorable',
    title: 'My 60 Memorable Games',
    author: 'Bobby Fischer',
    year: 1969,
    category: 'Classics',
    level: 'Master',
    tagline: 'Crystal-clear calculation, opening precision, and fighting spirit.',
    accentHex: '#2DD4BF',
    chapters: [
      {
        id: 'ch-game-century-motif',
        title: '01. Piece Activity Over Material',
        concept: 'Trade passive defenders for dynamic central counter-strikes against an uncastled king.',
        startFen: 'r3k2r/pp1n1ppp/1qn1pb2/3p4/3P4/2NB1N2/PPQ2PPP/R3K2R b KQkq - 0 1',
        studentColor: 'b',
        moves: ['O-O', 'O-O', 'Rac8'],
        notes: {
          0: 'Tuck the king safely away before opening central files.',
          2: 'Claim the open c-file targeting c3 and c2.'
        },
        takeaway: 'Put rooks on open or half-open files facing enemy queens early.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-life-games-tal',
    title: 'The Life and Games of Mikhail Tal',
    author: 'Mikhail Tal',
    year: 1976,
    category: 'Classics',
    level: 'Advanced',
    tagline: 'Dynamic piece sacrifices and relentless pressure against exposed kings.',
    accentHex: '#FB923C',
    chapters: [
      {
        id: 'ch-tal-e5-break',
        title: '01. Central Knight Leap & Attack',
        concept: 'Keep every piece aimed toward the enemy king—do not count pawns when time matters more.',
        startFen: 'r1bq1rk1/pp3ppp/2n1pn2/2bp4/2B5/2N1PN2/PP3PPP/R1BQ1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Qe2', 'a6', 'Rd1'],
        notes: {
          0: 'Clear d1 for the rook and support e3-e4.',
          2: 'Line up the rook opposite the d8 queen before breaking with e4.'
        },
        takeaway: 'Align rooks opposite the enemy queen even while pawns stand between them.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-logical-chess',
    title: 'Logical Chess: Move by Move',
    author: 'Irving Chernev',
    year: 1957,
    category: 'Classics',
    level: 'Beginner',
    tagline: 'Every opening and middlegame move explained with plain-English logic.',
    accentHex: '#34D399',
    chapters: [
      {
        id: 'ch-championship-center',
        title: '01. Golden Rules of the Opening',
        concept: 'Stake a center pawn, develop knights before bishops, castle promptly, and avoid moving one piece twice without reason.',
        startFen: STD_FEN,
        studentColor: 'w',
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O'],
        notes: {
          0: 'Claim e4 and open lines for both Queen and Light-squared Bishop.',
          2: 'Develop with direct attack on e5.',
          4: 'Point directly at Black’s weakest early point: f7.',
          6: 'Castle swiftly to secure the King and activate h1 rook.'
        },
        takeaway: 'Control the center, develop knights then bishops, and castle within the first 7 moves.',
        implementStartPly: 4
      }
    ]
  },
  {
    id: 'book-understanding-move',
    title: 'Understanding Chess Move by Move',
    author: 'John Nunn',
    year: 2001,
    category: 'Classics',
    level: 'Intermediate',
    tagline: 'Modern grandmaster games broken down into clear tactical and strategic decisions.',
    accentHex: '#60A5FA',
    chapters: [
      {
        id: 'ch-central-tension',
        title: '01. Maintaining Central Tension',
        concept: 'Do not release central pawn tension early if your opponent improves a piece in recapture.',
        startFen: 'r1bq1rk1/ppp1bppp/2n2n2/3pp3/3PP3/2N2N2/PPP1BPPP/R1BQ1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Bg5', 'Be6', 'Re1'],
        notes: {
          0: 'Develop smoothly and let Black worry about the central tension.',
          2: 'Support e4 with a rook while keeping both dxe5 and exd5 in reserve.'
        },
        takeaway: 'Keeping tension favors the side with better development.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-play-winning-chess',
    title: 'Play Winning Chess',
    author: 'Yasser Seirawan',
    year: 1990,
    category: 'Classics',
    level: 'Beginner',
    tagline: 'Understand Force, Time, Space, and Pawn Structure harmony from day one.',
    accentHex: '#FACC15',
    chapters: [
      {
        id: 'ch-force-time-space',
        title: '01. Harmonizing Force, Time & Space',
        concept: 'Bring every rook and minor piece into active central contact rather than chasing isolated flank pawns.',
        startFen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 1',
        studentColor: 'w',
        moves: ['d3', 'Bc5', 'Bg5', 'd6', 'Nd5'],
        notes: {
          0: 'Protect e4 smoothly while opening the dark-squared bishop diagonal.',
          4: 'Jump into d5 once c6 cannot easily kick the knight.'
        },
        takeaway: 'Outpost knights supported by central pawns exert tremendous force.',
        implementStartPly: 2
      }
    ]
  },

  // ===================== 6. EXPANDED LIBRARY (+15 CLASSIC BOOKS: 3 PER CATEGORY) =====================
  {
    id: 'book-amateurs-mind',
    title: "The Amateur's Mind",
    author: 'Jeremy Silman',
    year: 1995,
    category: 'Strategy',
    level: 'Intermediate',
    tagline: 'Correct everyday strategic misconceptions about bishops, knights, and center tension.',
    accentHex: '#38BDF8',
    chapters: [
      {
        id: 'ch-amateur-rook-lift',
        title: '01. Improving Your Worst Placed Piece',
        concept: 'Identify whichever minor piece or rook contributes least and reroute it before attacking.',
        startFen: 'r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Rc1', 'Rc8', 'a3', 'h6', 'Bb1'],
        notes: {
          0: 'Activate the a1 rook onto the half-open c-file immediately.',
          4: 'Drop the bishop back smoothly so Qc2 forms an aggressive battery toward h7.'
        },
        takeaway: 'Ask which piece is sleeping—waking it up solves most middlegame hesitation.',
        implementStartPly: 2
      },
      {
        id: 'ch-amateur-pawn-breaks',
        title: '02. Timing the Central Pawn Break',
        concept: 'Prepare your c4 or e4 break while all heavy pieces stand behind it.',
        startFen: 'r2qr1k1/pp1nbppp/2p1pn2/3p4/3P4/2NBPN2/PPQ2PPP/R3R1K1 w - - 0 1',
        studentColor: 'w',
        moves: ['e4', 'dxe4', 'Nxe4', 'Nxe4', 'Bxe4'],
        notes: {
          0: 'Strike the center when Black’s pieces cannot easily counter on d4.',
          4: 'Recapture with the bishop to eye h7 and dominate central diagonals.'
        },
        takeaway: 'A timely central break converts passive development into concrete threats.',
        implementStartPly: 2
      }
    ]
  },
  {
    id: 'book-judgment-planning',
    title: 'Judgment and Planning in Chess',
    author: 'Max Euwe',
    year: 1953,
    category: 'Strategy',
    level: 'Advanced',
    tagline: 'Assess pawn majorities, weak squares, and positional plans like a World Champion.',
    accentHex: '#A855F7',
    chapters: [
      {
        id: 'ch-euwe-majority',
        title: '01. Advancing a Queenside Majority',
        concept: 'Push a 3-vs-2 pawn majority systematically to manufacture a distant passed pawn.',
        startFen: '2r2rk1/5ppp/p3p3/1p1p4/1P1P4/P3PN2/5PPP/2R2RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Rc5', 'Rxc5', 'dxc5'],
        notes: {
          0: 'Seize the open c-file and challenge Black’s defender.',
          2: 'Create a dangerous protected passed pawn on c5 once rooks exchange.'
        },
        takeaway: 'Convert queenside majorities cleanly without loosening your own king.',
        implementStartPly: 1
      },
      {
        id: 'ch-euwe-minority',
        title: '02. The Classic Minority Attack',
        concept: 'Drive a2-b4-b5 against Black’s c6-d5 chain to fracture the queenside.',
        startFen: 'r2q1rk1/pp1nbppp/2p1pn2/3p4/3P4/1PN1PN2/P4PPP/R2Q1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['a3', 'a5', 'b4'],
        notes: {
          0: 'Prepare b4 solidly so Black cannot lock the wing comfortably.',
          2: 'Launch b4-b5 to provoke a permanent backward pawn on c6.'
        },
        takeaway: 'Two pawns can shatter three when heavy pieces press behind them.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-small-steps',
    title: 'Small Steps to Giant Improvement',
    author: 'Sam Shankland',
    year: 2018,
    category: 'Strategy',
    level: 'Master',
    tagline: 'Master pawn-push discipline: know when a pawn should never move—and when it must.',
    accentHex: '#10B981',
    chapters: [
      {
        id: 'ch-shankland-freeze',
        title: '01. Restraint Before Expansion',
        concept: 'Fix enemy weaknesses permanently before pushing your own structural pawns.',
        startFen: 'r4rk1/1p1qbppp/p1n1pn2/3p4/3P4/2NBPN2/PP1Q1PPP/R4RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Rac1', 'Rfc8', 'a3'],
        notes: {
          0: 'Align rooks on future open files before committing wing pawns.',
          2: 'Deny Black’s knights the b4 outpost cleanly.'
        },
        takeaway: 'Pawns cannot walk backward—improve pieces first when no push is forced.',
        implementStartPly: 1
      },
      {
        id: 'ch-shankland-passed',
        title: '02. Fixing Targets on the Flank',
        concept: 'Hold the opponent’s majority back while building pressure on the weak color complex.',
        startFen: '4rk2/pp3ppp/2p5/3p4/3P4/2P2N2/PP3PPP/4R1K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Rxe8+', 'Kxe8', 'Kf1'],
        notes: {
          0: 'Challenge the only open file cleanly if the resulting king ending is favorable.'
        },
        takeaway: 'Compare piece activity in the resulting ending before trading the last pair of rooks.',
        implementStartPly: 1
      }
    ]
  },

  {
    id: 'book-forcing-chess-moves',
    title: 'Forcing Chess Moves',
    author: 'Charles Hertan',
    year: 2008,
    category: 'Tactics',
    level: 'Intermediate',
    tagline: 'Spot forcing checks, captures, and tactical motifs across timed cycles until pattern recognition turns automatic.',
    accentHex: '#F97316',
    chapters: [
      {
        id: 'ch-hertan-deflection',
        title: '01. Rapid Deflection Recognition',
        concept: 'Spot overloaded defenders in under five seconds through repeated tactical motifs.',
        startFen: '6k1/5ppp/8/8/8/1Q6/4rPPP/4R1K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Qb8+', 'Re8', 'Qxe8#'],
        notes: {
          0: 'Force the enemy rook back onto the back rank where it cannot defend.',
          2: 'Checkmate cleanly once the back rank is cleared.'
        },
        takeaway: 'Overloaded pieces fail the moment you check on the vulnerable rank.',
        implementStartPly: 0
      },
      {
        id: 'ch-hertan-fork',
        title: '02. Instant Back-Rank Check',
        concept: 'Verify undefended back ranks and tactical checks before jumping with minor pieces.',
        startFen: '4r1k1/5ppp/8/8/3N4/8/5PPP/6K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Nf5', 'Re1#'],
        notes: {
          0: 'Wait—check your back rank first! Always verify opponent checks before jumping.'
        },
        takeaway: 'Speed never replaces a half-second check of back-rank threats.',
        implementStartPly: 0
      }
    ]
  },
  {
    id: 'book-attacking-manual',
    title: 'Attacking Manual 1',
    author: 'Jacob Aagaard',
    year: 2010,
    category: 'Tactics',
    level: 'Advanced',
    tagline: 'Modern principles of initiative, inclusion of reserves, Greek Gift sacrifices, and heavy-piece batteries.',
    accentHex: '#EF4444',
    chapters: [
      {
        id: 'ch-aagaard-greek-gift',
        title: '01. The Classical Greek Gift (Bxh7+)',
        concept: 'Sacrifice on h7 when Ng5+ and Qh5 follow with decisive tempo against an undefended kingside.',
        startFen: 'r1bq1rk1/pppn1ppp/4pn2/3p4/2PP4/2NBPN2/PP3PPP/R1BQK2R w KQ - 0 1',
        studentColor: 'w',
        moves: ['Bxh7+', 'Kxh7', 'Ng5+'],
        notes: {
          0: 'When f6 is blocked or absent and Ng5+ follows cleanly, Bxh7+ breaks open the king.',
          2: 'Bring the knight forward with check so the queen joins on h5 next move.'
        },
        takeaway: 'Check all three prerequisites of the Greek Gift: Ng5+, Qh5, and no defender on f8/h7.',
        implementStartPly: 1
      },
      {
        id: 'ch-aagaard-hfile',
        title: '02. Bringing All Reserves Into Attack',
        concept: 'Coordinate Queen and Rooks toward g7/h7 while maintaining maximum pressure.',
        startFen: 'r4rk1/pp3pp1/2p2n1p/3p4/3P4/2PB3Q/PP3PP1/R4RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Qf5', 'Rfe8', 'Rfe1'],
        notes: {
          0: 'Centralize the queen onto dark squares eyeing h7 and f6.'
        },
        takeaway: 'Keep attacking pieces aimed at the king rather than drifting to passive squares.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-winning-chess-tactics',
    title: 'Winning Chess Tactics',
    author: 'Yasser Seirawan',
    year: 1992,
    category: 'Tactics',
    level: 'Beginner',
    tagline: 'Build crisp intuition for pins, skewers, double attacks, and discovered checks.',
    accentHex: '#FACC15',
    chapters: [
      {
        id: 'ch-seirawan-pin',
        title: '01. Piling Up on a Pinned Piece',
        concept: 'Never capture a pinned piece right away—attack it again with a pawn or minor piece.',
        startFen: 'r2q1rk1/ppp2ppp/2n1b3/3np3/2B5/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Nxd5', 'Bxd5', 'Bxd5'],
        notes: {
          0: 'Clear the center only when every recapture improves your piece alignment.'
        },
        takeaway: 'Attack a pinned defender with a cheaper unit before exchanging.',
        implementStartPly: 1
      },
      {
        id: 'ch-seirawan-backrank',
        title: '02. Back-Rank Overloading',
        concept: 'Spot defenders tied down to both an active square and the back rank.',
        startFen: '3r2k1/5ppp/8/8/8/8/2Q2PPP/3R2K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Rxd8#'],
        notes: {
          0: 'When the opponent leaves their back rank unguarded, strike immediately.'
        },
        takeaway: 'Give your king loft with h3 or g3 before entering heavy-piece endgames.',
        implementStartPly: 0
      }
    ]
  },

  {
    id: 'book-fco',
    title: 'Fundamental Chess Openings',
    author: 'Paul van der Sterren',
    year: 2009,
    category: 'Openings',
    level: 'Intermediate',
    tagline: 'A panoramic roadmap across 1.e4, 1.d4, 1.c4, and all major defensive replies.',
    accentHex: '#06B6D4',
    chapters: [
      {
        id: 'ch-fco-open-game',
        title: '01. Classical 1.e4 e5 Foundations',
        concept: 'Understand how central tension after 1.e4 e5 2.Nf3 Nc6 shapes every Italian and Spanish battle.',
        startFen: STD_FEN,
        studentColor: 'w',
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'],
        notes: {
          0: 'Claim e4 and develop both bishops immediately.',
          4: 'Challenge the defender of e5 right away with Bb5.'
        },
        takeaway: 'Every move in the Open Game fights over e4, d4, and e5.',
        implementStartPly: 4
      },
      {
        id: 'ch-fco-queens-gambit',
        title: '02. Queen’s Gambit Structure',
        concept: 'Use the c4 flank pawn to attack Black’s d5 stronghold without sacrificing real material.',
        startFen: STD_FEN,
        studentColor: 'w',
        moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'],
        notes: {
          2: 'Strike the d5 center immediately; if dxc4, e4 or Qa4+ wins it back smoothly.'
        },
        takeaway: 'Flank pawns challenging central pawns trade favorably in almost all structures.',
        implementStartPly: 3
      }
    ]
  },
  {
    id: 'book-opening-mastery-repertoire',
    title: 'Keep It Simple: 1.e4 & Systems',
    author: 'Christof Sielecki',
    year: 2018,
    category: 'Openings',
    level: 'Beginner',
    tagline: 'Low-theory, high-harmony opening setups that give you familiar middlegames every round.',
    accentHex: '#22C55E',
    chapters: [
      {
        id: 'ch-sielecki-scotch',
        title: '01. Four Knights Scotch Clarity',
        concept: 'Open the center early and gain smooth development without memorizing 25-move traps.',
        startFen: STD_FEN,
        studentColor: 'w',
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'd4', 'exd4', 'Nxd4'],
        notes: {
          6: 'Break the center cleanly with d4 as soon as both knights stand on c3 and f3.'
        },
        takeaway: 'Harmonious minor piece development beats obscure opening tricks every week.',
        implementStartPly: 6
      },
      {
        id: 'ch-sielecki-alapin',
        title: '02. Anti-Sicilian c3 Setup',
        concept: 'Meet 1...c5 cleanly with 2.c3 to claim a broad d4+e4 pawn center.',
        startFen: STD_FEN,
        studentColor: 'w',
        moves: ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4'],
        notes: {
          2: 'Prepare d4 without inviting messy Najdorf or Dragon sidelines.'
        },
        takeaway: 'A clean pawn center forces Black’s queen to spend extra tempi retreating.',
        implementStartPly: 4
      }
    ]
  },
  {
    id: 'book-modern-chess-openings',
    title: 'Mastering the Najdorf & Nimzo',
    author: 'John Watson',
    year: 2006,
    category: 'Openings',
    level: 'Master',
    tagline: 'Think in pawn structures and piece imbalances rather than rote move memorization.',
    accentHex: '#EC4899',
    chapters: [
      {
        id: 'ch-watson-nimzo',
        title: '01. The Nimzo-Indian Clamp',
        concept: 'Control e4 immediately with ...Bb4 and play cleanly on the dark squares.',
        startFen: STD_FEN,
        studentColor: 'b',
        moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O'],
        notes: {
          5: 'Pin c3 to prevent e4 and speed up kingside castling.'
        },
        takeaway: 'Dark-square pressure compensates effortlessly for giving up the bishop pair.',
        implementStartPly: 5
      },
      {
        id: 'ch-watson-najdorf-e5',
        title: '02. Najdorf ...e5 Outpost Fight',
        concept: 'Accept a backward d6 pawn in exchange for open piece lanes and queenside play.',
        startFen: 'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 1',
        studentColor: 'b',
        moves: ['Be3', 'e5', 'Nb3', 'Be6'],
        notes: {
          1: 'Push e5 with tempo on the d4 knight while blocking White’s light-squared bishop.'
        },
        takeaway: 'Active piece play against e4 and c2 outweighs static holes when you contest d5.',
        implementStartPly: 1
      }
    ]
  },

  {
    id: 'book-keres-practical-endings',
    title: 'Practical Chess Endings',
    author: 'Paul Keres',
    year: 1974,
    category: 'Endgames',
    level: 'Intermediate',
    tagline: 'Master Paul Keres’ timeless guide to rook bridges, Philidor holds, and exact pawn conversions.',
    accentHex: '#EAB308',
    chapters: [
      {
        id: 'ch-keres-lucena',
        title: '01. Building the Lucena Bridge',
        concept: 'Cut off the enemy king by one file, march out, and lift your rook to the 4th rank to shield checks.',
        startFen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
        studentColor: 'w',
        moves: ['Rd1+', 'Ke7', 'Kc7', 'Rc2+', 'Kb6', 'Rb2+', 'Kc6'],
        notes: {
          0: 'Push Black’s king one file further away from the promotion path first.'
        },
        takeaway: 'Once your king steps clear of the 8th rank, the 4th-rank rook bridge guarantees promotion.',
        implementStartPly: 1
      },
      {
        id: 'ch-shereshevsky-philidor',
        title: '02. The Philidor 3rd-Rank Hold',
        concept: 'Keep your rook on the opponent’s 3rd rank until their pawn pushes—then drop back for endless checks.',
        startFen: '4k3/8/r7/4PK2/8/8/8/1R6 b - - 0 1',
        studentColor: 'b',
        moves: ['Kf7', 'Rb7+', 'Ke8'],
        notes: {
          0: 'Keep the king close to e8/e7 while the rook cuts White’s king off on the 6th rank.'
        },
        takeaway: 'Never drop to the 1st rank prematurely; wait for the pawn to advance to the 6th.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-fundamental-chess-endings',
    title: 'Fundamental Chess Endings',
    author: 'Karsten Müller & Frank Lamprecht',
    year: 2001,
    category: 'Endgames',
    level: 'Master',
    tagline: 'Encyclopedic endgame precision: Zugzwang, Triangulation, and exact opposition conversions.',
    accentHex: '#F43F5E',
    chapters: [
      {
        id: 'ch-muller-triangulation',
        title: '01. Losing a Tempo by Triangulation',
        concept: 'Take two king steps around a triangle to force the defender into the identical position with the move.',
        startFen: '2k5/8/2K5/2P5/8/8/8/8 w - - 0 1',
        studentColor: 'w',
        moves: ['Kd5', 'Kd7', 'c6+', 'Kc7', 'Kc5'],
        notes: {
          2: 'Push c6+ only when your king can outflank immediately after.'
        },
        takeaway: 'When symmetry favors the defender, use triangulation to hand them the move.',
        implementStartPly: 1
      },
      {
        id: 'ch-muller-distant-opp',
        title: '02. Distant Opposition Conversion',
        concept: 'Control the same color square at odd rank distance so your king shoulders in cleanly.',
        startFen: '4k3/8/8/8/8/4P3/8/4K3 w - - 0 1',
        studentColor: 'w',
        moves: ['Ke2', 'Ke7', 'Kd3'],
        notes: {
          0: 'Advance your king patiently ahead of the e-pawn to seize key 5th-rank squares.'
        },
        takeaway: 'Your king must lead the pawn in king-and-pawn endings.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-practical-endgame-play',
    title: 'Practical Endgame Play',
    author: 'Efstratios Grivas',
    year: 2008,
    category: 'Endgames',
    level: 'Advanced',
    tagline: 'Translate minor-piece advantages, bishop pairs, and rook activity into clean wins.',
    accentHex: '#14B8A6',
    chapters: [
      {
        id: 'ch-grivas-king-activity',
        title: '01. King Activity Beats a Wing Pawn',
        concept: 'Activate your king toward central weaknesses before clinging defensively to an edge pawn.',
        startFen: '6k1/5ppp/8/8/8/5P2/4K1PP/8 w - - 0 1',
        studentColor: 'w',
        moves: ['Ke3', 'Kf8', 'Kd4', 'Ke7', 'Kc5'],
        notes: {
          0: 'Sprint the king straight toward the center and queenside dark squares.'
        },
        takeaway: 'In pawn endgames, central king speed beats passive pawn guarding.',
        implementStartPly: 2
      },
      {
        id: 'ch-grivas-bishop-pair',
        title: '02. Activating the Two Bishops',
        concept: 'Open diagonals on both wings so paired bishops slice across opposing targets simultaneously.',
        startFen: '6k1/5p2/8/8/3BB3/6P1/8/6K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Kf2', 'Kf8', 'Ke3'],
        notes: {
          0: 'Escort your king aggressively up the board while both bishops lock Black down.'
        },
        takeaway: 'Paired bishops dominate knights whenever pawns exist on both flanks.',
        implementStartPly: 1
      }
    ]
  },

  {
    id: 'book-botvinnik-selected-games',
    title: 'Botvinnik: 100 Selected Games',
    author: 'Mikhail Botvinnik',
    year: 1951,
    category: 'Classics',
    level: 'Master',
    tagline: 'The Patriarch’s rigorous scientific preparation, King’s Indian counterplay, and deep prophylaxis.',
    accentHex: '#8B5CF6',
    chapters: [
      {
        id: 'ch-botvinnik-kid',
        title: '01. King’s Indian Counterattack ...f5',
        concept: 'Lock the center after d5 and strike the kingside base with ...Ne8 and ...f5.',
        startFen: 'r1bq1rk1/pp3pbp/2np1np1/2pPp3/2P1P3/2N2N2/PP2BPPP/R1BQ1RK1 b - - 0 1',
        studentColor: 'b',
        moves: ['Ne8', 'Ne1', 'f5'],
        notes: {
          0: 'Clear the f-pawn’s path immediately by tucking the knight to e8/h5.',
          2: 'Launch ...f5 at the moment White prepares queenside c5 counterplay.'
        },
        takeaway: 'In locked centers, attack along the flank toward which your pawn chain points.',
        implementStartPly: 1
      },
      {
        id: 'ch-botvinnik-prophylaxis',
        title: '02. Prophylactic Central Control',
        concept: 'Hold e4 firmly before allowing Black any counterplay against d4.',
        startFen: 'r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 1',
        studentColor: 'w',
        moves: ['Ne5', 'Nxe5', 'dxe5'],
        notes: {
          0: 'Plant a strong knight outpost while inviting structural clarity.'
        },
        takeaway: 'Every master clash balances dynamic flank counterplay with central control.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-chess-for-zebras',
    title: 'Secrets of Modern Chess Strategy',
    author: 'John Watson',
    year: 1998,
    category: 'Classics',
    level: 'Advanced',
    tagline: 'Bridge classical positional rules with dynamic modern calculation and crisp candidate-move trees.',
    accentHex: '#0EA5E9',
    chapters: [
      {
        id: 'ch-watson-candidates',
        title: '01. Dynamic Candidate Selection',
        concept: 'Compare concrete captures and central breaks before settling on automatic textbook moves.',
        startFen: 'r2qk2r/ppp2ppp/2n1bn2/3pp3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w kq - 0 1',
        studentColor: 'w',
        moves: ['exd5', 'Nxd5', 'Re1'],
        notes: {
          0: 'Check captures first, then central tension-breakers and developing rook lifts.'
        },
        takeaway: 'Concrete tactical verification always outranks abstract rules of thumb.',
        implementStartPly: 1
      },
      {
        id: 'ch-watson-seventh-rank',
        title: '02. Seizing the Open File & 7th Rank',
        concept: 'Trade off static symmetry to penetrate the opponent’s 7th rank with tempo.',
        startFen: '5rk1/5ppp/8/3N4/8/8/5PPP/3R2K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Ne7+', 'Kh8', 'Rd7'],
        notes: {
          0: 'Check the enemy king first and claim the 7th rank cleanly.'
        },
        takeaway: 'Dynamic rook activity creates decisive targets even in simplified positions.',
        implementStartPly: 1
      }
    ]
  },
  {
    id: 'book-chess-fundamentals',
    title: 'Chess Fundamentals',
    author: 'José Raúl Capablanca',
    year: 1921,
    category: 'Classics',
    level: 'Beginner',
    tagline: 'World Champion Capablanca’s crystal-clear blueprint from basic checkmates to middlegame coordination.',
    accentHex: '#CBD5E1',
    chapters: [
      {
        id: 'ch-capa-coord',
        title: '01. Rook Harmony & Open Files',
        concept: 'Never leave rooks idle in the corners—connect them cleanly and claim the only open file.',
        startFen: '2r3k1/pp3ppp/4p3/3p4/3P4/4P3/PP3PPP/R5K1 w - - 0 1',
        studentColor: 'w',
        moves: ['Kf1', 'Kf8', 'Ke2'],
        notes: {
          0: 'In endgame structures, bring the king toward the center while contesting the open c-file.'
        },
        takeaway: 'Endgame coordination begins with king proximity and open-file control.',
        implementStartPly: 1
      },
      {
        id: 'ch-capa-simple-win',
        title: '02. Winning With a Single Extra Pawn',
        concept: 'Advance your passed majority carefully while avoiding unnecessary pawn weaknesses.',
        startFen: '4k3/pp3ppp/8/8/8/8/PPP2PPP/4K3 w - - 0 1',
        studentColor: 'w',
        moves: ['Ke2', 'Ke7', 'Kd3'],
        notes: {
          0: 'March your king immediately to the center to guide the pawn advances.'
        },
        takeaway: 'Simplicity and centralization turn microscopic advantages into effortless wins.',
        implementStartPly: 1
      }
    ]
  }
];

function emptyChapterRecord(): ChapterProgressRecord {
  return {
    learned: false,
    streak: 0,
    easeFactor: 2.5,
    intervalDays: 0,
    lastReviewedAt: null,
    dueAt: null,
    attempts: 0,
    cleanRecalls: 0,
    implementWins: 0
  };
}

export function getCourseChapterKey(bookId: string, chapterId: string): string {
  return `${bookId}:${chapterId}`;
}

export function loadCoursesProgress(): CoursesProgressMap {
  try {
    const raw = localStorage.getItem(COURSES_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as CoursesProgressMap;
    }
  } catch {
    // ignore storage parse failures
  }
  return {};
}

export function saveCoursesProgress(progress: CoursesProgressMap): void {
  try {
    localStorage.setItem(COURSES_PROGRESS_KEY, JSON.stringify(progress));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(PROGRESS_EVENT));
    }
  } catch {
    // ignore quota errors
  }
}

export function markChapterLearned(
  bookId: string,
  chapterId: string,
  learned: boolean,
  now: Date = new Date()
): CoursesProgressMap {
  const map = loadCoursesProgress();
  const key = getCourseChapterKey(bookId, chapterId);
  const existing = map[key] || emptyChapterRecord();
  const next: ChapterProgressRecord = {
    ...existing,
    learned,
    dueAt: learned && !existing.dueAt ? now.toISOString() : existing.dueAt
  };
  const updated = { ...map, [key]: next };
  saveCoursesProgress(updated);
  return updated;
}

export function recordChapterPractice(
  bookId: string,
  chapterId: string,
  cleanSuccess: boolean,
  now: Date = new Date()
): CoursesProgressMap {
  const map = loadCoursesProgress();
  const key = getCourseChapterKey(bookId, chapterId);
  const existing = map[key] || emptyChapterRecord();
  const nextStreak = cleanSuccess ? existing.streak + 1 : 0;
  const nextEase = cleanSuccess
    ? Math.min(3.0, +(existing.easeFactor + 0.1).toFixed(2))
    : Math.max(1.3, +(existing.easeFactor - 0.2).toFixed(2));
  const intervalDays = !cleanSuccess
    ? 0
    : nextStreak === 1
    ? 1
    : nextStreak === 2
    ? 3
    : Math.round(existing.intervalDays * nextEase) || 7;

  const dueDate = new Date(now.getTime() + intervalDays * 86400 * 1000);
  const next: ChapterProgressRecord = {
    ...existing,
    learned: true,
    streak: nextStreak,
    easeFactor: nextEase,
    intervalDays,
    lastReviewedAt: now.toISOString(),
    dueAt: dueDate.toISOString(),
    attempts: existing.attempts + 1,
    cleanRecalls: existing.cleanRecalls + (cleanSuccess ? 1 : 0)
  };
  const updated = { ...map, [key]: next };
  saveCoursesProgress(updated);
  return updated;
}

export function recordChapterImplementWin(
  bookId: string,
  chapterId: string
): CoursesProgressMap {
  const map = loadCoursesProgress();
  const key = getCourseChapterKey(bookId, chapterId);
  const existing = map[key] || emptyChapterRecord();
  const next: ChapterProgressRecord = {
    ...existing,
    learned: true,
    implementWins: existing.implementWins + 1
  };
  const updated = { ...map, [key]: next };
  saveCoursesProgress(updated);
  return updated;
}

export function isChapterDue(record: ChapterProgressRecord | undefined, nowMs: number = Date.now()): boolean {
  if (!record || !record.dueAt) return false;
  const dueMs = Date.parse(record.dueAt);
  return Number.isFinite(dueMs) && dueMs <= nowMs;
}

export function computeBookStats(
  book: CourseBook,
  progress: CoursesProgressMap,
  nowMs: number = Date.now()
): {
  totalChapters: number;
  learnedCount: number;
  masteredCount: number;
  dueCount: number;
  implementWins: number;
  masteryPct: number;
} {
  const totalChapters = book.chapters.length;
  let learnedCount = 0;
  let masteredCount = 0;
  let dueCount = 0;
  let implementWins = 0;

  for (const ch of book.chapters) {
    const rec = progress[getCourseChapterKey(book.id, ch.id)];
    if (!rec) continue;
    if (rec.learned) learnedCount += 1;
    if (rec.cleanRecalls >= 1 || rec.streak >= 1) masteredCount += 1;
    if (isChapterDue(rec, nowMs)) dueCount += 1;
    implementWins += rec.implementWins || 0;
  }

  const masteryPct =
    totalChapters === 0
      ? 0
      : Math.round(((learnedCount * 0.4 + masteredCount * 0.6) / totalChapters) * 100);

  return {
    totalChapters,
    learnedCount,
    masteredCount,
    dueCount,
    implementWins,
    masteryPct: Math.min(100, masteryPct)
  };
}

export interface CourseMoveStep {
  ply: number;
  from: Square;
  to: Square;
  promotion?: string;
  san: string;
  color: 'w' | 'b';
  fenAfter: string;
  note?: string;
}

export function buildCourseChapterTimeline(chapter: CourseChapter): CourseMoveStep[] {
  let board: Chess;
  try {
    board = new Chess(chapter.startFen);
  } catch {
    board = new Chess();
  }
  const steps: CourseMoveStep[] = [];
  for (let i = 0; i < chapter.moves.length; i++) {
    try {
      const m = board.move(chapter.moves[i]);
      steps.push({
        ply: i,
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        san: m.san,
        color: m.color,
        fenAfter: board.fen(),
        note: chapter.notes[i]
      });
    } catch {
      break;
    }
  }
  return steps;
}

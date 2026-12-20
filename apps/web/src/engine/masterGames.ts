import { PieceColor } from '../types/chess';

export interface MasterMoveCommentary {
  comment: string;
  goodAlternatives?: string[];
}

export interface MasterGame {
  id: string;
  title: string;
  white: string;
  black: string;
  year: number;
  event: string;
  eco: string;
  result: '1-0' | '0-1' | '1/2-1/2';
  defaultSide: PieceColor;
  /** First 0-based ply where guessing begins when "Skip Opening" is active. */
  startPlyForGuess: number;
  summary: string;
  moves: string[];
  highlights: Record<number, MasterMoveCommentary>;
}

export interface GuessGmRecord {
  bestScore: number;
  bestAccuracy: number;
  completedRuns: number;
  lastPlayedAt: string;
}

export const GUESS_GM_RECORDS_KEY = 'gm_guess_gm_records_v1';

export const MASTER_GAMES: MasterGame[] = [
  {
    id: 'opera-game-1858',
    title: 'The Opera Game',
    white: 'Paul Morphy',
    black: 'Duke Karl & Count Isouard',
    year: 1858,
    event: 'Paris Opera House',
    eco: 'C41',
    result: '1-0',
    defaultSide: 'w',
    startPlyForGuess: 6,
    summary: 'Classic masterclass in rapid piece development, open files, and sacrificing material to keep the enemy king stuck in the center.',
    moves: [
      'e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5',
      'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3', 'c6', 'Bg5', 'b5', 'Nxb5', 'cxb5',
      'Bxb5+', 'Nbd7', 'O-O-O', 'Rd8', 'Rxd7', 'Rxd7', 'Rd1', 'Qe6', 'Bxd7+', 'Nxd7',
      'Qb8+', 'Nxb8', 'Rd8#'
    ],
    highlights: {
      6: {
        comment: 'Opening the d-file right away forces Black to give up the bishop pair or lose a central pawn.',
        goodAlternatives: ['Be2', 'c3']
      },
      12: {
        comment: 'Double attack against both f7 and b7 forces Black into an awkward defensive knot.',
        goodAlternatives: ['Nc3', 'Bg5']
      },
      14: {
        comment: 'Instead of grabbing b7 and letting Black trade queens with Qa3, Morphy accelerates development.',
        goodAlternatives: ['Qxb7']
      },
      18: {
        comment: 'The knight sacrifice blasts open the center and prevents Black from castling safely.',
        goodAlternatives: ['Be2', 'Bd3']
      },
      22: {
        comment: 'Castles queenside with tempo, bringing the rook straight onto the half-open d-file.',
        goodAlternatives: ['Rd1']
      },
      24: {
        comment: 'Rxd7! Sacrificing the exchange keeps the d-file pinned down before the second rook joins.',
        goodAlternatives: ['Bxf6']
      },
      26: {
        comment: 'Bringing the last reserve rook into the attack leaves Black totally paralyzed.'
      },
      30: {
        comment: 'Qb8+!! The iconic queen sacrifice deflects the knight away from d8 for mate.'
      },
      32: {
        comment: 'Rd8# — pure harmony: bishop and rook finish off the king on its starting square.'
      }
    }
  },
  {
    id: 'kasparov-topalov-1999',
    title: "Kasparov's Immortal",
    white: 'Garry Kasparov',
    black: 'Veselin Topalov',
    year: 1999,
    event: 'Hoogovens Wijk aan Zee',
    eco: 'B07',
    result: '1-0',
    defaultSide: 'w',
    startPlyForGuess: 38,
    summary: 'One of the deepest attacking combinations of modern chess, launched by the stunning rook sacrifice 24. Rxd4!!.',
    moves: [
      'e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2', 'c6',
      'f3', 'b5', 'Nge2', 'Nbd7', 'Bh6', 'Bxh6', 'Qxh6', 'Bb7', 'a3', 'e5',
      'O-O-O', 'Qe7', 'Kb1', 'a6', 'Nc1', 'O-O-O', 'Nb3', 'exd4', 'Rxd4', 'c5',
      'Rd1', 'Nb6', 'g3', 'Kb8', 'Na5', 'Ba8', 'Bh3', 'd5', 'Qf4+', 'Ka7',
      'Rhe1', 'd4', 'Nd5', 'Nbxd5', 'exd5', 'Qd6', 'Rxd4', 'cxd4', 'Re7+', 'Kb6',
      'Qxd4+', 'Kxa5', 'b4+', 'Ka4', 'Qc3', 'Qxd5', 'Ra7', 'Bb7', 'Rxb7', 'Qc4',
      'Qxf6', 'Kxa3', 'Qxa6+', 'Kxb4', 'c3+', 'Kxc3', 'Qa1+', 'Kd2', 'Qb2+', 'Kd1',
      'Bf1', 'Rd2', 'Rd7', 'Rxd7', 'Bxc4', 'bxc4', 'Qxh8', 'Rd3', 'Qa8', 'c3',
      'Qa4+', 'Ke1', 'f4', 'f5', 'Kc1', 'Rd2', 'Qa7'
    ],
    highlights: {
      38: {
        comment: 'Check first to drive the king onto the vulnerable a-file before sealing the central tension.',
        goodAlternatives: ['exd5', 'Rhe1']
      },
      42: {
        comment: 'Nd5 leaps into the outpost while White’s rook pins Black along the e-file.',
        goodAlternatives: ['Rxd4']
      },
      46: {
        comment: 'Rxd4!! Calculating more than 15 moves deep, Kasparov gives up a whole rook to drag Black’s king across the board.'
      },
      48: {
        comment: 'Re7+! Using the open seventh rank to force the king forward into a mating net.'
      },
      52: {
        comment: 'b4+ cuts off the escape route and drags the king out toward a4.'
      },
      54: {
        comment: 'Quiet Qc3 threatens Kb2+ and Qa3# — unstoppable despite Black’s extra rook.'
      },
      72: {
        comment: 'Deflecting the d2-rook clears the path to win Black’s queen and stay ahead in the ending.',
        goodAlternatives: ['Qa1+']
      }
    }
  },
  {
    id: 'game-of-century-1956',
    title: 'The Game of the Century',
    white: 'Donald Byrne',
    black: 'Bobby Fischer',
    year: 1956,
    event: 'Rosenwald Memorial, New York',
    eco: 'D92',
    result: '0-1',
    defaultSide: 'b',
    startPlyForGuess: 20,
    summary: 'At age 13, Bobby Fischer shocked the chess world with 11...Na4! and 17...Be6!! — sacrificing his queen for an unstoppable attack.',
    moves: [
      'Nf3', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'd4', 'O-O', 'Bf4', 'd5',
      'Qb3', 'dxc4', 'Qxc4', 'c6', 'e4', 'Nbd7', 'Rd1', 'Nb6', 'Qc5', 'Bg4',
      'Bg5', 'Na4', 'Qa3', 'Nxc3', 'bxc3', 'Nxe4', 'Bxe7', 'Qb6', 'Bc4', 'Nxc3',
      'Bc5', 'Rfe8+', 'Kf1', 'Be6', 'Bxb6', 'Bxc4+', 'Kg1', 'Ne2+', 'Kf1', 'Nxd4+',
      'Kg1', 'Ne2+', 'Kf1', 'Nc3+', 'Kg1', 'axb6', 'Qb4', 'Ra4', 'Qxb6', 'Nxd1',
      'h3', 'Rxa2', 'Kh2', 'Nxf2', 'Re1', 'Rxe1', 'Qd8+', 'Bf8', 'Nxe1', 'Bd5',
      'Nf3', 'Ne4', 'Qb8', 'b5', 'h4', 'h5', 'Ne5', 'Kg7', 'Kg1', 'Bc5+',
      'Kf1', 'Ng3+', 'Ke1', 'Bb4+', 'Kd1', 'Bb3+', 'Kc1', 'Ne2+', 'Kb1', 'Nc3+',
      'Kc1', 'Rc2#'
    ],
    highlights: {
      21: {
        comment: '11...Na4!! Exploiting the undefended e4-pawn and White’s uncastled king in one stroke.',
        goodAlternatives: ['Nfd7']
      },
      25: {
        comment: 'Grabbing the central e4-pawn opens the e-file directly onto White’s king.',
        goodAlternatives: ['Re8']
      },
      33: {
        comment: '17...Be6!! Fischer leaves his queen en prise — every minor piece now springs into a crushing windmill.'
      },
      37: {
        comment: 'Starting the famous knight-and-bishop windmill along the dark squares.'
      },
      45: {
        comment: 'After collecting two pieces and a pawn for the queen, Fischer calmly recaptures on b6.'
      },
      57: {
        comment: 'Trading off the last active white rook seals a winning rook-plus-two-bishops attack.'
      }
    }
  },
  {
    id: 'polish-immortal-1929',
    title: 'The Polish Immortal',
    white: 'Glucksberg',
    black: 'Miguel Najdorf',
    year: 1929,
    event: 'Warsaw',
    eco: 'A85',
    result: '0-1',
    defaultSide: 'b',
    startPlyForGuess: 16,
    summary: 'Miguel Najdorf sacrificed all four of his minor pieces in a ferocious Stonewall Dutch assault.',
    moves: [
      'd4', 'f5', 'c4', 'Nf6', 'Nc3', 'e6', 'Nf3', 'd5', 'e3', 'c6',
      'Bd3', 'Bd6', 'O-O', 'O-O', 'Ne2', 'Nbd7', 'Ng5', 'Bxh2+', 'Kh1', 'Ng4',
      'f4', 'Qe8', 'g3', 'Qh5', 'Kg2', 'Bg1', 'Nxg1', 'Qh2+', 'Kf3', 'e5',
      'dxe5', 'Ndxe5+', 'fxe5', 'Nxe5+', 'Kf4', 'Ng6+', 'Kf3', 'f4', 'exf4', 'Bg4+',
      'Kxg4', 'Ne5+', 'fxe5', 'h5#'
    ],
    highlights: {
      17: {
        comment: 'Bxh2+! The classic Greek Gift sacrifice drags White’s king into the open.',
        goodAlternatives: ['Qe7', 'h6']
      },
      19: {
        comment: 'Ng4 turns up the heat on e3 and prepares Qh5.'
      },
      21: {
        comment: 'Transferring the queen to the h-file keeps the attack rolling at maximum speed.',
        goodAlternatives: ['Bg1']
      },
      25: {
        comment: 'Bg1!! Sacrificing a second piece to clear the h2-square for the queen.'
      },
      29: {
        comment: 'Opening the center with e5 drags the c8-bishop and d7-knight into the hunt.'
      },
      31: {
        comment: 'Ndxe5+! Sacrifice number three forces White’s king onto the exposed f4-square.'
      },
      39: {
        comment: 'Bg4+! Sacrificing the fourth and final minor piece leads to an unavoidable pawn mate.'
      },
      43: {
        comment: 'h5# — a humble pawn delivers checkmate right in the middle of the board.'
      }
    }
  },
  {
    id: 'rotlewi-rubinstein-1907',
    title: "Rubinstein's Immortal",
    white: 'Gersz Rotlewi',
    black: 'Akiba Rubinstein',
    year: 1907,
    event: 'Lodz',
    eco: 'D32',
    result: '0-1',
    defaultSide: 'b',
    startPlyForGuess: 36,
    summary: 'Akiba Rubinstein weaves a textbook coordination attack, crowned by 22...Rxc3!! and 23...Rd2!!.',
    moves: [
      'd4', 'd5', 'Nf3', 'e6', 'e3', 'c5', 'c4', 'Nc6', 'Nc3', 'Nf6',
      'dxc5', 'Bxc5', 'a3', 'a6', 'b4', 'Bd6', 'Bb2', 'O-O', 'Qd2', 'Qe7',
      'Bd3', 'dxc4', 'Bxc4', 'b5', 'Bd3', 'Rd8', 'Qe2', 'Bb7', 'O-O', 'Ne5',
      'Nxe5', 'Bxe5', 'f4', 'Bc7', 'e4', 'Rac8', 'e5', 'Bb6+', 'Kh1', 'Ng4',
      'Be4', 'Qh4', 'g3', 'Rxc3', 'gxh4', 'Rd2', 'Qxd2', 'Bxe4+', 'Qg2', 'Rh3'
    ],
    highlights: {
      37: {
        comment: 'Bb6+ seizes the open diagonal with check before launching the kingside pieces.',
        goodAlternatives: ['Ne8']
      },
      39: {
        comment: 'Leaping to g4 eyes h2 and f2 simultaneously.'
      },
      41: {
        comment: 'Setting up brutal mating threats on h2 while daring White to play g3.'
      },
      43: {
        comment: '22...Rxc3!! Leaving the queen hanging! Capturing the queen runs straight into Bxe4+ and mates on h2.'
      },
      45: {
        comment: '23...Rd2!! Another deflection sacrifice — White’s queen is overloaded guarding e4 and h2.'
      },
      49: {
        comment: '25...Rh3! Quiet, icy perfection: mate on h2 cannot be stopped without losing the queen and rook.'
      }
    }
  },
  {
    id: 'evergreen-game-1852',
    title: 'The Evergreen Game',
    white: 'Adolf Anderssen',
    black: 'Jean Dufresne',
    year: 1852,
    event: 'Berlin',
    eco: 'C52',
    result: '1-0',
    defaultSide: 'w',
    startPlyForGuess: 28,
    summary: 'Adolf Anderssen’s daring Evans Gambit combination, sealed with 19. Rad1!! and 21. Qxd7+!!.',
    moves: [
      'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3', 'Ba5',
      'd4', 'exd4', 'O-O', 'd3', 'Qb3', 'Qf6', 'e5', 'Qg6', 'Re1', 'Nge7',
      'Ba3', 'b5', 'Qxb5', 'Rb8', 'Qa4', 'Bb6', 'Nbd2', 'Bb7', 'Ne4', 'Qf5',
      'Bxd3', 'Qh5', 'Nf6+', 'gxf6', 'exf6', 'Rg8', 'Rad1', 'Qxf3', 'Rxe7+', 'Nxe7',
      'Qxd7+', 'Kxd7', 'Bf5+', 'Ke8', 'Bd7+', 'Kf8', 'Bxe7#'
    ],
    highlights: {
      28: {
        comment: 'Centralizing the knight with tempo toward d6 and f6 keeps Black under relentless pressure.',
        goodAlternatives: ['Bxd3']
      },
      32: {
        comment: '17. Nf6+! Splitting Black’s kingside pawns open and keeping the king stuck on e8.',
        goodAlternatives: ['Nd6+']
      },
      36: {
        comment: '19. Rad1!! Instead of saving the f3-knight, Anderssen brings his final rook to d1 — setting an immortal trap.'
      },
      38: {
        comment: 'Rxe7+ eliminates the defender of d7 with check.'
      },
      40: {
        comment: '21. Qxd7+!! The queen sacrifice strips away Black’s last shield.'
      },
      42: {
        comment: 'Double check! The king has only e8 or c7 — both lose cleanly.'
      },
      46: {
        comment: 'Bxe7# — two bishops and a pawn deliver checkmate in the corner.'
      }
    }
  },
  {
    id: 'immortal-game-1851',
    title: 'The Immortal Game',
    white: 'Adolf Anderssen',
    black: 'Lionel Kieseritzky',
    year: 1851,
    event: 'London Casual Match',
    eco: 'C33',
    result: '1-0',
    defaultSide: 'w',
    startPlyForGuess: 30,
    summary: 'Anderssen sacrificed both rooks, a bishop, and his queen to deliver a three-minor-piece checkmate.',
    moves: [
      'e4', 'e5', 'f4', 'exf4', 'Bc4', 'Qh4+', 'Kf1', 'b5', 'Bxb5', 'Nf6',
      'Nf3', 'Qh6', 'd3', 'Nh5', 'Nh4', 'Qg5', 'Nf5', 'c6', 'g4', 'Nf6',
      'Rg1', 'cxb5', 'h4', 'Qg6', 'h5', 'Qg5', 'Qf3', 'Ng8', 'Bxf4', 'Qf6',
      'Nc3', 'Bc5', 'Nd5', 'Qxb2', 'Bd6', 'Bxg1', 'e5', 'Qxa1+', 'Ke2', 'Na6',
      'Nxg7+', 'Kd8', 'Qf6+', 'Nxf6', 'Be7#'
    ],
    highlights: {
      30: {
        comment: 'White calmly develops the knight toward d5 while ignoring Black’s threat on b2.',
        goodAlternatives: ['d4']
      },
      32: {
        comment: '17. Nd5! Seizing the central outpost and threatening Nc7+.',
        goodAlternatives: ['Bd6']
      },
      34: {
        comment: '18. Bd6!! Offering both rooks in the corners to cut off Black’s dark squares.'
      },
      36: {
        comment: '19. e5! Sealing off the f6-square so Black’s queen cannot return to defend g7.'
      },
      42: {
        comment: '22. Qf6+!! Sacrificing the queen to deflect Black’s last remaining defender from e7.'
      },
      44: {
        comment: '23. Be7# — two knights and a bishop finish off the enemy king.'
      }
    }
  },
  {
    id: 'morphy-anderssen-1858',
    title: "Morphy's 17-Move Crush",
    white: 'Paul Morphy',
    black: 'Adolf Anderssen',
    year: 1858,
    event: 'Paris Match, Game 9',
    eco: 'B44',
    result: '1-0',
    defaultSide: 'w',
    startPlyForGuess: 14,
    summary: 'In their unofficial world championship match, Morphy dismantled Anderssen’s Sicilian in just 17 moves.',
    moves: [
      'e4', 'c5', 'd4', 'cxd4', 'Nf3', 'Nc6', 'Nxd4', 'e6', 'Nb5', 'd6',
      'Bf4', 'e5', 'Be3', 'f5', 'N1c3', 'f4', 'Nd5', 'fxe3', 'Nbc7+', 'Kf7',
      'Qf3+', 'Nf6', 'Bc4', 'Nd4', 'Nxf6+', 'd5', 'Bxd5+', 'Kg6', 'Qh5+', 'Kxf6',
      'fxe3', 'Nxc2+', 'Ke2'
    ],
    highlights: {
      14: {
        comment: '14. N1c3! Ignoring the pawn thrust to aim directly at c7 and d5.',
        goodAlternatives: ['c4']
      },
      16: {
        comment: '17. Nd5! Offering the dark-squared bishop on e3 for an explosive attack on c7 and f7.'
      },
      20: {
        comment: 'Qf3+ drags the knight back into a deadly discovered-check pin.'
      },
      24: {
        comment: 'Nxf6+! Ripping away Black’s shield with tempo on the king.'
      },
      28: {
        comment: 'Qh5+ draws Black’s king straight out into the middle of the board.'
      }
    }
  },
  {
    id: 'spassky-fischer-1972-g6',
    title: 'Fischer vs Spassky · Game 6',
    white: 'Bobby Fischer',
    black: 'Boris Spassky',
    year: 1972,
    event: 'World Championship, Reykjavik',
    eco: 'D59',
    result: '1-0',
    defaultSide: 'w',
    startPlyForGuess: 26,
    summary: 'Fischer switched to 1.c4 for the first time in his championship match and outplayed Spassky in crystalline positional style.',
    moves: [
      'c4', 'e6', 'Nf3', 'd5', 'd4', 'Nf6', 'Nc3', 'Be7', 'Bg5', 'O-O',
      'e3', 'h6', 'Bh4', 'b6', 'cxd5', 'Nxd5', 'Bxe7', 'Qxe7', 'Nxd5', 'exd5',
      'Rc1', 'Be6', 'Qa4', 'c5', 'Qa3', 'Rc8', 'Bb5', 'a6', 'dxc5', 'bxc5',
      'O-O', 'Ra7', 'Be2', 'Nd7', 'Nd4', 'Qf8', 'Nxe6', 'fxe6', 'e4', 'd4',
      'f4', 'Qe7', 'e5', 'Rb8', 'Bc4', 'Kh8', 'Qh3', 'Nf8', 'b3', 'a5',
      'f5', 'exf5', 'Rxf5', 'Nh7', 'Rcf1', 'Qd8', 'Qg3', 'Re7', 'h4', 'Rbb7',
      'e6', 'Rbc7', 'Qe5', 'Qe8', 'a4', 'Qd8', 'R1f2', 'Qe8', 'R2f3', 'Qd8',
      'Bd3', 'Qe8', 'Qe4', 'Nf6', 'Rxf6', 'gxf6', 'Rxf6', 'Kg8', 'Bc4', 'Kh8',
      'Qf4'
    ],
    highlights: {
      26: {
        comment: '14. Bb5! Freezing Black’s queenside pawn majority before capturing on c5.',
        goodAlternatives: ['Be2']
      },
      38: {
        comment: '20. e4! Breaking open the center to target Black’s hanging e6-pawn.'
      },
      50: {
        comment: '26. f5! Opening the f-file onto Black’s king while isolating the weak e6-pawn.'
      },
      74: {
        comment: '38. Rxf6! The decisive exchange sacrifice blows open the g7-shield — Spassky resigned 3 moves later and applauded.'
      }
    }
  },
  {
    id: 'botvinnik-capablanca-1938',
    title: "Botvinnik's Strategic Breakthrough",
    white: 'Mikhail Botvinnik',
    black: 'José Raúl Capablanca',
    year: 1938,
    event: 'AVRO Super-Tournament',
    eco: 'E40',
    result: '1-0',
    defaultSide: 'w',
    startPlyForGuess: 42,
    summary: 'Botvinnik prepared a thematic pawn roller against Capablanca’s Nimzo-Indian, finishing with 30.Ba3!! and 31.Nh5+!!.',
    moves: [
      'd4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'd5', 'a3', 'Bxc3+',
      'bxc3', 'c5', 'cxd5', 'exd5', 'Bd3', 'O-O', 'Ne2', 'b6', 'O-O', 'Ba6',
      'Bxa6', 'Nxa6', 'Bb2', 'Qd7', 'a4', 'Rfe8', 'Qd3', 'c4', 'Qc2', 'Nb8',
      'Rae1', 'Nc6', 'Ng3', 'Na5', 'f3', 'Nb3', 'e4', 'Qxa4', 'e5', 'Nd7',
      'Qf2', 'g6', 'f4', 'f5', 'exf6', 'Nxf6', 'f5', 'Rxe1', 'Rxe1', 'Re8',
      'Re6', 'Rxe6', 'fxe6', 'Kg7', 'Qf4', 'Qe8', 'Qe5', 'Qe7', 'Ba3', 'Qxa3',
      'Nh5+', 'gxh5', 'Qg5+', 'Kf8', 'Qxf6+', 'Kg8', 'e7', 'Qc1+', 'Kf2', 'Qc2+',
      'Kg3', 'Qd3+', 'Kh4', 'Qe4+', 'Kxh5', 'Qe2+', 'Kh4', 'Qe4+', 'g4', 'Qe1+',
      'Kh5'
    ],
    highlights: {
      42: {
        comment: '22. f4! Launching the unstoppable f4-f5 kingside break while Black’s knight is stranded on b3.'
      },
      50: {
        comment: '26. Re6! Planting an unchallenged monster rook on e6 to create a passed e-pawn.'
      },
      58: {
        comment: '30. Ba3!! Deflecting Black’s queen away from the f6-knight.'
      },
      60: {
        comment: '31. Nh5+!! Clearing the g5-square with check — White’s queen sweeps through Black’s king.'
      }
    }
  },
  {
    id: 'karpov-unzicker-1974',
    title: "Karpov's Positional Bind",
    white: 'Anatoly Karpov',
    black: 'Wolfgang Unzicker',
    year: 1974,
    event: 'Nice Olympiad',
    eco: 'C98',
    result: '1-0',
    defaultSide: 'w',
    startPlyForGuess: 38,
    summary: 'Karpov sealed the queenside, parked his bishop on a7 (24.Ba7!!), and suffocated Black across the entire board.',
    moves: [
      'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7',
      'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Na5', 'Bc2', 'c5',
      'd4', 'Qc7', 'Nbd2', 'Nc6', 'd5', 'Nd8', 'a4', 'Rb8', 'axb5', 'axb5',
      'b4', 'Nb7', 'Nf1', 'Bd7', 'Be3', 'Ra8', 'Qd2', 'Rfc8', 'Bd3', 'g6',
      'Ng3', 'Bf8', 'Ra2', 'c4', 'Bb1', 'Qd8', 'Ba7', 'Ne8', 'Bc2', 'Nc7',
      'Rea1', 'Qe7', 'Bb1', 'Be8', 'Ne2', 'Nd8', 'Nh2', 'Bg7', 'f4', 'f6',
      'f5', 'g5', 'Bc2', 'Bf7', 'Ng3', 'Nb7', 'Bd1', 'h6', 'Bh5', 'Qe8',
      'Qd1', 'Nd8', 'Ra3', 'Kf8', 'R1a2', 'Kg8', 'Ng4', 'Kf8', 'Ne3', 'Kg8',
      'Bxf7+', 'Nxf7', 'Qh5', 'Nd8', 'Qg6', 'Kf8', 'Nh5'
    ],
    highlights: {
      38: {
        comment: 'Holding the tension while routing the knights peacefully toward the kingside.'
      },
      46: {
        comment: '24. Ba7!! The iconic bishop move plugs the a-file, preventing Black from trading rooks ever again.'
      },
      58: {
        comment: '30. f4! Opening the second front on the kingside once Black is paralyzed on the queenside.'
      },
      82: {
        comment: '42. Qg6! Invading the weakened light squares — Black resigned before Nh5-g7.'
      }
    }
  },
  {
    id: 'capablanca-tartakower-1924',
    title: "Capablanca's King March",
    white: 'José Raúl Capablanca',
    black: 'Savielly Tartakower',
    year: 1924,
    event: 'New York International',
    eco: 'A80',
    result: '1-0',
    defaultSide: 'w',
    startPlyForGuess: 56,
    summary: 'In one of chess history’s finest rook endgames, Capablanca sacrificed two pawns to march his king straight to g6.',
    moves: [
      'd4', 'f5', 'Nf3', 'e6', 'c4', 'Nf6', 'Bg5', 'Be7', 'Nc3', 'O-O',
      'e3', 'b6', 'Bd3', 'Bb7', 'O-O', 'Qe8', 'Qe2', 'Ne4', 'Bxe7', 'Nxc3',
      'bxc3', 'Qxe7', 'a4', 'Bxf3', 'Qxf3', 'Nc6', 'Rfb1', 'Rae8', 'Qh3', 'Rf6',
      'f4', 'Na5', 'Qf3', 'd6', 'Re1', 'Qd7', 'e4', 'fxe4', 'Qxe4', 'g6',
      'g3', 'Kf8', 'Kg2', 'Rf7', 'h4', 'd5', 'cxd5', 'exd5', 'Qxe8+', 'Qxe8',
      'Rxe8+', 'Kxe8', 'h5', 'Rf6', 'hxg6', 'hxg6', 'Rh1', 'Kf8', 'Rh7', 'Rc6',
      'g4', 'Nc4', 'g5', 'Ne3+', 'Kf3', 'Nf5', 'Bxf5', 'gxf5', 'Kg3', 'Rxc3+',
      'Kh4', 'Rf3', 'g6', 'Rxf4+', 'Kg5', 'Re4', 'Kf6', 'Kg8', 'Rg7+', 'Kh8',
      'Rxc7', 'Re8', 'Kxf5', 'Re4', 'Kf6', 'Rf4+', 'Ke5', 'Rg4', 'g7+', 'Kg8',
      'Rxa7', 'Rg1', 'Kxd5', 'Rc1', 'Kd6', 'Rc2', 'd5', 'Rc1', 'Rc7', 'Ra1',
      'Kc6', 'Rxa4', 'd6'
    ],
    highlights: {
      56: {
        comment: '29. Rh7! Invading the seventh rank immediately rather than passively guarding c3.'
      },
      68: {
        comment: '35. Kg3! Giving up the c3-pawn on purpose so the White king joins the attack on Black’s camp.'
      },
      70: {
        comment: '36. Kh4! Ignoring the f4-pawn too — the passed g-pawn and active king decide everything.'
      },
      76: {
        comment: '39. Kf6! Threatening g7+ and Rh8# — pure endgame geometry.'
      }
    }
  }
];

export function loadGuessGmRecords(): Record<string, GuessGmRecord> {
  try {
    const raw = localStorage.getItem(GUESS_GM_RECORDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, GuessGmRecord>) : {};
  } catch {
    return {};
  }
}

export function saveGuessGmRecord(
  gameId: string,
  score: number,
  accuracy: number
): Record<string, GuessGmRecord> {
  const records = loadGuessGmRecords();
  const prev = records[gameId];
  const next: Record<string, GuessGmRecord> = {
    ...records,
    [gameId]: {
      bestScore: Math.max(prev?.bestScore ?? 0, score),
      bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, accuracy),
      completedRuns: (prev?.completedRuns ?? 0) + 1,
      lastPlayedAt: new Date().toISOString()
    }
  };
  try {
    localStorage.setItem(GUESS_GM_RECORDS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

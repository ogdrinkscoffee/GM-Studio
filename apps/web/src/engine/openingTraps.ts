export interface OpeningTrap {
  id: string;
  name: string;
  eco: string;
  /** Side that springs the trap. */
  side: 'w' | 'b';
  /** Full SAN line from the starting position, including the trap move. */
  line: string[];
  /** Index into `line` of the move the student must find. */
  trapPly: number;
  /** Why the trap works. */
  idea: string;
  /** What happens if the opponent takes the bait. */
  payoff: string;
  tags: string[];
}

/**
 * Famous opening traps used by Trap Training. Every line is validated against chess.js
 * in the unit tests, so the SAN sequences here are guaranteed legal.
 */
export const OPENING_TRAPS: OpeningTrap[] = [
  {
    id: 'scholars_mate',
    name: "Scholar's Mate",
    eco: 'C20',
    side: 'w',
    line: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'],
    trapPly: 6,
    idea: 'Queen and bishop both hit f7, the weakest square in Black’s camp.',
    payoff: 'Qxf7 is checkmate — the king has no flight square and f7 cannot be defended in time.',
    tags: ['Mate', 'Beginner', 'f7']
  },
  {
    id: 'legal_mate',
    name: "Légal's Mate",
    eco: 'C41',
    side: 'w',
    line: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'],
    trapPly: 8,
    idea: 'The pinned knight on f3 is bait: the queen “hangs”, but the mate comes first.',
    payoff: 'After ...Bxd1, Bxf7+ Ke7 Nd5 is a model mate with two knights and a bishop.',
    tags: ['Mate', 'Sacrifice', 'Pins']
  },
  {
    id: 'fried_liver',
    name: 'Fried Liver Attack',
    eco: 'C57',
    side: 'w',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7'],
    trapPly: 10,
    idea: 'Two knights converge on f7 while Black’s king is still stuck in the centre.',
    payoff: 'Nxf7! Kxf7 Qf3+ wins the knight back with a raging attack on the exposed king.',
    tags: ['Sacrifice', 'Attack', 'f7']
  },
  {
    id: 'blackburne_shilling',
    name: 'Blackburne Shilling Gambit',
    eco: 'C50',
    side: 'b',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5'],
    trapPly: 7,
    idea: 'The ...Nd4 fork bait invites Nxe5, when ...Qg5 hits both g2 and the knight.',
    payoff: 'Nxf7 Qxg2 wins a rook, and Rf1 Qxe4+ leaves Black a healthy pawn up with the attack.',
    tags: ['Gambit', 'Fork', 'Trap']
  },
  {
    id: 'englund_trap',
    name: 'Englund Gambit Trap',
    eco: 'A40',
    side: 'b',
    line: ['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7', 'Bf4', 'Qb4+', 'Bd2', 'Qxb2', 'Bc3', 'Bb4', 'Qd2', 'Bxc3', 'Qxc3', 'Qc1#'],
    trapPly: 9,
    idea: 'The queen raids b2 behind a check, calmly collecting a poisoned pawn.',
    payoff: 'After Bc3 Bb4! the white queen is overloaded and ...Qc1 is back-rank mate.',
    tags: ['Mate', 'Gambit', 'Queen raid']
  },
  {
    id: 'lasker_trap',
    name: 'Lasker Trap',
    eco: 'D08',
    side: 'b',
    line: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4', 'exf2+', 'Ke2', 'fxg1=N+'],
    trapPly: 9,
    idea: 'In the Albin Countergambit the pawn on d4 is a time bomb, not a weakness.',
    payoff: 'The pawn promotes with check — and it promotes to a knight, forking king and queen.',
    tags: ['Promotion', 'Gambit', 'Advanced']
  },
  {
    id: 'fishing_pole',
    name: 'Fishing Pole Trap',
    eco: 'C65',
    side: 'b',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Ng4', 'h3', 'h5', 'hxg4', 'hxg4', 'Ne1', 'Qh4'],
    trapPly: 13,
    idea: 'With the h-file open and the f3 knight pinned, every defender is suddenly late.',
    payoff: '...Qh4 threatens mate on h2; f3 g3 Qh1# is unstoppable once the rook joins.',
    tags: ['Mate', 'h-file', 'Advanced']
  },
  {
    id: 'stafford_gambit',
    name: 'Stafford Gambit',
    eco: 'C42',
    side: 'b',
    line: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nc6', 'Nxc6', 'dxc6', 'd3', 'Bc5', 'Be2', 'h5'],
    trapPly: 11,
    idea: 'Black concedes a pawn for rapid development and a kingside pawn storm.',
    payoff: '...h5 followed by ...h4 and ...Ng4 gives Black a fierce attack on the uncastled king.',
    tags: ['Gambit', 'Attack', 'Petrov']
  },
  {
    id: 'noahs_ark_trap',
    name: "Noah's Ark Trap",
    eco: 'C71',
    side: 'b',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4', 'c5', 'Qd5', 'Be6', 'Qc6+', 'Bd7', 'Qd5', 'c4'],
    trapPly: 21,
    idea: 'After White greedily grabs d4 with the Queen, Black closes the cage on the Ruy Lopez bishop.',
    payoff: '...c4 traps the b3 bishop completely — White loses a full piece in the opening.',
    tags: ['Trapped Piece', 'Ruy Lopez', 'Pawns']
  },
  {
    id: 'elephant_trap',
    name: 'Elephant Trap (QGD)',
    eco: 'D52',
    side: 'b',
    line: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5', 'Nxd5', 'Bxd8', 'Bb4+', 'Qd2', 'Bxd2+', 'Kxd2', 'Kxd8'],
    trapPly: 11,
    idea: 'White thinks d5 is pinned by the Bg5–Qd8 alignment, forgetting the knight is defended tactically.',
    payoff: '...Nxd5 sacrifices the queen briefly, then ...Bb4+ wins White’s queen back and leaves Black a whole knight up.',
    tags: ['Queen Sacrifice', 'Discovered', 'QGD']
  },
  {
    id: 'cambridge_springs_trap',
    name: 'Cambridge Springs Trap',
    eco: 'D52',
    side: 'b',
    line: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'e3', 'c6', 'Nf3', 'Qa5', 'Nd2', 'Bb4', 'Qc2', 'O-O', 'Bd3', 'dxc4', 'Bxf6', 'cxd3'],
    trapPly: 19,
    idea: 'When White grabs on f6 thinking it defends d3, Black uses an intermediate capture.',
    payoff: '...cxd3 wins a clean piece because both bishops are hanging and White’s queen is deflected.',
    tags: ['Zwischenzug', 'QGD', 'Pin']
  },
  {
    id: 'halosar_trap',
    name: 'Halosar Trap',
    eco: 'D00',
    side: 'w',
    line: ['d4', 'd5', 'e4', 'dxe4', 'Nc3', 'Nf6', 'f3', 'exf3', 'Qxf3', 'Qxd4', 'Be3', 'Qb4', 'O-O-O', 'Bg4', 'Nb5', 'Bxf3', 'Nxc7#'],
    trapPly: 16,
    idea: 'In the Blackmar-Diemer Gambit, White ignores the pinned queen on f3 for a back-rank smother.',
    payoff: 'After ...Bxf3?? White delivers Nxc7# — a stunning minor-piece checkmate.',
    tags: ['Mate', 'Gambit', 'Smother']
  },
  {
    id: 'siberian_trap',
    name: 'Siberian Trap (Smith-Morra)',
    eco: 'B21',
    side: 'b',
    line: ['e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3', 'Nc6', 'Nf3', 'e6', 'Bc4', 'Qc7', 'O-O', 'Nf6', 'Qe2', 'Ng4', 'h3', 'Nd4'],
    trapPly: 17,
    idea: 'Both Black knights crash down toward h2 and f3, overloading White’s queen and knight.',
    payoff: '...Nd4! attacks the queen and threatens ...Nxf3+ followed by ...Qh2# — winning on the spot.',
    tags: ['Sicilian', 'Overload', 'Mate Threat']
  },
  {
    id: 'rubinstein_trap_qgd',
    name: 'Rubinstein Trap',
    eco: 'D61',
    side: 'w',
    line: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'Nbd7', 'Rc1', 'Re8', 'Qc2', 'a6', 'cxd5', 'exd5', 'Bd3', 'c6', 'O-O', 'h6', 'Bf4', 'Nh5', 'Nxd5'],
    trapPly: 24,
    idea: 'Black chases the dark-squared bishop to f4, leaving c7 and d5 fatally underprotected.',
    payoff: 'Nxd5! exploits the pin along the c-file — ...cxd5 drops c7 or loses the queen after Bc7.',
    tags: ['Pin', 'QGD', 'Tactic']
  },
  {
    id: 'monticelli_trap',
    name: 'Monticelli Trap (Bogo-Indian)',
    eco: 'E11',
    side: 'w',
    line: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'Bb4+', 'Bd2', 'Bxd2+', 'Qxd2', 'b6', 'g3', 'Bb7', 'Bg2', 'O-O', 'Nc3', 'Ne4', 'Qc2', 'Nxc3', 'Ng5'],
    trapPly: 18,
    idea: 'Instead of recapturing on c3 right away, White threatens both Bxb7 and Qxh7#.',
    payoff: '10.Ng5! threatens checkmate on h7 and the b7 bishop at once, winning material immediately.',
    tags: ['Zwischenzug', 'Mate Threat', 'Indian']
  },
  {
    id: 'mortimer_trap',
    name: 'Mortimer Trap (Ruy Lopez)',
    eco: 'C65',
    side: 'b',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'd3', 'Ne7', 'Nxe5', 'c6', 'Nc4', 'Ng6', 'Ba4', 'b5'],
    trapPly: 9,
    idea: 'Black leaves the e5 pawn seemingly hanging while preparing ...c6 and ...Qa5+.',
    payoff: 'Even after White retreats the knight, ...c6 and ...b5 fork or trap the bishop and grab initiative.',
    tags: ['Fork', 'Ruy Lopez', 'Trap']
  },
  {
    id: 'budapest_smothered',
    name: 'Budapest Smothered Mate',
    eco: 'A52',
    side: 'b',
    line: ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4', 'Bf4', 'Nc6', 'Nf3', 'Bb4+', 'Nbd2', 'Qe7', 'a3', 'Ngxe5', 'axb4', 'Nd3#'],
    trapPly: 15,
    idea: 'White greedily grabs the pinned bishop on b4, forgetting the e2 pawn is pinned along the e-file.',
    payoff: '...Nd3# is an instant smothered mate right in the center of the board!',
    tags: ['Mate', 'Smother', 'Pin']
  },
  {
    id: 'tennison_icbm',
    name: 'Tennison Queen Trap',
    eco: 'A06',
    side: 'w',
    line: ['Nf3', 'd5', 'e4', 'dxe4', 'Ng5', 'Nf6', 'd3', 'exd3', 'Bxd3', 'h6', 'Nxf7', 'Kxf7', 'Bg6+', 'Kxg6', 'Qxd8'],
    trapPly: 10,
    idea: 'After ...h6?? weakens g6, White sacrifices the knight on f7 to lure the king into a discovered attack.',
    payoff: 'Bg6+ forces Kxg6, deflecting the king away from defending the queen on d8.',
    tags: ['Deflection', 'Queen Win', 'Gambit']
  },
  {
    id: 'bodens_mate_trap',
    name: "Boden's Mate Pattern",
    eco: 'C24',
    side: 'b',
    line: ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'c6', 'Nc3', 'd5', 'exd5', 'cxd5', 'Bb3', 'Nc6', 'Bg5', 'Be6', 'Nf3', 'Be7', 'O-O', 'O-O', 'Qe2', 'Qd7', 'Rad1', 'Rad8', 'Rfe1', 'd4'],
    trapPly: 23,
    idea: 'Black seizes central space with ...d4 while keeping the dark- and light-squared bishop crossfire primed.',
    payoff: '...d4 drives White’s knight off c3 and claims a dominant central bind.',
    tags: ['Center', 'Space', 'Bishops']
  },
  {
    id: 'kieninger_trap',
    name: 'Kieninger Trap (Budapest)',
    eco: 'A52',
    side: 'b',
    line: ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4', 'Nf3', 'Nc6', 'Bf4', 'Bb4+', 'Nc3', 'Qe7', 'Qd5', 'Bxc3+', 'bxc3', 'Qa3', 'Rc1', 'f6'],
    trapPly: 17,
    idea: 'Black sacrifices a pawn temporarily to swarm White’s fractured queenside pawns and uncastled center.',
    payoff: 'After ...Qa3 and ...f6, Black regains the pawn cleanly with overwhelming pressure on c3 and a2.',
    tags: ['Gambit', 'Queenside', 'Trap']
  }
];

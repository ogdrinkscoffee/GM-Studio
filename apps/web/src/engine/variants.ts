import { VariantDefinition } from '../types/chess';
import { Chess, Square } from 'chess.js';

export const CHESS_VARIANTS: VariantDefinition[] = [
  {
    id: 'standard',
    name: 'Standard Chess',
    tagline: 'The classical game of kings',
    description: 'Traditional FIDE rules, standard starting position, full Stockfish analysis and evaluation.',
    specialRules: ['Standard checkmate and draw rules', '50-move rule and threefold repetition'],
    icon: '♚',
    category: 'Popular',
  },
  {
    id: 'chaturanga',
    name: 'Chaturanga (Ancient Indian Chess)',
    tagline: 'The 6th-century Gupta Empire ancestor of chess',
    description: 'Played on an 8x8 Ashtapada board. Features Raja (King), Mantri (Counselor), Gaja (Elephant), Ashva (Horse), Ratha (Chariot), and Padati (Infantry). No castling; victory by checkmate or baring the opponent Raja.',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1',
    specialRules: [
      'Gaja (Elephant / Bishop spot) leaps 2 squares diagonally over any piece (Alfil)',
      'Mantri (Counselor / Queen spot) moves 1 square diagonally (Ferz)',
      'Padati (Pawns) move 1 step forward, capture diagonally, promote to Mantri on rank 8 (no double-step, no en passant)',
      'Ratha (Chariots) slide orthogonally like Rooks; Ashva (Horses) jump like Knights',
      'No castling allowed',
      'Victory by Checkmate or Baring the enemy Raja (capturing all non-king enemy pieces)'
    ],
    icon: '🐘',
    category: 'Historical',
  },
  {
    id: 'chess960',
    name: 'Chess960 (Fischer Random)',
    tagline: 'End the opening memorization',
    description: 'Back-rank pieces are randomly shuffled with bishops on opposite colors and the king between both rooks.',
    specialRules: ['960 valid starting positions', 'Castling rules preserved with original destination squares'],
    icon: '🎲',
    category: 'Popular',
  },
  {
    id: 'king_of_the_hill',
    name: 'King of the Hill',
    tagline: 'Occupy the throne at the center',
    description: 'Bring your King to any of the four central squares (d4, e4, d5, e5) to claim immediate victory!',
    specialRules: ['Control center squares d4, e4, d5, e5 with your King', 'Standard checkmate also wins'],
    icon: '⛰️',
    category: 'Popular',
  },
  {
    id: 'three_check',
    name: 'Three-Check',
    tagline: 'Deliver 3 checks to win',
    description: 'Check the opponent King three times in total. Fast, aggressive tactical play where every check counts.',
    specialRules: ['First player to check the opponent king 3 times wins', 'Tracks checks delivered per side'],
    icon: '⚡',
    category: 'Popular',
  },
  {
    id: 'atomic',
    name: 'Atomic Chess',
    tagline: 'Explosive tactical devastation',
    description: 'Every capture triggers a catastrophic explosion destroying the capturing piece, captured piece, and all adjacent pieces except pawns!',
    specialRules: ['Capturing destroys the piece and surrounding non-pawns', 'Kings cannot capture because they would explode'],
    icon: '💥',
    category: 'Chaotic',
  },
  {
    id: 'horde',
    name: 'Horde Chess',
    tagline: 'White peasant horde vs Black army',
    description: 'White commands an armada of 36 pawns spanning ranks 1-4. Black commands a standard army with a King.',
    startFen: 'rnbqkbnr/pppppppp/8/1PPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP w kq - 0 1',
    specialRules: ['White has no King and wins by checkmating Black', 'Black wins by capturing all White pawns'],
    icon: '🛡️',
    category: 'Chaotic',
  },
  {
    id: 'antichess',
    name: 'Antichess (Losing Chess)',
    tagline: 'First to lose all pieces wins',
    description: 'Captures are mandatory! The first player to lose all their pieces (or have no legal moves left) wins the game.',
    specialRules: ['Captures are compulsory when available', 'Kings have no royal status (can be captured)'],
    icon: '🔄',
    category: 'Chaotic',
  },
  {
    id: 'racing_kings',
    name: 'Racing Kings',
    tagline: 'First King to the 8th rank wins',
    description: 'Both armies start on the 1st and 2nd ranks. Race your king to the 8th rank without putting yourself in check!',
    startFen: '8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - - 0 1',
    specialRules: ['Checks are illegal', 'First king to reach rank 8 wins'],
    icon: '🏎️',
    category: 'Tactical',
  },
  {
    id: 'crazyhouse',
    name: 'Crazyhouse',
    tagline: 'Captured pieces join your reserve',
    description: 'Whenever you capture an opponent piece, it changes to your color and is placed in your pocket to drop back on the board.',
    specialRules: ['Captured pieces go into player pocket', 'Spend a turn dropping a captured piece anywhere'],
    icon: '🎪',
    category: 'Popular',
  },
  {
    id: 'fog_of_war',
    name: 'Fog of War (Dark Chess)',
    tagline: 'Imperfect information warfare',
    description: 'You only see squares that your pieces occupy or can legally attack. Opponent moves lurk in the shadows.',
    specialRules: ['Board squares obscured unless in your line of sight', 'True stealth strategy'],
    icon: '🌫️',
    category: 'Tactical',
  },
  {
    id: 'duck_chess',
    name: 'Duck Chess',
    tagline: 'The notorious quacking blocker',
    description: 'After every move, you must move a neutral Rubber Duck to any unoccupied square. Neither side can move onto or through the duck!',
    specialRules: ['Duck placed on an empty square each turn', 'Duck completely obstructs diagonals, files, and squares'],
    icon: '🦆',
    category: 'Chaotic',
  },
  {
    id: 'absorption',
    name: 'Absorption Chess',
    tagline: 'Pieces absorb enemy powers',
    description: 'When a piece captures an opponent piece, it permanently gains that captured piece\'s movement profile.',
    specialRules: ['Knights can absorb Bishop diagonals', 'Rooks can gain Knight hopping'],
    icon: '🧬',
    category: 'Tactical',
  },
  {
    id: 'knightmare',
    name: 'Knightmare Chess',
    tagline: 'Hyper-agile equestrian chaos',
    description: 'Knights are supercharged: they can jump two L-shapes in a single turn if the intermediate square is clear.',
    specialRules: ['Super-knights dominate the board', 'Rapid king hunting'],
    icon: '🦄',
    category: 'Chaotic',
  },
  {
    id: 'pawns_only',
    name: 'Pawns Endgame Race',
    tagline: 'Purity of pawn structures and promotion',
    description: 'Only Kings and 8 pawns per side. Master opposition, triangulation, passed pawns, and break-through lines.',
    startFen: '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1',
    specialRules: ['Fast endgame promotion race', 'Tests endgame precision'],
    icon: '♟️',
    category: 'Endgame',
  },
  {
    id: 'queens_mayhem',
    name: 'Queens Only Mayhem',
    tagline: 'Kings guarded by 7 queens',
    description: 'Every non-king piece is replaced by a Queen. Total tactical fireworks and instant checkmate threats!',
    startFen: 'qqqqkqqq/8/8/8/8/8/8/QQQQKQQQ w - - 0 1',
    specialRules: ['Extreme tactical alertness', '7 Queens per side'],
    icon: '👑',
    category: 'Chaotic',
  },
  {
    id: 'peasant_revolt',
    name: 'Peasant Revolt',
    tagline: '8 pawns vs 4 noble knights',
    description: 'Asymmetric battle: White has King and 8 pawns; Black has King and 4 Knights. Can peasant solidarity prevail?',
    startFen: '1nnk1nn1/8/8/8/8/8/PPPPPPPP/4K3 w - - 0 1',
    specialRules: ['Asymmetric pieces', 'Pawn phalanx vs Knight agility'],
    icon: '⚔️',
    category: 'Historical',
  },
  {
    id: 'almost_chess',
    name: 'Almost Chess',
    tagline: 'The legendary Chancellor replaces the Queen',
    description: 'Queens are replaced with the historical Chancellor piece (moves like a Rook + Knight combined).',
    startFen: 'rnbckbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBCKBNR w KQkq - 0 1',
    specialRules: ['Compound piece Chancellor', 'Devastating forks and file control'],
    icon: '🏰',
    category: 'Historical',
  },
  {
    id: 'grand_chess',
    name: 'Grand Tactical Chess',
    tagline: 'Expanded fairy piece tactical arena',
    description: 'Features specialized auxiliary pieces and deep tactical lines across extended files.',
    specialRules: ['Fairy piece mechanics', 'Open tactical board'],
    icon: '🏛️',
    category: 'Historical',
  },
  {
    id: 'upside_down',
    name: 'Upside Down Chess',
    tagline: 'Inverted starting ranks',
    description: 'White begins on rank 8 moving down; Black begins on rank 1 moving up. Disorients standard opening muscle memory!',
    startFen: 'RNBQKBNR/PPPPPPPP/8/8/8/8/pppppppp/rnbqkbnr w - - 0 1',
    specialRules: ['Pawns move in reverse direction', 'Instant close-quarters combat'],
    icon: '🙃',
    category: 'Chaotic',
  },
  {
    id: 'endgame_lucena',
    name: 'Lucena & Philidor Drill',
    tagline: 'Master the bridge building technique',
    description: 'Essential theoretical rook and pawn endgame position. White must build a bridge with the rook to promote.',
    startFen: '1K1k4/1P6/8/8/8/8/8/r6R w - - 0 1',
    specialRules: ['Fundamental GM endgame study', 'Master the rook bridge'],
    icon: '🌉',
    category: 'Endgame',
  },
  {
    id: 'checkless',
    name: 'Checkless Chess',
    tagline: 'Checks are forbidden except mate',
    description: 'A move that delivers check is strictly illegal unless it is an immediate and unavoidable checkmate.',
    specialRules: ['No checking without mate', 'Kings can walk into what would normally be checked squares'],
    icon: '⛔',
    category: 'Tactical',
  },
  {
    id: 'anti_queen',
    name: 'Anti-Queen Chess',
    tagline: 'Queens can sacrifice friendly pieces',
    description: 'Queens can capture their own pieces to open up files, redeploy instantly, or save high-value targets.',
    specialRules: ['Queen can capture friendly pawns and pieces', 'High mobility sacrifices'],
    icon: '🎯',
    category: 'Tactical',
  },
  {
    id: 'extinction',
    name: 'Extinction Chess',
    tagline: 'Wipe out any complete species',
    description: 'Win by capturing all of any single piece type: all 8 pawns, both knights, both bishops, both rooks, or the queen/king.',
    specialRules: ['Eliminating all pieces of one type wins immediately', 'Kings are not special: lose all kings, or all knights, etc.'],
    icon: '🦖',
    category: 'Tactical',
  },
  {
    id: 'giveaway',
    name: 'Giveaway Tactical Blitz',
    tagline: 'Sacrifice blitz sprint',
    description: 'Every turn you must look for ways to force the opponent into winning your material.',
    specialRules: ['Tactical sacrifice calculations', 'Anti-material masterclass'],
    icon: '🎁',
    category: 'Tactical',
  },
  {
    id: 'gladiator',
    name: 'Gladiator Chess',
    tagline: 'First blood receives an invulnerable shield',
    description: 'The first piece on the board to make a capture receives the Gladiator Shield and cannot be captured for 1 full turn!',
    specialRules: ['First capturer gains 1-turn immunity', 'Encourages early bold piece sacrifices'],
    icon: '🛡️',
    category: 'Chaotic',
  },
  {
    id: 'blindfold',
    name: 'Blindfold Chess',
    tagline: 'The ultimate visualization challenge',
    description: 'Pieces are invisible! Tests mental board representation, spatial memory, and deep visualization.',
    specialRules: ['Invisible piece icons', 'Can toggle visual peek mode at any time'],
    icon: '🙈',
    category: 'Tactical',
  },
  {
    id: 'los_alamos',
    name: 'Los Alamos Chess (6×6)',
    tagline: 'Historic 1956 atomic-era computer chess',
    description: 'Played on a compact 6×6 board without bishops, double pawn steps, or castling. Sharp central clashes begin on move one.',
    specialRules: ['6×6 arena with no Bishops', 'No castling or 2-square pawn leaps', 'Also rewards reaching center control'],
    icon: '⚛️',
    category: 'Historical',
  },
  {
    id: 'minichess_5x5',
    name: "Gardner's Minichess (5×5)",
    tagline: 'Lightning-fast pocket warfare on 25 squares',
    description: 'Martin Gardner’s beloved 5×5 miniature variant where every tempo decides the game.',
    specialRules: ['Ultra-compact 5×5 board with K, Q, B, N, R and 5 pawns', 'Immediate tactical confrontation'],
    icon: '📐',
    category: 'Endgame',
  },
  {
    id: 'shatranj',
    name: 'Shatranj (Medieval Persian Chess)',
    tagline: 'The classic Islamic Golden Age ruleset',
    description: 'Direct descendant of Chaturanga and ancestor of European chess. Features Alfil (leaps 2 diagonally), Fers (1 step diagonally), and stalemate/baring victory.',
    specialRules: ['Alfil leaps 2 diagonally; Fers steps 1 diagonally', 'Pawns move 1 step forward and promote to Fers', 'Stalemating or baring the opponent King wins'],
    icon: '🌙',
    category: 'Historical',
  },
  {
    id: 'capablanca_10x8',
    name: 'Capablanca Chess (10×8)',
    tagline: 'World Champion José Capablanca’s grand design',
    description: 'Played on an expanded 10×8 board introducing the compound Archbishop (Bishop+Knight) and Chancellor (Rook+Knight).',
    specialRules: ['10×8 board with files a–j', 'Archbishop combines Bishop & Knight; Chancellor combines Rook & Knight'],
    icon: '🏛️',
    category: 'Historical',
  },
  {
    id: 'cannon_siege',
    name: 'Xiangqi Cannon Siege',
    tagline: 'Screen-hopping siege cannons & imperial guards',
    description: 'Eastern meets Western chess! Classical pieces are reinforced by Xiangqi Cannons that leap across a screen piece to capture and short-range armored Guards.',
    specialRules: ['Cannons slide orthogonally and hop over 1 piece to capture', 'Guards step 1 square in any direction without royal status'],
    icon: '💣',
    category: 'Tactical',
  },
  {
    id: 'amazon_chess',
    name: 'Amazonia (Super-Queen)',
    tagline: 'Queens ascend into unstoppable Amazons',
    description: 'Both Queens are replaced by the fearsome Amazon compound piece (Queen + Knight). Unmatched checking range across every square.',
    specialRules: ['Amazon combines Queen sliding with Knight L-jumps', 'No fortress is safe from smothered or sliding mates'],
    icon: '🐉',
    category: 'Chaotic',
  },
  {
    id: 'light_brigade',
    name: 'Charge of the Light Brigade',
    tagline: 'Three Queens vs Seven Cavalry Knights',
    description: 'Classic asymmetric spectacle: White charges with 3 Queens against Black’s swarming phalanx of 7 Knights.',
    startFen: 'nnnnknnn/pppppppp/8/8/8/8/PPPPPPPP/1Q1QK1Q1 w - - 0 1',
    specialRules: ['White commands 3 Queens; Black commands 7 Knights', 'Asymmetric material strategy'],
    icon: '🐎',
    category: 'Chaotic',
  },
  {
    id: 'weak_chess',
    name: 'Weak! (Pawns & Cavalry Horde)',
    tagline: 'Standard army vs 16 pawns and 7 knights',
    description: 'Face down a relentless cavalry and peasant wave: Black fields 7 Knights and a double wall of 16 Pawns against a classical White army.',
    startFen: 'nnnnknnn/pppppppp/pppppppp/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1',
    specialRules: ['White has the standard army; Black has 16 pawns + 7 knights', 'Test breakthrough tactics against dense pawn barricades'],
    icon: '⚔️',
    category: 'Chaotic',
  },
  {
    id: 'transcendental',
    name: 'Transcendental Shuffle',
    tagline: 'Independent asymmetrical back-rank shuffle',
    description: 'Both White and Black receive independently randomized back-rank armies with opposite-color bishops—pure pattern creativity from move 1.',
    specialRules: ['White and Black start with different shuffled arrangements', 'Opposite-colored bishop guarantee with no castling'],
    icon: '🌀',
    category: 'Popular',
  },
  // EXPANDED 60+ CATALOG VARIANTS (HISTORICAL, LARGE BOARDS, MINIATURES & FAIRY PIECES)
  {
    id: 'gothic',
    name: 'Gothic Chess (10×8)',
    tagline: 'Trice’s 10×8 battleground with Archbishop & Chancellor',
    description: 'Played on a 10×8 board introducing the Archbishop (Bishop+Knight) and Chancellor (Rook+Knight) centered alongside Queen and King.',
    startFen: 'rnbqckabnr/pppppppppp/10/10/10/10/PPPPPPPPPP/RNBQCKABNR w KQkq - 0 1',
    specialRules: ['10×8 board with files a–j', 'Archbishop (BN) & Chancellor (RN) defend central files'],
    icon: '🦇',
    category: 'Historical',
  },
  {
    id: 'grand_10x10',
    name: 'Grand Chess (10×10)',
    tagline: 'Christian Freeling’s 100-square masterpiece',
    description: 'Expanded 10×10 arena where Rooks stand at the corners behind minor & compound pieces, with Pawns advancing from rank 3 and promoting on ranks 8–10.',
    startFen: 'r8r/1nbqkcabn1/pppppppppp/10/10/10/10/PPPPPPPPPP/1NBQKCABN1/R8R w - - 0 1',
    specialRules: ['10×10 grid with files a–j and ranks 1–10', 'Includes Marshal (Chancellor) & Cardinal (Archbishop)', 'Pawns promote on ranks 8–10'],
    icon: '🌐',
    category: 'Historical',
  },
  {
    id: 'janus',
    name: 'Janus Chess (10×8)',
    tagline: 'Dual two-faced Archbishops guarding the flanks',
    description: 'A lively 10×8 German variant featuring two Janus (Archbishop) pieces per side on the b and i files, creating blistering opening threats.',
    startFen: 'ranbkqbnar/pppppppppp/10/10/10/10/PPPPPPPPPP/RANBKQBNAR w KQkq - 0 1',
    specialRules: ['10×8 board with two Archbishops (BN) per side', 'High-velocity diagonal + knight tactics'],
    icon: '🎭',
    category: 'Historical',
  },
  {
    id: 'embassy',
    name: 'Embassy Chess (10×8)',
    tagline: 'Balanced 10×8 Marshal & Cardinal formation',
    description: 'Designed by Kevin Hill on a Grand-Chess-inspired 10×8 array balancing the Queen, King, Chancellor, and Archbishop without undefended corner pawns.',
    startFen: 'rnbqkcabnr/pppppppppp/10/10/10/10/PPPPPPPPPP/RNBQKCABNR w KQkq - 0 1',
    specialRules: ['10×8 board with balanced pawn protection', 'Features Chancellor (RN) and Archbishop (BN)'],
    icon: '🏛️',
    category: 'Historical',
  },
  {
    id: 'birds_chess',
    name: "Bird's Chess (10×8)",
    tagline: 'Henry Bird’s 1874 Victorian Guard & Compound variant',
    description: 'Invented by English master Henry Edward Bird in 1874 on a 10×8 board pitting Rooks, Knights, Bishops, Guard/Chancellor, Queen, and Archbishop.',
    startFen: 'rnbcqkbanr/pppppppppp/10/10/10/10/PPPPPPPPPP/RNBCQKBANR w KQkq - 0 1',
    specialRules: ['10×8 Victorian arena with Chancellor & Archbishop flanking Queen & King'],
    icon: '🎩',
    category: 'Historical',
  },
  {
    id: 'carreras_chess',
    name: "Carrera's Chess (10×8)",
    tagline: '1617 Sicilian ancestor with Campeador & Centaur',
    description: 'Pietro Carrera’s landmark 1617 10×8 variant adding the Campeador (Chancellor) and Centaur (King-step + Knight) to classic armies.',
    startFen: 'rcnbqkbnur/pppppppppp/10/10/10/10/PPPPPPPPPP/RCNBQKBNUR w - - 0 1',
    specialRules: ['10×8 board featuring Chancellor (RN) & Centaur (KN)', 'No castling or initial double-step required'],
    icon: '📜',
    category: 'Historical',
  },
  {
    id: 'seirawan',
    name: 'Seirawan Chess (S-Chess)',
    tagline: 'GM Yasser Seirawan’s Hawk & Elephant gating',
    description: 'Starts from the classic 8×8 setup while each player holds an Archbishop (Hawk) and Chancellor (Elephant) in reserve to drop onto vacated squares.',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    specialRules: ['Reserve Hawk (Archbishop) & Elephant (Chancellor) available to deploy', 'Zero opening memorization'],
    icon: '🦅',
    category: 'Popular',
  },
  {
    id: 'musketeer',
    name: 'Musketeer Chess',
    tagline: 'Select royal Musketeer reserve reinforcements',
    description: 'Modern 8×8 expansion equipping both sides with reserve Centaur (Leopard), Cannon, Archbishop, and Chancellor reinforcements ready for deployment.',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    specialRules: ['Reserve pool includes Centaur, Cannon, Archbishop & Chancellor', 'Drop reinforcements onto open board squares'],
    icon: '⚜️',
    category: 'Tactical',
  },
  {
    id: 'baby_5x5',
    name: 'Baby Chess (5×5)',
    tagline: 'Tightly wound 5×5 tactical duel',
    description: 'Compact 5×5 miniature with standard armies mirrored along reversed flanks (`kqbnr` vs `RNBQK`) for razor-sharp tactics from move 1.',
    startFen: 'kqbnr/ppppp/5/PPPPP/RNBQK w - - 0 1',
    specialRules: ['5×5 grid with 10 pieces per side', 'Reversed back-rank symmetry'],
    icon: '👶',
    category: 'Endgame',
  },
  {
    id: 'silverman_4x5',
    name: 'Silverman Chess (4×5)',
    tagline: 'Ultra-lean 20-square miniature clash',
    description: 'David Silverman’s famous 4×5 pocket chess pitting Rook, Queen, King, and Rook behind four infantry Pawns.',
    startFen: 'rqkr/pppp/4/PPPP/RQKR w - - 0 1',
    specialRules: ['4×5 vertical corridor board', 'Immediate Queen & Rook endgames'],
    icon: '📏',
    category: 'Endgame',
  },
  {
    id: 'microchess_4x5',
    name: 'Microchess (4×5)',
    tagline: 'The smallest complete chess variant ever solved',
    description: 'Played on just 20 squares (`4×5`) with asymmetric corner setups (`kbnr/p3/4/3P/RNBK`). Every single tempo decides the battle.',
    startFen: 'kbnr/p3/4/3P/RNBK w - - 0 1',
    specialRules: ['4×5 micro-arena', 'Corner-to-corner Knight, Bishop & Rook geometry'],
    icon: '🔬',
    category: 'Endgame',
  },
  {
    id: 'hexapawn',
    name: 'Hexapawn (3×3)',
    tagline: 'Martin Gardner’s 3×3 pawn breakthrough duel',
    description: 'Three White pawns face three Black pawns on a 3×3 grid. Win immediately by breaking through to the opposite rank, capturing every enemy pawn, or leaving the opponent without a legal move.',
    startFen: 'ppp/3/PPP w - - 0 1',
    specialRules: ['3×3 pure pawn arena', 'First pawn to the far rank wins immediately', 'Leaving the opponent with no legal moves wins'],
    icon: '♟️',
    category: 'Endgame',
  },
  {
    id: 'minichess_3x3',
    name: '3×3 Minichess',
    tagline: 'Compact Rook, King, Knight & Pawn clash',
    description: 'A balanced 3×3 checkmate variant with zero opening checks or mate-in-1 traps (`nrk/p1P/KRN`). Pawns promote to Rook or Knight on the far rank.',
    startFen: 'nrk/p1P/KRN w - - 0 1',
    specialRules: ['3×3 arena with Rook, King, Knight & Pawn', 'Zero starting checks or mate-in-1 openings', 'Pawns promote to Rook or Knight'],
    icon: '🧩',
    category: 'Endgame',
  },
  {
    id: 'courier_12x8',
    name: 'Courier Chess (12×8)',
    tagline: 'Medieval German 12-file grand variant',
    description: 'Dominant European chess variant for 600 years (`12×8`) introducing the fast Courier (Bishop), Mann (Commoner), Waffle/Schleich, Alfil, and Ferz.',
    startFen: 'rnebwkfmbenr/pppppppppppp/12/12/12/12/PPPPPPPPPPPP/RNEBWKFMBENR w - - 0 1',
    specialRules: ['12×8 historical grid (files a–l)', 'Features Mann, Alfil, Ferz, Waffle & Courier Bishop'],
    icon: '📯',
    category: 'Historical',
  },
  {
    id: 'tamerlane_11x10',
    name: 'Tamerlane Chess (11×10)',
    tagline: '14th-century Timurid Empire grand battlefield',
    description: 'Grand 11×10 Central Asian royal game featuring Camels `(3,1)`, Giraffes `(4,1)`, Dabbabas `(2,0)`, Centaurs, Alfils, Ferzes, and Manns.',
    startFen: 'l1h2u2h1l/rnefgkmfenr/ppppppppppp/11/11/11/11/PPPPPPPPPPP/RNEGFKMFENR/L1H2U2H1L w - - 0 1',
    specialRules: ['11×10 battlefield (110 squares)', 'Command Camels, Giraffes, Dabbabas, Centaurs, Alfils & Ferzes'],
    icon: '🏜️',
    category: 'Historical',
  },
  {
    id: 'makruk',
    name: 'Makruk (Thai Chess)',
    tagline: 'Thailand’s living descendant of Gupta Chaturanga',
    description: 'Ancient Southeast Asian chess played from the 3rd-rank pawn wall with Met (Ferz) & Khon (Alfil/Elephant) promotion on the 6th rank.',
    startFen: 'rnefkenr/8/pppppppp/8/8/PPPPPPPP/8/RNEKFENR w - - 0 1',
    specialRules: ['Pawns start on 3rd & 6th ranks without double-steps', 'Promotes upon reaching far 3 ranks', 'Features Ferz & Elephant leapers'],
    icon: '🛕',
    category: 'Historical',
  },
  {
    id: 'sittuyin',
    name: 'Sittuyin (Burmese Chess)',
    tagline: 'Traditional Myanmar staggered-line warfare',
    description: 'Historic Burmese chess opening with an asymmetric diagonal pawn frontier (`4pppp/pppp4`) behind Elephants, Ferz generals, Rooks, and Knights.',
    startFen: 'rnefkner/8/4pppp/pppp4/PPPP4/4PPPP/8/RNEKFNER w - - 0 1',
    specialRules: ['Staggered 4-4 pawn barricade battle', 'Promotes into Ferz (Sit-ke) generals'],
    icon: '🪷',
    category: 'Historical',
  },
  {
    id: 'xiangqi',
    name: 'Xiangqi (Chinese Chess)',
    tagline: '9×10 Chu River, 3×3 Palaces & Siege Cannons',
    description: 'Classical Chinese Chess played across 9×10 squares with palace-bound Generals & Advisors, river-bound Elephants, hopping Cannons, and Soldiers.',
    startFen: 'rnefkfenr/9/1o5o1/p1p1p1p1p/9/9/P1P1P1P1P/1O5O1/9/RNEFKFENR w - - 0 1',
    specialRules: ['9×10 grid with central river & 3×3 Palaces', 'Generals cannot face each other on an open file', 'Cannons leap 1 piece to capture; Elephants stay behind river'],
    icon: '🏮',
    category: 'Historical',
  },
  {
    id: 'janggi',
    name: 'Janggi (Korean Chess)',
    tagline: '9×10 Korean palace tactics with center Generals',
    description: 'Traditional Korean Chess where Generals begin in the center of their 3×3 Palace alongside Guards, Cannons, Elephants, Horses, and Chariots.',
    startFen: 'renm1mner/4k4/1o5o1/p1p1p1p1p/9/9/P1P1P1P1P/1O5O1/4K4/RENM1MNER w - - 0 1',
    specialRules: ['9×10 grid with palace-centered Generals & Guards', 'Cannons cross the board using screens; Soldiers cross without river barriers'],
    icon: '🇰🇷',
    category: 'Historical',
  },
  {
    id: 'shogi',
    name: 'Shogi (Japanese Chess)',
    tagline: '9×9 tactical drops & Dragon King/Horse promotions',
    description: 'Classical 9×9 Japanese Chess with capture-to-hand drops, Gold/Silver generals, and promotions on the final 3 ranks into Dragon King (`+R`).',
    startFen: 'hnfmkfmnh/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/HNFMKFMNH w - - 0 1',
    specialRules: ['Captured enemy pieces enter your hand and can be dropped back onto empty squares', 'Promotes within the opponent’s 3-rank camp'],
    icon: '⛩️',
    category: 'Historical',
  },
  {
    id: 'minishogi',
    name: 'Minishogi (5×5)',
    tagline: 'High-speed 5×5 Japanese Chess with drops',
    description: 'Shigenobu Kusumoto’s crisp 5×5 Shogi with capture-to-hand drops, Gold/Silver generals, Bishop, Rook, and promotion on the last rank.',
    startFen: 'rbfmk/4p/5/P4/KMFBR w - - 0 1',
    specialRules: ['5×5 grid with full capture drops', 'Immediate tactical checks and mates'],
    icon: '🎴',
    category: 'Historical',
  },
  {
    id: 'chu_shogi',
    name: 'Chu Shogi (12×12 Grand Shogi)',
    tagline: '144-square medieval Japanese titan arena',
    description: 'The legendary 12×12 Japanese Shogi featuring Dragon Kings (`+R`), Dragon Horses (`+B`), Centaurs (`U`), Kirins/Alibabas (`I`), Waffles (`W`), and Go-Betweens.',
    startFen: 'hnefmukmfenh/1b2m2m2b1/1r1i1+r+b1w1r1/pppppppppppp/3p4p3/12/12/3P4P3/PPPPPPPPPPPP/1R1W1+B+R1I1R1/1B2M2M2B1/HNEFMUKMFENH w - - 0 1',
    specialRules: ['Full 12×12 board (files a–l, ranks 1–12)', 'Features Dragon King, Dragon Horse, Centaur, Alibaba, Waffle & Elephants'],
    icon: '🏯',
    category: 'Historical',
  },
  {
    id: 'wildebeest_11x10',
    name: 'Wildebeest Chess (11×10)',
    tagline: '11×10 grand duel with Camels & Wildebeests',
    description: 'R. Wayne Schmittberger’s asymmetric 11×10 classic adding Camels `(3,1)` and the mighty Centaur/Wildebeest `(KN)` alongside standard forces.',
    startFen: 'rnblqkulbnr/ppppppppppp/11/11/11/11/11/11/PPPPPPPPPPP/RNBLUKQLBNR w - - 0 1',
    specialRules: ['11×10 board with Camels (3,1) and Centaurs (KN)', 'Deep open-file maneuvering'],
    icon: '🦬',
    category: 'Tactical',
  },
  {
    id: 'berolina',
    name: 'Berolina Chess',
    tagline: 'Diagonal-marching Berolina Pawns',
    description: 'Edmund Hebermann’s 1926 inversion where every Pawn is a Berolina Pawn (`Y`): steps (and double-steps) diagonally forward and captures straight ahead!',
    startFen: 'rnbqkbnr/yyyyyyyy/8/8/8/8/YYYYYYYY/RNBQKBNR w KQkq - 0 1',
    specialRules: ['Berolina Pawns march diagonally and capture orthogonally forward', 'Explosive open diagonals from move 1'],
    icon: '🔀',
    category: 'Tactical',
  },
  {
    id: 'nightrider_chess',
    name: 'Nightrider Chess',
    tagline: 'Knights evolve into unlimited-range Nightriders',
    description: 'Replaces all Knights with Nightriders (`J`) that glide endlessly along repeated `2×1` knight vectors until hitting a piece or board edge.',
    startFen: 'rjbqkbjr/pppppppp/8/8/8/8/PPPPPPPP/RJBQKBJR w KQkq - 0 1',
    specialRules: ['Nightriders slide along multiple connected Knight jumps in a single ray', 'Devastating cross-board skewers'],
    icon: '🌠',
    category: 'Chaotic',
  },
  {
    id: 'grasshopper_chess',
    name: 'Grasshopper Chess',
    tagline: 'Two full ranks of hurdle-leaping Grasshoppers',
    description: 'Each side adds 8 Grasshoppers (`X`) behind their Pawns—pieces that leap along any Queen ray over a single blocker and land immediately beyond it!',
    startFen: 'rnbqkbnr/xxxxxxxx/pppppppp/8/8/PPPPPPPP/XXXXXXXX/RNBQKBNR w KQkq - 0 1',
    specialRules: ['Grasshoppers slide along any Queen ray until hitting a hurdle, then hop immediately onto the square behind it'],
    icon: '🦗',
    category: 'Chaotic',
  },
  {
    id: 'maharajah',
    name: 'Maharajah & the Sepoys',
    tagline: 'One supreme Amazon vs a full classic army',
    description: 'Iconic asymmetrical Indian duel: White commands a lone Amazon (`Z` = Queen + Knight) who cannot be stalemated easily vs Black’s complete standard 16-piece army!',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/8/4Z3 w - - 0 1',
    specialRules: ['White has a single unbeatable Amazon (Queen+Knight) and wins by checkmating Black', 'Black wins by capturing the Maharajah'],
    icon: '🦁',
    category: 'Chaotic',
  },
  {
    id: 'spartan',
    name: 'Spartan Chess',
    tagline: 'Classical White vs Spartan Chancellors, Archbishops & Hoplites',
    description: 'Asymmetric clash pitting White’s standard chess army against Black’s Spartan warband led by Chancellors, Archbishops, Centaur Warlord, Mann, and Hoplites.',
    startFen: 'rcakucmr/yyyyyyyy/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1',
    specialRules: ['Black fields Chancellors, Archbishop, Centaur, Mann & diagonal-marching Hoplites', 'White plays standard rules'],
    icon: '🏛️',
    category: 'Chaotic',
  },
  {
    id: 'monster_chess',
    name: 'Monster Chess',
    tagline: 'White King & 4 Pawns take TWO moves every turn!',
    description: 'Classic asymmetrical challenge: White begins with only a King and four central Pawns (`c2–f2`), but moves **twice** every turn against Black’s full army!',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/2PPPP2/4K3 w kq - 0 1',
    specialRules: ['White executes 2 consecutive moves each turn (delivering check ends the turn)', 'Can White’s double-tempo King + 4 Pawns overwhelm 16 pieces?'],
    icon: '👹',
    category: 'Chaotic',
  },
  {
    id: 'dragon_chess',
    name: 'Dragon King & Horse',
    tagline: 'Shogi’s Dragon Kings (+R) & Dragon Horses (+B) invade 8×8',
    description: 'Replaces Bishops with Dragon Horses (`+B`: Bishop + Wazir) and Queens with dual Dragon Kings (`+R`: Rook + Ferz), with Pawns promoting into Dragon Kings!',
    startFen: 'rn+b+rk+bnr/pppppppp/8/8/8/8/PPPPPPPP/RN+B+RK+BNR w - - 0 1',
    specialRules: ['Dragon King combines Rook slides + 1-step diagonals', 'Dragon Horse combines Bishop slides + 1-step orthogonals'],
    icon: '🐲',
    category: 'Tactical',
  },
  {
    id: 'centaur_chess',
    name: 'Centaur Chess',
    tagline: 'Centaurs (KN) replace Knights with 1-step King aura',
    description: 'Every Knight is upgraded to a non-royal Centaur (`U` = King step + Knight jump), turning minor pieces into flexible close-combat brawlers.',
    startFen: 'rubqkbur/pppppppp/8/8/8/8/PPPPPPPP/RUBQKBUR w KQkq - 0 1',
    specialRules: ['Centaurs step 1 square in any direction OR leap in a Knight L-shape', 'Non-royal: Centaurs can be freely captured'],
    icon: '🏹',
    category: 'Tactical',
  },
  {
    id: 'alibaba_leapers',
    name: 'Alibaba & Exotic Leapers',
    tagline: 'Camel, Zebra, Giraffe, Dabbaba & Alibaba showdown',
    description: 'Showcases the exotic historical leaper family—Zebras `(3,2)`, Camels `(3,1)`, Giraffes `(4,1)`, Dabbabas `(2,0)`, and Alibabas `(2,2)+(2,0)`—in pure tactical harmony.',
    startFen: 'sligkhls/pppppppp/8/8/8/8/PPPPPPPP/SLIGKHLS w - - 0 1',
    specialRules: ['Features Zebra (3,2), Camel (3,1), Alibaba (2,2+2,0), Giraffe (4,1) & Dabbaba (2,0)', 'No long-range sliders on the back rank!'],
    icon: '🐪',
    category: 'Tactical',
  },
  {
    id: 'bede_waffle',
    name: 'Bede & Waffle Gambit',
    tagline: 'Bishop+Dabbaba (Bede) & Wazir+Alfil (Waffle) duel',
    description: 'Replaces classical Bishops with Bedes (`V`: Bishop + Dabbaba) and Knights with Waffles (`W`: Wazir + Alfil) for unique geometric patterns.',
    startFen: 'rwvqkvwr/pppppppp/8/8/8/8/PPPPPPPP/RWVQKVWR w KQkq - 0 1',
    specialRules: ['Bede combines Bishop diagonals with 2-square orthogonal Dabbaba leaps', 'Waffle combines 1-step Wazir with 2-square diagonal Alfil leaps'],
    icon: '🧇',
    category: 'Tactical',
  },
  {
    id: 'unicorn_chess',
    name: 'Unicorn Majesty',
    tagline: 'Queens replaced by mighty Unicorns (Bishop + Nightrider)',
    description: 'Substitutes Queens with the mythical Unicorn (`T`: Bishop + Nightrider), attacking along both long diagonals and infinite L-jump rays!',
    startFen: 'rnbtkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBTKBNR w KQkq - 0 1',
    specialRules: ['Unicorns sweep across diagonals AND Nightrider rays', 'Almost impossible to shield the King from lateral knight-rays'],
    icon: '🦄',
    category: 'Chaotic',
  },
  {
    id: 'cannon_chess_8x8',
    name: 'Imperial Cannon Chess',
    tagline: 'Flank Cannons replace Bishops on the classical 8×8 board',
    description: 'Fuses standard chess tactics with screen-hopping Cannons (`O`) stationed on the b/g or c/f files behind advancing infantry.',
    startFen: 'ronqknor/pppppppp/8/8/8/8/PPPPPPPP/RONQKNOR w KQkq - 0 1',
    specialRules: ['Cannons move orthogonally like Rooks and hop over exactly 1 screen to capture', 'High tactical tension around pawn chains'],
    icon: '💣',
    category: 'Tactical',
  },
  {
    id: 'double_chess_12x8',
    name: 'Double Chess (12×8)',
    tagline: 'Double-army widescreen battle with dual Queens & Centaurs',
    description: 'Massive 12-file arena fielding twin Queens, dual Centaurs, Manns, Rooks, Bishops, and Knights behind a 12-pawn phalanx.',
    startFen: 'rnbqukmuqbnr/pppppppppppp/12/12/12/12/PPPPPPPPPPPP/RNBQUKMUQBNR w - - 0 1',
    specialRules: ['12×8 widescreen grid (files a–l)', 'Dual Queens & Centaurs with non-royal Mann guard'],
    icon: '⚔️',
    category: 'Chaotic',
  },
  {
    id: 'omega_10x10',
    name: 'Omega Chess (10×10)',
    tagline: 'Champions (Alibaba) & Wizards (Bede) on a 10×10 arena',
    description: 'Modern 10×10 tactical masterpiece introducing Bede (`V`: Bishop+Dabbaba) and Alibaba/Champion (`I`: Alfil+Dabbaba) guarding wide 10-file flanks.',
    startFen: 'vrnbqkbnrv/ippppppppi/10/10/10/10/10/10/IPPPPPPPPI/VRNBQKBNRV w - - 0 1',
    specialRules: ['10×10 grid with files a–j and ranks 1–10', 'Alibabas & Bedes guard outer files alongside classic pieces'],
    icon: 'Ω',
    category: 'Tactical',
  },
  {
    id: 'progressive_chess',
    name: 'Progressive Chess',
    tagline: 'Turn moves escalate: 1, then 2, then 3, then 4...',
    description: 'White makes 1 move, Black makes 2 consecutive moves, White makes 3, Black makes 4, and so on! Delivering check immediately ends your turn streak.',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    specialRules: ['Escalating move streaks (1, 2, 3, 4...)', 'Delivering check ends your turn immediately', 'Opponent must escape check by the end of their streak'],
    icon: '📈',
    category: 'Chaotic',
  },
  {
    id: 'grid_chess',
    name: 'Grid Chess',
    tagline: 'Board divided into 2×2 quadrants—every move must cross a line!',
    description: 'The 8×8 board is partitioned into sixteen `2×2` grid cells. Every legal move MUST cross at least one `2×2` grid boundary!',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    specialRules: ['Moves staying inside the same 2×2 grid box are illegal', 'Completely transforms pawn advances, king safety & checks'],
    icon: '▦',
    category: 'Tactical',
  },
  {
    id: 'cylinder_chess',
    name: 'Cylinder Chess',
    tagline: 'Files a and h wrap around seamlessly!',
    description: 'Imagine rolling the chessboard into a horizontal cylinder so file `h` connects directly back to file `a`! Bishops, Rooks, Queens, Knights & Pawns wrap around edges.',
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    specialRules: ['Left edge (a-file) wraps directly to right edge (h-file)', 'No edge-of-the-board safety for castled Kings'],
    icon: '🌀',
    category: 'Chaotic',
  }
];

/**
 * Variants that use standard chess rules (only the start position or presentation differs),
 * so Stockfish 19 can play and analyse standard starts (or Chess960 via Fairy-Stockfish).
 */
export const STOCKFISH_VARIANTS: ReadonlySet<string> = new Set([
  'standard',
  'chess960',
  'transcendental',
  'blindfold',
  'endgame_lucena',
  'pawns_only',
  'queens_mayhem',
  'peasant_revolt',
  'light_brigade',
  'weak_chess'
]);

/** Maps app variant IDs to Fairy-Stockfish UCI_Variant identifiers where natively supported. */
export const FAIRY_STOCKFISH_VARIANT_MAP: Readonly<Record<string, string>> = {
  crazyhouse: 'crazyhouse',
  king_of_the_hill: 'kingofthehill',
  three_check: '3check',
  atomic: 'atomic',
  horde: 'horde',
  antichess: 'antichess',
  giveaway: 'antichess',
  racing_kings: 'racingkings',
  chess960: 'fischerandom',
  chaturanga: 'chaturanga',
  shatranj: 'shatranj',
  capablanca_10x8: 'capablanca',
  gothic: 'gothic',
  grand_10x10: 'grand',
  janus: 'janus',
  embassy: 'embassy',
  los_alamos: 'losalamos',
  minichess_5x5: 'gardner',
  microchess_4x5: 'micro',
  makruk: 'makruk',
  almost_chess: 'almost',
  amazon_chess: 'amazon',
  extinction: 'extinction',
  grasshopper_chess: 'grasshopper'
};

export type VariantEngineBackend = 'stockfish19' | 'fairy_stockfish' | 'custom_search';

export function getVariantEngineBackend(variantId: string): VariantEngineBackend {
  if (variantId in FAIRY_STOCKFISH_VARIANT_MAP) {
    return 'fairy_stockfish';
  }
  if (STOCKFISH_VARIANTS.has(variantId)) {
    return 'stockfish19';
  }
  return 'custom_search';
}

/** Human-readable variant name for an id, e.g. 'king_of_the_hill' → 'King of the Hill'. */
export function getVariantDisplayName(id: string): string {
  const known = CHESS_VARIANTS.find(v => v.id === id);
  if (known) return known.name;
  return id
    .split('_')
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function generateChess960Fen(): string {
  // Fischer Random 960 generator:
  // Rules:
  // 1. One bishop on light square, one on dark square.
  // 2. King must be between the two rooks.
  // 3. Pawns on rank 2 and rank 7 as normal.
  const squares = [0, 1, 2, 3, 4, 5, 6, 7];
  const piecePlacement = new Array(8).fill('');

  // 1. Bishop on dark square (odd: 1, 3, 5, 7)
  const darkSquares = [1, 3, 5, 7];
  const b1Pos = darkSquares[Math.floor(Math.random() * darkSquares.length)];
  piecePlacement[b1Pos] = 'b';
  squares.splice(squares.indexOf(b1Pos), 1);

  // 2. Bishop on light square (even: 0, 2, 4, 6)
  const lightSquares = [0, 2, 4, 6];
  const b2Pos = lightSquares[Math.floor(Math.random() * lightSquares.length)];
  piecePlacement[b2Pos] = 'b';
  squares.splice(squares.indexOf(b2Pos), 1);

  // 3. Queen on any remaining square
  const qIdx = Math.floor(Math.random() * squares.length);
  const qPos = squares.splice(qIdx, 1)[0];
  piecePlacement[qPos] = 'q';

  // 4. Two Knights
  const n1Pos = squares.splice(Math.floor(Math.random() * squares.length), 1)[0];
  const n2Pos = squares.splice(Math.floor(Math.random() * squares.length), 1)[0];
  piecePlacement[n1Pos] = 'n';
  piecePlacement[n2Pos] = 'n';

  // 5. Remaining 3 squares must be Rook, King, Rook in that order
  piecePlacement[squares[0]] = 'r';
  piecePlacement[squares[1]] = 'k';
  piecePlacement[squares[2]] = 'r';

  const rank1 = piecePlacement.map(p => p.toUpperCase()).join('');
  const rank8 = piecePlacement.join('');

  return `${rank8}/pppppppp/8/8/8/8/PPPPPPPP/${rank1} w KQkq - 0 1`;
}

/**
 * Transcendental Chess: Independent random back-rank setup per color (bishops on opposite colors).
 */
export function generateTranscendentalFen(): string {
  const randomBackRank = () => {
    const squares = [0, 1, 2, 3, 4, 5, 6, 7];
    const row = new Array(8).fill('');
    const dark = [1, 3, 5, 7];
    const b1 = dark[Math.floor(Math.random() * dark.length)];
    row[b1] = 'b';
    squares.splice(squares.indexOf(b1), 1);

    const light = [0, 2, 4, 6];
    const b2 = light[Math.floor(Math.random() * light.length)];
    row[b2] = 'b';
    squares.splice(squares.indexOf(b2), 1);

    const pieces = ['q', 'r', 'r', 'n', 'n', 'k'];
    for (const p of pieces) {
      const idx = Math.floor(Math.random() * squares.length);
      row[squares.splice(idx, 1)[0]] = p;
    }
    return row.join('');
  };

  const rank8 = randomBackRank();
  const rank1 = randomBackRank().toUpperCase();
  return `${rank8}/pppppppp/8/8/8/8/PPPPPPPP/${rank1} w - - 0 1`;
}

/**
 * Check if King of the Hill victory condition is met
 */
export function checkKingOfTheHillWin(chess: Chess): 'w' | 'b' | null {
  const centerSquares: Square[] = ['d4', 'e4', 'd5', 'e5'];
  for (const sq of centerSquares) {
    const piece = chess.get(sq);
    if (piece && piece.type === 'k') {
      return piece.color;
    }
  }
  return null;
}

/**
 * Check if Racing Kings victory condition is met (King reached 8th rank)
 */
export function checkRacingKingsWin(chess: Chess): 'w' | 'b' | null {
  const rank8Squares: Square[] = ['a8', 'b8', 'c8', 'd8', 'e8', 'f8', 'g8', 'h8'];
  for (const sq of rank8Squares) {
    const piece = chess.get(sq);
    if (piece && piece.type === 'k') {
      return piece.color;
    }
  }
  return null;
}

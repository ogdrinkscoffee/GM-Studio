export interface OpeningInfo {
  eco: string;
  name: string;
}

export interface OpeningEntry {
  moves: string[];
  eco: string;
  name: string;
}

export const OPENING_BOOK: OpeningEntry[] = [
  // ---- King's Pawn: Open Games (C20–C99) ----
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+'], eco: 'C54', name: 'Italian Game: Greco Attack Main Line' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4'], eco: 'C54', name: 'Italian Game: Greco Attack' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3'], eco: 'C50', name: 'Italian Game: Giuoco Pianissimo' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3'], eco: 'C51', name: 'Italian Game: Evans Gambit' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], eco: 'C50', name: 'Italian Game: Giuoco Piano' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Na5'], eco: 'C58', name: 'Two Knights Defense: Polerio Variation' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5'], eco: 'C57', name: 'Italian Game: Fried Liver Attack' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7'], eco: 'C55', name: 'Italian Game: Modern Bishop' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], eco: 'C55', name: 'Italian Game: Two Knights Defense' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], eco: 'C50', name: 'Italian Game' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd5'], eco: 'C89', name: 'Ruy Lopez: Marshall Attack' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Nb8'], eco: 'C95', name: 'Ruy Lopez: Breyer Defense' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Bb7'], eco: 'C92', name: 'Ruy Lopez: Zaitsev System' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1'], eco: 'C84', name: 'Ruy Lopez: Closed' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Nxe4'], eco: 'C80', name: 'Ruy Lopez: Open Defense' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'], eco: 'C78', name: 'Ruy Lopez: Morphy Defense' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6'], eco: 'C68', name: 'Ruy Lopez: Exchange Variation' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], eco: 'C70', name: 'Ruy Lopez: Morphy Defense' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4'], eco: 'C67', name: 'Ruy Lopez: Rio Gambit (Berlin)' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'], eco: 'C65', name: 'Ruy Lopez: Berlin Defense' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'f5'], eco: 'C63', name: 'Ruy Lopez: Schliemann Defense' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], eco: 'C60', name: 'Ruy Lopez' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5'], eco: 'C45', name: 'Scotch Game: Classical' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6'], eco: 'C45', name: 'Scotch Game: Mieses' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'], eco: 'C45', name: 'Scotch Game' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'c3'], eco: 'C44', name: 'Scotch Gambit' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'], eco: 'C44', name: 'Scotch Game' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5'], eco: 'C49', name: 'Four Knights Game: Spanish' },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'], eco: 'C47', name: 'Four Knights Game' },
  { moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5'], eco: 'C42', name: 'Petrov Defense: Classical' },
  { moves: ['e4', 'e5', 'Nf3', 'Nf6', 'd4'], eco: 'C43', name: 'Petrov Defense: Modern Attack' },
  { moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nc3'], eco: 'C42', name: 'Petrov Three Knights Game' },
  { moves: ['e4', 'e5', 'Nf3', 'Nf6'], eco: 'C42', name: 'Petrov Defense' },
  { moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6'], eco: 'C41', name: 'Philidor Defense: Hanham' },
  { moves: ['e4', 'e5', 'Nf3', 'd6'], eco: 'C41', name: 'Philidor Defense' },
  { moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5'], eco: 'C37', name: "King's Gambit Accepted: Kieseritzky" },
  { moves: ['e4', 'e5', 'f4', 'exf4'], eco: 'C33', name: "King's Gambit Accepted" },
  { moves: ['e4', 'e5', 'f4', 'd5'], eco: 'C31', name: 'Falkbeer Countergambit' },
  { moves: ['e4', 'e5', 'f4', 'Bc5'], eco: 'C30', name: "King's Gambit Declined" },
  { moves: ['e4', 'e5', 'f4'], eco: 'C30', name: "King's Gambit" },
  { moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4'], eco: 'C29', name: 'Vienna Gambit' },
  { moves: ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4'], eco: 'C28', name: 'Vienna Game: Stanley Variation' },
  { moves: ['e4', 'e5', 'Nc3', 'Nf6'], eco: 'C25', name: 'Vienna Game' },
  { moves: ['e4', 'e5', 'Bc4', 'Nf6'], eco: 'C24', name: "Bishop's Opening: Berlin Defense" },
  { moves: ['e4', 'e5', 'Bc4'], eco: 'C23', name: "Bishop's Opening" },
  { moves: ['e4', 'e5', 'd4', 'exd4', 'c3'], eco: 'C21', name: 'Danish Gambit' },
  { moves: ['e4', 'e5'], eco: 'C20', name: "King's Pawn Game" },

  // ---- Sicilian Defense (B20–B99) ----
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5'], eco: 'B96', name: 'Sicilian Najdorf: Bg5 Main Line' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5'], eco: 'B90', name: 'Sicilian Najdorf: English Attack' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be2'], eco: 'B92', name: 'Sicilian Najdorf: Opocensky' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'], eco: 'B90', name: 'Sicilian Defense: Najdorf' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3'], eco: 'B76', name: 'Sicilian Dragon: Yugoslav Attack' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'], eco: 'B70', name: 'Sicilian Defense: Dragon' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'Nc6', 'Bg5'], eco: 'B60', name: 'Sicilian Richter-Rauzer' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e6'], eco: 'B80', name: 'Sicilian Defense: Scheveningen' },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'Bb5+'], eco: 'B52', name: 'Sicilian Moscow Variation' },
  { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'], eco: 'B33', name: 'Sicilian Defense: Sveshnikov' },
  { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'g6'], eco: 'B35', name: 'Sicilian Accelerated Dragon' },
  { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'e5'], eco: 'B32', name: 'Sicilian Defense: Kalashnikov' },
  { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4'], eco: 'B32', name: 'Sicilian Defense: Open' },
  { moves: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5'], eco: 'B30', name: 'Sicilian Rossolimo Variation' },
  { moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6'], eco: 'B46', name: 'Sicilian Taimanov Variation' },
  { moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'a6'], eco: 'B41', name: 'Sicilian Kan Variation' },
  { moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4'], eco: 'B40', name: 'Sicilian Defense: Taimanov / Kan' },
  { moves: ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4'], eco: 'B22', name: 'Sicilian Alapin: 2...d5' },
  { moves: ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5'], eco: 'B22', name: 'Sicilian Alapin: 2...Nf6' },
  { moves: ['e4', 'c5', 'c3'], eco: 'B22', name: 'Sicilian Defense: Alapin' },
  { moves: ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7'], eco: 'B25', name: 'Sicilian Closed: Botvinnik Setup' },
  { moves: ['e4', 'c5', 'Nc3', 'Nc6', 'f4'], eco: 'B23', name: 'Sicilian Grand Prix Attack' },
  { moves: ['e4', 'c5', 'Nc3'], eco: 'B23', name: 'Sicilian Defense: Closed' },
  { moves: ['e4', 'c5', 'd4', 'cxd4', 'c3'], eco: 'B21', name: 'Sicilian Smith-Morra Gambit' },
  { moves: ['e4', 'c5'], eco: 'B20', name: 'Sicilian Defense' },

  // ---- French, Caro-Kann & Semi-Open (B00–C19) ----
  { moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5'], eco: 'C18', name: 'French Winawer: Main Line' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4'], eco: 'C15', name: 'French Defense: Winawer' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5'], eco: 'C13', name: 'French Classical: Burn / Steinitz' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'Nc3'], eco: 'C11', name: 'French Defense: Classical' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6'], eco: 'C06', name: 'French Defense: Tarrasch Closed' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'c5'], eco: 'C07', name: 'French Defense: Tarrasch Open' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'Nd2'], eco: 'C03', name: 'French Defense: Tarrasch' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3'], eco: 'C02', name: 'French Advance: Main Line' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'e5'], eco: 'C02', name: 'French Defense: Advance' },
  { moves: ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5'], eco: 'C01', name: 'French Defense: Exchange' },
  { moves: ['e4', 'e6', 'd4', 'd5'], eco: 'C00', name: 'French Defense' },
  { moves: ['e4', 'e6'], eco: 'C00', name: 'French Defense' },
  { moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'], eco: 'B18', name: 'Caro-Kann: Classical Variation' },
  { moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7'], eco: 'B17', name: 'Caro-Kann: Karpov Variation' },
  { moves: ['e4', 'c6', 'd4', 'd5', 'Nc3'], eco: 'B15', name: 'Caro-Kann Defense' },
  { moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'], eco: 'B12', name: 'Caro-Kann: Advance Main Line' },
  { moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'c5'], eco: 'B12', name: 'Caro-Kann: Advance Botvinnik-Carls' },
  { moves: ['e4', 'c6', 'd4', 'd5', 'e5'], eco: 'B12', name: 'Caro-Kann Defense: Advance' },
  { moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'c4'], eco: 'B14', name: 'Caro-Kann: Panov-Botvinnik Attack' },
  { moves: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5'], eco: 'B13', name: 'Caro-Kann: Exchange Variation' },
  { moves: ['e4', 'c6', 'd4', 'd5', 'f3'], eco: 'B12', name: 'Caro-Kann: Fantasy Variation' },
  { moves: ['e4', 'c6'], eco: 'B10', name: 'Caro-Kann Defense' },
  { moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5'], eco: 'B01', name: 'Scandinavian Defense: Main Line' },
  { moves: ['e4', 'd5', 'exd5', 'Nf6'], eco: 'B01', name: 'Scandinavian Defense: Modern' },
  { moves: ['e4', 'd5', 'exd5', 'Qxd5'], eco: 'B01', name: 'Scandinavian Defense' },
  { moves: ['e4', 'd5'], eco: 'B01', name: 'Scandinavian Defense' },
  { moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'f4'], eco: 'B09', name: 'Pirc Defense: Austrian Attack' },
  { moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3'], eco: 'B08', name: 'Pirc Defense: Classical' },
  { moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'], eco: 'B07', name: 'Pirc Defense' },
  { moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3'], eco: 'B04', name: "Alekhine's Defense: Modern" },
  { moves: ['e4', 'Nf6', 'e5', 'Nd5', 'c4', 'Nb6', 'c5'], eco: 'B03', name: "Alekhine's Defense: Four Pawns Attack" },
  { moves: ['e4', 'Nf6'], eco: 'B02', name: "Alekhine's Defense" },
  { moves: ['e4', 'g6', 'd4', 'Bg7'], eco: 'B06', name: 'Modern Defense' },
  { moves: ['e4', 'g6'], eco: 'B06', name: 'Modern Defense' },

  // ---- Closed Games: Queen's Gambit, Slav, London (D00–D69) ----
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6'], eco: 'D58', name: 'QGD: Tartakower Defense' },
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3'], eco: 'D60', name: 'QGD: Orthodox Defense' },
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5'], eco: 'D35', name: 'QGD: Exchange Variation' },
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Bb4'], eco: 'D38', name: 'QGD: Ragozin Defense' },
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'c5'], eco: 'D32', name: 'Tarrasch Defense' },
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'], eco: 'D37', name: "Queen's Gambit Declined" },
  { moves: ['d4', 'd5', 'c4', 'e6', 'Nf3', 'Nf6', 'g3'], eco: 'E01', name: 'Catalan Opening' },
  { moves: ['d4', 'd5', 'c4', 'e6'], eco: 'D30', name: "Queen's Gambit Declined" },
  { moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'e3', 'Nbd7', 'Bd3'], eco: 'D47', name: 'Semi-Slav: Meran Variation' },
  { moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'Bg5', 'dxc4'], eco: 'D44', name: 'Semi-Slav: Botvinnik Variation' },
  { moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6'], eco: 'D43', name: 'Semi-Slav Defense' },
  { moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'], eco: 'D19', name: 'Slav Defense: Main Line' },
  { moves: ['d4', 'd5', 'c4', 'c6', 'Nc3', 'Nf6'], eco: 'D15', name: 'Slav Defense' },
  { moves: ['d4', 'd5', 'c4', 'c6'], eco: 'D10', name: 'Slav Defense' },
  { moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3'], eco: 'D26', name: "Queen's Gambit Accepted: Classical" },
  { moves: ['d4', 'd5', 'c4', 'dxc4', 'e4'], eco: 'D20', name: "Queen's Gambit Accepted: Central" },
  { moves: ['d4', 'd5', 'c4', 'dxc4'], eco: 'D20', name: "Queen's Gambit Accepted" },
  { moves: ['d4', 'd5', 'c4', 'e5'], eco: 'D08', name: 'Albin Countergambit' },
  { moves: ['d4', 'd5', 'c4'], eco: 'D06', name: "Queen's Gambit" },
  { moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6'], eco: 'D02', name: 'London System: Main Line' },
  { moves: ['d4', 'd5', 'Bf4'], eco: 'D02', name: 'London System' },
  { moves: ['d4', 'd5', 'Nc3', 'Nf6', 'Bf4'], eco: 'D01', name: 'Jobava London System' },
  { moves: ['d4', 'd5', 'e4', 'dxe4', 'Nc3'], eco: 'D00', name: 'Blackmar-Diemer Gambit' },
  { moves: ['d4', 'd5'], eco: 'D00', name: "Queen's Pawn Game" },

  // ---- Indian Defenses & Catalan (D70–E99, A45–A99) ----
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6'], eco: 'E97', name: "King's Indian: Mar del Plata" },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2'], eco: 'E90', name: "King's Indian: Classical" },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f3'], eco: 'E81', name: "King's Indian: Sämisch Variation" },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'f4'], eco: 'E76', name: "King's Indian: Four Pawns Attack" },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'Nf3', 'O-O', 'g3'], eco: 'E62', name: "King's Indian: Fianchetto" },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'], eco: 'E60', name: "King's Indian Defense" },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'], eco: 'D85', name: 'Grünfeld Defense: Exchange' },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'Nf3', 'Bg7', 'Qb3'], eco: 'D97', name: 'Grünfeld Defense: Russian System' },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'], eco: 'D80', name: 'Grünfeld Defense' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5'], eco: 'E54', name: 'Nimzo-Indian: Rubinstein Gligoric' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2'], eco: 'E32', name: 'Nimzo-Indian: Classical' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'a3', 'Bxc3+'], eco: 'E24', name: 'Nimzo-Indian: Sämisch' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'f3'], eco: 'E20', name: 'Nimzo-Indian: Kmoch Variation' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'], eco: 'E20', name: 'Nimzo-Indian Defense' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Ba6'], eco: 'E15', name: "Queen's Indian: 4...Ba6" },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'], eco: 'E12', name: "Queen's Indian Defense" },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'Bb4+'], eco: 'E11', name: 'Bogo-Indian Defense' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4'], eco: 'E04', name: 'Catalan: Open Variation' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7'], eco: 'E06', name: 'Catalan: Closed Variation' },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'g3'], eco: 'E00', name: 'Catalan Opening' },
  { moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'b5', 'cxb5', 'a6'], eco: 'A57', name: 'Benko Gambit' },
  { moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6'], eco: 'A70', name: 'Modern Benoni' },
  { moves: ['d4', 'Nf6', 'c4', 'c5'], eco: 'A56', name: 'Benoni Defense' },
  { moves: ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4'], eco: 'A52', name: 'Budapest Gambit' },
  { moves: ['d4', 'Nf6', 'Bg5'], eco: 'A45', name: 'Trompowsky Attack' },
  { moves: ['d4', 'Nf6', 'Nf3', 'e6', 'Bg5'], eco: 'A46', name: 'Torre Attack' },
  { moves: ['d4', 'Nf6', 'Bf4'], eco: 'A45', name: 'London System (Indian)' },
  { moves: ['d4', 'Nf6'], eco: 'A45', name: 'Indian Defense' },
  { moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6'], eco: 'A87', name: 'Dutch Defense: Leningrad' },
  { moves: ['d4', 'f5', 'g3', 'e6', 'Bg2', 'Nf6'], eco: 'A84', name: 'Dutch Defense: Classical / Stonewall' },
  { moves: ['d4', 'f5'], eco: 'A80', name: 'Dutch Defense' },

  // ---- Flank Openings: English, Réti, Bird, Larsen (A00–A39) ----
  { moves: ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5'], eco: 'A29', name: 'English: Reversed Dragon' },
  { moves: ['c4', 'e5', 'Nc3', 'Nc6', 'g3', 'g6'], eco: 'A25', name: 'English: Closed System' },
  { moves: ['c4', 'e5'], eco: 'A20', name: 'English Opening: Reversed Sicilian' },
  { moves: ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6'], eco: 'A36', name: 'English: Symmetrical Botvinnik' },
  { moves: ['c4', 'c5'], eco: 'A30', name: 'English: Symmetrical Variation' },
  { moves: ['c4', 'Nf6', 'Nc3', 'e6', 'e4'], eco: 'A15', name: 'English: Mikenas-Carls' },
  { moves: ['c4', 'Nf6'], eco: 'A15', name: 'English Opening' },
  { moves: ['c4', 'e6'], eco: 'A13', name: 'English Opening: Agincourt' },
  { moves: ['c4'], eco: 'A10', name: 'English Opening' },
  { moves: ['Nf3', 'd5', 'c4', 'd4'], eco: 'A09', name: 'Réti Opening: Advance' },
  { moves: ['Nf3', 'd5', 'c4', 'c6'], eco: 'A11', name: 'Réti Opening: Slav Structure' },
  { moves: ['Nf3', 'd5', 'c4'], eco: 'A09', name: 'Réti Opening' },
  { moves: ['Nf3', 'd5', 'g3'], eco: 'A07', name: "King's Indian Attack" },
  { moves: ['Nf3', 'd5'], eco: 'A06', name: 'Réti / Zukertort Opening' },
  { moves: ['Nf3', 'Nf6', 'g3'], eco: 'A05', name: 'Zukertort: King’s Fianchetto' },
  { moves: ['Nf3'], eco: 'A04', name: 'Zukertort Opening' },
  { moves: ['f4', 'd5'], eco: 'A03', name: "Bird's Opening: Dutch Attack" },
  { moves: ['f4'], eco: 'A02', name: "Bird's Opening" },
  { moves: ['b3', 'e5'], eco: 'A01', name: 'Nimzowitsch-Larsen: Modern' },
  { moves: ['b3'], eco: 'A01', name: 'Nimzowitsch-Larsen Attack' },
  { moves: ['g3', 'd5', 'Bg2'], eco: 'A00', name: 'Benko Opening: Fianchetto' },
];

export const OPENING_BOOK_COUNT = OPENING_BOOK.length;

// Sort longest prefix first for exact longest-match ECO lookup
const SORTED_OPENINGS = [...OPENING_BOOK].sort((a, b) => b.moves.length - a.moves.length);

export function detectOpening(sanMoves: string[]): OpeningInfo | null {
  if (!sanMoves || sanMoves.length === 0) return null;

  for (const entry of SORTED_OPENINGS) {
    if (sanMoves.length < entry.moves.length) continue;
    let matches = true;
    for (let i = 0; i < entry.moves.length; i++) {
      if (sanMoves[i] !== entry.moves[i]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return { eco: entry.eco, name: entry.name };
    }
  }
  return null;
}

/**
 * Returns true if the exact SAN move sequence up to the current ply matches a recognized
 * opening line prefix in OPENING_BOOK.
 */
export function isSanSequenceInOpeningBook(sanMoves: string[]): boolean {
  if (!sanMoves || sanMoves.length === 0) return false;
  for (const entry of OPENING_BOOK) {
    if (entry.moves.length < sanMoves.length) continue;
    let matches = true;
    for (let i = 0; i < sanMoves.length; i++) {
      if (entry.moves[i] !== sanMoves[i]) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

export interface OpeningContinuation {
  san: string;
  eco: string;
  openingName: string;
  whitePct: number;
  drawPct: number;
  blackPct: number;
  /** Number of ECO book branches offline, or real Lichess/Masters sample count online. */
  sampleGames: number;
  /** True only when populated by real Masters/Lichess API game statistics. */
  hasRealWinStats: boolean;
}

export function getOpeningContinuations(sanMoves: string[]): OpeningContinuation[] {
  const depth = sanMoves.length;
  const byNextMove = new Map<string, OpeningEntry[]>();

  for (const entry of OPENING_BOOK) {
    if (entry.moves.length <= depth) continue;
    let matches = true;
    for (let i = 0; i < depth; i++) {
      if (entry.moves[i] !== sanMoves[i]) {
        matches = false;
        break;
      }
    }
    if (!matches) continue;
    const nextSan = entry.moves[depth];
    const bucket = byNextMove.get(nextSan) ?? [];
    bucket.push(entry);
    byNextMove.set(nextSan, bucket);
  }

  const results: OpeningContinuation[] = [];
  for (const [san, entries] of byNextMove.entries()) {
    // Prefer shortest/most canonical opening name for this branch
    const primary = [...entries].sort((a, b) => a.moves.length - b.moves.length)[0];
    results.push({
      san,
      eco: primary.eco,
      openingName: primary.name,
      whitePct: 0,
      drawPct: 0,
      blackPct: 0,
      sampleGames: entries.length,
      hasRealWinStats: false
    });
  }

  return results.sort((a, b) => b.sampleGames - a.sampleGames || a.san.localeCompare(b.san));
}

export type ExplorerSource = 'book' | 'masters' | 'lichess';

export interface ExplorerFilterOptions {
  speeds?: string;
  ratings?: string;
}

export interface ExplorerMoveStat {
  san: string;
  uci: string;
  openingName?: string;
  eco?: string;
  whitePct: number;
  drawPct: number;
  blackPct: number;
  sampleGames: number;
  hasRealWinStats: boolean;
  averageRating?: number;
}

const explorerCache = new Map<string, ExplorerMoveStat[]>();

export async function fetchOpeningExplorerMoves(
  fen: string,
  sanMoves: string[],
  source: ExplorerSource,
  isOnline: boolean,
  options?: ExplorerFilterOptions
): Promise<{ moves: ExplorerMoveStat[]; usedFallback: boolean }> {
  const fallback = getOpeningContinuations(sanMoves).map(c => ({
    san: c.san,
    uci: c.san,
    openingName: c.openingName,
    eco: c.eco,
    whitePct: c.whitePct,
    drawPct: c.drawPct,
    blackPct: c.blackPct,
    sampleGames: c.sampleGames,
    hasRealWinStats: false
  }));

  if (source === 'book' || !isOnline) {
    return { moves: fallback, usedFallback: source !== 'book' };
  }

  const speeds = options?.speeds || 'blitz,rapid,classical';
  const ratings = options?.ratings || '1600,1800,2000,2200';
  const cacheKey = `${source}|${speeds}|${ratings}|${fen}`;
  const cached = explorerCache.get(cacheKey);
  if (cached) {
    return { moves: cached, usedFallback: false };
  }

  try {
    const endpoint =
      source === 'masters'
        ? `https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&moves=10`
        : `https://explorer.lichess.ovh/lichess?variant=standard&speeds=${encodeURIComponent(speeds)}&ratings=${encodeURIComponent(ratings)}&moves=10&fen=${encodeURIComponent(fen)}`;

    const res = await fetch(endpoint, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      moves?: {
        san: string;
        uci: string;
        white: number;
        draws: number;
        black: number;
        averageRating?: number;
        opening?: { eco?: string; name?: string } | null;
      }[];
    };

    const parsed: ExplorerMoveStat[] = (data.moves ?? []).map(m => {
      const total = Math.max(1, m.white + m.draws + m.black);
      const whitePct = Math.round((m.white / total) * 100);
      const drawPct = Math.round((m.draws / total) * 100);
      const blackPct = Math.max(0, 100 - whitePct - drawPct);
      return {
        san: m.san,
        uci: m.uci,
        eco: m.opening?.eco,
        openingName: m.opening?.name,
        whitePct,
        drawPct,
        blackPct,
        sampleGames: total,
        hasRealWinStats: true,
        averageRating: m.averageRating
      };
    });

    explorerCache.set(cacheKey, parsed);
    return { moves: parsed, usedFallback: false };
  } catch {
    return { moves: fallback, usedFallback: true };
  }
}

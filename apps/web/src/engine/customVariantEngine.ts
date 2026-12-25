import {
  PieceType,
  PieceColor,
  CustomVariantConfig,
  CustomBoardSquare,
  CustomVariantRules,
  CustomPieceDef,
  VariantId,
  MoveClassification
} from '../types/chess';
import { CHESS_VARIANTS, generateChess960Fen, generateTranscendentalFen } from './variants';
import {
  MATE_SCORE_BASE,
  advanceMateAfterMove,
  calculateSingleMoveAccuracy,
  clampCentipawns,
  encodeMateCp,
  formatEvaluation
} from './chessEngine';
import { centipawnsToExpectedPoints, classifyAndFormatMove } from './moveClassifier';
import { getEloProfile } from './eloCalibration';
import { selectMoveWithEloAndPlaystyle } from './playstyleSelector';

export const CUSTOM_ENGINE_VARIANTS: VariantId[] = [
  'chaturanga',
  'almost_chess',
  'grand_chess',
  'los_alamos',
  'minichess_5x5',
  'shatranj',
  'capablanca_10x8',
  'cannon_siege',
  'amazon_chess',
  'horde',
  'atomic',
  'antichess',
  'giveaway',
  'racing_kings',
  'upside_down',
  'duck_chess',
  'extinction',
  'checkless',
  'anti_queen',
  'gladiator',
  'absorption',
  'knightmare',
  // Expanded 38 catalog variants (4x4 to 12x12, fairy pieces & bespoke rules)
  'gothic',
  'grand_10x10',
  'janus',
  'embassy',
  'birds_chess',
  'carreras_chess',
  'seirawan',
  'musketeer',
  'baby_5x5',
  'silverman_4x5',
  'microchess_4x5',
  'courier_12x8',
  'tamerlane_11x10',
  'makruk',
  'sittuyin',
  'xiangqi',
  'janggi',
  'shogi',
  'minishogi',
  'chu_shogi',
  'wildebeest_11x10',
  'berolina',
  'nightrider_chess',
  'grasshopper_chess',
  'maharajah',
  'spartan',
  'monster_chess',
  'dragon_chess',
  'centaur_chess',
  'alibaba_leapers',
  'bede_waffle',
  'unicorn_chess',
  'cannon_chess_8x8',
  'double_chess_12x8',
  'omega_10x10',
  'progressive_chess',
  'grid_chess',
  'cylinder_chess',
  'hexapawn',
  'minichess_3x3'
];

export const ALL_CUSTOM_PIECE_DEFS: CustomPieceDef[] = [
  {
    type: 'k',
    name: 'King / Raja',
    hindiName: 'Raja',
    betza: 'K',
    aiValue: 20000,
    tagline: 'Steps 1 square in any direction',
    description: 'The royal piece. Must be defended against checkmate.',
    icon: 'K',
    isFairy: false
  },
  {
    type: 'q',
    name: 'Queen',
    betza: 'Q',
    aiValue: 900,
    tagline: 'Slides orthogonally & diagonally',
    description: 'Most powerful modern piece combining Rook and Bishop powers.',
    icon: 'Q',
    isFairy: false
  },
  {
    type: 'r',
    name: 'Rook / Ratha',
    hindiName: 'Ratha (Chariot)',
    betza: 'R',
    aiValue: 500,
    tagline: 'Slides orthogonally any distance',
    description: 'Ancient chariot; powerful linear flank attacker.',
    icon: 'R',
    isFairy: false
  },
  {
    type: 'b',
    name: 'Bishop',
    betza: 'B',
    aiValue: 330,
    tagline: 'Slides diagonally any distance',
    description: 'Long-range diagonal attacker bound to one square color.',
    icon: 'B',
    isFairy: false
  },
  {
    type: 'n',
    name: 'Knight / Ashva',
    hindiName: 'Ashva (Horse)',
    betza: 'N',
    aiValue: 320,
    tagline: 'Jumps in a 2×1 L-shape',
    description: 'Hops over any intervening piece on the board.',
    icon: 'N',
    isFairy: false
  },
  {
    type: 'p',
    name: 'Pawn / Padati',
    hindiName: 'Padati (Infantry)',
    betza: 'fmWfcF',
    aiValue: 100,
    tagline: 'Steps forward, captures diagonally',
    description: 'Foot soldier. Promotes upon reaching the far rank.',
    icon: 'P',
    isFairy: false
  },
  // FAIRY & HISTORIC 20-PIECE ATELIER
  {
    type: 'a',
    name: 'Archbishop (Princess)',
    betza: 'BN',
    aiValue: 850,
    tagline: 'Bishop + Knight compound (BN)',
    description: 'Slides diagonally like a Bishop OR leaps like a Knight.',
    icon: 'A',
    isFairy: true
  },
  {
    type: 'c',
    name: 'Chancellor (Empress)',
    betza: 'RN',
    aiValue: 900,
    tagline: 'Rook + Knight compound (RN)',
    description: 'Slides orthogonally like a Rook OR leaps like a Knight.',
    icon: 'C',
    isFairy: true
  },
  {
    type: 'z',
    name: 'Amazon (General)',
    betza: 'QN',
    aiValue: 1250,
    tagline: 'Queen + Knight compound (QN)',
    description: 'Supreme super-piece combining Queen sliding with Knight hopping.',
    icon: 'Z',
    isFairy: true
  },
  {
    type: 'u',
    name: 'Centaur',
    betza: 'KN',
    aiValue: 550,
    tagline: 'Non-royal King + Knight (KN)',
    description: 'Steps 1 square in any direction OR leaps like a Knight without royal vulnerability.',
    icon: 'U',
    isFairy: true
  },
  {
    type: 'm',
    name: 'Mann (Commoner)',
    betza: 'K',
    aiValue: 350,
    tagline: 'Non-royal 1-step King (K)',
    description: 'Steps 1 square in any direction like a King, but can be captured.',
    icon: 'M',
    isFairy: true
  },
  {
    type: '+r',
    name: 'Dragon King',
    betza: 'RF',
    aiValue: 650,
    tagline: 'Rook + 1-step Diagonal Ferz (RF)',
    description: 'Shogi Promoted Rook: slides orthogonally OR steps 1 square diagonally.',
    icon: '+R',
    isFairy: true
  },
  {
    type: '+b',
    name: 'Dragon Horse',
    betza: 'BW',
    aiValue: 500,
    tagline: 'Bishop + 1-step Orthogonal Wazir (BW)',
    description: 'Shogi Promoted Bishop: slides diagonally OR steps 1 square orthogonally.',
    icon: '+B',
    isFairy: true
  },
  {
    type: 'l',
    name: 'Camel',
    betza: 'L (3,1)',
    aiValue: 275,
    tagline: 'Long Knight (3×1) colorbound leaper',
    description: 'Leaps 3 squares orthogonally and 1 perpendicular, jumping over any blockers.',
    icon: 'L',
    isFairy: true
  },
  {
    type: 's',
    name: 'Zebra',
    betza: 'J (3,2)',
    aiValue: 250,
    tagline: 'Extended Knight (3×2) leaper',
    description: 'Leaps 3 squares orthogonally and 2 perpendicular onto opposite square colors.',
    icon: 'S',
    isFairy: true
  },
  {
    type: 'g',
    name: 'Giraffe',
    betza: '(4,1)',
    aiValue: 225,
    tagline: 'Tamerlane (4×1) long-range leaper',
    description: 'Leaps 4 squares orthogonally and 1 perpendicular across grand boards.',
    icon: 'G',
    isFairy: true
  },
  {
    type: 'e',
    name: 'Alfil / Elephant',
    hindiName: 'Gaja (Elephant)',
    betza: 'A (2,2)',
    aiValue: 175,
    tagline: 'Leaps 2 squares diagonally (2,2)',
    description: 'Ancestral Chaturanga & Shatranj elephant leaping 2 squares diagonally.',
    icon: 'E',
    isFairy: true
  },
  {
    type: 'h',
    name: 'Dabbaba',
    betza: 'D (2,0)',
    aiValue: 200,
    tagline: 'Leaps 2 squares orthogonally (2,0)',
    description: 'Ancient siege war-machine jumping cleanly over an adjacent square.',
    icon: 'H',
    isFairy: true
  },
  {
    type: 'f',
    name: 'Ferz / Mantri',
    hindiName: 'Mantri (Counselor)',
    betza: 'F',
    aiValue: 175,
    tagline: 'Steps 1 square diagonally (F)',
    description: 'Ancestral counselor in Chaturanga and Tamerlane. Reliable close bodyguard.',
    icon: 'F',
    isFairy: true
  },
  {
    type: 'i',
    name: 'Alibaba',
    betza: 'AD',
    aiValue: 375,
    tagline: 'Alfil + Dabbaba compound (AD)',
    description: 'Jumps exactly 2 squares orthogonally OR diagonally over intervening pieces.',
    icon: 'I',
    isFairy: true
  },
  {
    type: 'v',
    name: 'Bede',
    betza: 'BD',
    aiValue: 525,
    tagline: 'Bishop + Dabbaba compound (BD)',
    description: 'Slides diagonally any distance OR jumps 2 squares orthogonally.',
    icon: 'V',
    isFairy: true
  },
  {
    type: 'w',
    name: 'Waffle',
    betza: 'WA',
    aiValue: 325,
    tagline: 'Wazir + Alfil compound (WA)',
    description: 'Steps 1 square orthogonally OR leaps 2 squares diagonally.',
    icon: 'W',
    isFairy: true
  },
  {
    type: 'j',
    name: 'Nightrider',
    betza: 'NN',
    aiValue: 550,
    tagline: 'Repeated Knight-step rider (NN)',
    description: 'Glides arbitrarily far along straight Knight L-jump lines until blocked.',
    icon: 'J',
    isFairy: true
  },
  {
    type: 't',
    name: 'Unicorn',
    betza: 'BNN',
    aiValue: 850,
    tagline: 'Bishop + Nightrider compound (BNN)',
    description: 'Combines long diagonal Bishop sweeps with Nightrider L-step rays.',
    icon: 'T',
    isFairy: true
  },
  {
    type: 'o',
    name: 'Cannon / Pao',
    betza: 'mRcpR',
    aiValue: 450,
    tagline: 'Slides Rook-like, hops 1 piece to capture',
    description: 'Xiangqi siege cannon. Slides freely orthogonally and jumps over 1 screen to capture.',
    icon: 'O',
    isFairy: true
  },
  {
    type: 'x',
    name: 'Grasshopper',
    betza: 'gQ',
    aiValue: 450,
    tagline: 'Hops over 1 blocker on any Queen ray',
    description: 'Leaps along any orthogonal or diagonal ray over a single piece, landing right behind it.',
    icon: 'X',
    isFairy: true
  },
  {
    type: 'y',
    name: 'Berolina Pawn',
    betza: 'fmFfW',
    aiValue: 100,
    tagline: 'Moves diagonally forward, captures straight',
    description: 'Reversed Pawn: steps (or double-steps) diagonally forward and captures straight ahead.',
    icon: 'Y',
    isFairy: true
  },
  {
    type: 'd',
    name: 'Duck Blocker',
    betza: '0',
    aiValue: 0,
    tagline: 'Impassable neutral blocker',
    description: 'Neutral sculpted obstacle blocking movement and captures for both sides.',
    icon: 'D',
    isFairy: true
  }
];

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ShieldedPos {
  row: number;
  col: number;
  protectedColor: PieceColor;
  expiresAfterTurn: PieceColor;
}

export interface CustomMove {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  piece: CustomBoardSquare;
  captured?: CustomBoardSquare | null;
  promotion?: PieceType;
  dropPiece?: PieceType;
  san: string;
  isCastle?: 'k' | 'q';
  isEnPassant?: boolean;
  epCaptureRow?: number;
  epCaptureCol?: number;
}

export interface CustomGameState {
  config: CustomVariantConfig;
  grid: (CustomBoardSquare | null)[][];
  turn: PieceColor;
  moveNumber: number;
  history: CustomMove[];
  duckPos: { row: number; col: number } | null;
  whiteChecks: number;
  blackChecks: number;
  winner: PieceColor | 'draw' | null;
  winReason?: string;
  enPassantTarget?: { row: number; col: number } | null;
  castlingRights?: CastlingRights;
  shieldedPos?: ShieldedPos | null;
  gladiatorUsed?: boolean;
  initialPieceTypes?: Record<PieceColor, PieceType[]>;
  pendingRacingKingsWhiteGoal?: boolean;
  progressiveTurnLength?: number;
  progressivePliesRemaining?: number;
  pockets?: { w: PieceType[]; b: PieceType[] };
}

export function isWithinBoard(row: number, col: number, height: number, width: number): boolean {
  return row >= 0 && row < height && col >= 0 && col < width;
}

export function coordsToSquare(row: number, col: number, height: number): string {
  const file = String.fromCharCode(97 + col);
  const rank = height - row;
  return `${file}${rank}`;
}

export function createEmptyGrid(width: number, height: number): (CustomBoardSquare | null)[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => null));
}

export function cloneCustomGrid(grid: (CustomBoardSquare | null)[][]): (CustomBoardSquare | null)[][] {
  return grid.map(row => row.map(sq => (sq ? { ...sq, absorbed: sq.absorbed ? [...sq.absorbed] : undefined } : null)));
}

export function computeInitialPieceTypes(
  grid: (CustomBoardSquare | null)[][]
): Record<PieceColor, PieceType[]> {
  const w = new Set<PieceType>();
  const b = new Set<PieceType>();
  for (const row of grid) {
    for (const sq of row) {
      if (!sq || sq.type === 'd') continue;
      if (sq.color === 'w') w.add(sq.type);
      else b.add(sq.type);
    }
  }
  return { w: Array.from(w), b: Array.from(b) };
}

export function inferCastlingRights(
  grid: (CustomBoardSquare | null)[][],
  rules: CustomVariantRules
): CastlingRights {
  if (!rules.castling || !grid.length || grid[0].length !== 8) {
    return { wK: false, wQ: false, bK: false, bQ: false };
  }
  const h = grid.length;
  const wKing = grid[h - 1][4]?.type === 'k' && grid[h - 1][4]?.color === 'w';
  const bKing = grid[0][4]?.type === 'k' && grid[0][4]?.color === 'b';
  return {
    wK: Boolean(wKing && grid[h - 1][7]?.type === 'r' && grid[h - 1][7]?.color === 'w'),
    wQ: Boolean(wKing && grid[h - 1][0]?.type === 'r' && grid[h - 1][0]?.color === 'w'),
    bK: Boolean(bKing && grid[0][7]?.type === 'r' && grid[0][7]?.color === 'b'),
    bQ: Boolean(bKing && grid[0][0]?.type === 'r' && grid[0][0]?.color === 'b')
  };
}

export function createCustomGameState(
  config: CustomVariantConfig,
  turn: PieceColor = 'w'
): CustomGameState {
  const grid = cloneCustomGrid(config.grid);
  const initialLength = config.rules.monsterDoubleMove && turn === 'w' ? 2 : 1;
  return {
    config,
    grid,
    turn,
    moveNumber: 1,
    history: [],
    duckPos: null,
    whiteChecks: 0,
    blackChecks: 0,
    winner: null,
    enPassantTarget: null,
    castlingRights: inferCastlingRights(grid, config.rules),
    shieldedPos: null,
    gladiatorUsed: false,
    initialPieceTypes: computeInitialPieceTypes(grid),
    pendingRacingKingsWhiteGoal: false,
    progressiveTurnLength: initialLength,
    progressivePliesRemaining: initialLength,
    pockets: config.rules.allowDrops
      ? {
          w: config.rules.gatingPieces ? [...config.rules.gatingPieces] : [],
          b: config.rules.gatingPieces ? [...config.rules.gatingPieces] : []
        }
      : undefined
  };
}

/**
 * Parse the piece-placement portion of a FEN string (supports 3x3–12x12 multi-digit counts & +R/+B tokens)
 * into a CustomBoardSquare[][] grid.
 */
export function fenToGrid(fen: string): (CustomBoardSquare | null)[][] {
  const placement = fen.split(' ')[0].replace(/\[.*$/, '');
  const rows = placement.split('/');
  const grid: (CustomBoardSquare | null)[][] = [];

  for (const rowStr of rows) {
    const row: (CustomBoardSquare | null)[] = [];
    let i = 0;
    while (i < rowStr.length) {
      const ch = rowStr[i];
      if (ch >= '0' && ch <= '9') {
        let numStr = ch;
        i++;
        while (i < rowStr.length && rowStr[i] >= '0' && rowStr[i] <= '9') {
          numStr += rowStr[i];
          i++;
        }
        const count = parseInt(numStr, 10);
        for (let k = 0; k < count; k++) row.push(null);
      } else if (ch === '+' && i + 1 < rowStr.length) {
        const nextCh = rowStr[i + 1];
        const isUpper = nextCh === nextCh.toUpperCase();
        const low = nextCh.toLowerCase();
        const type = (low === 'r' || low === 'b' ? `+${low}` : low) as PieceType;
        row.push({ type, color: isUpper ? 'w' : 'b' });
        i += 2;
      } else {
        const isUpper = ch === ch.toUpperCase();
        const lower = ch.toLowerCase() as PieceType;
        row.push({ type: lower, color: isUpper ? 'w' : 'b' });
        i++;
      }
    }
    grid.push(row);
  }
  return grid;
}

export function gridToFen(grid: (CustomBoardSquare | null)[][]): string {
  return grid
    .map(row => {
      let str = '';
      let empty = 0;
      for (const sq of row) {
        if (!sq) {
          empty++;
        } else {
          if (empty > 0) {
            str += String(empty);
            empty = 0;
          }
          const symbol = sq.type.startsWith('+')
            ? `+${sq.color === 'w' ? sq.type[1].toUpperCase() : sq.type[1].toLowerCase()}`
            : sq.color === 'w'
            ? sq.type.toUpperCase()
            : sq.type.toLowerCase();
          str += symbol;
        }
      }
      if (empty > 0) str += String(empty);
      return str;
    })
    .join('/');
}

export interface PieceMoveOptions {
  enPassantTarget?: { row: number; col: number } | null;
  castlingRights?: CastlingRights;
  shieldedPos?: ShieldedPos | null;
  attackOnly?: boolean;
}

function isShieldedTarget(
  targetRow: number,
  targetCol: number,
  shieldedPos?: ShieldedPos | null
): boolean {
  return Boolean(shieldedPos && shieldedPos.row === targetRow && shieldedPos.col === targetCol);
}

// Generate pseudo-legal moves for a piece on custom grid
export function getPieceMoves(
  grid: (CustomBoardSquare | null)[][],
  row: number,
  col: number,
  rules: CustomVariantRules,
  duckPos: { row: number; col: number } | null,
  options: PieceMoveOptions = {}
): CustomMove[] {
  const height = grid.length;
  const width = grid[0].length;
  const square = grid[row][col];
  if (!square) return [];

  const moves: CustomMove[] = [];
  const seenKeys = new Set<string>();
  const color = square.color;
  const isWhite = color === 'w';
  const baseType = square.type;
  const promoTarget: PieceType = rules.promotionPiece || 'q';
  const promoOptions: PieceType[] = (() => {
    if (rules.winConditions.breakthrough && !Array.isArray(rules.promotionOptions)) {
      return [];
    }
    if (Array.isArray(rules.promotionOptions)) {
      return Array.from(new Set(rules.promotionOptions));
    }
    if (rules.promotionPiece && rules.promotionPiece !== 'q') {
      return [rules.promotionPiece];
    }
    return ['q', 'r', 'b', 'n'];
  })();

  const wrapCol = (c: number): number => (rules.cylinderWrap ? ((c % width) + width) % width : c);

  const isInPalace = (r: number, c: number, pieceColor: PieceColor): boolean => {
    if (!rules.palaceMode || rules.palaceMode === 'none') return true;
    const midC = Math.floor(width / 2);
    if (c < midC - 1 || c > midC + 1) return false;
    return pieceColor === 'w' ? r >= height - 3 : r <= 2;
  };

  const crossesRiver = (targetR: number, pieceColor: PieceColor): boolean => {
    if (!rules.riverBarrier) return false;
    const riverSplit = Math.floor(height / 2);
    return pieceColor === 'w' ? targetR < riverSplit : targetR >= riverSplit;
  };

  const formatLabel = (t: PieceType): string => (t.startsWith('+') ? `+${t[1].toUpperCase()}` : t.toUpperCase());

  const pushMove = (move: CustomMove) => {
    const key = `${move.toRow},${move.toCol},${move.promotion || ''},${move.isCastle || ''}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    moves.push(move);
  };

  const canCaptureTarget = (target: CustomBoardSquare, targetRow: number, targetCol: number): boolean => {
    if (target.type === 'd') return false;
    if (isShieldedTarget(targetRow, targetCol, options.shieldedPos)) return false;
    if (rules.atomicExplosions && baseType === 'k') return false;
    if (target.color !== color) return true;
    // Anti-Queen: Queen can capture friendly non-king pieces
    if (rules.antiQueen && baseType === 'q' && target.type !== 'k') return true;
    return false;
  };

  const addMoveIfValid = (
    targetRow: number,
    rawTargetCol: number,
    isCaptureOnly = false,
    isStepOnly = false,
    pieceLabel: PieceType = baseType
  ) => {
    const targetCol = wrapCol(rawTargetCol);
    if (!isWithinBoard(targetRow, targetCol, height, width)) return false;
    if (targetRow === row && targetCol === col) return false;
    if (duckPos && duckPos.row === targetRow && duckPos.col === targetCol) return false;
    if (
      rules.palaceMode &&
      rules.palaceMode !== 'none' &&
      (pieceLabel === 'k' || pieceLabel === 'f' || pieceLabel === 'm') &&
      !isInPalace(targetRow, targetCol, color)
    ) {
      return false;
    }

    const targetSquare = grid[targetRow][targetCol];
    if (targetSquare?.type === 'd') return false;

    if (!targetSquare) {
      if (!isCaptureOnly) {
        pushMove({
          fromRow: row,
          fromCol: col,
          toRow: targetRow,
          toCol: targetCol,
          piece: square,
          captured: null,
          san: `${formatLabel(pieceLabel)}${coordsToSquare(targetRow, targetCol, height)}`
        });
        return true;
      }
      return false;
    }

    if (!isStepOnly && canCaptureTarget(targetSquare, targetRow, targetCol)) {
      pushMove({
        fromRow: row,
        fromCol: col,
        toRow: targetRow,
        toCol: targetCol,
        piece: square,
        captured: targetSquare,
        san: `${formatLabel(pieceLabel)}x${coordsToSquare(targetRow, targetCol, height)}`
      });
    }
    return false;
  };

  const slideRay = (dRow: number, dCol: number, pieceLabel: PieceType = baseType) => {
    let r = row + dRow;
    let c = wrapCol(col + dCol);
    const seenRay = new Set<string>([`${row},${col}`]);
    while (isWithinBoard(r, c, height, width)) {
      const sqKey = `${r},${c}`;
      if (seenRay.has(sqKey)) break;
      seenRay.add(sqKey);

      if (duckPos && duckPos.row === r && duckPos.col === c) break;
      const target = grid[r][c];
      if (!target) {
        pushMove({
          fromRow: row,
          fromCol: col,
          toRow: r,
          toCol: c,
          piece: square,
          captured: null,
          san: `${formatLabel(pieceLabel)}${coordsToSquare(r, c, height)}`
        });
      } else {
        if (canCaptureTarget(target, r, c)) {
          pushMove({
            fromRow: row,
            fromCol: col,
            toRow: r,
            toCol: c,
            piece: square,
            captured: target,
            san: `${formatLabel(pieceLabel)}x${coordsToSquare(r, c, height)}`
          });
        }
        break;
      }
      r += dRow;
      c = wrapCol(c + dCol);
    }
  };

  const generateKnightMoves = (pieceLabel: PieceType) => {
    const jumps = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1]
    ];
    for (const [dr, dc] of jumps) {
      const r1 = row + dr;
      const c1 = wrapCol(col + dc);
      addMoveIfValid(r1, c1, false, false, pieceLabel);

      // Knightmare: super-knights may chain a second L-jump if the intermediate square is completely empty
      if (
        rules.knightmare &&
        isWithinBoard(r1, c1, height, width) &&
        !grid[r1][c1] &&
        !(duckPos && duckPos.row === r1 && duckPos.col === c1)
      ) {
        for (const [dr2, dc2] of jumps) {
          const r2 = r1 + dr2;
          const c2 = wrapCol(c1 + dc2);
          if (r2 === row && c2 === col) continue;
          addMoveIfValid(r2, c2, false, false, pieceLabel);
        }
      }
    }
  };

  const generateLeaperMoves = (deltas: [number, number][], pieceLabel: PieceType) => {
    for (const [dr, dc] of deltas) {
      addMoveIfValid(row + dr, col + dc, false, false, pieceLabel);
    }
  };

  const movementProfiles: PieceType[] = [baseType];
  if (rules.absorption && square.absorbed?.length) {
    for (const ab of square.absorbed) {
      if (ab !== baseType && ab !== 'd' && !movementProfiles.includes(ab)) {
        movementProfiles.push(ab);
      }
    }
  }

  for (const activeType of movementProfiles) {
    switch (activeType) {
      case 'p': {
        const forwardDir = rules.reversePawns
          ? (isWhite ? 1 : -1)
          : (isWhite ? -1 : 1);
        const defaultStartRow = rules.reversePawns
          ? (isWhite ? 1 : height - 2)
          : (isWhite ? height - 2 : 1);
        const promoSpan = Math.max(1, rules.promotionRanks ?? 1);
        const isInPromoZone = (targetR: number): boolean =>
          rules.reversePawns
            ? isWhite
              ? targetR >= height - promoSpan
              : targetR <= promoSpan - 1
            : isWhite
            ? targetR <= promoSpan - 1
            : targetR >= height - promoSpan;

        // Xiangqi / River-barrier soldiers move/capture straight orthogonally (and sideways across river)
        if (rules.palaceMode && rules.palaceMode !== 'none') {
          const orthoTargets: [number, number][] = [[row + forwardDir, col]];
          if (crossesRiver(row, color)) {
            orthoTargets.push([row, col - 1], [row, col + 1]);
          }
          for (const [tr, tc] of orthoTargets) {
            if (!isWithinBoard(tr, tc, height, width)) continue;
            if (duckPos && duckPos.row === tr && duckPos.col === tc) continue;
            const target = grid[tr][tc];
            if (!target && !options.attackOnly) {
              pushMove({
                fromRow: row,
                fromCol: col,
                toRow: tr,
                toCol: tc,
                piece: square,
                captured: null,
                san: coordsToSquare(tr, tc, height)
              });
            } else if (target && canCaptureTarget(target, tr, tc)) {
              pushMove({
                fromRow: row,
                fromCol: col,
                toRow: tr,
                toCol: tc,
                piece: square,
                captured: target,
                san: `${coordsToSquare(row, col, height)[0]}x${coordsToSquare(tr, tc, height)}`
              });
            }
          }
          break;
        }

        const canDoubleFromHere =
          rules.pawnDoubleStep &&
          (row === defaultStartRow || (Boolean(rules.horde) && isWhite && row >= height - 2));

        // Only advance moves if NOT attackOnly (pawns only attack diagonally)
        if (!options.attackOnly) {
          const f1Row = row + forwardDir;
          if (
            isWithinBoard(f1Row, col, height, width) &&
            !grid[f1Row][col] &&
            !(duckPos && duckPos.row === f1Row && duckPos.col === col)
          ) {
            const isPromo = isInPromoZone(f1Row) && baseType === 'p' && promoOptions.length > 0;
            if (isPromo) {
              for (const opt of promoOptions) {
                pushMove({
                  fromRow: row,
                  fromCol: col,
                  toRow: f1Row,
                  toCol: col,
                  piece: square,
                  captured: null,
                  promotion: opt,
                  san: `${coordsToSquare(f1Row, col, height)}=${formatLabel(opt)}`
                });
              }
            } else {
              pushMove({
                fromRow: row,
                fromCol: col,
                toRow: f1Row,
                toCol: col,
                piece: square,
                captured: null,
                san: coordsToSquare(f1Row, col, height)
              });
            }

            if (canDoubleFromHere) {
              const f2Row = row + forwardDir * 2;
              if (
                isWithinBoard(f2Row, col, height, width) &&
                !grid[f2Row][col] &&
                !(duckPos && duckPos.row === f2Row && duckPos.col === col)
              ) {
                pushMove({
                  fromRow: row,
                  fromCol: col,
                  toRow: f2Row,
                  toCol: col,
                  piece: square,
                  captured: null,
                  san: coordsToSquare(f2Row, col, height)
                });
              }
            }
          }
        }

        for (const dCol of [-1, 1]) {
          const capRow = row + forwardDir;
          const capCol = wrapCol(col + dCol);
          if (!isWithinBoard(capRow, capCol, height, width)) continue;
          if (duckPos && duckPos.row === capRow && duckPos.col === capCol) continue;

          const target = grid[capRow][capCol];
          if (
            target &&
            target.type !== 'd' &&
            target.color !== color &&
            !isShieldedTarget(capRow, capCol, options.shieldedPos)
          ) {
            const isPromo = isInPromoZone(capRow) && baseType === 'p' && promoOptions.length > 0;
            if (isPromo) {
              for (const opt of promoOptions) {
                pushMove({
                  fromRow: row,
                  fromCol: col,
                  toRow: capRow,
                  toCol: capCol,
                  piece: square,
                  captured: target,
                  promotion: opt,
                  san: `${coordsToSquare(row, col, height)[0]}x${coordsToSquare(capRow, capCol, height)}=${formatLabel(opt)}`
                });
              }
            } else {
              pushMove({
                fromRow: row,
                fromCol: col,
                toRow: capRow,
                toCol: capCol,
                piece: square,
                captured: target,
                san: `${coordsToSquare(row, col, height)[0]}x${coordsToSquare(capRow, capCol, height)}`
              });
            }
          } else if (
            !options.attackOnly &&
            !target &&
            rules.enPassant &&
            options.enPassantTarget &&
            options.enPassantTarget.row === capRow &&
            options.enPassantTarget.col === capCol
          ) {
            const epPawn = grid[row][capCol];
            if (
              epPawn &&
              (epPawn.type === 'p' || epPawn.type === 'y') &&
              epPawn.color !== color &&
              !isShieldedTarget(row, capCol, options.shieldedPos)
            ) {
              pushMove({
                fromRow: row,
                fromCol: col,
                toRow: capRow,
                toCol: capCol,
                piece: square,
                captured: epPawn,
                isEnPassant: true,
                epCaptureRow: row,
                epCaptureCol: capCol,
                san: `${coordsToSquare(row, col, height)[0]}x${coordsToSquare(capRow, capCol, height)}`
              });
            }
          }
        }
        break;
      }

      case 'y': { // Berolina Pawn (fmFfW): steps diagonally forward, double-step from start, captures straight forward
        const forwardDir = rules.reversePawns
          ? (isWhite ? 1 : -1)
          : (isWhite ? -1 : 1);
        const defaultStartRow = rules.reversePawns
          ? (isWhite ? 1 : height - 2)
          : (isWhite ? height - 2 : 1);
        const promoRow = rules.reversePawns
          ? (isWhite ? height - 1 : 0)
          : (isWhite ? 0 : height - 1);

        if (!options.attackOnly) {
          for (const dCol of [-1, 1]) {
            const s1Row = row + forwardDir;
            const s1Col = wrapCol(col + dCol);
            if (!isWithinBoard(s1Row, s1Col, height, width)) continue;
            if (duckPos && duckPos.row === s1Row && duckPos.col === s1Col) continue;
            if (!grid[s1Row][s1Col]) {
              const isPromo = s1Row === promoRow && baseType === 'y' && promoOptions.length > 0;
              if (isPromo) {
                for (const opt of promoOptions) {
                  pushMove({
                    fromRow: row,
                    fromCol: col,
                    toRow: s1Row,
                    toCol: s1Col,
                    piece: square,
                    captured: null,
                    promotion: opt,
                    san: `${coordsToSquare(s1Row, s1Col, height)}=${formatLabel(opt)}`
                  });
                }
              } else {
                pushMove({
                  fromRow: row,
                  fromCol: col,
                  toRow: s1Row,
                  toCol: s1Col,
                  piece: square,
                  captured: null,
                  san: coordsToSquare(s1Row, s1Col, height)
                });
              }

              if (rules.pawnDoubleStep && row === defaultStartRow) {
                const s2Row = row + forwardDir * 2;
                const s2Col = wrapCol(col + dCol * 2);
                if (
                  isWithinBoard(s2Row, s2Col, height, width) &&
                  !grid[s2Row][s2Col] &&
                  !(duckPos && duckPos.row === s2Row && duckPos.col === s2Col)
                ) {
                  pushMove({
                    fromRow: row,
                    fromCol: col,
                    toRow: s2Row,
                    toCol: s2Col,
                    piece: square,
                    captured: null,
                    san: coordsToSquare(s2Row, s2Col, height)
                  });
                }
              }
            }
          }
        }

        // Berolina captures straight forward (and EP forward)
        const capRow = row + forwardDir;
        if (isWithinBoard(capRow, col, height, width) && !(duckPos && duckPos.row === capRow && duckPos.col === col)) {
          const target = grid[capRow][col];
          if (
            target &&
            target.type !== 'd' &&
            target.color !== color &&
            !isShieldedTarget(capRow, col, options.shieldedPos)
          ) {
            const isPromo = capRow === promoRow && baseType === 'y' && promoOptions.length > 0;
            if (isPromo) {
              for (const opt of promoOptions) {
                pushMove({
                  fromRow: row,
                  fromCol: col,
                  toRow: capRow,
                  toCol: col,
                  piece: square,
                  captured: target,
                  promotion: opt,
                  san: `${coordsToSquare(row, col, height)[0]}x${coordsToSquare(capRow, col, height)}=${formatLabel(opt)}`
                });
              }
            } else {
              pushMove({
                fromRow: row,
                fromCol: col,
                toRow: capRow,
                toCol: col,
                piece: square,
                captured: target,
                san: `${coordsToSquare(row, col, height)[0]}x${coordsToSquare(capRow, col, height)}`
              });
            }
          } else if (
            !options.attackOnly &&
            !target &&
            rules.enPassant &&
            options.enPassantTarget &&
            options.enPassantTarget.row === capRow &&
            options.enPassantTarget.col === col
          ) {
            const epPawn = grid[row][col];
            if (epPawn && epPawn.color !== color) {
              pushMove({
                fromRow: row,
                fromCol: col,
                toRow: capRow,
                toCol: col,
                piece: square,
                captured: epPawn,
                isEnPassant: true,
                epCaptureRow: row,
                epCaptureCol: col,
                san: `${coordsToSquare(row, col, height)[0]}x${coordsToSquare(capRow, col, height)}`
              });
            }
          }
        }
        break;
      }

      case 'n': {
        generateKnightMoves(baseType);
        break;
      }

      case 'b': {
        slideRay(-1, -1, baseType);
        slideRay(-1, 1, baseType);
        slideRay(1, -1, baseType);
        slideRay(1, 1, baseType);
        break;
      }

      case 'r': {
        slideRay(-1, 0, baseType);
        slideRay(1, 0, baseType);
        slideRay(0, -1, baseType);
        slideRay(0, 1, baseType);
        break;
      }

      case 'q': {
        slideRay(-1, 0, baseType);
        slideRay(1, 0, baseType);
        slideRay(0, -1, baseType);
        slideRay(0, 1, baseType);
        slideRay(-1, -1, baseType);
        slideRay(-1, 1, baseType);
        slideRay(1, -1, baseType);
        slideRay(1, 1, baseType);
        break;
      }

      case 'k': {
        const kingSteps: [number, number][] = rules.palaceMode === 'xiangqi'
          ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
          : [
              [-1, -1], [-1, 0], [-1, 1],
              [0, -1],           [0, 1],
              [1, -1],  [1, 0],  [1, 1]
            ];
        for (const [dr, dc] of kingSteps) {
          addMoveIfValid(row + dr, col + dc, false, false, baseType);
        }

        // Castling (standard back-rank on 8-column boards when permitted)
        if (
          activeType === 'k' &&
          !options.attackOnly &&
          rules.castling &&
          options.castlingRights &&
          width === 8 &&
          col === 4 &&
          (!rules.palaceMode || rules.palaceMode === 'none')
        ) {
          const homeRow = isWhite ? height - 1 : 0;
          const oppColor: PieceColor = isWhite ? 'b' : 'w';
          const canKingSide = isWhite ? options.castlingRights.wK : options.castlingRights.bK;
          const canQueenSide = isWhite ? options.castlingRights.wQ : options.castlingRights.bQ;

          if (row === homeRow) {
            const duckBlocks = (r: number, c: number) => duckPos && duckPos.row === r && duckPos.col === c;
            const kingAttackedNow = isSquareAttacked(grid, homeRow, 4, oppColor, rules, duckPos);

            if (
              canKingSide &&
              !kingAttackedNow &&
              grid[homeRow][7]?.type === 'r' &&
              grid[homeRow][7]?.color === color &&
              !grid[homeRow][5] &&
              !grid[homeRow][6] &&
              !duckBlocks(homeRow, 5) &&
              !duckBlocks(homeRow, 6) &&
              !isSquareAttacked(grid, homeRow, 5, oppColor, rules, duckPos) &&
              !isSquareAttacked(grid, homeRow, 6, oppColor, rules, duckPos)
            ) {
              pushMove({
                fromRow: row,
                fromCol: col,
                toRow: homeRow,
                toCol: 6,
                piece: square,
                captured: null,
                isCastle: 'k',
                san: 'O-O'
              });
            }

            if (
              canQueenSide &&
              !kingAttackedNow &&
              grid[homeRow][0]?.type === 'r' &&
              grid[homeRow][0]?.color === color &&
              !grid[homeRow][1] &&
              !grid[homeRow][2] &&
              !grid[homeRow][3] &&
              !duckBlocks(homeRow, 1) &&
              !duckBlocks(homeRow, 2) &&
              !duckBlocks(homeRow, 3) &&
              !isSquareAttacked(grid, homeRow, 3, oppColor, rules, duckPos) &&
              !isSquareAttacked(grid, homeRow, 2, oppColor, rules, duckPos)
            ) {
              pushMove({
                fromRow: row,
                fromCol: col,
                toRow: homeRow,
                toCol: 2,
                piece: square,
                captured: null,
                isCastle: 'q',
                san: 'O-O-O'
              });
            }
          }
        }
        break;
      }

      case 'e': { // Elephant / Gaja (Alfil) - Leaps 2 squares diagonally (river-bound & eye-blocked in Xiangqi)
        const leaps: [number, number][] = [
          [-2, -2], [-2, 2],
          [2, -2],  [2, 2]
        ];
        for (const [dr, dc] of leaps) {
          const tr = row + dr;
          const tc = wrapCol(col + dc);
          if (rules.riverBarrier && crossesRiver(tr, color)) continue;
          if (rules.palaceMode === 'xiangqi') {
            const eyeR = row + dr / 2;
            const eyeC = col + dc / 2;
            if (!isWithinBoard(eyeR, eyeC, height, width) || grid[eyeR][eyeC]) continue;
          }
          addMoveIfValid(tr, tc, false, false, baseType);
        }
        break;
      }

      case 'f': { // Ferz / Mantri - 1 square diagonally
        generateLeaperMoves([[-1, -1], [-1, 1], [1, -1], [1, 1]], baseType);
        break;
      }

      case 'c': { // Chancellor (Rook + Knight)
        slideRay(-1, 0, baseType);
        slideRay(1, 0, baseType);
        slideRay(0, -1, baseType);
        slideRay(0, 1, baseType);
        generateKnightMoves(baseType);
        break;
      }

      case 'a': { // Archbishop (Bishop + Knight)
        slideRay(-1, -1, baseType);
        slideRay(-1, 1, baseType);
        slideRay(1, -1, baseType);
        slideRay(1, 1, baseType);
        generateKnightMoves(baseType);
        break;
      }

      case 'z': { // Amazon (Queen + Knight)
        slideRay(-1, 0, baseType);
        slideRay(1, 0, baseType);
        slideRay(0, -1, baseType);
        slideRay(0, 1, baseType);
        slideRay(-1, -1, baseType);
        slideRay(-1, 1, baseType);
        slideRay(1, -1, baseType);
        slideRay(1, 1, baseType);
        generateKnightMoves(baseType);
        break;
      }

      case 'u': { // Centaur (Non-royal King + Knight)
        generateLeaperMoves(
          [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],
          baseType
        );
        generateKnightMoves(baseType);
        break;
      }

      case '+r': { // Dragon King (Rook + Ferz)
        slideRay(-1, 0, baseType);
        slideRay(1, 0, baseType);
        slideRay(0, -1, baseType);
        slideRay(0, 1, baseType);
        generateLeaperMoves([[-1, -1], [-1, 1], [1, -1], [1, 1]], baseType);
        break;
      }

      case '+b': { // Dragon Horse (Bishop + Wazir)
        slideRay(-1, -1, baseType);
        slideRay(-1, 1, baseType);
        slideRay(1, -1, baseType);
        slideRay(1, 1, baseType);
        generateLeaperMoves([[-1, 0], [1, 0], [0, -1], [0, 1]], baseType);
        break;
      }

      case 'l': { // Camel (3,1 leaper)
        generateLeaperMoves(
          [[-3, -1], [-3, 1], [-1, -3], [-1, 3], [1, -3], [1, 3], [3, -1], [3, 1]],
          baseType
        );
        break;
      }

      case 's': { // Zebra (3,2 leaper)
        generateLeaperMoves(
          [[-3, -2], [-3, 2], [-2, -3], [-2, 3], [2, -3], [2, 3], [3, -2], [3, 2]],
          baseType
        );
        break;
      }

      case 'g': { // Giraffe (4,1 leaper)
        generateLeaperMoves(
          [[-4, -1], [-4, 1], [-1, -4], [-1, 4], [1, -4], [1, 4], [4, -1], [4, 1]],
          baseType
        );
        break;
      }

      case 'h': { // Dabbaba (2,0 orthogonal leaper)
        generateLeaperMoves([[-2, 0], [2, 0], [0, -2], [0, 2]], baseType);
        break;
      }

      case 'i': { // Alibaba (Alfil + Dabbaba)
        generateLeaperMoves(
          [[-2, -2], [-2, 2], [2, -2], [2, 2], [-2, 0], [2, 0], [0, -2], [0, 2]],
          baseType
        );
        break;
      }

      case 'v': { // Bede (Bishop + Dabbaba)
        slideRay(-1, -1, baseType);
        slideRay(-1, 1, baseType);
        slideRay(1, -1, baseType);
        slideRay(1, 1, baseType);
        generateLeaperMoves([[-2, 0], [2, 0], [0, -2], [0, 2]], baseType);
        break;
      }

      case 'w': { // Waffle (Wazir + Alfil)
        generateLeaperMoves(
          [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, -2], [-2, 2], [2, -2], [2, 2]],
          baseType
        );
        break;
      }

      case 'j': { // Nightrider (repeated Knight-step rays)
        const nrDirs: [number, number][] = [
          [-2, -1], [-2, 1], [-1, -2], [-1, 2],
          [1, -2], [1, 2], [2, -1], [2, 1]
        ];
        for (const [dr, dc] of nrDirs) {
          slideRay(dr, dc, baseType);
        }
        break;
      }

      case 't': { // Unicorn (Bishop + Nightrider)
        const uniDirs: [number, number][] = [
          [-1, -1], [-1, 1], [1, -1], [1, 1],
          [-2, -1], [-2, 1], [-1, -2], [-1, 2],
          [1, -2], [1, 2], [2, -1], [2, 1]
        ];
        for (const [dr, dc] of uniDirs) {
          slideRay(dr, dc, baseType);
        }
        break;
      }

      case 'x': { // Grasshopper (gQ - jumps over 1 piece on any Queen ray and lands immediately behind)
        const dirs: [number, number][] = [
          [-1, 0], [1, 0], [0, -1], [0, 1],
          [-1, -1], [-1, 1], [1, -1], [1, 1]
        ];
        for (const [dr, dc] of dirs) {
          let r = row + dr;
          let c = wrapCol(col + dc);
          const seenRay = new Set<string>([`${row},${col}`]);
          while (isWithinBoard(r, c, height, width)) {
            const sqKey = `${r},${c}`;
            if (seenRay.has(sqKey)) break;
            seenRay.add(sqKey);

            const hasDuck = Boolean(duckPos && duckPos.row === r && duckPos.col === c);
            const hurdle = grid[r][c];
            if (hurdle || hasDuck) {
              const landR = r + dr;
              const landC = wrapCol(c + dc);
              if (isWithinBoard(landR, landC, height, width) && !seenRay.has(`${landR},${landC}`)) {
                addMoveIfValid(landR, landC, false, false, baseType);
              }
              break;
            }
            r += dr;
            c = wrapCol(c + dc);
          }
        }
        break;
      }

      case 'o': { // Cannon (Pao)
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (const [dr, dc] of dirs) {
          let r = row + dr;
          let c = wrapCol(col + dc);
          let hoppedScreen = false;
          const seenRay = new Set<string>([`${row},${col}`]);
          while (isWithinBoard(r, c, height, width)) {
            const sqKey = `${r},${c}`;
            if (seenRay.has(sqKey)) break;
            seenRay.add(sqKey);

            if (duckPos && duckPos.row === r && duckPos.col === c) break;
            const target = grid[r][c];
            if (!hoppedScreen) {
              if (!target) {
                if (!options.attackOnly) {
                  pushMove({
                    fromRow: row,
                    fromCol: col,
                    toRow: r,
                    toCol: c,
                    piece: square,
                    captured: null,
                    san: `${formatLabel(baseType)}${coordsToSquare(r, c, height)}`
                  });
                }
              } else {
                hoppedScreen = true;
              }
            } else {
              if (target) {
                if (
                  target.type !== 'd' &&
                  target.color !== color &&
                  !isShieldedTarget(r, c, options.shieldedPos)
                ) {
                  pushMove({
                    fromRow: row,
                    fromCol: col,
                    toRow: r,
                    toCol: c,
                    piece: square,
                    captured: target,
                    san: `${formatLabel(baseType)}x${coordsToSquare(r, c, height)}`
                  });
                }
                break;
              }
            }
            r += dr;
            c = wrapCol(c + dc);
          }
        }
        break;
      }

      case 'm': { // Guard / Mann (non-royal King)
        generateLeaperMoves(
          [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],
          baseType
        );
        break;
      }

      case 'd':
      default:
        break;
    }
  }

  return moves;
}

export function findKingPosition(
  grid: (CustomBoardSquare | null)[][],
  color: PieceColor
): { row: number; col: number } | null {
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const p = grid[r][c];
      if (p && p.color === color && p.type === 'k') {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

export function isSquareAttacked(
  grid: (CustomBoardSquare | null)[][],
  targetRow: number,
  targetCol: number,
  byColor: PieceColor,
  rules: CustomVariantRules,
  duckPos: { row: number; col: number } | null
): boolean {
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const p = grid[r][c];
      if (p && p.color === byColor && p.type !== 'd') {
        const oppMoves = getPieceMoves(grid, r, c, rules, duckPos, { attackOnly: true });
        if (oppMoves.some(m => m.toRow === targetRow && m.toCol === targetCol)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function isKingInCheck(
  grid: (CustomBoardSquare | null)[][],
  color: PieceColor,
  rules: CustomVariantRules,
  duckPos: { row: number; col: number } | null
): boolean {
  const kingPos = findKingPosition(grid, color);
  if (!kingPos) return false;
  const opponent: PieceColor = color === 'w' ? 'b' : 'w';
  return isSquareAttacked(grid, kingPos.row, kingPos.col, opponent, rules, duckPos);
}

function applyRawMove(
  grid: (CustomBoardSquare | null)[][],
  move: CustomMove,
  rules: CustomVariantRules
): (CustomBoardSquare | null)[][] {
  const height = grid.length;
  const width = grid[0].length;
  const nextGrid = cloneCustomGrid(grid);
  const movingPiece: CustomBoardSquare = {
    ...move.piece,
    absorbed: move.piece.absorbed ? [...move.piece.absorbed] : undefined
  };

  if (move.promotion) {
    movingPiece.type = move.promotion;
  }

  // Reserve drop placement (Shogi / Minishogi / Sittuyin)
  if (move.dropPiece && move.fromRow < 0) {
    nextGrid[move.toRow][move.toCol] = { type: move.dropPiece, color: move.piece.color };
    return nextGrid;
  }

  // Absorption: absorber permanently learns captured piece's movement profile
  if (rules.absorption && move.captured && !rules.atomicExplosions) {
    const existing = new Set<PieceType>(movingPiece.absorbed || []);
    if (move.captured.type !== movingPiece.type && move.captured.type !== 'd') {
      existing.add(move.captured.type);
    }
    if (move.captured.absorbed) {
      for (const ab of move.captured.absorbed) {
        if (ab !== movingPiece.type && ab !== 'd') existing.add(ab);
      }
    }
    movingPiece.absorbed = Array.from(existing);
  }

  nextGrid[move.fromRow][move.fromCol] = null;
  nextGrid[move.toRow][move.toCol] = movingPiece;

  // En passant capture removal
  if (
    move.isEnPassant &&
    typeof move.epCaptureRow === 'number' &&
    typeof move.epCaptureCol === 'number'
  ) {
    nextGrid[move.epCaptureRow][move.epCaptureCol] = null;
  }

  // Castling rook shift
  if (move.isCastle && width === 8) {
    const homeRow = move.fromRow;
    if (move.isCastle === 'k') {
      const rook = nextGrid[homeRow][7];
      nextGrid[homeRow][7] = null;
      nextGrid[homeRow][5] = rook;
    } else if (move.isCastle === 'q') {
      const rook = nextGrid[homeRow][0];
      nextGrid[homeRow][0] = null;
      nextGrid[homeRow][3] = rook;
    }
  }

  if (rules.atomicExplosions && move.captured) {
    nextGrid[move.toRow][move.toCol] = null;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const ar = move.toRow + dr;
        const ac = move.toCol + dc;
        if (isWithinBoard(ar, ac, height, width)) {
          const adj = nextGrid[ar][ac];
          if (adj && adj.type !== 'p') {
            nextGrid[ar][ac] = null;
          }
        }
      }
    }
  }

  return nextGrid;
}

function getPseudoLegalMovesForColor(
  grid: (CustomBoardSquare | null)[][],
  color: PieceColor,
  rules: CustomVariantRules,
  duckPos: { row: number; col: number } | null,
  options: PieceMoveOptions = {}
): CustomMove[] {
  const allMoves: CustomMove[] = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const piece = grid[r][c];
      if (piece && piece.color === color && piece.type !== 'd') {
        allMoves.push(...getPieceMoves(grid, r, c, rules, duckPos, options));
      }
    }
  }
  return allMoves;
}

function areGeneralsFacing(grid: (CustomBoardSquare | null)[][]): boolean {
  const wKing = findKingPosition(grid, 'w');
  const bKing = findKingPosition(grid, 'b');
  if (!wKing || !bKing || wKing.col !== bKing.col) return false;
  const minR = Math.min(wKing.row, bKing.row);
  const maxR = Math.max(wKing.row, bKing.row);
  for (let r = minR + 1; r < maxR; r++) {
    if (grid[r][wKing.col]) return false;
  }
  return true;
}

export function getAllLegalMoves(state: CustomGameState): CustomMove[] {
  const { grid, turn, config, duckPos } = state;
  const rules = config.rules;
  const castlingRights = state.castlingRights ?? inferCastlingRights(grid, rules);
  const opponent: PieceColor = turn === 'w' ? 'b' : 'w';
  const height = grid.length;
  const width = grid[0]?.length || 8;

  let filtered = getPseudoLegalMovesForColor(grid, turn, rules, duckPos, {
    enPassantTarget: state.enPassantTarget,
    castlingRights,
    shieldedPos: state.shieldedPos
  });

  // Add pocket drop moves when rules.allowDrops is active
  if (rules.allowDrops && state.pockets?.[turn]?.length) {
    const seenDropTypes = new Set<PieceType>();
    for (const dropType of state.pockets[turn]) {
      if (dropType === 'k' || dropType === 'd' || seenDropTypes.has(dropType)) continue;
      seenDropTypes.add(dropType);
      for (let r = 0; r < height; r++) {
        if ((dropType === 'p' || dropType === 'y') && ((turn === 'w' && r === 0) || (turn === 'b' && r === height - 1))) {
          continue;
        }
        for (let c = 0; c < width; c++) {
          if (grid[r][c]) continue;
          if (duckPos && duckPos.row === r && duckPos.col === c) continue;
          const label = dropType.startsWith('+') ? `+${dropType[1].toUpperCase()}` : dropType.toUpperCase();
          filtered.push({
            fromRow: -1,
            fromCol: -1,
            toRow: r,
            toCol: c,
            piece: { type: dropType, color: turn },
            dropPiece: dropType,
            san: `${label}@${coordsToSquare(r, c, height)}`
          });
        }
      }
    }
  }

  // Grid Chess: every move must cross at least one 2x2 sub-grid boundary
  if (rules.gridChess) {
    filtered = filtered.filter(
      m =>
        m.fromRow < 0 ||
        Math.floor(m.fromRow / 2) !== Math.floor(m.toRow / 2) ||
        Math.floor(m.fromCol / 2) !== Math.floor(m.toCol / 2)
    );
  }

  // Mandatory captures (Antichess / Giveaway)
  if (rules.mandatoryCaptures) {
    const captureMoves = filtered.filter(m => m.captured !== null && m.captured !== undefined);
    if (captureMoves.length > 0) {
      filtered = captureMoves;
    }
    return filtered;
  }

  // Atomic: cannot make a move that explodes your own King (unless King doesn't exist)
  if (rules.atomicExplosions && findKingPosition(grid, turn)) {
    filtered = filtered.filter(move => {
      const simGrid = applyRawMove(grid, move, rules);
      if (!findKingPosition(simGrid, turn)) return false;
      if (findKingPosition(simGrid, opponent) && isKingInCheck(simGrid, turn, rules, duckPos)) {
        return false;
      }
      return true;
    });
    return filtered;
  }

  // Racing Kings: neither self-check nor delivering check is legal
  if (rules.winConditions.racingKings) {
    filtered = filtered.filter(move => {
      const simGrid = applyRawMove(grid, move, rules);
      if (isKingInCheck(simGrid, turn, rules, duckPos)) return false;
      if (isKingInCheck(simGrid, opponent, rules, duckPos)) return false;
      return true;
    });
    return filtered;
  }

  // Checkless: Kings MAY step into checked squares, EXCEPT delivering check is illegal unless it is immediate checkmate
  if (rules.checkless) {
    filtered = filtered.filter(move => {
      const simGrid = applyRawMove(grid, move, rules);
      if (!isKingInCheck(simGrid, opponent, rules, duckPos)) return true;
      const oppReplies = getPseudoLegalMovesForColor(simGrid, opponent, rules, duckPos);
      const hasEscape = oppReplies.some(reply => {
        const afterReply = applyRawMove(simGrid, reply, rules);
        return !isKingInCheck(afterReply, opponent, rules, duckPos);
      });
      return !hasEscape;
    });
    return filtered;
  }

  // Standard self-check prevention & Xiangqi flying general rule
  const hasKing = !!findKingPosition(grid, turn);
  const pliesLeft = state.progressivePliesRemaining ?? 1;
  const mustEscapeSelfCheck = !(rules.progressiveTurns || rules.monsterDoubleMove) || pliesLeft <= 1;
  if (rules.winConditions.checkmate && !rules.winConditions.extinction && hasKing) {
    filtered = filtered.filter(move => {
      const simGrid = applyRawMove(grid, move, rules);
      if (rules.palaceMode === 'xiangqi' && areGeneralsFacing(simGrid)) {
        return false;
      }
      if (mustEscapeSelfCheck && isKingInCheck(simGrid, turn, rules, duckPos)) {
        return false;
      }
      return true;
    });
  }

  return filtered;
}

function updateCastlingRightsForMove(
  prev: CastlingRights,
  move: CustomMove,
  height: number
): CastlingRights {
  const next = { ...prev };
  if (move.piece.type === 'k') {
    if (move.piece.color === 'w') {
      next.wK = false;
      next.wQ = false;
    } else {
      next.bK = false;
      next.bQ = false;
    }
  }
  const bottom = height - 1;
  if ((move.fromRow === bottom && move.fromCol === 7) || (move.toRow === bottom && move.toCol === 7)) next.wK = false;
  if ((move.fromRow === bottom && move.fromCol === 0) || (move.toRow === bottom && move.toCol === 0)) next.wQ = false;
  if ((move.fromRow === 0 && move.fromCol === 7) || (move.toRow === 0 && move.toCol === 7)) next.bK = false;
  if ((move.fromRow === 0 && move.fromCol === 0) || (move.toRow === 0 && move.toCol === 0)) next.bQ = false;
  return next;
}

const PIECE_DISPLAY_NAMES: Record<PieceType, string> = {
  p: 'Pawns',
  n: 'Knights',
  b: 'Bishops',
  r: 'Rooks',
  q: 'Queens',
  k: 'Kings',
  e: 'Elephants',
  f: 'Ferzes',
  c: 'Chancellors',
  a: 'Archbishops',
  z: 'Amazons',
  o: 'Cannons',
  m: 'Manns',
  d: 'Ducks',
  u: 'Centaurs',
  '+r': 'Dragon Kings',
  '+b': 'Dragon Horses',
  l: 'Camels',
  s: 'Zebras',
  g: 'Giraffes',
  h: 'Dabbabas',
  i: 'Alibabas',
  v: 'Bedes',
  w: 'Waffles',
  j: 'Nightriders',
  t: 'Unicorns',
  x: 'Grasshoppers',
  y: 'Berolina Pawns'
};

export function executeCustomMove(state: CustomGameState, move: CustomMove): CustomGameState {
  const height = state.grid.length;
  const width = state.grid[0].length;
  const rules = state.config.rules;
  const nextGrid = applyRawMove(state.grid, move, rules);

  const oppColor: PieceColor = state.turn === 'w' ? 'b' : 'w';
  const opponentInCheck = isKingInCheck(nextGrid, oppColor, rules, state.duckPos);

  // Progressive Chess / Monster Chess multi-move turn handling
  const prevLen = state.progressiveTurnLength ?? 1;
  const prevRem = state.progressivePliesRemaining ?? 1;
  let nextTurn: PieceColor = oppColor;
  let nextTurnLen = 1;
  let nextPliesRem = 1;

  if (rules.progressiveTurns) {
    if (prevRem > 1 && !opponentInCheck) {
      nextTurn = state.turn;
      nextTurnLen = prevLen;
      nextPliesRem = prevRem - 1;
    } else {
      nextTurn = oppColor;
      nextTurnLen = prevLen + 1;
      nextPliesRem = nextTurnLen;
    }
  } else if (rules.monsterDoubleMove) {
    if (state.turn === 'w' && prevRem > 1 && !opponentInCheck) {
      nextTurn = 'w';
      nextTurnLen = 2;
      nextPliesRem = prevRem - 1;
    } else {
      nextTurn = oppColor;
      nextTurnLen = oppColor === 'w' ? 2 : 1;
      nextPliesRem = nextTurnLen;
    }
  }

  // Update drop pockets if rules.allowDrops
  let nextPockets = state.pockets
    ? { w: [...state.pockets.w], b: [...state.pockets.b] }
    : undefined;
  if (rules.allowDrops) {
    if (!nextPockets) nextPockets = { w: [], b: [] };
    if (move.dropPiece) {
      const idx = nextPockets[state.turn].indexOf(move.dropPiece);
      if (idx >= 0) nextPockets[state.turn].splice(idx, 1);
    }
    if (move.captured && move.captured.type !== 'k' && move.captured.type !== 'd') {
      const demoted: PieceType =
        move.captured.type === '+r'
          ? 'r'
          : move.captured.type === '+b'
          ? 'b'
          : move.captured.type;
      nextPockets[state.turn].push(demoted);
    }
  }

  const nextHistory = [...state.history, move];

  // Track En Passant opportunity for pawn / Berolina pawn double steps
  const nextEnPassantTarget =
    rules.enPassant &&
    (move.piece.type === 'p' || move.piece.type === 'y') &&
    Math.abs(move.toRow - move.fromRow) === 2
      ? {
          row: Math.round((move.fromRow + move.toRow) / 2),
          col: move.piece.type === 'y' ? Math.round((move.fromCol + move.toCol) / 2) : move.toCol
        }
      : null;

  const currentCastling = state.castlingRights ?? inferCastlingRights(state.grid, rules);
  const nextCastling = updateCastlingRightsForMove(currentCastling, move, height);

  // Track Gladiator first-blood 1-turn shield
  let nextGladiatorUsed = Boolean(state.gladiatorUsed);
  let nextShieldedPos: ShieldedPos | null = state.shieldedPos ?? null;
  if (nextShieldedPos && nextShieldedPos.expiresAfterTurn === state.turn) {
    nextShieldedPos = null;
  }
  if (rules.gladiator && !nextGladiatorUsed && move.captured && !rules.atomicExplosions) {
    nextGladiatorUsed = true;
    nextShieldedPos = {
      row: move.toRow,
      col: move.toCol,
      protectedColor: state.turn,
      expiresAfterTurn: nextTurn
    };
  }

  let whiteChecks = state.whiteChecks;
  let blackChecks = state.blackChecks;
  let winner: PieceColor | 'draw' | null = null;
  let winReason: string | undefined = undefined;
  let pendingRacingKingsWhiteGoal = state.pendingRacingKingsWhiteGoal || false;

  if (opponentInCheck) {
    if (state.turn === 'w') whiteChecks += 1;
    else blackChecks += 1;
  }

  // 1. Center Hill
  if (rules.winConditions.centerHill) {
    const midR1 = Math.floor((height - 1) / 2);
    const midR2 = Math.floor(height / 2);
    const midC1 = Math.floor((width - 1) / 2);
    const midC2 = Math.floor(width / 2);
    if (
      (move.toRow === midR1 || move.toRow === midR2) &&
      (move.toCol === midC1 || move.toCol === midC2) &&
      move.piece.type === 'k'
    ) {
      winner = state.turn;
      winReason = `${state.turn === 'w' ? 'White' : 'Black'} King conquered the center hill!`;
    }
  }

  // 1b. Pawn Breakthrough (Hexapawn)
  if (!winner && rules.winConditions.breakthrough && (move.piece.type === 'p' || move.piece.type === 'y')) {
    const goalRow = rules.reversePawns
      ? state.turn === 'w' ? height - 1 : 0
      : state.turn === 'w' ? 0 : height - 1;
    if (move.toRow === goalRow) {
      winner = state.turn;
      winReason = `Breakthrough! ${state.turn === 'w' ? 'White' : 'Black'} pawn reached the far rank.`;
    }
  }

  // 2. Racing Kings (both White & Black start on bottom ranks and race to row 0)
  if (!winner && rules.winConditions.racingKings) {
    const reachedFinish = move.piece.type === 'k' && move.toRow === 0;
    if (pendingRacingKingsWhiteGoal) {
      if (reachedFinish && state.turn === 'b') {
        winner = 'draw';
        winReason = 'Racing Kings Draw — Black matched White to the 8th rank!';
      } else {
        winner = 'w';
        winReason = 'White King reached the finish rank first!';
      }
      pendingRacingKingsWhiteGoal = false;
    } else if (reachedFinish) {
      if (state.turn === 'w') {
        const probeState: CustomGameState = {
          ...state,
          grid: nextGrid,
          turn: 'b',
          enPassantTarget: nextEnPassantTarget,
          castlingRights: nextCastling
        };
        const blackReplies = getAllLegalMoves(probeState);
        const blackCanMatch = blackReplies.some(r => r.piece.type === 'k' && r.toRow === 0);
        if (blackCanMatch) {
          pendingRacingKingsWhiteGoal = true;
        } else {
          winner = 'w';
          winReason = 'White King reached the finish rank!';
        }
      } else {
        winner = 'b';
        winReason = 'Black King reached the finish rank!';
      }
    }
  }

  // 3. Three-Check
  if (!winner && rules.winConditions.threeCheck) {
    if (whiteChecks >= 3) {
      winner = 'w';
      winReason = 'White delivered 3 checks!';
    } else if (blackChecks >= 3) {
      winner = 'b';
      winReason = 'Black delivered 3 checks!';
    }
  }

  // 4. Bare King Victory (Chaturanga / Shatranj)
  if (!winner && rules.winConditions.bareKing) {
    let opponentNonKingCount = 0;
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const p = nextGrid[r][c];
        if (p && p.color === oppColor && p.type !== 'k' && p.type !== 'd') {
          opponentNonKingCount++;
        }
      }
    }
    if (opponentNonKingCount === 0) {
      winner = state.turn;
      winReason = `${state.turn === 'w' ? 'White' : 'Black'} bared the opponent King!`;
    }
  }

  // 5. Horde Victory (Black wins if White has 0 pieces remaining)
  if (!winner && rules.horde) {
    let whiteCount = 0;
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const p = nextGrid[r][c];
        if (p && p.color === 'w' && p.type !== 'd') whiteCount++;
      }
    }
    if (whiteCount === 0) {
      winner = 'b';
      winReason = 'Black captured every White piece in the Horde!';
    }
  }

  // 6. Extinction Victory (wipe out all enemy pieces of any starting species)
  const initialTypes = state.initialPieceTypes ?? computeInitialPieceTypes(state.config.grid);
  if (!winner && rules.winConditions.extinction) {
    const oppRemaining = new Set<PieceType>();
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const p = nextGrid[r][c];
        if (p && p.color === oppColor && p.type !== 'd') {
          oppRemaining.add(p.type);
        }
      }
    }
    const extinctType = initialTypes[oppColor].find(t => !oppRemaining.has(t));
    if (extinctType) {
      winner = state.turn;
      winReason = `Extinction! ${state.turn === 'w' ? 'White' : 'Black'} eliminated all enemy ${PIECE_DISPLAY_NAMES[extinctType] || extinctType}!`;
    }
  }

  // 7. King elimination (Atomic explosions or capture of non-checkmate royal king, plus kingless sides like Maharajah)
  if (!winner && !rules.mandatoryCaptures && !rules.winConditions.extinction) {
    let whiteKing = false;
    let blackKing = false;
    let whiteNonDuck = 0;
    let blackNonDuck = 0;
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const p = nextGrid[r][c];
        if (p && p.type !== 'd') {
          if (p.color === 'w') {
            whiteNonDuck++;
            if (p.type === 'k') whiteKing = true;
          } else {
            blackNonDuck++;
            if (p.type === 'k') blackKing = true;
          }
        }
      }
    }
    const hadWhiteKing = initialTypes.w.includes('k');
    const hadBlackKing = initialTypes.b.includes('k');
    if (hadWhiteKing && !whiteKing && blackKing && !rules.horde) {
      winner = 'b';
      winReason = 'White King was eliminated!';
    } else if (!hadWhiteKing && whiteNonDuck === 0 && !rules.horde) {
      winner = 'b';
      winReason = 'White royal champion was captured!';
    } else if (hadBlackKing && !blackKing && (whiteKing || !hadWhiteKing)) {
      winner = 'w';
      winReason = 'Black King was eliminated!';
    } else if (!hadBlackKing && blackNonDuck === 0) {
      winner = 'w';
      winReason = 'Black royal force was eliminated!';
    }
  }

  // 8. Antichess / Giveaway all-pieces-lost victory
  if (!winner && rules.mandatoryCaptures) {
    let moverPieces = 0;
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const p = nextGrid[r][c];
        if (p && p.color === state.turn && p.type !== 'd') moverPieces++;
      }
    }
    if (moverPieces === 0) {
      winner = state.turn;
      winReason = `${state.turn === 'w' ? 'White' : 'Black'} cleared all pieces (Antichess victory)!`;
    }
  }

  const nextState: CustomGameState = {
    ...state,
    grid: nextGrid,
    turn: nextTurn,
    moveNumber: state.turn === 'b' && nextTurn === 'w' ? state.moveNumber + 1 : state.moveNumber,
    history: nextHistory,
    whiteChecks,
    blackChecks,
    winner,
    winReason,
    enPassantTarget: nextEnPassantTarget,
    castlingRights: nextCastling,
    shieldedPos: nextShieldedPos,
    gladiatorUsed: nextGladiatorUsed,
    initialPieceTypes: initialTypes,
    pendingRacingKingsWhiteGoal,
    progressiveTurnLength: nextTurnLen,
    progressivePliesRemaining: nextPliesRem,
    pockets: nextPockets
  };

  // 9. Checkmate or Stalemate check
  if (!winner) {
    const nextLegal = getAllLegalMoves(nextState);
    if (nextLegal.length === 0) {
      if (rules.mandatoryCaptures) {
        nextState.winner = nextTurn;
        nextState.winReason = `${nextTurn === 'w' ? 'White' : 'Black'} has no legal moves left and wins!`;
      } else if (rules.winConditions.checkmate) {
        const hasOpponentKing = !!findKingPosition(nextGrid, nextTurn);
        if (hasOpponentKing && opponentInCheck && nextTurn !== state.turn) {
          nextState.winner = state.turn;
          nextState.winReason = `Checkmate! ${state.turn === 'w' ? 'White' : 'Black'} wins.`;
        } else if (rules.stalemateWins) {
          nextState.winner = state.turn;
          nextState.winReason = `Stalemate Victory! ${state.turn === 'w' ? 'White' : 'Black'} wins by stalemating the opponent.`;
        } else {
          nextState.winner = 'draw';
          nextState.winReason = 'Stalemate — no legal moves available.';
        }
      } else if (rules.stalemateWins) {
        nextState.winner = state.turn;
        nextState.winReason = `No legal moves left — ${state.turn === 'w' ? 'White' : 'Black'} wins!`;
      }
    }
  }

  return nextState;
}

const CUSTOM_PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  y: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
  e: 175,
  f: 175,
  c: 900,
  a: 850,
  z: 1250,
  o: 450,
  m: 350,
  d: 0,
  u: 550,
  '+r': 650,
  '+b': 500,
  l: 275,
  s: 250,
  g: 225,
  h: 200,
  i: 375,
  v: 525,
  w: 325,
  j: 550,
  t: 850,
  x: 450
};

export interface CustomSearchLine {
  move: CustomMove;
  san: string;
  from: string;
  to: string;
  scoreCp: number;
  pvSan: string[];
  depth: number;
}

export interface CustomSearchResult {
  score: number;
  bestMove: CustomMove | null;
  depth: number;
  lines: CustomSearchLine[];
}

export interface CustomMoveQualityResult {
  classification: MoveClassification;
  evalBefore: number;
  evalAfter: number;
  expectedPointsBefore?: number;
  expectedPointsAfter?: number;
  epl?: number;
  legalMoveCount?: number;
  reason?: string;
  moveAccuracy: number;
  bestMoveSan: string;
  bestMoveFrom: string;
  bestMoveTo: string;
  pvSan: string[];
  commentary: string;
  reasons: string[];
  depth: number;
}

export function evaluateCustomBoard(
  grid: (CustomBoardSquare | null)[][],
  rules?: CustomVariantRules,
  context?: Pick<CustomGameState, 'winner' | 'whiteChecks' | 'blackChecks' | 'turn'>
): number {
  if (context?.winner === 'w') return MATE_SCORE_BASE;
  if (context?.winner === 'b') return -MATE_SCORE_BASE;
  if (context?.winner === 'draw') return 0;

  const height = grid.length;
  const width = grid[0]?.length || 8;
  const centerR = (height - 1) / 2;
  const centerC = (width - 1) / 2;

  const isAntichess = Boolean(rules?.mandatoryCaptures);
  const isRacingKings = Boolean(rules?.winConditions?.racingKings);
  const isCenterHill = Boolean(rules?.winConditions?.centerHill);
  const isBareKing = Boolean(rules?.winConditions?.bareKing);
  const isExtinction = Boolean(rules?.winConditions?.extinction);
  const isAtomic = Boolean(rules?.atomicExplosions);

  let material = 0;
  let positional = 0;
  let whiteCount = 0;
  let blackCount = 0;
  let whiteNonKing = 0;
  let blackNonKing = 0;
  const whiteSpecies = new Map<PieceType, number>();
  const blackSpecies = new Map<PieceType, number>();
  let whiteKingPos: { r: number; c: number } | null = null;
  let blackKingPos: { r: number; c: number } | null = null;

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const piece = grid[r][c];
      if (!piece || piece.type === 'd') continue;

      if (piece.color === 'w') whiteCount++;
      else blackCount++;

      if (piece.type !== 'k') {
        if (piece.color === 'w') whiteNonKing++;
        else blackNonKing++;
      } else {
        if (piece.color === 'w') whiteKingPos = { r, c };
        else blackKingPos = { r, c };
      }

      if (isExtinction) {
        const sp = piece.color === 'w' ? whiteSpecies : blackSpecies;
        sp.set(piece.type, (sp.get(piece.type) || 0) + 1);
      }

      const baseVal =
        piece.type === 'k'
          ? isAntichess || isExtinction
            ? 140
            : isRacingKings
              ? 0
              : 9000
          : CUSTOM_PIECE_VALUES[piece.type] || 100;

      let val = baseVal;
      if (piece.absorbed?.length) {
        val += piece.absorbed.length * 145;
      }

      // Positional heuristics
      const distCenter = Math.abs(r - centerR) + Math.abs(c - centerC);
      const centerBonus = Math.max(0, Math.round((4.5 - distCenter) * 7));

      let piecePosBonus = 0;
      if (piece.type === 'p' || piece.type === 'y') {
        const advancement = rules?.reversePawns
          ? piece.color === 'w'
            ? r
            : height - 1 - r
          : piece.color === 'w'
            ? height - 1 - r
            : r;
        const advanceWeight = rules?.winConditions?.breakthrough ? 95 : 12;
        piecePosBonus += advancement * advanceWeight + Math.round(centerBonus * 0.6);
      } else if (piece.type === 'k') {
        if (isCenterHill) {
          // Strong gradient toward the center hill squares
          const hillDist =
            Math.max(Math.abs(r - centerR), Math.abs(c - centerC));
          piecePosBonus += Math.max(0, Math.round((4 - hillDist) * 85));
        } else if (isRacingKings) {
          // Racing Kings: advancing toward row 0 dominates evaluation
          const rankProgress = height - 1 - r;
          piecePosBonus += rankProgress * 155;
        }
      } else {
        piecePosBonus += centerBonus;
      }

      if (piece.color === 'w') {
        material += val;
        positional += piecePosBonus;
      } else {
        material -= val;
        positional -= piecePosBonus;
      }
    }
  }

  if (isAntichess) {
    // Losing pieces and keeping low-material count is advantageous in Antichess/Giveaway; scaled to standard pawn centipawns.
    const rawAnti = -(Math.round((material + positional * 0.25) * 0.45)) + (blackCount - whiteCount) * 65;
    return clampCentipawns(rawAnti);
  }

  if (isRacingKings) {
    // Compare directly on king race progress (~1.1 pawns per rank lead) + small material tiebreaker.
    return clampCentipawns(Math.round(positional * 0.72 + material * 0.08));
  }

  let special = 0;

  // Three-check bonus for checks already delivered
  if (rules?.winConditions?.threeCheck && context) {
    special += ((context.whiteChecks || 0) - (context.blackChecks || 0)) * 310;
    if ((context.whiteChecks || 0) === 2) special += 220;
    if ((context.blackChecks || 0) === 2) special -= 220;
  }

  // Bare king pressure: reward stripping the opponent to <= 2 non-king pieces
  if (isBareKing) {
    if (blackNonKing <= 2) special += (3 - blackNonKing) * 90;
    if (whiteNonKing <= 2) special -= (3 - whiteNonKing) * 90;
  }

  // Extinction vulnerability: warn if any species is down to a single survivor
  if (isExtinction) {
    for (const [, count] of whiteSpecies) {
      if (count === 1) special -= 95;
    }
    for (const [, count] of blackSpecies) {
      if (count === 1) special += 95;
    }
  }

  // Atomic king proximity safety (penalize exposed opposing pieces clustered next to our king)
  if (isAtomic && whiteKingPos && blackKingPos) {
    const kDist = Math.abs(whiteKingPos.r - blackKingPos.r) + Math.abs(whiteKingPos.c - blackKingPos.c);
    if (kDist <= 2) special += 25;
  }

  return clampCentipawns(material + positional + special);
}

export function evaluateCustomState(state: CustomGameState): number {
  return evaluateCustomBoard(state.grid, state.config.rules, state);
}

function customMoveOrderScore(move: CustomMove, state: CustomGameState): number {
  let s = 0;
  if (move.captured) {
    const victimVal = CUSTOM_PIECE_VALUES[move.captured.type] || 100;
    const attackerVal = CUSTOM_PIECE_VALUES[move.piece.type] || 100;
    s += 1000 + victimVal - Math.floor(attackerVal * 0.1);
  }
  if (move.promotion) s += 850;
  if (move.isCastle) s += 160;
  const rules = state.config.rules;
  if (rules.winConditions.racingKings && move.piece.type === 'k') {
    s += (move.fromRow - move.toRow) * 260;
    if (move.toRow === 0) s += 5000;
  }
  if (rules.winConditions.centerHill && move.piece.type === 'k') {
    const h = state.grid.length;
    const w = state.grid[0]?.length || 8;
    const prevDist = Math.abs(move.fromRow - (h - 1) / 2) + Math.abs(move.fromCol - (w - 1) / 2);
    const nextDist = Math.abs(move.toRow - (h - 1) / 2) + Math.abs(move.toCol - (w - 1) / 2);
    s += (prevDist - nextDist) * 180;
  }
  return s;
}

function searchNegamax(
  state: CustomGameState,
  depth: number,
  alpha: number,
  beta: number,
  deadline: number,
  ply: number,
  timedOut: { value: boolean }
): { score: number; pv: CustomMove[] } {
  if (performance.now() > deadline) {
    timedOut.value = true;
    const sign = state.turn === 'w' ? 1 : -1;
    return { score: sign * evaluateCustomState(state), pv: [] };
  }

  const sign = state.turn === 'w' ? 1 : -1;
  const safePly = Math.max(1, ply);
  if (state.winner === 'w') return { score: sign * (MATE_SCORE_BASE - safePly), pv: [] };
  if (state.winner === 'b') return { score: sign * (-MATE_SCORE_BASE + safePly), pv: [] };
  if (state.winner === 'draw') return { score: 0, pv: [] };

  const legal = getAllLegalMoves(state);
  if (legal.length === 0) {
    return { score: clampCentipawns(sign * evaluateCustomState(state)), pv: [] };
  }

  if (depth <= 0) {
    return { score: clampCentipawns(sign * evaluateCustomState(state)), pv: [] };
  }

  const ordered = [...legal].sort(
    (a, b) => customMoveOrderScore(b, state) - customMoveOrderScore(a, state)
  );
  // Keep search responsive on wide 10x8 / Amazon boards
  const branchCap = depth >= 3 ? 28 : 38;
  const candidates = ordered.length > branchCap ? ordered.slice(0, branchCap) : ordered;

  let bestScore = -Infinity;
  let bestPv: CustomMove[] = [];

  for (const move of candidates) {
    const nextState = executeCustomMove(state, move);
    const child = searchNegamax(nextState, depth - 1, -beta, -alpha, deadline, ply + 1, timedOut);
    const score = -child.score;
    if (timedOut.value) {
      if (bestPv.length === 0) {
        bestScore = score;
        bestPv = [move, ...child.pv];
      }
      break;
    }
    if (score > bestScore) {
      bestScore = score;
      bestPv = [move, ...child.pv];
    }
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  return { score: bestScore === -Infinity ? sign * evaluateCustomState(state) : bestScore, pv: bestPv };
}

/**
 * Iterative-deepening alpha-beta search for CustomGameState.
 * Returns White-perspective centipawns score, best move, reached depth, and top lines.
 */
export function searchCustomState(
  state: CustomGameState,
  maxDepth: number = 4,
  timeLimitMs: number = 220,
  count: number = 1
): CustomSearchResult {
  if (state.winner) {
    return {
      score: evaluateCustomState(state),
      bestMove: null,
      depth: 1,
      lines: []
    };
  }

  const legal = getAllLegalMoves(state);
  if (legal.length === 0) {
    return {
      score: evaluateCustomState(state),
      bestMove: null,
      depth: 1,
      lines: []
    };
  }

  const height = state.grid.length;
  const sign = state.turn === 'w' ? 1 : -1;
  const startMs = performance.now();
  const deadline = startMs + Math.max(40, timeLimitMs);
  const timedOut = { value: false };

  let ordered = [...legal].sort(
    (a, b) => customMoveOrderScore(b, state) - customMoveOrderScore(a, state)
  );

  // Instant win check (checkmate / hill / finish / extinction / bare-king)
  for (const m of ordered) {
    const next = executeCustomMove(state, m);
    if (next.winner === state.turn) {
      const whiteScore = encodeMateCp(1, state.turn);
      return {
        score: whiteScore,
        bestMove: m,
        depth: 1,
        lines: [
          {
            move: m,
            san: m.san,
            from: coordsToSquare(m.fromRow, m.fromCol, height),
            to: coordsToSquare(m.toRow, m.toCol, height),
            scoreCp: whiteScore,
            pvSan: [m.san],
            depth: 1
          }
        ]
      };
    }
  }

  let reachedDepth = 1;
  let rootScores = new Map<CustomMove, { score: number; pv: CustomMove[] }>();

  const depthLimit = Math.max(1, Math.min(6, maxDepth));
  for (let d = 1; d <= depthLimit; d++) {
    const nextMap = new Map<CustomMove, { score: number; pv: CustomMove[] }>();
    const rootCap = d >= 3 ? Math.min(ordered.length, 32) : ordered.length;
    const rootList = ordered.slice(0, rootCap);
    let alpha = -Infinity;
    const beta = Infinity;

    for (let i = 0; i < rootList.length; i++) {
      const move = rootList[i];
      const nextState = executeCustomMove(state, move);
      // Narrow window only for single-line search after computing first candidate; keep full scores when multi-PV > 1
      const useAlpha = count <= 1 ? alpha : -Infinity;
      const child = searchNegamax(nextState, d - 1, -beta, -useAlpha, deadline, 1, timedOut);
      const score = -child.score;
      nextMap.set(move, { score, pv: [move, ...child.pv] });
      if (count <= 1 && score > alpha) alpha = score;
      if (timedOut.value && i > 0) break;
    }

    if (!timedOut.value || d === 1) {
      rootScores = nextMap;
      reachedDepth = d;
      ordered = [...ordered].sort((a, b) => {
        const sa = rootScores.get(a)?.score ?? -Infinity;
        const sb = rootScores.get(b)?.score ?? -Infinity;
        return sb - sa;
      });
    }
    if (timedOut.value || performance.now() > deadline - 15) break;
  }

  const ranked = [...rootScores.entries()]
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, Math.max(1, count));

  const lines: CustomSearchLine[] = ranked.map(([move, info]) => ({
    move,
    san: move.san,
    from: coordsToSquare(move.fromRow, move.fromCol, height),
    to: coordsToSquare(move.toRow, move.toCol, height),
    scoreCp: clampCentipawns(sign * info.score),
    pvSan: info.pv.slice(0, 4).map(pm => pm.san),
    depth: reachedDepth
  }));

  const bestEntry = lines[0];
  return {
    score: bestEntry ? bestEntry.scoreCp : clampCentipawns(evaluateCustomState(state)),
    bestMove: bestEntry ? bestEntry.move : ordered[0],
    depth: reachedDepth,
    lines
  };
}

export function chooseSmartDuckPos(state: CustomGameState): { row: number; col: number } | null {
  const height = state.grid.length;
  const width = state.grid[0].length;
  const enemyColor: PieceColor = state.turn; // Duck is placed after mover finishes, turn already switched to next player
  let enemyKing: { row: number; col: number } | null = null;
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const sq = state.grid[r][c];
      if (sq && sq.color === enemyColor && sq.type === 'k') {
        enemyKing = { row: r, col: c };
        break;
      }
    }
    if (enemyKing) break;
  }

  const candidates: { row: number; col: number; score: number }[] = [];
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (state.grid[r][c]) continue;
      if (state.duckPos && state.duckPos.row === r && state.duckPos.col === c) continue;
      let s = 0;
      const centerDist = Math.abs(r - (height - 1) / 2) + Math.abs(c - (width - 1) / 2);
      s += Math.max(0, 6 - centerDist);
      if (enemyKing) {
        const kingDist = Math.max(Math.abs(r - enemyKing.row), Math.abs(c - enemyKing.col));
        if (kingDist === 1) s += 14;
        else if (kingDist === 2) s += 6;
      }
      for (let rr = 0; rr < height; rr++) {
        for (let cc = 0; cc < width; cc++) {
          const p = state.grid[rr][cc];
          if (p && p.color === enemyColor && (p.type === 'q' || p.type === 'r' || p.type === 'b')) {
            if (Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1) s += 5;
          }
        }
      }
      candidates.push({ row: r, col: c, score: s + Math.random() * 1.5 });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return { row: candidates[0].row, col: candidates[0].col };
}

export function getCustomAIMove(
  state: CustomGameState,
  bot?: { elo: number; blunderRate: number; playStyle?: string }
): CustomMove | null {
  const legalMoves = getAllLegalMoves(state);
  if (legalMoves.length === 0) return null;

  if (bot && bot.blunderRate > 0 && Math.random() < bot.blunderRate && legalMoves.length > 1) {
    return legalMoves[Math.floor(Math.random() * legalMoves.length)];
  }

  const elo = bot?.elo ?? 1500;
  const profile = getEloProfile(elo);
  const maxDepth = profile.depth ? Math.min(4, Math.max(1, profile.depth)) : elo < 700 ? 1 : elo < 1200 ? 2 : elo < 1850 ? 3 : 4;
  const budgetMs = Math.min(450, Math.max(60, profile.movetimeMs));
  const candidateCount = Math.max(2, Math.min(6, profile.multipv));

  const result = searchCustomState(state, maxDepth, budgetMs, candidateCount);
  if (result.lines.length > 1) {
    const candidates = result.lines.slice(0, candidateCount).map(line => {
      const m = line.move;
      const key = `${m.fromRow},${m.fromCol},${m.toRow},${m.toCol},${m.promotion ?? ''}`;
      const mateInOne = Math.abs(line.scoreCp) >= 9000 ? 1 : undefined;
      return {
        uci: key,
        cp: state.turn === 'w' ? line.scoreCp : -line.scoreCp,
        mate: mateInOne,
        expectedPoints: centipawnsToExpectedPoints(line.scoreCp, state.turn)
      };
    });
    const moveByKey = new Map<string, CustomMove>();
    result.lines.slice(0, candidateCount).forEach(line => {
      const m = line.move;
      moveByKey.set(`${m.fromRow},${m.fromCol},${m.toRow},${m.toCol},${m.promotion ?? ''}`, m);
    });
    const picked = selectMoveWithEloAndPlaystyle({
      candidates,
      targetElo: elo,
      playStyle: bot?.playStyle
    });
    if (picked && moveByKey.has(picked)) return moveByKey.get(picked)!;
  }
  return result.bestMove;
}

export function analyzeCustomMoveInPosition(
  stateBefore: CustomGameState,
  playedMove: CustomMove,
  budgetMs: number = 140,
  variantId?: VariantId
): CustomMoveQualityResult {
  const height = stateBefore.grid.length;
  const turn = stateBefore.turn;
  const maxDepth = budgetMs >= 220 ? 4 : 3;
  const legalMoveCount = Math.max(1, getAllLegalMoves(stateBefore).length);

  const searchBefore = searchCustomState(stateBefore, maxDepth, budgetMs, 2);
  const bestLine = searchBefore.lines[0];
  const secondBestScore = searchBefore.lines[1]?.scoreCp ?? (bestLine?.scoreCp ?? clampCentipawns(evaluateCustomState(stateBefore)));
  const bestMove = bestLine?.move ?? playedMove;
  const bestScore = bestLine ? bestLine.scoreCp : clampCentipawns(evaluateCustomState(stateBefore));

  const stateAfter = executeCustomMove(stateBefore, playedMove);
  const isBest =
    bestMove.fromRow === playedMove.fromRow &&
    bestMove.fromCol === playedMove.fromCol &&
    bestMove.toRow === playedMove.toRow &&
    bestMove.toCol === playedMove.toCol &&
    (!bestMove.promotion || bestMove.promotion === playedMove.promotion);

  let evalAfter: number;
  if (stateAfter.winner) {
    evalAfter = evaluateCustomState(stateAfter);
  } else if (isBest) {
    evalAfter = advanceMateAfterMove(bestScore, turn);
  } else {
    const afterSearch = searchCustomState(stateAfter, Math.max(2, maxDepth - 1), Math.max(70, Math.round(budgetMs * 0.7)), 1);
    evalAfter = clampCentipawns(afterSearch.score);
  }

  const isAntichess = Boolean(stateBefore.config.rules.mandatoryCaptures);
  const effectiveVariant = isAntichess
    ? 'antichess'
    : variantId || stateBefore.config.id || 'custom';
  const movedVal = CUSTOM_PIECE_VALUES[playedMove.piece.type] || 100;
  const capturedVal = playedMove.captured ? CUSTOM_PIECE_VALUES[playedMove.captured.type] || 100 : 0;
  const isCaptureSac = !isAntichess && Boolean(playedMove.captured && movedVal > capturedVal + 120);
  const variantStateShift =
    stateAfter.winner === turn ||
    Boolean(
      stateBefore.config.rules.winConditions.threeCheck &&
        (stateAfter.whiteChecks > stateBefore.whiteChecks || stateAfter.blackChecks > stateBefore.blackChecks)
    ) ||
    Boolean(stateBefore.config.rules.winConditions.centerHill && playedMove.piece.type === 'k');

  const classified = classifyAndFormatMove({
    gameContext: { variant: effectiveVariant },
    color: turn,
    san: playedMove.san,
    bestMoveSan: bestMove.san,
    evalBeforeCp: bestScore,
    evalAfterCp: evalAfter,
    secondBestEvalCp: secondBestScore,
    legalMoveCount,
    isBookMove: false,
    isBestMove: isBest,
    isSacrifice: isCaptureSac,
    materialChange: isCaptureSac
      ? {
          moverMaterialLost: Math.max(100, movedVal - capturedVal),
          isUnfavorableTrade: true,
          hasTacticalCompensation: true
        }
      : undefined,
    variantStateShift
  });
  const classification = classified.classificationKey;
  const moveAccuracy = calculateSingleMoveAccuracy(bestScore, evalAfter, turn, isBest, classification);

  const bestFrom = coordsToSquare(bestMove.fromRow, bestMove.fromCol, height);
  const bestTo = coordsToSquare(bestMove.toRow, bestMove.toCol, height);
  const evalStr = formatEvaluation(evalAfter);
  const cpLoss = Math.max(0, turn === 'w' ? bestScore - evalAfter : evalAfter - bestScore);

  const reasons: string[] = [classified.reason];
  if (isBest) reasons.push(`Matches engine top choice ${bestMove.san} (${evalStr})`);
  else if (cpLoss <= 40) reasons.push(`Close alternative vs ${bestMove.san}`);
  else reasons.push(`Engine preferred ${bestMove.san} (${formatEvaluation(bestScore)})`);

  if (playedMove.captured) reasons.push(`Captures material (${playedMove.san})`);
  if (stateAfter.winner === turn) reasons.push(stateAfter.winReason || 'Delivers immediate variant victory');

  return {
    classification,
    evalBefore: bestScore,
    evalAfter,
    expectedPointsBefore: classified.expectedPointsBefore,
    expectedPointsAfter: classified.expectedPointsAfter,
    epl: classified.epl,
    legalMoveCount: classified.legalMoveCount,
    reason: classified.reason,
    moveAccuracy,
    bestMoveSan: bestMove.san,
    bestMoveFrom: bestFrom,
    bestMoveTo: bestTo,
    pvSan: bestLine?.pvSan ?? [bestMove.san],
    commentary: classified.reason,
    reasons,
    depth: searchBefore.depth
  };
}

export function collectPiecesUsed(grid: (CustomBoardSquare | null)[][]): PieceType[] {
  const set = new Set<PieceType>();
  for (const row of grid) {
    for (const sq of row) {
      if (sq) set.add(sq.type);
    }
  }
  return Array.from(set);
}

/**
 * Convert ANY of the 36 catalog variants into an editable/playable CustomVariantConfig.
 */
export function variantToCustomConfig(variantId: VariantId): CustomVariantConfig {
  if (variantId === 'chaturanga') {
    return {
      ...DEFAULT_CUSTOM_PRESETS[0],
      grid: cloneCustomGrid(DEFAULT_CUSTOM_PRESETS[0].grid)
    };
  }

  const def = CHESS_VARIANTS.find(v => v.id === variantId) || CHESS_VARIANTS[0];
  let startFen = def.startFen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  if (variantId === 'chess960') {
    startFen = generateChess960Fen();
  } else if (variantId === 'transcendental') {
    startFen = generateTranscendentalFen();
  } else if (variantId === 'grand_chess' || variantId === 'capablanca_10x8') {
    const capablanca = variantId === 'capablanca_10x8';
    return {
      ...DEFAULT_CUSTOM_PRESETS[1],
      id: `variant_${variantId}`,
      name: def.name,
      tagline: def.tagline,
      description: def.description,
      grid: capablanca
        ? [
            [
              { type: 'r', color: 'b' }, { type: 'n', color: 'b' }, { type: 'a', color: 'b' }, { type: 'b', color: 'b' },
              { type: 'q', color: 'b' }, { type: 'k', color: 'b' }, { type: 'b', color: 'b' }, { type: 'c', color: 'b' },
              { type: 'n', color: 'b' }, { type: 'r', color: 'b' }
            ],
            Array.from({ length: 10 }, () => ({ type: 'p' as PieceType, color: 'b' as PieceColor })),
            Array.from({ length: 10 }, () => null),
            Array.from({ length: 10 }, () => null),
            Array.from({ length: 10 }, () => null),
            Array.from({ length: 10 }, () => null),
            Array.from({ length: 10 }, () => ({ type: 'p' as PieceType, color: 'w' as PieceColor })),
            [
              { type: 'r', color: 'w' }, { type: 'n', color: 'w' }, { type: 'a', color: 'w' }, { type: 'b', color: 'w' },
              { type: 'q', color: 'w' }, { type: 'k', color: 'w' }, { type: 'b', color: 'w' }, { type: 'c', color: 'w' },
              { type: 'n', color: 'w' }, { type: 'r', color: 'w' }
            ]
          ]
        : cloneCustomGrid(DEFAULT_CUSTOM_PRESETS[1].grid)
    };
  } else if (variantId === 'los_alamos') {
    return {
      ...DEFAULT_CUSTOM_PRESETS[2],
      id: `variant_${variantId}`,
      name: def.name,
      tagline: def.tagline,
      description: def.description,
      grid: cloneCustomGrid(DEFAULT_CUSTOM_PRESETS[2].grid)
    };
  } else if (variantId === 'minichess_5x5') {
    return {
      ...DEFAULT_CUSTOM_PRESETS[4],
      id: `variant_${variantId}`,
      name: def.name,
      tagline: def.tagline,
      description: def.description,
      grid: cloneCustomGrid(DEFAULT_CUSTOM_PRESETS[4].grid)
    };
  } else if (variantId === 'cannon_siege') {
    return {
      ...DEFAULT_CUSTOM_PRESETS[3],
      id: `variant_${variantId}`,
      name: def.name,
      tagline: def.tagline,
      description: def.description,
      grid: cloneCustomGrid(DEFAULT_CUSTOM_PRESETS[3].grid)
    };
  } else if (variantId === 'shatranj') {
    startFen = 'rnefkner/pppppppp/8/8/8/8/PPPPPPPP/RNEFKNER w - - 0 1';
    const grid = fenToGrid(startFen);
    return {
      id: `variant_${variantId}`,
      name: def.name,
      tagline: def.tagline,
      description: def.description,
      boardWidth: 8,
      boardHeight: 8,
      grid,
      rules: {
        pawnDoubleStep: false,
        enPassant: false,
        castling: false,
        mandatoryCaptures: false,
        atomicExplosions: false,
        allowDuckPlacement: false,
        stalemateWins: true,
        promotionPiece: 'f',
        promotionOptions: ['f'],
        winConditions: {
          checkmate: true,
          centerHill: false,
          racingKings: false,
          bareKing: true,
          threeCheck: false
        }
      },
      customPiecesUsed: collectPiecesUsed(grid),
      createdAt: new Date().toISOString().split('T')[0]
    };
  } else if (variantId === 'hexapawn') {
    const grid = fenToGrid('ppp/3/PPP w - - 0 1');
    return {
      id: `variant_${variantId}`,
      name: def.name,
      tagline: def.tagline,
      description: def.description,
      boardWidth: 3,
      boardHeight: 3,
      grid,
      rules: {
        pawnDoubleStep: false,
        enPassant: false,
        castling: false,
        mandatoryCaptures: false,
        atomicExplosions: false,
        allowDuckPlacement: false,
        stalemateWins: true,
        promotionPiece: 'p',
        promotionOptions: [],
        winConditions: {
          checkmate: false,
          centerHill: false,
          racingKings: false,
          bareKing: false,
          threeCheck: false,
          breakthrough: true
        }
      },
      customPiecesUsed: collectPiecesUsed(grid),
      createdAt: new Date().toISOString().split('T')[0]
    };
  } else if (variantId === 'minichess_3x3') {
    const grid = fenToGrid('nrk/p1P/KRN w - - 0 1');
    return {
      id: `variant_${variantId}`,
      name: def.name,
      tagline: def.tagline,
      description: def.description,
      boardWidth: 3,
      boardHeight: 3,
      grid,
      rules: {
        pawnDoubleStep: false,
        enPassant: false,
        castling: false,
        mandatoryCaptures: false,
        atomicExplosions: false,
        allowDuckPlacement: false,
        promotionPiece: 'r',
        promotionOptions: ['r', 'n'],
        winConditions: {
          checkmate: true,
          centerHill: false,
          racingKings: false,
          bareKing: false,
          threeCheck: false
        }
      },
      customPiecesUsed: collectPiecesUsed(grid),
      createdAt: new Date().toISOString().split('T')[0]
    };
  } else if (variantId === 'amazon_chess') {
    startFen = 'rnbzkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBZKBNR w KQkq - 0 1';
  }

  const grid = fenToGrid(startFen);
  const boardHeight = grid.length;
  const boardWidth = grid[0]?.length || 8;
  const isAntichess = variantId === 'antichess' || variantId === 'giveaway';
  const isHorde = variantId === 'horde';
  const isUpsideDown = variantId === 'upside_down';
  const isExtinction = variantId === 'extinction';
  const isRacingKings = variantId === 'racing_kings';
  const isXiangqi = variantId === 'xiangqi';
  const isJanggi = variantId === 'janggi';
  const isShogi = variantId === 'shogi' || variantId === 'minishogi' || variantId === 'chu_shogi';
  const isSeirawan = variantId === 'seirawan';
  const isMusketeer = variantId === 'musketeer';
  const allowDrops = variantId === 'shogi' || variantId === 'minishogi' || isSeirawan || isMusketeer;

  const noDoubleStepVariants = new Set<VariantId>([
    'chaturanga', 'shatranj', 'makruk', 'sittuyin', 'xiangqi', 'janggi', 'shogi', 'minishogi',
    'chu_shogi', 'tamerlane_11x10', 'courier_12x8', 'baby_5x5', 'silverman_4x5', 'microchess_4x5',
    'carreras_chess', 'los_alamos', 'minichess_5x5', 'hexapawn', 'minichess_3x3'
  ]);
  const pawnDoubleStep = !noDoubleStepVariants.has(variantId);

  const promotionPiece: PieceType =
    variantId === 'amazon_chess'
      ? 'z'
      : variantId === 'dragon_chess' || variantId === 'shogi' || variantId === 'minishogi' || variantId === 'chu_shogi'
      ? '+r'
      : variantId === 'makruk' || variantId === 'sittuyin' || variantId === 'tamerlane_11x10'
      ? 'f'
      : variantId === 'spartan'
      ? 'c'
      : 'q';

  const promotionOptions: PieceType[] =
    variantId === 'amazon_chess'
      ? ['z']
      : variantId === 'dragon_chess' || variantId === 'shogi' || variantId === 'minishogi' || variantId === 'chu_shogi'
      ? ['+r']
      : variantId === 'makruk' || variantId === 'sittuyin' || variantId === 'tamerlane_11x10'
      ? ['f']
      : variantId === 'spartan'
      ? ['c']
      : isAntichess
      ? ['q', 'r', 'b', 'n', 'k']
      : variantId === 'gothic' ||
        variantId === 'grand_10x10' ||
        variantId === 'embassy' ||
        variantId === 'birds_chess' ||
        variantId === 'carreras_chess'
      ? ['q', 'a', 'c', 'r', 'b', 'n']
      : variantId === 'janus'
      ? ['q', 'a', 'r', 'b', 'n']
      : ['q', 'r', 'b', 'n'];

  const promotionRanks =
    variantId === 'shogi' || variantId === 'makruk' || variantId === 'grand_10x10'
      ? 3
      : variantId === 'chu_shogi'
      ? 4
      : 1;

  const gatingPieces: PieceType[] | undefined = isSeirawan
    ? ['a', 'c']
    : isMusketeer
    ? ['a', 'c', 'o', 'u']
    : undefined;

  const canCastle =
    boardWidth === 8 &&
    !isRacingKings &&
    !isHorde &&
    !isUpsideDown &&
    !isAntichess &&
    !isExtinction &&
    !isShogi &&
    !isXiangqi &&
    !isJanggi &&
    variantId !== 'makruk' &&
    variantId !== 'sittuyin' &&
    variantId !== 'dragon_chess' &&
    variantId !== 'alibaba_leapers' &&
    variantId !== 'maharajah';

  return {
    id: `variant_${variantId}`,
    name: def.name,
    tagline: def.tagline,
    description: def.description,
    boardWidth,
    boardHeight,
    grid,
    rules: {
      pawnDoubleStep,
      enPassant: pawnDoubleStep && !isUpsideDown && !isXiangqi && !isJanggi && !isShogi,
      castling: canCastle,
      mandatoryCaptures: isAntichess,
      atomicExplosions: variantId === 'atomic',
      allowDuckPlacement: variantId === 'duck_chess',
      reversePawns: isUpsideDown,
      horde: isHorde,
      checkless: variantId === 'checkless',
      antiQueen: variantId === 'anti_queen',
      gladiator: variantId === 'gladiator',
      absorption: variantId === 'absorption',
      knightmare: variantId === 'knightmare',
      cylinderWrap: variantId === 'cylinder_chess',
      gridChess: variantId === 'grid_chess',
      progressiveTurns: variantId === 'progressive_chess',
      monsterDoubleMove: variantId === 'monster_chess',
      allowDrops,
      promotionRanks,
      palaceMode: isXiangqi ? 'xiangqi' : isJanggi ? 'janggi' : 'none',
      riverBarrier: isXiangqi,
      gatingPieces,
      stalemateWins: variantId === 'makruk',
      promotionPiece,
      promotionOptions,
      winConditions: {
        checkmate: !isAntichess && !isExtinction && !isRacingKings,
        centerHill: variantId === 'king_of_the_hill',
        racingKings: isRacingKings,
        bareKing: false,
        threeCheck: variantId === 'three_check',
        extinction: isExtinction
      }
    },
    customPiecesUsed: collectPiecesUsed(grid),
    createdAt: new Date().toISOString().split('T')[0]
  };
}

// BUILT-IN PRESETS
export const DEFAULT_CUSTOM_PRESETS: CustomVariantConfig[] = [
  {
    id: 'preset_chaturanga',
    name: 'Ancient Chaturanga',
    tagline: '8x8 Ashtapada with Gaja (Elephant) & Mantri (Counselor)',
    description: 'The ancient 6th-century Indian ancestor of chess. Padati advance 1 step and promote to Mantri; Gaja leaps 2 squares diagonally; victory by checkmate or baring the enemy Raja.',
    boardWidth: 8,
    boardHeight: 8,
    rules: {
      pawnDoubleStep: false,
      enPassant: false,
      castling: false,
      mandatoryCaptures: false,
      atomicExplosions: false,
      allowDuckPlacement: false,
      promotionPiece: 'f',
      promotionOptions: ['f'],
      winConditions: {
        checkmate: true,
        centerHill: false,
        racingKings: false,
        bareKing: true,
        threeCheck: false
      }
    },
    customPiecesUsed: ['r', 'n', 'e', 'k', 'f', 'p'],
    createdAt: '2026-11-11',
    grid: [
      [{ type: 'r', color: 'b' }, { type: 'n', color: 'b' }, { type: 'e', color: 'b' }, { type: 'k', color: 'b' }, { type: 'f', color: 'b' }, { type: 'e', color: 'b' }, { type: 'n', color: 'b' }, { type: 'r', color: 'b' }],
      [{ type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      [{ type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }],
      [{ type: 'r', color: 'w' }, { type: 'n', color: 'w' }, { type: 'e', color: 'w' }, { type: 'k', color: 'w' }, { type: 'f', color: 'w' }, { type: 'e', color: 'w' }, { type: 'n', color: 'w' }, { type: 'r', color: 'w' }]
    ]
  },
  {
    id: 'preset_grand_fairy',
    name: 'Grand Fairy Arena (10x8)',
    tagline: 'Empress Chancellor & Princess Archbishop',
    description: 'Expanded 10x8 battlefield with Chancellor (Rook+Knight) and Archbishop (Bishop+Knight).',
    boardWidth: 10,
    boardHeight: 8,
    rules: {
      pawnDoubleStep: true,
      enPassant: true,
      castling: false,
      mandatoryCaptures: false,
      atomicExplosions: false,
      allowDuckPlacement: false,
      promotionPiece: 'q',
      promotionOptions: ['q', 'a', 'c', 'r', 'b', 'n'],
      winConditions: {
        checkmate: true,
        centerHill: false,
        racingKings: false,
        bareKing: false,
        threeCheck: false
      }
    },
    customPiecesUsed: ['r', 'n', 'b', 'c', 'q', 'k', 'a', 'p'],
    createdAt: '2026-11-11',
    grid: [
      [{ type: 'r', color: 'b' }, { type: 'n', color: 'b' }, { type: 'b', color: 'b' }, { type: 'c', color: 'b' }, { type: 'q', color: 'b' }, { type: 'k', color: 'b' }, { type: 'a', color: 'b' }, { type: 'b', color: 'b' }, { type: 'n', color: 'b' }, { type: 'r', color: 'b' }],
      [{ type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }],
      [null, null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null, null, null],
      [{ type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }],
      [{ type: 'r', color: 'w' }, { type: 'n', color: 'w' }, { type: 'b', color: 'w' }, { type: 'c', color: 'w' }, { type: 'q', color: 'w' }, { type: 'k', color: 'w' }, { type: 'a', color: 'w' }, { type: 'b', color: 'w' }, { type: 'n', color: 'w' }, { type: 'r', color: 'w' }]
    ]
  },
  {
    id: 'preset_mini_6x6',
    name: 'Los Alamos Mini (6x6)',
    tagline: 'Fast tactical skirmish on 6x6',
    description: 'Famous 6x6 miniature variant without bishops. Intense close-quarters battle that forces rapid endgame mastery.',
    boardWidth: 6,
    boardHeight: 6,
    rules: {
      pawnDoubleStep: false,
      enPassant: false,
      castling: false,
      mandatoryCaptures: false,
      atomicExplosions: false,
      allowDuckPlacement: false,
      promotionPiece: 'q',
      promotionOptions: ['q', 'r', 'n'],
      winConditions: {
        checkmate: true,
        centerHill: true,
        racingKings: false,
        bareKing: false,
        threeCheck: false
      }
    },
    customPiecesUsed: ['r', 'n', 'q', 'k', 'p'],
    createdAt: '2026-11-11',
    grid: [
      [{ type: 'r', color: 'b' }, { type: 'n', color: 'b' }, { type: 'q', color: 'b' }, { type: 'k', color: 'b' }, { type: 'n', color: 'b' }, { type: 'r', color: 'b' }],
      [{ type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }],
      [null, null, null, null, null, null],
      [null, null, null, null, null, null],
      [{ type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }],
      [{ type: 'r', color: 'w' }, { type: 'n', color: 'w' }, { type: 'q', color: 'w' }, { type: 'k', color: 'w' }, { type: 'n', color: 'w' }, { type: 'r', color: 'w' }]
    ]
  },
  {
    id: 'preset_cannon_siege',
    name: 'Cannon & Guard Siege (8x8)',
    tagline: 'Xiangqi Cannons & Imperial Guards',
    description: 'Classic 8x8 battlefield upgraded with Cannons (hop over pieces to strike) and Armored Guards.',
    boardWidth: 8,
    boardHeight: 8,
    rules: {
      pawnDoubleStep: true,
      enPassant: true,
      castling: false,
      mandatoryCaptures: false,
      atomicExplosions: false,
      allowDuckPlacement: false,
      promotionPiece: 'q',
      winConditions: {
        checkmate: true,
        centerHill: false,
        racingKings: false,
        bareKing: false,
        threeCheck: false
      }
    },
    customPiecesUsed: ['r', 'n', 'm', 'q', 'k', 'p', 'o'],
    createdAt: '2026-11-11',
    grid: [
      [{ type: 'r', color: 'b' }, { type: 'n', color: 'b' }, { type: 'm', color: 'b' }, { type: 'q', color: 'b' }, { type: 'k', color: 'b' }, { type: 'm', color: 'b' }, { type: 'n', color: 'b' }, { type: 'r', color: 'b' }],
      [{ type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }],
      [null, { type: 'o', color: 'b' }, null, null, null, null, { type: 'o', color: 'b' }, null],
      [null, null, null, null, null, null, null, null],
      [null, null, null, null, null, null, null, null],
      [null, { type: 'o', color: 'w' }, null, null, null, null, { type: 'o', color: 'w' }, null],
      [{ type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }],
      [{ type: 'r', color: 'w' }, { type: 'n', color: 'w' }, { type: 'm', color: 'w' }, { type: 'q', color: 'w' }, { type: 'k', color: 'w' }, { type: 'm', color: 'w' }, { type: 'n', color: 'w' }, { type: 'r', color: 'w' }]
    ]
  },
  {
    id: 'preset_gardner_5x5',
    name: "Gardner's Minichess (5×5)",
    tagline: 'Compact 5×5 tactical sprint',
    description: 'Martin Gardner’s famous 5×5 chess board with all standard piece classes facing off within inches.',
    boardWidth: 5,
    boardHeight: 5,
    rules: {
      pawnDoubleStep: false,
      enPassant: false,
      castling: false,
      mandatoryCaptures: false,
      atomicExplosions: false,
      allowDuckPlacement: false,
      promotionPiece: 'q',
      winConditions: {
        checkmate: true,
        centerHill: false,
        racingKings: false,
        bareKing: false,
        threeCheck: false
      }
    },
    customPiecesUsed: ['r', 'n', 'b', 'q', 'k', 'p'],
    createdAt: '2026-11-13',
    grid: [
      [{ type: 'r', color: 'b' }, { type: 'n', color: 'b' }, { type: 'b', color: 'b' }, { type: 'q', color: 'b' }, { type: 'k', color: 'b' }],
      [{ type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }],
      [null, null, null, null, null],
      [{ type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }],
      [{ type: 'r', color: 'w' }, { type: 'n', color: 'w' }, { type: 'b', color: 'w' }, { type: 'q', color: 'w' }, { type: 'k', color: 'w' }]
    ]
  },
  {
    id: 'preset_hexapawn_3x3',
    name: 'Hexapawn (3×3)',
    tagline: 'Martin Gardner’s 3×3 pawn breakthrough duel',
    description: 'Three White pawns face three Black pawns on a 3×3 grid. Win by reaching the far rank, capturing every enemy pawn, or leaving the opponent with no legal moves.',
    boardWidth: 3,
    boardHeight: 3,
    rules: {
      pawnDoubleStep: false,
      enPassant: false,
      castling: false,
      mandatoryCaptures: false,
      atomicExplosions: false,
      allowDuckPlacement: false,
      stalemateWins: true,
      promotionPiece: 'p',
      promotionOptions: [],
      winConditions: {
        checkmate: false,
        centerHill: false,
        racingKings: false,
        bareKing: false,
        threeCheck: false,
        breakthrough: true
      }
    },
    customPiecesUsed: ['p'],
    createdAt: '2026-12-25',
    grid: [
      [{ type: 'p', color: 'b' }, { type: 'p', color: 'b' }, { type: 'p', color: 'b' }],
      [null, null, null],
      [{ type: 'p', color: 'w' }, { type: 'p', color: 'w' }, { type: 'p', color: 'w' }]
    ]
  },
  {
    id: 'preset_minichess_3x3',
    name: '3×3 Minichess',
    tagline: 'Compact Rook, King, Knight & Pawn clash',
    description: 'A balanced 3×3 checkmate variant with zero opening checks or mate-in-1 traps. Pawns promote to Rook or Knight on the far rank.',
    boardWidth: 3,
    boardHeight: 3,
    rules: {
      pawnDoubleStep: false,
      enPassant: false,
      castling: false,
      mandatoryCaptures: false,
      atomicExplosions: false,
      allowDuckPlacement: false,
      promotionPiece: 'r',
      promotionOptions: ['r', 'n'],
      winConditions: {
        checkmate: true,
        centerHill: false,
        racingKings: false,
        bareKing: false,
        threeCheck: false
      }
    },
    customPiecesUsed: ['k', 'r', 'n', 'p'],
    createdAt: '2026-12-25',
    grid: [
      [{ type: 'n', color: 'b' }, { type: 'r', color: 'b' }, { type: 'k', color: 'b' }],
      [{ type: 'p', color: 'b' }, null, { type: 'p', color: 'w' }],
      [{ type: 'k', color: 'w' }, { type: 'r', color: 'w' }, { type: 'n', color: 'w' }]
    ]
  }
];

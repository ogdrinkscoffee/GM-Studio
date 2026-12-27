export type PieceType =
  | 'p' // Pawn / Padati
  | 'n' // Knight / Ashva
  | 'b' // Bishop
  | 'r' // Rook / Ratha
  | 'q' // Queen
  | 'k' // King / Raja
  // Fairy & Historic Pieces (Existing + 20-Piece Atelier)
  | 'e' // Elephant / Gaja / Alfil (leaps 2 diagonally)
  | 'f' // Ferz / Mantri / Counselor (moves 1 diagonally)
  | 'c' // Chancellor / Empress (Rook + Knight compound)
  | 'a' // Archbishop / Princess (Bishop + Knight compound)
  | 'z' // Amazon / General (Queen + Knight compound)
  | 'o' // Cannon / Pao (slides like rook, hops over 1 piece to capture)
  | 'm' // Guard / Mann / Commoner (moves 1 step any direction, non-royal)
  | 'd' // Duck blocker
  | 'u' // Centaur (King step + Knight leap, non-royal)
  | '+r' // Dragon King (Rook + Ferz compound)
  | '+b' // Dragon Horse (Bishop + Wazir compound)
  | 'l' // Camel ((3,1) leaper)
  | 's' // Zebra ((3,2) leaper)
  | 'g' // Giraffe ((4,1) leaper)
  | 'h' // Dabbaba ((2,0) orthogonal leaper)
  | 'i' // Alibaba (Alfil + Dabbaba compound)
  | 'v' // Bede (Bishop + Dabbaba compound)
  | 'w' // Waffle (Wazir + Alfil compound)
  | 'j' // Nightrider (repeated Knight-step rays)
  | 't' // Unicorn (Bishop + Nightrider compound)
  | 'x' // Grasshopper (Queen-ray hop over 1 blocker, landing immediately behind)
  | 'y'; // Berolina Pawn (diagonal push + straight capture)

export type PieceColor = 'w' | 'b';

export interface CustomPieceDef {
  type: PieceType;
  name: string;
  hindiName?: string;
  betza?: string;
  aiValue?: number;
  tagline: string;
  description: string;
  icon: string;
  isFairy: boolean;
}

export interface CustomVariantRules {
  pawnDoubleStep: boolean;
  enPassant: boolean;
  castling: boolean;
  mandatoryCaptures: boolean; // Antichess / Giveaway
  atomicExplosions: boolean;
  allowDuckPlacement: boolean;
  reversePawns?: boolean;
  horde?: boolean;
  checkless?: boolean;
  antiQueen?: boolean;
  gladiator?: boolean;
  absorption?: boolean;
  knightmare?: boolean;
  stalemateWins?: boolean;
  cylinderWrap?: boolean; // Files wrap around horizontally (Cylinder Chess)
  gridChess?: boolean; // Moves must cross a 2x2 sub-grid boundary
  progressiveTurns?: boolean; // Turn plies escalate 1, 2, 3, ... (Progressive Chess)
  monsterDoubleMove?: boolean; // White gets 2 plies per turn (Monster Chess)
  allowDrops?: boolean; // Captured pieces enter hand for reserve drops (Shogi / Minishogi / Crazyhouse-style)
  promotionRanks?: number; // Number of far ranks triggering promotion (default 1; Shogi 3; Chu Shogi 4; Makruk 3)
  palaceMode?: 'none' | 'xiangqi' | 'janggi' | false; // Restricts Generals/Advisors to 3x3 palace + flying-general rule
  riverBarrier?: boolean; // Elephants cannot cross board midline; soldiers move sideways after crossing
  gatingPieces?: PieceType[]; // Seirawan / Musketeer reserve gating pool
  promotionPiece?: PieceType;
  /** Optional explicit legal promotion choices when Auto-Queen is off (falls back to promotionPiece or standard Q/R/B/N). */
  promotionOptions?: PieceType[];
  winConditions: {
    checkmate: boolean;
    centerHill: boolean;
    racingKings: boolean;
    bareKing: boolean; // Win if opponent has only king remaining
    threeCheck: boolean;
    extinction?: boolean;
    /** Win immediately when a pawn reaches the opposite back rank (Hexapawn). */
    breakthrough?: boolean;
  };
}

export interface CustomBoardSquare {
  type: PieceType;
  color: PieceColor;
  absorbed?: PieceType[];
}

export interface CustomVariantConfig {
  id: string;
  name: string;
  tagline: string;
  description: string;
  boardWidth: number; // 3 to 12
  boardHeight: number; // 3 to 12
  grid: (CustomBoardSquare | null)[][]; // [row][col] where row 0 is top rank
  rules: CustomVariantRules;
  customPiecesUsed: PieceType[];
  createdAt: string;
}

export type MoveClassification =
  | 'brilliant'   // !!
  | 'great'       // !
  | 'best'        // ★
  | 'excellent'   // Checkmark green
  | 'good'        // Solid
  | 'book'        // 📖
  | 'inaccuracy'  // ?!
  | 'mistake'     // ?
  | 'blunder'     // ??
  | 'missed_win'; // Missed opportunity

export interface MoveAnalysis {
  san: string;
  from: string;
  to: string;
  promotion?: string;
  classification: MoveClassification;
  evalBefore: number; // centipawns or mate
  evalAfter: number;
  expectedPointsBefore?: number; // 0.00 to 1.00 from moving side's perspective
  expectedPointsAfter?: number; // 0.00 to 1.00 from moving side's perspective
  epl?: number; // clamped Expected Points Lost (>= 0.00)
  legalMoveCount?: number;
  isBookMove?: boolean;
  reason?: string;
  moveAccuracy?: number;
  pvSan?: string[];
  bestMoveSan?: string;
  bestMoveFrom?: string;
  bestMoveTo?: string;
  commentary?: string;
  coachExplanation?: string;
  /** True while the engine worker is still grading this move (classification is provisional). */
  pending?: boolean;
}

export type VariantId =
  | 'standard'
  | 'chaturanga'
  | 'chess960'
  | 'king_of_the_hill'
  | 'three_check'
  | 'atomic'
  | 'horde'
  | 'antichess'
  | 'racing_kings'
  | 'crazyhouse'
  | 'fog_of_war'
  | 'duck_chess'
  | 'absorption'
  | 'knightmare'
  | 'pawns_only'
  | 'queens_mayhem'
  | 'peasant_revolt'
  | 'almost_chess'
  | 'grand_chess'
  | 'upside_down'
  | 'endgame_lucena'
  | 'checkless'
  | 'anti_queen'
  | 'extinction'
  | 'giveaway'
  | 'gladiator'
  | 'blindfold'
  | 'los_alamos'
  | 'minichess_5x5'
  | 'shatranj'
  | 'capablanca_10x8'
  | 'cannon_siege'
  | 'amazon_chess'
  | 'light_brigade'
  | 'weak_chess'
  | 'transcendental'
  | 'gothic'
  | 'grand_10x10'
  | 'janus'
  | 'embassy'
  | 'birds_chess'
  | 'carreras_chess'
  | 'seirawan'
  | 'musketeer'
  | 'baby_5x5'
  | 'silverman_4x5'
  | 'microchess_4x5'
  | 'courier_12x8'
  | 'tamerlane_11x10'
  | 'makruk'
  | 'sittuyin'
  | 'xiangqi'
  | 'janggi'
  | 'shogi'
  | 'minishogi'
  | 'chu_shogi'
  | 'wildebeest_11x10'
  | 'berolina'
  | 'nightrider_chess'
  | 'grasshopper_chess'
  | 'maharajah'
  | 'spartan'
  | 'monster_chess'
  | 'dragon_chess'
  | 'centaur_chess'
  | 'alibaba_leapers'
  | 'bede_waffle'
  | 'unicorn_chess'
  | 'cannon_chess_8x8'
  | 'double_chess_12x8'
  | 'omega_10x10'
  | 'progressive_chess'
  | 'grid_chess'
  | 'cylinder_chess'
  | 'hexapawn'
  | 'minichess_3x3';

export interface VariantDefinition {
  id: VariantId;
  name: string;
  tagline: string;
  description: string;
  startFen?: string;
  specialRules: string[];
  icon: string;
  category: 'Popular' | 'Chaotic' | 'Endgame' | 'Tactical' | 'Historical';
}

export interface GameHistoryItem {
  id: string;
  date: string;
  variant: VariantId;
  playerColor: PieceColor;
  opponentName: string;
  opponentElo: number;
  timeControl: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  reason: 'checkmate' | 'resignation' | 'timeout' | 'stalemate' | 'repetition' | 'variant_goal' | 'abandoned';
  movesCount: number;
  pgn: string;
  startFen?: string;
  startCustomConfig?: CustomVariantConfig;
  accuracyWhite?: number;
  accuracyBlack?: number;
  playerAccuracy?: number;
  blundersCount?: number;
  analyzedMoves?: MoveAnalysis[];
}

export interface UserRatingHistory {
  bullet: { date: string; elo: number }[];
  blitz: { date: string; elo: number }[];
  rapid: { date: string; elo: number }[];
  puzzles: { date: string; elo: number }[];
  variants: { date: string; elo: number }[];
}

export interface UserProfile {
  id: string;
  username: string;
  title: string;
  avatarSeed: string;
  ratings: {
    bullet: number;
    blitz: number;
    rapid: number;
    puzzles: number;
    variants: number;
  };
  ratingHistory: UserRatingHistory;
  stats: {
    gamesPlayed: number;
    wins: number;
    draws: number;
    losses: number;
    puzzlesSolved: number;
    puzzlesAttempted: number;
    highestRating: number;
    currentStreak: number;
    puzzleRd?: number;
    puzzleVolatility?: number;
  };
  settings: UserSettings;
}

/** Signature boards are paired 1:1 with a piece style. */
export type SignatureBoardId = `sig_${PieceSetId}`;

/** Boards built by the player in the Board Editor. */
export type CustomBoardId = `custom_${string}`;

/** Ornament sets a board frame can draw. */
export type BoardOrnamentKind =
  | 'tournament'
  | 'staunton'
  | 'geometric'
  | 'hardwood'
  | 'hairline'
  | 'circuit'
  | 'crystal'
  | 'royal'
  | 'pixel'
  | 'gothic'
  | 'industrial'
  | 'ruby'
  | 'jade'
  | 'noir'
  | 'celestial'
  | 'electric'
  | 'venom'
  | 'geode'
  | 'orbital';

/** Everything the Board Editor stores for a custom board. */
export interface CustomBoardRecipe {
  id: CustomBoardId;
  name: string;
  lightHex: string;
  darkHex: string;
  selectedHex: string;
  lastMoveHex: string;
  /** Square texture preset id ('none' for flat). */
  texture: string;
  /** Plating preset id, 'custom' for a two-colour gradient, or 'none' for no frame. */
  plating: string;
  plateA: string;
  plateB: string;
  rim: string;
  innerLine: string;
  ornament: BoardOrnamentKind | 'none';
  primary: string;
  secondary: string;
  accent: string;
  showCorners: boolean;
  showEdges: boolean;
  showSides: boolean;
  showStuds: boolean;
  bandLine: boolean;
  glow: boolean;
  glowColor: string;
  motion: 'none' | 'pulse' | 'twinkle' | 'shimmer' | 'flicker';
  thickness: number;
  radius: number;
}

export type BoardThemeId =
  | SignatureBoardId
  | CustomBoardId
  | 'basic'
  | 'emerald'
  | 'wood'
  | 'obsidian'
  | 'abyssal_slate'
  | 'slate'
  | 'glass'
  | 'marble'
  | 'crimson'
  | 'ocean'
  | 'desert'
  | 'forest'
  | 'sunset'
  | 'amethyst'
  | 'mocha'
  | 'monochrome';

/** 14 theme families (Studio Charcoal default + 13 studio styles); each renders in dark or light via `colorMode`. */
export type AppThemeId =
  | 'studio_charcoal'
  | 'lichess_obsidian'
  | 'smoked_onyx'
  | 'abyssal_slate'
  | 'carbon_volt'
  | 'emerald_studio'
  | 'nordic_moss'
  | 'royal_velvet'
  | 'honeycomb'
  | 'coral_reef'
  | 'ink_vermilion'
  | 'cosmic_nebula'
  | 'blueprint'
  | 'liquid_chrome';

export type ColorMode = 'dark' | 'light';

export type PieceSetId =
  | 'basic_cburnett'
  | 'neo'
  | 'classic'
  | 'modern'
  | 'wood'
  | 'minimal'
  | 'cyber'
  | 'glass'
  | 'gold'
  | 'retro'
  | 'gothic'
  | 'metal'
  | 'ruby'
  | 'emerald_gem'
  | 'monochrome_bold'
  | 'celestial'
  | 'orbital_horizon';

export type CoachId =
  | 'coach_mateo'
  | 'coach_helena'
  | 'coach_kenji'
  | 'coach_soraya'
  | 'coach_clara';

export type KingFinialStyle = 'crescent' | 'star' | 'crescent_star';

export type PremoveMode = 'off' | '2' | 'infinite';

export type OpponentMode = 'ai' | 'local_2p' | 'coach';

export type AIThinkingMode = 'human' | 'instant';

export type SoundPackId = 'classic' | 'crystal' | 'arcade' | 'retro_arcade' | 'felt';
export type MoveImpactFxMode = 'off' | 'subtle' | 'arcade';
export type MotionPresetId = 'off' | 'subtle' | 'full';
export type WallpaperEffectId = 'auto' | 'aurora' | 'beams' | 'grid' | 'starfield' | 'caustics' | 'grain';

export interface UserSettings {
  appTheme: AppThemeId;
  colorMode: ColorMode;
  boardTheme: BoardThemeId;
  /** Selected classic frameless board used by the Basic board option. */
  basicClassicBoardId?: BoardThemeId;
  /** Render diagonal sheen gradients instead of solid fills on classic/default boards. */
  boardGradient?: boolean;
  /** Selected AI coach persona (replaces legacy coach). */
  activeCoachId?: CoachId;
  /** One-time migration marker ensuring Carbon Volt becomes default for legacy sessions. */
  themeMigratedCarbonVolt?: boolean;
  /** One-time migration marker ensuring Lichess Obsidian becomes the calm matte default. */
  themeMigratedObsidian?: boolean;
  /** One-time migration marker ensuring Ink & Vermilion becomes the default theme for legacy sessions. */
  themeMigratedInkVermilion?: boolean;
  /** One-time migration marker ensuring Studio Charcoal (Material 3) becomes the default theme for returning sessions. */
  themeMigratedStudioCharcoal?: boolean;
  /** One-time migration marker ensuring Lichess Obsidian becomes the default theme. */
  themeMigratedLichessObsidianDefault?: boolean;
  /** When on, the board follows the piece style's signature board. */
  matchBoardToPieces: boolean;
  /** Boards saved from the Board Editor. */
  customBoards: CustomBoardRecipe[];
  pieceSet: PieceSetId;
  kingFinial: KingFinialStyle;
  soundEnabled: boolean;
  soundVolume: number; // 0 to 1
  soundPack?: SoundPackId;
  moveImpactFx?: MoveImpactFxMode;
  hapticsEnabled: boolean;
  batterySaver: boolean;
  /** Motion quality preset: 'off' (0ms), 'subtle' (calm editorial spring), 'full' (expressive 60/120fps). */
  motionPreset?: MotionPresetId;
  /** Ambient background wallpaper layer style ('auto' follows active theme defaults). */
  wallpaperEffect?: WallpaperEffectId;
  /** Ambient wallpaper visibility & drift intensity (0 to 100). */
  wallpaperIntensity?: number;
  /** Subtle GPU 3D perspective tilt & hairline sheen on Home hero/featured cards. */
  enable3dTilt?: boolean;
  /** Gentle 4-8px desktop pointer parallax on ambient wallpaper layers. */
  enableParallax?: boolean;
  /** Monochrome SVG film grain texture overlay. */
  enableFilmGrain?: boolean;
  evalBarPosition: 'left' | 'right' | 'hidden';
  /** Board size as a percentage of the standard 540px board (60–140). */
  boardSize: number;
  showLiveEval: boolean;
  showCoordinates: 'inside' | 'outside' | 'hidden';
  showBestMoveArrow: boolean;
  /** One-time migration marker switching legacy Auto-Queen ON defaults to OFF. */
  autoQueenMigratedOff?: boolean;
  autoQueen: boolean;
  moveInputMethod: 'click' | 'drag' | 'both';
  keyboardControl: boolean;
  notationInput: boolean;
  autoFlipLocal2P: boolean;
  premoveMode: PremoveMode;
  aiThinkingMode: AIThinkingMode;
  highlightLegalMoves: boolean;
  /** Require explicit Confirm/Cancel bar before committing human moves on the board. */
  confirmMove?: boolean;
  /** Show dismissible 1-line Dr. Wolf-style inline coach hint strip during active games. */
  inlineCoachHints?: boolean;
  engineMaxDepth: number; // 1 to 16
}

export type PuzzleCategory =
  | 'All Themes'
  | 'Mate & Back Rank'
  | 'Forks & Outposts'
  | 'Pins & Skewers'
  | 'Sacrifices & Attack'
  | 'Endgame & Defense';

export interface Puzzle {
  id: string;
  fen: string;
  moves: string[]; // UCI or SAN sequence
  rating: number;
  theme: string;
  category?: Exclude<PuzzleCategory, 'All Themes'>;
  description: string;
  playerColor: PieceColor;
}

export interface VariationMoveNode {
  id: string;
  parentId: string | null;
  from: string;
  to: string;
  promotion?: string;
  san: string;
  fenAfter: string;
  ply: number;
  turnAfter: PieceColor;
  children: string[];
  comment?: string;
  nag?: string;
  nags?: string[];
}


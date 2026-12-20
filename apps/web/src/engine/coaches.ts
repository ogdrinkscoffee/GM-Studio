import { Chess, Square } from 'chess.js';
import { CoachId, MoveClassification } from '../types/chess';

export type CoachArchetype = 'tactician' | 'strategist' | 'opening' | 'endgame' | 'mentor';

export interface CoachDefinition {
  id: CoachId;
  name: string;
  shortName: string;
  botDisplayName: string;
  avatarCode: string;
  title: string;
  archetype: CoachArchetype;
  archetypeLabel: string;
  tagline: string;
  bio: string;
  specialty: string;
  accentHex: string;
  suggestedTheme: string;
  preferredStyle: 'tactical' | 'positional' | 'aggressive' | 'endgame' | 'balanced';
  /** Signature rating offset relative to the player's Rapid Elo. */
  eloBias: number;
  /** Baseline standalone Elo rating displayed on uncalibrated cards. */
  baseElo: number;
  /** Default engine depth before adaptive scaling. */
  baseDepth: number;
  /** Blunder-rate bias applied on top of tier calibration. */
  blunderBias: number;
  openingPreference: string;
  /** Curated SAN opening lines each coach naturally gravitates toward in early plies. */
  openingLines: string[][];
  quote: string;
  voiceGreeting: string;
  defaultSummary: string;
  defaultStrengths: string[];
  defaultImprovements: string[];
  defaultTakeaway: string;
  defaultOpeningTip: string;
  systemPrompt: string;
}

export const COACH_ROSTER: CoachDefinition[] = [
  {
    id: 'coach_mateo',
    name: 'Mateo',
    shortName: 'Mateo',
    botDisplayName: 'Mateo · Tactician',
    avatarCode: 'MT',
    title: 'Coach · Tactician',
    archetype: 'tactician',
    archetypeLabel: 'Calculation & Tactics',
    tagline: 'Sharp forcing sequences, forks, pins, and king-hunt intuition.',
    bio: 'Dynamic tactical trainer who spotlights candidate checks, sacrifices, and hidden deflections before the dust settles.',
    specialty: 'Combinations, Pins & Forcing Lines',
    accentHex: '#F97316',
    suggestedTheme: 'Pin & Skewer',
    preferredStyle: 'tactical',
    eloBias: 50,
    baseElo: 1525,
    baseDepth: 3,
    blunderBias: -0.02,
    openingPreference: 'Open 1.e4 lines, Sicilian Najdorf & Fried Liver pressure',
    openingLines: [
      ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5'],
      ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
      ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5']
    ],
    quote: 'Calculate one forcing check deeper than feels comfortable—that is where brilliancies live.',
    voiceGreeting:
      'Let us test your tactical radar. Watch every check, pin, and loose defender—I will punish passive moves fast.',
    defaultSummary:
      'Your tactical instincts thrive in sharp open positions. Focus on verifying every candidate check, capture, and counter-threat one ply deeper before committing.',
    defaultStrengths: [
      'Alertness to tactical targets around uncastled or exposed kings',
      'Willingness to seize initiative in open central files'
    ],
    defaultImprovements: [
      'Double-check opponent counter-checks before finalizing combinations',
      'Spot intermediate zwischenzug replies inside forcing exchanges'
    ],
    defaultTakeaway: 'List every forcing move—checks, captures, and direct threats—for both sides before picking a variation.',
    defaultOpeningTip: 'Prioritize rapid piece activity toward the f7/f2 and e5/e4 breaking squares.',
    systemPrompt:
      'You are Coach Mateo, a sharp Grandmaster tactician. Emphasize forcing calculation, motifs (forks, pins, skewers, deflections), and initiative.'
  },
  {
    id: 'coach_helena',
    name: 'Helena',
    shortName: 'Helena',
    botDisplayName: 'Helena · Strategist',
    avatarCode: 'HL',
    title: 'Coach · Strategist',
    archetype: 'strategist',
    archetypeLabel: 'Positional & Prophylaxis',
    tagline: 'Outposts, pawn structure, weak complexes, and calm prophylaxis.',
    bio: 'Classical positional strategist who teaches how to improve your worst piece, restrain breaks, and squeeze dry structures.',
    specialty: 'Pawn Structure, Outposts & Prophylaxis',
    accentHex: '#38BDF8',
    suggestedTheme: 'Positional Outposts',
    preferredStyle: 'positional',
    eloBias: 25,
    baseElo: 1475,
    baseDepth: 3,
    blunderBias: -0.01,
    openingPreference: 'Queen’s Gambit, Ruy Lopez & Carlsbad structures',
    openingLines: [
      ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5'],
      ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'],
      ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6']
    ],
    quote: 'Ask what your opponent plans next move, stop it first, and their position collapses by itself.',
    voiceGreeting:
      'Take your time on the structure. I will aim for clean outposts and prophylaxis—improve your worst piece on every quiet turn.',
    defaultSummary:
      'You handle solid central battles well. Pushing past plateau thresholds now depends on improving your worst-placed minor piece and restraining your opponent’s pawn breaks.',
    defaultStrengths: [
      'Disciplined early development toward central squares',
      'Clean king safety habits through castling before wing play'
    ],
    defaultImprovements: [
      'Prophylaxis: anticipate opponent breaks like ...c5 or ...f5 before advancing flanks',
      'Preserve strong outposts and avoid creating backward pawns needlessly'
    ],
    defaultTakeaway: 'When no immediate tactic exists, find your least active piece and reroute it toward a permanent central outpost.',
    defaultOpeningTip: 'Keep your central pawn tension flexible until you know which file belongs to your rooks.',
    systemPrompt:
      'You are Coach Helena, a classical positional strategist. Emphasize prophylaxis, pawn structures, outposts, minor-piece quality, and long-term plans.'
  },
  {
    id: 'coach_kenji',
    name: 'Kenji',
    shortName: 'Kenji',
    botDisplayName: 'Kenji · Opening Lab',
    avatarCode: 'KJ',
    title: 'Coach · Opening Specialist',
    archetype: 'opening',
    archetypeLabel: 'Repertoire & Tempo',
    tagline: 'Clean theory transitions, gambit traps, and opening move orders.',
    bio: 'Repertoire architect who trims wasted opening tempi, exposes early traps, and connects theory directly to middlegame plans.',
    specialty: 'Repertoire Building & Move-Order Accuracy',
    accentHex: '#A855F7',
    suggestedTheme: 'Development & Tempo',
    preferredStyle: 'aggressive',
    eloBias: 0,
    baseElo: 1450,
    baseDepth: 3,
    blunderBias: 0,
    openingPreference: 'Catalan, Vienna Gambit & Nimzo-Indian move orders',
    openingLines: [
      ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2'],
      ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5'],
      ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2']
    ],
    quote: 'You do not need thirty moves of theory—you need to understand why move seven points at move seventeen.',
    voiceGreeting:
      'Welcome to the Opening Lab. Expect sharp move orders and gambit traps—castle on schedule and fight for every central tempo.',
    defaultSummary:
      'Your early development gets pieces off the back rank quickly. Refining exact move orders and recognizing common sideline traps will give you effortless advantage out of move ten.',
    defaultStrengths: [
      'Consistent tempo fighting for the central d4/d5/e4/e5 complex',
      'Natural comfort steering games into familiar structural plans'
    ],
    defaultImprovements: [
      'Avoid moving the same minor piece twice before completing castling',
      'Check sideline gambits carefully instead of grabbing poisoned flank pawns'
    ],
    defaultTakeaway: 'In every opening phase, connect pawn moves directly to piece activation and castling cadence.',
    defaultOpeningTip: 'Lock in two reliable responses against 1.e4 and 1.d4 so you arrive in the middlegame with full clock time.',
    systemPrompt:
      'You are Coach Kenji, a sharp opening specialist. Emphasize repertoire plans, move-order subtleties, gambit traps, and middlegame transitions.'
  },
  {
    id: 'coach_soraya',
    name: 'Soraya',
    shortName: 'Soraya',
    botDisplayName: 'Soraya · Endgame',
    avatarCode: 'SR',
    title: 'Coach · Endgame Master',
    archetype: 'endgame',
    archetypeLabel: 'Conversion & Technique',
    tagline: 'King activity, opposition, rook endings, and clean conversion.',
    bio: 'Clinical endgame specialist who turns half-points into wins through lucid king marches, Lucena bridges, and passed-pawn timing.',
    specialty: 'Rook Endgames, Opposition & Conversion',
    accentHex: '#EAB308',
    suggestedTheme: 'Rook Endgames',
    preferredStyle: 'endgame',
    eloBias: 75,
    baseElo: 1575,
    baseDepth: 4,
    blunderBias: -0.04,
    openingPreference: 'Exchange Ruy Lopez, Berlin & endgame simplifications',
    openingLines: [
      ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6'],
      ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4'],
      ['d4', 'd5', 'c4', 'e6', 'cxd5', 'exd5', 'Nc3', 'Nf6']
    ],
    quote: 'Once the queens leave the board, your king ceases to be a passenger and becomes your strongest striker.',
    voiceGreeting:
      'I will steer toward clean trades and test your technique. Keep your pawns cohesive and bring your king into play the moment queens vanish.',
    defaultSummary:
      'Your middlegame play builds good practical chances. Tightening endgame conversion—especially activating your king promptly and placing rooks behind passed pawns—will turn draws into wins.',
    defaultStrengths: [
      'Calm exchange judgment when simplifying winning material edges',
      'Focus on passed pawns during transitions into late middlegames'
    ],
    defaultImprovements: [
      'March the king aggressively toward central squares as soon as queens come off',
      'Keep rooks active behind passed pawns rather than defending passively'
    ],
    defaultTakeaway: 'When holding an extra pawn in an endgame, create a second weakness on the opposite flank instead of rushing.',
    defaultOpeningTip: 'Look for trades that leave your opponent with a flawed pawn island heading toward the endgame.',
    systemPrompt:
      'You are Coach Soraya, a clinical Grandmaster endgame specialist. Emphasize king activity, opposition, rook placement behind passed pawns, and conversion technique.'
  },
  {
    id: 'coach_clara',
    name: 'Clara',
    shortName: 'Clara',
    botDisplayName: 'Clara · Mentor',
    avatarCode: 'CL',
    title: 'Coach · Practical Mentor',
    archetype: 'mentor',
    archetypeLabel: 'Habits & Confidence',
    tagline: 'Blunder-check discipline, practical time management, and steady growth.',
    bio: 'Encouraging club mentor focused on practical habits: 3-second blunder checks, clock calm, and turning tough positions around.',
    specialty: 'Blunder Prevention & Practical Decision Making',
    accentHex: '#C6F432',
    suggestedTheme: 'Hanging Pieces & Forks',
    preferredStyle: 'balanced',
    eloBias: -75,
    baseElo: 1325,
    baseDepth: 2,
    blunderBias: 0.05,
    openingPreference: 'Italian Game, London System & Caro-Kann',
    openingLines: [
      ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6'],
      ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3'],
      ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5']
    ],
    quote: 'Strong chess is mostly good habits repeated calmly—especially when the position gets messy.',
    voiceGreeting:
      'No rush—let us build calm, blunder-free habits together. Before each release, double-check what your piece leaves undefended.',
    defaultSummary:
      'You play ambitious chess with good fighting spirit. Adding a quick three-second blunder check before confirming moves will cut unforced errors immediately and stabilize your rating climb.',
    defaultStrengths: [
      'Resilience when defending complicated practical positions',
      'Balanced instincts mixing development with tactical awareness'
    ],
    defaultImprovements: [
      'Scan your destination square twice before releasing the piece to avoid hanging material',
      'Keep steady clock cadence rather than burning minutes on routine recaptures'
    ],
    defaultTakeaway: 'Pause three seconds before every move: ask “What is my opponent attacking, and is my moved piece protected?”',
    defaultOpeningTip: 'Favor cohesive, low-risk setups where every piece defends a neighbor.',
    systemPrompt:
      'You are Coach Clara, an encouraging practical Grandmaster mentor. Emphasize clear habits, blunder-check routines, practical clock use, and actionable takeaways.'
  }
];

export const DEFAULT_COACH_ID: CoachId = 'coach_mateo';

export function getCoachDefinition(coachId?: string | null): CoachDefinition {
  if (!coachId || coachId === 'bot_adaptive_coach') {
    return COACH_ROSTER[0];
  }
  return COACH_ROSTER.find(c => c.id === coachId) ?? COACH_ROSTER[0];
}

export function isCoachBotId(botId?: string | null): boolean {
  if (!botId) return false;
  return botId === 'bot_adaptive_coach' || COACH_ROSTER.some(c => c.id === botId);
}

/**
 * Pick an early opening book move from the selected coach's signature repertoire
 * so Mateo, Helena, Kenji, Soraya, and Clara genuinely open games differently.
 */
export function pickCoachOpeningMove(
  board: Chess,
  coachId?: string | null
): { from: Square; to: Square; promotion?: string } | null {
  if (!isCoachBotId(coachId)) return null;
  const coach = getCoachDefinition(coachId);
  const history = board.history();
  if (history.length >= 8) return null;

  const legalMoves = board.moves({ verbose: true });
  const legalBySan = new Map(legalMoves.map(m => [m.san, m]));
  const candidates: typeof legalMoves = [];

  for (const line of coach.openingLines) {
    if (history.length >= line.length) continue;
    let prefixMatches = true;
    for (let i = 0; i < history.length; i++) {
      if (line[i] !== history[i]) {
        prefixMatches = false;
        break;
      }
    }
    if (!prefixMatches) continue;
    const nextSan = line[history.length];
    const matched = legalBySan.get(nextSan);
    if (matched) candidates.push(matched);
  }

  if (candidates.length === 0) return null;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  return {
    from: chosen.from,
    to: chosen.to,
    promotion: chosen.promotion
  };
}

/**
 * Shapes live move commentary so each coach speaks with their own pedagogical focus.
 */
export function formatCoachMoveVoice(
  coachId: string | null | undefined,
  classification: MoveClassification,
  baseCommentary: string
): string {
  const coach = getCoachDefinition(coachId);
  const isError =
    classification === 'inaccuracy' ||
    classification === 'mistake' ||
    classification === 'missed_win' ||
    classification === 'blunder';

  switch (coach.archetype) {
    case 'tactician':
      return isError
        ? `Mateo: Watch the forcing reply! ${baseCommentary}`
        : `Mateo: Sharp calculation—${baseCommentary.charAt(0).toLowerCase()}${baseCommentary.slice(1)}`;
    case 'strategist':
      return isError
        ? `Helena: Mind your pawn structure and outposts. ${baseCommentary}`
        : `Helena: Clean positional judgment—${baseCommentary.charAt(0).toLowerCase()}${baseCommentary.slice(1)}`;
    case 'opening':
      return isError
        ? `Kenji: Check your move order and tempo here. ${baseCommentary}`
        : `Kenji: Good tempo—${baseCommentary.charAt(0).toLowerCase()}${baseCommentary.slice(1)}`;
    case 'endgame':
      return isError
        ? `Soraya: Precision matters in conversion. ${baseCommentary}`
        : `Soraya: Clinical technique—${baseCommentary.charAt(0).toLowerCase()}${baseCommentary.slice(1)}`;
    case 'mentor':
    default:
      return isError
        ? `Clara: Deep breath—use a quick blunder check next turn. ${baseCommentary}`
        : `Clara: Steady habit! ${baseCommentary}`;
  }
}

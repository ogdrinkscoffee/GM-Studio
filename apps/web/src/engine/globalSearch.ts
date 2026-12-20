import { CustomVariantConfig, GameHistoryItem, VariantId } from '../types/chess';
import { CHESS_VARIANTS, getVariantDisplayName } from './variants';
import { DEFAULT_CUSTOM_PRESETS } from './customVariantEngine';
import { OPENING_REPERTOIRE } from './openingRepertoire';
import { ENDGAME_DRILLS } from './endgameDrills';
import { COURSE_LIBRARY } from './courses';

export type SearchCategory = 'all' | 'game' | 'variant' | 'help';

export type SearchActionTarget =
  | {
      type: 'tab';
      tab: 'home' | 'play' | 'puzzles' | 'learn' | 'analyze' | 'courses';
      playSection?: 'arena' | 'local_2p' | 'variants' | 'tournaments' | 'engines';
      puzzlesSection?: 'tactics' | 'battle' | 'vision' | 'solo';
      learnSection?: 'coaches' | 'guess_gm' | 'openings' | 'traps' | 'studies' | 'endgames';
      analyzeSection?: 'overview' | 'blunders' | 'scouting' | 'review' | 'batch' | 'board' | 'editor';
      variantsSubTab?: 'catalog' | 'custom';
      courseBookId?: string;
    }
  | { type: 'daily_puzzle' }
  | { type: 'settings'; tab: 'customization' | 'gameplay' | 'sync' }
  | { type: 'shortcuts' };

export interface HelpTopic {
  id: string;
  title: string;
  section: string;
  summary: string;
  steps: string[];
  keywords: string[];
  action?: {
    label: string;
    target: SearchActionTarget;
  };
}

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'help-keyboard-shortcuts',
    title: 'Keyboard Shortcuts for Navigation & Gameplay',
    section: 'Controls & Shortcuts',
    summary: 'Switch tabs with 1–6, open search with /, flip boards with F, request hints with H, undo with U, and open this guide anytime with ?.',
    steps: [
      'Press ? anywhere outside text inputs to open the searchable Keyboard Shortcuts modal.',
      'Navigation: Use 1–6 to switch tabs (6 opens Courses), / or Ctrl/Cmd+K for Global Search, Comma (,) for Settings, and Alt+T for Dark/Light mode.',
      'Play Arena: Press F to flip, H for Hint, U to Undo, P to Pause/Resume clock, N for New Game, and T to focus Type Notation.',
      'Board Control: Enable Keyboard Board Control in Settings or the Shortcuts modal to move pieces using Arrows/WASD + Space/Enter.'
    ],
    keywords: ['keyboard', 'shortcuts', 'hotkeys', 'keybindings', 'keys', 'navigation', 'flip', 'undo', 'hint', 'wasd', '?'],
    action: { label: 'View Keyboard Shortcuts', target: { type: 'shortcuts' } }
  },
  {
    id: 'help-play-modes',
    title: 'Playing Against AI, Coach Mode & Pass-and-Play',
    section: 'Play Arena',
    summary: 'Start standard or variant matches against adaptive bots (100–3600 Elo), live Coach hints, or local 2-player Pass & Play.',
    steps: [
      'Open the Play tab and expand Game Setup if collapsed.',
      'Choose Bullet, Blitz, Rapid, Classical, or Untimed time controls and pick your opponent or AI strength.',
      'Enable Premoves, Notation Input, Board Coordinates (None / Inside / Outside), or Keyboard Control anytime under Settings → Game.'
    ],
    keywords: ['play', 'bot', 'ai', 'elo', 'time control', 'bullet', 'blitz', 'rapid', 'pass and play', 'coach mode', 'opponent', 'coordinates'],
    action: { label: 'Open Play Arena', target: { type: 'tab', tab: 'play' } }
  },
  {
    id: 'help-stockfish-engine',
    title: 'Stockfish 19 WASM vs Variant Engine',
    section: 'Engines & Analysis',
    summary: 'Standard chess, Chess960, Transcendental, Blindfold, and custom start-position variants run on Stockfish 19 WebAssembly.',
    steps: [
      'Stockfish 19 runs inside a background Web Worker so the board stays responsive.',
      'Rule-changing variants (Chaturanga, Crazyhouse, Fog of War, Atomic, Duck Chess, Gladiator, etc.) use the built-in custom variant engine.',
      'Adjust max search depth, board coordinates, or Battery Saver throttling in Settings → Game.'
    ],
    keywords: ['stockfish', 'wasm', 'engine', 'depth', 'analysis', 'battery saver', 'worker', 'eval bar'],
    action: { label: 'Open Analysis Board', target: { type: 'tab', tab: 'analyze', analyzeSection: 'board' } }
  },
  {
    id: 'help-custom-variant-studio',
    title: 'Creating Custom Variants & Fairy Pieces (5×5 to 10×10)',
    section: 'Custom Variant Studio',
    summary: 'Build original chess boards from scratch using fairy pieces like Gaja, Mantri, Chancellor, Archbishop, Cannon, and Amazon.',
    steps: [
      'Go to Play → Variants and switch to Custom Variant Studio.',
      'Resize the grid (5×5 up to 10×10), place White/Black pieces or use Mirror W→B for symmetry.',
      'Toggle special rules such as Atomic Explosions, Bare King, Extinction, Absorption, Knightmare, or Gladiator Shield, then click Test Board or Main Arena.'
    ],
    keywords: ['custom variant', 'studio', 'fairy', 'chaturanga', 'gaja', 'mantri', 'chancellor', 'archbishop', 'amazon', 'gladiator', 'absorption', 'extinction', 'knightmare', 'editor'],
    action: { label: 'Open Variant Studio', target: { type: 'tab', tab: 'play', playSection: 'variants', variantsSubTab: 'custom' } }
  },
  {
    id: 'help-fog-crazyhouse',
    title: 'Fog of War & Crazyhouse Special Rules',
    section: 'Variants Guide',
    summary: 'Fog of War conceals enemy pieces outside your legal vision; Crazyhouse lets you drop captured pieces onto empty squares.',
    steps: [
      'In Fog of War, you see squares occupied or attacked by your pieces (capturing the enemy King ends the match).',
      'In Crazyhouse, captured enemy pieces appear in your reserve tray below the board—click a piece in reserve, then click any highlighted empty square to drop it (pawns cannot drop on ranks 1 or 8).'
    ],
    keywords: ['fog of war', 'crazyhouse', 'drop', 'pocket', 'reserve', 'vision', 'dark chess', 'hidden'],
    action: { label: 'Browse All 36 Variants', target: { type: 'tab', tab: 'play', playSection: 'variants', variantsSubTab: 'catalog' } }
  },
  {
    id: 'help-puzzles-rush',
    title: 'Adaptive Puzzles, Puzzle Rush & Spaced Review',
    section: 'Tactical Training',
    summary: 'Solve 1,000+ verified puzzles with Elo tracking, 3:00/5:00/Survival Rush, and automatic spaced repetition for missed tactics.',
    steps: [
      'Use Adaptive Rated mode to automatically match puzzles near your Puzzle Elo or filter by motif (Forks, Pins, Sacrifices, Mates).',
      'Switch to Puzzle Rush for 3:00 Blitz, 5:00 Endurance, or Survival speed runs (3 strikes ends the run).',
      'Missed tactics join your Spaced Review deck—solve them cleanly without hints to graduate them out.'
    ],
    keywords: ['puzzle', 'puzzles', 'rush', 'survival', 'spaced review', 'tactics', 'hint', 'daily challenge', 'lichess'],
    action: { label: 'Open Puzzles', target: { type: 'tab', tab: 'puzzles', puzzlesSection: 'tactics' } }
  },
  {
    id: 'help-daily-puzzle-streak',
    title: 'Daily Puzzle Challenge & Daily Streak',
    section: 'Tactical Training',
    summary: 'Solve at least one puzzle per day (Daily Challenge, Adaptive, Rush, or Spaced Review) to extend your Daily Puzzle Streak.',
    steps: [
      'Check the Daily Puzzle Streak card and 7-day activity calendar on the Analyze Overview.',
      'Click Solve Daily Puzzle on the Overview or Daily Challenge inside Puzzles to load today’s featured puzzle.',
      'Your streak extends automatically whenever you solve any puzzle on a new local calendar day.'
    ],
    keywords: ['daily', 'daily puzzle', 'streak', 'daily streak', 'calendar', 'consecutive', 'spotlight'],
    action: { label: 'Solve Daily Puzzle', target: { type: 'daily_puzzle' } }
  },
  {
    id: 'help-coordinate-vision',
    title: 'Coordinate, Knight Path & Blindfold Vision Hub',
    section: 'Puzzles Hub',
    summary: 'Drill instant square identification, mental square colors, knight hops, and blindfold tactics.',
    steps: [
      'Open Puzzles → Vision & Blindfold to launch the visualization suite.',
      'Choose 30s Coordinate Sprint, Square Color Quiz, Knight Path, or Blindfold Tactics.',
      'Train board sight with White, Black, or Auto-Flip board perspectives.'
    ],
    keywords: ['vision', 'coordinate', 'coordinates', 'squares', 'drill', 'speed', 'blindfold', 'knight path'],
    action: { label: 'Open Vision & Blindfold', target: { type: 'tab', tab: 'puzzles', puzzlesSection: 'vision' } }
  },
  {
    id: 'help-piece-odds',
    title: 'Custom Handicap Boards & Rematch Color Swap',
    section: 'Play Hub',
    summary: 'Design custom handicap setups in the Custom Variant Studio / Board Editor and rematch bots with swapped White/Black colors.',
    steps: [
      'Open Play → Variants to customize pieces on the board and launch directly into the Play Arena.',
      'You can also load any custom FEN setup from Analyze → Position Editor.',
      'After any match against a bot or Coach, click Swap Colors in the result dialog for an immediate reversed-color rematch.'
    ],
    keywords: ['odds', 'handicap', 'custom board', 'board editor', 'swap colors', 'rematch', 'fen'],
    action: { label: 'Open Variant Studio', target: { type: 'tab', tab: 'play', playSection: 'variants', variantsSubTab: 'custom' } }
  },
  {
    id: 'help-openings-endgames',
    title: 'Openings, Traps, Studies & Tablebase Endgames',
    section: 'Learn Hub',
    summary: 'Drill main-line openings, study annotated chapters with Quiz mode, and master endgames with Syzygy 7-piece tablebases.',
    steps: [
      'Open Learn → Openings or Traps to drill lines from memory and earn stars.',
      'Open Learn → Studies to browse annotated GM chapters or build your own private study.',
      'Open Learn → Endgames for Lucena, Philidor, and live 7-piece Syzygy Tablebase probing.'
    ],
    keywords: ['training', 'opening', 'repertoire', 'endgame', 'drills', 'lucena', 'philidor', 'studies', 'tablebase', 'traps'],
    action: { label: 'Open Learn Hub', target: { type: 'tab', tab: 'learn', learnSection: 'openings' } }
  },
  {
    id: 'help-board-editor-explorer',
    title: 'Position Editor, Masters Explorer & Zen Mode',
    section: 'Analyze Hub',
    summary: 'Build custom FEN positions visually, inspect Masters & Lichess Opening Explorer bars, or press Z in Play Arena for Zen Mode.',
    steps: [
      'Open Analyze → Position Editor to arrange White/Black pieces, configure turn & castling rights, or load presets.',
      'Click Analyze Position to send your setup to the Analysis Board, or Play vs Engine to spar immediately.',
      'Inside Analyze → Analysis Board, toggle Book, Masters, or Lichess Live to view Opening Explorer W/D/B win-rate bars.'
    ],
    keywords: ['board editor', 'position editor', 'setup', 'opening explorer', 'win rate', 'zen mode', 'focus mode', 'fen', 'masters'],
    action: { label: 'Open Position Editor', target: { type: 'tab', tab: 'analyze', analyzeSection: 'editor' } }
  },
  {
    id: 'help-pgn-review',
    title: '360 Scouting, Batch PGN Analyzer & Game Review',
    section: 'Analyze Hub',
    summary: 'Audit 6 Aimchess performance pillars, run Chessis multi-game batch PGN scans, and inspect single-game Stockfish move accuracy.',
    steps: [
      'Open Analyze → 360 Scouting to benchmark your 6 pillars and replay your exact mistakes in Weakness Workouts.',
      'Open Analyze → Batch PGN to scan multiple saved or imported games for opening slips and blunder motifs.',
      'Open Analyze → Game Review to step through centipawn evaluations and coaching explanations.'
    ],
    keywords: ['import', 'pgn', 'review', 'accuracy', 'blunder', 'mistake', 'brilliant', 'archive', 'scouting', '360', 'batch', 'aimchess', 'chessis'],
    action: { label: 'Open 360 Scouting', target: { type: 'tab', tab: 'analyze', analyzeSection: 'scouting' } }
  },
  {
    id: 'help-ai-coach',
    title: '5 Specialized Coaches & Position Decoder',
    section: 'Learn Hub',
    summary: 'Choose Mateo, Helena, Kenji, Soraya, or Clara for tailored live sparring, phase scouting, and Position Decoder analysis.',
    steps: [
      'Open Learn → 5 Coaches to pick your training specialist across Tactics, Strategy, Openings, Endgames, or Friendly Mentor.',
      'Challenge your selected coach to a live Adaptive Match or inspect top 3 candidate lines in Position Decoder.'
    ],
    keywords: ['coach', 'mateo', 'helena', 'kenji', 'soraya', 'clara', 'gemini', 'decoder', 'phase accuracy', 'scouting', 'offline coach', 'training goal'],
    action: { label: 'Open 5 Coaches', target: { type: 'tab', tab: 'learn', learnSection: 'coaches' } }
  },
  {
    id: 'help-e2ee-sync',
    title: 'End-to-End Encrypted (E2EE) Cloud Sync & Vault Backup',
    section: 'Sync & Privacy',
    summary: 'Encrypt your profile, ratings, and match history locally with AES-GCM 256 before syncing to the vault or exporting a .gmchess file.',
    steps: [
      'Open Settings → Profile, App & Sync and enter a private passphrase (6+ characters) plus your Vault ID.',
      'Click Push Encrypted Backup to upload AES-GCM ciphertext protected by a SHA-256 vault token.',
      'Use Export Vault / Import Vault anytime to save or restore a portable .gmchess backup file.'
    ],
    keywords: ['sync', 'e2ee', 'encryption', 'vault', 'passphrase', 'backup', 'export', 'import', 'gmchess', 'privacy', 'reset'],
    action: { label: 'Open Sync Settings', target: { type: 'settings', tab: 'sync' } }
  },
  {
    id: 'help-pwa-offline',
    title: 'Installing as an Offline Desktop or Mobile App (PWA)',
    section: 'Offline & PWA',
    summary: 'Install Grandmaster Studio as a standalone Progressive Web App with cached Stockfish WASM, variants, and 1,000+ puzzles.',
    steps: [
      'On Chrome/Edge/Android, click the Install App button in the header or inside Settings → Profile, App & Sync.',
      'On iPhone/iPad Safari, tap Share → Add to Home Screen.',
      'Once installed, you can play AI bots, solve puzzles, and review saved matches offline.'
    ],
    keywords: ['pwa', 'install', 'offline', 'standalone', 'app', 'mobile', 'ios', 'safari', 'service worker'],
    action: { label: 'Open App & Sync Settings', target: { type: 'settings', tab: 'sync' } }
  },
  {
    id: 'help-courses-library',
    title: 'Courses: 45 Classic Chess Books (Learn, Practice, Implement)',
    section: 'Courses Library',
    summary: 'Study 45 classic chess books step by step, lock variations with SM-2 spaced repetition, and spar the positions live against AI.',
    steps: [
      'Open the Courses tab (shortcut 6) to browse 45 classics across Openings, Tactics, Strategy, Endgames, and Classics.',
      'Use Learn mode for annotated moves, Practice mode for Chessable-style MoveTrainer SM-2 drills, and Implement mode to play out the setup live.',
      'Filter by Due Reviews anytime to drill overdue chapters.'
    ],
    keywords: ['courses', 'books', 'chessable', 'chess king', 'spaced repetition', 'sm-2', 'learn', 'practice', 'implement', 'my system', 'dvoretsky', 'silman'],
    action: { label: 'Open Courses Library', target: { type: 'tab', tab: 'courses' } }
  },
  {
    id: 'help-themes-controls',
    title: 'Board Themes, Coordinates & Premove Controls',
    section: 'Customization & Controls',
    summary: 'Switch across 30+ boards, 10 themes, Basic frameless sets, None/Inside/Outside board coordinates, and input preferences.',
    steps: [
      'Choose Carbon Volt or any of the 10 Dark & Light themes and Basic boards in Settings → Customization.',
      'Set Board Coordinates to None, Inside, or Outside inside Settings → Game.',
      'Use Alt+T anytime to flip between Dark and Light mode.'
    ],
    keywords: ['theme', 'dark mode', 'light mode', 'board', 'piece', 'premove', 'sound', 'sound pack', 'impact', 'notation', 'customization', 'coordinates', 'outside', 'inside', 'none'],
    action: { label: 'Open Game Settings', target: { type: 'settings', tab: 'gameplay' } }
  },
  {
    id: 'help-guess-gm',
    title: 'Guess the Move: Replay 12 Legendary Grandmaster Games',
    section: 'Learn Hub',
    summary: 'Step into 12 famous games by Morphy, Kasparov, Fischer, Capablanca, Karpov, Botvinnik, Najdorf, Rubinstein, and Anderssen.',
    steps: [
      'Open Learn → Guess GM and choose one of the 12 legendary master games.',
      'Toggle White or Black and enable Skip Opening to jump right into the critical middlegame.',
      'Earn accuracy points, streak bonuses, and read historical move notes as you play.'
    ],
    keywords: ['guess the move', 'guess gm', 'master games', 'morphy', 'kasparov', 'fischer', 'capablanca', 'karpov', 'botvinnik', 'rubinstein', 'najdorf', 'opera game', 'immortal game'],
    action: { label: 'Open Guess GM', target: { type: 'tab', tab: 'learn', learnSection: 'guess_gm' } }
  },
  {
    id: 'help-puzzle-battle',
    title: 'Puzzle Battle: Head-to-Head Speed Race vs AI Bot',
    section: 'Puzzles Hub',
    summary: 'Race against a Club, Tactician, or Master bot in a 90s Blitz or 3m Standard tactical showdown (3 strikes out).',
    steps: [
      'Open Puzzles → Puzzle Battle, pick your match clock and rival bot rating.',
      'Solve escalating puzzles faster than your rival while staying under 3 strikes.',
      'Track your lifetime win/loss record and personal best score.'
    ],
    keywords: ['puzzle battle', 'speed race', 'rival', 'bot race', 'blitz tactics', 'vs bot'],
    action: { label: 'Open Puzzle Battle', target: { type: 'tab', tab: 'puzzles', puzzlesSection: 'battle' } }
  },
  {
    id: 'help-blunder-buster',
    title: 'Blunder Buster: Fix Mistakes From Your Own Games',
    section: 'Analyze Hub',
    summary: 'Replay exact positions where you blundered or missed a win in past games and find the engine’s best response on the board.',
    steps: [
      'Open Analyze → Blunder Buster to drill mistakes extracted from your reviewed games (or starter club drills).',
      'Play the saving or winning move on the board instead of the mistake shown in the prompt.',
      'Filter by Pending, Blunders, or Missed Wins to clear every oversight.'
    ],
    keywords: ['blunder buster', 'mistakes', 'missed win', 'fix blunders', 'drill mistakes', 'my games'],
    action: { label: 'Open Blunder Buster', target: { type: 'tab', tab: 'analyze', analyzeSection: 'blunders' } }
  },
  {
    id: 'help-custom-repertoire',
    title: 'Custom Opening Repertoire Builder & Drill Mode',
    section: 'Learn Hub',
    summary: 'Build, save, and drill your own custom opening lines by clicking moves on the board or pasting PGN/SAN text.',
    steps: [
      'Open Learn → Openings and click New Custom Line.',
      'Play moves directly on the setup board or paste PGN/SAN moves and click Load Moves.',
      'Save the line to My Personal Repertoire to drill it from memory and earn mastery stars.'
    ],
    keywords: ['repertoire', 'custom opening', 'pgn import', 'opening builder', 'my openings', 'drill line'],
    action: { label: 'Open Opening Trainer', target: { type: 'tab', tab: 'learn', learnSection: 'openings' } }
  },
  {
    id: 'help-woodpecker-streak',
    title: 'Woodpecker Method (7 Cycles) & Sudden-Death Puzzle Streak',
    section: 'Tactical Training',
    summary: 'Re-drill fixed tactical decks across 7 cycles to cut solve times in half, or test sudden-death accuracy in Puzzle Streak.',
    steps: [
      'Open Puzzles → Tactics & Rush and pick Woodpecker to run a fixed 30, 50, or 80 puzzle deck across Cycles 1 through 7.',
      'Compare your stopwatch time and accuracy against previous cycles to lock pattern recognition into muscle memory.',
      'Switch to Streak for Lichess-style sudden-death tactics starting around 600 Elo and climbing +45 Elo per solve.'
    ],
    keywords: ['woodpecker', 'cycles', 'puzzle streak', 'sudden death', 'pattern recognition', 'tactics', 'stopwatch', 'deck'],
    action: { label: 'Open Woodpecker & Streak', target: { type: 'tab', tab: 'puzzles', puzzlesSection: 'tactics' } }
  },
  {
    id: 'help-noctie-live-sparring',
    title: 'Noctie-Style Live Sparring Mode (Instant Grades & Mistake Retry)',
    section: 'Play Arena',
    summary: 'Enable Sparring in Play Arena to get instant per-move quality grades, varied human opening replies, and pause-to-retry on mistakes.',
    steps: [
      'Open the Play tab against any AI bot in Standard chess and click Sparring in the top toolbar.',
      'Your bot varies its opening book replies naturally rather than repeating one rigid engine line.',
      'Whenever you slip into a mistake or blunder, the bot pauses and lets you Try Better Move, Show Best, or Play On.'
    ],
    keywords: ['sparring', 'live sparring', 'noctie', 'retry', 'mistake interception', 'move grade', 'opening variety'],
    action: { label: 'Open Live Sparring', target: { type: 'tab', tab: 'play' } }
  },
  {
    id: 'help-endgame-passport',
    title: 'Checkmate & Endgame Mastery Passport (20 Tiered Drills)',
    section: 'Learn Hub',
    summary: 'Track mastery across Foundations, Technical Endings, and Master Conversions—including Lucena, Philidor, Vancura, and K+B+N mate.',
    steps: [
      'Open Learn → Endgames to inspect your Endgame Passport progress across all 3 difficulty tiers.',
      'Click any tier bar to filter drills or press Train next to Next unmastered to launch the next challenge.',
      'Toggle Syzygy Tablebase anytime inside a 7-piece or smaller position to compare optimal DTZ/DTM moves.'
    ],
    keywords: ['passport', 'endgame passport', 'checkmate', 'vancura', 'lucena', 'philidor', 'bishop knight mate', 'saavedra', 'tiers'],
    action: { label: 'Open Endgame Passport', target: { type: 'tab', tab: 'learn', learnSection: 'endgames' } }
  },
  {
    id: 'help-explorer-save-repertoire',
    title: 'Opening Explorer Tree Filters & Save Line to Repertoire',
    section: 'Analyze Hub',
    summary: 'Filter Lichess community win rates by speed and rating band, inspect 150+ ECO lines, and save explored lines straight to Opening Trainer.',
    steps: [
      'Open Analyze → Analysis Board and play moves from the starting position.',
      'Switch between Book, Masters, and Lichess tabs, and refine speed (All / Blitz / Rapid+) or rating (1400–1800 / 1800–2200 / 2200+).',
      'Choose Drill as White or Black and click Save Line to Repertoire to add the sequence directly to your Opening Trainer.'
    ],
    keywords: ['explorer', 'save line', 'save to repertoire', 'win rate', 'rating band', 'speed filter', 'lichess explorer', 'eco'],
    action: { label: 'Open Opening Explorer', target: { type: 'tab', tab: 'analyze', analyzeSection: 'board' } }
  }
];

export type GlobalSearchResult =
  | {
      id: string;
      kind: 'game';
      title: string;
      subtitle: string;
      meta: string;
      score: number;
      game: GameHistoryItem;
    }
  | {
      id: string;
      kind: 'variant';
      title: string;
      subtitle: string;
      meta: string;
      score: number;
      variantId: VariantId;
    }
  | {
      id: string;
      kind: 'custom_variant';
      title: string;
      subtitle: string;
      meta: string;
      score: number;
      customVariant: CustomVariantConfig;
    }
  | {
      id: string;
      kind: 'help';
      title: string;
      subtitle: string;
      meta: string;
      score: number;
      helpTopic: HelpTopic;
    };

function scoreTextMatch(queryTokens: string[], primary: string, secondary: string[]): number {
  if (queryTokens.length === 0) return 1;
  const primaryLower = primary.toLowerCase();
  const secondaryText = secondary.join(' ').toLowerCase();
  let total = 0;

  for (const token of queryTokens) {
    if (primaryLower === token) {
      total += 120;
    } else if (primaryLower.startsWith(token)) {
      total += 90;
    } else if (primaryLower.includes(token)) {
      total += 65;
    } else if (secondaryText.includes(token)) {
      total += 30;
    } else {
      return 0;
    }
  }
  return total;
}

export function searchGlobalCatalog(
  rawQuery: string,
  options: {
    matches: GameHistoryItem[];
    customVariants?: CustomVariantConfig[];
    category?: SearchCategory;
    limit?: number;
  }
): GlobalSearchResult[] {
  const { matches, customVariants = [], category = 'all', limit = 18 } = options;
  const trimmed = rawQuery.trim().toLowerCase();
  const tokens = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];

  const results: GlobalSearchResult[] = [];

  // Default suggestions when search box is opened empty
  if (tokens.length === 0) {
    if (category === 'all' || category === 'game') {
      for (const g of matches.slice(0, category === 'game' ? 8 : 3)) {
        const variantName = getVariantDisplayName(g.variant);
        results.push({
          id: `game:${g.id}`,
          kind: 'game',
          title: `vs ${g.opponentName}`,
          subtitle: `${g.result} · ${variantName} · ${g.timeControl}`,
          meta: `${g.date} · ${g.movesCount} ply`,
          score: 10,
          game: g
        });
      }
    }

    if (category === 'all' || category === 'variant') {
      const featuredIds: VariantId[] = ['standard', 'chaturanga', 'crazyhouse', 'fog_of_war', 'chess960', 'duck_chess'];
      const list = category === 'variant' ? CHESS_VARIANTS.slice(0, 10) : CHESS_VARIANTS.filter(v => featuredIds.includes(v.id));
      for (const v of list) {
        results.push({
          id: `variant:${v.id}`,
          kind: 'variant',
          title: v.name,
          subtitle: v.tagline,
          meta: v.category,
          score: 9,
          variantId: v.id
        });
      }
    }

    if (category === 'all' || category === 'help') {
      const list = category === 'help' ? HELP_TOPICS.slice(0, 10) : HELP_TOPICS.slice(0, 4);
      for (const h of list) {
        results.push({
          id: `help:${h.id}`,
          kind: 'help',
          title: h.title,
          subtitle: h.summary,
          meta: h.section,
          score: 8,
          helpTopic: h
        });
      }
    }

    return results.slice(0, limit);
  }

  // 1. Games in archive
  if (category === 'all' || category === 'game') {
    for (const g of matches) {
      const variantName = getVariantDisplayName(g.variant);
      const title = `vs ${g.opponentName}`;
      const score = scoreTextMatch(tokens, title, [
        variantName,
        g.variant,
        g.result,
        g.reason,
        g.timeControl,
        g.date,
        g.pgn.slice(0, 260),
        g.playerColor === 'w' ? 'white' : 'black'
      ]);
      if (score > 0) {
        results.push({
          id: `game:${g.id}`,
          kind: 'game',
          title,
          subtitle: `${g.result} · ${variantName} · ${g.timeControl}`,
          meta: `${g.date} · ${g.movesCount} ply`,
          score,
          game: g
        });
      }
    }
  }

  // 2. Built-in 36 Variants + Saved Custom Variants
  if (category === 'all' || category === 'variant') {
    for (const v of CHESS_VARIANTS) {
      const score = scoreTextMatch(tokens, v.name, [
        v.id,
        v.tagline,
        v.category,
        v.description,
        ...v.specialRules
      ]);
      if (score > 0) {
        results.push({
          id: `variant:${v.id}`,
          kind: 'variant',
          title: v.name,
          subtitle: v.tagline,
          meta: v.category,
          score,
          variantId: v.id
        });
      }
    }

    const seenCustomIds = new Set<string>();
    for (const cv of [...customVariants, ...DEFAULT_CUSTOM_PRESETS]) {
      if (seenCustomIds.has(cv.id)) continue;
      seenCustomIds.add(cv.id);
      const score = scoreTextMatch(tokens, cv.name, [
        cv.tagline,
        cv.description,
        `${cv.boardWidth}x${cv.boardHeight}`,
        'custom variant'
      ]);
      if (score > 0) {
        results.push({
          id: `custom:${cv.id}`,
          kind: 'custom_variant',
          title: cv.name,
          subtitle: cv.tagline,
          meta: `Custom · ${cv.boardWidth}×${cv.boardHeight}`,
          score: score - 2,
          customVariant: cv
        });
      }
    }
  }

  // 3. Help Topics + Opening Repertoire + Endgame Drills (searchable as Help & Guides)
  if (category === 'all' || category === 'help') {
    for (const h of HELP_TOPICS) {
      const score = scoreTextMatch(tokens, h.title, [h.section, h.summary, ...h.keywords, ...h.steps]);
      if (score > 0) {
        results.push({
          id: `help:${h.id}`,
          kind: 'help',
          title: h.title,
          subtitle: h.summary,
          meta: h.section,
          score,
          helpTopic: h
        });
      }
    }

    for (const line of OPENING_REPERTOIRE) {
      const score = scoreTextMatch(tokens, line.name, [line.eco, line.summary, ...line.ideas, 'opening', 'repertoire']);
      if (score > 0) {
        results.push({
          id: `help:opening:${line.id}`,
          kind: 'help',
          title: `${line.name} (${line.eco})`,
          subtitle: line.summary,
          meta: 'Opening Trainer',
          score: score - 5,
          helpTopic: {
            id: `opening-${line.id}`,
            title: `${line.name} (${line.eco})`,
            section: 'Opening Repertoire',
            summary: line.summary,
            steps: line.ideas,
            keywords: [line.eco, 'opening'],
            action: { label: 'Practice in Opening Trainer', target: { type: 'tab', tab: 'learn', learnSection: 'openings' } }
          }
        });
      }
    }

    for (const drill of ENDGAME_DRILLS) {
      const score = scoreTextMatch(tokens, drill.name, [drill.difficulty, drill.summary, ...drill.tips, 'endgame', 'drill']);
      if (score > 0) {
        results.push({
          id: `help:endgame:${drill.id}`,
          kind: 'help',
          title: drill.name,
          subtitle: drill.summary,
          meta: `Endgame Drill · ${drill.difficulty}`,
          score: score - 5,
          helpTopic: {
            id: `endgame-${drill.id}`,
            title: drill.name,
            section: 'Endgame Drills',
            summary: drill.summary,
            steps: drill.tips,
            keywords: ['endgame', drill.difficulty],
            action: { label: 'Open Endgame Drills', target: { type: 'tab', tab: 'learn', learnSection: 'endgames' } }
          }
        });
      }
    }

    for (const book of COURSE_LIBRARY) {
      const score = scoreTextMatch(tokens, book.title, [
        book.author,
        book.category,
        book.level,
        book.tagline,
        'course',
        'book',
        ...book.chapters.map(c => c.title)
      ]);
      if (score > 0) {
        results.push({
          id: `help:course:${book.id}`,
          kind: 'help',
          title: `${book.title} — ${book.author}`,
          subtitle: book.tagline,
          meta: `Course · ${book.category}`,
          score: score - 3,
          helpTopic: {
            id: `course-${book.id}`,
            title: `${book.title} (${book.year})`,
            section: `Course Book · ${book.category}`,
            summary: `${book.author} · ${book.tagline}`,
            steps: book.chapters.map(c => `${c.title}: ${c.takeaway}`),
            keywords: [book.category, book.author, 'course'],
            action: {
              label: `Open ${book.title}`,
              target: { type: 'tab', tab: 'courses', courseBookId: book.id }
            }
          }
        });
      }
    }
  }

  results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  return results.slice(0, limit);
}

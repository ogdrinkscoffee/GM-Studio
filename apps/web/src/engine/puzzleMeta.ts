import { Puzzle } from '../types/chess';

export interface Glicko2State {
  rating: number;
  rd: number;
  volatility: number;
  gamesPlayed?: number;
  updatedAt?: string;
}

export const PUZZLE_GLICKO2_STORAGE_KEY = 'gm_puzzle_glicko2';
export const DAILY_PUZZLE_CACHE_KEY = 'gm_daily_puzzle_cache_v1';

export const DEFAULT_DAILY_PUZZLE: Puzzle = {
  id: 'daily-seed-default',
  fen: '6k1/5ppp/8/8/8/8/4QPPP/6K1 w - - 0 1',
  moves: ['e2e8'],
  rating: 1200,
  theme: 'Daily Challenge · Back Rank Mate',
  category: 'Mate & Back Rank',
  description: 'White to move — find the forcing tactical finish.',
  playerColor: 'w'
};

export function clampPuzzleRating(r: number): number {
  return Math.max(600, Math.min(2850, Math.round(r)));
}

export function getTodayLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function readCachedDailyPuzzleFromStorage(
  dateKey: string = getTodayLocalDateKey()
): Puzzle | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(DAILY_PUZZLE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { dateKey?: string; puzzle?: Puzzle };
    if (parsed?.dateKey === dateKey && parsed.puzzle?.fen && Array.isArray(parsed.puzzle.moves)) {
      return parsed.puzzle;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

const PUZZLE_THEME_LABELS: Record<string, string> = {
  veryLong: 'Deep Calculation Line',
  long: 'Multi-Move Tactic',
  short: 'Sharp Tactical Shot',
  oneMove: 'Mate in One',
  backRankMate: 'Back Rank Mate',
  smotheredMate: 'Smothered Mate',
  arabianMate: 'Arabian Mate',
  anastasiaMate: "Anastasia's Mate",
  discoveredAttack: 'Discovered Attack',
  doubleCheck: 'Double Check',
  deflection: 'Deflection Tactic',
  attraction: 'Decoy & Attraction',
  clearance: 'Clearance Sacrifice',
  interference: 'Interference Tactic',
  intermezzo: 'In-Between Move',
  quietMove: 'Quiet Winning Move',
  xRayAttack: 'X-Ray Attack',
  zugzwang: 'Zugzwang Endgame',
  hangingPiece: 'Hanging Piece',
  trappedPiece: 'Trapped Piece',
  exposedKing: 'Exposed King Attack',
  kingsideAttack: 'Kingside Attack',
  queensideAttack: 'Queenside Attack',
  endgame: 'Endgame Technique',
  middlegame: 'Middlegame Tactic',
  crushing: 'Crushing Advantage',
  advantage: 'Winning Advantage',
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  mateIn3: 'Mate in 3',
  mateIn4: 'Mate in 4',
  fork: 'Knight / Double Fork',
  pin: 'Tactical Pin',
  skewer: 'Skewer Tactic',
  sacrifice: 'Tactical Sacrifice',
  promotion: 'Pawn Promotion'
};

export function formatPuzzleThemeLabel(rawTheme: string): string {
  const cleaned = rawTheme.replace(/^Daily Challenge · /, '').trim();
  if (!cleaned) return 'Daily Tactic';
  if (PUZZLE_THEME_LABELS[cleaned]) return PUZZLE_THEME_LABELS[cleaned];
  if (cleaned.includes(' ')) return cleaned;
  return cleaned
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d+)/g, '$1 $2')
    .replace(/^./, c => c.toUpperCase());
}

export function loadPuzzleGlicko2State(
  initialRating: number = 1500,
  profileRd?: number,
  profileVolatility?: number
): Glicko2State {
  const clampRd = (rd: number) => Math.max(45, Math.min(350, rd));
  const clampVol = (vol: number) => Math.max(0.01, Math.min(0.12, vol));
  try {
    const raw =
      typeof localStorage !== 'undefined' ? localStorage.getItem(PUZZLE_GLICKO2_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.rating === 'number' && Number.isFinite(parsed.rating)) {
        const rd =
          typeof profileRd === 'number' && Number.isFinite(profileRd)
            ? clampRd(profileRd)
            : typeof parsed.rd === 'number' && Number.isFinite(parsed.rd)
            ? clampRd(parsed.rd)
            : 350;
        const volatility =
          typeof profileVolatility === 'number' && Number.isFinite(profileVolatility)
            ? clampVol(profileVolatility)
            : typeof parsed.volatility === 'number' && Number.isFinite(parsed.volatility)
            ? clampVol(parsed.volatility)
            : 0.06;
        return {
          rating: clampPuzzleRating(initialRating || parsed.rating),
          rd,
          volatility,
          gamesPlayed: typeof parsed.gamesPlayed === 'number' ? parsed.gamesPlayed : 0,
          updatedAt: parsed.updatedAt ?? new Date().toISOString()
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    rating: clampPuzzleRating(initialRating),
    rd: typeof profileRd === 'number' && Number.isFinite(profileRd) ? clampRd(profileRd) : 350,
    volatility:
      typeof profileVolatility === 'number' && Number.isFinite(profileVolatility)
        ? clampVol(profileVolatility)
        : 0.06,
    gamesPlayed: 0,
    updatedAt: new Date().toISOString()
  };
}

export function savePuzzleGlicko2State(state: Glicko2State): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PUZZLE_GLICKO2_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage quota errors
  }
}

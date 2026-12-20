import { parsePgn, ParsedPgn } from './pgnImport';
import { readErrorFromResponse } from '../utils/problemDetails';

export type OnlinePlatform = 'chesscom' | 'lichess';

export interface OnlineGame {
  /** Raw PGN from the platform. */
  pgn: string;
  url?: string;
  /** Parsed headers/moves, or null when the PGN is not standard chess. */
  parsed: ParsedPgn | null;
  parseError?: string;
}

export interface FetchOnlineGamesResult {
  platform: OnlinePlatform;
  games: OnlineGame[];
}

const PLATFORM_LABEL: Record<OnlinePlatform, string> = {
  chesscom: 'Chess.com',
  lichess: 'Lichess'
};

export function platformLabel(platform: OnlinePlatform): string {
  return PLATFORM_LABEL[platform];
}

/**
 * Fetch the player's most recent games through the app's server proxy
 * (`/api/online-games/:platform`), so the browser never hits platform CORS rules.
 */
export async function fetchOnlineGames(
  platform: OnlinePlatform,
  username: string,
  max = 10
): Promise<FetchOnlineGamesResult> {
  const user = username.trim();
  if (!user) throw new Error('Enter a username first.');

  const res = await fetch(
    `/api/online-games/${platform}?user=${encodeURIComponent(user)}&max=${Math.max(1, Math.min(20, max))}`
  );
  if (!res.ok) {
    const errMessage = await readErrorFromResponse(
      res,
      `Could not load ${PLATFORM_LABEL[platform]} games (HTTP ${res.status}).`
    );
    throw new Error(errMessage);
  }
  const data = (await res.json().catch(() => ({}))) as {
    games?: { pgn?: string; url?: string }[];
  };

  const games: OnlineGame[] = (data.games ?? [])
    .filter(g => typeof g.pgn === 'string' && g.pgn.trim().length > 0)
    .map(g => {
      const parsed = parsePgn(g.pgn as string);
      return parsed.ok
        ? { pgn: g.pgn as string, url: g.url, parsed: parsed.game }
        : { pgn: g.pgn as string, url: g.url, parsed: null, parseError: parsed.error };
    });

  if (games.length === 0) {
    throw new Error(`No recent ${PLATFORM_LABEL[platform]} games found for “${user}”.`);
  }

  return { platform, games };
}

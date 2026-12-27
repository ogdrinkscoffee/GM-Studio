import React, { useEffect, useMemo, useState } from 'react';
import { Award, Clock, Flame, Play, RotateCcw, Swords, Trophy, Zap } from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { AI_BOT_PROFILES, BotProfile } from '../engine/chessEngine';
import { QuickPlayRequest } from './AppViewProps';

type TournamentFormat = 'arena' | 'swiss';

export interface TournamentStanding {
  id: string;
  name: string;
  elo: number;
  isUser: boolean;
  botProfile?: BotProfile;
  score: number;
  streak: number;
  buchholz: number;
  gamesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
}

export interface TournamentMatchLaunch {
  tournamentId: string;
  format: TournamentFormat;
  berserk: boolean;
  opponentBotId: string;
  presetId: string;
}

interface TournamentViewProps {
  username: string;
  userRapidElo: number;
  lastFinishedTournamentResult?: {
    tournamentId: string;
    outcome: 'win' | 'draw' | 'loss';
    berserk: boolean;
    opponentBotId: string;
    key: number;
  } | null;
  onStartRoundMatch: (req: Omit<QuickPlayRequest, 'key'> & { botId?: string; tournamentLaunch?: TournamentMatchLaunch }) => void;
}

function buildField(username: string, userElo: number): TournamentStanding[] {
  const candidates = AI_BOT_PROFILES
    .filter(b => b.elo >= Math.max(400, userElo - 350) && b.elo <= userElo + 350)
    .slice(0, 7);

  const pool = candidates.length >= 5 ? candidates : AI_BOT_PROFILES.slice(2, 9);

  const standings: TournamentStanding[] = [
    {
      id: 'player-self',
      name: username,
      elo: userElo,
      isUser: true,
      score: 0,
      streak: 0,
      buchholz: 0,
      gamesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0
    },
    ...pool.map(b => ({
      id: b.id,
      name: b.name,
      elo: b.elo,
      isUser: false,
      botProfile: b,
      score: 0,
      streak: 0,
      buchholz: 0,
      gamesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0
    }))
  ];

  return standings;
}

export function eloWinProbability(eloA: number, eloB: number): number {
  return 1 / (1 + Math.pow(10, (eloB - eloA) / 400));
}

export function resolveEloBotPairingOutcome(
  eloA: number,
  eloB: number,
  roll: number = Math.random()
): 'a_win' | 'draw' | 'b_win' {
  const expectedA = eloWinProbability(eloA, eloB);
  const drawProb = Math.max(0.08, 0.28 - Math.abs(eloA - eloB) / 1500);
  const winProbA = Math.max(0, expectedA - drawProb * 0.5);
  if (roll < winProbA) return 'a_win';
  if (roll < winProbA + drawProb) return 'draw';
  return 'b_win';
}

/** Arena & Swiss Tournaments: timed Arena sprints with Berserk/streak bonuses & 5-round Swiss pairings. */
export const TournamentView: React.FC<TournamentViewProps> = ({
  username,
  userRapidElo,
  lastFinishedTournamentResult,
  onStartRoundMatch
}) => {
  const { theme } = useAppTheme();
  const viewRef = useSpatialView<HTMLDivElement>();

  const [format, setFormat] = useState<TournamentFormat>('arena');
  const [timePreset, setTimePreset] = useState<'blitz_3_0' | 'blitz_5_0' | 'rapid_10_0'>('blitz_3_0');
  const [berserk, setBerserk] = useState(false);
  const [arenaSecondsLeft, setArenaSecondsLeft] = useState(300);
  const [arenaActive, setArenaActive] = useState(false);
  const [swissRoundsTotal, setSwissRoundsTotal] = useState(5);
  const [swissRound, setSwissRound] = useState(0);

  const [standings, setStandings] = useState<TournamentStanding[]>(() => buildField(username, userRapidElo));
  const [lastHandledKey, setLastHandledKey] = useState<number>(0);

  // Arena live clock countdown
  useEffect(() => {
    if (!arenaActive || format !== 'arena') return;
    const id = window.setInterval(() => {
      setArenaSecondsLeft(prev => {
        if (prev <= 1) {
          setArenaActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [arenaActive, format]);

  // Apply real completed match result back to the active Arena or Swiss table
  useEffect(() => {
    if (!lastFinishedTournamentResult || lastFinishedTournamentResult.key === lastHandledKey) return;
    setLastHandledKey(lastFinishedTournamentResult.key);

    const { outcome, berserk: wasBerserk, opponentBotId } = lastFinishedTournamentResult;

    setStandings(prev => {
      const updatedUserAndOpp = prev.map(entry => {
        if (entry.isUser) {
          const basePts = outcome === 'win' ? 2 : outcome === 'draw' ? 1 : 0;
          const streakBonus = format === 'arena' && outcome === 'win' && entry.streak >= 2 ? 2 : 0;
          const berserkBonus = format === 'arena' && wasBerserk && outcome === 'win' ? 1 : 0;
          const delta = format === 'swiss'
            ? (outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0)
            : basePts + streakBonus + berserkBonus;

          return {
            ...entry,
            score: Number((entry.score + delta).toFixed(1)),
            streak: outcome === 'win' ? entry.streak + 1 : 0,
            gamesPlayed: entry.gamesPlayed + 1,
            wins: outcome === 'win' ? entry.wins + 1 : entry.wins,
            draws: outcome === 'draw' ? entry.draws + 1 : entry.draws,
            losses: outcome === 'loss' ? entry.losses + 1 : entry.losses
          };
        }

        if (entry.id === opponentBotId) {
          const oppWin = outcome === 'loss';
          const oppDraw = outcome === 'draw';
          const oppDelta = format === 'swiss'
            ? (oppWin ? 1 : oppDraw ? 0.5 : 0)
            : (oppWin ? 2 : oppDraw ? 1 : 0);
          return {
            ...entry,
            score: Number((entry.score + oppDelta).toFixed(1)),
            streak: oppWin ? entry.streak + 1 : 0,
            gamesPlayed: entry.gamesPlayed + 1,
            wins: oppWin ? entry.wins + 1 : entry.wins,
            draws: oppDraw ? entry.draws + 1 : entry.draws,
            losses: !oppWin && !oppDraw ? entry.losses + 1 : entry.losses
          };
        }

        return entry;
      });

      // Pair remaining non-user bots by score and resolve via real Elo expected score
      const byId = new Map(updatedUserAndOpp.map(e => [e.id, e]));
      const remaining = updatedUserAndOpp
        .filter(e => !e.isUser && e.id !== opponentBotId)
        .sort((a, b) => b.score - a.score || b.elo - a.elo);

      const pairedWinPoints = format === 'swiss' ? 1 : 2;
      const pairedDrawPoints = format === 'swiss' ? 0.5 : 1;

      for (let i = 0; i + 1 < remaining.length; i += 2) {
        const a = remaining[i];
        const b = remaining[i + 1];
        const pairingResult = resolveEloBotPairingOutcome(a.elo, b.elo);

        const aPts = pairingResult === 'a_win' ? pairedWinPoints : pairingResult === 'draw' ? pairedDrawPoints : 0;
        const bPts = pairingResult === 'b_win' ? pairedWinPoints : pairingResult === 'draw' ? pairedDrawPoints : 0;
        const aStreakBonus = format === 'arena' && pairingResult === 'a_win' && a.streak >= 2 ? 2 : 0;
        const bStreakBonus = format === 'arena' && pairingResult === 'b_win' && b.streak >= 2 ? 2 : 0;

        const nextAScore = Number((a.score + aPts + aStreakBonus).toFixed(1));
        const nextBScore = Number((b.score + bPts + bStreakBonus).toFixed(1));

        byId.set(a.id, {
          ...a,
          score: nextAScore,
          streak: pairingResult === 'a_win' ? a.streak + 1 : 0,
          gamesPlayed: a.gamesPlayed + 1,
          wins: pairingResult === 'a_win' ? a.wins + 1 : a.wins,
          draws: pairingResult === 'draw' ? a.draws + 1 : a.draws,
          losses: pairingResult === 'b_win' ? a.losses + 1 : a.losses,
          buchholz: Number((a.buchholz + nextBScore * 0.25).toFixed(1))
        });
        byId.set(b.id, {
          ...b,
          score: nextBScore,
          streak: pairingResult === 'b_win' ? b.streak + 1 : 0,
          gamesPlayed: b.gamesPlayed + 1,
          wins: pairingResult === 'b_win' ? b.wins + 1 : b.wins,
          draws: pairingResult === 'draw' ? b.draws + 1 : b.draws,
          losses: pairingResult === 'a_win' ? b.losses + 1 : b.losses,
          buchholz: Number((b.buchholz + nextAScore * 0.25).toFixed(1))
        });
      }

      // Odd bot receives a tournament bye (1 draw/bye point in Swiss)
      if (remaining.length % 2 === 1) {
        const byeBot = remaining[remaining.length - 1];
        byId.set(byeBot.id, {
          ...byeBot,
          score: Number((byeBot.score + pairedDrawPoints).toFixed(1)),
          gamesPlayed: byeBot.gamesPlayed + 1,
          draws: byeBot.draws + 1
        });
      }

      return updatedUserAndOpp.map(e => byId.get(e.id) ?? e);
    });

    if (format === 'swiss') {
      setSwissRound(r => Math.min(swissRoundsTotal, r + 1));
    }
  }, [lastFinishedTournamentResult, lastHandledKey, format, swissRoundsTotal]);

  const sortedStandings = useMemo(
    () =>
      [...standings].sort(
        (a, b) => b.score - a.score || b.buchholz - a.buchholz || b.elo - a.elo
      ),
    [standings]
  );

  const userEntry = sortedStandings.find(s => s.isUser) ?? sortedStandings[0];
  const userRank = sortedStandings.findIndex(s => s.isUser) + 1;

  // Next opponent pairing: nearest score rival
  const nextOpponent = useMemo(() => {
    const rivals = sortedStandings.filter(s => !s.isUser);
    return rivals.sort((a, b) => Math.abs(a.score - userEntry.score) - Math.abs(b.score - userEntry.score))[0] ?? rivals[0];
  }, [sortedStandings, userEntry.score]);

  const resetEvent = (nextFormat: TournamentFormat = format) => {
    setFormat(nextFormat);
    setStandings(buildField(username, userRapidElo));
    setArenaSecondsLeft(300);
    setArenaActive(false);
    setSwissRound(0);
  };

  const launchPairing = () => {
    if (!nextOpponent) return;
    if (format === 'arena' && !arenaActive) {
      setArenaActive(true);
    }
    const effectivePreset = format === 'arena' && berserk ? 'bullet_1_0' : timePreset;
    onStartRoundMatch({
      presetId: effectivePreset,
      mode: 'ai',
      variant: 'standard',
      botId: nextOpponent.id,
      tournamentLaunch: {
        tournamentId: `${format}-event`,
        format,
        berserk: format === 'arena' && berserk,
        opponentBotId: nextOpponent.id,
        presetId: effectivePreset
      }
    });
  };

  const mm = String(Math.floor(arenaSecondsLeft / 60)).padStart(2, '0');
  const ss = String(arenaSecondsLeft % 60).padStart(2, '0');
  const swissCompleted = format === 'swiss' && swissRound >= swissRoundsTotal;

  return (
    <div ref={viewRef} className="gm-stage grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Event Controls & Next Pairing Card */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        <div
          className="gm-panel rounded-xl p-5 flex flex-col gap-4"
          style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: theme.accentHex }}>
                <Trophy className="w-4 h-4" />
                <span>Tournaments</span>
              </div>
              <h2 className="font-display text-xl font-extrabold mt-0.5" style={{ color: theme.textPrimary }}>
                {format === 'arena' ? '5-Min Blitz Arena' : `${swissRoundsTotal}-Round Swiss`}
              </h2>
            </div>

            {format === 'arena' ? (
              <div className="text-right font-mono tabular-nums">
                <div className="text-[10px]" style={{ color: theme.textMutedHex }}>Arena Clock</div>
                <div className="text-xl font-black" style={{ color: arenaSecondsLeft <= 30 && arenaActive ? '#f43f5e' : theme.accentHex }}>
                  {mm}:{ss}
                </div>
              </div>
            ) : (
              <div className="text-right font-mono tabular-nums">
                <div className="text-[10px]" style={{ color: theme.textMutedHex }}>Round</div>
                <div className="text-xl font-black" style={{ color: theme.accentHex }}>
                  {swissRound}/{swissRoundsTotal}
                </div>
              </div>
            )}
          </div>

          {/* Format Switch */}
          <div
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border"
            style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
          >
            <button
              type="button"
              onClick={() => resetEvent('arena')}
              className="py-2 rounded-lg text-xs font-bold transition cursor-pointer"
              style={
                format === 'arena'
                  ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                  : { color: theme.textSecondary }
              }
            >
              Arena Sprint
            </button>
            <button
              type="button"
              onClick={() => resetEvent('swiss')}
              className="py-2 rounded-lg text-xs font-bold transition cursor-pointer"
              style={
                format === 'swiss'
                  ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                  : { color: theme.textSecondary }
              }
            >
              Swiss System
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="flex flex-col gap-1">
              <span className="font-semibold" style={{ color: theme.textSecondary }}>Clock</span>
              <select
                value={timePreset}
                onChange={e => setTimePreset(e.target.value as 'blitz_3_0' | 'blitz_5_0' | 'rapid_10_0')}
                className="px-2.5 py-2 rounded-lg border text-xs font-mono"
                style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
              >
                <option value="blitz_3_0">Blitz 3 + 0</option>
                <option value="blitz_5_0">Blitz 5 + 0</option>
                <option value="rapid_10_0">Rapid 10 + 0</option>
              </select>
            </label>

            {format === 'swiss' ? (
              <label className="flex flex-col gap-1">
                <span className="font-semibold" style={{ color: theme.textSecondary }}>Rounds</span>
                <select
                  value={swissRoundsTotal}
                  onChange={e => {
                    setSwissRoundsTotal(Number(e.target.value));
                    setSwissRound(0);
                  }}
                  className="px-2.5 py-2 rounded-lg border text-xs font-mono"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                >
                  <option value={3}>3 Rounds</option>
                  <option value={5}>5 Rounds</option>
                </select>
              </label>
            ) : (
              <div className="flex flex-col gap-1">
                <span className="font-semibold" style={{ color: theme.textSecondary }}>Berserk (+1 pt)</span>
                <button
                  type="button"
                  onClick={() => setBerserk(b => !b)}
                  className="py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={
                    berserk
                      ? { backgroundColor: '#f9731618', borderColor: '#f97316', color: '#f97316' }
                      : { backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textSecondary }
                  }
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>{berserk ? 'Berserk Active' : 'Standard Clock'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Paired Match Box */}
          {nextOpponent && (
            <div
              className="rounded-xl p-3.5 border space-y-3"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: theme.textMutedHex }}>
                  {swissCompleted ? 'Tournament Complete' : 'Next Paired Opponent'}
                </span>
                <span className="font-mono font-bold" style={{ color: theme.accentHex }}>
                  Rank #{userRank} · {userEntry.score} pts
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-display text-sm font-bold" style={{ color: theme.textPrimary }}>
                    {nextOpponent.name}
                  </div>
                  <div className="font-mono text-[11px]" style={{ color: theme.textMutedHex }}>
                    Elo {nextOpponent.elo} · Score {nextOpponent.score}
                  </div>
                </div>
                <Swords className="w-5 h-5" style={{ color: theme.accentHex }} />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={swissCompleted || (format === 'arena' && arenaSecondsLeft === 0)}
                  onClick={launchPairing}
                  className="gm-3d-btn flex-1 py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <Play className="w-4 h-4" />
                  <span>
                    {format === 'swiss'
                      ? `Play Round ${swissRound + 1}`
                      : berserk
                      ? 'Play Berserk Round'
                      : 'Play Next Pairing'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => resetEvent(format)}
                  aria-label="Reset tournament"
                  className="px-3 py-2.5 rounded-xl border text-xs font-bold cursor-pointer"
                  style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Standings Leaderboard */}
      <div
        className="lg:col-span-7 gm-panel rounded-xl p-5 flex flex-col gap-3"
        style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold flex items-center gap-2" style={{ color: theme.textPrimary }}>
            <Award className="w-4 h-4" style={{ color: theme.accentHex }} />
            Live Standings
          </h3>
          <span className="text-[11px] font-mono flex items-center gap-2" style={{ color: theme.textMutedHex }}>
            {format === 'arena' ? (
              <>
                <Zap className="w-3.5 h-3.5 text-orange-400" />
                Win 2 · Streak 2x · Berserk +1
              </>
            ) : (
              <>
                <Clock className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                Sorted by Score · Buchholz
              </>
            )}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className="text-[10px] font-bold uppercase tracking-wider border-b"
                style={{ color: theme.textMutedHex, borderColor: theme.cardBorderHex }}
              >
                <th className="py-2 px-2">#</th>
                <th className="py-2 px-2">Player</th>
                <th className="py-2 px-2 text-right">Elo</th>
                <th className="py-2 px-2 text-right">Games</th>
                {format === 'swiss' && <th className="py-2 px-2 text-right">TB</th>}
                {format === 'arena' && <th className="py-2 px-2 text-right">Streak</th>}
                <th className="py-2 px-2 text-right">Points</th>
              </tr>
            </thead>
            <tbody>
              {sortedStandings.map((row, idx) => (
                <tr
                  key={row.id}
                  className="border-b"
                  style={{
                    borderColor: `${theme.cardBorderHex}66`,
                    backgroundColor: row.isUser ? `${theme.accentHex}14` : 'transparent'
                  }}
                >
                  <td className="py-2.5 px-2 font-mono font-bold tabular-nums" style={{ color: idx === 0 ? '#f59e0b' : theme.textMutedHex }}>
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-2 font-bold" style={{ color: row.isUser ? theme.accentHex : theme.textPrimary }}>
                    {row.name}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums" style={{ color: theme.textSecondary }}>
                    {row.elo}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                    {row.gamesPlayed}
                  </td>
                  {format === 'swiss' && (
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                      {row.buchholz.toFixed(1)}
                    </td>
                  )}
                  {format === 'arena' && (
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums" style={{ color: row.streak >= 2 ? '#f97316' : theme.textMutedHex }}>
                      {row.streak >= 2 ? `${row.streak}🔥` : row.streak}
                    </td>
                  )}
                  <td className="py-2.5 px-2 text-right font-mono font-extrabold tabular-nums" style={{ color: row.isUser ? theme.accentHex : theme.textPrimary }}>
                    {row.score}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

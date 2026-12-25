import React, { useEffect, useState } from 'react';
import { ChessPieceIcon } from './ChessPieces';
import { useAppTheme } from '../context/ThemeContext';
import { GameHistoryItem, PieceColor } from '../types/chess';
import { buildImportedGame, guessPlayerColor, ParsedPgn } from '../engine/pgnImport';
import { engineAnalyzeCompletedGame } from '../engine/engineClient';
import { calculateAccuracyFromMoves } from '../engine/chessEngine';
import { fetchOnlineGames, OnlineGame, OnlinePlatform, platformLabel } from '../engine/onlineGames';
import { RefreshCw, Search, Upload, X } from 'lucide-react';
import { ListItemSkeleton, Skeleton } from './ui/Skeleton';

interface OnlineGamesModalProps {
  isOpen: boolean;
  username: string;
  onClose: () => void;
  onImported: (game: GameHistoryItem) => void;
}

const PLATFORMS: OnlinePlatform[] = ['chesscom', 'lichess'];

/** Pull a player's recent Chess.com or Lichess games and turn one into a full game review. */
export const OnlineGamesModal: React.FC<OnlineGamesModalProps> = ({ isOpen, username, onClose, onImported }) => {
  const { theme, pieceSet } = useAppTheme();
  const [platform, setPlatform] = useState<OnlinePlatform>('chesscom');
  const [accountName, setAccountName] = useState(username);
  const [games, setGames] = useState<OnlineGame[] | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [colorTouched, setColorTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setGames(null);
    setSelectedIdx(null);
    setError(null);
    setImporting(false);
    setLoading(false);
    setColorTouched(false);
    setAccountName(username);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // Reset only when the modal opens or the account changes — not while an import is running.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, username]);

  const selected = selectedIdx !== null ? games?.[selectedIdx] ?? null : null;

  useEffect(() => {
    if (!selected?.parsed || colorTouched) return;
    setPlayerColor(guessPlayerColor(selected.parsed, accountName));
  }, [selected, accountName, colorTouched]);

  if (!isOpen) return null;

  const loadGames = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setGames(null);
      setError('You are offline. Reconnect to load games from Chess.com or Lichess.');
      return;
    }
    setLoading(true);
    setError(null);
    setSelectedIdx(null);
    try {
      const result = await fetchOnlineGames(platform, accountName);
      setGames(result.games);
    } catch (err) {
      setGames(null);
      setError(err instanceof Error ? err.message : 'Could not load games.');
    } finally {
      setLoading(false);
    }
  };

  const importSelected = async () => {
    const parsed: ParsedPgn | null | undefined = selected?.parsed;
    if (!parsed || importing) return;
    setImporting(true);
    setError(null);
    try {
      const analyzed = await engineAnalyzeCompletedGame(parsed.moves);
      const imported = buildImportedGame(parsed, playerColor, analyzed, {
        white: calculateAccuracyFromMoves(analyzed, 'w'),
        black: calculateAccuracyFromMoves(analyzed, 'b')
      });
      onImported({ ...imported, id: `${platform}-${Date.now()}` });
    } catch {
      setError('The engine could not analyze that game. Try another one.');
      setImporting(false);
    }
  };

  const sideButton = (color: PieceColor, label: string) => {
    const active = playerColor === color;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={active}
        onClick={() => {
          setPlayerColor(color);
          setColorTouched(true);
        }}
        className="gm-3d-btn-surface gm-3d-compact flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition"
        style={active ? { backgroundColor: theme.accentHex, color: theme.accentTextHex } : { color: theme.textSecondary }}
      >
        <span className="w-4 h-4">
          <ChessPieceIcon type="k" color={color} set={pieceSet} />
        </span>
        {label}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onMouseDown={e => {
        if (e.target === e.currentTarget && !importing) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="online-games-title"
        className="gm-panel animate-modal-reveal rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl flex flex-col gap-4"
        style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}`, color: theme.textPrimary }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="online-games-title" className="font-display text-lg font-bold tracking-tight">
              Analyze your online games
            </h2>
            <p className="text-xs" style={{ color: theme.textMutedHex }}>
              Load recent games from Chess.com or Lichess, then get the full engine review.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Close online game import"
            className="p-1.5 rounded-lg transition hover:opacity-80 disabled:opacity-40"
            style={{ color: theme.textSecondary }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Platform"
            className="flex items-center p-0.5 rounded-lg"
            style={{ backgroundColor: theme.cardSecondaryHex, border: `1px solid ${theme.cardBorderHex}` }}
          >
            {PLATFORMS.map(p => {
              const active = p === platform;
              return (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setPlatform(p);
                    setGames(null);
                    setSelectedIdx(null);
                    setError(null);
                  }}
                  className="gm-3d-btn-surface gm-3d-compact px-3 py-1.5 rounded-md text-xs font-bold transition"
                  style={active ? { backgroundColor: theme.accentHex, color: theme.accentTextHex } : { color: theme.textSecondary }}
                >
                  {platformLabel(p)}
                </button>
              );
            })}
          </div>

          <form
            className="flex flex-1 min-w-[200px] gap-1.5"
            onSubmit={e => {
              e.preventDefault();
              if (!loading) loadGames();
            }}
          >
            <input
              type="text"
              value={accountName}
              onChange={e => setAccountName(e.target.value)}
              placeholder={`${platformLabel(platform)} username`}
              aria-label={`${platformLabel(platform)} username`}
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-xs font-mono focus:outline-none"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            />
            <button
              type="submit"
              disabled={loading || !accountName.trim()}
              aria-busy={loading}
              className="gm-3d-btn gm-3d-compact inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition disabled:opacity-40 whitespace-nowrap shrink-0"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Find games</span>
            </button>
          </form>
        </div>

        {error && (
          <p className="text-xs font-semibold" style={{ color: '#f43f5e' }} role="alert">
            {error}
          </p>
        )}

        {loading && (
          <div aria-busy="true" aria-label="Fetching online games" className="flex flex-col gap-2">
            <ListItemSkeleton count={4} />
          </div>
        )}

        {games && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider font-bold" style={{ color: theme.textMutedHex }}>
              <span>Recent games · {games.length}</span>
              <button
                type="button"
                onClick={loadGames}
                disabled={loading}
                className="inline-flex items-center gap-1 normal-case tracking-normal transition hover:opacity-80 disabled:opacity-40"
                style={{ color: theme.textSecondary }}
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto flex flex-col gap-1 pr-1">
              {games.map((game, idx) => {
                const active = idx === selectedIdx;
                const p = game.parsed;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    disabled={!p}
                    title={!p ? game.parseError : undefined}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition disabled:opacity-40"
                    style={{
                      backgroundColor: active ? `${theme.accentHex}18` : theme.cardSecondaryHex,
                      borderColor: active ? `${theme.accentHex}66` : theme.cardBorderHex
                    }}
                  >
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold truncate" style={{ color: theme.textPrimary }}>
                        {p ? `${p.white} (${p.whiteElo || '?'}) vs ${p.black} (${p.blackElo || '?'})` : 'Unsupported game format'}
                      </span>
                      <span className="block text-[10px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                        {p ? `${p.date} · ${p.timeControl} · ${Math.ceil(p.moves.length / 2)} moves` : game.parseError}
                      </span>
                    </span>
                    <span className="font-mono text-xs font-bold shrink-0" style={{ color: active ? theme.accentHex : theme.textMutedHex }}>
                      {p ? p.result : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {selected?.parsed && (
          <div
            className="rounded-xl px-3.5 py-3 text-xs flex flex-wrap items-center justify-between gap-2"
            style={{ backgroundColor: theme.cardSecondaryHex, border: `1px solid ${theme.cardBorderHex}` }}
          >
            <span className="font-semibold" style={{ color: theme.textPrimary }}>
              I played
            </span>
            <div
              role="radiogroup"
              aria-label="Your side"
              className="flex items-center p-0.5 rounded-lg"
              style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
            >
              {sideButton('w', 'White')}
              {sideButton('b', 'Black')}
            </div>
          </div>
        )}

        {importing && (
          <div aria-busy="true" aria-label="Analyzing selected game" className="flex flex-col gap-1.5">
            <Skeleton className="h-1.5 w-full rounded-sm" />
          </div>
        )}

        <div
          className="flex flex-wrap items-center justify-end gap-2 pt-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] border-t"
          style={{ borderColor: theme.cardBorderHex }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            className="px-4 py-2 rounded-xl text-xs font-bold transition hover:opacity-80 disabled:opacity-40 min-w-0"
            style={{ color: theme.textSecondary }}
          >
            <span className="truncate">Cancel</span>
          </button>
          <button
            type="button"
            onClick={importSelected}
            disabled={!selected?.parsed || importing}
            aria-busy={importing}
            className="gm-3d-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition hover:opacity-90 disabled:opacity-40 min-w-0 whitespace-nowrap"
            style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Analyze &amp; save</span>
          </button>
        </div>
      </div>
    </div>
  );
};

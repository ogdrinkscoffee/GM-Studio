import React, { useMemo, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { AlertTriangle, ArrowRight, Eye, RotateCcw, Sparkles, Target } from 'lucide-react';
import { ChessBoard } from './ChessBoard';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import { OPENING_TRAPS, OpeningTrap } from '../engine/openingTraps';
import { sounds } from '../utils/sound';

function positionAfter(line: string[], ply: number): Chess {
  const board = new Chess();
  for (let i = 0; i < ply && i < line.length; i++) {
    try {
      board.move(line[i]);
    } catch {
      break;
    }
  }
  return board;
}

/** Opening trap training: learn a famous trap, then find the trap move yourself. */
export const TrapTrainer: React.FC = () => {
  const { theme } = useAppTheme();
  const { isPhone, isTablet, isTabletLandscape, height: viewportHeight } = useViewportInfo();
  const viewRef = useSpatialView<HTMLDivElement>();
  const [selectedId, setSelectedId] = useState<string>(OPENING_TRAPS[0].id);
  const [ply, setPly] = useState(0);
  const [practice, setPractice] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [attempts, setAttempts] = useState(0);

  const trap: OpeningTrap = OPENING_TRAPS.find(t => t.id === selectedId) ?? OPENING_TRAPS[0];
  const board = useMemo(() => positionAfter(trap.line, ply), [trap, ply]);
  const isPracticePosition = practice && ply === trap.trapPly;

  const reset = (nextTrap: OpeningTrap, startPractice: boolean) => {
    setPly(startPractice ? nextTrap.trapPly : 0);
    setPractice(startPractice);
    setFeedback(null);
    setAttempts(0);
  };

  const selectTrap = (next: OpeningTrap) => {
    setSelectedId(next.id);
    reset(next, false);
  };

  const handleMove = (move: { from: string; to: string; promotion?: string }) => {
    if (!isPracticePosition) return false;
    const expected = trap.line[trap.trapPly];
    const probe = new Chess(board.fen());
    let played: { san: string };
    try {
      played = probe.move({ from: move.from, to: move.to, promotion: move.promotion || 'q' });
    } catch {
      return false;
    }
    if (played.san.replace(/[+#]/g, '') === expected.replace(/[+#]/g, '')) {
      sounds.playCheck();
      setPly(trap.trapPly + 1);
      setFeedback({ ok: true, text: `Correct — ${expected}! ${trap.payoff}` });
      setPractice(false);
    } else {
      sounds.playMove();
      setAttempts(a => a + 1);
      setFeedback({
        ok: false,
        text:
          attempts >= 1
            ? `Not the trap. The move is ${expected} — it works because: ${trap.idea}`
            : 'Not the trap yet. Look for the most forcing move — a check, capture or threat that punishes the last move.'
      });
    }
    return true;
  };

  const advance = () => {
    if (ply >= trap.line.length) return;
    setPly(p => p + 1);
    setFeedback(null);
  };

  const retreat = () => {
    setPly(p => Math.max(0, p - 1));
    setFeedback(null);
  };

  const lastMove = ply > 0 ? trap.line[ply - 1] : null;
  const lastMoveSquares = (() => {
    if (!lastMove) return null;
    const before = positionAfter(trap.line, ply - 1);
    const move = before.moves({ verbose: true }).find(m => m.san === lastMove);
    return move ? { from: move.from as Square, to: move.to as Square } : null;
  })();

  const pill = (active: boolean) => ({
    backgroundColor: active ? theme.accentHex : theme.cardSecondaryHex,
    borderColor: active ? theme.accentHex : theme.cardBorderHex,
    color: active ? theme.accentTextHex : theme.textSecondary
  });

  const trapIndex = OPENING_TRAPS.findIndex(t => t.id === trap.id) + 1;

  return (
    <div ref={viewRef} className="gm-stage grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-start">
      <div className="md:col-span-7 flex flex-col items-center gap-3">
        <div
          className="gm-panel w-full flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl border text-xs font-semibold"
          style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
        >
          <span className="flex items-center gap-2 min-w-0" style={{ color: theme.textPrimary }}>
            <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
            <span className="truncate">
              {trap.name} <span style={{ color: theme.textMutedHex }}>· {trap.eco}</span>
            </span>
          </span>
          <span className="font-mono tabular-nums shrink-0" style={{ color: theme.textMutedHex }}>
            {ply}/{trap.line.length} ply
          </span>
        </div>

        <ChessBoard
          chess={board}
          isFlipped={trap.side === 'b'}
          bestMoveArrow={lastMoveSquares}
          onMakeMove={handleMove}
          disabled={!isPracticePosition}
          edgeToEdge={isPhone}
          maxViewportHeightOffsetPx={
            isPhone
              ? computeLockedBoardOffsetPx('phone', viewportHeight)
              : isTablet
              ? computeLockedBoardOffsetPx('tablet', viewportHeight, { tabletLandscape: isTabletLandscape })
              : undefined
          }
        />

        <div className="w-full flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={retreat}
            disabled={ply === 0}
            className="gm-3d-btn-surface px-3 py-2 rounded-lg border text-xs font-bold transition disabled:opacity-35"
            style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
          >
            Back
          </button>
          <button
            type="button"
            onClick={advance}
            disabled={ply >= trap.line.length}
            className="gm-3d-btn-surface px-3 py-2 rounded-lg border text-xs font-bold transition disabled:opacity-35"
            style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
          >
            Next
          </button>
          <button
            type="button"
            onClick={() => reset(trap, true)}
            className="gm-3d-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition hover:opacity-90"
            style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
          >
            <span className="gm-icon3d gm-icon-pulse">
              <Target className="w-3.5 h-3.5" />
            </span>
            Practice the trap move
          </button>
          <button
            type="button"
            onClick={() => reset(trap, false)}
            className="gm-3d-btn-surface inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold transition hover:opacity-80"
            style={{ borderColor: theme.cardBorderHex, color: theme.textSecondary }}
          >
            <span className="gm-icon3d gm-icon-spin">
              <RotateCcw className="w-3.5 h-3.5" />
            </span>
            Restart
          </button>
        </div>

        {feedback && (
          <div
            className="w-full text-xs rounded-xl p-3 border leading-relaxed"
            style={{
              backgroundColor: feedback.ok ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
              borderColor: feedback.ok ? 'rgba(16,185,129,0.4)' : 'rgba(245,158,11,0.4)',
              color: theme.textPrimary
            }}
            role="status"
          >
            {feedback.text}
          </div>
        )}

        {isPracticePosition && (
          <div className="text-[11px] text-center" style={{ color: theme.textMutedHex }}>
            {trap.side === 'w' ? 'White' : 'Black'} to play — find the trap move on the board.
          </div>
        )}
      </div>

      <div className="md:col-span-5 flex flex-col gap-4 md:max-h-[calc(100dvh-130px)] md:overflow-y-auto md:pr-1">
        <div
          data-gm-enter
          className="gm-panel rounded-xl p-4 flex flex-col gap-2.5"
          style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: theme.textSecondary }}>
              Trap library
            </span>
            <span className="text-[11px] font-mono" style={{ color: theme.textMutedHex }}>
              {trapIndex}/{OPENING_TRAPS.length}
            </span>
          </div>
          <div className="flex flex-col gap-1 max-h-64 lg:max-h-none overflow-y-auto pr-1">
            {OPENING_TRAPS.map(t => {
              const active = t.id === trap.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTrap(t)}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition"
                  style={pill(active)}
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-bold truncate">{t.name}</span>
                    <span className="block text-[10px] font-mono opacity-75">{t.eco} · {t.tags.join(' · ')}</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="gm-panel rounded-xl p-4 flex flex-col gap-3 text-xs leading-relaxed"
          style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}`, color: theme.textPrimary }}
        >
          <div className="flex items-center gap-2 font-bold">
            <Sparkles className="w-4 h-4" style={{ color: theme.accentHex }} />
            <span>Why it works</span>
          </div>
          <p style={{ color: theme.textSecondary }}>{trap.idea}</p>
          <div>
            <span className="font-bold">Payoff: </span>
            <span style={{ color: theme.textSecondary }}>{trap.payoff}</span>
          </div>
          <div>
            <span className="font-bold">Line: </span>
            <span className="font-mono text-[11px]" style={{ color: theme.textMutedHex }}>
              {trap.line.map((san, i) => (
                <span key={`${san}-${i}`} style={i === trap.trapPly ? { color: theme.accentHex, fontWeight: 700 } : undefined}>
                  {san}
                  {i < trap.line.length - 1 ? ' ' : ''}
                </span>
              ))}
            </span>
          </div>
          <button
            type="button"
            onClick={() => reset(trap, true)}
            className="gm-3d-btn-surface self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-bold transition hover:opacity-85"
            style={{ borderColor: theme.cardBorderHex, color: theme.textSecondary }}
          >
            <span className="gm-icon3d">
              <Eye className="w-3.5 h-3.5" />
            </span>
            Try it again
          </button>
        </div>
      </div>
    </div>
  );
};

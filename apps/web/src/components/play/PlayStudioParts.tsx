import React, { useMemo, useState } from 'react';
import { HorizontalScrollRow } from '../HorizontalScrollRow';
import { CoachId, GameHistoryItem, OpponentMode, PieceColor, UserSettings, VariantId } from '../../types/chess';
import { AI_BOT_PROFILES, calculateAccuracyFromMoves, createCustomBotProfile, MAX_AI_ELO, MIN_AI_ELO } from '../../engine/chessEngine';
import { CHESS_VARIANTS } from '../../engine/variants';
import { isCoachBotId } from '../../engine/coaches';
import { BotCharacterAvatar } from '../BotCharacterAvatar';
import { BotRosterModal } from '../BotRosterModal';
import { DlcPackBanner } from '../DlcPackBanner';
import { ChessPieceIcon } from '../ChessPieces';
import { MoveClassificationBadge } from '../MoveClassificationBadge';
import {
  ArrowUpDown,
  BookOpen,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CornerDownLeft,
  Cpu,
  Eye,
  EyeOff,
  FastForward,
  Flag,
  FlipVertical2,
  GraduationCap,
  Handshake,
  Lightbulb,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Terminal,
  Trophy,
  Undo2,
  Users,
  X
} from 'lucide-react';
import { OPENING_STARTERS, PlaySharedViewProps, TIME_PRESETS } from './playSharedTypes';
import { CoachCardSkeleton } from '../ui/Skeleton';

interface MatchHeaderBarProps {
  shared: PlaySharedViewProps;
  compactLabels?: boolean;
}

export const PlayMatchHeaderBar: React.FC<MatchHeaderBarProps> = ({
  shared,
  compactLabels = false
}) => {
  const {
    theme,
    settings,
    onUpdateSettings,
    opponentMode,
    setOpponentMode,
    isVsAI,
    effectiveBot,
    setShowCharacterModal,
    setShowCustomElo,
    activeCustomConfig,
    selectedVariant,
    activeTitle,
    detectedOpening,
    openingId,
    handleSelectOpeningStarter,
    sidePreference,
    setSidePreference,
    playerColor,
    setPlayerColor,
    setIsFlipped,
    zenMode,
    setZenMode,
    showPlayModeMenu,
    setShowPlayModeMenu,
    playModeMenuRef,
    showTimeMenu,
    setShowTimeMenu,
    timeMenuRef,
    showAssistsMenu,
    setShowAssistsMenu,
    assistsMenuRef,
    selectedPresetId,
    timeControlName,
    initialTimeSec,
    incrementSec,
    isTimeless,
    applyTimePreset,
    evalHidden,
    assistPreset,
    applyAssistPreset,
    setAssistPreset,
    hintsEnabled,
    setHintsEnabled,
    undosEnabled,
    setUndosEnabled,
    liveTipsEnabled,
    setLiveTipsEnabled,
    setLiveCoachTip,
    showThreats,
    setShowThreats,
    sparringMode,
    setSparringMode,
    pendingSparringRetry,
    handleSparringPlayOn,
    setHintArrow,
    setHintText,
    setPendingHumanMove,
    setShowSetupModal,
    startNewGame
  } = shared;

  if (zenMode) {
    return (
      <div className="flex items-center justify-between gap-3 text-xs shrink-0 h-9">
        <span className="font-mono font-semibold truncate min-w-0" style={{ color: theme.textMutedHex }}>
          Zen Focus · {activeTitle} · {opponentMode === 'local_2p' ? 'Pass & Play' : `${effectiveBot.name} (${effectiveBot.elo})`}
        </span>
        <button
          type="button"
          onClick={() => setZenMode(false)}
          className="gm-3d-btn-surface inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border font-bold transition hover:opacity-85 cursor-pointer whitespace-nowrap shrink-0"
          style={{
            backgroundColor: theme.cardHex,
            borderColor: theme.accentHex,
            color: theme.accentHex
          }}
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>Exit Zen Mode (Z)</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-gm-enter
      className="rounded-xl px-3.5 py-2 border flex items-center justify-between gap-2.5 flex-nowrap shrink-0 min-h-[54px]"
      style={{
        backgroundColor: theme.cardHex,
        borderColor: theme.cardBorderHex
      }}
    >
      {/* Left Identity Block — strictly flex-1 min-w-0 so it never collides with right cluster */}
      <div className="flex items-center gap-2.5 flex-1 min-w-0">
        <button
          type="button"
          onClick={() => isVsAI && setShowCharacterModal(true)}
          disabled={!isVsAI}
          title={isVsAI ? 'Browse AI Characters' : 'Pass & Play (Local Shared Board)'}
          className={`relative rounded-xl shrink-0 gm-club-interactive ${
            isVsAI ? 'hover:opacity-90 cursor-pointer' : 'cursor-default'
          }`}
        >
          <BotCharacterAvatar
            botId={effectiveBot.id}
            elo={effectiveBot.elo}
            isLocal2P={opponentMode === 'local_2p'}
            size={compactLabels ? 36 : 40}
          />
        </button>

        <div className="min-w-0 flex-1 flex flex-col justify-center">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => isVsAI && setShowCharacterModal(true)}
              disabled={!isVsAI}
              className={`font-display font-bold text-sm tracking-tight text-left truncate min-w-0 ${
                isVsAI ? 'hover:underline cursor-pointer' : 'cursor-default'
              }`}
              style={{ color: theme.textPrimary }}
            >
              {opponentMode === 'local_2p' ? 'Pass & Play (2 Players)' : effectiveBot.name}
            </button>
            {opponentMode === 'coach' && (
              <span className="text-[11px] font-mono font-bold whitespace-nowrap shrink-0" style={{ color: theme.accentHex }}>
                · Coach Mode
              </span>
            )}
          </div>

          <div className="text-[11.5px] flex items-center gap-x-1.5 min-w-0 whitespace-nowrap overflow-hidden" style={{ color: theme.textSecondary }}>
            {isVsAI ? (
              <>
                <span className="font-mono font-bold tabular-nums shrink-0" style={{ color: effectiveBot.accentHex || theme.accentHex }}>
                  {effectiveBot.elo} Elo
                </span>
                <span className="truncate min-w-0" style={{ color: theme.textSecondary }}>
                  {effectiveBot.styleLabel || effectiveBot.title ? `· ${effectiveBot.styleLabel || effectiveBot.title}` : ''}
                  {' · '}
                  <span style={{ color: theme.textMutedHex }}>{activeTitle}</span>
                </span>
              </>
            ) : (
              <>
                <span className="font-mono font-bold shrink-0" style={{ color: theme.accentHex }}>
                  Local Shared Board
                </span>
                <span className="truncate min-w-0" style={{ color: theme.textMutedHex }}>
                  · {activeTitle}
                </span>
              </>
            )}
            {detectedOpening && (
              <span className="hidden min-[1060px]:inline-flex items-center gap-1 shrink-0 truncate max-w-[220px]" style={{ color: theme.textSecondary }}>
                <span>·</span>
                <BookOpen className="w-3 h-3 shrink-0" style={{ color: theme.accentHex }} />
                <span className="font-mono font-bold" style={{ color: theme.accentHex }}>{detectedOpening.eco}</span>
                <span className="truncate">{detectedOpening.name}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right Action Pill Cluster — strictly shrink-0 flex-nowrap */}
      <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
        {/* Play Mode Dropdown */}
        <div className="relative" ref={playModeMenuRef}>
          <button
            type="button"
            onClick={() => {
              setShowPlayModeMenu(o => !o);
              setShowTimeMenu(false);
              setShowAssistsMenu(false);
            }}
            aria-expanded={showPlayModeMenu}
            aria-label={`Select play mode (current: ${
              opponentMode === 'coach'
                ? 'Coach Game'
                : opponentMode === 'ai'
                ? 'vs AI Character'
                : 'Pass & Play (2P)'
            })`}
            title={
              opponentMode === 'coach'
                ? 'Mode: Coach Game (Teach While You Play)'
                : opponentMode === 'ai'
                ? 'Mode: vs AI Character'
                : 'Mode: Pass & Play (2P)'
            }
            className="flex items-center justify-center w-8 h-8 rounded-lg border transition hover:opacity-85 shrink-0 cursor-pointer"
            style={{
              backgroundColor: showPlayModeMenu || opponentMode === 'coach' ? `${theme.accentHex}18` : theme.cardSecondaryHex,
              borderColor: showPlayModeMenu || opponentMode === 'coach' ? theme.accentHex : theme.cardBorderHex,
              color: theme.accentHex
            }}
          >
            {opponentMode === 'coach' ? (
              <GraduationCap className="w-4 h-4" />
            ) : opponentMode === 'ai' ? (
              <Cpu className="w-4 h-4" />
            ) : (
              <Users className="w-4 h-4" />
            )}
          </button>

          {showPlayModeMenu && (
            <div
              className="absolute right-0 mt-2 w-60 rounded-xl border shadow-2xl p-1.5 z-50 flex flex-col gap-1 text-xs"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            >
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                Play Mode
              </div>
              {([
                { id: 'ai' as OpponentMode, label: 'AI Characters', Icon: Cpu },
                { id: 'coach' as OpponentMode, label: 'Coach Practice', Icon: GraduationCap },
                { id: 'local_2p' as OpponentMode, label: 'Pass & Play', Icon: Users }
              ]).map(item => {
                const active = opponentMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setShowPlayModeMenu(false);
                      if (item.id === opponentMode) return;
                      setOpponentMode(item.id);
                      if (item.id === 'local_2p') {
                        setShowCustomElo(false);
                        setIsFlipped(false);
                        startNewGame(selectedVariant, activeCustomConfig, 'w', openingId, 'local_2p');
                      } else {
                        if (item.id === 'coach') {
                          applyAssistPreset('coach');
                        }
                        const resolved: PieceColor =
                          sidePreference === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sidePreference;
                        setPlayerColor(resolved);
                        setIsFlipped(resolved === 'b');
                        startNewGame(selectedVariant, activeCustomConfig, resolved, openingId, item.id);
                      }
                    }}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left font-semibold transition hover:opacity-90 cursor-pointer"
                    style={{
                      backgroundColor: active ? `${theme.accentHex}20` : 'transparent',
                      color: active ? theme.accentHex : theme.textPrimary
                    }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <item.Icon className="w-3.5 h-3.5 shrink-0" style={{ color: active ? theme.accentHex : theme.textSecondary }} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Time Control Dropdown */}
        <div className="relative" ref={timeMenuRef}>
          <button
            type="button"
            onClick={() => {
              setShowTimeMenu(o => !o);
              setShowPlayModeMenu(false);
              setShowAssistsMenu(false);
            }}
            aria-expanded={showTimeMenu}
            aria-label={`Select time control (current: ${timeControlName.replace(/(\d+)\+(\d+)/g, '$1 + $2')})`}
            title={`Time Control: ${timeControlName.replace(/(\d+)\+(\d+)/g, '$1 + $2')}`}
            className="flex items-center justify-center gap-1 px-2 h-8 rounded-lg border text-xs font-mono font-bold transition hover:opacity-85 shrink-0 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: showTimeMenu ? `${theme.accentHex}18` : theme.cardSecondaryHex,
              borderColor: showTimeMenu ? theme.accentHex : theme.cardBorderHex,
              color: theme.accentHex
            }}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isTimeless
                ? '∞'
                : initialTimeSec < 60
                ? `0 + ${incrementSec}`
                : `${Math.floor(initialTimeSec / 60)} + ${incrementSec}`}
            </span>
          </button>

          {showTimeMenu && (
            <div
              className="absolute right-0 mt-2 w-48 rounded-xl border shadow-2xl p-1.5 z-50 flex flex-col gap-0.5 text-xs"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            >
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                Time Control
              </div>
              {TIME_PRESETS.map(p => {
                const active = selectedPresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-label={p.unlimited ? 'Timeless (unlimited)' : p.label}
                    onClick={() => {
                      applyTimePreset(p.id);
                      setShowTimeMenu(false);
                    }}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left font-mono font-semibold transition hover:opacity-90 cursor-pointer"
                    style={{
                      backgroundColor: active ? `${theme.accentHex}20` : 'transparent',
                      color: active ? theme.accentHex : theme.textPrimary
                    }}
                  >
                    {p.unlimited ? (
                      <span className="text-lg leading-none font-bold" aria-hidden="true">
                        ∞
                      </span>
                    ) : (
                      <span>{p.label.replace(/(\d+)\+(\d+)/g, '$1 + $2')}</span>
                    )}
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  applyTimePreset('custom');
                  setShowTimeMenu(false);
                }}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left font-semibold transition hover:opacity-90 cursor-pointer mt-0.5 border-t pt-2"
                style={{
                  borderColor: theme.cardBorderHex,
                  backgroundColor: selectedPresetId === 'custom' ? `${theme.accentHex}20` : 'transparent',
                  color: selectedPresetId === 'custom' ? theme.accentHex : theme.textPrimary
                }}
              >
                <span>Custom Time...</span>
                {selectedPresetId === 'custom' && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            </div>
          )}
        </div>

        {/* Side Circle */}
        {isVsAI && (
          <button
            type="button"
            onClick={() => {
              const nextPref: 'w' | 'b' | 'random' =
                sidePreference === 'w' ? 'b' : sidePreference === 'b' ? 'random' : 'w';
              setSidePreference(nextPref);
              const resolved: PieceColor =
                nextPref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : nextPref;
              setPlayerColor(resolved);
              setIsFlipped(resolved === 'b');
              startNewGame(selectedVariant, activeCustomConfig, resolved, openingId, opponentMode);
            }}
            aria-label={
              sidePreference === 'random'
                ? 'Playing side: Random (click to switch to White)'
                : playerColor === 'w'
                ? 'Playing side: White (click to switch to Black)'
                : 'Playing side: Black (click to switch to Random)'
            }
            title={
              sidePreference === 'random'
                ? 'Side: Random (click for White)'
                : playerColor === 'w'
                ? 'Side: White (click for Black)'
                : 'Side: Black (click for Random)'
            }
            className="flex items-center justify-center w-8 h-8 rounded-lg border transition hover:opacity-85 shrink-0 cursor-pointer"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex
            }}
          >
            <span
              className="w-4 h-4 rounded-full border shrink-0"
              style={{
                background:
                  sidePreference === 'random'
                    ? 'linear-gradient(90deg, #f8fafc 50%, #0f172a 50%)'
                    : playerColor === 'w'
                    ? '#f8fafc'
                    : '#0f172a',
                borderColor: theme.textMutedHex
              }}
            />
          </button>
        )}

        {/* Assists & Display Dropdown */}
        <div className="relative" ref={assistsMenuRef}>
          <button
            type="button"
            onClick={() => {
              setShowAssistsMenu(o => !o);
              setShowPlayModeMenu(false);
              setShowTimeMenu(false);
            }}
            aria-expanded={showAssistsMenu}
            aria-label="Match assists and display options"
            title={`Assists (${assistPreset === 'coach' ? 'Coach Aids' : assistPreset === 'challenge' ? 'Challenge' : 'Standard'})`}
            className="flex items-center justify-center w-8 h-8 rounded-lg border transition hover:opacity-85 shrink-0 cursor-pointer"
            style={{
              backgroundColor: showAssistsMenu ? `${theme.accentHex}20` : theme.cardSecondaryHex,
              borderColor: showAssistsMenu ? theme.accentHex : theme.cardBorderHex,
              color: theme.accentHex
            }}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          {showAssistsMenu && (
            <div
              className="absolute right-0 mt-2 w-72 rounded-xl border shadow-2xl p-3 z-50 flex flex-col gap-3 text-xs"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            >
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  Assist Mode Preset
                </span>
                <div className="grid grid-cols-3 gap-1 mt-1.5">
                  {([
                    { id: 'coach', label: 'Coach' },
                    { id: 'standard', label: 'Standard' },
                    { id: 'challenge', label: 'Challenge' }
                  ] as const).map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyAssistPreset(p.id)}
                      className="py-1.5 px-2 rounded-lg border font-bold text-[11px] transition whitespace-nowrap"
                      style={{
                        backgroundColor: assistPreset === p.id ? theme.accentHex : theme.cardSecondaryHex,
                        borderColor: assistPreset === p.id ? theme.accentHex : theme.cardBorderHex,
                        color: assistPreset === p.id ? theme.accentTextHex : theme.textSecondary
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {selectedVariant === 'standard' && !activeCustomConfig && (
                <div className="pt-2 border-t" style={{ borderColor: theme.cardBorderHex }}>
                  <label className="flex items-center justify-between gap-2">
                    <span className="font-semibold flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                      Opening
                    </span>
                    <select
                      value={openingId}
                      aria-label="Play from Opening"
                      onChange={e => handleSelectOpeningStarter(e.target.value)}
                      className="px-2 py-1 rounded border text-[11px] font-semibold focus:outline-none cursor-pointer max-w-[160px]"
                      style={{
                        backgroundColor: theme.cardSecondaryHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textPrimary
                      }}
                    >
                      {OPENING_STARTERS.map(op => (
                        <option key={op.id} value={op.id} style={{ backgroundColor: theme.cardHex }}>
                          {op.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {onUpdateSettings && (
                <div className="flex flex-col gap-2 pt-2 border-t" style={{ borderColor: theme.cardBorderHex }}>
                  <label className="flex items-center justify-between gap-2">
                    <span className="font-semibold flex items-center gap-1.5">
                      {evalHidden ? <EyeOff className="w-3.5 h-3.5 opacity-70" /> : <Eye className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />}
                      Eval Bar
                    </span>
                    <select
                      value={settings.evalBarPosition}
                      aria-label="Evaluation bar visibility"
                      onChange={e => {
                        const pos = e.target.value as UserSettings['evalBarPosition'];
                        onUpdateSettings({
                          ...settings,
                          evalBarPosition: pos,
                          showLiveEval: pos !== 'hidden' ? true : settings.showLiveEval
                        });
                        setAssistPreset('custom');
                      }}
                      className="px-2 py-1 rounded border text-[11px] font-semibold focus:outline-none cursor-pointer"
                      style={{
                        backgroundColor: theme.cardSecondaryHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textPrimary
                      }}
                    >
                      <option value="left" style={{ backgroundColor: theme.cardHex }}>Show Left</option>
                      <option value="right" style={{ backgroundColor: theme.cardHex }}>Show Right</option>
                      <option value="hidden" style={{ backgroundColor: theme.cardHex }}>Hidden</option>
                    </select>
                  </label>

                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="font-medium">Live Eval &amp; Badges (vs AI)</span>
                    <input
                      type="checkbox"
                      checked={settings.showLiveEval !== false}
                      onChange={e => {
                        onUpdateSettings({
                          ...settings,
                          showLiveEval: e.target.checked,
                          evalBarPosition: e.target.checked && settings.evalBarPosition === 'hidden' ? 'left' : settings.evalBarPosition
                        });
                        if (!e.target.checked) setLiveCoachTip(null);
                        setAssistPreset('custom');
                      }}
                      className="accent-current w-4 h-4 cursor-pointer"
                      style={{ color: theme.accentHex }}
                    />
                  </label>
                </div>
              )}

              <div className="flex flex-col gap-2 pt-2 border-t" style={{ borderColor: theme.cardBorderHex }}>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Sparkles className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                    Allow Hints
                  </span>
                  <input
                    type="checkbox"
                    checked={hintsEnabled}
                    onChange={e => {
                      setHintsEnabled(e.target.checked);
                      if (!e.target.checked) {
                        setHintArrow(null);
                        setHintText(null);
                      }
                      setAssistPreset('custom');
                    }}
                    className="accent-current w-4 h-4 cursor-pointer"
                    style={{ color: theme.accentHex }}
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Undo2 className="w-3.5 h-3.5" style={{ color: theme.textSecondary }} />
                    Allow Undos (Takeback)
                  </span>
                  <input
                    type="checkbox"
                    checked={undosEnabled}
                    onChange={e => {
                      setUndosEnabled(e.target.checked);
                      setAssistPreset('custom');
                    }}
                    className="accent-current w-4 h-4 cursor-pointer"
                    style={{ color: theme.accentHex }}
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                    Live Coach Tips
                  </span>
                  <input
                    type="checkbox"
                    checked={liveTipsEnabled}
                    onChange={e => {
                      setLiveTipsEnabled(e.target.checked);
                      if (!e.target.checked) setLiveCoachTip(null);
                      setAssistPreset('custom');
                    }}
                    className="accent-current w-4 h-4 cursor-pointer"
                    style={{ color: theme.accentHex }}
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5 font-medium">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                    Threat Alerts (!)
                  </span>
                  <input
                    type="checkbox"
                    checked={showThreats}
                    onChange={e => {
                      setShowThreats(e.target.checked);
                      setAssistPreset('custom');
                    }}
                    className="accent-current w-4 h-4 cursor-pointer"
                    style={{ color: theme.accentHex }}
                  />
                </label>

                {isVsAI && selectedVariant === 'standard' && !activeCustomConfig && (
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Swords className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                      Live Sparring (Noctie-style)
                    </span>
                    <input
                      type="checkbox"
                      checked={sparringMode}
                      onChange={e => {
                        const next = e.target.checked;
                        setSparringMode(next);
                        if (!next && pendingSparringRetry) {
                          handleSparringPlayOn();
                        }
                      }}
                      className="accent-current w-4 h-4 cursor-pointer"
                      style={{ color: theme.accentHex }}
                    />
                  </label>
                )}

                {onUpdateSettings && (
                  <>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="font-medium">Show Legal Move Dots</span>
                      <input
                        type="checkbox"
                        checked={settings.highlightLegalMoves}
                        onChange={e =>
                          onUpdateSettings({ ...settings, highlightLegalMoves: e.target.checked })
                        }
                        className="accent-current w-4 h-4 cursor-pointer"
                        style={{ color: theme.accentHex }}
                      />
                    </label>

                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="font-medium">Auto-Promote Queen</span>
                      <input
                        type="checkbox"
                        checked={Boolean(settings.autoQueen)}
                        onChange={e =>
                          onUpdateSettings({ ...settings, autoQueen: e.target.checked, autoQueenMigratedOff: true })
                        }
                        className="accent-current w-4 h-4 cursor-pointer"
                        style={{ color: theme.accentHex }}
                      />
                    </label>

                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="font-medium">Confirm Move</span>
                      <input
                        type="checkbox"
                        checked={Boolean(settings.confirmMove)}
                        onChange={e => {
                          onUpdateSettings({ ...settings, confirmMove: e.target.checked });
                          if (!e.target.checked) setPendingHumanMove(null);
                        }}
                        className="accent-current w-4 h-4 cursor-pointer"
                        style={{ color: theme.accentHex }}
                      />
                    </label>

                    {opponentMode === 'local_2p' && (
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="flex items-center gap-1.5 font-medium">
                          <FlipVertical2 className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                          Auto-Flip 2P Board
                        </span>
                        <input
                          type="checkbox"
                          checked={!!settings.autoFlipLocal2P}
                          onChange={e =>
                            onUpdateSettings({ ...settings, autoFlipLocal2P: e.target.checked })
                          }
                          className="accent-current w-4 h-4 cursor-pointer"
                          style={{ color: theme.accentHex }}
                        />
                      </label>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Live Sparring Toggle */}
        {isVsAI && selectedVariant === 'standard' && !activeCustomConfig && (
          <button
            type="button"
            onClick={() => {
              const next = !sparringMode;
              setSparringMode(next);
              if (!next && pendingSparringRetry) {
                handleSparringPlayOn();
              }
            }}
            aria-pressed={sparringMode}
            className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-xs font-bold transition hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer ${
              compactLabels ? 'px-2 min-[940px]:px-2.5' : 'px-2.5'
            }`}
            style={{
              backgroundColor: sparringMode ? theme.accentHex : theme.cardSecondaryHex,
              borderColor: sparringMode ? theme.accentHex : theme.cardBorderHex,
              color: sparringMode ? theme.accentTextHex : theme.textPrimary
            }}
            title="Noctie-style Live Sparring: instant move grades, varied human openings, and mistake retry pause"
          >
            <Swords className="w-3.5 h-3.5 shrink-0" />
            <span className={compactLabels ? 'hidden min-[940px]:inline' : ''}>Sparring</span>
          </button>
        )}

        {/* Grouped Setup Modal Trigger */}
        <button
          type="button"
          onClick={() => setShowSetupModal(true)}
          aria-label="Open Match Setup"
          title="Match Setup (Bots, Fairy Engine, Variant, Time)"
          className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-xs font-bold transition hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer ${
            compactLabels ? 'px-2 min-[900px]:px-2.5' : 'px-2.5'
          }`}
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor: theme.cardBorderHex,
            color: theme.textPrimary
          }}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
          <span className={compactLabels ? 'hidden min-[900px]:inline' : ''}>Setup</span>
        </button>

        {/* Bots Picker */}
        {isVsAI && (
          <button
            type="button"
            onClick={() => setShowCharacterModal(true)}
            aria-label="Browse AI Bots"
            className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-xs font-bold transition hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer ${
              compactLabels ? 'px-2 min-[900px]:px-2.5' : 'px-2.5'
            }`}
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
            title="Browse AI Bots & Playing Styles"
          >
            <Bot className="w-3.5 h-3.5 shrink-0" style={{ color: effectiveBot.accentHex || theme.accentHex }} />
            <span className={compactLabels ? 'hidden min-[900px]:inline' : ''}>Bots</span>
          </button>
        )}

        {/* Zen Mode */}
        <button
          type="button"
          onClick={() => setZenMode(true)}
          aria-label="Enter Zen Mode"
          title="Zen / Focus Mode (Z)"
          className="flex items-center justify-center w-8 h-8 rounded-lg border transition hover:opacity-85 shrink-0 cursor-pointer"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor: theme.cardBorderHex,
            color: theme.textSecondary
          }}
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        {/* New Game */}
        <button
          type="button"
          onClick={() => {
            const resolved: PieceColor =
              isVsAI && sidePreference === 'random'
                ? Math.random() < 0.5
                  ? 'w'
                  : 'b'
                : playerColor;
            if (isVsAI && sidePreference === 'random') {
              setPlayerColor(resolved);
              setIsFlipped(resolved === 'b');
            }
            startNewGame(selectedVariant, activeCustomConfig, resolved);
          }}
          className="gm-3d-btn flex items-center justify-center gap-1.5 h-8 px-2.5 min-[940px]:px-3.5 rounded-lg font-bold text-xs transition hover:opacity-90 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
          style={{
            backgroundColor: theme.accentHex,
            color: theme.accentTextHex
          }}
        >
          <span className="gm-icon3d gm-icon-spin">
            <RotateCcw className="w-3.5 h-3.5" />
          </span>
          <span className={compactLabels ? 'hidden min-[940px]:inline' : ''}>New Game</span>
          {compactLabels && <span className="min-[940px]:hidden">New</span>}
        </button>
      </div>
    </div>
  );
};

export const PlayResumeMatchBanner: React.FC<{
  shared: PlaySharedViewProps;
  compact?: boolean;
}> = ({ shared }) => {
  const {
    theme,
    pendingResumeMatch,
    handleResumePendingMatch,
    handleDiscardPendingMatch
  } = shared;

  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  if (!pendingResumeMatch) return null;

  const matchKey = `${pendingResumeMatch.variant}:${pendingResumeMatch.savedAt ?? ''}:${pendingResumeMatch.moves.length}`;
  if (dismissedKey === matchKey) return null;

  const variantLabel =
    CHESS_VARIANTS.find(v => v.id === pendingResumeMatch.variant)?.name ||
    pendingResumeMatch.variant;
  const plies = pendingResumeMatch.moves.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-match-modal-title"
      data-testid="resume-match-banner"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={() => setDismissedKey(matchKey)}
    >
      <div
        className="w-full max-w-sm rounded-2xl border p-4 sm:p-5 shadow-2xl flex flex-col gap-4"
        style={{
          backgroundColor: theme.cardHex,
          borderColor: `${theme.accentHex}66`,
          color: theme.textPrimary
        }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `${theme.accentHex}1c`,
                borderColor: `${theme.accentHex}44`
              }}
            >
              <RotateCcw className="w-4 h-4" style={{ color: theme.accentHex }} />
            </span>
            <h2
              id="resume-match-modal-title"
              className="font-display text-sm sm:text-base font-extrabold leading-tight"
            >
              Unfinished {variantLabel} Match
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDismissedKey(matchKey)}
            aria-label="Close popup"
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition hover:opacity-80 cursor-pointer"
            style={{ color: theme.textSecondary, backgroundColor: theme.cardSecondaryHex }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm leading-relaxed" style={{ color: theme.textSecondary }}>
          You have an unfinished {variantLabel} match ({plies}{' '}
          {plies === 1 ? 'move' : 'moves'}) saved before reload. Resume where you left off or discard it to start fresh.
        </p>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleDiscardPendingMatch}
            className="min-h-[42px] px-3 rounded-xl border font-bold text-xs sm:text-sm transition hover:opacity-90 active:scale-[0.98] cursor-pointer"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex,
              color: theme.textSecondary
            }}
          >
            Discard
          </button>
          <button
            type="button"
            onClick={handleResumePendingMatch}
            className="min-h-[42px] px-3 rounded-xl font-bold text-xs sm:text-sm transition hover:opacity-90 active:scale-[0.98] cursor-pointer"
            style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
          >
            Resume
          </button>
        </div>
      </div>
    </div>
  );
};

export const PlayCustomCalibrationBars: React.FC<{ shared: PlaySharedViewProps }> = ({ shared }) => {
  const {
    theme,
    isVsAI,
    showCustomElo,
    selectedBot,
    setSelectedBot,
    customEloInput,
    setCustomEloInput,
    showCustomTime,
    setShowCustomTime,
    customMinutesInput,
    setCustomMinutesInput,
    customIncInput,
    setCustomIncInput,
    applyCustomTime
  } = shared;

  if (!(isVsAI && showCustomElo) && !showCustomTime) return null;

  return (
    <div className="flex flex-col gap-1.5 shrink-0">
      {isVsAI && showCustomElo && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2 border text-xs"
          style={{
            backgroundColor: theme.cardHex,
            borderColor: theme.accentHex
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold whitespace-nowrap" style={{ color: theme.textPrimary }}>
              Custom AI Elo (100 – {MAX_AI_ELO})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="range"
              aria-label="Custom AI Elo slider"
              min={MIN_AI_ELO}
              max={MAX_AI_ELO}
              step={25}
              value={customEloInput}
              onChange={e => {
                const val = Number(e.target.value);
                setCustomEloInput(val);
                setSelectedBot(createCustomBotProfile(val));
              }}
              className="w-36 accent-current cursor-pointer"
              style={{ color: theme.accentHex }}
            />
            <input
              type="number"
              aria-label="Custom AI Elo value"
              min={MIN_AI_ELO}
              max={MAX_AI_ELO}
              value={customEloInput}
              onChange={e => {
                const raw = Number(e.target.value);
                setCustomEloInput(raw);
                if (!Number.isNaN(raw)) {
                  setSelectedBot(createCustomBotProfile(raw));
                }
              }}
              onBlur={() => {
                const clamped = Math.max(MIN_AI_ELO, Math.min(MAX_AI_ELO, customEloInput || MIN_AI_ELO));
                setCustomEloInput(clamped);
                setSelectedBot(createCustomBotProfile(clamped));
              }}
              className="w-16 px-2 py-0.5 rounded border font-mono font-bold text-center tabular-nums focus:outline-none"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            />
            <div className="flex items-center gap-1">
              {[100, 800, 1500, 2400, 3600].map(preset => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setCustomEloInput(preset);
                    setSelectedBot(createCustomBotProfile(preset));
                  }}
                  className="px-2 py-0.5 rounded border font-mono text-[11px] font-bold transition hover:opacity-80 cursor-pointer"
                  style={{
                    backgroundColor: customEloInput === preset ? theme.accentHex : theme.cardSecondaryHex,
                    borderColor: customEloInput === preset ? theme.accentHex : theme.cardBorderHex,
                    color: customEloInput === preset ? theme.accentTextHex : theme.textSecondary
                  }}
                >
                  {preset === MAX_AI_ELO ? 'MAX' : preset}
                </button>
              ))}
            </div>
          </div>
          {selectedBot.description && (
            <span className="text-[11px] truncate max-w-full" style={{ color: theme.textSecondary }}>
              {selectedBot.description}
            </span>
          )}
        </div>
      )}

      {showCustomTime && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2 border text-xs"
          style={{
            backgroundColor: theme.cardHex,
            borderColor: theme.accentHex
          }}
        >
          <span className="font-semibold" style={{ color: theme.textPrimary }}>
            Custom Time Control:
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5">
              <span style={{ color: theme.textSecondary }}>Minutes</span>
              <input
                type="number"
                aria-label="Custom minutes"
                min={0}
                max={180}
                value={Number.isFinite(customMinutesInput) ? customMinutesInput : ''}
                onChange={e => setCustomMinutesInput(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-14 px-2 py-0.5 rounded border font-mono text-center focus:outline-none"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span style={{ color: theme.textSecondary }}>Inc (s)</span>
              <input
                type="number"
                aria-label="Custom increment seconds"
                min={0}
                max={60}
                value={Number.isFinite(customIncInput) ? customIncInput : ''}
                onChange={e => setCustomIncInput(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-14 px-2 py-0.5 rounded border font-mono text-center focus:outline-none"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              />
            </label>
            <button
              type="button"
              onClick={applyCustomTime}
              className="px-3 py-1 rounded-lg font-bold cursor-pointer"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentTextHex
              }}
            >
              Apply {Number.isFinite(customMinutesInput) ? Math.max(0, Math.round(customMinutesInput)) : 0}+{Number.isFinite(customIncInput) ? Math.max(0, Math.round(customIncInput)) : 0}
            </button>
            <button
              type="button"
              onClick={() => setShowCustomTime(false)}
              className="px-2.5 py-1 rounded-lg border font-semibold cursor-pointer"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex,
                color: theme.textSecondary
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const PlayContextualBoardBanners: React.FC<{
  shared: PlaySharedViewProps;
  maxWidthPx: number;
}> = ({ shared, maxWidthPx }) => {
  const {
    theme,
    settings,
    selectedVariant,
    isCustomMode,
    customState,
    gameOverResult,
    reviewPly,
    chess,
    opponentMode,
    playerColor,
    crazyhousePocket,
    selectedDropPiece,
    setSelectedDropPiece,
    selectedCustomDropPiece,
    setSelectedCustomDropPiece,
    isEvaluating,
    notationInputRef,
    notationText,
    setNotationText,
    notationError,
    setNotationError,
    notationSuggestions,
    isPlacingDuck,
    executeNotationMove,
    activeTurn,
    pendingHumanMove,
    setPendingHumanMove,
    confirmPendingHumanMove,
    inlineCoachVisible,
    inlineCoachMessage,
    tapAnnotationTool,
    setTapAnnotationTool,
    hintsEnabled,
    handleGetHint,
    setInlineHintDismissed,
    premoveQueue,
    isVsAI,
    handleUndoLastPremove,
    handleCancelPremoves
  } = shared;

  const hasCrazyhouse = selectedVariant === 'crazyhouse' && !isCustomMode && !gameOverResult && reviewPly === null;
  const hasCustomPocket = Boolean(isCustomMode && customState?.config.rules.allowDrops && customState.pockets && !gameOverResult && reviewPly === null);
  const hasProgressiveTurn = Boolean(isCustomMode && customState && (customState.progressivePliesRemaining ?? 1) > 1 && !gameOverResult && reviewPly === null);
  const hasNotation = Boolean(settings.notationInput);
  const hasConfirm = Boolean(pendingHumanMove);
  const hasInlineCoach = Boolean(inlineCoachVisible);
  const hasPremoves = premoveQueue.length > 0 && isVsAI;

  if (!hasCrazyhouse && !hasCustomPocket && !hasProgressiveTurn && !hasNotation && !hasConfirm && !hasInlineCoach && !hasPremoves) {
    return null;
  }

  return (
    <div
      className="flex flex-col gap-1.5 shrink-0"
      style={{ width: `${maxWidthPx}px`, maxWidth: '100%' }}
    >
      {hasProgressiveTurn && customState && (
        <div
          className="w-full rounded-xl border px-3 py-1 flex items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: `${theme.accentHex}14`,
            borderColor: `${theme.accentHex}45`,
            color: theme.textPrimary
          }}
        >
          <span className="font-bold text-[11px] uppercase tracking-wider" style={{ color: theme.accentHex }}>
            {customState.turn === 'w' ? 'White' : 'Black'} Multi-Move Turn
          </span>
          <span className="font-mono font-bold text-[11px]">
            {customState.progressivePliesRemaining} moves remaining
          </span>
        </div>
      )}
      {hasCustomPocket && customState?.pockets && (
        <div
          className="w-full rounded-xl border px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: theme.cardHex,
            borderColor: selectedCustomDropPiece ? theme.accentHex : theme.cardBorderHex
          }}
        >
          <span className="font-bold text-[11px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
            {selectedCustomDropPiece
              ? `Click highlighted square to drop ${selectedCustomDropPiece.toUpperCase()}`
              : 'Reserve Pocket'}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(() => {
              const turnColor = customState.turn;
              const canDropSide = opponentMode === 'local_2p' || turnColor === playerColor;
              const list = customState.pockets[turnColor] || [];
              const counts = new Map<string, number>();
              for (const pt of list) counts.set(pt, (counts.get(pt) || 0) + 1);
              if (counts.size === 0) {
                return (
                  <span className="text-[11px]" style={{ color: theme.textMutedHex }}>
                    Capture or open gate to unlock reserve drops
                  </span>
                );
              }
              return Array.from(counts.entries()).map(([pt, count]) => {
                const pieceCode = pt as NonNullable<typeof selectedCustomDropPiece>;
                const isSel = selectedCustomDropPiece === pieceCode;
                return (
                  <button
                    key={pt}
                    type="button"
                    disabled={!canDropSide || isEvaluating}
                    onClick={() => setSelectedCustomDropPiece(isSel ? null : pieceCode)}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-lg border font-mono font-bold transition hover:opacity-90 disabled:opacity-40 cursor-pointer"
                    style={{
                      backgroundColor: isSel ? `${theme.accentHex}25` : theme.cardSecondaryHex,
                      borderColor: isSel ? theme.accentHex : theme.cardBorderHex,
                      color: theme.textPrimary
                    }}
                    title={`Drop reserve ${pt.toUpperCase()}`}
                  >
                    <span className="w-4 h-4">
                      <ChessPieceIcon type={pieceCode} color={turnColor} set={settings.pieceSet} />
                    </span>
                    <span className="text-[11px]">×{count}</span>
                  </button>
                );
              });
            })()}
          </div>
        </div>
      )}
      {hasCrazyhouse && (
        <div
          className="w-full rounded-xl border px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: theme.cardHex,
            borderColor: selectedDropPiece ? theme.accentHex : theme.cardBorderHex
          }}
        >
          <span className="font-bold text-[11px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
            {selectedDropPiece
              ? `Click empty square to drop ${selectedDropPiece.toUpperCase()}`
              : 'Crazyhouse Pocket'}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['q', 'r', 'b', 'n', 'p'] as const).map(pt => {
              const turnColor = chess.turn();
              const canDropSide = opponentMode === 'local_2p' || turnColor === playerColor;
              const count = crazyhousePocket[turnColor].filter(p => p === pt).length;
              if (count === 0) return null;
              const isSel = selectedDropPiece === pt;
              return (
                <button
                  key={pt}
                  type="button"
                  disabled={!canDropSide || isEvaluating}
                  onClick={() => setSelectedDropPiece(isSel ? null : pt)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-lg border font-mono font-bold transition hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  style={{
                    backgroundColor: isSel ? `${theme.accentHex}25` : theme.cardSecondaryHex,
                    borderColor: isSel ? theme.accentHex : theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                  title={`Drop captured ${pt.toUpperCase()}`}
                >
                  <span className="w-4 h-4">
                    <ChessPieceIcon type={pt} color={turnColor} set={settings.pieceSet} />
                  </span>
                  <span className="text-[11px]">×{count}</span>
                </button>
              );
            })}
            {crazyhousePocket[chess.turn()].length === 0 && (
              <span className="text-[11px]" style={{ color: theme.textMutedHex }}>
                Capture a piece to add it to reserve
              </span>
            )}
          </div>
        </div>
      )}

      {hasNotation && (
        <form
          onSubmit={e => {
            e.preventDefault();
            executeNotationMove(notationText);
          }}
          className="w-full rounded-xl border p-2 flex flex-col gap-1.5"
          style={{
            backgroundColor: theme.cardHex,
            borderColor: notationError ? '#f43f5e' : theme.cardBorderHex
          }}
        >
          <div className="flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
            <input
              ref={notationInputRef}
              type="text"
              value={notationText}
              onChange={e => {
                setNotationText(e.target.value);
                if (notationError) setNotationError(null);
              }}
              onKeyDown={e => {
                if (e.key === 'Tab' && notationSuggestions.length > 0) {
                  e.preventDefault();
                  setNotationText(notationSuggestions[0]);
                  setNotationError(null);
                }
              }}
              disabled={!!gameOverResult}
              aria-label="Type chess move notation"
              placeholder={
                isPlacingDuck
                  ? 'Type square for Rubber Duck (e.g. d5)...'
                  : 'Type move notation (e.g. e4, Nf3, O-O, e2e4)...'
              }
              className="flex-1 min-w-0 bg-transparent text-xs font-mono font-semibold focus:outline-none"
              style={{ color: theme.textPrimary }}
            />
            <button
              type="submit"
              disabled={!notationText.trim() || !!gameOverResult}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition hover:opacity-90 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentTextHex
              }}
            >
              <CornerDownLeft className="w-3 h-3" />
              <span>Play</span>
            </button>
          </div>
          {(notationError || notationSuggestions.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              {notationError ? (
                <span className="font-semibold text-rose-400">{notationError}</span>
              ) : (
                <span className="font-mono" style={{ color: theme.textMutedHex }}>
                  Tab to autocomplete · {activeTurn === 'w' ? 'White' : 'Black'} to move
                </span>
              )}
              {notationSuggestions.length > 0 && (
                <HorizontalScrollRow ariaLabel="Notation suggestions" fadeColor={theme.cardHex} className="gap-1">
                  {notationSuggestions.map(sug => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => executeNotationMove(sug)}
                      className="px-2 py-0.5 rounded border font-mono font-bold transition hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: theme.cardSecondaryHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.accentHex
                      }}
                    >
                      {sug}
                    </button>
                  ))}
                </HorizontalScrollRow>
              )}
            </div>
          )}
        </form>
      )}

      {hasConfirm && pendingHumanMove && (
        <div
          data-testid="desktop-confirm-move-bar"
          className="w-full flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.14)',
            borderColor: 'rgba(245, 158, 11, 0.55)',
            color: theme.textPrimary
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold">Confirm:</span>
            <span className="font-mono font-extrabold text-sm">{pendingHumanMove.san}</span>
            <span className="text-[11px]" style={{ color: theme.textMutedHex }}>
              (Esc)
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPendingHumanMove(null)}
              className="px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90 cursor-pointer"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              onClick={confirmPendingHumanMove}
              className="px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 hover:opacity-95 cursor-pointer"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentTextHex
              }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>Confirm</span>
            </button>
          </div>
        </div>
      )}

      {hasInlineCoach && (
        <div
          data-testid="desktop-inline-coach-strip"
          className="w-full flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl border text-xs"
          style={{
            backgroundColor: `${theme.accentHex}10`,
            borderColor: `${theme.accentHex}38`,
            color: theme.textPrimary
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <GraduationCap className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
            <div className="min-w-0 truncate font-medium">{inlineCoachMessage}</div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setTapAnnotationTool(t => (t === 'off' ? 'arrow' : 'off'))}
              aria-pressed={tapAnnotationTool !== 'off'}
              className="px-2 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90 whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: tapAnnotationTool !== 'off' ? `${theme.accentHex}22` : theme.cardSecondaryHex,
                borderColor: tapAnnotationTool !== 'off' ? theme.accentHex : theme.cardBorderHex,
                color: tapAnnotationTool !== 'off' ? theme.accentHex : theme.textSecondary
              }}
            >
              <Pencil className="w-3 h-3" />
              <span>Annotate</span>
            </button>
            {hintsEnabled && (
              <button
                type="button"
                onClick={handleGetHint}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-90 whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: theme.accentHex,
                  color: theme.accentTextHex
                }}
              >
                <Sparkles className="w-3 h-3" />
                <span>Nudge</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setInlineHintDismissed(true)}
              aria-label="Dismiss coach hint"
              className="w-7 h-7 rounded-lg flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer"
              style={{ color: theme.textSecondary }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {hasPremoves && (
        <div
          data-testid="premove-queue-bar"
          className="w-full flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs"
          style={{
            backgroundColor: 'rgba(244, 63, 94, 0.12)',
            borderColor: 'rgba(244, 63, 94, 0.45)',
            color: theme.textPrimary
          }}
        >
          <div className="flex items-center gap-2 font-mono min-w-0">
            <FastForward className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="font-bold whitespace-nowrap">
              {premoveQueue.length} {premoveQueue.length === 1 ? 'Premove' : 'Premoves'}:
            </span>
            <span className="text-rose-300 font-semibold truncate">
              {premoveQueue.map((p, idx) => `${idx + 1}.${p.from}→${p.to}`).join(' ')}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {premoveQueue.length > 1 && (
              <button
                type="button"
                onClick={handleUndoLastPremove}
                className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-500/15 text-rose-200 border border-rose-500/35 hover:bg-rose-500/25 transition whitespace-nowrap cursor-pointer"
              >
                Undo Last
              </button>
            )}
            <button
              type="button"
              onClick={handleCancelPremoves}
              className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 transition whitespace-nowrap cursor-pointer"
            >
              Clear All (Esc)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const PlayActionToolbar: React.FC<{
  shared: PlaySharedViewProps;
  compact?: boolean;
}> = ({ shared, compact = false }) => {
  const {
    theme,
    hintsEnabled,
    undosEnabled,
    gameOverResult,
    analyzedMoves,
    isEvaluating,
    isTimeless,
    clockRunning,
    clockPaused,
    setClockPaused,
    setIsFlipped,
    opponentMode,
    activeTurn,
    playerColor,
    handleGetHint,
    handleTakeback,
    handleRequestDraw,
    finishGame
  } = shared;

  return (
    <div
      className={`grid grid-cols-6 shrink-0 ${compact ? 'p-1.5 gap-0.5 min-[900px]:gap-1' : 'p-2 gap-1'}`}
      style={{
        borderBottom: `1px solid ${theme.cardBorderHex}`
      }}
    >
      <button
        type="button"
        onClick={handleGetHint}
        disabled={!hintsEnabled || !!gameOverResult}
        className={`gm-3d-tile flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg font-semibold transition hover:opacity-80 disabled:opacity-35 whitespace-nowrap cursor-pointer ${
          compact ? 'px-0.5 text-[9.5px] min-[900px]:px-1 min-[900px]:text-[11px]' : 'px-1 text-[11px]'
        }`}
        style={{ color: theme.textPrimary }}
        title={hintsEnabled ? 'Engine Hint' : 'Hints disabled'}
      >
        <Sparkles className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
        <span>Hint</span>
      </button>

      <button
        type="button"
        onClick={handleTakeback}
        disabled={!undosEnabled || !!gameOverResult || analyzedMoves.length === 0 || isEvaluating}
        className={`gm-3d-tile flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg font-semibold transition hover:opacity-80 disabled:opacity-35 whitespace-nowrap cursor-pointer ${
          compact ? 'px-0.5 text-[9.5px] min-[900px]:px-1 min-[900px]:text-[11px]' : 'px-1 text-[11px]'
        }`}
        style={{ color: theme.textPrimary }}
        title={undosEnabled ? 'Takeback last move' : 'Undos disabled'}
      >
        <Undo2 className="w-3.5 h-3.5" style={{ color: theme.textSecondary }} />
        <span>Undo</span>
      </button>

      <button
        type="button"
        onClick={() => setIsFlipped(f => !f)}
        className={`gm-3d-tile flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg font-semibold transition hover:opacity-80 whitespace-nowrap cursor-pointer ${
          compact ? 'px-0.5 text-[9.5px] min-[900px]:px-1 min-[900px]:text-[11px]' : 'px-1 text-[11px]'
        }`}
        style={{ color: theme.textPrimary }}
        title="Flip Board"
      >
        <ArrowUpDown className="w-3.5 h-3.5" style={{ color: theme.textSecondary }} />
        <span>Flip</span>
      </button>

      <button
        type="button"
        onClick={() => setClockPaused(p => !p)}
        disabled={isTimeless || !clockRunning || !!gameOverResult}
        className={`gm-3d-tile flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg font-semibold transition hover:opacity-80 disabled:opacity-40 whitespace-nowrap cursor-pointer ${
          compact ? 'px-0.5 text-[9.5px] min-[900px]:px-1 min-[900px]:text-[11px]' : 'px-1 text-[11px]'
        }`}
        style={{ color: clockPaused ? theme.accentHex : theme.textPrimary }}
        title={clockPaused ? 'Resume Clock' : 'Pause Clock'}
      >
        {clockPaused ? (
          <Play className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
        ) : (
          <Pause className="w-3.5 h-3.5" style={{ color: theme.textSecondary }} />
        )}
        <span>{clockPaused ? 'Play' : 'Pause'}</span>
      </button>

      <button
        type="button"
        onClick={handleRequestDraw}
        disabled={!!gameOverResult}
        className={`gm-3d-tile flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg font-semibold transition hover:opacity-80 text-amber-500 disabled:opacity-40 whitespace-nowrap cursor-pointer ${
          compact ? 'px-0.5 text-[9.5px] min-[900px]:px-1 min-[900px]:text-[11px]' : 'px-1 text-[11px]'
        }`}
        title="Request Draw"
      >
        <Handshake className="w-3.5 h-3.5 text-amber-500" />
        <span>Draw</span>
      </button>

      <button
        type="button"
        onClick={() =>
          finishGame(
            (opponentMode === 'local_2p' ? activeTurn : playerColor) === 'w' ? '0-1' : '1-0',
            'resignation'
          )
        }
        disabled={!!gameOverResult}
        className={`gm-3d-tile flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg font-semibold transition hover:opacity-80 text-rose-500 disabled:opacity-40 whitespace-nowrap cursor-pointer ${
          compact ? 'px-0.5 text-[9.5px] min-[900px]:px-1 min-[900px]:text-[11px]' : 'px-1 text-[11px]'
        }`}
        title="Resign Match"
      >
        <Flag className="w-3.5 h-3.5 text-rose-500" />
        <span>Resign</span>
      </button>
    </div>
  );
};

export const PlayMovesLedgerBody: React.FC<{ shared: PlaySharedViewProps }> = ({ shared }) => {
  const {
    theme,
    analyzedMoves,
    reviewPly,
    setReviewPly,
    liveEvalAllowed
  } = shared;

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-0.5 font-mono text-xs tabular-nums">
        {analyzedMoves.length === 0 ? (
          <div className="h-full min-h-[120px] flex items-center justify-center text-center px-3 text-xs" style={{ color: theme.textMutedHex }}>
            Drag or click a piece on the board to begin.
          </div>
        ) : (
          Array.from({ length: Math.ceil(analyzedMoves.length / 2) }).map((_, movePairIdx) => {
            const whiteIdx = movePairIdx * 2;
            const blackIdx = movePairIdx * 2 + 1;
            const whiteMove = analyzedMoves[whiteIdx];
            const blackMove = analyzedMoves[blackIdx];
            const activePly = reviewPly ?? analyzedMoves.length;

            return (
              <div
                key={movePairIdx}
                className="flex items-center py-1 px-1.5 rounded"
                style={{ backgroundColor: movePairIdx % 2 === 1 ? theme.surfaceHoverHex : 'transparent' }}
              >
                <span className="w-7 shrink-0 font-bold" style={{ color: theme.textMutedHex }}>
                  {movePairIdx + 1}.
                </span>
                <button
                  type="button"
                  disabled={!whiteMove}
                  onClick={() => setReviewPly(whiteIdx + 1 >= analyzedMoves.length ? null : whiteIdx + 1)}
                  className="flex-1 min-w-0 text-left font-bold px-1.5 py-0.5 rounded transition disabled:cursor-default inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: activePly === whiteIdx + 1 ? `${theme.accentHex}25` : 'transparent',
                    color: activePly === whiteIdx + 1 ? theme.accentHex : theme.textPrimary
                  }}
                >
                  {liveEvalAllowed && whiteMove && !whiteMove.pending && (
                    <MoveClassificationBadge type={whiteMove.classification} size="xs" />
                  )}
                  <span className="truncate">{whiteMove?.san}</span>
                </button>
                {blackMove ? (
                  <button
                    type="button"
                    onClick={() => setReviewPly(blackIdx + 1 >= analyzedMoves.length ? null : blackIdx + 1)}
                    className="flex-1 min-w-0 text-left font-bold px-1.5 py-0.5 rounded transition disabled:cursor-default inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: activePly === blackIdx + 1 ? `${theme.accentHex}25` : 'transparent',
                      color: activePly === blackIdx + 1 ? theme.accentHex : theme.textSecondary
                    }}
                  >
                    {liveEvalAllowed && !blackMove.pending && (
                      <MoveClassificationBadge type={blackMove.classification} size="xs" />
                    )}
                    <span className="truncate">{blackMove?.san}</span>
                  </button>
                ) : (
                  <span className="flex-1" />
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Step Controls */}
      {analyzedMoves.length > 0 && (
        <div
          className="flex items-center justify-between gap-1.5 px-3 py-2 border-t shrink-0"
          style={{ borderColor: theme.cardBorderHex }}
        >
          <button
            type="button"
            onClick={() => setReviewPly(0)}
            aria-label="Jump to start position"
            className="flex-1 flex items-center justify-center py-1.5 rounded-lg border hover:opacity-80 transition cursor-pointer"
            style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setReviewPly(Math.max(0, (reviewPly ?? analyzedMoves.length) - 1))}
            aria-label="Step back one move"
            className="flex-1 flex items-center justify-center py-1.5 rounded-lg border hover:opacity-80 transition cursor-pointer"
            style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = Math.min(analyzedMoves.length, (reviewPly ?? analyzedMoves.length) + 1);
              setReviewPly(next >= analyzedMoves.length ? null : next);
            }}
            aria-label="Step forward one move"
            className="flex-1 flex items-center justify-center py-1.5 rounded-lg border hover:opacity-80 transition cursor-pointer"
            style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setReviewPly(null)}
            aria-label="Jump to live position"
            className="flex-1 flex items-center justify-center py-1.5 rounded-lg border hover:opacity-80 transition cursor-pointer"
            style={{
              backgroundColor: reviewPly !== null ? theme.accentHex : theme.cardSecondaryHex,
              borderColor: reviewPly !== null ? theme.accentHex : theme.cardBorderHex,
              color: reviewPly !== null ? theme.accentTextHex : theme.textPrimary
            }}
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export const PlayFenPgnFooter: React.FC<{ shared: PlaySharedViewProps }> = ({ shared }) => {
  const {
    theme,
    isCustomMode,
    chess,
    analyzedMoves,
    showFenTools,
    setShowFenTools,
    fenInput,
    setFenInput,
    fenStatus,
    setFenStatus,
    copiedFen,
    copiedPgn,
    handleCopyFen,
    handleCopyPgn,
    handleLoadFen
  } = shared;

  return (
    <div
      className="shrink-0 border-t flex flex-col"
      style={{ borderColor: theme.cardBorderHex }}
    >
      {showFenTools && !isCustomMode && (
        <form
          onSubmit={handleLoadFen}
          className="p-2.5 border-b flex flex-col gap-1.5 text-[11px]"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor: theme.cardBorderHex
          }}
        >
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={fenInput}
              onChange={e => setFenInput(e.target.value)}
              aria-label="Position FEN string"
              placeholder="Paste FEN position..."
              className="flex-1 min-w-0 px-2 py-1 rounded border font-mono text-[11px] focus:outline-none"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            />
            <button
              type="button"
              onClick={handleCopyFen}
              className="px-2 py-1 rounded border font-semibold whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            >
              {copiedFen ? 'Copied' : 'Copy'}
            </button>
            <button
              type="submit"
              className="px-2.5 py-1 rounded font-bold whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentTextHex
              }}
            >
              Load
            </button>
          </div>
          {fenStatus && (
            <span
              className={`text-[10px] font-semibold ${
                fenStatus.includes('Invalid') ? 'text-rose-400' : ''
              }`}
              style={fenStatus.includes('Invalid') ? undefined : { color: theme.accentHex }}
            >
              {fenStatus}
            </span>
          )}
        </form>
      )}

      <div className="flex items-center justify-between gap-2 px-3 py-2">
        {!isCustomMode ? (
          <button
            type="button"
            onClick={() => {
              setShowFenTools(s => !s);
              setFenInput(chess.fen());
              setFenStatus(null);
            }}
            className="flex-1 py-1.5 px-2.5 rounded-lg border text-xs font-semibold transition hover:opacity-85 whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: showFenTools ? `${theme.accentHex}18` : theme.cardSecondaryHex,
              borderColor: showFenTools ? theme.accentHex : theme.cardBorderHex,
              color: showFenTools ? theme.accentHex : theme.textSecondary
            }}
            title="Copy or load FEN position"
          >
            <Terminal className="w-3.5 h-3.5 shrink-0" />
            <span>FEN</span>
          </button>
        ) : (
          <span className="text-[11px] font-mono" style={{ color: theme.textMutedHex }}>
            Custom Board
          </span>
        )}

        <button
          type="button"
          onClick={handleCopyPgn}
          disabled={analyzedMoves.length === 0}
          className="flex-1 py-1.5 px-2.5 rounded-lg border text-xs font-semibold transition hover:opacity-85 disabled:opacity-40 whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor: theme.cardBorderHex,
            color: theme.accentHex
          }}
          title="Copy PGN notation"
        >
          {copiedPgn ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
          <span>{copiedPgn ? 'Copied PGN' : 'Copy PGN'}</span>
        </button>
      </div>
    </div>
  );
};

export const PlaySparringRetryCard: React.FC<{ shared: PlaySharedViewProps }> = ({ shared }) => {
  const {
    theme,
    pendingSparringRetry,
    lastSparringGrade,
    handleSparringRetryMove,
    handleSparringPlayOn,
    setHintArrow,
    setHintText
  } = shared;

  if (!pendingSparringRetry) return null;

  return (
    <div
      data-testid="live-sparring-panel"
      className="m-2.5 p-3 rounded-xl border flex flex-col gap-2 shrink-0"
      style={{
        backgroundColor: 'rgba(230, 145, 44, 0.12)',
        borderColor: '#E6912C'
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Swords className="w-4 h-4 shrink-0 text-amber-400" />
          <span className="font-display font-bold text-xs truncate" style={{ color: theme.textPrimary }}>
            Mistake Intercepted
          </span>
        </div>
        {lastSparringGrade && (
          <MoveClassificationBadge type={lastSparringGrade.classification} size="sm" showLabel />
        )}
      </div>

      <div className="text-xs leading-snug" style={{ color: theme.textPrimary }}>
        <span className="font-mono font-bold">{pendingSparringRetry.playedSan}</span>{' '}
        {pendingSparringRetry.evalLossCp > 0 && (
          <span className="font-mono tabular-nums text-amber-300">
            (-{(pendingSparringRetry.evalLossCp / 100).toFixed(1)})
          </span>
        )}
        {' · '}
        <span style={{ color: theme.textSecondary }}>{pendingSparringRetry.reason}</span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleSparringRetryMove}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition hover:opacity-90 whitespace-nowrap cursor-pointer"
          style={{
            backgroundColor: theme.accentHex,
            color: theme.accentTextHex
          }}
        >
          <Undo2 className="w-3 h-3" />
          <span>Try Better</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setHintArrow({
              from: pendingSparringRetry.bestMoveFrom,
              to: pendingSparringRetry.bestMoveTo
            });
            setHintText(
              `Sparring Coach suggests ${pendingSparringRetry.bestMoveSan}${
                pendingSparringRetry.pvSan.length > 0
                  ? ` (${pendingSparringRetry.pvSan.slice(0, 3).join(' ')})`
                  : ''
              }`
            );
          }}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition hover:opacity-85 whitespace-nowrap cursor-pointer"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor: theme.cardBorderHex,
            color: theme.textPrimary
          }}
        >
          <Sparkles className="w-3 h-3" style={{ color: theme.accentHex }} />
          <span>Best ({pendingSparringRetry.bestMoveSan})</span>
        </button>
        <button
          type="button"
          onClick={handleSparringPlayOn}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition hover:opacity-85 whitespace-nowrap cursor-pointer"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor: theme.cardBorderHex,
            color: theme.textSecondary
          }}
        >
          <Play className="w-3 h-3" />
          <span>Play On</span>
        </button>
      </div>
    </div>
  );
};

export const PlayCoachRulesPanel: React.FC<{ shared: PlaySharedViewProps }> = ({ shared }) => {
  const {
    theme,
    sparringMode,
    isVsAI,
    selectedVariant,
    activeCustomConfig,
    isCustomMode,
    selectedBot,
    lastSparringGrade,
    pendingSparringRetry,
    opponentMode,
    activeCoach,
    coachLesson,
    loadingCoachDeep,
    coachDeepError,
    loadingCoachOffline,
    coachHintStep,
    handleAskCoachDeepLive,
    handleUseLocalDeepLive,
    handleCoachStepHint,
    undosEnabled,
    gameOverResult,
    isEvaluating,
    chess,
    playerColor,
    handleTakeback,
    setHintArrow,
    setHintText,
    hintText,
    hintsEnabled,
    liveTipsEnabled,
    liveEvalAllowed,
    liveCoachTip,
    showThreats,
    threatenedSquares,
    activeTitle,
    variantDef,
    detectedOpening
  } = shared;

  const hasVariantCard = selectedVariant !== 'standard' || Boolean(activeCustomConfig);
  const hasSparringSummary =
    sparringMode && isVsAI && selectedVariant === 'standard' && !activeCustomConfig && !isCustomMode && !pendingSparringRetry;
  const hasCoachCard = opponentMode === 'coach' && !isCustomMode;
  const hasHintBanner = Boolean(hintText && hintsEnabled);
  const hasLiveTip = Boolean(liveTipsEnabled && liveEvalAllowed && opponentMode !== 'coach' && liveCoachTip);
  const hasThreatBanner = Boolean(showThreats && liveEvalAllowed && threatenedSquares.length > 0);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-2.5">
      {hasSparringSummary && (
        <div
          data-testid="live-sparring-panel"
          className="rounded-xl p-3 border flex flex-col gap-2"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor: `${theme.accentHex}55`
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Swords className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
              <span className="font-display font-bold text-xs truncate" style={{ color: theme.textPrimary }}>
                Live Sparring
              </span>
            </div>
            {lastSparringGrade && (
              <div className="flex items-center gap-1.5 shrink-0">
                <MoveClassificationBadge type={lastSparringGrade.classification} size="sm" showLabel />
                <span className="font-mono text-xs font-bold tabular-nums" style={{ color: theme.textPrimary }}>
                  {lastSparringGrade.san} · {lastSparringGrade.moveAccuracy}%
                </span>
              </div>
            )}
          </div>
          <p className="text-[11px] leading-snug" style={{ color: theme.textSecondary }}>
            Instant move grades active · Varied openings · Mistakes pause so you can retry before {selectedBot.name} replies.
          </p>
        </div>
      )}

      {hasCoachCard && (
        <div
          data-testid="live-coach-panel"
          className="rounded-xl p-3 border flex flex-col gap-2.5"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor:
              coachLesson &&
              (coachLesson.classification === 'blunder' ||
                coachLesson.classification === 'mistake' ||
                coachLesson.classification === 'missed_win')
                ? '#E6912C'
                : `${theme.accentHex}55`
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <GraduationCap className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
              <span className="font-display font-bold text-xs truncate">Coach {activeCoach.name} · Live Tutor</span>
            </div>
            {coachLesson && (
              <span className="font-mono text-[11px] font-bold tabular-nums whitespace-nowrap" style={{ color: theme.accentHex }}>
                {coachLesson.moveAccuracy}% · {coachLesson.evalLabel}
              </span>
            )}
          </div>

          {!coachLesson ? (
            <div className="text-xs leading-relaxed space-y-1" style={{ color: theme.textSecondary }}>
              <p style={{ color: theme.textPrimary }}>{activeCoach.voiceGreeting}</p>
              <p className="text-[11px]" style={{ color: theme.textMutedHex }}>
                {activeCoach.archetypeLabel} · {activeCoach.openingPreference}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <MoveClassificationBadge type={coachLesson.classification} size="md" showLabel />
                  <span className="font-mono font-bold text-sm" style={{ color: theme.textPrimary }}>
                    {coachLesson.san}
                  </span>
                </div>
                <span className="text-[11px] font-mono" style={{ color: theme.textMutedHex }}>
                  Best: <strong style={{ color: theme.textPrimary }}>{coachLesson.bestMoveSan}</strong>
                </span>
              </div>

              <p className="leading-relaxed" style={{ color: theme.textPrimary }}>
                {coachLesson.mover === 'ai' && coachLesson.opponentIntent
                  ? `${selectedBot.name} played ${coachLesson.san}: ${coachLesson.opponentIntent}`
                  : coachLesson.commentary}
              </p>

              {coachLesson.opponentReplyNote && (
                <div
                  className="px-2.5 py-1.5 rounded-lg border text-[11px]"
                  style={{
                    backgroundColor: theme.cardHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textSecondary
                  }}
                >
                  {coachLesson.opponentReplyNote}
                </div>
              )}

              {coachLesson.pvSan.length > 0 && (
                <div className="font-mono text-[11px]" style={{ color: theme.textSecondary }}>
                  Line: {coachLesson.pvSan.join(' ')}
                </div>
              )}

              {coachLesson.threats.length > 0 && (
                <div
                  className="px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-1.5"
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.10)',
                    borderColor: 'rgba(245, 158, 11, 0.35)',
                    color: theme.textPrimary
                  }}
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    Attacked: <strong className="font-mono">{coachLesson.threats.join(', ')}</strong>
                  </span>
                </div>
              )}

              {coachLesson.aiDeepNote && (
                <div
                  className="p-2.5 rounded-lg border space-y-1 text-xs"
                  style={{
                    backgroundColor: theme.cardHex,
                    borderColor: theme.cardBorderHex
                  }}
                >
                  <div className="font-bold" style={{ color: theme.accentHex }}>
                    {coachLesson.aiDeepNote.headline}
                  </div>
                  <p style={{ color: theme.textPrimary }}>{coachLesson.aiDeepNote.whyMoveWorkedOrFailed}</p>
                  <p className="text-[11px]" style={{ color: theme.textSecondary }}>
                    <strong>Tip:</strong> {coachLesson.aiDeepNote.coachTip}
                  </p>
                </div>
              )}

              {(loadingCoachDeep || loadingCoachOffline) && !coachLesson.aiDeepNote && (
                <CoachCardSkeleton lines={2} label="Generating coach explanation" />
              )}

              {coachDeepError && (
                <div className="p-2 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs flex flex-col gap-1.5">
                  <span className="text-amber-200">{coachDeepError}</span>
                  <button
                    type="button"
                    onClick={handleUseLocalDeepLive}
                    disabled={loadingCoachOffline}
                    aria-busy={loadingCoachOffline || undefined}
                    className="self-start px-2.5 py-1 rounded-md border font-bold text-[11px] transition hover:opacity-85 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: theme.cardHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.accentHex
                    }}
                  >
                    Use Local Breakdown
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {undosEnabled &&
                  !gameOverResult &&
                  !isEvaluating &&
                  chess.turn() === playerColor &&
                  (coachLesson.classification === 'inaccuracy' ||
                    coachLesson.classification === 'mistake' ||
                    coachLesson.classification === 'missed_win' ||
                    coachLesson.classification === 'blunder') && (
                    <>
                      <button
                        type="button"
                        onClick={handleTakeback}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition hover:opacity-90 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: theme.accentHex,
                          color: theme.accentTextHex
                        }}
                      >
                        <Undo2 className="w-3 h-3" />
                        <span>Undo &amp; Retry</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHintArrow({
                            from: coachLesson.bestMoveFrom,
                            to: coachLesson.bestMoveTo
                          });
                          setHintText(
                            `Coach recommends ${coachLesson.bestMoveSan} (${coachLesson.pvSan.slice(0, 3).join(' ')})`
                          );
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition hover:opacity-85 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: theme.cardHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textPrimary
                        }}
                      >
                        <Sparkles className="w-3 h-3" style={{ color: theme.accentHex }} />
                        <span>Best Move</span>
                      </button>
                    </>
                  )}

                <button
                  type="button"
                  onClick={handleAskCoachDeepLive}
                  disabled={loadingCoachDeep}
                  aria-busy={loadingCoachDeep || undefined}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition hover:opacity-85 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: theme.cardHex,
                    borderColor: `${theme.accentHex}45`,
                    color: theme.accentHex
                  }}
                >
                  <Bot className="w-3 h-3" />
                  <span>Ask Coach Why</span>
                </button>
              </div>
            </div>
          )}

          {!gameOverResult && !isEvaluating && chess.turn() === playerColor && (
            <button
              type="button"
              onClick={handleCoachStepHint}
              className="w-full py-1.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
              <span>{coachHintStep === 0 ? 'Get Coach Idea (Step 1)' : 'Show Exact Move (Step 2)'}</span>
            </button>
          )}
        </div>
      )}

      {hasHintBanner && (
        <div
          className="px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2"
          style={{
            backgroundColor: `${theme.accentHex}15`,
            borderColor: `${theme.accentHex}45`,
            color: theme.textPrimary
          }}
        >
          <Sparkles className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
          <span>{hintText}</span>
        </div>
      )}

      {hasLiveTip && liveCoachTip && (
        <div
          className="px-3 py-2.5 rounded-xl border text-xs flex items-start gap-2.5"
          style={{
            backgroundColor:
              liveCoachTip.tone === 'warn'
                ? 'rgba(245, 158, 11, 0.12)'
                : liveCoachTip.tone === 'good'
                ? `${theme.accentHex}12`
                : theme.cardSecondaryHex,
            borderColor:
              liveCoachTip.tone === 'warn'
                ? 'rgba(245, 158, 11, 0.45)'
                : liveCoachTip.tone === 'good'
                ? `${theme.accentHex}40`
                : theme.cardBorderHex,
            color: theme.textPrimary
          }}
        >
          <Lightbulb
            className="w-4 h-4 shrink-0 mt-0.5"
            style={{
              color: liveCoachTip.tone === 'warn' ? '#f59e0b' : theme.accentHex
            }}
          />
          <div className="min-w-0">
            <div className="font-bold text-xs">{liveCoachTip.title}</div>
            <div className="text-[11px] leading-snug mt-0.5" style={{ color: theme.textSecondary }}>
              {liveCoachTip.body}
            </div>
          </div>
        </div>
      )}

      {hasThreatBanner && (
        <div
          className="px-3 py-2 rounded-xl border text-xs flex items-center gap-2"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.12)',
            borderColor: 'rgba(245, 158, 11, 0.45)',
            color: theme.textPrimary
          }}
        >
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
          <span>
            Watch out: <span className="font-mono font-bold text-amber-300">{threatenedSquares.join(', ')}</span> under attack
          </span>
        </div>
      )}

      {hasVariantCard && (
        <div
          className="rounded-xl p-3 border flex flex-col gap-1.5"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor: theme.cardBorderHex
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
              {activeTitle} Rules
            </span>
            <span className="text-xs font-mono font-bold" style={{ color: theme.accentHex }}>
              {activeCustomConfig
                ? `${activeCustomConfig.boardWidth}×${activeCustomConfig.boardHeight}`
                : '8×8'}
            </span>
          </div>
          {activeCustomConfig ? (
            <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary }}>
              {activeCustomConfig.description}
            </p>
          ) : (
            <ul className="space-y-1 text-xs" style={{ color: theme.textSecondary }}>
              {variantDef.specialRules.slice(0, 3).map((r, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span style={{ color: theme.accentHex }}>·</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Calm Rules & Opening Summary when no transient Coach/Tip card is active */}
      {!hasVariantCard && !hasSparringSummary && !hasCoachCard && !hasHintBanner && !hasLiveTip && !hasThreatBanner && (
        <div
          className="rounded-xl p-3 border flex flex-col gap-2 text-xs"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor: theme.cardBorderHex
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
              {activeTitle} · Match Rules
            </span>
            {detectedOpening && (
              <span className="font-mono text-[11px] font-bold" style={{ color: theme.accentHex }}>
                {detectedOpening.eco}
              </span>
            )}
          </div>
          <p className="leading-relaxed" style={{ color: theme.textSecondary }}>
            {detectedOpening
              ? `Detected Opening: ${detectedOpening.name}.`
              : 'Standard chess rules active. Request a Hint above or enable Live Coach Tips / Sparring from Assists.'}
          </p>
          {isVsAI && (
            <div className="pt-1 border-t text-[11px] flex items-center justify-between" style={{ borderColor: theme.cardBorderHex, color: theme.textMutedHex }}>
              <span>Opponent: {selectedBot.name}</span>
              <span className="font-mono font-bold">{selectedBot.elo} Elo</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const PlayModals: React.FC<{ shared: PlaySharedViewProps }> = ({ shared }) => {
  const {
    theme,
    settings,
    onUpdateSettings,
    isVsAI,
    effectiveBot,
    selectedBot,
    setSelectedBot,
    rawSelectedBotRef,
    selectedBotRef,
    showCharacterModal,
    setShowCharacterModal,
    setShowCustomElo,
    customEloInput,
    setCustomEloInput,
    adaptiveResolution,
    adaptivePosture,
    setAdaptivePosture,
    adaptivePostureRef,
    playerRapidElo,
    recentGames,
    defeatedBotIds,
    selectedVariant,
    activeCustomConfig,
    isCustomMode,
    chess,
    startFenForReplay,
    openingId,
    sidePreference,
    setSidePreference,
    playerColor,
    setPlayerColor,
    setIsFlipped,
    opponentMode,
    timeControlName,
    analyzedMoves,
    buildMoveTextFromList,
    startNewGame,
    gameOverResult,
    setGameOverResult,
    onRunGameReview
  } = shared;

  return (
    <>
      {gameOverResult && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="border rounded-2xl max-w-md w-full p-6 shadow-2xl text-center flex flex-col items-center gap-4 animate-modal-reveal"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
          >
            <div
              className="w-14 h-14 rounded-xl border flex items-center justify-center"
              style={{
                backgroundColor: `${theme.accentHex}18`,
                borderColor: `${theme.accentHex}40`,
                color: theme.accentHex
              }}
            >
              <Trophy className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-display text-2xl font-extrabold" style={{ color: theme.textPrimary }}>
                {gameOverResult.result === '1-0'
                  ? opponentMode === 'local_2p'
                    ? 'Player 1 (White) Won'
                    : playerColor === 'w'
                    ? 'Victory'
                    : 'White Won'
                  : gameOverResult.result === '0-1'
                  ? opponentMode === 'local_2p'
                    ? 'Player 2 (Black) Won'
                    : playerColor === 'b'
                    ? 'Victory'
                    : 'Black Won'
                  : 'Drawn Match'}
              </h3>
              <p className="text-xs mt-1 capitalize" style={{ color: theme.textSecondary }}>
                {gameOverResult.reason} · {analyzedMoves.length} moves played
              </p>
            </div>

            <div className="w-full flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const accW = calculateAccuracyFromMoves(analyzedMoves, 'w');
                  const accB = calculateAccuracyFromMoves(analyzedMoves, 'b');
                  const pgnText = isCustomMode
                    ? buildMoveTextFromList(analyzedMoves)
                    : chess.history().length === analyzedMoves.length
                    ? chess.pgn()
                    : buildMoveTextFromList(analyzedMoves);
                  const lastGame: GameHistoryItem = {
                    id: `game-${Date.now()}`,
                    date: new Date().toISOString().split('T')[0],
                    variant: selectedVariant,
                    playerColor,
                    opponentName:
                      opponentMode === 'local_2p'
                        ? 'Pass & Play (Local 2P)'
                        : opponentMode === 'coach'
                        ? `${selectedBot.name} (Coach)`
                        : selectedBot.name,
                    opponentElo: opponentMode === 'local_2p' ? 0 : selectedBot.elo,
                    timeControl: timeControlName,
                    result: gameOverResult.result,
                    reason: gameOverResult.reason as GameHistoryItem['reason'],
                    movesCount: analyzedMoves.length,
                    pgn: pgnText,
                    startFen: !isCustomMode ? startFenForReplay : undefined,
                    startCustomConfig: isCustomMode && activeCustomConfig ? activeCustomConfig : undefined,
                    accuracyWhite: accW,
                    accuracyBlack: accB,
                    playerAccuracy: playerColor === 'w' ? accW : accB,
                    blundersCount: analyzedMoves.filter(m => m.classification === 'blunder').length,
                    analyzedMoves
                  };
                  setGameOverResult(null);
                  onRunGameReview(lastGame);
                }}
                className="gm-3d-btn w-full py-2.5 rounded-xl font-bold text-xs tracking-wide transition flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
                style={{
                  backgroundColor: theme.accentHex,
                  color: theme.accentTextHex
                }}
              >
                <span className="gm-icon3d gm-icon-pulse">
                  <Sparkles className="w-4 h-4" />
                </span>
                <span>Open Post-Game Analysis</span>
              </button>

              <div className={opponentMode !== 'local_2p' ? 'grid grid-cols-2 gap-2' : 'w-full'}>
                <button
                  type="button"
                  onClick={() => startNewGame(selectedVariant, activeCustomConfig)}
                  className="w-full py-2.5 rounded-xl border font-semibold text-xs transition hover:opacity-80 cursor-pointer"
                  style={{
                    backgroundColor: isCustomMode ? theme.accentHex : theme.cardSecondaryHex,
                    borderColor: isCustomMode ? theme.accentHex : theme.cardBorderHex,
                    color: isCustomMode ? theme.accentTextHex : theme.textPrimary
                  }}
                >
                  Play Again
                </button>

                {opponentMode !== 'local_2p' && (
                  <button
                    type="button"
                    onClick={() => {
                      const swapped: PieceColor = playerColor === 'w' ? 'b' : 'w';
                      setSidePreference(swapped);
                      setPlayerColor(swapped);
                      setIsFlipped(swapped === 'b');
                      startNewGame(selectedVariant, activeCustomConfig, swapped);
                    }}
                    className="w-full py-2.5 rounded-xl border font-semibold text-xs transition hover:opacity-80 flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.textPrimary
                    }}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                    <span>Swap Colors</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <BotRosterModal
        isOpen={showCharacterModal && isVsAI}
        selectedBot={effectiveBot}
        customEloInput={customEloInput}
        sidePreference={sidePreference}
        adaptiveResolution={adaptiveResolution}
        adaptivePosture={adaptivePosture}
        playerRapidElo={playerRapidElo}
        recentGames={recentGames}
        defeatedBotIds={defeatedBotIds}
        onChangeCustomElo={elo => {
          setCustomEloInput(elo);
          if (selectedBot.isCustom) {
            const customBot = createCustomBotProfile(elo);
            rawSelectedBotRef.current = customBot;
            selectedBotRef.current = customBot;
            setSelectedBot(customBot);
          }
        }}
        onChangeAdaptivePosture={posture => {
          adaptivePostureRef.current = posture;
          setAdaptivePosture(posture);
        }}
        onSelectAndPlay={(chosenBot, chosenSide) => {
          rawSelectedBotRef.current = chosenBot;
          selectedBotRef.current = chosenBot;
          setSelectedBot(chosenBot);
          setShowCustomElo(Boolean(chosenBot.isCustom));
          if (isCoachBotId(chosenBot.id) && onUpdateSettings && chosenBot.id !== settings.activeCoachId) {
            onUpdateSettings({ ...settings, activeCoachId: chosenBot.id as CoachId });
          }
          setSidePreference(chosenSide);
          const resolved: PieceColor =
            chosenSide === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : chosenSide;
          setPlayerColor(resolved);
          setIsFlipped(opponentMode !== 'local_2p' && resolved === 'b');
          setShowCharacterModal(false);
          startNewGame(selectedVariant, activeCustomConfig, resolved, openingId, opponentMode);
        }}
        onClose={() => setShowCharacterModal(false)}
      />

      {shared.showSetupModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => shared.setShowSetupModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Play Match Setup"
        >
          <div
            className="w-full max-w-[540px] rounded-t-[24px] sm:rounded-2xl shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden animate-modal-reveal"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              color: theme.textPrimary
            }}
            onClick={e => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center pt-3 pb-1 shrink-0">
              <span className="w-8 h-1 rounded-full" style={{ backgroundColor: '#4A4843' }} />
            </div>
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
              style={{ borderColor: theme.cardBorderHex }}
            >
              <div>
                <h3 className="font-display text-base font-extrabold leading-tight">Play Setup</h3>
                <p className="text-[11px]" style={{ color: theme.textSecondary }}>
                  Bots, Fairy Engine, Variants &amp; Time Control
                </p>
              </div>
              <button
                type="button"
                onClick={() => shared.setShowSetupModal(false)}
                aria-label="Close Play Setup"
                className="w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer hover:opacity-80"
                style={{ backgroundColor: theme.cardHex, color: theme.textSecondary }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <PlayGroupedSetupPanel
                shared={shared}
                onDone={() => shared.setShowSetupModal(false)}
              />
            </div>
          </div>
        </div>
      )}

      <VariantPickerRadioModal
        isOpen={shared.showVariantModal}
        selectedVariant={selectedVariant}
        onSelectVariant={(variantId: VariantId) => {
          shared.setShowVariantModal(false);
          const resolved: PieceColor =
            isVsAI && sidePreference === 'random'
              ? Math.random() < 0.5
                ? 'w'
                : 'b'
              : playerColor;
          startNewGame(variantId, undefined, resolved, 'default', opponentMode);
        }}
        onClose={() => shared.setShowVariantModal(false)}
        theme={theme}
      />
    </>
  );
};

const FAIRY_ELO_STEPS = [600, 1000, 1400, 1800, 1950, 2200, 2600] as const;

export const PlayGroupedSetupPanel: React.FC<{
  shared: PlaySharedViewProps;
  onDone?: () => void;
}> = ({ shared, onDone }) => {
  const {
    theme,
    settings,
    onUpdateSettings,
    opponentMode,
    setOpponentMode,
    isVsAI,
    effectiveBot,
    selectedBot,
    setSelectedBot,
    rawSelectedBotRef,
    selectedBotRef,
    setShowCharacterModal,
    setShowCustomElo,
    customEloInput,
    setCustomEloInput,
    selectedVariant,
    activeCustomConfig,
    activeTitle,
    openingId,
    handleSelectOpeningStarter,
    sidePreference,
    setSidePreference,
    playerColor,
    setPlayerColor,
    setIsFlipped,
    selectedPresetId,
    timeControlName,
    applyTimePreset,
    showCustomTime,
    setShowCustomTime,
    customMinutesInput,
    setCustomMinutesInput,
    customIncInput,
    setCustomIncInput,
    applyCustomTime,
    assistPreset,
    applyAssistPreset,
    setAssistPreset,
    hintsEnabled,
    setHintsEnabled,
    undosEnabled,
    setUndosEnabled,
    liveTipsEnabled,
    setLiveTipsEnabled,
    showThreats,
    setShowThreats,
    setHintArrow,
    setHintText,
    setLiveCoachTip,
    setPendingHumanMove,
    sparringMode,
    setSparringMode,
    pendingSparringRetry,
    handleSparringPlayOn,
    setShowVariantModal,
    startNewGame
  } = shared;

  const [showCustomAssists, setShowCustomAssists] = useState(false);

  const isFairyMode = isVsAI && Boolean(selectedBot.isCustom);
  const setupSegment: 'bots' | 'fairy' | 'local' =
    opponentMode === 'local_2p' ? 'local' : isFairyMode ? 'fairy' : 'bots';

  const selectFairyElo = (elo: number) => {
    const clamped = Math.max(600, Math.min(MAX_AI_ELO, elo));
    const customBot = createCustomBotProfile(clamped);
    setOpponentMode('ai');
    setCustomEloInput(clamped);
    setShowCustomElo(true);
    rawSelectedBotRef.current = customBot;
    selectedBotRef.current = customBot;
    setSelectedBot(customBot);
  };

  const quickBots = useMemo(
    () =>
      [
        AI_BOT_PROFILES.find(b => b.id === 'bot_viktor'),
        AI_BOT_PROFILES.find(b => b.id === 'bot_selene'),
        AI_BOT_PROFILES.find(b => b.id === 'coach_mateo')
      ].filter((b): b is NonNullable<typeof b> => Boolean(b)),
    []
  );

  const sliderDisplayElo = Math.max(600, Math.min(2600, customEloInput || 1450));

  return (
    <div className="w-full max-w-[540px] mx-auto space-y-3.5 text-xs">
      {/* Segmented Opponent Source: Bots & Coaches | Fairy Engine */}
      <div
        role="tablist"
        aria-label="Opponent type"
        className="grid grid-cols-2 p-1 rounded-2xl gap-1"
        style={{ backgroundColor: theme.cardHex }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={setupSegment === 'bots'}
          onClick={() => {
            if (opponentMode === 'local_2p') setOpponentMode('ai');
            setShowCustomElo(false);
            if (selectedBot.isCustom) {
              const fallback = AI_BOT_PROFILES.find(b => b.id === 'bot_selene') || AI_BOT_PROFILES[0];
              rawSelectedBotRef.current = fallback;
              selectedBotRef.current = fallback;
              setSelectedBot(fallback);
            }
          }}
          className="min-h-[44px] px-3 rounded-xl font-bold flex items-center justify-center gap-2 transition cursor-pointer"
          style={{
            backgroundColor: setupSegment === 'bots' ? theme.accent2Hex : 'transparent',
            color: setupSegment === 'bots' ? theme.textPrimary : theme.textSecondary
          }}
        >
          <Bot className="w-4 h-4 shrink-0" style={{ color: setupSegment === 'bots' ? theme.accentHex : undefined }} />
          <span>Bots &amp; Coaches</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={setupSegment === 'fairy'}
          onClick={() => selectFairyElo(Math.max(600, customEloInput || 1450))}
          className="min-h-[44px] px-3 rounded-xl font-bold flex items-center justify-center gap-2 transition cursor-pointer"
          style={{
            backgroundColor: setupSegment === 'fairy' ? theme.accentTintHex || theme.cardSecondaryHex : 'transparent',
            color: setupSegment === 'fairy' ? theme.textPrimary : theme.textSecondary
          }}
        >
          <Cpu className="w-4 h-4 shrink-0" style={{ color: setupSegment === 'fairy' ? theme.accentHex : undefined }} />
          <span>Fairy Engine</span>
        </button>
      </div>

      {/* Opponent Card */}
      <div
        className="rounded-2xl p-3.5 space-y-3"
        style={{ backgroundColor: theme.cardHex }}
      >
        {setupSegment === 'fairy' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  Calibrated Engine Strength
                </div>
                <div className="text-sm font-display font-extrabold mt-0.5">
                  Fairy / Stockfish Elo
                </div>
              </div>
              <span
                className="font-mono font-extrabold text-base tabular-nums px-3 py-1.5 rounded-xl"
                style={{ backgroundColor: theme.accentTintHex || theme.cardSecondaryHex, color: theme.accentHex }}
              >
                {customEloInput >= 2600 ? `${customEloInput}+` : customEloInput}
              </span>
            </div>

            <input
              type="range"
              aria-label="Fairy Engine Elo slider"
              min={600}
              max={2600}
              step={50}
              value={sliderDisplayElo}
              onChange={e => selectFairyElo(Number(e.target.value))}
              className="w-full cursor-pointer accent-current h-2"
              style={{ color: theme.accentHex }}
            />

            <div className="grid grid-cols-7 gap-1">
              {FAIRY_ELO_STEPS.map(stepElo => {
                const active = customEloInput === stepElo || (stepElo === 2600 && customEloInput >= 2600);
                return (
                  <button
                    key={stepElo}
                    type="button"
                    onClick={() => selectFairyElo(stepElo)}
                    className="min-h-[38px] rounded-xl font-mono font-bold text-[10px] tabular-nums transition cursor-pointer"
                    style={{
                      backgroundColor: active ? theme.accentHex : theme.cardSecondaryHex,
                      color: active ? theme.accentTextHex : theme.textSecondary
                    }}
                  >
                    {stepElo === 2600 ? '2600+' : stepElo}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <BotCharacterAvatar
                  botId={effectiveBot.id}
                  elo={effectiveBot.elo}
                  isLocal2P={opponentMode === 'local_2p'}
                  size={42}
                />
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm truncate">
                    {opponentMode === 'local_2p' ? 'Pass & Play (Local 2P)' : effectiveBot.name}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums" style={{ color: theme.textSecondary }}>
                    {opponentMode === 'local_2p'
                      ? 'Shared board · Two human players'
                      : `${effectiveBot.elo} Elo · ${effectiveBot.styleLabel || effectiveBot.title}`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (opponentMode === 'local_2p') setOpponentMode('ai');
                  onDone?.();
                  setShowCharacterModal(true);
                }}
                className="min-h-[44px] px-3 rounded-xl font-bold text-xs shrink-0 cursor-pointer"
                style={{ backgroundColor: theme.cardSecondaryHex, color: theme.accentHex }}
              >
                All Bots
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {quickBots.map(bot => {
                const active = opponentMode !== 'local_2p' && selectedBot.id === bot.id;
                const modeForBot: OpponentMode = isCoachBotId(bot.id) ? 'coach' : 'ai';
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => {
                      setOpponentMode(modeForBot);
                      if (modeForBot === 'coach') applyAssistPreset('coach');
                      setShowCustomElo(false);
                      rawSelectedBotRef.current = bot;
                      selectedBotRef.current = bot;
                      setSelectedBot(bot);
                    }}
                    className="min-h-[44px] px-2.5 rounded-xl text-left transition cursor-pointer"
                    style={{
                      backgroundColor: active ? theme.accentTintHex || theme.cardSecondaryHex : theme.cardSecondaryHex,
                      color: active ? theme.textPrimary : theme.textSecondary
                    }}
                  >
                    <div className="font-bold text-[11px] truncate">{bot.name.split(' ')[0]}</div>
                    <div className="font-mono text-[10px] tabular-nums opacity-85">{bot.elo}</div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setOpponentMode('local_2p');
                  setShowCustomElo(false);
                }}
                className="min-h-[44px] px-2.5 rounded-xl text-left transition cursor-pointer"
                style={{
                  backgroundColor: opponentMode === 'local_2p' ? theme.accentTintHex || theme.cardSecondaryHex : theme.cardSecondaryHex,
                  color: opponentMode === 'local_2p' ? theme.textPrimary : theme.textSecondary
                }}
              >
                <div className="font-bold text-[11px] truncate">Pass &amp; Play</div>
                <div className="text-[10px] opacity-85">Local 2P</div>
              </button>
            </div>
          </div>
        )}

        <DlcPackBanner packId="maia3_79m" onOpenPacks={onDone} />
      </div>

      {/* Grouped Match Rules Card (Variant, Time, Color, Assists) */}
      <div
        className="rounded-2xl divide-y overflow-hidden"
        style={{ backgroundColor: theme.cardHex }}
      >
        {/* Variant Selector Row -> Opens Single-Column Radio Modal */}
        <button
          type="button"
          onClick={() => setShowVariantModal(true)}
          className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:opacity-90 transition cursor-pointer"
          style={{ borderColor: theme.cardBorderHex }}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
              Variant
            </div>
            <div className="text-sm font-bold truncate mt-0.5">{activeTitle}</div>
          </div>
          <span
            className="px-3 py-1.5 rounded-xl font-bold text-xs shrink-0"
            style={{ backgroundColor: theme.cardSecondaryHex, color: theme.accentHex }}
          >
            Choose
          </span>
        </button>

        {/* Time Control */}
        <div className="p-3.5 space-y-2" style={{ borderColor: theme.cardBorderHex }}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
              Time Control
            </span>
            <span className="font-mono font-bold text-xs tabular-nums" style={{ color: theme.accentHex }}>
              {timeControlName.replace(/(\d+)\+(\d+)/g, '$1 + $2')}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {TIME_PRESETS.map(p => {
              const active = selectedPresetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-label={p.unlimited ? 'Timeless (unlimited)' : p.label}
                  onClick={() => applyTimePreset(p.id)}
                  className="min-h-[42px] px-2 rounded-xl font-mono font-bold text-[11px] tabular-nums flex items-center justify-center cursor-pointer"
                  style={{
                    backgroundColor: active ? theme.accentTintHex || theme.cardSecondaryHex : theme.cardSecondaryHex,
                    color: active ? theme.textPrimary : theme.textSecondary
                  }}
                >
                  {p.unlimited ? (
                    <span className="text-lg leading-none font-bold" aria-hidden="true">
                      ∞
                    </span>
                  ) : (
                    p.label
                      .replace('Bullet ', '')
                      .replace('Blitz ', '')
                      .replace('Rapid ', '')
                      .replace(/(\d+)\+(\d+)/g, '$1 + $2')
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowCustomTime(o => !o)}
              className="min-h-[42px] px-2 rounded-xl font-bold text-[11px] col-span-4 cursor-pointer"
              style={{
                backgroundColor: selectedPresetId === 'custom' || showCustomTime ? theme.accentTintHex || theme.cardSecondaryHex : theme.cardSecondaryHex,
                color: selectedPresetId === 'custom' || showCustomTime ? theme.textPrimary : theme.textSecondary
              }}
            >
              {selectedPresetId === 'custom' ? `Custom ${timeControlName.replace(/^Custom\s*/i, '').replace(/(\d+)\+(\d+)/g, '$1 + $2')}` : 'Custom Minutes + Increment'}
            </button>
          </div>
          {showCustomTime && (
            <div className="grid grid-cols-3 gap-2 pt-1">
              <input
                type="number"
                aria-label="Custom minutes"
                min={0}
                max={180}
                value={Number.isFinite(customMinutesInput) ? customMinutesInput : ''}
                onChange={e => setCustomMinutesInput(e.target.value === '' ? 0 : Number(e.target.value))}
                className="min-h-[42px] px-2 rounded-xl font-mono font-bold text-center text-sm focus:outline-none"
                style={{ backgroundColor: theme.cardSecondaryHex, color: theme.textPrimary }}
              />
              <input
                type="number"
                aria-label="Custom increment seconds"
                min={0}
                max={60}
                value={Number.isFinite(customIncInput) ? customIncInput : ''}
                onChange={e => setCustomIncInput(e.target.value === '' ? 0 : Number(e.target.value))}
                className="min-h-[42px] px-2 rounded-xl font-mono font-bold text-center text-sm focus:outline-none"
                style={{ backgroundColor: theme.cardSecondaryHex, color: theme.textPrimary }}
              />
              <button
                type="button"
                onClick={applyCustomTime}
                className="min-h-[42px] px-3 rounded-xl font-bold text-xs cursor-pointer"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                Apply
              </button>
            </div>
          )}
        </div>

        {/* Play As (Side) */}
        {opponentMode !== 'local_2p' && (
          <div className="p-3.5 space-y-2" style={{ borderColor: theme.cardBorderHex }}>
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
              Play As
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: 'w' as const, label: 'White' },
                { id: 'random' as const, label: 'Random' },
                { id: 'b' as const, label: 'Black' }
              ]).map(s => {
                const active = sidePreference === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSidePreference(s.id);
                      const resolved: PieceColor = s.id === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : s.id;
                      setPlayerColor(resolved);
                      setIsFlipped(resolved === 'b');
                    }}
                    className="min-h-[44px] rounded-xl font-bold text-xs cursor-pointer"
                    style={{
                      backgroundColor: active ? theme.accentTintHex || theme.cardSecondaryHex : theme.cardSecondaryHex,
                      color: active ? theme.textPrimary : theme.textSecondary
                    }}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Assists & Opening Starter */}
        <div className="p-3.5 space-y-2.5" style={{ borderColor: theme.cardBorderHex }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
              Assists
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {isVsAI && selectedVariant === 'standard' && !activeCustomConfig && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={sparringMode}
                    onChange={e => {
                      const next = e.target.checked;
                      setSparringMode(next);
                      if (!next && pendingSparringRetry) handleSparringPlayOn();
                    }}
                    className="accent-current w-4 h-4 cursor-pointer"
                    style={{ color: theme.accentHex }}
                  />
                  <span>Live Sparring</span>
                </label>
              )}
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={showCustomAssists}
                  onChange={e => setShowCustomAssists(e.target.checked)}
                  className="accent-current w-4 h-4 cursor-pointer"
                  style={{ color: theme.accentHex }}
                />
                <span>Customize</span>
              </label>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['coach', 'standard', 'challenge'] as const).map(p => (
              <button
                key={p}
                type="button"
                onClick={() => applyAssistPreset(p)}
                className="min-h-[42px] rounded-xl font-bold capitalize cursor-pointer"
                style={{
                  backgroundColor: assistPreset === p ? theme.accentTintHex || theme.cardSecondaryHex : theme.cardSecondaryHex,
                  color: assistPreset === p ? theme.textPrimary : theme.textSecondary
                }}
              >
                {p}
              </button>
            ))}
          </div>

          {onUpdateSettings && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="font-semibold whitespace-nowrap" style={{ color: theme.textSecondary }}>
                Eval Bar Position
              </span>
              <div
                role="radiogroup"
                aria-label="Eval Bar Position"
                className="flex items-center gap-0.5 p-0.5 rounded-lg shrink-0"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  border: `1px solid ${theme.cardBorderHex}`
                }}
              >
                {([
                  { id: 'left', label: 'Left' },
                  { id: 'right', label: 'Right' },
                  { id: 'hidden', label: 'Hidden' }
                ] as const).map(opt => {
                  const active = settings.evalBarPosition === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        onUpdateSettings({
                          ...settings,
                          evalBarPosition: opt.id,
                          showLiveEval: opt.id !== 'hidden' ? true : settings.showLiveEval
                        });
                        setAssistPreset('custom');
                      }}
                      className="min-h-[36px] px-3 py-1 rounded-md text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                      style={
                        active
                          ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                          : { color: theme.textSecondary }
                      }
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {showCustomAssists && (
            <div
              className="rounded-xl p-3 space-y-2.5 border"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex
              }}
            >
              {onUpdateSettings && (
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-medium" style={{ color: theme.textPrimary }}>
                    Live Eval &amp; Badges (vs AI)
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.showLiveEval !== false}
                    onChange={e => {
                      onUpdateSettings({
                        ...settings,
                        showLiveEval: e.target.checked,
                        evalBarPosition:
                          e.target.checked && settings.evalBarPosition === 'hidden'
                            ? 'left'
                            : settings.evalBarPosition
                      });
                      if (!e.target.checked) setLiveCoachTip(null);
                      setAssistPreset('custom');
                    }}
                    className="accent-current w-4 h-4 cursor-pointer shrink-0"
                    style={{ color: theme.accentHex }}
                  />
                </label>
              )}

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="font-medium" style={{ color: theme.textPrimary }}>
                  Allow Hints
                </span>
                <input
                  type="checkbox"
                  checked={hintsEnabled}
                  onChange={e => {
                    setHintsEnabled(e.target.checked);
                    if (!e.target.checked) {
                      setHintArrow(null);
                      setHintText(null);
                    }
                    setAssistPreset('custom');
                  }}
                  className="accent-current w-4 h-4 cursor-pointer shrink-0"
                  style={{ color: theme.accentHex }}
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="font-medium" style={{ color: theme.textPrimary }}>
                  Allow Undos (Takeback)
                </span>
                <input
                  type="checkbox"
                  checked={undosEnabled}
                  onChange={e => {
                    setUndosEnabled(e.target.checked);
                    setAssistPreset('custom');
                  }}
                  className="accent-current w-4 h-4 cursor-pointer shrink-0"
                  style={{ color: theme.accentHex }}
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="font-medium" style={{ color: theme.textPrimary }}>
                  Live Coach Tips
                </span>
                <input
                  type="checkbox"
                  checked={liveTipsEnabled}
                  onChange={e => {
                    setLiveTipsEnabled(e.target.checked);
                    if (!e.target.checked) setLiveCoachTip(null);
                    setAssistPreset('custom');
                  }}
                  className="accent-current w-4 h-4 cursor-pointer shrink-0"
                  style={{ color: theme.accentHex }}
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="font-medium" style={{ color: theme.textPrimary }}>
                  Threat Alerts (!)
                </span>
                <input
                  type="checkbox"
                  checked={showThreats}
                  onChange={e => {
                    setShowThreats(e.target.checked);
                    setAssistPreset('custom');
                  }}
                  className="accent-current w-4 h-4 cursor-pointer shrink-0"
                  style={{ color: theme.accentHex }}
                />
              </label>

              {onUpdateSettings && (
                <>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-medium" style={{ color: theme.textPrimary }}>
                      Show Legal Move Dots
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.highlightLegalMoves}
                      onChange={e =>
                        onUpdateSettings({ ...settings, highlightLegalMoves: e.target.checked })
                      }
                      className="accent-current w-4 h-4 cursor-pointer shrink-0"
                      style={{ color: theme.accentHex }}
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-medium" style={{ color: theme.textPrimary }}>
                      Auto-Promote Queen
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(settings.autoQueen)}
                      onChange={e =>
                        onUpdateSettings({ ...settings, autoQueen: e.target.checked, autoQueenMigratedOff: true })
                      }
                      className="accent-current w-4 h-4 cursor-pointer shrink-0"
                      style={{ color: theme.accentHex }}
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-medium" style={{ color: theme.textPrimary }}>
                      Confirm Move
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(settings.confirmMove)}
                      onChange={e => {
                        onUpdateSettings({ ...settings, confirmMove: e.target.checked });
                        if (!e.target.checked) setPendingHumanMove(null);
                      }}
                      className="accent-current w-4 h-4 cursor-pointer shrink-0"
                      style={{ color: theme.accentHex }}
                    />
                  </label>

                  {opponentMode === 'local_2p' && (
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="font-medium" style={{ color: theme.textPrimary }}>
                        Auto-Flip 2P Board
                      </span>
                      <input
                        type="checkbox"
                        checked={!!settings.autoFlipLocal2P}
                        onChange={e =>
                          onUpdateSettings({ ...settings, autoFlipLocal2P: e.target.checked })
                        }
                        className="accent-current w-4 h-4 cursor-pointer shrink-0"
                        style={{ color: theme.accentHex }}
                      />
                    </label>
                  )}
                </>
              )}
            </div>
          )}

          {selectedVariant === 'standard' && !activeCustomConfig && (
            <label className="flex items-center justify-between gap-2 pt-1">
              <span className="font-semibold" style={{ color: theme.textSecondary }}>
                Opening
              </span>
              <select
                value={openingId}
                onChange={e => handleSelectOpeningStarter(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold max-w-[220px] focus:outline-none"
                style={{ backgroundColor: theme.cardSecondaryHex, color: theme.textPrimary }}
              >
                {OPENING_STARTERS.map(op => (
                  <option key={op.id} value={op.id} style={{ backgroundColor: theme.cardHex }}>
                    {op.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {/* Primary Play CTA (#4E78C9 in Studio Charcoal) */}
      <button
        type="button"
        onClick={() => {
          const resolved: PieceColor =
            opponentMode === 'local_2p'
              ? 'w'
              : sidePreference === 'random'
              ? Math.random() < 0.5
                ? 'w'
                : 'b'
              : sidePreference;
          setPlayerColor(resolved);
          setIsFlipped(opponentMode !== 'local_2p' && resolved === 'b');
          if (isCoachBotId(selectedBot.id) && onUpdateSettings && selectedBot.id !== settings.activeCoachId) {
            onUpdateSettings({ ...settings, activeCoachId: selectedBot.id as CoachId });
          }
          startNewGame(selectedVariant, activeCustomConfig, resolved, openingId, opponentMode);
          onDone?.();
        }}
        className="w-full min-h-[48px] rounded-2xl font-display font-extrabold text-sm flex items-center justify-center gap-2 transition hover:opacity-95 active:scale-[0.99] cursor-pointer"
        style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
      >
        <Play className="w-4 h-4 fill-current" />
        <span>Play {opponentMode === 'local_2p' ? 'Pass & Play' : effectiveBot.name}</span>
      </button>
    </div>
  );
};

export const VariantPickerRadioModal: React.FC<{
  isOpen: boolean;
  selectedVariant: VariantId;
  onSelectVariant: (variantId: VariantId) => void;
  onClose: () => void;
  theme: PlaySharedViewProps['theme'];
}> = ({ isOpen, selectedVariant, onSelectVariant, onClose, theme }) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CHESS_VARIANTS;
    return CHESS_VARIANTS.filter(
      v => v.name.toLowerCase().includes(q) || v.tagline.toLowerCase().includes(q)
    );
  }, [query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Choose Chess Variant"
    >
      <div
        className="w-full max-w-[540px] rounded-t-[24px] sm:rounded-2xl shadow-2xl max-h-[85dvh] flex flex-col overflow-hidden animate-modal-reveal"
        style={{ backgroundColor: theme.cardSecondaryHex, color: theme.textPrimary }}
        onClick={e => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-3 pb-1 shrink-0">
          <span className="w-8 h-1 rounded-full" style={{ backgroundColor: '#4A4843' }} />
        </div>
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: theme.cardBorderHex }}
        >
          <div>
            <h3 className="font-display text-base font-extrabold leading-tight">
              Choose Variant ({CHESS_VARIANTS.length})
            </h3>
            <p className="text-[11px]" style={{ color: theme.textSecondary }}>
              Single-column list · Select to load rules
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close variant selector"
            className="w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: theme.cardHex, color: theme.textSecondary }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b shrink-0" style={{ borderColor: theme.cardBorderHex }}>
          <div
            className="flex items-center gap-2 px-3 rounded-xl min-h-[44px]"
            style={{ backgroundColor: theme.cardHex }}
          >
            <Search className="w-4 h-4 shrink-0" style={{ color: theme.textMutedHex }} />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search variants (Chess960, Crazyhouse, Duck...)"
              aria-label="Search chess variants"
              className="flex-1 bg-transparent text-xs focus:outline-none"
              style={{ color: theme.textPrimary }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {filtered.map(v => {
            const active = selectedVariant === v.id;
            return (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelectVariant(v.id)}
                className="w-full min-h-[50px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition cursor-pointer"
                style={{
                  backgroundColor: active ? theme.accentTintHex || theme.cardSecondaryHex : theme.cardHex,
                  color: theme.textPrimary
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold leading-tight">{v.name}</div>
                  <div className="text-[11px] truncate mt-0.5" style={{ color: theme.textMutedHex }}>
                    {v.tagline}
                  </div>
                </div>
                <span
                  className="w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0"
                  style={{ borderColor: active ? theme.accentHex : theme.textMutedHex }}
                >
                  {active && (
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: theme.accentHex }}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

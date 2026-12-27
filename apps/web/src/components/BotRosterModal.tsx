import React, { useMemo, useState, useEffect } from 'react';
import {
  AI_BOT_PROFILES,
  BotCategory,
  BotPlayStyle,
  BotProfile,
  MAX_AI_ELO,
  MIN_AI_ELO,
  createCustomBotProfile
} from '../engine/chessEngine';
import { AdaptiveBotResolution, AdaptivePosture, resolveAdaptiveBot } from '../engine/adaptiveBot';
import { GameHistoryItem } from '../types/chess';
import { BotCharacterAvatar } from './BotCharacterAvatar';
import { DlcPackBanner } from './DlcPackBanner';
import { useAppTheme } from '../context/ThemeContext';
import {
  Crown,
  Play,
  Sliders,
  Sparkles,
  Swords,
  X,
  ChevronLeft,
  Info
} from 'lucide-react';

interface BotRosterModalProps {
  isOpen: boolean;
  selectedBot: BotProfile;
  customEloInput: number;
  sidePreference: 'w' | 'b' | 'random';
  adaptiveResolution: AdaptiveBotResolution;
  adaptivePosture: AdaptivePosture;
  playerRapidElo?: number;
  recentGames?: GameHistoryItem[];
  defeatedBotIds: string[];
  onChangeCustomElo: (elo: number) => void;
  onChangeAdaptivePosture: (posture: AdaptivePosture) => void;
  onSelectAndPlay: (bot: BotProfile, side: 'w' | 'b' | 'random') => void;
  onClose: () => void;
}

type CategoryFilter = 'all' | BotCategory;
type StyleFilter = 'all' | Exclude<BotPlayStyle, 'adaptive'>;

const CATEGORY_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All Bots' },
  { id: 'special', label: 'Adaptive & Custom' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'casual', label: 'Casual & Club' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'master', label: 'Master & Apex' }
];

const TIER_SECTIONS: { category: BotCategory; heading: string; rangeLabel: string }[] = [
  { category: 'special', heading: 'Coach Adaptive & Custom', rangeLabel: 'Dynamic Strength' },
  { category: 'beginner', heading: 'Beginner', rangeLabel: '250 – 550 Elo' },
  { category: 'casual', heading: 'Casual & Club', rangeLabel: '850 – 1250 Elo' },
  { category: 'intermediate', heading: 'Intermediate', rangeLabel: '1600 Elo Trio' },
  { category: 'advanced', heading: 'Advanced', rangeLabel: '1950 – 2150 Elo' },
  { category: 'master', heading: 'Master & Apex', rangeLabel: '2350 – 3600 Elo' }
];

const STYLE_FILTERS: { id: StyleFilter; label: string }[] = [
  { id: 'all', label: 'All Styles' },
  { id: 'aggressive', label: 'Aggressive' },
  { id: 'positional', label: 'Positional' },
  { id: 'tactical', label: 'Tactical' },
  { id: 'defensive', label: 'Defensive' },
  { id: 'endgame', label: 'Endgame' },
  { id: 'chaotic', label: 'Chaotic' }
];

export const BotRosterModal: React.FC<BotRosterModalProps> = ({
  isOpen,
  selectedBot,
  customEloInput,
  sidePreference,
  adaptiveResolution,
  adaptivePosture,
  playerRapidElo = 1450,
  recentGames = [],
  defeatedBotIds,
  onChangeCustomElo,
  onChangeAdaptivePosture,
  onSelectAndPlay,
  onClose
}) => {
  const { theme } = useAppTheme();
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [styleFilter, setStyleFilter] = useState<StyleFilter>('all');
  const [previewBotId, setPreviewBotId] = useState<string>(selectedBot.id);
  const [draftSide, setDraftSide] = useState<'w' | 'b' | 'random'>(sidePreference);
  const [showMobileDetails, setShowMobileDetails] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPreviewBotId(selectedBot.id);
      setDraftSide(sidePreference);
      setShowMobileDetails(false);
    }
  }, [isOpen, selectedBot.id, sidePreference]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showMobileDetails) {
          setShowMobileDetails(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showMobileDetails, onClose]);

  const defeatedSet = useMemo(() => new Set(defeatedBotIds), [defeatedBotIds]);

  const adaptiveByCoachId = useMemo(() => {
    const map = new Map<string, AdaptiveBotResolution>();
    for (const bot of AI_BOT_PROFILES) {
      if (!bot.isAdaptive) continue;
      if (bot.id === adaptiveResolution.bot.id) {
        map.set(bot.id, adaptiveResolution);
      } else {
        map.set(
          bot.id,
          resolveAdaptiveBot({
            playerRapidElo,
            recentGames,
            posture: adaptivePosture,
            coachId: bot.id
          })
        );
      }
    }
    return map;
  }, [adaptiveResolution, playerRapidElo, recentGames, adaptivePosture]);

  const resolvedBots = useMemo(() => {
    return AI_BOT_PROFILES.map(bot => {
      if (!bot.isAdaptive) return bot;
      return adaptiveByCoachId.get(bot.id)?.bot ?? bot;
    });
  }, [adaptiveByCoachId]);

  const customBot = useMemo(() => createCustomBotProfile(customEloInput), [customEloInput]);

  const previewBot: BotProfile = useMemo(() => {
    if (previewBotId === 'custom_elo') return customBot;
    return resolvedBots.find(b => b.id === previewBotId) || resolvedBots[0];
  }, [previewBotId, customBot, resolvedBots]);

  const previewAdaptiveResolution: AdaptiveBotResolution = useMemo(() => {
    return adaptiveByCoachId.get(previewBot.id) || adaptiveResolution;
  }, [adaptiveByCoachId, previewBot.id, adaptiveResolution]);

  const totalRosterCount = AI_BOT_PROFILES.length;
  const defeatedCount = useMemo(
    () => AI_BOT_PROFILES.filter(b => defeatedSet.has(b.id)).length,
    [defeatedSet]
  );

  if (!isOpen) return null;

  const visibleSections = TIER_SECTIONS.filter(
    sec => categoryFilter === 'all' || categoryFilter === sec.category
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col md:items-center md:justify-center md:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Play Bots Roster"
    >
      <div
        className="border-0 md:border md:rounded-2xl w-full h-full md:h-auto md:max-w-5xl md:max-h-[90vh] shadow-2xl animate-modal-reveal flex flex-col overflow-hidden"
        style={{
          backgroundColor: theme.cardHex,
          borderColor: theme.cardBorderHex,
          color: theme.textPrimary
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Top Header */}
        <div
          className="flex items-center justify-between gap-2.5 px-3.5 sm:px-5 py-3 border-b shrink-0 min-h-[52px]"
          style={{ borderColor: theme.cardBorderHex }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to match"
              className="md:hidden flex items-center justify-center min-w-[44px] min-h-[44px] -ml-1 rounded-lg transition hover:opacity-75 cursor-pointer"
              style={{ color: theme.textPrimary }}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base sm:text-lg font-extrabold tracking-tight truncate">
                  Play Bots
                </h3>
                <span
                  className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-mono font-bold tabular-nums"
                  style={{ color: '#eab308' }}
                >
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  <span>{defeatedCount}/{totalRosterCount}</span>
                </span>
              </div>
              <p className="text-[11px] truncate hidden sm:block" style={{ color: theme.textSecondary }}>
                Personalities &amp; Adaptive Coaches calibrated to your style.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close bot selector"
            className="hidden md:flex items-center justify-center p-2 rounded-lg border hover:opacity-80 transition shrink-0 cursor-pointer"
            style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Bar: Horizontal Scrollable Category Pills & Style Select */}
        <div
          className="px-3 sm:px-5 py-2 border-b flex items-center justify-between gap-2 shrink-0 overflow-x-auto"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            borderColor: theme.cardBorderHex
          }}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 py-0.5">
            {CATEGORY_TABS.map(tab => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className="px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: active ? theme.accentHex : 'transparent',
                    color: active ? theme.accentTextHex : theme.textSecondary,
                    border: active ? `1px solid ${theme.accentHex}` : `1px solid transparent`
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <label className="flex items-center gap-1.5 text-xs shrink-0 pl-1">
            <span className="hidden sm:inline" style={{ color: theme.textMutedHex }}>Style</span>
            <select
              value={styleFilter}
              onChange={e => setStyleFilter(e.target.value as StyleFilter)}
              aria-label="Filter bots by playing style"
              className="px-2 py-1 min-h-[36px] rounded-lg border text-xs font-semibold focus:outline-none cursor-pointer"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            >
              {STYLE_FILTERS.map(sf => (
                <option key={sf.id} value={sf.id} style={{ backgroundColor: theme.cardHex, color: theme.textPrimary }}>
                  {sf.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* MOBILE VIEW (< md): 3-Column Compact Avatar Grid with Sticky Bottom Challenge Bar */}
        <div className="flex-1 min-h-0 flex flex-col md:hidden overflow-hidden relative">
          <div className="flex-1 overflow-y-auto p-2.5 space-y-4 pb-28">
            <DlcPackBanner packId="maia3_79m" compact onOpenPacks={onClose} />
            {visibleSections.map(section => {
              const botsInSection = resolvedBots.filter(b => {
                if (b.category !== section.category) return false;
                if (styleFilter === 'all') return true;
                return b.playStyle === styleFilter;
              });

              const includeCustomCard =
                section.category === 'special' && (styleFilter === 'all' || styleFilter === 'balanced');

              if (botsInSection.length === 0 && !includeCustomCard) return null;

              return (
                <section key={section.category}>
                  <div className="flex items-baseline justify-between gap-2 px-1 mb-2">
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                      {section.heading}
                    </h4>
                    <span className="text-[11px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                      {section.rangeLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {botsInSection.map(bot => {
                      const isPreviewed = previewBot.id === bot.id;
                      const isDefeated = defeatedSet.has(bot.id);
                      const botAccent = bot.accentHex || theme.accentHex;

                      return (
                        <button
                          key={bot.id}
                          type="button"
                          onClick={() => setPreviewBotId(bot.id)}
                          className="flex flex-col items-center justify-between p-2 rounded-xl border text-center transition cursor-pointer relative min-h-[104px]"
                          style={{
                            backgroundColor: isPreviewed ? `${botAccent}18` : theme.cardSecondaryHex,
                            borderColor: isPreviewed ? botAccent : theme.cardBorderHex,
                            boxShadow: isPreviewed ? `0 0 0 1px ${botAccent}` : 'none'
                          }}
                        >
                          {isDefeated && (
                            <span
                              className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center bg-amber-500/20 text-amber-400"
                              title="Defeated"
                            >
                              <Crown className="w-2.5 h-2.5" />
                            </span>
                          )}

                          <div className="relative my-0.5">
                            <BotCharacterAvatar botId={bot.id} elo={bot.elo} size={42} />
                          </div>

                          <div className="w-full min-w-0 mt-1">
                            <div className="font-bold text-xs truncate leading-tight">
                              {bot.name}
                            </div>
                            <div
                              className="font-mono text-[11px] font-extrabold tabular-nums mt-0.5"
                              style={{ color: botAccent }}
                            >
                              {bot.elo}
                            </div>
                          </div>
                        </button>
                      );
                    })}

                    {includeCustomCard && (
                      <button
                        type="button"
                        onClick={() => setPreviewBotId('custom_elo')}
                        className="flex flex-col items-center justify-between p-2 rounded-xl border text-center transition cursor-pointer relative min-h-[104px]"
                        style={{
                          backgroundColor:
                            previewBot.id === 'custom_elo' ? `${theme.accentHex}18` : theme.cardSecondaryHex,
                          borderColor:
                            previewBot.id === 'custom_elo' ? theme.accentHex : theme.cardBorderHex,
                          boxShadow: previewBot.id === 'custom_elo' ? `0 0 0 1px ${theme.accentHex}` : 'none'
                        }}
                      >
                        <div className="relative my-0.5">
                          <BotCharacterAvatar botId="custom_elo" elo={customEloInput} size={42} />
                        </div>
                        <div className="w-full min-w-0 mt-1">
                          <div className="font-bold text-xs truncate leading-tight">
                            Custom
                          </div>
                          <div
                            className="font-mono text-[11px] font-extrabold tabular-nums mt-0.5"
                            style={{ color: theme.accentHex }}
                          >
                            {customEloInput}
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          {/* Sticky Bottom Thumb-Zone Challenge Bar (< md) */}
          <div
            className="absolute bottom-0 left-0 right-0 border-t p-2.5 space-y-2 z-10"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex
            }}
          >
            <div className="flex items-center justify-between gap-2">
              {/* Selected Bot Identity + Info Trigger */}
              <div className="flex items-center gap-2 min-w-0">
                <div className="shrink-0 rounded-lg overflow-hidden">
                  <BotCharacterAvatar botId={previewBot.id} elo={previewBot.elo} size={32} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="font-bold text-xs truncate">{previewBot.name}</span>
                    <span
                      className="font-mono text-[11px] font-extrabold tabular-nums shrink-0"
                      style={{ color: previewBot.accentHex || theme.accentHex }}
                    >
                      {previewBot.elo}
                    </span>
                  </div>
                  <div className="text-[10px] truncate" style={{ color: theme.textSecondary }}>
                    {previewBot.title} · {previewBot.styleLabel || 'Balanced'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMobileDetails(true)}
                  aria-label="View bot profile and options"
                  className="p-1.5 rounded-lg border text-xs flex items-center justify-center shrink-0 transition hover:opacity-85 cursor-pointer ml-0.5"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.accentHex
                  }}
                  title="View bio and posture"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Compact Side Selector Chips */}
              <div className="flex items-center gap-1 shrink-0">
                {(
                  [
                    { id: 'w', label: 'W' },
                    { id: 'random', label: '?' },
                    { id: 'b', label: 'B' }
                  ] as { id: 'w' | 'b' | 'random'; label: string }[]
                ).map(side => {
                  const active = draftSide === side.id;
                  return (
                    <button
                      key={side.id}
                      type="button"
                      onClick={() => setDraftSide(side.id)}
                      className="w-8 h-8 rounded-lg border text-[11px] font-bold flex items-center justify-center transition cursor-pointer"
                      style={{
                        backgroundColor: active ? theme.accentHex : theme.cardSecondaryHex,
                        borderColor: active ? theme.accentHex : theme.cardBorderHex,
                        color: active ? theme.accentTextHex : theme.textSecondary
                      }}
                      title={side.id === 'w' ? 'White' : side.id === 'b' ? 'Black' : 'Random'}
                    >
                      {side.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Action Button */}
            <button
              type="button"
              onClick={() => onSelectAndPlay(previewBot, draftSide)}
              className="w-full min-h-[44px] py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition hover:opacity-90 active:scale-[0.99] cursor-pointer"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentTextHex
              }}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Challenge {previewBot.name} ({previewBot.elo})</span>
            </button>
          </div>

          {/* Mobile Bottom Sheet: Bot Details, Bio, & Adaptive Coach / Custom Elo Controls */}
          {showMobileDetails && (
            <div
              className="absolute inset-0 z-30 bg-black/60 backdrop-blur-xs flex flex-col justify-end"
              onClick={() => setShowMobileDetails(false)}
            >
              <div
                className="rounded-t-2xl border-t p-4 space-y-3 max-h-[80vh] overflow-y-auto animate-modal-reveal"
                style={{
                  backgroundColor: theme.cardHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
                onClick={e => e.stopPropagation()}
              >
                {/* Drag Handle */}
                <div
                  className="w-10 h-1 rounded-full mx-auto -mt-1 mb-2 opacity-40"
                  style={{ backgroundColor: theme.textMutedHex }}
                />

                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="shrink-0 rounded-xl overflow-hidden">
                      <BotCharacterAvatar botId={previewBot.id} elo={previewBot.elo} size={54} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-display text-base font-extrabold">{previewBot.name}</h4>
                        <span
                          className="font-mono text-sm font-extrabold tabular-nums"
                          style={{ color: previewBot.accentHex || theme.accentHex }}
                        >
                          {previewBot.elo} Elo
                        </span>
                      </div>
                      <div className="text-xs" style={{ color: theme.textSecondary }}>
                        {previewBot.title} · {previewBot.styleLabel || 'Balanced'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowMobileDetails(false)}
                    className="p-1.5 rounded-lg border hover:opacity-80 transition cursor-pointer"
                    style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {previewBot.quote && (
                  <p
                    className="text-xs italic py-2 border-y leading-relaxed"
                    style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                  >
                    &ldquo;{previewBot.quote}&rdquo;
                  </p>
                )}

                <div className="text-xs space-y-1.5" style={{ color: theme.textSecondary }}>
                  <p>{previewBot.description}</p>
                  {previewBot.openingPreference && (
                    <div style={{ color: theme.textMutedHex }}>
                      Repertoire: <span style={{ color: theme.textPrimary }}>{previewBot.openingPreference}</span>
                    </div>
                  )}
                </div>

                {/* Adaptive Posture Controls in Sheet */}
                {previewBot.isAdaptive && (
                  <div
                    className="p-3 rounded-xl border space-y-2 mt-2"
                    style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="flex items-center gap-1.5" style={{ color: previewAdaptiveResolution.accentHex }}>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Coach Difficulty Posture</span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px]" style={{ color: theme.textMutedHex }}>
                        Live {previewAdaptiveResolution.effectiveElo} Elo
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'Auto-Adapt' },
                          { id: 'easy', label: 'Play Easy' },
                          { id: 'hard', label: 'Play Hard' }
                        ] as { id: AdaptivePosture; label: string }[]
                      ).map(opt => {
                        const active = adaptivePosture === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeAdaptivePosture(opt.id)}
                            className="py-1.5 px-2 min-h-[36px] rounded-lg text-xs font-bold transition cursor-pointer"
                            style={{
                              backgroundColor: active ? theme.accentHex : theme.cardHex,
                              color: active ? theme.accentTextHex : theme.textSecondary,
                              border: active ? `1px solid ${theme.accentHex}` : `1px solid ${theme.cardBorderHex}`
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px]" style={{ color: theme.textMutedHex }}>
                      {previewAdaptiveResolution.reasonSummary}
                    </p>
                  </div>
                )}

                {/* Custom Elo Dial in Sheet */}
                {previewBot.isCustom && (
                  <div
                    className="p-3 rounded-xl border space-y-2 mt-2"
                    style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Target Rating</span>
                      </span>
                      <span className="font-mono tabular-nums" style={{ color: theme.accentHex }}>
                        {customEloInput} Elo
                      </span>
                    </div>
                    <input
                      type="range"
                      min={MIN_AI_ELO}
                      max={MAX_AI_ELO}
                      step={25}
                      value={customEloInput}
                      onChange={e => onChangeCustomElo(Number(e.target.value))}
                      aria-label="Custom bot Elo slider"
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowMobileDetails(false)}
                  className="w-full py-2.5 rounded-xl font-bold text-xs text-center border cursor-pointer mt-1"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        {/* DESKTOP VIEW (md:grid): Spacious Two-Column Split Layout */}
        <div className="hidden md:grid md:grid-cols-12 flex-1 min-h-0 overflow-hidden">
          {/* Left: Categorized Bot Grid */}
          <div className="md:col-span-7 overflow-y-auto p-4 sm:p-5 space-y-5">
            <DlcPackBanner packId="maia3_79m" onOpenPacks={onClose} />
            {visibleSections.map(section => {
              const botsInSection = resolvedBots.filter(b => {
                if (b.category !== section.category) return false;
                if (styleFilter === 'all') return true;
                return b.playStyle === styleFilter;
              });

              const includeCustomCard =
                section.category === 'special' && (styleFilter === 'all' || styleFilter === 'balanced');

              if (botsInSection.length === 0 && !includeCustomCard) return null;

              return (
                <section key={section.category}>
                  <div className="flex items-baseline justify-between gap-2 mb-2.5">
                    <h4 className="font-display text-sm font-bold" style={{ color: theme.textPrimary }}>
                      {section.heading}
                    </h4>
                    <span className="text-xs font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                      {section.rangeLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {botsInSection.map(bot => {
                      const isPreviewed = previewBot.id === bot.id;
                      const isDefeated = defeatedSet.has(bot.id);
                      const botAccent = bot.accentHex || theme.accentHex;
                      return (
                        <button
                          key={bot.id}
                          type="button"
                          onClick={() => setPreviewBotId(bot.id)}
                          onDoubleClick={() => onSelectAndPlay(bot, draftSide)}
                          className="flex items-start gap-3 p-3 rounded-xl border text-left transition cursor-pointer"
                          style={{
                            backgroundColor: isPreviewed ? `${botAccent}18` : theme.cardSecondaryHex,
                            borderColor: isPreviewed ? botAccent : theme.cardBorderHex
                          }}
                        >
                          <div className="relative shrink-0">
                            <BotCharacterAvatar botId={bot.id} elo={bot.elo} size={48} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-bold text-sm truncate flex items-center gap-1.5">
                                <span className="truncate">{bot.name}</span>
                                {isDefeated && (
                                  <Crown
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: '#eab308' }}
                                    aria-label="Defeated"
                                  />
                                )}
                              </span>
                              <span
                                className="font-mono text-xs font-extrabold tabular-nums shrink-0"
                                style={{ color: botAccent }}
                              >
                                {bot.elo}
                              </span>
                            </div>

                            <div className="text-[11px] font-medium truncate mt-0.5" style={{ color: theme.textSecondary }}>
                              {bot.styleLabel || bot.title}
                            </div>

                            <p className="text-[11px] leading-snug mt-1 line-clamp-2" style={{ color: theme.textMutedHex }}>
                              {bot.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}

                    {includeCustomCard && (
                      <button
                        type="button"
                        onClick={() => setPreviewBotId('custom_elo')}
                        onDoubleClick={() => onSelectAndPlay(customBot, draftSide)}
                        className="flex items-start gap-3 p-3 rounded-xl border text-left transition cursor-pointer"
                        style={{
                          backgroundColor:
                            previewBot.id === 'custom_elo' ? `${theme.accentHex}18` : theme.cardSecondaryHex,
                          borderColor:
                            previewBot.id === 'custom_elo' ? theme.accentHex : theme.cardBorderHex
                        }}
                      >
                        <div className="shrink-0">
                          <BotCharacterAvatar botId="custom_elo" elo={customEloInput} size={48} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-bold text-sm truncate">Custom Elo</span>
                            <span
                              className="font-mono text-xs font-extrabold tabular-nums shrink-0"
                              style={{ color: theme.accentHex }}
                            >
                              {customEloInput}
                            </span>
                          </div>
                          <div className="text-[11px] font-medium truncate mt-0.5" style={{ color: theme.textSecondary }}>
                            Calibrated 100–3600
                          </div>
                          <p className="text-[11px] leading-snug mt-1 line-clamp-2" style={{ color: theme.textMutedHex }}>
                            Set any exact rating from 100 beginner up to 3600 peak engine depth.
                          </p>
                        </div>
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          {/* Right: Selected Bot Spotlight */}
          <div
            className="md:col-span-5 border-t md:border-t-0 md:border-l p-4 sm:p-5 flex flex-col justify-between gap-4 overflow-y-auto"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex
            }}
          >
            <div className="space-y-4">
              {/* Spotlight Identity */}
              <div className="flex items-start gap-4">
                <div className="shrink-0 rounded-xl overflow-hidden">
                  <BotCharacterAvatar botId={previewBot.id} elo={previewBot.elo} size={74} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display text-lg font-extrabold truncate">{previewBot.name}</h4>
                    <span
                      className="font-mono text-base font-extrabold tabular-nums shrink-0"
                      style={{ color: previewBot.accentHex || theme.accentHex }}
                    >
                      {previewBot.elo} Elo
                    </span>
                  </div>
                  <div className="text-xs font-medium mt-0.5" style={{ color: theme.textSecondary }}>
                    {previewBot.title} · {previewBot.styleLabel || 'Balanced'}
                  </div>
                  <div className="text-xs mt-1 flex items-center gap-1.5" style={{ color: theme.textMutedHex }}>
                    {defeatedSet.has(previewBot.id) ? (
                      <>
                        <Crown className="w-3.5 h-3.5" style={{ color: '#eab308' }} />
                        <span style={{ color: '#eab308' }}>Defeated</span>
                      </>
                    ) : (
                      <>
                        <Swords className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Ready to challenge</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Quote */}
              {previewBot.quote && (
                <p
                  className="text-xs italic leading-relaxed py-2.5 border-y"
                  style={{
                    borderColor: theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                >
                  &ldquo;{previewBot.quote}&rdquo;
                </p>
              )}

              {/* Bio & Opening */}
              <div className="space-y-2 text-xs">
                <p className="leading-relaxed" style={{ color: theme.textSecondary }}>
                  {previewBot.description}
                </p>
                {previewBot.openingPreference && (
                  <div style={{ color: theme.textMutedHex }}>
                    Repertoire: <span style={{ color: theme.textPrimary }}>{previewBot.openingPreference}</span>
                  </div>
                )}
              </div>

              {/* Adaptive Coach Posture Controls */}
              {previewBot.isAdaptive && (
                <div
                  className="p-3.5 rounded-xl border space-y-2.5"
                  style={{
                    backgroundColor: theme.cardHex,
                    borderColor: theme.cardBorderHex
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="flex items-center gap-1.5" style={{ color: previewAdaptiveResolution.accentHex }}>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Coach Difficulty Posture</span>
                    </span>
                    <span className="font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                      Live {previewAdaptiveResolution.effectiveElo} Elo
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'auto', label: 'Auto-Adapt' },
                        { id: 'easy', label: 'Play Easy' },
                        { id: 'hard', label: 'Play Hard' }
                      ] as { id: AdaptivePosture; label: string }[]
                    ).map(opt => {
                      const active = adaptivePosture === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeAdaptivePosture(opt.id)}
                          className="py-1.5 px-2 min-h-[36px] rounded-md text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                          style={{
                            backgroundColor: active ? theme.accentHex : theme.cardSecondaryHex,
                            color: active ? theme.accentTextHex : theme.textSecondary
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] leading-snug" style={{ color: theme.textMutedHex }}>
                    {previewAdaptiveResolution.reasonSummary}
                  </p>
                </div>
              )}

              {/* Custom Elo Dial */}
              {previewBot.isCustom && (
                <div
                  className="p-3.5 rounded-xl border space-y-2"
                  style={{
                    backgroundColor: theme.cardHex,
                    borderColor: theme.cardBorderHex
                  }}
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                      <span>Target Rating</span>
                    </span>
                    <span className="font-mono tabular-nums" style={{ color: theme.accentHex }}>
                      {customEloInput} Elo
                    </span>
                  </div>
                  <input
                    type="range"
                    min={MIN_AI_ELO}
                    max={MAX_AI_ELO}
                    step={25}
                    value={customEloInput}
                    onChange={e => onChangeCustomElo(Number(e.target.value))}
                    aria-label="Custom bot Elo slider"
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                    <span>{MIN_AI_ELO}</span>
                    <input
                      type="number"
                      min={MIN_AI_ELO}
                      max={MAX_AI_ELO}
                      value={customEloInput}
                      onChange={e =>
                        onChangeCustomElo(Math.max(MIN_AI_ELO, Math.min(MAX_AI_ELO, Number(e.target.value) || MIN_AI_ELO)))
                      }
                      aria-label="Custom bot Elo input"
                      className="w-20 px-2 py-0.5 rounded border text-center font-mono font-bold text-xs focus:outline-none"
                      style={{
                        backgroundColor: theme.cardSecondaryHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textPrimary
                      }}
                    />
                    <span>{MAX_AI_ELO}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Side Selector + Primary Play Button */}
            <div
              className="space-y-3 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t"
              style={{ borderColor: theme.cardBorderHex }}
            >
              <div>
                <div className="text-[11px] font-semibold mb-1.5" style={{ color: theme.textMutedHex }}>
                  I play as
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'w', label: 'White' },
                      { id: 'random', label: 'Random' },
                      { id: 'b', label: 'Black' }
                    ] as { id: 'w' | 'b' | 'random'; label: string }[]
                  ).map(side => {
                    const active = draftSide === side.id;
                    return (
                      <button
                        key={side.id}
                        type="button"
                        onClick={() => setDraftSide(side.id)}
                        className="min-h-[40px] py-2 px-2.5 sm:px-3 rounded-lg border text-xs font-bold transition min-w-0 flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: active ? `${theme.accentHex}22` : theme.cardHex,
                          borderColor: active ? theme.accentHex : theme.cardBorderHex,
                          color: active ? theme.accentHex : theme.textSecondary
                        }}
                      >
                        <span className="truncate">{side.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectAndPlay(previewBot, draftSide)}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition hover:opacity-90 active:scale-[0.99] min-w-0 cursor-pointer"
                style={{
                  backgroundColor: theme.accentHex,
                  color: theme.accentTextHex
                }}
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span className="truncate">Play {previewBot.name}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

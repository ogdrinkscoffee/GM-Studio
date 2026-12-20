import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CHESS_VARIANTS } from '../engine/variants';
import { variantToCustomConfig, ALL_CUSTOM_PIECE_DEFS } from '../engine/customVariantEngine';
import {
  VariantDefinition,
  VariantId,
  PieceType,
  CustomVariantConfig
} from '../types/chess';
import { ChessPieceIcon } from './ChessPieces';
import { resolveBoardTheme } from '../theme/themes';
import {
  Swords,
  Info,
  Sparkles,
  Search,
  Sliders,
  Plus,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  GitCompareArrows,
  SlidersHorizontal
} from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { CustomVariantStudio } from './CustomVariantStudio';
import { VariantEmblem } from './VariantEmblem';
import { HorizontalScrollRow } from './HorizontalScrollRow';

const stripParenthetical = (name: string) => name.replace(/\s*\([^)]*\)/g, '').trim();

const getVariantSubtitle = (variant: VariantDefinition, meta: VariantMeta) => {
  const prefix = meta.hasCustomGrid ? `${meta.gridLabel} · ` : '';
  if (meta.hasAltWin) {
    return `${prefix}Win: ${meta.winSummary}`;
  }
  return `${prefix}${variant.tagline || `Win: ${meta.winSummary}`}`;
};

type RuleTraitFilter = 'all' | 'custom_grid' | 'fairy' | 'alt_win' | 'twist';

const SPOTLIGHT_IDS: VariantId[] = [
  'chaturanga',
  'capablanca_10x8',
  'duck_chess',
  'atomic',
  'king_of_the_hill',
  'horde',
  'racing_kings',
  'minichess_5x5'
];

interface VariantMeta {
  config: CustomVariantConfig;
  gridLabel: string;
  hasCustomGrid: boolean;
  hasFairyPieces: boolean;
  hasAltWin: boolean;
  hasTwist: boolean;
  winSummary: string;
  mechanicSummary: string;
  fairyPieces: PieceType[];
}

function buildVariantMetaMap(): Map<VariantId, VariantMeta> {
  const map = new Map<VariantId, VariantMeta>();
  const standardPieces = new Set<PieceType>(['k', 'q', 'r', 'b', 'n', 'p']);
  for (const v of CHESS_VARIANTS) {
    const cfg = variantToCustomConfig(v.id);
    const hasCustomGrid = cfg.boardWidth !== 8 || cfg.boardHeight !== 8;
    const fairyPieces = Array.from(
      new Set(cfg.customPiecesUsed.filter(p => !standardPieces.has(p) && p !== 'd'))
    );
    const hasFairyPieces = fairyPieces.length > 0;
    const wc = cfg.rules.winConditions;
    const hasAltWin = Boolean(
      wc.centerHill ||
        wc.racingKings ||
        wc.bareKing ||
        wc.threeCheck ||
        wc.extinction ||
        v.id === 'antichess' ||
        v.id === 'giveaway' ||
        v.id === 'horde'
    );
    const hasTwist = Boolean(
      cfg.rules.atomicExplosions ||
        cfg.rules.allowDuckPlacement ||
        cfg.rules.mandatoryCaptures ||
        cfg.rules.absorption ||
        cfg.rules.knightmare ||
        cfg.rules.antiQueen ||
        cfg.rules.gladiator ||
        cfg.rules.checkless ||
        cfg.rules.cylinderWrap ||
        cfg.rules.gridChess ||
        cfg.rules.progressiveTurns ||
        cfg.rules.monsterDoubleMove ||
        cfg.rules.allowDrops ||
        v.id === 'fog_of_war' ||
        v.id === 'crazyhouse' ||
        v.id === 'chess960' ||
        v.id === 'transcendental'
    );

    let winSummary = 'Checkmate';
    if (wc.centerHill) winSummary = 'Control d4/e4/d5/e5 or Checkmate';
    else if (wc.threeCheck) winSummary = 'Deliver 3 Checks or Checkmate';
    else if (wc.racingKings) winSummary = 'First King to Rank 8';
    else if (wc.bareKing) winSummary = 'Checkmate or Bare King';
    else if (wc.extinction) winSummary = 'Eliminate Any Piece Type';
    else if (v.id === 'antichess' || v.id === 'giveaway') winSummary = 'Lose All Pieces / Stalemate';
    else if (v.id === 'horde') winSummary = 'Mate Black or Clear All White Pawns';

    const mechanics: string[] = [];
    if (hasFairyPieces) mechanics.push(`${fairyPieces.length} Fairy Piece${fairyPieces.length > 1 ? 's' : ''}`);
    if (cfg.rules.atomicExplosions) mechanics.push('Blast Captures');
    if (cfg.rules.allowDuckPlacement) mechanics.push('Duck Blocker');
    if (cfg.rules.mandatoryCaptures) mechanics.push('Forced Captures');
    if (cfg.rules.absorption) mechanics.push('Power Absorption');
    if (cfg.rules.knightmare) mechanics.push('Knightmare Leaps');
    if (v.id === 'crazyhouse') mechanics.push('Reserve Drops');
    if (v.id === 'fog_of_war') mechanics.push('Fog of War');
    if (v.id === 'chess960' || v.id === 'transcendental') mechanics.push('960 Shuffle');

    map.set(v.id, {
      config: cfg,
      gridLabel: `${cfg.boardWidth}×${cfg.boardHeight}`,
      hasCustomGrid,
      hasFairyPieces,
      hasAltWin,
      hasTwist,
      winSummary,
      mechanicSummary: mechanics[0] || (hasCustomGrid ? `${cfg.boardWidth}×${cfg.boardHeight} Grid` : 'Classical Rules'),
      fairyPieces
    });
  }
  return map;
}

interface VariantMiniBoardProps {
  variantId: VariantId;
  config: CustomVariantConfig;
  sizePx?: number;
  showCoords?: boolean;
}

const VariantMiniBoard: React.FC<VariantMiniBoardProps> = React.memo(
  ({ variantId, config, sizePx = 56, showCoords = false }) => {
    const { settings, pieceSet } = useAppTheme();
    const boardTheme = resolveBoardTheme(settings);
    const w = config.boardWidth;
    const h = config.boardHeight;
    const aspect = w / h;
    const widthPx = aspect >= 1 ? sizePx : Math.round(sizePx * aspect);
    const heightPx = aspect >= 1 ? Math.round(sizePx / aspect) : sizePx;

    return (
      <div
        className="rounded-lg overflow-hidden border shrink-0 select-none relative"
        style={{
          width: `${widthPx}px`,
          height: `${heightPx}px`,
          borderColor: boardTheme.frame?.rim || 'rgba(255,255,255,0.14)',
          display: 'grid',
          gridTemplateColumns: `repeat(${w}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${h}, minmax(0, 1fr))`
        }}
        aria-hidden="true"
      >
        {config.grid.map((row, r) =>
          row.map((cell, c) => {
            const isDark = (r + c) % 2 === 1;
            const isHill =
              variantId === 'king_of_the_hill' &&
              (r === 3 || r === 4) &&
              (c === 3 || c === 4);
            const isFinishRank = variantId === 'racing_kings' && r === 0;
            const isDuckCenter = variantId === 'duck_chess' && r === 3 && c === 4;
            const isFogMasked = variantId === 'fog_of_war' && r < 4;

            let bg = isDark ? boardTheme.darkHex : boardTheme.lightHex;
            if (isHill) {
              bg = isDark ? '#9a6b16' : '#f3c65d';
            } else if (isFinishRank) {
              bg = isDark ? '#3f6212' : '#bef264';
            }

            return (
              <div
                key={`${r}-${c}`}
                className="relative flex items-center justify-center"
                style={{ backgroundColor: bg }}
              >
                {showCoords && c === 0 && (
                  <span
                    style={{ color: isDark ? boardTheme.coordDark : boardTheme.coordLight }}
                    className="absolute top-0.5 left-1 text-[8px] font-mono font-bold pointer-events-none opacity-85 select-none"
                  >
                    {h - r}
                  </span>
                )}
                {showCoords && r === h - 1 && (
                  <span
                    style={{ color: isDark ? boardTheme.coordDark : boardTheme.coordLight }}
                    className="absolute bottom-0.5 right-1 text-[8px] font-mono font-bold pointer-events-none opacity-85 select-none"
                  >
                    {String.fromCharCode(97 + c)}
                  </span>
                )}
                {isFogMasked && (
                  <div className="absolute inset-0 bg-black/60" />
                )}
                {cell && !isFogMasked && (
                  <div className="w-[82%] h-[82%] flex items-center justify-center">
                    <ChessPieceIcon
                      type={cell.type}
                      color={cell.color}
                      set={pieceSet}
                      kingFinial={settings.kingFinial || 'crescent'}
                    />
                  </div>
                )}
                {isDuckCenter && !cell && (
                  <div className="w-[78%] h-[78%] flex items-center justify-center">
                    <ChessPieceIcon type="d" color="w" set={pieceSet} />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    );
  }
);

VariantMiniBoard.displayName = 'VariantMiniBoard';

interface VariantsViewProps {
  initialSubTab?: 'catalog' | 'custom';
  initialCustomConfig?: CustomVariantConfig | null;
  onSelectVariant: (variantId: VariantId) => void;
  onPlayCustomInArena?: (config: CustomVariantConfig) => void;
}

export const VariantsView: React.FC<VariantsViewProps> = ({
  initialSubTab = 'catalog',
  initialCustomConfig = null,
  onSelectVariant,
  onPlayCustomInArena
}) => {
  const { theme, pieceSet } = useAppTheme();
  const viewRef = useSpatialView<HTMLDivElement>();
  const [activeSubTab, setActiveSubTab] = useState<'catalog' | 'custom'>(initialSubTab);
  const [studioSeedConfig, setStudioSeedConfig] = useState<CustomVariantConfig | null>(initialCustomConfig);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [traitFilter, setTraitFilter] = useState<RuleTraitFilter>('all');
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [spotlightId, setSpotlightId] = useState<VariantId>('chaturanga');
  const [inspectExpanded, setInspectExpanded] = useState<boolean>(false);
  const [activeModalVariant, setActiveModalVariant] = useState<VariantDefinition | null>(null);
  const [compareIds, setCompareIds] = useState<VariantId[]>(['chaturanga', 'capablanca_10x8']);
  const [showCompareModal, setShowCompareModal] = useState<boolean>(false);

  const variantMetaMap = useMemo(() => buildVariantMetaMap(), []);

  useEffect(() => {
    if (initialCustomConfig) {
      setStudioSeedConfig(initialCustomConfig);
      setActiveSubTab('custom');
    } else if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialCustomConfig, initialSubTab]);

  // Lock background scrolling and handle Escape dismiss for modals
  useEffect(() => {
    if (activeModalVariant || showCompareModal) {
      const scrollY = window.scrollY;
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setActiveModalVariant(null);
          setShowCompareModal(false);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = originalOverflow;
        window.scrollTo(0, scrollY);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [activeModalVariant, showCompareModal]);

  const categories = ['All', 'Popular', 'Historical', 'Chaotic', 'Tactical', 'Endgame'];

  const filteredVariants = CHESS_VARIANTS.filter(v => {
    const matchesCategory = selectedCategory === 'All' || v.category === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchesQuery =
      !q ||
      v.name.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q) ||
      v.tagline.toLowerCase().includes(q);
    if (!matchesCategory || !matchesQuery) return false;

    if (traitFilter === 'all') return true;
    const meta = variantMetaMap.get(v.id);
    if (!meta) return true;
    if (traitFilter === 'custom_grid') return meta.hasCustomGrid;
    if (traitFilter === 'fairy') return meta.hasFairyPieces;
    if (traitFilter === 'alt_win') return meta.hasAltWin;
    if (traitFilter === 'twist') return meta.hasTwist;
    return true;
  });

  const spotlightVariant = useMemo(
    () => CHESS_VARIANTS.find(v => v.id === spotlightId) || CHESS_VARIANTS[1] || CHESS_VARIANTS[0],
    [spotlightId]
  );
  const spotlightMeta = variantMetaMap.get(spotlightVariant.id)!;

  const cycleSpotlight = (dir: -1 | 1) => {
    const idx = SPOTLIGHT_IDS.indexOf(spotlightId);
    const current = idx >= 0 ? idx : 0;
    const next = (current + dir + SPOTLIGHT_IDS.length) % SPOTLIGHT_IDS.length;
    setSpotlightId(SPOTLIGHT_IDS[next]);
  };

  const toggleCompare = (id: VariantId) => {
    setCompareIds(prev => {
      if (prev.includes(id)) return prev.length > 1 ? prev.filter(x => x !== id) : prev;
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const handleForkToCustomMode = (variantId: VariantId) => {
    const cfg = variantToCustomConfig(variantId);
    setStudioSeedConfig(cfg);
    setActiveSubTab('custom');
  };

  const handleCreateFromScratch = () => {
    setStudioSeedConfig({
      id: `custom_${Date.now()}`,
      name: 'New Custom Variant',
      tagline: 'Crafted from scratch',
      description: 'Custom rules, board dimensions, and piece army.',
      boardWidth: 8,
      boardHeight: 8,
      grid: Array.from({ length: 8 }, (_, r) =>
        Array.from({ length: 8 }, (_, c) => {
          if (r === 0 && c === 4) return { type: 'k', color: 'b' };
          if (r === 7 && c === 4) return { type: 'k', color: 'w' };
          return null;
        })
      ),
      rules: {
        pawnDoubleStep: true,
        enPassant: false,
        castling: false,
        mandatoryCaptures: false,
        atomicExplosions: false,
        allowDuckPlacement: false,
        promotionPiece: 'q',
        winConditions: {
          checkmate: true,
          centerHill: false,
          racingKings: false,
          bareKing: false,
          threeCheck: false
        }
      },
      customPiecesUsed: ['k'],
      createdAt: new Date().toISOString().split('T')[0]
    });
    setActiveSubTab('custom');
  };

  const traitLabelMap: Record<RuleTraitFilter, string> = {
    all: 'All Mechanics',
    fairy: 'Fairy Pieces',
    custom_grid: '4×4 to 12×12 Grids',
    alt_win: 'Alt Win Conditions',
    twist: 'Board Twists'
  };

  return (
    <div
      ref={viewRef}
      className="gm-stage flex flex-col gap-2.5 max-w-7xl mx-auto px-4 sm:px-6 pt-2.5 pb-24 overflow-x-hidden"
      style={{ color: theme.textPrimary }}
    >
      {/* Slim 44px Header Row matching Studio Settings */}
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 min-h-[44px] w-full max-w-full">
        <div
          role="tablist"
          aria-label="Variants sections"
          className="grid grid-cols-2 gap-1 h-9 p-0.5 rounded-xl text-xs font-semibold min-w-0 flex-1 sm:flex-none"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            border: `1px solid ${theme.cardBorderHex}`
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'catalog'}
            onClick={() => setActiveSubTab('catalog')}
            className="h-full min-w-0 px-2 sm:px-3 rounded-[10px] flex items-center justify-center gap-1 transition whitespace-nowrap cursor-pointer"
            style={
              activeSubTab === 'catalog'
                ? {
                    backgroundColor: theme.accentHex,
                    color: theme.accentTextHex,
                    fontWeight: 700
                  }
                : { color: theme.textSecondary }
            }
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden truncate">Catalog</span>
            <span className="hidden sm:inline">Catalog ({CHESS_VARIANTS.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'custom'}
            onClick={() => setActiveSubTab('custom')}
            className="h-full min-w-0 px-2 sm:px-3 rounded-[10px] flex items-center justify-center gap-1 transition whitespace-nowrap cursor-pointer"
            style={
              activeSubTab === 'custom'
                ? {
                    backgroundColor: theme.accentHex,
                    color: theme.accentTextHex,
                    fontWeight: 700
                  }
                : { color: theme.textSecondary }
            }
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Custom Studio</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleCreateFromScratch}
          className="h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition hover:opacity-90 cursor-pointer"
          style={{
            backgroundColor: theme.accentHex,
            color: theme.accentTextHex
          }}
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>Create</span>
        </button>
      </div>

      {/* CATALOG SUB-VIEW */}
      {activeSubTab === 'catalog' && (
        <>
          {/* Compact Sticky Selected Variant Bar (Collapsible Inspector matching Live Studio Preview) */}
          <section
            aria-label="Selected Variant Preview"
            className="sticky top-0 z-20 rounded-xl border shadow-lg backdrop-blur-none"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: inspectExpanded ? theme.accentHex : theme.cardBorderHex
            }}
          >
            <div className="min-h-[58px] px-2.5 py-1.5 flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setActiveModalVariant(spotlightVariant)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                title="Open full variant rules"
              >
                <VariantEmblem variantId={spotlightVariant.id} sizePx={48} />
                <div className="min-w-0 flex-1">
                  <h3
                    className="font-display font-semibold text-[15px] leading-tight truncate group-hover:underline"
                    style={{ color: theme.textPrimary }}
                  >
                    {stripParenthetical(spotlightVariant.name)}
                  </h3>
                  <div className="text-[12px] truncate mt-0.5" style={{ color: theme.textSecondary }}>
                    {getVariantSubtitle(spotlightVariant, spotlightMeta)}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectVariant(spotlightVariant.id)}
                  className="h-9 px-3 rounded-lg font-bold text-xs flex items-center gap-1 transition hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <Swords className="w-3.5 h-3.5 shrink-0" />
                  <span>Play</span>
                </button>

                <button
                  type="button"
                  aria-expanded={inspectExpanded}
                  onClick={() => setInspectExpanded(prev => !prev)}
                  className="h-9 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
                  style={
                    inspectExpanded
                      ? {
                          backgroundColor: `${theme.accentHex}1f`,
                          borderColor: theme.accentHex,
                          color: theme.accentHex
                        }
                      : {
                          backgroundColor: theme.cardSecondaryHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textPrimary
                        }
                  }
                >
                  <span>Inspect</span>
                  {inspectExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
              </div>
            </div>

            {/* Collapsible Live Inspector Drawer */}
            {inspectExpanded && (
              <div
                className="px-3 pb-3 pt-2.5 border-t space-y-2.5 animate-modal-reveal"
                style={{ borderColor: theme.cardBorderHex }}
              >
                <div className="flex flex-col sm:flex-row gap-3 items-start">
                  <div
                    className="p-2 rounded-xl border flex flex-col items-center gap-2 shrink-0 self-center sm:self-start"
                    style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                  >
                    <VariantMiniBoard variantId={spotlightVariant.id} config={spotlightMeta.config} sizePx={124} />
                    <div className="flex items-center justify-between w-full gap-2">
                      <button
                        type="button"
                        onClick={() => cycleSpotlight(-1)}
                        aria-label="Previous featured variant"
                        className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
                        style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex, color: theme.textSecondary }}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[10px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                        {spotlightMeta.gridLabel} · {spotlightVariant.category}
                      </span>
                      <button
                        type="button"
                        onClick={() => cycleSpotlight(1)}
                        aria-label="Next featured variant"
                        className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
                        style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex, color: theme.textSecondary }}
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 space-y-2.5 w-full">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display text-sm sm:text-base font-bold truncate" style={{ color: theme.textPrimary }}>
                          {spotlightVariant.name}
                        </h2>
                        <span className="text-[11px] font-mono whitespace-nowrap shrink-0" style={{ color: theme.accentHex }}>
                          {spotlightMeta.mechanicSummary}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed mt-1" style={{ color: theme.textSecondary }}>
                        {spotlightVariant.description}
                      </p>
                    </div>

                    <div
                      className="rounded-xl divide-y border overflow-hidden text-xs"
                      style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                    >
                      <div className="px-2.5 py-2 flex items-baseline justify-between gap-3" style={{ borderColor: theme.cardBorderHex }}>
                        <span className="text-[11px] shrink-0" style={{ color: theme.textMutedHex }}>Victory Goal</span>
                        <span className="font-semibold text-right truncate" style={{ color: theme.textPrimary }}>{spotlightMeta.winSummary}</span>
                      </div>
                      <div className="px-2.5 py-2 flex items-baseline justify-between gap-3" style={{ borderColor: theme.cardBorderHex }}>
                        <span className="text-[11px] shrink-0" style={{ color: theme.textMutedHex }}>Key Twist</span>
                        <span className="font-semibold text-right truncate" style={{ color: theme.accentHex }}>{spotlightVariant.tagline}</span>
                      </div>
                    </div>

                    {spotlightMeta.fairyPieces.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2.5 text-xs" style={{ color: theme.textSecondary }}>
                        <span className="text-[11px]" style={{ color: theme.textMutedHex }}>Special Pieces:</span>
                        {spotlightMeta.fairyPieces.map(pt => {
                          const def = ALL_CUSTOM_PIECE_DEFS.find(d => d.type === pt);
                          return (
                            <span key={pt} className="inline-flex items-center gap-1 font-semibold" style={{ color: theme.textPrimary }}>
                              <span className="w-4 h-4 inline-flex">
                                <ChessPieceIcon type={pt} color="w" set={pieceSet} />
                              </span>
                              <span>{def?.name.split('(')[0].trim() || pt.toUpperCase()}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveModalVariant(spotlightVariant)}
                        className="h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition hover:opacity-85 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: theme.cardSecondaryHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textPrimary
                        }}
                      >
                        <Info className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Full Rules</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleForkToCustomMode(spotlightVariant.id)}
                        className="h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition hover:opacity-85 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: theme.cardSecondaryHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textPrimary
                        }}
                      >
                        <Sliders className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Remix Rules</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowCompareModal(true)}
                        className="h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition hover:opacity-85 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: theme.cardSecondaryHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textPrimary
                        }}
                      >
                        <GitCompareArrows className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                        <span>Compare ({compareIds.length}/2)</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Compact Filter & Search Controls */}
          <div className="flex flex-col gap-2">
            {/* Single 36px Horizontal Category Strip */}
            <div
              role="tablist"
              aria-label="Variant categories"
              className="flex items-center gap-1.5 h-9 overflow-x-auto scrollbar-none"
            >
              {categories.map(cat => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedCategory(cat)}
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                    style={{
                      backgroundColor: isActive ? theme.accentHex : theme.cardSecondaryHex,
                      color: isActive ? theme.accentTextHex : theme.textSecondary,
                      border: `1px solid ${isActive ? theme.accentHex : theme.cardBorderHex}`
                    }}
                  >
                    {cat === 'All' ? `All (${CHESS_VARIANTS.length})` : cat}
                  </button>
                );
              })}
            </div>

            {/* Single-Line Search + Collapsible Filters + Compare Row */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: theme.textMutedHex }} />
                <input
                  type="text"
                  aria-label={`Search ${CHESS_VARIANTS.length} variants`}
                  placeholder={`Search ${CHESS_VARIANTS.length} variants...`}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full h-9 pl-8 pr-7 rounded-lg border text-xs focus:outline-none"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded hover:opacity-75 cursor-pointer"
                    style={{ color: theme.textMutedHex }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen(prev => !prev)}
                className="h-9 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition hover:opacity-85 cursor-pointer"
                style={{
                  backgroundColor: filtersOpen || traitFilter !== 'all' ? `${theme.accentHex}1c` : theme.cardSecondaryHex,
                  borderColor: filtersOpen || traitFilter !== 'all' ? theme.accentHex : theme.cardBorderHex,
                  color: filtersOpen || traitFilter !== 'all' ? theme.accentHex : theme.textPrimary
                }}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>{traitFilter !== 'all' ? traitLabelMap[traitFilter].split(' ')[0] : 'Filters'}</span>
                {filtersOpen ? (
                  <ChevronUp className="w-3 h-3 shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowCompareModal(true)}
                className="h-9 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 tabular-nums cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.accentHex
                }}
                title="Open side-by-side rule comparison"
              >
                <GitCompareArrows className="w-3.5 h-3.5 shrink-0" />
                <span>Compare ({compareIds.length})</span>
              </button>
            </div>

            {/* Collapsible Mechanic Filters Drawer */}
            {filtersOpen && (
              <div
                className="p-2.5 rounded-xl border space-y-2 animate-modal-reveal"
                style={{
                  backgroundColor: theme.cardHex,
                  borderColor: theme.cardBorderHex
                }}
              >
                <HorizontalScrollRow
                  ariaLabel="Variant mechanics filter"
                  activeKey={traitFilter}
                  fadeColor={theme.cardHex}
                  className="text-[11px]"
                >
                  {(
                    [
                      { id: 'all', label: 'All Mechanics' },
                      { id: 'fairy', label: 'Fairy Pieces' },
                      { id: 'custom_grid', label: '4×4 to 12×12 Grids' },
                      { id: 'alt_win', label: 'Alt Win Conditions' },
                      { id: 'twist', label: 'Board Twists' }
                    ] as { id: RuleTraitFilter; label: string }[]
                  ).map(opt => {
                    const active = traitFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTraitFilter(opt.id)}
                        className="h-7 px-2.5 rounded-md font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: active ? theme.accentHex : theme.cardSecondaryHex,
                          color: active ? theme.accentTextHex : theme.textSecondary,
                          border: `1px solid ${active ? theme.accentHex : theme.cardBorderHex}`
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </HorizontalScrollRow>
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-1 border-t" style={{ borderColor: theme.cardBorderHex, color: theme.textMutedHex }}>
                  <span>Showing {filteredVariants.length} of {CHESS_VARIANTS.length} engines</span>
                  {(selectedCategory !== 'All' || traitFilter !== 'all' || searchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('All');
                        setTraitFilter('all');
                        setSearchQuery('');
                      }}
                      className="font-sans font-semibold hover:underline cursor-pointer"
                      style={{ color: theme.accentHex }}
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* High-Density Variant Catalog Rows (76px-82px) */}
          {filteredVariants.length === 0 ? (
            <div
              className="p-6 rounded-xl border text-center space-y-2.5"
              style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
            >
              <p className="text-xs font-semibold" style={{ color: theme.textSecondary }}>
                No chess variants matched your current filter or search query.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setTraitFilter('all');
                  setSearchQuery('');
                }}
                className="h-9 px-3.5 rounded-lg text-xs font-bold cursor-pointer"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                Show All {CHESS_VARIANTS.length} Variants
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {filteredVariants.map(variant => {
                const meta = variantMetaMap.get(variant.id)!;
                const inCompare = compareIds.includes(variant.id);
                const isSpotlight = spotlightId === variant.id;

                return (
                  <div
                    key={variant.id}
                    onClick={() => {
                      setSpotlightId(variant.id);
                      setActiveModalVariant(variant);
                    }}
                    className="relative min-h-[76px] px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2.5 transition-colors duration-150 cursor-pointer group hover:brightness-105"
                    style={{
                      backgroundColor: theme.cardHex,
                      borderColor: isSpotlight ? theme.accentHex : theme.cardBorderHex
                    }}
                  >
                    {/* Left 52x52 Signature Emblem + Center 2-Line Typography */}
                    <div className="flex items-center gap-2.5 min-w-0 flex-1 text-left">
                      <VariantEmblem variantId={variant.id} sizePx={52} />

                      <div className="min-w-0 flex-1">
                        <h2
                          className="font-display font-semibold text-[15px] leading-tight truncate group-hover:underline"
                          style={{ color: theme.textPrimary }}
                        >
                          {stripParenthetical(variant.name)}
                        </h2>

                        <p className="text-[12px] leading-snug truncate mt-0.5" style={{ color: theme.textSecondary }}>
                          {getVariantSubtitle(variant, meta)}
                          {inCompare ? ' · In Compare' : ''}
                        </p>
                      </div>
                    </div>

                    {/* Right Single Action: Clean Play pill button */}
                    <div className="shrink-0">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          onSelectVariant(variant.id);
                        }}
                        className="h-9 px-3.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                        style={{
                          backgroundColor: theme.accentHex,
                          color: theme.accentTextHex
                        }}
                      >
                        <Swords className="w-3.5 h-3.5 shrink-0" />
                        <span>Play</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* CUSTOM VARIANT MODE */}
      {activeSubTab === 'custom' && (
        <CustomVariantStudio
          initialVariantConfig={studioSeedConfig}
          onBackToVariants={() => setActiveSubTab('catalog')}
          onPlayInMainArena={onPlayCustomInArena}
        />
      )}

      {/* Side-by-Side Comparison Modal via Portal */}
      {showCompareModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-hidden"
          onClick={() => setShowCompareModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Side-by-Side Rule Comparison"
            className="gm-panel rounded-2xl max-w-3xl w-full p-4 sm:p-5 shadow-2xl border flex flex-col gap-4 max-h-[90vh] overflow-y-auto animate-modal-reveal"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-2.5 border-b" style={{ borderColor: theme.cardBorderHex }}>
              <div className="flex items-center gap-2">
                <GitCompareArrows className="w-4 h-4" style={{ color: theme.accentHex }} />
                <h3 className="font-display text-sm sm:text-base font-bold">
                  Side-by-Side Rule Comparison
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center hover:opacity-75 cursor-pointer"
                style={{ color: theme.textMutedHex }}
                aria-label="Close comparison"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[0, 1].map(slotIdx => {
                const chosenId = compareIds[slotIdx] || CHESS_VARIANTS[slotIdx].id;
                const variant = CHESS_VARIANTS.find(v => v.id === chosenId) || CHESS_VARIANTS[slotIdx];
                const meta = variantMetaMap.get(variant.id)!;
                return (
                  <div
                    key={slotIdx}
                    className="p-3.5 rounded-xl border flex flex-col gap-3"
                    style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                  >
                    <select
                      value={variant.id}
                      onChange={e => {
                        const val = e.target.value as VariantId;
                        setCompareIds(prev => {
                          const next = [...prev];
                          next[slotIdx] = val;
                          return next;
                        });
                      }}
                      aria-label={`Select comparison variant ${slotIdx + 1}`}
                      className="w-full h-9 px-2.5 rounded-lg border text-xs font-bold focus:outline-none cursor-pointer"
                      style={{
                        backgroundColor: theme.cardHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textPrimary
                      }}
                    >
                      {CHESS_VARIANTS.map(v => (
                        <option key={v.id} value={v.id} style={{ backgroundColor: theme.cardHex, color: theme.textPrimary }}>
                          {v.name}
                        </option>
                      ))}
                    </select>

                    <div className="flex justify-center py-1">
                      <VariantMiniBoard variantId={variant.id} config={meta.config} sizePx={128} showCoords={true} />
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span style={{ color: theme.textMutedHex }}>Board Size</span>
                        <span className="font-mono font-bold tabular-nums">{meta.gridLabel}</span>
                      </div>
                      <div className="flex justify-between">
                        <span style={{ color: theme.textMutedHex }}>Category</span>
                        <span className="font-bold" style={{ color: theme.accentHex }}>{variant.category}</span>
                      </div>
                      <div className="flex justify-between">
                        <span style={{ color: theme.textMutedHex }}>Castling</span>
                        <span className="font-semibold">{meta.config.rules.castling ? 'Enabled' : 'Disabled'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span style={{ color: theme.textMutedHex }}>Forced Captures</span>
                        <span className="font-semibold">{meta.config.rules.mandatoryCaptures ? 'Mandatory' : 'Optional'}</span>
                      </div>
                      <div className="pt-1.5 border-t" style={{ borderColor: theme.cardBorderHex }}>
                        <span className="block text-[10px] font-mono uppercase" style={{ color: theme.textMutedHex }}>Victory Goal</span>
                        <span className="font-bold">{meta.winSummary}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowCompareModal(false);
                        onSelectVariant(variant.id);
                      }}
                      className="mt-auto w-full h-9 px-2 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 min-w-0"
                      style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                    >
                      <Swords className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Play {stripParenthetical(variant.name)}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Rules Inspector Modal / Mobile Bottom Sheet via Portal */}
      {activeModalVariant && typeof document !== 'undefined' && (() => {
        const modalMeta = variantMetaMap.get(activeModalVariant.id)!;
        const inCompare = compareIds.includes(activeModalVariant.id);

        return createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
            onClick={() => setActiveModalVariant(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${activeModalVariant.name} rules`}
              className="gm-panel rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl border flex flex-col max-h-[calc(100dvh-32px)] sm:max-h-[88vh] overflow-hidden animate-modal-reveal"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
              onClick={e => e.stopPropagation()}
            >
              {/* Zone 1: Sticky Header (shrink-0) */}
              <div
                className="shrink-0 p-4 border-b flex flex-col gap-2"
                style={{ borderColor: theme.cardBorderHex, backgroundColor: theme.cardHex }}
              >
                {/* Mobile Sheet Drag Handle */}
                <div className="sm:hidden w-10 h-1 rounded-full mx-auto -mt-1 mb-1 opacity-40" style={{ backgroundColor: theme.textMutedHex }} />

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <VariantEmblem
                      variantId={activeModalVariant.id}
                      sizePx={48}
                    />
                    <div className="min-w-0">
                      <h3 className="font-display font-semibold text-base truncate" style={{ color: theme.textPrimary }}>
                        {stripParenthetical(activeModalVariant.name)}
                      </h3>
                      <div className="text-[12px] truncate mt-0.5" style={{ color: theme.textSecondary }}>
                        {getVariantSubtitle(activeModalVariant, modalMeta)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModalVariant(null)}
                    className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center hover:opacity-70 shrink-0 cursor-pointer transition-opacity"
                    style={{ color: theme.textMutedHex }}
                    aria-label="Close rules"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Zone 2: Scrollable Body (flex-1 min-h-0 overflow-y-auto) */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
                <div
                  className="flex justify-center p-3 rounded-xl border"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <VariantMiniBoard
                    variantId={activeModalVariant.id}
                    config={modalMeta.config}
                    sizePx={160}
                    showCoords={true}
                  />
                </div>

                <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary }}>
                  {activeModalVariant.description}
                </p>

                <div
                  className="rounded-xl divide-y border overflow-hidden text-xs"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <div className="px-3 py-2 flex items-baseline justify-between gap-3" style={{ borderColor: theme.cardBorderHex }}>
                    <span className="text-[11px] shrink-0 font-medium" style={{ color: theme.textMutedHex }}>Victory Goal</span>
                    <span className="font-bold text-right">{modalMeta.winSummary}</span>
                  </div>
                  {modalMeta.fairyPieces.length > 0 && (
                    <div className="px-3 py-2 flex items-center justify-between gap-2 flex-wrap" style={{ borderColor: theme.cardBorderHex }}>
                      <span className="text-[11px] font-medium" style={{ color: theme.textMutedHex }}>Special Pieces</span>
                      <div className="flex flex-wrap items-center gap-2">
                        {modalMeta.fairyPieces.map(pt => {
                          const def = ALL_CUSTOM_PIECE_DEFS.find(d => d.type === pt);
                          return (
                            <span key={pt} className="inline-flex items-center gap-1 font-semibold">
                              <span className="w-4 h-4 inline-flex">
                                <ChessPieceIcon type={pt} color="w" set={pieceSet} />
                              </span>
                              <span>{def?.name.split('(')[0].trim() || pt.toUpperCase()}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                    Special Rules &amp; Mechanics
                  </h4>
                  <div className="flex flex-col gap-1.5">
                    {activeModalVariant.specialRules.map((rule, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs" style={{ color: theme.textPrimary }}>
                        <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: theme.accentHex }} />
                        <span>{rule}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Zone 3: Sticky Action Footer (shrink-0 border-t pb-safe) */}
              <div
                className="shrink-0 p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 w-full"
                style={{
                  borderColor: theme.cardBorderHex,
                  backgroundColor: theme.cardHex
                }}
              >
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => toggleCompare(activeModalVariant.id)}
                    className="h-10 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 hover:opacity-85 transition cursor-pointer min-w-0"
                    style={{
                      backgroundColor: inCompare ? `${theme.accentHex}20` : theme.cardSecondaryHex,
                      borderColor: inCompare ? theme.accentHex : theme.cardBorderHex,
                      color: inCompare ? theme.accentHex : theme.textPrimary
                    }}
                    aria-label={`Toggle compare for ${activeModalVariant.name}`}
                  >
                    <GitCompareArrows className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Compare ({compareIds.length}/2)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const id = activeModalVariant.id;
                      setActiveModalVariant(null);
                      handleForkToCustomMode(id);
                    }}
                    className="h-10 px-3.5 rounded-xl text-xs font-semibold border flex items-center justify-center hover:opacity-85 transition cursor-pointer min-w-0"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.textPrimary
                    }}
                  >
                    <span className="truncate">Remix Rules</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const id = activeModalVariant.id;
                    setActiveModalVariant(null);
                    onSelectVariant(id);
                  }}
                  className="w-full sm:w-auto sm:min-w-[140px] min-h-[44px] h-11 sm:h-10 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition hover:opacity-90 cursor-pointer shadow-sm min-w-0"
                  style={{
                    backgroundColor: theme.accentHex,
                    color: theme.accentTextHex
                  }}
                >
                  <Swords className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="truncate">Play Variant</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}
    </div>
  );
};

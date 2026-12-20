import React from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { AppThemeConfig } from '../theme/themes';
import {
  ARENA_COLOR_PRESETS,
  ArenaColorState,
  getArenaColorLabel,
  normalizeHexColor,
  resetArenaColor,
  setArenaColorPreset,
  setArenaCustomHex
} from '../theme/arenaColorPresets';
import {
  CARVED_WOOD_PRESETS,
  CarvedWoodId,
  ELECTRIC_VARIANTS,
  ElectricVariantId,
  HAIRLINE_VARIANTS,
  HairlineVariantId,
  getCarvedWoodLabel,
  getElectricVariantLabel,
  getHairlineVariantLabel,
  resetCarvedWoodPreset,
  resetElectricVariant,
  resetHairlineVariant,
  setCarvedWoodPreset,
  setElectricVariant,
  setHairlineVariant
} from '../theme/boardVariantPresets';

export type BoardCustomizationMenu =
  | 'arena-board'
  | 'hairline-board'
  | 'electric-board'
  | 'carved-board';

export function getBoardModalId(menu: BoardCustomizationMenu): string {
  return menu === 'arena-board' ? 'arena-colorway-modal' : `${menu}-modal`;
}

interface BoardVariantModalProps {
  menu: BoardCustomizationMenu;
  theme: AppThemeConfig;
  stickySurfaceBg: string;
  previewNode: React.ReactNode;
  arenaState: ArenaColorState;
  customHexDraft: string;
  onCustomHexDraftChange: (value: string) => void;
  hairlineVariant: HairlineVariantId;
  electricVariant: ElectricVariantId;
  carvedWood: CarvedWoodId;
  onClose: () => void;
}

export const BoardVariantModal: React.FC<BoardVariantModalProps> = ({
  menu,
  theme,
  stickySurfaceBg,
  previewNode,
  arenaState,
  customHexDraft,
  onCustomHexDraftChange,
  hairlineVariant,
  electricVariant,
  carvedWood,
  onClose
}) => {
  const modalId = getBoardModalId(menu);
  const titleId = `${modalId}-title`;

  const activeArenaLabel = getArenaColorLabel(arenaState);
  const activeHairlineLabel = getHairlineVariantLabel(hairlineVariant);
  const activeElectricLabel = getElectricVariantLabel(electricVariant);
  const activeCarvedLabel = getCarvedWoodLabel(carvedWood);

  const meta = (() => {
    switch (menu) {
      case 'arena-board':
        return {
          title: 'Arena Colorway',
          subtitle: activeArenaLabel,
          previewTitle: `Arena · ${activeArenaLabel}`,
          description: 'Auto-tints squares, bezel glow, and Tournament piece trim.',
          borderAccent: 'var(--arena-accent, #4ade80)',
          subtitleColor: 'var(--arena-accent, #4ade80)',
          closeLabel: 'Close Arena colorway popup'
        };
      case 'hairline-board':
        return {
          title: 'Hairline Polarity',
          subtitle: activeHairlineLabel,
          previewTitle: `Hairline · ${activeHairlineLabel}`,
          description: 'Inverts black and white across squares, frame, and Minimal piece trim.',
          borderAccent: hairlineVariant === 'inverted' ? '#e2e8f0' : theme.accentHex,
          subtitleColor: hairlineVariant === 'inverted' ? '#e2e8f0' : theme.textSecondary,
          closeLabel: 'Close Hairline polarity popup'
        };
      case 'electric-board':
        return {
          title: 'Electric Polarity',
          subtitle: activeElectricLabel,
          previewTitle: `Electric · ${activeElectricLabel}`,
          description: 'Swaps blue and yellow across blueprint grid, conduits, and Electric pieces.',
          borderAccent: 'var(--electric-accent, #facc15)',
          subtitleColor: 'var(--electric-accent, #facc15)',
          closeLabel: 'Close Electric polarity popup'
        };
      case 'carved-board':
        return {
          title: 'Carved Wood',
          subtitle: activeCarvedLabel,
          previewTitle: `Carved · ${activeCarvedLabel}`,
          description: 'Updates wood-grain squares, mitered frame, and Carved piece finishes.',
          borderAccent: 'var(--carved-accent, #e6c280)',
          subtitleColor: 'var(--carved-accent, #e6c280)',
          closeLabel: 'Close Carved wood popup'
        };
    }
  })();

  const isCustomArena = arenaState.mode === 'custom';

  const handleReset = () => {
    if (menu === 'hairline-board') resetHairlineVariant();
    else if (menu === 'electric-board') resetElectricVariant();
    else if (menu === 'carved-board') resetCarvedWoodPreset();
    else resetArenaColor();
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={e => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id={modalId}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-sm rounded-2xl border shadow-2xl animate-modal-reveal overflow-hidden"
        style={{
          backgroundColor: theme.cardHex,
          borderColor: meta.borderAccent,
          color: theme.textPrimary
        }}
        onMouseDown={e => e.stopPropagation()}
        onClick={e => e.stopPropagation()}
      >
        {/* Popup Header */}
        <div
          className="flex items-center justify-between gap-3 px-4 py-3 border-b"
          style={{ borderColor: theme.cardBorderHex }}
        >
          <div className="min-w-0">
            <h3
              id={titleId}
              className="font-display text-sm font-bold leading-tight truncate"
              style={{ color: theme.textPrimary }}
            >
              {meta.title}
            </h3>
            <p className="text-[11px] font-semibold truncate mt-0.5" style={{ color: meta.subtitleColor }}>
              {meta.subtitle}
            </p>
          </div>
          <button
            type="button"
            aria-label={meta.closeLabel}
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition hover:opacity-80 cursor-pointer shrink-0"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              color: theme.textSecondary
            }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Popup Body */}
        <div className="p-4 space-y-4">
          {/* Live Board + Paired Pieces Preview */}
          <div
            className="p-3 rounded-xl flex items-center gap-3"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              border: `1px solid ${theme.cardBorderHex}`
            }}
          >
            {previewNode}
            <div className="min-w-0 space-y-1">
              <div
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: theme.textMutedHex }}
              >
                Live Preview
              </div>
              <div className="text-xs font-bold truncate" style={{ color: theme.textPrimary }}>
                {meta.previewTitle}
              </div>
              <p className="text-[11px] leading-snug" style={{ color: theme.textMutedHex }}>
                {meta.description}
              </p>
            </div>
          </div>

          {menu === 'arena-board' && (
            <>
              <div className="space-y-2">
                <div
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: theme.textMutedHex }}
                >
                  Presets
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {ARENA_COLOR_PRESETS.map(preset => {
                    const selectedPreset = arenaState.mode === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={selectedPreset}
                        onClick={() => setArenaColorPreset(preset.id)}
                        className="flex flex-col items-center gap-1.5 p-2 rounded-xl transition cursor-pointer min-w-0 hover:opacity-95 active:scale-95"
                        style={{
                          backgroundColor: selectedPreset ? `${theme.accentHex}1c` : theme.cardSecondaryHex,
                          border: `1.5px solid ${selectedPreset ? preset.accentHex : theme.cardBorderHex}`
                        }}
                      >
                        <span
                          className="w-7 h-7 rounded-md grid grid-cols-2 grid-rows-2 overflow-hidden shrink-0"
                          style={{ boxShadow: `0 0 0 1px ${preset.accentHex}` }}
                          aria-hidden="true"
                        >
                          <span style={{ backgroundColor: preset.lightSquareHex }} />
                          <span style={{ backgroundColor: preset.darkSquareHex }} />
                          <span style={{ backgroundColor: preset.darkSquareHex }} />
                          <span style={{ backgroundColor: preset.lightSquareHex }} />
                        </span>
                        <span
                          className="text-[10px] font-semibold truncate w-full text-center leading-tight"
                          style={{ color: selectedPreset ? theme.textPrimary : theme.textMutedHex }}
                        >
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="pt-3 border-t flex items-center justify-between gap-3"
                style={{ borderColor: theme.cardBorderHex }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <label
                    htmlFor="arena-custom-accent-picker"
                    className="relative w-9 h-9 rounded-lg overflow-hidden shrink-0 cursor-pointer border-2"
                    style={{
                      borderColor: isCustomArena ? 'var(--arena-accent, #4ade80)' : theme.cardBorderHex,
                      backgroundColor: arenaState.customHex
                    }}
                    title="Pick a custom Arena accent color"
                  >
                    <input
                      id="arena-custom-accent-picker"
                      type="color"
                      value={arenaState.customHex}
                      onChange={e => {
                        setArenaCustomHex(e.target.value);
                        onCustomHexDraftChange(e.target.value.toUpperCase());
                      }}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </label>
                  <div className="flex flex-col min-w-0">
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider leading-tight"
                      style={{ color: theme.textMutedHex }}
                    >
                      Custom Accent
                    </span>
                    <input
                      type="text"
                      value={customHexDraft}
                      aria-label="Custom Arena accent hex color"
                      maxLength={7}
                      spellCheck={false}
                      onChange={e => {
                        const raw = e.target.value;
                        onCustomHexDraftChange(raw.toUpperCase());
                        const valid = normalizeHexColor(raw);
                        if (valid) setArenaCustomHex(valid);
                      }}
                      onBlur={() => {
                        const valid = normalizeHexColor(customHexDraft);
                        if (valid) {
                          onCustomHexDraftChange(valid.toUpperCase());
                          setArenaCustomHex(valid);
                        } else {
                          onCustomHexDraftChange(arenaState.customHex.toUpperCase());
                        }
                      }}
                      className="w-[82px] mt-1 px-2 py-1 rounded-md text-xs font-mono font-semibold border focus:outline-none focus:ring-1"
                      style={{
                        backgroundColor: theme.cardSecondaryHex,
                        borderColor: isCustomArena ? theme.accentHex : theme.cardBorderHex,
                        color: theme.textPrimary
                      }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3 py-2 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition hover:opacity-85 cursor-pointer shrink-0"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    border: `1px solid ${theme.cardBorderHex}`,
                    color: theme.textSecondary
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </>
          )}

          {menu === 'hairline-board' && (
            <div className="space-y-2">
              <div
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: theme.textMutedHex }}
              >
                Options
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {HAIRLINE_VARIANTS.map(preset => {
                  const selected = hairlineVariant === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setHairlineVariant(preset.id)}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl transition cursor-pointer min-w-0 hover:opacity-95 active:scale-[0.98] text-left"
                      style={{
                        backgroundColor: selected ? `${theme.accentHex}1c` : theme.cardSecondaryHex,
                        border: `1.5px solid ${selected ? theme.accentHex : theme.cardBorderHex}`
                      }}
                    >
                      <span
                        className="w-8 h-8 rounded-md grid grid-cols-2 grid-rows-2 overflow-hidden shrink-0"
                        style={{ boxShadow: `0 0 0 1px ${preset.accentHex}` }}
                        aria-hidden="true"
                      >
                        <span style={{ backgroundColor: preset.lightSquareHex }} />
                        <span style={{ backgroundColor: preset.darkSquareHex }} />
                        <span style={{ backgroundColor: preset.darkSquareHex }} />
                        <span style={{ backgroundColor: preset.lightSquareHex }} />
                      </span>
                      <span
                        className="text-xs font-semibold truncate leading-tight"
                        style={{ color: selected ? theme.textPrimary : theme.textSecondary }}
                      >
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {menu === 'electric-board' && (
            <div className="space-y-2">
              <div
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: theme.textMutedHex }}
              >
                Options
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {ELECTRIC_VARIANTS.map(preset => {
                  const selected = electricVariant === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setElectricVariant(preset.id)}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl transition cursor-pointer min-w-0 hover:opacity-95 active:scale-[0.98] text-left"
                      style={{
                        backgroundColor: selected ? `${theme.accentHex}1c` : theme.cardSecondaryHex,
                        border: `1.5px solid ${selected ? preset.accentHex : theme.cardBorderHex}`
                      }}
                    >
                      <span
                        className="w-8 h-8 rounded-md grid grid-cols-2 grid-rows-2 overflow-hidden shrink-0"
                        style={{ boxShadow: `0 0 0 1px ${preset.accentHex}` }}
                        aria-hidden="true"
                      >
                        <span style={{ backgroundColor: preset.lightSquareHex }} />
                        <span style={{ backgroundColor: preset.darkSquareHex }} />
                        <span style={{ backgroundColor: preset.darkSquareHex }} />
                        <span style={{ backgroundColor: preset.lightSquareHex }} />
                      </span>
                      <span
                        className="text-xs font-semibold truncate leading-tight"
                        style={{ color: selected ? theme.textPrimary : theme.textSecondary }}
                      >
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {menu === 'carved-board' && (
            <div className="space-y-2">
              <div
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: theme.textMutedHex }}
              >
                Wood Presets
              </div>
              <div className="grid grid-cols-3 gap-2">
                {CARVED_WOOD_PRESETS.map(preset => {
                  const selected = carvedWood === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setCarvedWoodPreset(preset.id)}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-xl transition cursor-pointer min-w-0 hover:opacity-95 active:scale-95"
                      style={{
                        backgroundColor: selected ? `${theme.accentHex}1c` : theme.cardSecondaryHex,
                        border: `1.5px solid ${selected ? preset.accentHex : theme.cardBorderHex}`
                      }}
                    >
                      <span
                        className="w-8 h-8 rounded-md grid grid-cols-2 grid-rows-2 overflow-hidden shrink-0"
                        style={{ boxShadow: `0 0 0 1px ${preset.accentHex}` }}
                        aria-hidden="true"
                      >
                        <span style={{ backgroundColor: preset.lightSquareHex }} />
                        <span style={{ backgroundColor: preset.darkSquareHex }} />
                        <span style={{ backgroundColor: preset.darkSquareHex }} />
                        <span style={{ backgroundColor: preset.lightSquareHex }} />
                      </span>
                      <span
                        className="text-[11px] font-semibold truncate w-full text-center leading-tight"
                        style={{ color: selected ? theme.textPrimary : theme.textMutedHex }}
                      >
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Popup Footer */}
        <div
          className={`px-4 py-3 border-t flex items-center gap-2 ${
            menu === 'arena-board' ? 'justify-end' : 'justify-between'
          }`}
          style={{
            backgroundColor: stickySurfaceBg,
            borderColor: theme.cardBorderHex
          }}
        >
          {menu !== 'arena-board' && (
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[36px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                border: `1px solid ${theme.cardBorderHex}`,
                color: theme.textSecondary
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            style={{
              backgroundColor: theme.accentHex,
              color: theme.accentTextHex
            }}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

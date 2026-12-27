import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { AppThemeConfig, BoardThemeConfig, getAppTheme, resolveBoardTheme } from '../theme/themes';
import { MotionPresetId, BoardThemeId, CustomBoardRecipe, KingFinialStyle, MoveImpactFxMode, PieceSetId, SoundPackId, UserSettings } from '../types/chess';
import { sounds } from '../utils/sound';
import { isOfflineAndroidApkRuntime } from '../utils/androidBridge';
import { resolveViewportTier } from '../hooks/useViewportTier';

const HIDE_PLATING_STORAGE_KEY = 'gm_hide_board_plating_v1';

interface ThemeContextType {
  theme: AppThemeConfig;
  boardTheme: BoardThemeConfig;
  pieceSet: PieceSetId;
  kingFinial: KingFinialStyle;
  settings: UserSettings;
  effectiveMotion: MotionPresetId;
}

export interface PieceDisplayContextType {
  pieceSet: PieceSetId;
  kingFinial: KingFinialStyle;
  batterySaver: boolean;
}

export interface BoardRuntimeContextType {
  boardTheme: BoardThemeConfig;
  boardThemeId: BoardThemeId;
  basicClassicBoardId: BoardThemeId;
  matchBoardToPieces: boolean;
  boardGradient: boolean;
  customBoards: CustomBoardRecipe[];
  pieceSet: PieceSetId;
  kingFinial: KingFinialStyle;
  boardSize: number;
  canUseBoardPlating: boolean;
  hideBoardPlating: boolean;
  toggleHideBoardPlating: () => void;
  showCoordinates: 'inside' | 'outside' | 'hidden';
  highlightLegalMoves: boolean;
  moveInputMethod: UserSettings['moveInputMethod'];
  autoQueen: boolean;
  batterySaver: boolean;
  effectiveMotion: MotionPresetId;
  keyboardControl: boolean;
  moveImpactFx: MoveImpactFxMode;
}

const defaultSettings: UserSettings = {
  appTheme: 'studio_charcoal',
  colorMode: 'dark',
  boardTheme: 'basic',
  basicClassicBoardId: 'wood',
  boardGradient: false,
  activeCoachId: 'coach_mateo',
  themeMigratedCarbonVolt: true,
  themeMigratedObsidian: true,
  themeMigratedInkVermilion: true,
  themeMigratedStudioCharcoal: true,
  matchBoardToPieces: false,
  customBoards: [],
  pieceSet: 'basic_cburnett',
  kingFinial: 'crescent',
  soundEnabled: true,
  soundVolume: 0.6,
  soundPack: 'classic',
  moveImpactFx: 'subtle',
  hapticsEnabled: true,
  batterySaver: false,
  motionPreset: 'subtle',
  wallpaperEffect: 'auto',
  wallpaperIntensity: 65,
  enable3dTilt: true,
  enableParallax: true,
  enableFilmGrain: true,
  evalBarPosition: 'left',
  boardSize: 100,
  showLiveEval: true,
  showCoordinates: 'inside',
  showBestMoveArrow: true,
  autoQueenMigratedOff: true,
  autoQueen: false,
  moveInputMethod: 'both',
  keyboardControl: false,
  notationInput: false,
  autoFlipLocal2P: false,
  premoveMode: 'infinite',
  aiThinkingMode: 'human',
  highlightLegalMoves: true,
  engineMaxDepth: 16,
};

const defaultTheme = getAppTheme('studio_charcoal', 'dark');
const defaultBoardTheme = resolveBoardTheme(defaultSettings);

const defaultContext: ThemeContextType = {
  theme: defaultTheme,
  boardTheme: defaultBoardTheme,
  pieceSet: 'basic_cburnett',
  kingFinial: 'crescent',
  settings: defaultSettings,
  effectiveMotion: 'subtle'
};

const defaultPieceDisplayContext: PieceDisplayContextType = {
  pieceSet: 'basic_cburnett',
  kingFinial: 'crescent',
  batterySaver: false
};

const defaultBoardRuntimeContext: BoardRuntimeContextType = {
  boardTheme: defaultBoardTheme,
  boardThemeId: defaultSettings.boardTheme,
  basicClassicBoardId: defaultSettings.basicClassicBoardId || 'wood',
  matchBoardToPieces: false,
  boardGradient: false,
  customBoards: [],
  pieceSet: 'basic_cburnett',
  kingFinial: 'crescent',
  boardSize: 100,
  canUseBoardPlating: false,
  hideBoardPlating: true,
  toggleHideBoardPlating: () => {},
  showCoordinates: 'inside',
  highlightLegalMoves: true,
  moveInputMethod: 'both',
  autoQueen: false,
  batterySaver: false,
  effectiveMotion: 'subtle',
  keyboardControl: false,
  moveImpactFx: 'subtle'
};

export const ThemeContext = createContext<ThemeContextType>(defaultContext);
export const PieceDisplayContext = createContext<PieceDisplayContextType>(defaultPieceDisplayContext);
export const BoardRuntimeContext = createContext<BoardRuntimeContextType>(defaultBoardRuntimeContext);

export const useAppTheme = () => useContext(ThemeContext);
export const usePieceDisplay = () => useContext(PieceDisplayContext);
export const useBoardRuntime = () => useContext(BoardRuntimeContext);

export const ThemeProvider: React.FC<{
  settings: UserSettings;
  children: React.ReactNode;
}> = ({ settings, children }) => {
  const appThemeId = settings.appTheme || 'studio_charcoal';
  const colorMode = settings.colorMode || 'dark';
  const boardThemeId = settings.boardTheme || settings.basicClassicBoardId || 'wood';
  const basicClassicBoardId: BoardThemeId = settings.basicClassicBoardId || 'wood';
  const matchBoardToPieces = settings.matchBoardToPieces === true;
  const boardGradient = Boolean(settings.boardGradient);
  const customBoards = settings.customBoards || [];
  const pieceSet: PieceSetId = settings.pieceSet || 'basic_cburnett';
  const kingFinial: KingFinialStyle = settings.kingFinial || 'crescent';
  const batterySaver = Boolean(settings.batterySaver);
  const boardSize = settings.boardSize ?? 100;
  const showCoordinates = settings.showCoordinates || 'inside';
  const highlightLegalMoves = settings.highlightLegalMoves !== false;
  const moveInputMethod = settings.moveInputMethod || 'both';
  const autoQueen = settings.autoQueen === true;
  const keyboardControl = Boolean(settings.keyboardControl);
  const moveImpactFx: MoveImpactFxMode = settings.moveImpactFx || 'subtle';
  const soundPack: SoundPackId = settings.soundPack || 'classic';
  const [canUseBoardPlating, setCanUseBoardPlating] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !isOfflineAndroidApkRuntime() && resolveViewportTier(window.innerWidth) === 'desktop';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      const next = !isOfflineAndroidApkRuntime() && resolveViewportTier(window.innerWidth) === 'desktop';
      setCanUseBoardPlating(prev => (prev === next ? prev : next));
    };
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);

  const [savedHideBoardPlating, setSavedHideBoardPlating] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return true;
      const saved = window.localStorage.getItem(HIDE_PLATING_STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const hideBoardPlating = canUseBoardPlating ? savedHideBoardPlating : true;

  const toggleHideBoardPlating = useCallback(() => {
    if (!canUseBoardPlating) return;
    setSavedHideBoardPlating(prev => {
      const next = !prev;
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(HIDE_PLATING_STORAGE_KEY, next ? '1' : '0');
        }
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [canUseBoardPlating]);

  useEffect(() => {
    sounds.setEnabled(settings.soundEnabled !== false);
    sounds.setVolume(typeof settings.soundVolume === 'number' ? settings.soundVolume : 0.6);
    sounds.setSoundPack(soundPack);
  }, [settings.soundEnabled, settings.soundVolume, soundPack]);

  const theme = useMemo(
    () => getAppTheme(appThemeId, colorMode),
    [appThemeId, colorMode]
  );

  const boardTheme = useMemo(
    () =>
      resolveBoardTheme({
        boardTheme: boardThemeId,
        basicClassicBoardId,
        boardGradient,
        matchBoardToPieces,
        pieceSet,
        customBoards
      }),
    [boardThemeId, basicClassicBoardId, boardGradient, matchBoardToPieces, pieceSet, customBoards]
  );

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const effectiveMotion: MotionPresetId =
    prefersReducedMotion || batterySaver
      ? 'off'
      : settings.motionPreset === 'off' || settings.motionPreset === 'full'
      ? settings.motionPreset
      : 'subtle';

  // Sync root classes, theme attributes, and CSS custom properties before paint
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    root.dataset.colorMode = theme.mode;
    root.dataset.motionMode = effectiveMotion;
    root.dataset.batterySaver = batterySaver ? 'true' : 'false';
    root.classList.toggle('dark', theme.mode === 'dark');
    root.classList.toggle('light', theme.mode === 'light');
    root.style.colorScheme = theme.mode;

    root.style.setProperty('--bg-color', theme.bgHex);
    root.style.setProperty('--gm-bg', theme.bgHex);
    root.style.setProperty('--bg-gradient', theme.bgGradient);
    root.style.setProperty('--gm-bg-gradient', theme.bgGradient);
    root.style.setProperty('--gm-header', theme.headerHex);
    root.style.setProperty('--gm-card', theme.cardHex);
    root.style.setProperty('--gm-card-2', theme.cardSecondaryHex);
    root.style.setProperty('--gm-border', theme.cardBorderHex);
    root.style.setProperty('--gm-accent', theme.accentHex);
    root.style.setProperty('--gm-accent-2', theme.accent2Hex);
    root.style.setProperty('--gm-accent-tint', theme.accentTintHex || theme.cardSecondaryHex);
    root.style.setProperty('--gm-accent-text', theme.accentTextHex);
    root.style.setProperty('--gm-text', theme.textPrimary);
    root.style.setProperty('--gm-text-2', theme.textSecondary);
    root.style.setProperty('--gm-muted', theme.textMutedHex);
    root.style.setProperty('--gm-hover', theme.surfaceHoverHex);
    const fxIntensity = typeof settings.wallpaperIntensity === 'number' ? settings.wallpaperIntensity : 65;
    root.style.setProperty('--gm-fx-intensity', String(Math.max(0, Math.min(1, fxIntensity / 100))));
  }, [theme, effectiveMotion, batterySaver, settings.wallpaperIntensity]);

  // Sync root board colors & textures independently from dark/light or app-theme toggles
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.boardTheme = boardTheme.id;
    root.style.setProperty('--square-light', boardTheme.lightHex);
    root.style.setProperty('--square-dark', boardTheme.darkHex);
    root.style.setProperty('--square-selected', boardTheme.selectedHex);
    root.style.setProperty('--square-last-move', boardTheme.lastMoveHex);
    root.style.setProperty('--coord-light', boardTheme.coordLight);
    root.style.setProperty('--coord-dark', boardTheme.coordDark);
    root.style.setProperty('--square-tex-light', boardTheme.squareTexture?.light || 'none');
    root.style.setProperty('--square-tex-dark', boardTheme.squareTexture?.dark || 'none');
  }, [boardTheme]);

  const pieceDisplayValue = useMemo<PieceDisplayContextType>(
    () => ({ pieceSet, kingFinial, batterySaver }),
    [pieceSet, kingFinial, batterySaver]
  );

  const boardRuntimeValue = useMemo<BoardRuntimeContextType>(
    () => ({
      boardTheme,
      boardThemeId,
      basicClassicBoardId,
      matchBoardToPieces,
      boardGradient,
      customBoards,
      pieceSet,
      kingFinial,
      boardSize,
      canUseBoardPlating,
      hideBoardPlating,
      toggleHideBoardPlating,
      showCoordinates,
      highlightLegalMoves,
      moveInputMethod,
      autoQueen,
      batterySaver,
      effectiveMotion,
      keyboardControl,
      moveImpactFx
    }),
    [
      boardTheme,
      boardThemeId,
      basicClassicBoardId,
      matchBoardToPieces,
      boardGradient,
      customBoards,
      pieceSet,
      kingFinial,
      boardSize,
      canUseBoardPlating,
      hideBoardPlating,
      toggleHideBoardPlating,
      showCoordinates,
      highlightLegalMoves,
      moveInputMethod,
      autoQueen,
      batterySaver,
      effectiveMotion,
      keyboardControl,
      moveImpactFx
    ]
  );

  const themeValue = useMemo<ThemeContextType>(
    () => ({ theme, boardTheme, pieceSet, kingFinial, settings, effectiveMotion }),
    [theme, boardTheme, pieceSet, kingFinial, settings, effectiveMotion]
  );

  return (
    <ThemeContext.Provider value={themeValue}>
      <BoardRuntimeContext.Provider value={boardRuntimeValue}>
        <PieceDisplayContext.Provider value={pieceDisplayValue}>
          {children}
        </PieceDisplayContext.Provider>
      </BoardRuntimeContext.Provider>
    </ThemeContext.Provider>
  );
};

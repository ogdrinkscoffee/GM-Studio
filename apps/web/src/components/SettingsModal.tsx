import React, { useState, useEffect, useRef } from 'react';
import {
  UserSettings,
  KingFinialStyle,
  BoardThemeId,
  PieceSetId,
  SoundPackId,
  MoveImpactFxMode,
  PieceType,
  PieceColor,
  UserProfile,
  GameHistoryItem,
  MotionPresetId,
  WallpaperEffectId
} from '../types/chess';
import { SOUND_PACKS, sounds } from '../utils/sound';
import {
  ALL_15_BOARD_THEMES,
  ALL_15_PIECE_SETS,
  APP_THEME_FAMILIES,
  BASIC_CLASSIC_PIECE_SETS,
  BoardThemeConfig,
  SIGNATURE_BOARDS,
  SIGNATURE_PIECE_SETS,
  buildCustomBoard,
  getAppTheme,
  getBoardTheme,
  hasTiledSquareTexture,
  isBasicPieceSet,
  isClassicBoardId,
  resolveBoardTheme
} from '../theme/themes';
import { ChessPieceIcon } from './ChessPieces';
import { BoardEditor } from './BoardEditor';
import { BoardFrame } from './BoardFrame';
import { SignatureChassis } from './SignatureChassis';
import { getSignatureSkin } from '../theme/signatureSkins';
import {
  ArenaColorState,
  getArenaColorLabel,
  readArenaColorState,
  subscribeArenaColorState
} from '../theme/arenaColorPresets';
import {
  CarvedWoodId,
  ElectricVariantId,
  HairlineVariantId,
  getCarvedWoodLabel,
  getElectricVariantLabel,
  getHairlineVariantLabel,
  readCarvedWoodPreset,
  readElectricVariant,
  readHairlineVariant,
  subscribeCarvedWood,
  subscribeElectricVariant,
  subscribeHairlineVariant
} from '../theme/boardVariantPresets';
import {
  BoardCustomizationMenu,
  BoardVariantModal,
  getBoardModalId
} from './BoardVariantModal';
import {
  Palette,
  Sparkles,
  BatteryCharging,
  Volume2,
  X,
  Check,
  Moon,
  Sun,
  FastForward,
  MousePointerClick,
  Keyboard,
  Terminal,
  FlipVertical2,
  Timer,
  Eye,
  Wand2,
  RotateCcw,
  AlertTriangle,
  Compass,
  Cpu,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  RefreshCw,
  Download,
  Upload,
  CloudUpload,
  CloudDownload,
  KeyRound,
  HardDrive
} from 'lucide-react';
import { runVariantEngineDiagnostics, VariantDiagnosticReport } from '../engine/engineDiagnostics';
import { getEngineRuntimeStatus, resetEngineWorkers } from '../engine/engineClient';
import { PLAYSTYLE_PROFILES, normalizePlayStyle } from '../engine/playstyleSelector';
import { LegalTab } from './LegalModal';
import { DiagnosticsDrawer } from './DiagnosticsDrawer';
import { DlcManagerPanel } from './DlcManagerPanel';
import { DlcPackId } from '../core/dlc/dlcManifest';
import { OPEN_DLC_SETTINGS_EVENT } from '../core/dlc/dlcManager';
import { useAppTheme, useBoardRuntime } from '../context/ThemeContext';
import { HorizontalScrollRow } from './HorizontalScrollRow';
import { applyProgressSnapshotToLocalStorage } from '../engine/cloudSyncMerge';
import {
  buildStudioBackupJson,
  loadRememberedVaultId,
  parseStudioBackupJson,
  pullAndMergeVault,
  pushEncryptedVault
} from '../utils/cloudSyncClient';
import {
  MAX_BACKUP_IMPORT_BYTES,
  buildLocalDiagnosticReport,
  createAtomicBackupBundle,
  createPgnArchiveManifest,
  validateBackupPayload
} from '../utils/backupAndDiagnostics';
import { ApiProblemError } from '../utils/problemDetails';
import { SyncConflictDescriptor, SyncConflictModal } from './SyncConflictModal';
import { PWAInstallButton } from './PWAInstallButton';
import { InlineRefreshHairline } from './ui/Skeleton';
import { WallpaperLayers, resolveWallpaperEffect } from './ui/AmbientWallpaper';
import { TiltCard } from './ui/TiltCard';
import { CountUp } from './ui/CountUp';
import { getAndroidApkDownloadUrl } from '../config/apk';
import {
  getAndroidUpdateStateSnapshot,
  hasAndroidNativeBridge,
  triggerAndroidUpdateCheck
} from '../utils/androidBridge';

export type SettingsTabId = 'customization' | 'gameplay' | 'dlc';

interface SettingsModalProps {
  settings: UserSettings;
  isOpen: boolean;
  onClose: () => void;
  onSaveSettings: (settings: UserSettings) => void;
  fullDataPayload: unknown;
  onRestoreDataPayload: (payload: unknown) => void;
  onResetLocalData?: () => void;
  initialTab?: SettingsTabId;
  onOpenLegalModal?: (tab: LegalTab) => void;
}

const ZOOMED_SLICE_4X4: Array<Array<[PieceType, PieceColor] | null>> = [
  [null, ['q', 'b'], ['k', 'b'], null],
  [['p', 'b'], null, ['p', 'b'], null],
  [null, ['n', 'w'], ['p', 'w'], null],
  [['r', 'w'], null, ['k', 'w'], null]
];

const TILED_SWATCH_OFFSETS = ['0px 0px', '41px 23px', '83px 59px', '19px 91px', '67px 37px'];

const BOARD_DYNAMIC_VARS: Record<
  string,
  {
    light: string;
    dark: string;
    plating: string;
    rim: string;
    innerLine: string;
  }
> = {
  sig_neo: {
    light: 'var(--arena-sq-light-1, #f5f5ee)',
    dark: 'var(--arena-sq-dark-1, #3b7c54)',
    plating: '',
    rim: '',
    innerLine: 'var(--arena-accent, #4ade80)'
  },
  sig_minimal: {
    light: 'var(--hairline-sq-light-1, #fafaf8)',
    dark: 'var(--hairline-sq-dark-1, #cdd1d7)',
    plating: 'var(--hairline-bezel-bg, linear-gradient(180deg, #fafaf8 0%, #ededeb 100%))',
    rim: 'var(--hairline-rim, #cfd0cb)',
    innerLine: 'var(--hairline-inner, #334155)'
  },
  sig_modern: {
    light: 'var(--electric-sq-light-1, #e4f2ff)',
    dark: 'var(--electric-sq-dark-1, #1e3f78)',
    plating: 'var(--electric-bezel-bg, linear-gradient(165deg, #151e30 0%, #0d1526 48%, #080d18 100%))',
    rim: 'var(--electric-rim, #060a14)',
    innerLine: 'var(--electric-inner, #38bdf8)'
  },
  sig_wood: {
    light: 'var(--carved-sq-light-1, #f2e1c4)',
    dark: 'var(--carved-sq-dark-1, #9a6442)',
    plating: 'var(--carved-bezel-bg, linear-gradient(155deg, #5f361b 0%, #3d200d 52%, #502c15 100%))',
    rim: 'var(--carved-rim, #231105)',
    innerLine: 'var(--carved-inner, #d6ae6e)'
  }
};

function getLiveBoardSquareColors(board: BoardThemeConfig): { lightHex: string; darkHex: string } {
  const dyn = BOARD_DYNAMIC_VARS[board.id];
  if (dyn) return { lightHex: dyn.light, darkHex: dyn.dark };
  return { lightHex: board.lightHex, darkHex: board.darkHex };
}

const SquareBoardSwatch: React.FC<{
  board: BoardThemeConfig;
  size?: number;
  hidePlating?: boolean;
}> = ({ board, size = 32, hidePlating }) => {
  const cells = [false, true, true, false];
  const dyn = BOARD_DYNAMIC_VARS[board.id];
  const framed = Boolean(board.frame) && !hidePlating;
  const tiled = hasTiledSquareTexture(board);
  return (
    <div
      className="rounded-lg overflow-hidden shrink-0"
      style={{
        width: size,
        height: size,
        padding: framed ? Math.max(2, Math.round(size * 0.08)) : 0,
        background: framed ? (dyn?.plating || board.frame?.plating) : undefined,
        boxShadow: framed
          ? `inset 0 0 0 1px ${dyn?.rim || board.frame!.rim}`
          : 'inset 0 0 0 1px rgba(255,255,255,0.12)'
      }}
    >
      <div
        className="w-full h-full grid grid-cols-2 grid-rows-2 rounded-[4px] overflow-hidden"
        style={{
          boxShadow: framed
            ? `0 0 0 1px ${dyn?.innerLine || board.frame!.innerLine}`
            : undefined
        }}
      >
        {cells.map((isDark, idx) => (
          <div
            key={idx}
            style={{
              backgroundColor: dyn
                ? isDark
                  ? dyn.dark
                  : dyn.light
                : isDark
                ? board.darkHex
                : board.lightHex,
              backgroundImage: isDark ? board.squareTexture?.dark : board.squareTexture?.light,
              backgroundRepeat: tiled ? 'repeat' : undefined,
              backgroundPosition: tiled ? TILED_SWATCH_OFFSETS[idx % TILED_SWATCH_OFFSETS.length] : undefined
            }}
          />
        ))}
      </div>
    </div>
  );
};

const PIECE_STRIP_ORDER: readonly PieceType[] = ['k', 'q', 'r', 'b', 'n', 'p'];

const PieceStripPreview: React.FC<{
  pieceSet: PieceSetId;
  kingFinial?: KingFinialStyle;
  lightHex: string;
  darkHex: string;
  compact?: boolean;
}> = ({ pieceSet, kingFinial, lightHex, darkHex, compact = false }) => {
  const cellClass = compact ? 'w-6 h-6' : 'w-7 h-7 sm:w-8 sm:h-8';
  return (
    <div
      className="inline-flex items-center rounded-lg overflow-hidden shrink-0"
      style={{
        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)'
      }}
    >
      {PIECE_STRIP_ORDER.map((type, idx) => {
        const isDark = idx % 2 === 1;
        return (
          <div
            key={type}
            className={`${cellClass} relative flex items-center justify-center p-0.5 shrink-0`}
            style={{
              backgroundColor: isDark ? darkHex : lightHex
            }}
          >
            <div className="w-full h-full">
              <ChessPieceIcon
                type={type}
                color="w"
                set={pieceSet}
                kingFinial={kingFinial || 'crescent'}
                disableShadowFilter
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

const ZoomedBoardPreview: React.FC<{
  board: BoardThemeConfig;
  pieceSet: PieceSetId;
  kingFinial?: KingFinialStyle;
  batterySaver?: boolean;
  hideBoardPlating?: boolean;
}> = ({ board, pieceSet, kingFinial, batterySaver, hideBoardPlating }) => {
  const sigSkin = getSignatureSkin(board.id);
  const useSigChassis = Boolean(sigSkin && !hideBoardPlating);
  const activeFrame = hideBoardPlating || useSigChassis ? undefined : board.frame;
  const tiled = hasTiledSquareTexture(board);
  const gridContent = (
    <div
      className={`grid grid-cols-4 grid-rows-4 w-full h-full overflow-hidden ${
        useSigChassis ? '' : activeFrame ? 'rounded-[3px]' : 'rounded-lg'
      }${sigSkin ? (sigSkin.skinKey === 'electric' ? ' electric-board board-grid' : ` sig-board sig-grid sig-skin-${sigSkin.skinKey}`) : ''}`}
      data-sig-skin={sigSkin?.skinKey}
      data-sig-still={batterySaver ? 'true' : undefined}
      style={{
        backgroundColor: board.darkHex,
        boxShadow: useSigChassis || activeFrame ? undefined : 'inset 0 0 0 1px rgba(255,255,255,0.12)'
      }}
    >
      {ZOOMED_SLICE_4X4.map((row, r) =>
        row.map((piece, c) => {
          const isDark = (r + c) % 2 === 1;
          const isLastMove = (r === 1 && c === 2) || (r === 2 && c === 1);
          const bg = isLastMove ? board.lastMoveHex : isDark ? board.darkHex : board.lightHex;
          const sqClass = sigSkin
            ? sigSkin.skinKey === 'electric'
              ? `square ${isDark ? 'dark' : 'light'}${isLastMove ? ' last-move' : ''}`
              : `sig-sq ${isDark ? 'sig-dark' : 'sig-light'}${isLastMove ? ' sig-last-move' : ''}`
            : '';
          return (
            <div
              key={`${r}-${c}`}
              className={`${sqClass} relative flex items-center justify-center p-[7%]`}
              style={
                sigSkin
                  ? undefined
                  : {
                      backgroundColor: bg,
                      backgroundImage: isLastMove
                        ? undefined
                        : isDark
                        ? board.squareTexture?.dark
                        : board.squareTexture?.light,
                      backgroundRepeat: tiled ? 'repeat' : undefined,
                      backgroundPosition: tiled ? TILED_SWATCH_OFFSETS[(r * 3 + c) % TILED_SWATCH_OFFSETS.length] : undefined
                    }
              }
            >
              {piece && (
                <ChessPieceIcon
                  type={piece[0]}
                  color={piece[1]}
                  set={pieceSet}
                  kingFinial={kingFinial || 'crescent'}
                />
              )}
            </div>
          );
        })
      )}
    </div>
  );

  return (
    <div className="w-[100px] h-[100px] sm:w-[112px] sm:h-[112px] shrink-0">
      {useSigChassis && sigSkin ? (
        <SignatureChassis skin={sigSkin} cols={4} rows={4} compact still={batterySaver}>
          {gridContent}
        </SignatureChassis>
      ) : (
        <BoardFrame frame={activeFrame} still={batterySaver}>
          {gridContent}
        </BoardFrame>
      )}
    </div>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  isOpen,
  onClose,
  onSaveSettings,
  fullDataPayload,
  onRestoreDataPayload,
  onResetLocalData,
  initialTab,
  onOpenLegalModal
}) => {
  const { theme: currentTheme, effectiveMotion } = useAppTheme();
  const { canUseBoardPlating, hideBoardPlating, toggleHideBoardPlating } = useBoardRuntime();
  const [current, setCurrent] = useState<UserSettings>(settings);
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab || 'customization');
  const [focusedDlcPackId, setFocusedDlcPackId] = useState<DlcPackId | null>(null);
  const [openPicker, setOpenPicker] = useState<'board' | 'pieces' | null>(null);
  const [activeMenu, setActiveMenu] = useState<'basic-board' | BoardCustomizationMenu | null>(null);
  const activeMenuPanelRef = useRef<HTMLDivElement | null>(null);
  const basicMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const boardMenuTriggerRefs = useRef<Partial<Record<BoardCustomizationMenu, HTMLButtonElement | null>>>({});
  const [showBoardEditor, setShowBoardEditor] = useState<boolean>(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [vaultId, setVaultId] = useState<string>(() => loadRememberedVaultId());
  const [vaultPassphrase, setVaultPassphrase] = useState<string>('');
  const [showEncryptedVault, setShowEncryptedVault] = useState<boolean>(false);
  const [syncBusy, setSyncBusy] = useState<'push' | 'pull' | 'import' | null>(null);
  const [syncStatus, setSyncStatus] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [vaultConflict, setVaultConflict] = useState<SyncConflictDescriptor | null>(null);
  const [vaultConflictBusy, setVaultConflictBusy] = useState(false);
  const [vaultConflictError, setVaultConflictError] = useState<string | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [arenaState, setArenaState] = useState<ArenaColorState>(() => readArenaColorState());
  const [customHexDraft, setCustomHexDraft] = useState<string>(() => readArenaColorState().customHex.toUpperCase());
  const [hairlineVariant, setHairlineVariantState] = useState<HairlineVariantId>(() => readHairlineVariant());
  const [electricVariant, setElectricVariantState] = useState<ElectricVariantId>(() => readElectricVariant());
  const [carvedWood, setCarvedWoodState] = useState<CarvedWoodId>(() => readCarvedWoodPreset());

  useEffect(() => {
    const initial = readArenaColorState();
    setArenaState(initial);
    setCustomHexDraft(initial.customHex.toUpperCase());
    setHairlineVariantState(readHairlineVariant());
    setElectricVariantState(readElectricVariant());
    setCarvedWoodState(readCarvedWoodPreset());
    const unsubArena = subscribeArenaColorState(next => {
      setArenaState(next);
      setCustomHexDraft(next.customHex.toUpperCase());
    });
    const unsubHairline = subscribeHairlineVariant(setHairlineVariantState);
    const unsubElectric = subscribeElectricVariant(setElectricVariantState);
    const unsubCarved = subscribeCarvedWood(setCarvedWoodState);
    return () => {
      unsubArena();
      unsubHairline();
      unsubElectric();
      unsubCarved();
    };
  }, []);

  const activeArenaLabel = getArenaColorLabel(arenaState);
  const activeHairlineLabel = getHairlineVariantLabel(hairlineVariant);
  const activeElectricLabel = getElectricVariantLabel(electricVariant);
  const activeCarvedLabel = getCarvedWoodLabel(carvedWood);
  const [diagnosticReport, setDiagnosticReport] = useState<VariantDiagnosticReport | null>(null);
  const [runtimeStatus, setRuntimeStatus] = useState<ReturnType<typeof getEngineRuntimeStatus> | null>(null);

  const refreshRuntimeStatus = () => {
    try {
      setRuntimeStatus(getEngineRuntimeStatus());
    } catch (err) {
      console.warn('[SettingsModal] Failed to read engine runtime status', err);
      setRuntimeStatus(null);
    }
  };

  useEffect(() => {
    if (isOpen) refreshRuntimeStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  const [runningDiagnostics, setRunningDiagnostics] = useState<boolean>(false);
  const [showSubsystemDrawer, setShowSubsystemDrawer] = useState<boolean>(false);
  const [diagnosticFilter, setDiagnosticFilter] = useState<'all' | 'fairy' | 'stockfish' | 'custom'>('all');
  const [expandedVariantId, setExpandedVariantId] = useState<string | null>(null);

  useEffect(() => {
    setCurrent(settings);
  }, [settings, isOpen]);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ packId?: DlcPackId }>).detail;
      setFocusedDlcPackId(detail?.packId ?? null);
      setActiveTab('dlc');
    };
    window.addEventListener(OPEN_DLC_SETTINGS_EVENT, handler);
    return () => window.removeEventListener(OPEN_DLC_SETTINGS_EVENT, handler);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setShowBoardEditor(false);
      setOpenPicker(null);
      setActiveMenu(null);
      setConfirmReset(false);
      setResetNotice(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !activeMenu) return;
    const isBoardPopup =
      activeMenu === 'arena-board' ||
      activeMenu === 'hairline-board' ||
      activeMenu === 'electric-board' ||
      activeMenu === 'carved-board';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const closingMenu = activeMenu;
        setActiveMenu(null);
        if (isBoardPopup) {
          boardMenuTriggerRefs.current[closingMenu as BoardCustomizationMenu]?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, activeMenu]);

  useEffect(() => {
    if (
      !isOpen ||
      !activeMenu ||
      activeMenu === 'arena-board' ||
      activeMenu === 'hairline-board' ||
      activeMenu === 'electric-board' ||
      activeMenu === 'carved-board'
    ) {
      return;
    }
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (activeMenuPanelRef.current?.contains(target)) return;
      const triggerEl = activeMenu === 'basic-board' ? basicMenuTriggerRef.current : null;
      if (triggerEl?.contains(target)) return;
      setActiveMenu(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [isOpen, activeMenu]);

  if (!isOpen) return null;

  const updateSettingImmediate = <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    const updated = { ...current, [key]: value };
    setCurrent(updated);
    onSaveSettings(updated);
  };

  const updateSettings = (patch: Partial<UserSettings>) => {
    const updated = { ...current, ...patch };
    setCurrent(updated);
    onSaveSettings(updated);
  };

  const matchBoard = current.matchBoardToPieces !== false;
  const activeBoard = resolveBoardTheme(current);
  const basicClassicId =
    current.basicClassicBoardId && ALL_15_BOARD_THEMES.some(b => b.id === current.basicClassicBoardId)
      ? current.basicClassicBoardId
      : isClassicBoardId(current.boardTheme) && current.boardTheme !== 'basic'
      ? (current.boardTheme as BoardThemeId)
      : 'wood';
  const boardGradient = Boolean(current.boardGradient);
  const basicBoardConfig = getBoardTheme('basic', [], basicClassicId, boardGradient);
  const customBoardsList = (current.customBoards || []).map(recipe => buildCustomBoard(recipe));
  const isBasicSelected =
    current.boardTheme === 'basic' ||
    isClassicBoardId(activeBoard.id) ||
    (matchBoard && isBasicPieceSet(current.pieceSet));
  const activePieceConfig =
    ALL_15_PIECE_SETS.find(p => p.id === current.pieceSet) || BASIC_CLASSIC_PIECE_SETS[0];
  const isClassicPieceSelected = isBasicPieceSet(current.pieceSet);
  const colorMode = current.colorMode === 'light' ? 'light' : 'dark';
  const activeFamily = getAppTheme(current.appTheme, colorMode);

  const activeBoardDisplayName = isBasicSelected
    ? `Basic · ${basicBoardConfig.name}`
    : activeBoard.id === 'sig_neo'
    ? `${activeBoard.name} · ${activeArenaLabel}`
    : activeBoard.id === 'sig_minimal'
    ? `${activeBoard.name} · ${activeHairlineLabel}`
    : activeBoard.id === 'sig_modern'
    ? `${activeBoard.name} · ${activeElectricLabel}`
    : activeBoard.id === 'sig_wood'
    ? `${activeBoard.name} · ${activeCarvedLabel}`
    : activeBoard.name;

  const stickySurfaceBg =
    (currentTheme.id === 'studio_charcoal' || currentTheme.id === 'lichess_obsidian') &&
    colorMode === 'dark'
      ? 'rgba(22, 21, 18, 0.95)'
      : currentTheme.headerHex;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/52 flex flex-col md:items-center md:justify-center md:p-4"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="border-0 md:border md:rounded-2xl w-full h-full md:h-auto md:max-w-2xl md:max-h-[92vh] shadow-2xl animate-modal-reveal flex flex-col overflow-hidden"
        style={{
          backgroundColor: currentTheme.cardHex,
          border: `1px solid ${currentTheme.cardBorderHex}`,
          color: currentTheme.textPrimary
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Slim 48px Header */}
        <div
          className="flex items-center justify-between gap-2 px-3 sm:px-5 h-[48px] border-b shrink-0"
          style={{ borderColor: currentTheme.cardBorderHex }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="flex items-center justify-center min-w-[44px] min-h-[44px] -ml-1.5 rounded-lg transition hover:opacity-75 cursor-pointer"
              style={{ color: currentTheme.textPrimary }}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2
              id="settings-modal-title"
              className="font-display text-sm sm:text-base font-bold tracking-tight truncate"
              style={{ color: currentTheme.textPrimary }}
            >
              Studio Settings
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex items-center justify-center min-w-[44px] min-h-[44px] -mr-1.5 rounded-lg transition hover:opacity-75 shrink-0 cursor-pointer"
            style={{ color: currentTheme.textMutedHex }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Single Horizontal Segmented Pill Bar (h-9 / 36px) */}
        <div
          className="px-3 sm:px-5 py-2 shrink-0 border-b"
          style={{ borderColor: currentTheme.cardBorderHex }}
        >
          <div
            role="tablist"
            aria-label="Settings sections"
            className="grid grid-cols-3 gap-1 h-9 p-0.5 rounded-xl text-[11px] sm:text-xs font-semibold"
            style={{
              backgroundColor: currentTheme.cardSecondaryHex,
              border: `1px solid ${currentTheme.cardBorderHex}`
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'customization'}
              onClick={() => setActiveTab('customization')}
              className="h-full px-2 rounded-[10px] flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer min-w-0"
              style={
                activeTab === 'customization'
                  ? {
                      backgroundColor: currentTheme.accentHex,
                      color: currentTheme.accentTextHex,
                      fontWeight: 700
                    }
                  : { color: currentTheme.textSecondary }
              }
            >
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Themes</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'gameplay'}
              onClick={() => setActiveTab('gameplay')}
              className="h-full px-2 rounded-[10px] flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer min-w-0"
              style={
                activeTab === 'gameplay'
                  ? {
                      backgroundColor: currentTheme.accentHex,
                      color: currentTheme.accentTextHex,
                      fontWeight: 700
                    }
                  : { color: currentTheme.textSecondary }
              }
            >
              <FastForward className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Game</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'dlc'}
              onClick={() => setActiveTab('dlc')}
              className="h-full px-2 rounded-[10px] flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer min-w-0"
              style={
                activeTab === 'dlc'
                  ? {
                      backgroundColor: currentTheme.accentHex,
                      color: currentTheme.accentTextHex,
                      fontWeight: 700
                    }
                  : { color: currentTheme.textSecondary }
              }
            >
              <HardDrive className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Packs</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-3 space-y-3">
          {/* TAB 1: CUSTOMIZATION */}
          {activeTab === 'customization' && showBoardEditor && (
            <BoardEditor
              settings={current}
              onUpdate={updateSettings}
              onBack={() => setShowBoardEditor(false)}
            />
          )}

          {activeTab === 'customization' && !showBoardEditor && (
            <div className="space-y-2.5">
              {/* Live Compact 4x4 Zoomed Board Preview Strip */}
              <div
                className="p-2.5 sm:p-3 rounded-xl flex items-center gap-3"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${currentTheme.cardBorderHex}`
                }}
              >
                <ZoomedBoardPreview
                  board={activeBoard}
                  pieceSet={current.pieceSet}
                  kingFinial={current.kingFinial}
                  batterySaver={current.batterySaver}
                  hideBoardPlating={hideBoardPlating}
                />

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: currentTheme.textMutedHex }}
                    >
                      Live Studio Preview
                    </span>
                  </div>

                  <div className="space-y-0.5 text-xs">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11px] shrink-0" style={{ color: currentTheme.textMutedHex }}>
                        Board
                      </span>
                      <span className="font-bold truncate" style={{ color: currentTheme.textPrimary }}>
                        {activeBoardDisplayName}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11px] shrink-0" style={{ color: currentTheme.textMutedHex }}>
                        Pieces
                      </span>
                      <span className="font-bold truncate" style={{ color: currentTheme.textPrimary }}>
                        {isClassicPieceSelected ? `Classic · ${activePieceConfig.name}` : activePieceConfig.name}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11px] shrink-0" style={{ color: currentTheme.textMutedHex }}>
                        Theme
                      </span>
                      <span className="font-semibold truncate" style={{ color: currentTheme.textSecondary }}>
                        {activeFamily.name} · {colorMode === 'dark' ? 'Dark' : 'Light'}
                      </span>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-1.5 pt-0.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={matchBoard}
                      onChange={e => updateSettingImmediate('matchBoardToPieces', e.target.checked)}
                      className="w-3.5 h-3.5 rounded cursor-pointer"
                      style={{ accentColor: currentTheme.accentHex }}
                    />
                    <span className="text-[11px] font-medium" style={{ color: currentTheme.textMutedHex }}>
                      Pair board with signature pieces
                    </span>
                  </label>
                </div>
              </div>

              {/* Row 1: Board Theme Accordion (52px closed) */}
              <div
                className="rounded-xl"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${openPicker === 'board' ? currentTheme.accentHex : currentTheme.cardBorderHex}`
                }}
              >
                <div className="min-h-[52px] px-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-expanded={openPicker === 'board'}
                    onClick={() => {
                      setOpenPicker(prev => {
                        const next = prev === 'board' ? null : 'board';
                        if (next !== 'board') setActiveMenu(null);
                        return next;
                      });
                    }}
                    className="flex items-center gap-2.5 min-w-0 flex-1 py-2 text-left cursor-pointer"
                  >
                    <SquareBoardSwatch board={activeBoard} size={32} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider leading-tight" style={{ color: currentTheme.textMutedHex }}>
                        Board Theme
                      </div>
                      <div className="text-xs font-bold truncate leading-tight mt-0.5" style={{ color: currentTheme.textPrimary }}>
                        {activeBoardDisplayName}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpenPicker(prev => {
                        const next = prev === 'board' ? null : 'board';
                        if (next !== 'board') setActiveMenu(null);
                        return next;
                      });
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                    style={
                      openPicker === 'board'
                        ? {
                            backgroundColor: currentTheme.accentHex,
                            color: currentTheme.accentTextHex
                          }
                        : {
                            backgroundColor: currentTheme.cardHex,
                            border: `1px solid ${currentTheme.cardBorderHex}`,
                            color: currentTheme.textPrimary
                          }
                    }
                  >
                    <span>{openPicker === 'board' ? 'Close' : 'Change'}</span>
                    {openPicker === 'board' ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {openPicker === 'board' && (() => {
                  const otherBoards = [
                    ...customBoardsList.map(board => ({ board, isCustom: true })),
                    ...SIGNATURE_BOARDS.map(board => ({ board, isCustom: false }))
                  ];
                  const isBasicMenuOpen = activeMenu === 'basic-board';

                  return (
                    <div
                      className="px-3 pb-3 pt-2.5 border-t space-y-2.5"
                      style={{ borderColor: currentTheme.cardBorderHex }}
                    >
                      {/* Centered 310px Default Board Card: Basic (No Plating) + 3-Dot Action Button */}
                      <div
                        className="w-full max-w-[310px] mx-auto rounded-xl flex items-center gap-1 pr-1.5 transition"
                        style={{
                          backgroundColor: isBasicSelected ? `${currentTheme.accentHex}1c` : currentTheme.cardHex,
                          border: `1.5px solid ${
                            isBasicMenuOpen || isBasicSelected ? currentTheme.accentHex : currentTheme.cardBorderHex
                          }`
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            updateSettings({
                              boardTheme: 'basic',
                              basicClassicBoardId: basicClassicId,
                              ...(matchBoard
                                ? { pieceSet: isBasicPieceSet(current.pieceSet) ? current.pieceSet : 'basic_cburnett' }
                                : {})
                            });
                          }}
                          className="relative z-10 flex-1 min-w-0 flex items-center gap-3 px-2.5 py-2 rounded-xl cursor-pointer text-left"
                        >
                          <div className="relative shrink-0">
                            <SquareBoardSwatch board={basicBoardConfig} size={44} />
                            {isBasicSelected && (
                              <span
                                className="absolute -top-1 -left-1 w-4 h-4 rounded-full flex items-center justify-center"
                                style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                              >
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-xs font-bold truncate leading-tight"
                              style={{ color: isBasicSelected ? currentTheme.accentHex : currentTheme.textPrimary }}
                            >
                              Basic (Default)
                            </div>
                            <div className="text-[11px] truncate mt-0.5" style={{ color: currentTheme.textMutedHex }}>
                              {basicBoardConfig.name} · {boardGradient ? 'Gradient' : 'Flat'}
                            </div>
                          </div>
                        </button>

                        <button
                          ref={basicMenuTriggerRef}
                          type="button"
                          aria-label="Basic board options"
                          aria-expanded={isBasicMenuOpen}
                          title="Color, gradient & Board Editor"
                          onClick={e => {
                            e.stopPropagation();
                            setActiveMenu(prev => (prev === 'basic-board' ? null : 'basic-board'));
                          }}
                          className="relative z-20 pointer-events-auto min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center transition hover:opacity-85 cursor-pointer shrink-0"
                          style={
                            isBasicMenuOpen
                              ? {
                                  backgroundColor: currentTheme.accentHex,
                                  color: currentTheme.accentTextHex
                                }
                              : {
                                  backgroundColor: currentTheme.cardSecondaryHex,
                                  border: `1px solid ${currentTheme.cardBorderHex}`,
                                  color: currentTheme.textPrimary
                                }
                          }
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Sub-Panel Rendered Directly Beneath the 310px Basic Card */}
                      {isBasicMenuOpen && (
                        <div
                          ref={activeMenuPanelRef}
                          role="region"
                          aria-label="Basic board customization"
                          className="p-2.5 rounded-xl space-y-2.5 animate-modal-reveal"
                          style={{
                            backgroundColor: currentTheme.cardHex,
                            border: `1px solid ${currentTheme.accentHex}88`,
                            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)'
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-[11px] font-bold leading-tight truncate" style={{ color: currentTheme.textPrimary }}>
                              Basic Board · {basicBoardConfig.name}
                            </div>
                            <button
                              type="button"
                              aria-label="Close basic board options"
                              onClick={() => setActiveMenu(null)}
                              className="min-w-[28px] min-h-[28px] rounded-md flex items-center justify-center transition hover:opacity-80 cursor-pointer shrink-0"
                              style={{ color: currentTheme.textMutedHex }}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* 1. Color Swatches */}
                          <div className="space-y-1.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: currentTheme.textMutedHex }}>
                              Color
                            </div>
                            <div className="grid grid-cols-5 sm:grid-cols-8 gap-1.5">
                              {ALL_15_BOARD_THEMES.map(classic => {
                                const selectedColor = basicClassicId === classic.id;
                                return (
                                  <button
                                    key={classic.id}
                                    type="button"
                                    title={classic.name}
                                    aria-label={classic.name}
                                    aria-pressed={selectedColor}
                                    onClick={() => {
                                      updateSettings({
                                        basicClassicBoardId: classic.id,
                                        boardTheme: 'basic',
                                        matchBoardToPieces: false
                                      });
                                    }}
                                    className="relative flex flex-col items-center gap-0.5 p-1 rounded-lg transition cursor-pointer"
                                    style={{
                                      backgroundColor: selectedColor ? `${currentTheme.accentHex}1c` : currentTheme.cardSecondaryHex,
                                      border: `1.5px solid ${selectedColor ? currentTheme.accentHex : currentTheme.cardBorderHex}`
                                    }}
                                  >
                                    <SquareBoardSwatch board={classic} size={24} />
                                    <span
                                      className="text-[9px] font-semibold truncate w-full text-center"
                                      style={{ color: selectedColor ? currentTheme.accentHex : currentTheme.textMutedHex }}
                                    >
                                      {classic.name.split(' ')[0]}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* 2. Gradient / Flat Toggle & 3. Create Your Own Board */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: currentTheme.cardBorderHex }}>
                            <div
                              role="radiogroup"
                              aria-label="Basic board surface finish"
                              className="inline-flex items-center p-0.5 rounded-lg text-[11px] font-bold"
                              style={{
                                backgroundColor: currentTheme.cardSecondaryHex,
                                border: `1px solid ${currentTheme.cardBorderHex}`
                              }}
                            >
                              {[
                                { id: 'flat', label: 'Flat / Solid', value: false },
                                { id: 'gradient', label: 'Gradient', value: true }
                              ].map(option => {
                                const active = boardGradient === option.value;
                                return (
                                  <button
                                    key={option.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={active}
                                    onClick={() => updateSettingImmediate('boardGradient', option.value)}
                                    className="px-2.5 py-1 rounded-md transition cursor-pointer whitespace-nowrap"
                                    style={
                                      active
                                        ? { backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                                        : { color: currentTheme.textSecondary }
                                    }
                                  >
                                    {option.label}
                                  </button>
                                );
                              })}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenu(null);
                                setOpenPicker(null);
                                setShowBoardEditor(true);
                              }}
                              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition hover:opacity-90 whitespace-nowrap cursor-pointer"
                              style={{
                                backgroundColor: currentTheme.accentHex,
                                color: currentTheme.accentTextHex
                              }}
                            >
                              <Wand2 className="w-3.5 h-3.5" />
                              <span>Create Your Own Board</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Signature Board Plating Toggle (PC non-APK only) */}
                      {canUseBoardPlating && (
                      <div
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl transition"
                        style={{
                          backgroundColor: currentTheme.cardHex,
                          border: `1px solid ${currentTheme.cardBorderHex}`
                        }}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight" style={{ color: currentTheme.textPrimary }}>
                            Signature Plating
                          </div>
                          <div className="text-[10px] leading-relaxed mt-0.5" style={{ color: currentTheme.textMutedHex }}>
                            Display ornamental frames on stylized boards
                          </div>
                        </div>
                        <div
                          role="radiogroup"
                          aria-label="Signature board plating"
                          className="inline-flex items-center p-0.5 rounded-lg text-[11px] font-bold shrink-0"
                          style={{
                            backgroundColor: currentTheme.cardSecondaryHex,
                            border: `1px solid ${currentTheme.cardBorderHex}`
                          }}
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={hideBoardPlating}
                            onClick={() => {
                              if (!hideBoardPlating) toggleHideBoardPlating();
                            }}
                            className="px-2.5 py-1 rounded-md transition cursor-pointer whitespace-nowrap"
                            style={
                              hideBoardPlating
                                ? { backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                                : { color: currentTheme.textSecondary }
                            }
                          >
                            Off
                          </button>
                          <button
                            type="button"
                            role="radio"
                            aria-checked={!hideBoardPlating}
                            onClick={() => {
                              if (hideBoardPlating) toggleHideBoardPlating();
                            }}
                            className="px-2.5 py-1 rounded-md transition cursor-pointer whitespace-nowrap"
                            style={
                              !hideBoardPlating
                                ? { backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                                : { color: currentTheme.textSecondary }
                            }
                          >
                            On
                          </button>
                        </div>
                      </div>
                      )}

                      {/* 4x4 Grid of the 16 Stylized Boards (+ Custom Boards) */}
                      {(() => {
                        const boardCustomConfig: Record<
                          string,
                          {
                            menu: BoardCustomizationMenu;
                            label: string;
                            ariaAction: string;
                            accentBg: string;
                            closedBg: string;
                            borderColor: string;
                            accentFg: string;
                            closedFg: string;
                          }
                        > = {
                          sig_neo: {
                            menu: 'arena-board',
                            label: activeArenaLabel,
                            ariaAction: 'Customize Arena colors',
                            accentBg: 'var(--arena-accent, #4ade80)',
                            closedBg: 'var(--arena-secondary, #14261b)',
                            borderColor: 'var(--arena-accent, #4ade80)',
                            accentFg: 'var(--arena-secondary, #14261b)',
                            closedFg: 'var(--arena-accent, #4ade80)'
                          },
                          sig_minimal: {
                            menu: 'hairline-board',
                            label: activeHairlineLabel,
                            ariaAction: 'Customize Hairline polarity',
                            accentBg: 'var(--hairline-accent, #0f172a)',
                            closedBg: 'var(--hairline-secondary, #94a3b8)',
                            borderColor: 'var(--hairline-accent, #0f172a)',
                            accentFg: 'var(--hairline-sq-light-1, #fafaf8)',
                            closedFg: 'var(--hairline-accent, #0f172a)'
                          },
                          sig_modern: {
                            menu: 'electric-board',
                            label: activeElectricLabel,
                            ariaAction: 'Customize Electric polarity',
                            accentBg: 'var(--electric-accent, #facc15)',
                            closedBg: 'var(--electric-secondary, #0d1526)',
                            borderColor: 'var(--electric-accent, #facc15)',
                            accentFg: 'var(--electric-secondary, #0d1526)',
                            closedFg: 'var(--electric-accent, #facc15)'
                          },
                          sig_wood: {
                            menu: 'carved-board',
                            label: activeCarvedLabel,
                            ariaAction: 'Customize Carved wood',
                            accentBg: 'var(--carved-accent, #e6c280)',
                            closedBg: 'var(--carved-secondary, #321908)',
                            borderColor: 'var(--carved-accent, #e6c280)',
                            accentFg: 'var(--carved-secondary, #321908)',
                            closedFg: 'var(--carved-accent, #e6c280)'
                          }
                        };

                        const renderBoardCard = ({ board, isCustom }: { board: BoardThemeConfig; isCustom: boolean }) => {
                          const isSelected = !isBasicSelected && activeBoard.id === board.id;
                          const customMeta = !isCustom ? boardCustomConfig[board.id] : undefined;
                          if (customMeta) {
                            const isMenuOpen = activeMenu === customMeta.menu;
                            return (
                              <div
                                key={board.id}
                                className="relative rounded-lg transition min-w-0"
                                style={{
                                  backgroundColor: isSelected ? `${currentTheme.accentHex}1c` : currentTheme.cardHex,
                                  border: `1.5px solid ${
                                    isMenuOpen || isSelected ? currentTheme.accentHex : currentTheme.cardBorderHex
                                  }`
                                }}
                              >
                                <button
                                  type="button"
                                   title={`${board.description} (${customMeta.label})`}
                                   onPointerDown={e => {
                                     const timer = window.setTimeout(() => {
                                       setActiveMenu(prev => (prev === customMeta.menu ? null : customMeta.menu));
                                     }, 500);
                                     (e.currentTarget as HTMLElement).dataset.holdTimer = String(timer);
                                   }}
                                   onPointerUp={e => {
                                     const timerId = (e.currentTarget as HTMLElement).dataset.holdTimer;
                                     if (timerId) {
                                       window.clearTimeout(Number(timerId));
                                       delete (e.currentTarget as HTMLElement).dataset.holdTimer;
                                     }
                                   }}
                                   onPointerCancel={e => {
                                     const timerId = (e.currentTarget as HTMLElement).dataset.holdTimer;
                                     if (timerId) {
                                       window.clearTimeout(Number(timerId));
                                       delete (e.currentTarget as HTMLElement).dataset.holdTimer;
                                     }
                                   }}
                                   onPointerLeave={e => {
                                     const timerId = (e.currentTarget as HTMLElement).dataset.holdTimer;
                                     if (timerId) {
                                       window.clearTimeout(Number(timerId));
                                       delete (e.currentTarget as HTMLElement).dataset.holdTimer;
                                     }
                                   }}
                                  onClick={() => {
                                    setActiveMenu(null);
                                    matchBoard
                                      ? updateSettings({ pieceSet: board.pieceSet!, boardTheme: board.id })
                                      : updateSettings({ boardTheme: board.id });
                                  }}
                                  className="w-full h-full flex flex-col items-center gap-1 p-1.5 pt-2 rounded-lg cursor-pointer min-w-0"
                                >
                                  <div className="relative">
                                    <SquareBoardSwatch board={board} size={44} hidePlating={hideBoardPlating} />
                                    {isSelected && (
                                      <span
                                        className="absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center"
                                        style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                                      >
                                        <Check className="w-2.5 h-2.5" />
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className="text-[10px] font-semibold truncate w-full text-center"
                                    style={{ color: isSelected ? currentTheme.accentHex : currentTheme.textSecondary }}
                                  >
                                    {board.name}
                                  </span>
                                </button>
                                <span
                                  aria-hidden="true"
                                  data-variant-indicator={customMeta.menu}
                                  className="pointer-events-none absolute top-1 left-1 z-10 w-3.5 h-3.5 rounded-[4px] flex md:hidden items-center justify-center"
                                  style={{
                                    backgroundColor: isMenuOpen ? customMeta.accentBg : customMeta.closedBg,
                                    border: `1px solid ${customMeta.borderColor}`,
                                    color: isMenuOpen ? customMeta.accentFg : customMeta.closedFg
                                  }}
                                >
                                  <ChevronRight className="w-2.5 h-2.5 stroke-[2.75]" />
                                </span>
                                <button
                                  ref={el => {
                                    boardMenuTriggerRefs.current[customMeta.menu] = el;
                                  }}
                                  type="button"
                                  aria-label={`${customMeta.ariaAction} (${customMeta.label})`}
                                  aria-haspopup="dialog"
                                  aria-expanded={isMenuOpen}
                                  aria-controls={getBoardModalId(customMeta.menu)}
                                  title={`${board.name} options (${customMeta.label})`}
                                  onClick={e => {
                                    e.stopPropagation();
                                    setActiveMenu(prev => (prev === customMeta.menu ? null : customMeta.menu));
                                  }}
                                  className="absolute bottom-1 right-1 z-10 w-5 h-5 rounded-md hidden md:flex items-center justify-center cursor-pointer transition hover:opacity-90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-1"
                                  style={{
                                    backgroundColor: isMenuOpen ? customMeta.accentBg : customMeta.closedBg,
                                    border: `1px solid ${customMeta.borderColor}`,
                                    color: isMenuOpen ? customMeta.accentFg : customMeta.closedFg
                                  }}
                                >
                                  <ChevronRight className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                                </button>
                              </div>
                            );
                          }
                          return (
                            <button
                              key={board.id}
                              type="button"
                              title={board.description}
                              onClick={() => {
                                setActiveMenu(null);
                                if (isCustom) {
                                  updateSettings({ boardTheme: board.id, matchBoardToPieces: false });
                                } else {
                                  matchBoard
                                    ? updateSettings({ pieceSet: board.pieceSet!, boardTheme: board.id })
                                    : updateSettings({ boardTheme: board.id });
                                }
                              }}
                              className="flex flex-col items-center gap-1 p-1.5 pt-2 rounded-lg transition cursor-pointer min-w-0"
                              style={{
                                backgroundColor: isSelected ? `${currentTheme.accentHex}1c` : currentTheme.cardHex,
                                border: `1.5px solid ${isSelected ? currentTheme.accentHex : currentTheme.cardBorderHex}`
                              }}
                            >
                              <div className="relative">
                                <SquareBoardSwatch board={board} size={44} hidePlating={hideBoardPlating} />
                                {isSelected && (
                                  <span
                                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center"
                                    style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                                  >
                                    <Check className="w-2.5 h-2.5" />
                                  </span>
                                )}
                              </div>
                              <span
                                className="text-[10px] font-semibold truncate w-full text-center"
                                style={{ color: isSelected ? currentTheme.accentHex : currentTheme.textSecondary }}
                              >
                                {board.name}
                              </span>
                            </button>
                          );
                        };

                        return (
                          <div className="grid grid-cols-4 gap-2">
                            {otherBoards.map(renderBoardCard)}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })()}
              </div>

              {/* Row 2: Piece Set Accordion (Material 3 Horizontal Piece Strip Previews + Pedestal Duck) */}
              <div
                className="rounded-2xl"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${openPicker === 'pieces' ? currentTheme.accentHex : currentTheme.cardBorderHex}`
                }}
              >
                <div className="min-h-[56px] px-3 py-2 flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    aria-expanded={openPicker === 'pieces'}
                    onClick={() => {
                      setOpenPicker(prev => {
                        const next = prev === 'pieces' ? null : 'pieces';
                        if (next !== 'pieces') setActiveMenu(null);
                        else if (activeMenu === 'basic-board') setActiveMenu(null);
                        return next;
                      });
                    }}
                    className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0 flex-1 py-1 text-left cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider leading-tight" style={{ color: currentTheme.textMutedHex }}>
                        Piece Set · {1 + SIGNATURE_PIECE_SETS.length}
                      </div>
                      <div className="text-xs font-bold truncate leading-tight mt-0.5" style={{ color: currentTheme.textPrimary }}>
                        {isClassicPieceSelected ? `Classic · ${activePieceConfig.name}` : activePieceConfig.name}
                      </div>
                    </div>
                    <div className="overflow-x-auto scrollbar-none">
                      {(() => {
                        const liveColors = getLiveBoardSquareColors(activeBoard);
                        return (
                          <PieceStripPreview
                            pieceSet={current.pieceSet}
                            kingFinial={current.kingFinial || 'crescent'}
                            lightHex={liveColors.lightHex}
                            darkHex={liveColors.darkHex}
                            compact
                          />
                        );
                      })()}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpenPicker(prev => {
                        const next = prev === 'pieces' ? null : 'pieces';
                        if (next !== 'pieces') setActiveMenu(null);
                        else if (activeMenu === 'basic-board') setActiveMenu(null);
                        return next;
                      });
                    }}
                    className="min-h-[44px] min-w-[44px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                    style={
                      openPicker === 'pieces'
                        ? {
                            backgroundColor: currentTheme.accentHex,
                            color: currentTheme.accentTextHex
                          }
                        : {
                            backgroundColor: currentTheme.cardHex,
                            border: `1px solid ${currentTheme.cardBorderHex}`,
                            color: currentTheme.textPrimary
                          }
                    }
                  >
                    <span>{openPicker === 'pieces' ? 'Close' : 'Change'}</span>
                    {openPicker === 'pieces' ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {openPicker === 'pieces' && (
                    <div
                      className="px-3 pb-3 pt-2.5 border-t space-y-2"
                      style={{ borderColor: currentTheme.cardBorderHex }}
                    >
                      {/* Classic Cburnett Bar Button (matches signature piece bar style) */}
                      <button
                        type="button"
                        title="Classic · Cburnett"
                        onClick={() => {
                          setActiveMenu(null);
                          updateSettings({ pieceSet: 'basic_cburnett' });
                        }}
                        className="w-full min-h-[52px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl transition cursor-pointer min-w-0 text-left"
                        style={{
                          backgroundColor: isClassicPieceSelected ? `${currentTheme.accentHex}1c` : currentTheme.cardHex,
                          border: `1.5px solid ${
                            isClassicPieceSelected ? currentTheme.accentHex : currentTheme.cardBorderHex
                          }`
                        }}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isClassicPieceSelected && (
                            <span
                              className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                              style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                            >
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                          <span
                            className="text-xs font-bold truncate leading-tight"
                            style={{ color: isClassicPieceSelected ? currentTheme.accentHex : currentTheme.textPrimary }}
                          >
                            Classic · Cburnett
                          </span>
                        </div>
                        <div className="overflow-x-auto scrollbar-none shrink-0">
                          <PieceStripPreview
                            pieceSet="basic_cburnett"
                            kingFinial={current.kingFinial || 'crescent'}
                            lightHex={basicBoardConfig.lightHex}
                            darkHex={basicBoardConfig.darkHex}
                            compact
                          />
                        </div>
                      </button>

                      {/* Horizontal Piece Strip Cards for all 16 Stylized Signature Piece Sets */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {SIGNATURE_PIECE_SETS.map(piece => {
                          const isSelected = current.pieceSet === piece.id;
                          const sig = SIGNATURE_BOARDS.find(b => b.pieceSet === piece.id);
                          const liveColors = sig ? getLiveBoardSquareColors(sig) : null;
                          const lightSq = liveColors ? liveColors.lightHex : basicBoardConfig.lightHex;
                          const darkSq = liveColors ? liveColors.darkHex : basicBoardConfig.darkHex;
                          return (
                            <button
                              key={piece.id}
                              type="button"
                              title={piece.tagline}
                              onClick={() => {
                                setActiveMenu(null);
                                updateSettings({ pieceSet: piece.id });
                              }}
                              className="w-full min-h-[52px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl transition cursor-pointer min-w-0 text-left"
                              style={{
                                backgroundColor: isSelected ? `${currentTheme.accentHex}1c` : currentTheme.cardHex,
                                border: `1.5px solid ${isSelected ? currentTheme.accentHex : currentTheme.cardBorderHex}`
                              }}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {isSelected && (
                                  <span
                                    className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                                    style={{ backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }}
                                  >
                                    <Check className="w-2.5 h-2.5" />
                                  </span>
                                )}
                                <span
                                  className="text-xs font-bold truncate leading-tight"
                                  style={{ color: isSelected ? currentTheme.accentHex : currentTheme.textPrimary }}
                                >
                                  {piece.name}
                                </span>
                              </div>
                              <div className="overflow-x-auto scrollbar-none shrink-0">
                                <PieceStripPreview
                                  pieceSet={piece.id}
                                  kingFinial={current.kingFinial || 'crescent'}
                                  lightHex={lightSq}
                                  darkHex={darkSq}
                                  compact
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                )}
              </div>

              {/* Row 3: App Themes + Dark/Light Segmented Toggle */}
              <div
                className="p-3 rounded-xl space-y-2.5"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${currentTheme.cardBorderHex}`
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5" style={{ color: currentTheme.textPrimary }}>
                    <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: currentTheme.accentHex }} />
                    <span>App Theme · {APP_THEME_FAMILIES.length}</span>
                  </span>

                  <div
                    role="radiogroup"
                    aria-label="Color mode"
                    className="flex items-center p-0.5 rounded-lg text-[11px] font-bold shrink-0"
                    style={{ backgroundColor: currentTheme.cardHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                  >
                    {(['dark', 'light'] as const).map(mode => {
                      const active = colorMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateSettingImmediate('colorMode', mode)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-md transition whitespace-nowrap cursor-pointer"
                          style={
                            active
                              ? { backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                              : { color: currentTheme.textMutedHex }
                          }
                        >
                          {mode === 'dark' ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
                          <span>{mode === 'dark' ? 'Dark' : 'Light'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {APP_THEME_FAMILIES.map(family => {
                    const isSelected = activeFamily.id === family.id;
                    const t = colorMode === 'light' ? family.light : family.dark;
                    const swatchBorder =
                      colorMode === 'light' ? 'rgba(15, 23, 42, 0.24)' : 'rgba(255, 255, 255, 0.28)';
                    const swatchSep = `0 0 0 1.5px ${currentTheme.cardHex}`;
                    return (
                      <button
                        key={family.id}
                        type="button"
                        title={family.description}
                        onClick={() => updateSettingImmediate('appTheme', family.id)}
                        className="h-11 px-2.5 rounded-lg flex items-center justify-between gap-2 text-left transition cursor-pointer min-w-0"
                        style={{
                          backgroundColor: isSelected ? `${currentTheme.accentHex}1c` : currentTheme.cardHex,
                          border: `1.5px solid ${isSelected ? currentTheme.accentHex : currentTheme.cardBorderHex}`,
                          color: currentTheme.textPrimary
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="flex items-center shrink-0 -space-x-1"
                            aria-label={`${family.name} palette colors`}
                          >
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border"
                              style={{
                                backgroundColor: t.bgHex,
                                borderColor: swatchBorder,
                                boxShadow: swatchSep
                              }}
                            />
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border"
                              style={{
                                backgroundColor: t.accentHex,
                                borderColor: swatchBorder,
                                boxShadow: swatchSep
                              }}
                            />
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border"
                              style={{
                                backgroundColor: t.accent2Hex,
                                borderColor: swatchBorder,
                                boxShadow: swatchSep
                              }}
                            />
                          </span>
                          <span className="font-semibold text-[11px] truncate">{family.name}</span>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: currentTheme.accentHex }} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 3b: Visual Effects & Motion */}
              <div
                className="p-3 rounded-xl space-y-3"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${currentTheme.cardBorderHex}`
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold text-xs flex items-center gap-1.5" style={{ color: currentTheme.textPrimary }}>
                    <Wand2 className="w-3.5 h-3.5 shrink-0" style={{ color: currentTheme.accentHex }} />
                    <span>Visual Effects &amp; Motion</span>
                  </span>
                  {(current.batterySaver || effectiveMotion === 'off') && (
                    <span className="text-[11px] font-medium" style={{ color: currentTheme.textMutedHex }}>
                      {current.batterySaver
                        ? 'Paused while Battery Saver is enabled'
                        : 'Paused (Motion Off or reduced-motion active)'}
                    </span>
                  )}
                </div>

                {/* Live Interactive Preview (demonstrates wallpaper preset, intensity, film grain, 3D tilt, and CountUp immediately) */}
                <TiltCard
                  className="relative h-[88px] rounded-xl border overflow-hidden flex items-center justify-between px-3.5 select-none"
                  style={{
                    backgroundColor: currentTheme.bgHex,
                    backgroundImage: currentTheme.bgGradient !== 'none' ? currentTheme.bgGradient : undefined,
                    borderColor: currentTheme.cardBorderHex
                  }}
                >
                  <WallpaperLayers
                    compact
                    theme={currentTheme}
                    effect={current.wallpaperEffect}
                    intensityPercent={typeof current.wallpaperIntensity === 'number' ? current.wallpaperIntensity : 65}
                    enableFilmGrain={current.enableFilmGrain !== false}
                    effectiveMotion={effectiveMotion}
                  />
                  <div className="relative z-10 min-w-0">
                    <div className="text-[11px] font-semibold capitalize" style={{ color: currentTheme.textPrimary }}>
                      {resolveWallpaperEffect(currentTheme.id, current.wallpaperEffect)} wallpaper preview
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: currentTheme.textSecondary }}>
                      {current.enable3dTilt !== false && effectiveMotion !== 'off'
                        ? 'Move pointer over preview to test 3D tilt'
                        : '3D tilt paused'}
                    </div>
                  </div>
                  <div className="relative z-10 text-right font-mono shrink-0">
                    <div className="text-sm font-bold tabular-nums" style={{ color: currentTheme.accentHex }}>
                      <CountUp value={typeof current.wallpaperIntensity === 'number' ? current.wallpaperIntensity : 65} suffix="%" />
                    </div>
                    <div className="text-[10px] font-semibold uppercase" style={{ color: currentTheme.accent2Hex }}>
                      {effectiveMotion}
                    </div>
                  </div>
                </TiltCard>

                {/* Motion Quality */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold" style={{ color: currentTheme.textSecondary }}>
                    Motion quality
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Motion quality"
                    className="flex items-center gap-0.5 p-0.5 rounded-lg shrink-0"
                    style={{ backgroundColor: currentTheme.cardHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                  >
                    {([
                      { id: 'off', label: 'Off' },
                      { id: 'subtle', label: 'Subtle' },
                      { id: 'full', label: 'Full' }
                    ] as { id: MotionPresetId; label: string }[]).map(opt => {
                      const active = (current.motionPreset || 'subtle') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateSettingImmediate('motionPreset', opt.id)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                          style={
                            active
                              ? { backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                              : { color: currentTheme.textSecondary }
                          }
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Wallpaper Style */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold" style={{ color: currentTheme.textSecondary }}>
                    Wallpaper style
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Wallpaper style"
                    className="grid grid-cols-4 sm:grid-cols-7 gap-1"
                  >
                    {([
                      { id: 'auto', label: 'Auto' },
                      { id: 'aurora', label: 'Aurora' },
                      { id: 'beams', label: 'Beams' },
                      { id: 'grid', label: 'Grid' },
                      { id: 'starfield', label: 'Starfield' },
                      { id: 'caustics', label: 'Caustics' },
                      { id: 'grain', label: 'Grain' }
                    ] as { id: WallpaperEffectId; label: string }[]).map(preset => {
                      const active = (current.wallpaperEffect || 'auto') === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateSettingImmediate('wallpaperEffect', preset.id)}
                          className="h-8 px-1.5 rounded-lg text-[11px] font-semibold transition truncate cursor-pointer"
                          style={
                            active
                              ? { backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                              : {
                                  backgroundColor: currentTheme.cardHex,
                                  border: `1px solid ${currentTheme.cardBorderHex}`,
                                  color: currentTheme.textSecondary
                                }
                          }
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Wallpaper Intensity Slider */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <label htmlFor="gm-wallpaper-intensity" className="font-semibold" style={{ color: currentTheme.textSecondary }}>
                      Wallpaper intensity
                    </label>
                    <span className="font-mono font-bold tabular-nums" style={{ color: currentTheme.textPrimary }}>
                      {typeof current.wallpaperIntensity === 'number' ? current.wallpaperIntensity : 65}%
                    </span>
                  </div>
                  <input
                    id="gm-wallpaper-intensity"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={typeof current.wallpaperIntensity === 'number' ? current.wallpaperIntensity : 65}
                    onChange={e => updateSettingImmediate('wallpaperIntensity', Number(e.target.value))}
                    className="w-full cursor-pointer"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </div>

                {/* Feature Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={current.enable3dTilt !== false}
                      onChange={e => updateSettingImmediate('enable3dTilt', e.target.checked)}
                      className="w-3.5 h-3.5 rounded cursor-pointer"
                      style={{ accentColor: currentTheme.accentHex }}
                    />
                    <span className="text-[11px] font-medium" style={{ color: currentTheme.textSecondary }}>
                      3D hero tilt
                    </span>
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={current.enableParallax !== false}
                      onChange={e => updateSettingImmediate('enableParallax', e.target.checked)}
                      className="w-3.5 h-3.5 rounded cursor-pointer"
                      style={{ accentColor: currentTheme.accentHex }}
                    />
                    <span className="text-[11px] font-medium" style={{ color: currentTheme.textSecondary }}>
                      Cursor parallax
                    </span>
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={current.enableFilmGrain !== false}
                      onChange={e => updateSettingImmediate('enableFilmGrain', e.target.checked)}
                      className="w-3.5 h-3.5 rounded cursor-pointer"
                      style={{ accentColor: currentTheme.accentHex }}
                    />
                    <span className="text-[11px] font-medium" style={{ color: currentTheme.textSecondary }}>
                      Film grain
                    </span>
                  </label>
                </div>
              </div>

              {/* Row 4: King Emblem (inline 52px row) */}
              <div
                className="min-h-[52px] px-3 py-2 rounded-xl flex items-center justify-between gap-2"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${currentTheme.cardBorderHex}`
                }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 shrink-0">
                    <ChessPieceIcon
                      type="k"
                      color="w"
                      set={current.pieceSet}
                      kingFinial={current.kingFinial || 'crescent'}
                    />
                  </span>
                  <span className="text-xs font-bold truncate" style={{ color: currentTheme.textPrimary }}>
                    King Emblem
                  </span>
                </span>

                <div
                  role="radiogroup"
                  aria-label="King crown emblem"
                  className="flex items-center gap-0.5 p-0.5 rounded-lg shrink-0"
                  style={{ backgroundColor: currentTheme.cardHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                >
                  {([
                    { id: 'crescent', name: 'Crescent' },
                    { id: 'star', name: 'Star' },
                    { id: 'crescent_star', name: 'Both' }
                  ] as { id: KingFinialStyle; name: string }[]).map(option => {
                    const isSelected = (current.kingFinial || 'crescent') === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => updateSettingImmediate('kingFinial', option.id)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
                        style={
                          isSelected
                            ? { backgroundColor: currentTheme.accentHex, color: currentTheme.accentTextHex }
                            : { color: currentTheme.textSecondary }
                        }
                      >
                        {option.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GAME (Compact High-Density Rows) */}
          {activeTab === 'gameplay' && (
            <div className="space-y-2.5 text-xs">
              {/* Segmented Game Controls */}
              <div
                className="rounded-xl divide-y overflow-hidden"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${currentTheme.cardBorderHex}`
                }}
              >
                {/* Coordinates */}
                <div className="min-h-[52px] px-3 py-2 flex items-center justify-between gap-2" style={{ borderColor: currentTheme.cardBorderHex }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <Compass className="w-4 h-4 shrink-0" style={{ color: currentTheme.accentHex }} />
                    <span className="font-bold truncate">Board Coordinates</span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Board Coordinates"
                    className="flex items-center gap-0.5 p-0.5 rounded-lg shrink-0"
                    style={{ backgroundColor: currentTheme.cardHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                  >
                    {([
                      { id: 'hidden', label: 'None' },
                      { id: 'inside', label: 'Inside' },
                      { id: 'outside', label: 'Outside' }
                    ] as const).map(opt => {
                      const active = (current.showCoordinates || 'inside') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateSettingImmediate('showCoordinates', opt.id)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer"
                          style={{
                            backgroundColor: active ? currentTheme.accentHex : 'transparent',
                            color: active ? currentTheme.accentTextHex : currentTheme.textSecondary
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Premoves */}
                <div className="min-h-[52px] px-3 py-2 flex items-center justify-between gap-2" style={{ borderColor: currentTheme.cardBorderHex }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <FastForward className="w-4 h-4 shrink-0" style={{ color: currentTheme.accentHex }} />
                    <span className="font-bold truncate">Premoves Queue</span>
                  </div>
                  <div
                    className="flex items-center gap-0.5 p-0.5 rounded-lg shrink-0"
                    style={{ backgroundColor: currentTheme.cardHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                  >
                    {([
                      { id: 'off', label: 'Off' },
                      { id: '2', label: '2' },
                      { id: 'infinite', label: '∞' }
                    ] as const).map(opt => {
                      const active = (current.premoveMode || 'infinite') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSettingImmediate('premoveMode', opt.id)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer"
                          style={{
                            backgroundColor: active ? currentTheme.accentHex : 'transparent',
                            color: active ? currentTheme.accentTextHex : currentTheme.textSecondary
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* AI Move Timing */}
                <div className="min-h-[52px] px-3 py-2 flex items-center justify-between gap-2" style={{ borderColor: currentTheme.cardBorderHex }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <Timer className="w-4 h-4 shrink-0" style={{ color: currentTheme.accentHex }} />
                    <span className="font-bold truncate">AI Move Timing</span>
                  </div>
                  <div
                    className="flex items-center gap-0.5 p-0.5 rounded-lg shrink-0"
                    style={{ backgroundColor: currentTheme.cardHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                  >
                    {([
                      { id: 'human', label: 'Human' },
                      { id: 'instant', label: 'Instant' }
                    ] as const).map(opt => {
                      const active = (current.aiThinkingMode || 'human') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSettingImmediate('aiThinkingMode', opt.id)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer"
                          style={{
                            backgroundColor: active ? currentTheme.accentHex : 'transparent',
                            color: active ? currentTheme.accentTextHex : currentTheme.textSecondary
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Piece Move Input */}
                <div className="min-h-[52px] px-3 py-2 flex items-center justify-between gap-2" style={{ borderColor: currentTheme.cardBorderHex }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <MousePointerClick className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span className="font-bold truncate">Move Input</span>
                  </div>
                  <div
                    className="flex items-center gap-0.5 p-0.5 rounded-lg shrink-0"
                    style={{ backgroundColor: currentTheme.cardHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                  >
                    {([
                      { id: 'both', label: 'Both' },
                      { id: 'drag', label: 'Drag' },
                      { id: 'click', label: 'Tap' }
                    ] as const).map(opt => {
                      const active = (current.moveInputMethod || 'both') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSettingImmediate('moveInputMethod', opt.id)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer"
                          style={{
                            backgroundColor: active ? currentTheme.accentHex : 'transparent',
                            color: active ? currentTheme.accentTextHex : currentTheme.textSecondary
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Compact 2-Col Gameplay Toggles Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label
                  className="min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer"
                  style={{ backgroundColor: currentTheme.cardSecondaryHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Eye className="w-4 h-4 shrink-0" style={{ color: currentTheme.accentHex }} />
                    <div className="min-w-0">
                      <div className="font-bold text-[11px] truncate">Live Eval &amp; Badges (AI)</div>
                      <div className="text-[10px] truncate" style={{ color: currentTheme.textMutedHex }}>Show eval bar &amp; move tags</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Live Evaluation and Move Badges"
                    checked={current.showLiveEval !== false}
                    onChange={e => updateSettingImmediate('showLiveEval', e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer shrink-0"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </label>

                <label
                  className="min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer"
                  style={{ backgroundColor: currentTheme.cardSecondaryHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[11px] truncate">Highlight Legal Moves</div>
                    <div className="text-[10px] truncate" style={{ color: currentTheme.textMutedHex }}>Dots &amp; capture rings</div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Highlight Legal Moves"
                    checked={current.highlightLegalMoves !== false}
                    onChange={e => updateSettingImmediate('highlightLegalMoves', e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer shrink-0"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </label>

                <label
                  className="min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer"
                  style={{ backgroundColor: currentTheme.cardSecondaryHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[11px] truncate">Auto-Promote to Queen</div>
                    <div className="text-[10px] truncate" style={{ color: currentTheme.textMutedHex }}>Skip promotion picker in all modes</div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Auto-Promote to Queen"
                    checked={Boolean(current.autoQueen)}
                    onChange={e => updateSettingImmediate('autoQueen', e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer shrink-0"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </label>

                <label
                  className="min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer"
                  style={{ backgroundColor: currentTheme.cardSecondaryHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[11px] truncate">Confirm Move Before Playing</div>
                    <div className="text-[10px] truncate" style={{ color: currentTheme.textMutedHex }}>Require Confirm/Cancel tap</div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Confirm Move Before Playing"
                    checked={Boolean(current.confirmMove)}
                    onChange={e => updateSettingImmediate('confirmMove', e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer shrink-0"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </label>

                <label
                  className="min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer"
                  style={{ backgroundColor: currentTheme.cardSecondaryHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[11px] truncate">Inline Coach Hint Strip</div>
                    <div className="text-[10px] truncate" style={{ color: currentTheme.textMutedHex }}>1-line hint &amp; nudge bar</div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Inline Coach Hint Strip"
                    checked={current.inlineCoachHints !== false}
                    onChange={e => updateSettingImmediate('inlineCoachHints', e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer shrink-0"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </label>

                <label
                  className="min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer"
                  style={{ backgroundColor: currentTheme.cardSecondaryHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FlipVertical2 className="w-4 h-4 shrink-0 text-violet-400" />
                    <div className="min-w-0">
                      <div className="font-bold text-[11px] truncate">Auto-Flip Pass &amp; Play</div>
                      <div className="text-[10px] truncate" style={{ color: currentTheme.textMutedHex }}>Rotate on each local turn</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Auto-Flip Pass and Play Board"
                    checked={Boolean(current.autoFlipLocal2P)}
                    onChange={e => updateSettingImmediate('autoFlipLocal2P', e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer shrink-0"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </label>

                <label
                  className="min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer"
                  style={{ backgroundColor: currentTheme.cardSecondaryHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Keyboard className="w-4 h-4 shrink-0 text-sky-400" />
                    <div className="min-w-0">
                      <div className="font-bold text-[11px] truncate">Keyboard Board Control</div>
                      <div className="text-[10px] truncate" style={{ color: currentTheme.textMutedHex }}>Arrows/WASD + Space</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Keyboard Board Control"
                    checked={Boolean(current.keyboardControl)}
                    onChange={e => updateSettingImmediate('keyboardControl', e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer shrink-0"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </label>

                <label
                  className="min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer"
                  style={{ backgroundColor: currentTheme.cardSecondaryHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Terminal className="w-4 h-4 shrink-0 text-amber-400" />
                    <div className="min-w-0">
                      <div className="font-bold text-[11px] truncate">Type Notation to Move</div>
                      <div className="text-[10px] truncate" style={{ color: currentTheme.textMutedHex }}>SAN / UCI command input</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Type Notation to Move"
                    checked={Boolean(current.notationInput)}
                    onChange={e => updateSettingImmediate('notationInput', e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer shrink-0"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </label>

                <label
                  className="sm:col-span-2 min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer"
                  style={{ backgroundColor: currentTheme.cardSecondaryHex, border: `1px solid ${currentTheme.cardBorderHex}` }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <BatteryCharging className="w-4 h-4 shrink-0" style={{ color: currentTheme.accentHex }} />
                    <div className="min-w-0">
                      <div className="font-bold text-[11px] truncate">Battery Saver &amp; Low Power Mode</div>
                      <div className="text-[10px] truncate" style={{ color: currentTheme.textMutedHex }}>Throttles worker threads &amp; reduces GPU settle animations</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Battery Saver and Low Power Mode"
                    checked={current.batterySaver}
                    onChange={e => updateSettingImmediate('batterySaver', e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer shrink-0"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </label>
              </div>

              {/* Compact Sound Packs, Volume & Impact FX */}
              <div
                className="p-3 rounded-xl space-y-2.5"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  border: `1px solid ${currentTheme.cardBorderHex}`
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Volume2 className="w-4 h-4 shrink-0 text-blue-400" />
                    <span className="font-bold text-xs truncate">Web Audio Sound Packs</span>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Enable sound effects"
                    checked={current.soundEnabled}
                    onChange={e => updateSettingImmediate('soundEnabled', e.target.checked)}
                    className="w-4 h-4 rounded cursor-pointer"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                  {SOUND_PACKS.map(pack => {
                    const active = (current.soundPack || 'classic') === pack.id;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => {
                          updateSettingImmediate('soundPack', pack.id as SoundPackId);
                          sounds.previewPack(pack.id);
                        }}
                        className="p-2 rounded-lg border text-left transition hover:opacity-90 cursor-pointer"
                        style={{
                          backgroundColor: active ? `${currentTheme.accentHex}1c` : currentTheme.cardHex,
                          borderColor: active ? currentTheme.accentHex : currentTheme.cardBorderHex
                        }}
                      >
                        <div className="font-bold text-[11px] truncate" style={{ color: active ? currentTheme.accentHex : currentTheme.textPrimary }}>
                          {pack.name}
                        </div>
                        <div className="text-[10px] truncate mt-0.5" style={{ color: currentTheme.textMutedHex }}>
                          {pack.description}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2.5 pt-1 border-t" style={{ borderColor: currentTheme.cardBorderHex }}>
                  <span className="text-[11px] font-mono font-bold tabular-nums whitespace-nowrap" style={{ color: currentTheme.textSecondary }}>
                    Vol {Math.round((current.soundVolume ?? 0.6) * 100)}%
                  </span>
                  <input
                    type="range"
                    aria-label="Sound volume"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round((current.soundVolume ?? 0.6) * 100)}
                    onChange={e => updateSettingImmediate('soundVolume', Number(e.target.value) / 100)}
                    className="flex-1 min-w-0"
                    style={{ accentColor: currentTheme.accentHex }}
                  />
                  <button
                    type="button"
                    onClick={() => sounds.previewPack((current.soundPack || 'classic') as SoundPackId)}
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-bold transition hover:opacity-85 cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: currentTheme.cardHex,
                      borderColor: currentTheme.cardBorderHex,
                      color: currentTheme.accentHex
                    }}
                  >
                    Preview
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t" style={{ borderColor: currentTheme.cardBorderHex }}>
                  <span className="font-bold text-[11px] flex items-center gap-1.5 truncate">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: currentTheme.accentHex }} />
                    <span>Move Impact FX</span>
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Board Move Impact Effects"
                    className="flex items-center gap-0.5 p-0.5 rounded-lg border shrink-0"
                    style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}
                  >
                    {([
                      { id: 'off', label: 'Off' },
                      { id: 'subtle', label: 'Subtle' },
                      { id: 'arcade', label: 'Arcade' }
                    ] as const).map(opt => {
                      const active = (current.moveImpactFx || 'subtle') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateSettingImmediate('moveImpactFx', opt.id as MoveImpactFxMode)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer"
                          style={{
                            backgroundColor: active ? currentTheme.accentHex : 'transparent',
                            color: active ? currentTheme.accentTextHex : currentTheme.textSecondary
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Compact Engine Diagnostics & 76 Variants */}
              <div
                className="p-3 rounded-xl flex flex-col gap-2.5 border"
                style={{
                  backgroundColor: currentTheme.cardSecondaryHex,
                  borderColor: currentTheme.cardBorderHex
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cpu className="w-4 h-4 shrink-0" style={{ color: currentTheme.accentHex }} />
                    <div className="min-w-0">
                      <div className="font-bold text-xs truncate">Engine Diagnostics · 76 Variants</div>
                      <div className="text-[10px] truncate" style={{ color: currentTheme.textMutedHex }}>
                        Stockfish 19, Fairy-Stockfish classic HCE &amp; custom rules routing
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setRunningDiagnostics(true);
                      setTimeout(() => {
                        const rep = runVariantEngineDiagnostics();
                        setDiagnosticReport(rep);
                        refreshRuntimeStatus();
                        setRunningDiagnostics(false);
                      }, 80);
                    }}
                    disabled={runningDiagnostics}
                    className="px-2.5 py-1.5 rounded-lg border font-bold text-[11px] inline-flex items-center gap-1.5 transition hover:opacity-90 cursor-pointer shrink-0 whitespace-nowrap"
                    style={{
                      backgroundColor: currentTheme.cardHex,
                      borderColor: currentTheme.accentHex,
                      color: currentTheme.accentHex
                    }}
                  >
                    <RefreshCw className={`w-3 h-3 ${runningDiagnostics ? 'animate-spin' : ''}`} />
                    <span>{runningDiagnostics ? 'Running…' : 'Run 76-Variant Diagnostics'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetEngineWorkers();
                      setDiagnosticReport(null);
                      refreshRuntimeStatus();
                    }}
                    className="px-2.5 py-1.5 rounded-lg border font-bold text-[11px] transition hover:opacity-90 cursor-pointer shrink-0 whitespace-nowrap"
                    style={{
                      backgroundColor: currentTheme.cardHex,
                      borderColor: currentTheme.cardBorderHex,
                      color: currentTheme.textSecondary
                    }}
                  >
                    Retry Workers
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSubsystemDrawer(true)}
                    className="px-2.5 py-1.5 rounded-lg border font-bold text-[11px] transition hover:opacity-90 cursor-pointer shrink-0 whitespace-nowrap"
                    style={{
                      backgroundColor: currentTheme.cardHex,
                      borderColor: currentTheme.cardBorderHex,
                      color: currentTheme.textPrimary
                    }}
                  >
                    Live Subsystems
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                  <div className="p-2 rounded-lg border" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                    <div className="font-bold text-blue-400">Stockfish 19</div>
                    <div style={{ color: currentTheme.textMutedHex }}>Standard + 8 presets</div>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                    <div className="font-bold text-purple-400">Fairy-Stockfish</div>
                    <div style={{ color: currentTheme.textMutedHex }}>HCE (Use NNUE: false) + single-mv</div>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                    <div className="font-bold text-amber-400">Custom Engine</div>
                    <div style={{ color: currentTheme.textMutedHex }}>10 bespoke rulebooks</div>
                  </div>
                  <div className="p-2 rounded-lg border" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                    <div className="font-bold text-emerald-400">4 Isolated Lanes</div>
                    <div style={{ color: currentTheme.textMutedHex }}>play · analysis · review · hint</div>
                  </div>
                </div>

                {runtimeStatus && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px]">
                    <div className="p-2 rounded-lg border space-y-1" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                      <div className="font-bold">Runtime Isolation &amp; Backends</div>
                      <div className="flex justify-between gap-2">
                        <span style={{ color: currentTheme.textMutedHex }}>crossOriginIsolated:</span>
                        <span className="font-mono font-bold" style={{ color: runtimeStatus.crossOriginIsolated ? '#34d399' : '#fbbf24' }}>
                          {String(runtimeStatus.crossOriginIsolated)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span style={{ color: currentTheme.textMutedHex }}>SharedArrayBuffer:</span>
                        <span className="font-mono font-bold">{typeof SharedArrayBuffer !== 'undefined' ? 'available' : 'unavailable'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span style={{ color: currentTheme.textMutedHex }}>Fairy-Stockfish NNUE:</span>
                        <span className="font-mono font-bold text-purple-300">off (classic HCE)</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span style={{ color: currentTheme.textMutedHex }}>Stockfish backend tier:</span>
                        <span className="font-mono font-bold">
                          {runtimeStatus.stockfish.hasWorker ? 'WASM worker active' : 'on-demand WASM / TS fallback'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span style={{ color: currentTheme.textMutedHex }}>Fairy backend tier:</span>
                        <span className="font-mono font-bold">{runtimeStatus.fairyStockfish.activeBackend || runtimeStatus.fairyStockfish.backendMode || 'fallback'}</span>
                      </div>
                    </div>
                    <div className="p-2 rounded-lg border space-y-1" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                      <div className="font-bold">Per-Lane Worker Health</div>
                      {(['search', 'analysis', 'review', 'hint'] as const).map(lane => {
                        const laneState = runtimeStatus.lanes[lane];
                        return (
                          <div key={lane} className="flex justify-between gap-2">
                            <span style={{ color: currentTheme.textMutedHex }}>{lane === 'search' ? 'play / search' : lane}:</span>
                            <span
                              className="font-mono font-bold"
                              style={{ color: laneState.inCooldown ? '#f87171' : laneState.hasWorker ? '#34d399' : currentTheme.textMutedHex }}
                            >
                              {laneState.inCooldown
                                ? `cooldown (${laneState.consecutiveFailures} fails)`
                                : laneState.hasWorker
                                  ? `ready · ${laneState.pending} pending`
                                  : 'lazy / fallback'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="sm:col-span-2 p-2 rounded-lg border space-y-1" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                      <div className="font-bold">Active Elo Calibration &amp; Playstyle</div>
                      {runtimeStatus.activeBotConfig ? (
                        (() => {
                          const c = runtimeStatus.activeBotConfig;
                          const style = PLAYSTYLE_PROFILES[normalizePlayStyle(c.playStyle)];
                          return (
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>Bot Elo: <strong className="font-mono">{c.elo}</strong> → profile <strong className="font-mono">{c.targetElo}</strong> ({c.band})</span>
                              <span>Playstyle: <strong>{style.label}</strong></span>
                              <span>
                                Strength path:{' '}
                                <strong className="font-mono">
                                  {c.useFullStrength
                                    ? 'full strength (UCI_LimitStrength=false)'
                                    : c.useNativeUciElo
                                      ? 'native UCI_Elo'
                                      : c.belowEngineFloor
                                        ? 'MultiPV calibration (below engine floor)'
                                        : 'MultiPV calibration'}
                                </strong>
                              </span>
                              <span>MultiPV: <strong className="font-mono">{c.multipv}</strong></span>
                            </div>
                          );
                        })()
                      ) : (
                        <div style={{ color: currentTheme.textMutedHex }}>
                          No bot search yet. Calibrated range: {runtimeStatus.eloCalibration.minElo}–{runtimeStatus.eloCalibration.maxElo} Elo · native UCI_Elo ≥ {runtimeStatus.eloCalibration.nativeFloor} · full strength ≥ {runtimeStatus.eloCalibration.fullStrengthAt} · MultiPV calibration below engine floor · playstyles: {runtimeStatus.eloCalibration.playstyles.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {diagnosticReport && (
                  <div className="space-y-2 pt-2 border-t" style={{ borderColor: currentTheme.cardBorderHex }}>
                    <div className="p-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="font-bold text-emerald-300 text-[11px]">
                          {diagnosticReport.passedCount} / {diagnosticReport.totalVariants} Variants Verified
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-emerald-200/80">
                        {new Date(diagnosticReport.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono">
                      <div className="p-1.5 rounded border" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                        crossOriginIsolated: <strong>{String(diagnosticReport.crossOriginIsolated)}</strong>
                      </div>
                      <div className="p-1.5 rounded border" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                        SharedArrayBuffer: <strong>{String(diagnosticReport.sharedArrayBufferAvailable)}</strong>
                      </div>
                      <div className="p-1.5 rounded border" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                        fairyUsesNnue: <strong>{String(diagnosticReport.fairyUsesNnue)}</strong>
                      </div>
                      <div className="p-1.5 rounded border" style={{ backgroundColor: currentTheme.cardHex, borderColor: currentTheme.cardBorderHex }}>
                        fairyBackendMode: <strong>{diagnosticReport.fairyBackendMode}</strong>
                      </div>
                    </div>

                    <HorizontalScrollRow
                      ariaLabel="Variant diagnostic filter"
                      activeKey={diagnosticFilter}
                      fadeColor={currentTheme.cardSecondaryHex}
                      className="gap-1"
                    >
                      {([
                        { id: 'all', label: `All (${diagnosticReport.totalVariants})` },
                        { id: 'fairy', label: `Fairy-SF (${diagnosticReport.summary.fairyStockfishCount})` },
                        { id: 'stockfish', label: `SF 19 (${diagnosticReport.summary.stockfish19Count})` },
                        { id: 'custom', label: `Custom (${diagnosticReport.summary.customEngineCount})` }
                      ] as const).map(tab => {
                        const active = diagnosticFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setDiagnosticFilter(tab.id)}
                            className="px-2 py-1 rounded-md text-[10px] font-bold transition shrink-0 whitespace-nowrap cursor-pointer"
                            style={{
                              backgroundColor: active ? currentTheme.accentHex : currentTheme.cardHex,
                              color: active ? currentTheme.accentTextHex : currentTheme.textSecondary,
                              border: `1px solid ${active ? currentTheme.accentHex : currentTheme.cardBorderHex}`
                            }}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </HorizontalScrollRow>

                    <div
                      className="max-h-56 overflow-y-auto space-y-1 rounded-lg border p-1.5"
                      style={{
                        backgroundColor: currentTheme.cardHex,
                        borderColor: currentTheme.cardBorderHex
                      }}
                    >
                      {diagnosticReport.variants
                        .filter(v => {
                          if (diagnosticFilter === 'fairy') return v.designatedBackend === 'fairy_stockfish';
                          if (diagnosticFilter === 'stockfish') return v.designatedBackend === 'stockfish19';
                          if (diagnosticFilter === 'custom') return v.designatedBackend === 'custom_engine';
                          return true;
                        })
                        .map(row => {
                          const isExpanded = expandedVariantId === row.variantId;
                          return (
                            <div
                              key={row.variantId}
                              className="p-2 rounded-lg border text-[11px]"
                              style={{
                                backgroundColor: currentTheme.cardSecondaryHex,
                                borderColor: currentTheme.cardBorderHex
                              }}
                            >
                              <div
                                className="flex items-center justify-between gap-2 cursor-pointer select-none"
                                onClick={() =>
                                  setExpandedVariantId(cur => (cur === row.variantId ? null : row.variantId))
                                }
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="shrink-0">{row.icon}</span>
                                  <span className="font-bold truncate">{row.name}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                                  <span className="text-emerald-400 font-bold">OK</span>
                                  <span style={{ color: currentTheme.textMutedHex }}>{row.initialLegalMovesCount}m</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3 h-3" style={{ color: currentTheme.textMutedHex }} />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" style={{ color: currentTheme.textMutedHex }} />
                                  )}
                                </div>
                              </div>

                              {isExpanded && (
                                <div
                                  className="mt-1.5 pt-1.5 border-t text-[10px] space-y-1"
                                  style={{ borderColor: currentTheme.cardBorderHex }}
                                >
                                  <div className="flex justify-between gap-2">
                                    <span style={{ color: currentTheme.textMutedHex }}>Backend:</span>
                                    <span className="font-mono font-bold">{row.executionTier}</span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span style={{ color: currentTheme.textMutedHex }}>Fallback:</span>
                                    <span className="font-mono text-amber-300">{row.fallbackEngine}</span>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <span style={{ color: currentTheme.textMutedHex }}>UCI:</span>
                                    <span className="font-mono text-purple-300">
                                      {row.fullFairyUci ? `'${row.fullFairyUci}'` : 'Standard/Bespoke'}
                                    </span>
                                  </div>
                                  <div className="font-mono truncate" style={{ color: currentTheme.textMutedHex }}>
                                    FEN: {row.startFen}
                                  </div>
                                  <p style={{ color: currentTheme.textMutedHex }}>{row.details}</p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              {/* Install Offline PWA */}
              <PWAInstallButton variant="card" />

              {/* Android APK Updates / Download */}
              {(() => {
                const isNativeApk = hasAndroidNativeBridge();
                const updateSnap = isNativeApk ? getAndroidUpdateStateSnapshot() : null;
                return (
                  <div
                    className="p-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border"
                    style={{
                      backgroundColor: currentTheme.cardSecondaryHex,
                      borderColor: currentTheme.cardBorderHex
                    }}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold text-xs flex items-center gap-1.5">
                        <Download className="w-3.5 h-3.5 shrink-0" style={{ color: currentTheme.accentHex }} />
                        <span>Android APK</span>
                        {updateSnap && (
                          <span className="font-mono text-[10px]" style={{ color: currentTheme.textMutedHex }}>
                            v{updateSnap.currentVersion}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px]" style={{ color: currentTheme.textSecondary }}>
                        {isNativeApk
                          ? 'Check for small web/delta patches & signed APK updates.'
                          : 'Offline Android app package.'}
                      </p>
                    </div>
                    {isNativeApk ? (
                      <button
                        type="button"
                        onClick={() => triggerAndroidUpdateCheck()}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg font-bold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                        style={{
                          backgroundColor: currentTheme.accentHex,
                          color: currentTheme.accentTextHex
                        }}
                      >
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                        <span>Check Updates</span>
                      </button>
                    ) : (
                      <a
                        href={getAndroidApkDownloadUrl()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3 py-1.5 rounded-lg border font-bold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap hover:opacity-90"
                        style={{
                          backgroundColor: currentTheme.cardHex,
                          borderColor: currentTheme.cardBorderHex,
                          color: currentTheme.accentHex
                        }}
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>Download APK</span>
                      </a>
                    )}
                  </div>
                );
              })()}

              {/* Backup & Encrypted Vault */}
              {(() => {
                const typedPayload = (fullDataPayload || {}) as {
                  profile?: UserProfile;
                  matches?: GameHistoryItem[];
                };

                const triggerDownload = (content: string, mime: string, filename: string) => {
                  const blob = new Blob([content], { type: mime });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = filename;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  URL.revokeObjectURL(url);
                };

                const handleExportJsonBackup = async () => {
                  setSyncBusy('push');
                  try {
                    const legacy = JSON.parse(buildStudioBackupJson(typedPayload)) as {
                      profile?: UserProfile;
                      matches?: GameHistoryItem[];
                    };
                    const bundle = await createAtomicBackupBundle({
                      profile: legacy.profile,
                      settings,
                      matches: Array.isArray(legacy.matches) ? legacy.matches : []
                    });
                    triggerDownload(
                      JSON.stringify(bundle, null, 2),
                      'application/json',
                      `grandmaster-studio-backup-${new Date().toISOString().slice(0, 10)}.json`
                    );
                    setSyncStatus({ tone: 'ok', text: 'Backup downloaded.' });
                  } catch (err) {
                    setSyncStatus({
                      tone: 'error',
                      text: err instanceof Error ? err.message : 'Could not export JSON backup.'
                    });
                  } finally {
                    setSyncBusy(null);
                  }
                };

                const handleExportPgnArchive = async () => {
                  try {
                    const { pgn, manifest } = await createPgnArchiveManifest(
                      Array.isArray(typedPayload.matches) ? typedPayload.matches : []
                    );
                    if (!pgn) {
                      setSyncStatus({ tone: 'error', text: 'No saved games to export yet.' });
                      return;
                    }
                    const dateStamp = new Date().toISOString().slice(0, 10);
                    triggerDownload(
                      pgn,
                      'application/x-chess-pgn',
                      `grandmaster-studio-games-${dateStamp}.pgn`
                    );
                    triggerDownload(
                      JSON.stringify(manifest, null, 2),
                      'application/json',
                      `grandmaster-studio-games-${dateStamp}.manifest.json`
                    );
                    setSyncStatus({
                      tone: 'ok',
                      text: `Exported ${manifest.gameCount} game(s) with SHA-256 manifest.`
                    });
                  } catch (err) {
                    setSyncStatus({
                      tone: 'error',
                      text: err instanceof Error ? err.message : 'Could not export PGN.'
                    });
                  }
                };

                const handleExportDiagnostics = () => {
                  try {
                    const reportJson = buildLocalDiagnosticReport({
                      engineRuntime: getEngineRuntimeStatus(),
                      savedMatchesCount: Array.isArray(typedPayload.matches) ? typedPayload.matches.length : 0,
                      batterySaver: Boolean(settings.batterySaver)
                    });
                    triggerDownload(
                      reportJson,
                      'application/json',
                      `grandmaster-studio-diagnostics-${new Date().toISOString().slice(0, 10)}.json`
                    );
                    setSyncStatus({ tone: 'ok', text: 'Diagnostics saved locally.' });
                  } catch (err) {
                    setSyncStatus({
                      tone: 'error',
                      text: err instanceof Error ? err.message : 'Could not export diagnostics.'
                    });
                  }
                };

                const handleImportJsonBackup = async (file: File | undefined) => {
                  if (!file) return;
                  setSyncBusy('import');
                  setSyncStatus(null);
                  try {
                    if (file.size > MAX_BACKUP_IMPORT_BYTES) {
                      throw new Error('Import rejected: file exceeds the 10 MiB safety limit.');
                    }
                    const raw = await file.text();
                    const rawObj = JSON.parse(raw) as Record<string, unknown>;
                    if ('payload' in rawObj && 'schemaVersion' in rawObj) {
                      const check = await validateBackupPayload(rawObj);
                      if (!check.valid) {
                        throw new Error(check.errors.join(' '));
                      }
                      onRestoreDataPayload({
                        ...(check.profile ? { profile: check.profile } : {}),
                        matches: check.matches
                      });
                      setSyncStatus({
                        tone: 'ok',
                        text: `Restored ${check.matches.length} game(s)${check.checksumVerified ? ' (SHA-256 verified).' : '.'}`
                      });
                    } else {
                      const check = await validateBackupPayload(rawObj);
                      if (!check.valid) {
                        throw new Error(check.errors.join(' '));
                      }
                      const parsed = parseStudioBackupJson(raw);
                      applyProgressSnapshotToLocalStorage(parsed.progress);
                      onRestoreDataPayload({ profile: parsed.profile, matches: parsed.matches });
                      setSyncStatus({
                        tone: 'ok',
                        text: `Restored ${parsed.matches.length} game(s).`
                      });
                    }
                  } catch (err) {
                    setSyncStatus({
                      tone: 'error',
                      text: err instanceof Error ? err.message : 'Could not import JSON backup.'
                    });
                  } finally {
                    setSyncBusy(null);
                  }
                };

                const handlePushVault = async () => {
                  setSyncBusy('push');
                  setSyncStatus(null);
                  try {
                    const res = await pushEncryptedVault({
                      vaultId,
                      passphrase: vaultPassphrase,
                      studioPayload: typedPayload
                    });
                    setSyncStatus({
                      tone: 'ok',
                      text: `Vault synced (${new Date(res.updatedAt).toLocaleTimeString()}).`
                    });
                  } catch (err) {
                    if (err instanceof ApiProblemError && err.problem.status === 409) {
                      setVaultConflictError(null);
                      setVaultConflict({
                        source: 'e2ee_vault',
                        title: 'Encrypted Vault Conflict',
                        localLabel: typedPayload.profile?.username || 'This Device',
                        localGamesCount: Array.isArray(typedPayload.matches) ? typedPayload.matches.length : 0,
                        remoteLabel: `Vault ${vaultId}`,
                        remoteVersion: err.problem.currentVersion,
                        remoteUpdatedAt: err.problem.remoteUpdatedAt,
                        remoteSummary: err.problem.message,
                        traceId: err.problem.traceId
                      });
                      setSyncStatus({
                        tone: 'error',
                        text: 'Vault changed on another device. Choose how to resolve.'
                      });
                    } else {
                      setSyncStatus({
                        tone: 'error',
                        text: err instanceof Error ? err.message : 'Vault push failed.'
                      });
                    }
                  } finally {
                    setSyncBusy(null);
                  }
                };

                const handlePullVault = async () => {
                  setSyncBusy('pull');
                  setSyncStatus(null);
                  try {
                    const res = await pullAndMergeVault({
                      vaultId,
                      passphrase: vaultPassphrase,
                      localPayload: typedPayload,
                      fallbackSettings: current
                    });
                    onRestoreDataPayload({ profile: res.mergedProfile, matches: res.mergedMatches });
                    setSyncStatus({
                      tone: 'ok',
                      text: `Vault merged (${res.mergedMatches.length} games).`
                    });
                  } catch (err) {
                    setSyncStatus({
                      tone: 'error',
                      text: err instanceof Error ? err.message : 'Vault pull failed.'
                    });
                  } finally {
                    setSyncBusy(null);
                  }
                };

                return (
                  <div
                    className="p-3 rounded-xl space-y-2.5 border"
                    style={{
                      backgroundColor: currentTheme.cardSecondaryHex,
                      borderColor: currentTheme.cardBorderHex
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <KeyRound className="w-3.5 h-3.5 shrink-0" style={{ color: currentTheme.accentHex }} />
                        <span className="font-bold text-xs truncate">Backup &amp; Export</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowEncryptedVault(v => !v)}
                        className="px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                        style={{
                          backgroundColor: currentTheme.cardHex,
                          borderColor: currentTheme.cardBorderHex,
                          color: currentTheme.accentHex
                        }}
                      >
                        <span>Encrypted Vault</span>
                        {showEncryptedVault ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleExportJsonBackup()}
                        disabled={syncBusy !== null}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-lg border font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        style={{
                          backgroundColor: currentTheme.cardHex,
                          borderColor: currentTheme.cardBorderHex,
                          color: currentTheme.textPrimary
                        }}
                      >
                        <Download className="w-3 h-3 shrink-0" style={{ color: currentTheme.accentHex }} />
                        <span>Export JSON</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportPgnArchive}
                        disabled={syncBusy !== null}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-lg border font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        style={{
                          backgroundColor: currentTheme.cardHex,
                          borderColor: currentTheme.cardBorderHex,
                          color: currentTheme.textPrimary
                        }}
                      >
                        <Download className="w-3 h-3 shrink-0" style={{ color: currentTheme.accentHex }} />
                        <span>Export PGN</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => backupFileInputRef.current?.click()}
                        disabled={syncBusy !== null}
                        aria-busy={syncBusy === 'import'}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-lg border font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        style={{
                          backgroundColor: currentTheme.cardHex,
                          borderColor: currentTheme.cardBorderHex,
                          color: currentTheme.textPrimary
                        }}
                      >
                        <Upload className="w-3 h-3 shrink-0" style={{ color: currentTheme.accentHex }} />
                        <span>Import JSON</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportDiagnostics}
                        disabled={syncBusy !== null}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-lg border font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        style={{
                          backgroundColor: currentTheme.cardHex,
                          borderColor: currentTheme.cardBorderHex,
                          color: currentTheme.textPrimary
                        }}
                      >
                        <Cpu className="w-3 h-3 shrink-0" style={{ color: currentTheme.accentHex }} />
                        <span>Diagnostics</span>
                      </button>

                      <input
                        ref={backupFileInputRef}
                        type="file"
                        accept=".json,application/json"
                        className="hidden"
                        onChange={e => {
                          void handleImportJsonBackup(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </div>

                    {showEncryptedVault && (
                      <div className="pt-2 border-t space-y-2.5" style={{ borderColor: currentTheme.cardBorderHex }}>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="e2ee-vault-id" className="text-[10px] uppercase font-bold block mb-1" style={{ color: currentTheme.textMutedHex }}>
                              Vault ID
                            </label>
                            <input
                              id="e2ee-vault-id"
                              type="text"
                              value={vaultId}
                              onChange={e => setVaultId(e.target.value)}
                              placeholder="e.g. gm-studio-vault"
                              className="w-full min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs font-mono"
                              style={{
                                backgroundColor: currentTheme.cardHex,
                                border: `1px solid ${currentTheme.cardBorderHex}`,
                                color: currentTheme.textPrimary
                              }}
                            />
                          </div>
                          <div>
                            <label htmlFor="e2ee-vault-passphrase" className="text-[10px] uppercase font-bold block mb-1" style={{ color: currentTheme.textMutedHex }}>
                              Passphrase
                            </label>
                            <input
                              id="e2ee-vault-passphrase"
                              type="password"
                              value={vaultPassphrase}
                              onChange={e => setVaultPassphrase(e.target.value)}
                              placeholder="Min 6 characters"
                              className="w-full min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs"
                              style={{
                                backgroundColor: currentTheme.cardHex,
                                border: `1px solid ${currentTheme.cardBorderHex}`,
                                color: currentTheme.textPrimary
                              }}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handlePushVault}
                            disabled={syncBusy !== null}
                            aria-busy={syncBusy === 'push'}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            style={{
                              backgroundColor: currentTheme.accentHex,
                              color: currentTheme.accentTextHex
                            }}
                          >
                            <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                            <span>Push Encrypted</span>
                          </button>

                          <button
                            type="button"
                            onClick={handlePullVault}
                            disabled={syncBusy !== null}
                            aria-busy={syncBusy === 'pull'}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            style={{
                              backgroundColor: currentTheme.cardHex,
                              borderColor: currentTheme.cardBorderHex,
                              color: currentTheme.textPrimary
                            }}
                          >
                            <CloudDownload className="w-3.5 h-3.5 shrink-0" style={{ color: currentTheme.accentHex }} />
                            <span>Pull &amp; Merge</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <InlineRefreshHairline active={Boolean(syncBusy)} reserveSpace label="Processing studio backup" />

                    {syncStatus && (
                      <div
                        role={syncStatus.tone === 'error' ? 'alert' : 'status'}
                        className="px-2.5 py-1.5 rounded-lg border text-[11px] font-medium"
                        style={{
                          backgroundColor: currentTheme.cardHex,
                          borderColor: syncStatus.tone === 'error' ? '#f43f5e66' : `${currentTheme.accentHex}55`,
                          color: syncStatus.tone === 'error' ? '#fb7185' : currentTheme.accentHex
                        }}
                      >
                        {syncStatus.text}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Consolidated Legal, Cookies & Privacy Button + Local Reset */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {onOpenLegalModal && (
                  <button
                    type="button"
                    onClick={() => onOpenLegalModal('privacy')}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition hover:opacity-85"
                    style={{
                      backgroundColor: currentTheme.cardSecondaryHex,
                      borderColor: currentTheme.cardBorderHex,
                      color: currentTheme.accentHex
                    }}
                  >
                    <span>Privacy, Cookies &amp; Legal</span>
                  </button>
                )}

                {onResetLocalData && (
                  !confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-500/40 text-rose-400 font-bold text-xs hover:bg-rose-500/10 transition shrink-0 cursor-pointer ml-auto"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Local Data</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                      <button
                        type="button"
                        onClick={() => {
                          onResetLocalData();
                          setConfirmReset(false);
                          setResetNotice('Local studio data reset.');
                        }}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-500 text-white font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Confirm Reset</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="min-h-[44px] px-3 py-2 rounded-xl border font-semibold text-xs cursor-pointer"
                        style={{
                          backgroundColor: currentTheme.cardHex,
                          borderColor: currentTheme.cardBorderHex,
                          color: currentTheme.textSecondary
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  )
                )}
              </div>

              {resetNotice && (
                <div className="px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-[11px] font-medium">
                  {resetNotice}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: OFFLINE PACKS (BASE + DLC MANAGER) */}
          {activeTab === 'dlc' && <DlcManagerPanel focusedPackId={focusedDlcPackId} />}
        </div>

        {/* Slim Sticky Footer */}
        <div
          className="min-h-[52px] shrink-0 px-3 sm:px-5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3 border-t backdrop-blur-md"
          style={{
            backgroundColor: stickySurfaceBg,
            borderColor: currentTheme.cardBorderHex
          }}
        >
          <span className="text-[11px] font-medium min-w-0 truncate" style={{ color: currentTheme.textMutedHex }}>
            Auto-saved
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition active:scale-95 shrink-0 min-w-0 cursor-pointer"
            style={{
              backgroundColor: currentTheme.accentHex,
              color: currentTheme.accentTextHex
            }}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Done</span>
          </button>
        </div>
      </div>

      {(activeMenu === 'arena-board' ||
        activeMenu === 'hairline-board' ||
        activeMenu === 'electric-board' ||
        activeMenu === 'carved-board') && (() => {
        const boardMenuMap: Record<BoardCustomizationMenu, { boardId: string; pieceSet: PieceSetId }> = {
          'arena-board': { boardId: 'sig_neo', pieceSet: 'neo' },
          'hairline-board': { boardId: 'sig_minimal', pieceSet: 'minimal' },
          'electric-board': { boardId: 'sig_modern', pieceSet: 'modern' },
          'carved-board': { boardId: 'sig_wood', pieceSet: 'wood' }
        };
        const target = boardMenuMap[activeMenu];
        const previewBoard = SIGNATURE_BOARDS.find(b => b.id === target.boardId) ?? activeBoard;
        const closingMenu = activeMenu;
        return (
          <BoardVariantModal
            menu={closingMenu}
            theme={currentTheme}
            stickySurfaceBg={stickySurfaceBg}
            previewNode={
              <ZoomedBoardPreview
                board={previewBoard}
                pieceSet={target.pieceSet}
                kingFinial={current.kingFinial}
                batterySaver={current.batterySaver}
                hideBoardPlating={hideBoardPlating}
              />
            }
            arenaState={arenaState}
            customHexDraft={customHexDraft}
            onCustomHexDraftChange={setCustomHexDraft}
            hairlineVariant={hairlineVariant}
            electricVariant={electricVariant}
            carvedWood={carvedWood}
            onClose={() => {
              setActiveMenu(null);
              boardMenuTriggerRefs.current[closingMenu]?.focus();
            }}
          />
        );
      })()}
      <DiagnosticsDrawer
        isOpen={showSubsystemDrawer}
        onClose={() => setShowSubsystemDrawer(false)}
        onRetrySubsystem={(id) => {
          if (id === 'engine') {
            resetEngineWorkers();
            refreshRuntimeStatus();
          }
        }}
      />
      <SyncConflictModal
        conflict={vaultConflict}
        busy={vaultConflictBusy}
        error={vaultConflictError}
        onClose={() => {
          if (!vaultConflictBusy) {
            setVaultConflict(null);
            setVaultConflictError(null);
          }
        }}
        onResolve={async (strategy) => {
          const typedPayload = (fullDataPayload || {}) as {
            profile?: UserProfile;
            matches?: GameHistoryItem[];
          };
          setVaultConflictBusy(true);
          setVaultConflictError(null);
          try {
            if (strategy === 'keep_local') {
              const pushed = await pushEncryptedVault({
                vaultId,
                passphrase: vaultPassphrase,
                studioPayload: typedPayload,
                forceOverwrite: true
              });
              setSyncStatus({
                tone: 'ok',
                text: `Local backup saved as version ${pushed.version}.`
              });
            } else if (strategy === 'use_cloud') {
              const pulled = await pullAndMergeVault({
                vaultId,
                passphrase: vaultPassphrase,
                localPayload: typedPayload,
                fallbackSettings: current,
                strategy: 'use_cloud'
              });
              onRestoreDataPayload({ profile: pulled.mergedProfile, matches: pulled.mergedMatches });
              setSyncStatus({
                tone: 'ok',
                text: `Loaded remote vault (${pulled.mergedMatches.length} games).`
              });
            } else {
              const merged = await pullAndMergeVault({
                vaultId,
                passphrase: vaultPassphrase,
                localPayload: typedPayload,
                fallbackSettings: current,
                strategy: 'merge'
              });
              onRestoreDataPayload({ profile: merged.mergedProfile, matches: merged.mergedMatches });
              const pushed = await pushEncryptedVault({
                vaultId,
                passphrase: vaultPassphrase,
                studioPayload: { profile: merged.mergedProfile, matches: merged.mergedMatches },
                forceOverwrite: true
              });
              setSyncStatus({
                tone: 'ok',
                text: `Merged and synced as version ${pushed.version}.`
              });
            }
            setVaultConflict(null);
          } catch (err) {
            setVaultConflictError(
              err instanceof Error ? err.message : 'Could not resolve sync conflict.'
            );
          } finally {
            setVaultConflictBusy(false);
          }
        }}
      />
    </div>
  );
};

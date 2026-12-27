import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HorizontalScrollRow } from './HorizontalScrollRow';
import { Chess, Square } from 'chess.js';
import { hasOpenModalDialog, isEditableEventTarget } from '../engine/keyboardShortcuts';
import {
  ArrowUpDown,
  BookOpen,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  FolderInput,
  RotateCcw,
  SkipBack,
  SkipForward,
  Swords,
  Zap,
  Eye,
  EyeOff,
  SlidersHorizontal,
  Wrench,
  GitBranch,
  Trash2,
  ArrowUp,
  Pencil
} from 'lucide-react';
import {
  InlineRefreshHairline,
  ListItemSkeleton,
  Skeleton,
  SyncRegion,
  TABULAR_NUM_CLASSES,
  useSubsystemLoadingState
} from './ui/Skeleton';
import { ChessBoard, getBoardMaxWidthPx, TapAnnotationTool } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { useAppTheme, useBoardRuntime } from '../context/ThemeContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { computeLockedBoardOffsetPx, useViewportInfo } from '../hooks/useViewportTier';
import {
  HorizontalMoveTicker,
  MobileActionBar,
  MobileBoardTopBar,
  MobileBottomSheet,
  TickerMoveItem,
  useImmersiveBoardMode
} from './MobileNativeUI';
import { sounds } from '../utils/sound';
import { EngineLine, formatEvaluation, GameOverResult, getThreatenedSquares, MATE_SCORE_BASE } from '../engine/chessEngine';
import { engineSearchCustom, engineTopLines, PreferredEngineId, resetEngineWorkers, warmUpEngine } from '../engine/engineClient';
import { clampAnalysisMultiPv, isEngineWorkerError } from '../engine/engineGuard';
import {
  CHESS_VARIANTS,
  STOCKFISH_VARIANTS,
  checkKingOfTheHillWin,
  checkRacingKingsWin,
  generateChess960Fen,
  generateTranscendentalFen
} from '../engine/variants';
import {
  CUSTOM_ENGINE_VARIANTS,
  executeCustomMove,
  findKingPosition,
  getAllLegalMoves,
  isKingInCheck,
  variantToCustomConfig,
  coordsToSquare
} from '../engine/customVariantEngine';
import {
  applyCrazyhouseDropToChess,
  isCrazyhouseDropNotation,
  loadChessLenient,
  parseCrazyhouseDropNotation,
  parseSquareOrCoords,
  replayCustomHistory,
  replayVariantHistory,
  resolveVariantGameOverResult
} from '../engine/variantReplay';
import { CustomVariantConfig, GameHistoryItem, PieceColor, VariationMoveNode, VariantId } from '../types/chess';
import { ChessPieceIcon } from './ChessPieces';
import {
  detectOpening,
  ExplorerMoveStat,
  ExplorerSource,
  fetchOpeningExplorerMoves,
  getOpeningContinuations
} from '../engine/openings';
import { buildPersonalOpeningExplorer } from '../engine/postGameLoop';
import { loadCustomRepertoire, saveCustomRepertoire, RepertoireLine } from '../engine/openingRepertoire';
import {
  NagBadge,
  PgnMoveNode,
  STANDARD_START_FEN,
  parsePgnTree,
  serializePgnTree
} from '../engine/pgnTree';

interface PlayedMove {
  from: string;
  to: string;
  promotion?: string;
  san: string;
}

interface VariationTreeState {
  nodes: Record<string, VariationMoveNode>;
  rootIds: string[];
  currentNodeId: string | null;
  preferredChildByParent: Record<string, string>;
}

const ROOT_KEY = '__root__';

const EMPTY_TREE: VariationTreeState = {
  nodes: {},
  rootIds: [],
  currentNodeId: null,
  preferredChildByParent: {}
};

function getPathToNode(nodes: Record<string, VariationMoveNode>, nodeId: string | null): VariationMoveNode[] {
  const path: VariationMoveNode[] = [];
  let cur = nodeId ? nodes[nodeId] : undefined;
  let guard = 0;
  while (cur && guard < 1000) {
    path.push(cur);
    cur = cur.parentId ? nodes[cur.parentId] : undefined;
    guard += 1;
  }
  path.reverse();
  return path;
}

function getPreferredSuffix(tree: VariationTreeState, afterNodeId: string | null): VariationMoveNode[] {
  const suffix: VariationMoveNode[] = [];
  let parentId = afterNodeId;
  let guard = 0;
  while (guard < 1000) {
    const childIds = parentId ? tree.nodes[parentId]?.children ?? [] : tree.rootIds;
    if (childIds.length === 0) break;
    const preferred = tree.preferredChildByParent[parentId ?? ROOT_KEY];
    const nextId = preferred && childIds.includes(preferred) ? preferred : childIds[0];
    const nextNode = tree.nodes[nextId];
    if (!nextNode) break;
    suffix.push(nextNode);
    parentId = nextId;
    guard += 1;
  }
  return suffix;
}

function insertMoveIntoTree(
  tree: VariationTreeState,
  move: PlayedMove,
  fenAfter: string,
  turnAfter: PieceColor,
  makeNodeId: () => string
): VariationTreeState {
  const parentId = tree.currentNodeId;
  const siblingIds = parentId ? tree.nodes[parentId]?.children ?? [] : tree.rootIds;
  const existingId = siblingIds.find(id => {
    const n = tree.nodes[id];
    return (
      n &&
      n.from === move.from &&
      n.to === move.to &&
      n.promotion === move.promotion &&
      n.san === move.san
    );
  });
  if (existingId) {
    return {
      ...tree,
      currentNodeId: existingId,
      preferredChildByParent: {
        ...tree.preferredChildByParent,
        [parentId ?? ROOT_KEY]: existingId
      }
    };
  }
  const parentNode = parentId ? tree.nodes[parentId] : null;
  const ply = parentNode ? parentNode.ply + 1 : 1;
  const newId = makeNodeId();
  const newNode: VariationMoveNode = {
    id: newId,
    parentId,
    from: move.from,
    to: move.to,
    promotion: move.promotion,
    san: move.san,
    fenAfter,
    ply,
    turnAfter,
    children: []
  };
  const nextNodes: Record<string, VariationMoveNode> = {
    ...tree.nodes,
    [newId]: newNode
  };
  let nextRootIds = tree.rootIds;
  if (parentId && parentNode) {
    nextNodes[parentId] = {
      ...parentNode,
      children: [...parentNode.children, newId]
    };
  } else {
    nextRootIds = [...tree.rootIds, newId];
  }
  return {
    nodes: nextNodes,
    rootIds: nextRootIds,
    currentNodeId: newId,
    preferredChildByParent: {
      ...tree.preferredChildByParent,
      [parentId ?? ROOT_KEY]: newId
    }
  };
}

function pgnNodesToVariationTree(
  pgnMoves: PgnMoveNode[],
  startFen: string,
  makeNodeId: () => string
): VariationTreeState {
  const nodes: Record<string, VariationMoveNode> = {};
  const rootIds: string[] = [];
  const preferredChildByParent: Record<string, string> = {};

  const attachLine = (
    line: PgnMoveNode[],
    lineStartFen: string,
    parentId: string | null,
    isMainBranch: boolean
  ) => {
    let curParentId = parentId;
    const probe = loadChessLenient(lineStartFen || STANDARD_START_FEN);
    for (let i = 0; i < line.length; i += 1) {
      const pNode = line[i];
      const beforeFen = probe.fen();
      let fenAfter = beforeFen;
      let turnAfter: PieceColor = probe.turn() === 'b' ? 'w' : 'b';
      if (isCrazyhouseDropNotation(pNode.san)) {
        const dropRes = applyCrazyhouseDropToChess(probe, pNode.san);
        if (dropRes) {
          probe.load(dropRes.chess.fen(), { skipValidation: true });
          fenAfter = probe.fen();
          turnAfter = probe.turn() as PieceColor;
        }
      } else {
        try {
          probe.move(pNode.san);
          fenAfter = probe.fen();
          turnAfter = probe.turn() as PieceColor;
        } catch {
          try {
            probe.move({ from: pNode.from as Square, to: pNode.to as Square, promotion: pNode.promotion });
            fenAfter = probe.fen();
            turnAfter = probe.turn() as PieceColor;
          } catch {
            // Preserve partially recovered node without throwing
          }
        }
      }

      const id = makeNodeId();
      const ply = curParentId && nodes[curParentId] ? nodes[curParentId].ply + 1 : 1;
      nodes[id] = {
        id,
        parentId: curParentId,
        from: pNode.from,
        to: pNode.to,
        ...(pNode.promotion ? { promotion: pNode.promotion } : {}),
        san: pNode.san,
        fenAfter,
        ply,
        turnAfter,
        children: [],
        ...(pNode.comment ? { comment: pNode.comment } : {}),
        ...(pNode.nag ? { nag: pNode.nag } : {}),
        ...(pNode.nags ? { nags: pNode.nags } : {})
      };

      if (curParentId && nodes[curParentId]) {
        nodes[curParentId].children.push(id);
        if (!preferredChildByParent[curParentId] && isMainBranch) {
          preferredChildByParent[curParentId] = id;
        }
      } else {
        rootIds.push(id);
        if (!preferredChildByParent[ROOT_KEY] && isMainBranch) {
          preferredChildByParent[ROOT_KEY] = id;
        }
      }

      if (Array.isArray(pNode.variations)) {
        for (const altLine of pNode.variations) {
          if (altLine.length > 0) {
            attachLine(altLine, beforeFen, curParentId, false);
          }
        }
      }

      curParentId = id;
    }
  };

  attachLine(pgnMoves, startFen, null, true);

  let finalNodeId: string | null = null;
  let walkId = rootIds[0] ?? null;
  let guard = 0;
  while (walkId && guard < 1000) {
    finalNodeId = walkId;
    walkId = nodes[walkId]?.children[0] ?? null;
    guard += 1;
  }

  return {
    nodes,
    rootIds,
    currentNodeId: finalNodeId,
    preferredChildByParent
  };
}

function variationTreeToPgnNodes(tree: VariationTreeState): PgnMoveNode[] {
  const buildFromSiblings = (siblingIds: string[]): PgnMoveNode[] => {
    const out: PgnMoveNode[] = [];
    let currentSiblings = siblingIds;
    let guard = 0;
    while (currentSiblings.length > 0 && guard < 600) {
      const [mainId, ...altIds] = currentSiblings;
      const node = tree.nodes[mainId];
      if (!node) break;
      const variations = altIds
        .map(altId => buildFromSiblings([altId]))
        .filter(line => line.length > 0);
      out.push({
        id: node.id,
        from: node.from,
        to: node.to,
        ...(node.promotion ? { promotion: node.promotion } : {}),
        san: node.san,
        ...(node.comment ? { comment: node.comment } : {}),
        ...(node.nag ? { nag: node.nag as NagBadge } : {}),
        ...(node.nags ? { nags: node.nags } : {}),
        ...(variations.length > 0 ? { variations } : {})
      });
      currentSiblings = node.children;
      guard += 1;
    }
    return out;
  };
  return buildFromSiblings(tree.rootIds);
}

function collectSubtreeIds(nodes: Record<string, VariationMoveNode>, nodeId: string, out = new Set<string>()): Set<string> {
  const n = nodes[nodeId];
  if (!n || out.has(nodeId)) return out;
  out.add(nodeId);
  for (const cid of n.children) {
    collectSubtreeIds(nodes, cid, out);
  }
  return out;
}

const START_FEN = new Chess().fen();

interface AnalysisSettings {
  lineCount: number;
  thinkMs: number;
  showThreats: boolean;
  preferredEngine: PreferredEngineId;
}

const ANALYSIS_SETTINGS_KEY = 'gm_analysis_settings_v1';
const DEFAULT_ANALYSIS_SETTINGS: AnalysisSettings = {
  lineCount: 3,
  thinkMs: 900,
  showThreats: false,
  preferredEngine: 'auto'
};

function formatNps(nps?: number): string | null {
  if (!nps || nps <= 0) return null;
  if (nps >= 1_000_000) return `${(nps / 1_000_000).toFixed(1)}M nps`;
  if (nps >= 1_000) return `${Math.round(nps / 1_000)}k nps`;
  return `${nps} nps`;
}

function loadAnalysisSettings(): AnalysisSettings {
  try {
    const raw = localStorage.getItem(ANALYSIS_SETTINGS_KEY);
    if (!raw) return DEFAULT_ANALYSIS_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AnalysisSettings>;
    return { ...DEFAULT_ANALYSIS_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_ANALYSIS_SETTINGS;
  }
}

const PRESETS: { label: string; fen: string }[] = [
  { label: 'Start', fen: START_FEN },
  { label: 'Italian', fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4' },
  { label: 'Sicilian', fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2' },
  { label: 'Lucena', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1' }
];


function playSound(san: string) {
  if (san.includes('#') || san.includes('+')) sounds.playCheck();
  else if (san.startsWith('O-O')) sounds.playCastle();
  else if (san.includes('=')) sounds.playPromote();
  else if (san.includes('x')) sounds.playCapture();
  else sounds.playMove();
}

function gameOverText(board: Chess): string | null {
  if (board.isCheckmate()) return `Checkmate — ${board.turn() === 'w' ? 'Black' : 'White'} wins`;
  if (board.isStalemate()) return 'Stalemate';
  if (board.isInsufficientMaterial()) return 'Draw — insufficient material';
  if (board.isThreefoldRepetition()) return 'Draw — threefold repetition';
  if (board.isDraw()) return 'Draw';
  return null;
}

function initialVariantFen(variantId: VariantId): string {
  if (variantId === 'chess960') {
    try {
      return generateChess960Fen();
    } catch {
      return START_FEN;
    }
  }
  if (variantId === 'transcendental') {
    try {
      return generateTranscendentalFen();
    } catch {
      return START_FEN;
    }
  }
  return CHESS_VARIANTS.find(v => v.id === variantId)?.startFen ?? START_FEN;
}

interface AnalysisBoardProps {
  initialFenRequest?: { fen: string; key: number } | null;
  initialPgnRequest?: { pgn: string; key: number } | null;
  onPlayFromFen?: (fen: string) => void;
  matches?: GameHistoryItem[];
}

type LocalExplorerSource = ExplorerSource | 'my_games';

/** Free analysis board: play both sides, explore branching variations, query opening book, and view live engine lines + eval. */
export const AnalysisBoard: React.FC<AnalysisBoardProps> = ({
  initialFenRequest = null,
  initialPgnRequest = null,
  onPlayFromFen,
  matches = []
}) => {
  const { theme, settings } = useAppTheme();
  const { hideBoardPlating } = useBoardRuntime();
  const viewRef = useSpatialView<HTMLDivElement>();
  const {
    tier: viewportTier,
    height: viewportHeight,
    isPhone: isPhoneViewport,
    isTablet: isTabletViewport,
    isTabletLandscape
  } = useViewportInfo();
  const [analysisSheet, setAnalysisSheet] = useState<'none' | 'lines' | 'explorer' | 'moves' | 'tools'>('none');
  const [variant, setVariant] = useState<VariantId>('standard');
  const [customConfig, setCustomConfig] = useState<CustomVariantConfig | null>(null);
  const [startFen, setStartFen] = useState(START_FEN);
  const [selectedDropPiece, setSelectedDropPiece] = useState<'p' | 'n' | 'b' | 'r' | 'q' | null>(null);

  useImmersiveBoardMode(isPhoneViewport);
  const [variationTree, setVariationTree] = useState<VariationTreeState>(EMPTY_TREE);
  const nodeSeqRef = useRef(0);
  const nextNodeId = () => `vn_${++nodeSeqRef.current}`;

  const [isFlipped, setIsFlipped] = useState(false);
  const [tapAnnotationTool, setTapAnnotationTool] = useState<TapAnnotationTool>('off');
  const [lines, setLines] = useState<EngineLine[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [engineRetryTick, setEngineRetryTick] = useState(0);
  const [selectedLine, setSelectedLine] = useState(0);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importWarning, setImportWarning] = useState<string | null>(null);
  const [importedHeaders, setImportedHeaders] = useState<Record<string, string> | undefined>(undefined);
  const [importedResult, setImportedResult] = useState<'1-0' | '0-1' | '1/2-1/2' | '*' | undefined>(undefined);
  const [importedNotes, setImportedNotes] = useState<string>('');
  const [copied, setCopied] = useState<'fen' | 'pgn' | null>(null);
  const [analysisSettings, setAnalysisSettings] = useState<AnalysisSettings>(loadAnalysisSettings);
  const [showSettings, setShowSettings] = useState(false);
  const requestRef = useRef(0);

  const isOnline = useOnlineStatus();
  const [explorerSource, setExplorerSource] = useState<LocalExplorerSource>('book');
  const [lichessSpeed, setLichessSpeed] = useState<'all' | 'blitz' | 'rapid'>('blitz');
  const [lichessRating, setLichessRating] = useState<'club' | 'strong' | 'master'>('strong');
  const [remoteExplorerMoves, setRemoteExplorerMoves] = useState<ExplorerMoveStat[] | null>(null);
  const [explorerLoading, setExplorerLoading] = useState(false);
  const [explorerFallbackNote, setExplorerFallbackNote] = useState(false);
  const [saveSide, setSaveSide] = useState<'w' | 'b'>('w');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const engineSync = useSubsystemLoadingState({
    isLoading: isAnalyzing,
    hasCachedData: lines.length > 0,
    delayMs: 120,
    immediateOnColdStart: true,
    label: 'Engine analysis lines'
  });

  const activePrefixNodes = useMemo(
    () => getPathToNode(variationTree.nodes, variationTree.currentNodeId),
    [variationTree.nodes, variationTree.currentNodeId]
  );
  const activeSuffixNodes = useMemo(
    () => getPreferredSuffix(variationTree, variationTree.currentNodeId),
    [variationTree]
  );
  const activeBranchNodes = useMemo(
    () => [...activePrefixNodes, ...activeSuffixNodes],
    [activePrefixNodes, activeSuffixNodes]
  );
  const cursor = activePrefixNodes.length;
  const moves: PlayedMove[] = useMemo(
    () => activeBranchNodes.map(n => ({ from: n.from, to: n.to, promotion: n.promotion, san: n.san })),
    [activeBranchNodes]
  );

  const stepToNode = (nodeId: string | null) => {
    setVariationTree(prev => {
      const nextPreferred = { ...prev.preferredChildByParent };
      let walkId = nodeId;
      let guard = 0;
      while (walkId && guard < 1000) {
        const node = prev.nodes[walkId];
        if (!node) break;
        nextPreferred[node.parentId ?? ROOT_KEY] = walkId;
        walkId = node.parentId;
        guard += 1;
      }
      return {
        ...prev,
        currentNodeId: nodeId,
        preferredChildByParent: nextPreferred
      };
    });
  };

  const setCursor = (targetOrUpdater: number | ((c: number) => number)) => {
    const nextIdx =
      typeof targetOrUpdater === 'function' ? targetOrUpdater(cursor) : targetOrUpdater;
    const clamped = Math.max(0, Math.min(activeBranchNodes.length, nextIdx));
    stepToNode(clamped === 0 ? null : activeBranchNodes[clamped - 1].id);
  };

  const promoteVariationNode = (nodeId: string) => {
    setVariationTree(prev => {
      const node = prev.nodes[nodeId];
      if (!node) return prev;
      if (node.parentId) {
        const parent = prev.nodes[node.parentId];
        if (!parent || parent.children[0] === nodeId) return prev;
        const reordered = [nodeId, ...parent.children.filter(id => id !== nodeId)];
        return {
          ...prev,
          nodes: {
            ...prev.nodes,
            [node.parentId]: { ...parent, children: reordered }
          },
          preferredChildByParent: {
            ...prev.preferredChildByParent,
            [node.parentId]: nodeId
          }
        };
      }
      if (prev.rootIds[0] === nodeId) return prev;
      return {
        ...prev,
        rootIds: [nodeId, ...prev.rootIds.filter(id => id !== nodeId)],
        preferredChildByParent: {
          ...prev.preferredChildByParent,
          [ROOT_KEY]: nodeId
        }
      };
    });
  };

  const deleteVariationNode = (nodeId: string) => {
    setVariationTree(prev => {
      const target = prev.nodes[nodeId];
      if (!target) return prev;
      const toRemove = collectSubtreeIds(prev.nodes, nodeId);
      const nextNodes: Record<string, VariationMoveNode> = {};
      for (const [id, n] of Object.entries(prev.nodes)) {
        if (!toRemove.has(id)) {
          nextNodes[id] = {
            ...n,
            children: n.children.filter(cid => !toRemove.has(cid))
          };
        }
      }
      const nextRootIds = prev.rootIds.filter(id => !toRemove.has(id));
      const nextCurrent =
        prev.currentNodeId && toRemove.has(prev.currentNodeId) ? target.parentId : prev.currentNodeId;
      return {
        nodes: nextNodes,
        rootIds: nextRootIds,
        currentNodeId: nextCurrent,
        preferredChildByParent: prev.preferredChildByParent
      };
    });
  };

  const isCustomMode = Boolean(customConfig || CUSTOM_ENGINE_VARIANTS.includes(variant));

  const customReplayState = useMemo(() => {
    if (!isCustomMode) return null;
    const cfg = customConfig ?? variantToCustomConfig(variant);
    return replayCustomHistory(cfg, variant, moves.slice(0, cursor), cursor);
  }, [isCustomMode, customConfig, variant, moves, cursor]);

  const variantSnapshot = useMemo(() => {
    if (isCustomMode) return null;
    return replayVariantHistory(startFen, variant, moves.slice(0, cursor), cursor);
  }, [isCustomMode, startFen, variant, moves, cursor]);

  const board = useMemo(
    () => (variantSnapshot ? variantSnapshot.chess : new Chess()),
    [variantSnapshot]
  );
  const pockets = useMemo(
    () => variantSnapshot?.pockets ?? { w: [], b: [] },
    [variantSnapshot]
  );
  const whiteChecks = variantSnapshot?.whiteChecks ?? 0;
  const blackChecks = variantSnapshot?.blackChecks ?? 0;
  const fen = board.fen();

  const overText = useMemo(() => {
    if (isCustomMode && customReplayState) {
      if (!customReplayState.winner) return null;
      if (customReplayState.winner === 'draw') return `Draw (${customReplayState.winReason || 'draw'})`;
      return `${customReplayState.winner === 'w' ? 'White' : 'Black'} wins${customReplayState.winReason ? ` — ${customReplayState.winReason}` : ''}`;
    }
    if (variant === 'king_of_the_hill') {
      const koth = checkKingOfTheHillWin(board);
      if (koth) return `${koth === 'w' ? 'White' : 'Black'} wins — King on the Hill`;
    }
    if (variant === 'racing_kings') {
      const rk = checkRacingKingsWin(board);
      if (rk) return `${rk === 'w' ? 'White' : 'Black'} wins — Reached 8th Rank`;
    }
    if (variant === 'three_check') {
      if (whiteChecks >= 3) return 'White wins — Three Checks';
      if (blackChecks >= 3) return 'Black wins — Three Checks';
    }
    return gameOverText(board);
  }, [isCustomMode, customReplayState, variant, board, whiteChecks, blackChecks]);

  const activeTurn: PieceColor = isCustomMode && customReplayState ? customReplayState.turn : board.turn();
  const activeVariantLabel = CHESS_VARIANTS.find(v => v.id === variant)?.name || 'Standard Chess';
  const currentSanHistory = useMemo(() => moves.slice(0, cursor).map(m => m.san), [moves, cursor]);
  const opening = useMemo(
    () => (!isCustomMode && variant === 'standard' && startFen === START_FEN ? detectOpening(currentSanHistory) : null),
    [isCustomMode, variant, startFen, currentSanHistory]
  );
  const bookContinuations = useMemo(
    () => (!isCustomMode && variant === 'standard' && startFen === START_FEN ? getOpeningContinuations(currentSanHistory) : []),
    [isCustomMode, variant, startFen, currentSanHistory]
  );

  const explorerFilterOptions = useMemo(() => {
    const speeds =
      lichessSpeed === 'all'
        ? 'bullet,blitz,rapid,classical'
        : lichessSpeed === 'blitz'
        ? 'blitz'
        : 'rapid,classical';
    const ratings =
      lichessRating === 'club'
        ? '1400,1600,1800'
        : lichessRating === 'strong'
        ? '1800,2000,2200'
        : '2200,2500';
    return { speeds, ratings };
  }, [lichessSpeed, lichessRating]);

  useEffect(() => {
    if (startFen !== START_FEN || explorerSource === 'book' || explorerSource === 'my_games') {
      setRemoteExplorerMoves(null);
      setExplorerLoading(false);
      setExplorerFallbackNote(false);
      return;
    }
    let active = true;
    setExplorerLoading(true);
    fetchOpeningExplorerMoves(fen, currentSanHistory, explorerSource, isOnline, explorerFilterOptions)
      .then(res => {
        if (!active) return;
        setRemoteExplorerMoves(res.moves);
        setExplorerFallbackNote(res.usedFallback);
      })
      .finally(() => {
        if (active) setExplorerLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fen, startFen, explorerSource, isOnline, currentSanHistory, explorerFilterOptions]);

  const personalExplorer = useMemo(
    () => (explorerSource === 'my_games' ? buildPersonalOpeningExplorer(matches, fen) : null),
    [explorerSource, matches, fen]
  );

  const openingContinuations: ExplorerMoveStat[] = useMemo(() => {
    if (explorerSource === 'my_games') return [];
    if (explorerSource !== 'book' && remoteExplorerMoves) {
      return remoteExplorerMoves;
    }
    return bookContinuations.map(c => ({
      san: c.san,
      uci: c.san,
      eco: c.eco,
      openingName: c.openingName,
      whitePct: c.whitePct,
      drawPct: c.drawPct,
      blackPct: c.blackPct,
      sampleGames: c.sampleGames,
      hasRealWinStats: c.hasRealWinStats
    }));
  }, [explorerSource, remoteExplorerMoves, bookContinuations]);

  const explorerSync = useSubsystemLoadingState({
    isLoading: explorerLoading,
    hasCachedData: openingContinuations.length > 0,
    delayMs: 120,
    immediateOnColdStart: false,
    label: 'Opening explorer'
  });

  const threatenedSquares = useMemo(
    () => (!isCustomMode && analysisSettings.showThreats && !overText ? getThreatenedSquares(board, board.turn()) : []),
    [isCustomMode, board, analysisSettings.showThreats, overText]
  );

  const crazyhouseDropTargets = useMemo<ReadonlySet<string> | null>(() => {
    if (isCustomMode || variant !== 'crazyhouse' || overText || !selectedDropPiece) return null;
    const turn = board.turn();
    if (!pockets[turn].includes(selectedDropPiece)) return null;
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const brd = board.board();
    const targets = new Set<string>();
    for (let r = 0; r < 8; r++) {
      if (selectedDropPiece === 'p' && (r === 0 || r === 7)) continue;
      for (let c = 0; c < 8; c++) {
        if (!brd[r][c]) targets.add(`${files[c]}${8 - r}`);
      }
    }
    return targets;
  }, [isCustomMode, variant, overText, selectedDropPiece, board, pockets]);

  useEffect(() => {
    try {
      localStorage.setItem(ANALYSIS_SETTINGS_KEY, JSON.stringify(analysisSettings));
    } catch {
      /* ignore storage errors */
    }
  }, [analysisSettings]);

  useEffect(() => {
    if (!initialFenRequest) return;
    setVariant('standard');
    setCustomConfig(null);
    loadPosition(initialFenRequest.fen);
    try {
      const probe = new Chess(initialFenRequest.fen);
      setIsFlipped(probe.turn() === 'b');
    } catch {
      // keep existing orientation if FEN is non-standard
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFenRequest]);

  // Analyse every new position in Fairy-Stockfish / Stockfish / custom worker (debounced so stepping stays snappy)
  useEffect(() => {
    requestRef.current += 1;
    const requestId = requestRef.current;
    setSelectedLine(0);
    if (overText) {
      setLines([]);
      setEngineError(null);
      setIsAnalyzing(false);
      return;
    }
    setIsAnalyzing(true);
    setEngineError(null);
    const timer = window.setTimeout(() => {
      const multiPvCount = clampAnalysisMultiPv(analysisSettings.lineCount);
      if (isCustomMode && customReplayState) {
        engineSearchCustom(customReplayState, variant, 4, analysisSettings.thinkMs, multiPvCount)
          .then(result => {
            if (requestId !== requestRef.current) return;
            const mapped: EngineLine[] = result.lines.map(l => ({
              san: l.san,
              from: l.from as Square,
              to: l.to as Square,
              promotion: l.move.promotion,
              pvSan: l.pvSan,
              scoreCp: l.scoreCp,
              formattedEval: formatEvaluation(l.scoreCp),
              reasons: l.pvSan.length > 1 ? [`PV: ${l.pvSan.join(' ')}`] : [],
              depth: l.depth
            }));
            setLines(mapped);
            setEngineError(null);
          })
          .catch(err => {
            if (requestId === requestRef.current) {
              setLines([]);
              setEngineError(
                isEngineWorkerError(err)
                  ? err.message
                  : err instanceof Error
                    ? err.message
                    : 'Engine worker failed to respond.'
              );
            }
          })
          .finally(() => {
            if (requestId === requestRef.current) setIsAnalyzing(false);
          });
        return;
      }

      engineTopLines(fen, 3, multiPvCount, analysisSettings.thinkMs, {
        variant,
        allowStockfish: STOCKFISH_VARIANTS.has(variant),
        preferredEngine: analysisSettings.preferredEngine,
        pockets,
        whiteChecks,
        blackChecks
      })
        .then(result => {
          if (requestId === requestRef.current) {
            setLines(result);
            setEngineError(null);
          }
        })
        .catch(err => {
          if (requestId === requestRef.current) {
            setLines([]);
            setEngineError(
              isEngineWorkerError(err)
                ? err.message
                : err instanceof Error
                  ? err.message
                  : 'Engine worker failed to respond.'
            );
          }
        })
        .finally(() => {
          if (requestId === requestRef.current) setIsAnalyzing(false);
        });
    }, 150);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    fen,
    variant,
    isCustomMode,
    customReplayState,
    whiteChecks,
    blackChecks,
    overText,
    analysisSettings.lineCount,
    analysisSettings.thinkMs,
    analysisSettings.preferredEngine,
    engineRetryTick
  ]);

  // Arrow keys, Home/End, and F (flip board) shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isEditableEventTarget(e.target) || hasOpenModalDialog()) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowLeft') setCursor(c => Math.max(0, c - 1));
      else if (e.key === 'ArrowRight') setCursor(c => Math.min(activeBranchNodes.length, c + 1));
      else if (e.key === 'Home') setCursor(0);
      else if (e.key === 'End') setCursor(activeBranchNodes.length);
      else if (e.key.toLowerCase() === 'f') setIsFlipped(f => !f);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeBranchNodes.length, cursor]);

  const handleSelectVariant = (nextVariant: VariantId) => {
    warmUpEngine(nextVariant);
    setSelectedDropPiece(null);
    setImportError(null);
    setImportWarning(null);
    setImportedHeaders(undefined);
    setImportedResult(undefined);
    setImportedNotes('');
    setVariationTree(EMPTY_TREE);
    setVariant(nextVariant);
    if (CUSTOM_ENGINE_VARIANTS.includes(nextVariant)) {
      setCustomConfig(variantToCustomConfig(nextVariant));
    } else {
      setCustomConfig(null);
      setStartFen(initialVariantFen(nextVariant));
    }
  };

  const resetCurrentVariant = () => {
    handleSelectVariant(variant);
  };

  const applyMove = (move: { from: string; to: string; promotion?: string }) => {
    let played: PlayedMove;
    let fenAfter = fen;
    let turnAfter: PieceColor = activeTurn === 'w' ? 'b' : 'w';
    try {
      const probe = loadChessLenient(fen);
      const m = probe.move({ from: move.from, to: move.to, promotion: move.promotion || 'q' });
      played = { from: m.from, to: m.to, promotion: m.promotion, san: m.san };
      fenAfter = probe.fen();
      turnAfter = probe.turn() as PieceColor;
    } catch {
      return false;
    }
    setSelectedDropPiece(null);
    playSound(played.san);
    setVariationTree(prev => insertMoveIntoTree(prev, played, fenAfter, turnAfter, nextNodeId));
    return true;
  };

  const applyCrazyhouseDrop = (sq: Square) => {
    if (isCustomMode || variant !== 'crazyhouse' || overText || !selectedDropPiece) return false;
    const dropLabel = selectedDropPiece === 'p' ? '' : selectedDropPiece.toUpperCase();
    const dropped = applyCrazyhouseDropToChess(board, `${dropLabel}@${sq}`, pockets);
    if (!dropped) return false;

    try {
      const parts = dropped.chess.fen().split(' ');
      const selfCheckFen = [parts[0], board.turn(), parts[2] || '-', '-', parts[4] || '0', parts[5] || '1'].join(' ');
      if (loadChessLenient(selfCheckFen).inCheck()) return false;
    } catch {
      // ignore if kingless test position
    }

    const checkSuffix = dropped.chess.isCheckmate() ? '#' : dropped.chess.inCheck() ? '+' : '';
    const played: PlayedMove = {
      from: selectedDropPiece.toUpperCase(),
      to: sq,
      san: `${dropped.san}${checkSuffix}`
    };
    setSelectedDropPiece(null);
    playSound(played.san);
    setVariationTree(prev =>
      insertMoveIntoTree(prev, played, dropped.chess.fen(), dropped.chess.turn() as PieceColor, nextNodeId)
    );
    return true;
  };

  const applyCustomMove = (moveTarget: { fromRow: number; fromCol: number; toRow: number; toCol: number }) => {
    if (!customReplayState || customReplayState.winner) return false;
    const legal = getAllLegalMoves(customReplayState);
    const matched = legal.find(
      m =>
        m.fromRow === moveTarget.fromRow &&
        m.fromCol === moveTarget.fromCol &&
        m.toRow === moveTarget.toRow &&
        m.toCol === moveTarget.toCol
    );
    if (!matched) return false;
    const height = customReplayState.grid.length;
    const played: PlayedMove = {
      from: coordsToSquare(matched.fromRow, matched.fromCol, height),
      to: coordsToSquare(matched.toRow, matched.toCol, height),
      promotion: matched.promotion,
      san: matched.san
    };
    const nextState = executeCustomMove(customReplayState, matched);
    if (matched.captured) sounds.playCapture();
    else playSound(played.san);
    if (nextState) {
      const customFen = nextState.grid
        .map(row => row.map(sq => (sq ? `${sq.color}${sq.type}` : '.')).join(''))
        .join('/');
      setVariationTree(prev => insertMoveIntoTree(prev, played, customFen, nextState.turn, nextNodeId));
    }
    return true;
  };

  const playEngineLine = (line: EngineLine) => {
    if (isCustomMode && customReplayState) {
      const h = customReplayState.grid.length;
      const w = customReplayState.grid[0]?.length || 8;
      const fromPos = parseSquareOrCoords(line.from, h, w);
      const toPos = parseSquareOrCoords(line.to, h, w);
      if (fromPos && toPos) {
        applyCustomMove({
          fromRow: fromPos.row,
          fromCol: fromPos.col,
          toRow: toPos.row,
          toCol: toPos.col
        });
      }
      return;
    }
    if (isCrazyhouseDropNotation(line.san)) {
      const parsed = parseCrazyhouseDropNotation(line.san);
      if (parsed) {
        const dropRes = applyCrazyhouseDropToChess(board, parsed.san, pockets);
        if (dropRes) {
          const checkSuffix = dropRes.chess.isCheckmate() ? '#' : dropRes.chess.inCheck() ? '+' : '';
          const played: PlayedMove = {
            from: parsed.piece.toUpperCase(),
            to: parsed.to,
            san: `${dropRes.san}${checkSuffix}`
          };
          setSelectedDropPiece(null);
          playSound(played.san);
          setVariationTree(prev =>
            insertMoveIntoTree(prev, played, dropRes.chess.fen(), dropRes.chess.turn() as PieceColor, nextNodeId)
          );
        }
      }
      return;
    }
    applyMove({ from: line.from, to: line.to, promotion: line.promotion });
  };

  const loadPosition = (fenToLoad: string) => {
    setCustomConfig(null);
    setSelectedDropPiece(null);
    setStartFen(fenToLoad);
    setVariationTree(EMPTY_TREE);
    setImportedHeaders(undefined);
    setImportedResult(undefined);
    setImportedNotes('');
    setImportError(null);
    setImportWarning(null);
  };

  const loadPgnOrFenText = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    // FEN first
    try {
      const probe = new Chess(text);
      setVariant('standard');
      loadPosition(probe.fen());
      setImportText('');
      return;
    } catch {
      // not a FEN — try lossless PGN tree parser
    }
    const parsed = parsePgnTree(text);
    const hasCustomSetup = Boolean(parsed.headers.FEN || parsed.headers.Variant);
    if (parsed.moves.length === 0 && !hasCustomSetup) {
      setImportError('That isn’t a valid FEN or PGN.');
      setImportWarning(null);
      return;
    }

    const nextVariant = parsed.variant;
    setVariant(nextVariant);
    if (CUSTOM_ENGINE_VARIANTS.includes(nextVariant)) {
      setCustomConfig(variantToCustomConfig(nextVariant));
    } else {
      setCustomConfig(null);
    }
    setSelectedDropPiece(null);
    setStartFen(parsed.startFen);
    setImportedHeaders(Object.keys(parsed.headers).length > 0 ? parsed.headers : undefined);
    setImportedResult(parsed.result);
    setImportedNotes(parsed.notes);
    setVariationTree(pgnNodesToVariationTree(parsed.moves, parsed.startFen, nextNodeId));
    setImportError(null);
    setImportWarning(
      parsed.warnings.length > 0
        ? parsed.warnings.map(w => w.message).slice(0, 2).join(' ')
        : null
    );
    setImportText('');
  };

  const handleImport = () => {
    loadPgnOrFenText(importText);
  };

  const loadedPgnRequestKeyRef = useRef<number | null>(null);
  useEffect(() => {
    if (!initialPgnRequest) return;
    if (loadedPgnRequestKeyRef.current === initialPgnRequest.key) return;
    loadedPgnRequestKeyRef.current = initialPgnRequest.key;
    loadPgnOrFenText(initialPgnRequest.pgn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPgnRequest]);

  const copy = async (kind: 'fen' | 'pgn') => {
    const text =
      kind === 'fen'
        ? isCustomMode && customReplayState
          ? customReplayState.grid
              .map(row => row.map(sq => (sq ? `${sq.color}${sq.type}` : '.')).join(''))
              .join('/')
          : fen
        : variationTree.rootIds.length > 0 || importedHeaders || startFen !== START_FEN
        ? serializePgnTree({
            headers: importedHeaders,
            startFen,
            variant,
            result: importedResult ?? '*',
            notes: importedNotes,
            moves: variationTreeToPgnNodes(variationTree)
          })
        : '';
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      setImportText(text);
    }
  };

  const handleSaveLineToRepertoire = () => {
    if (currentSanHistory.length < 2) return;
    const existing = loadCustomRepertoire();
    const signature = currentSanHistory.join(' ');
    const duplicate = existing.find(l => l.side === saveSide && l.moves.join(' ') === signature);
    if (duplicate) {
      setSaveFeedback(`Already saved as "${duplicate.name}"`);
      window.setTimeout(() => setSaveFeedback(null), 2500);
      return;
    }
    const lineName = opening
      ? `${opening.name} (${currentSanHistory.length} plies)`
      : `Explorer Line (${currentSanHistory.slice(0, 4).join(' ')})`;
    const nextLine: RepertoireLine = {
      id: `custom-${Date.now()}`,
      name: lineName,
      eco: opening?.eco || 'A00',
      side: saveSide,
      moves: [...currentSanHistory],
      summary: `Saved from Opening Explorer (${currentSanHistory.join(' ')}).`,
      ideas: [
        opening ? `Drill the ${opening.eco} ${opening.name} moves until automatic.` : 'Drill your saved explorer line from move 1.'
      ],
      isCustom: true,
      createdAt: new Date().toISOString()
    };
    saveCustomRepertoire([nextLine, ...existing]);
    setSaveFeedback(`Saved for ${saveSide === 'w' ? 'White' : 'Black'} in Opening Trainer!`);
    window.setTimeout(() => setSaveFeedback(null), 3000);
  };

  const evalGameOverResult: GameOverResult | null = useMemo(() => {
    if (isCustomMode && customReplayState) {
      if (customReplayState.winner === 'w') return '1-0';
      if (customReplayState.winner === 'b') return '0-1';
      if (customReplayState.winner === 'draw') return '1/2-1/2';
      return null;
    }
    return resolveVariantGameOverResult(board, variant, { whiteChecks, blackChecks });
  }, [isCustomMode, customReplayState, board, variant, whiteChecks, blackChecks]);

  const activeLine = lines[selectedLine] ?? lines[0];
  const arrow = activeLine ? { from: activeLine.from, to: activeLine.to } : null;
  const multiPvArrows = useMemo(() => {
    if (overText || lines.length === 0) return [];
    const palette = ['#10b981', '#4E78C9', '#f59e0b'];
    return lines.slice(0, 3).map((line, idx) => ({
      from: line.from,
      to: line.to,
      color: palette[idx] ?? '#4E78C9',
      width: idx === selectedLine ? 2.5 : idx === 0 ? 2.2 : 1.55,
      opacity: idx === selectedLine ? 0.94 : idx === 0 ? 0.85 : 0.62
    }));
  }, [lines, overText, selectedLine]);
  const evalCp =
    evalGameOverResult === '1-0'
      ? MATE_SCORE_BASE
      : evalGameOverResult === '0-1'
      ? -MATE_SCORE_BASE
      : evalGameOverResult === '1/2-1/2'
      ? 0
      : lines[0]?.scoreCp ?? 0;
  const evalDepth = lines[0]?.depth;
  const evalNpsText = formatNps(lines[0]?.nps);
  const telemetryLabel = [
    typeof evalDepth === 'number' ? `d${evalDepth}` : null,
    evalNpsText
  ]
    .filter(Boolean)
    .join(' · ');
  const evalDisplayText = evalGameOverResult
    ? formatEvaluation(evalCp, evalGameOverResult)
    : lines.length > 0
    ? formatEvaluation(evalCp)
    : '—';
  const customLegalMoves = useMemo(
    () => (isCustomMode && customReplayState && !customReplayState.winner ? getAllLegalMoves(customReplayState) : []),
    [isCustomMode, customReplayState]
  );
  const customLastMove =
    customReplayState && customReplayState.history.length > 0
      ? customReplayState.history[customReplayState.history.length - 1]
      : null;
  const customCheckSquare =
    customReplayState &&
    isKingInCheck(customReplayState.grid, customReplayState.turn, customReplayState.config.rules, customReplayState.duckPos)
      ? findKingPosition(customReplayState.grid, customReplayState.turn)
      : null;

  const baseBoardMaxPx = getBoardMaxWidthPx(settings.boardSize);
  const adjustedBoardMaxPx =
    hideBoardPlating && (settings.boardSize || 100) <= 100
      ? Math.round(baseBoardMaxPx * 1.08)
      : baseBoardMaxPx;
  const desktopAnalysisOffset = 176 + (hideBoardPlating ? 0 : 8);
  const plateMaxWidth = isPhoneViewport
    ? '100%'
    : isTabletViewport
    ? `${adjustedBoardMaxPx}px`
    : `min(100%, calc(min(${adjustedBoardMaxPx}px, max(240px, 100dvh - ${desktopAnalysisOffset}px)) + 44px))`;

  const navButton = (label: string, icon: React.ReactNode, onClick: () => void, disabled: boolean) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="gm-3d-btn-surface flex-1 flex items-center justify-center py-2 rounded-lg border transition hover:opacity-80 disabled:opacity-30"
      style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
    >
      {icon}
    </button>
  );

  // Move list rows & inline variation alternatives (safe for variant FENs and custom grids)
  const startBoardMeta = useMemo(() => (isCustomMode ? null : loadChessLenient(startFen)), [isCustomMode, startFen]);
  const firstMoveNumber = startBoardMeta ? startBoardMeta.moveNumber() : 1;
  const blackStarts = startBoardMeta ? startBoardMeta.turn() === 'b' : false;
  const rows: {
    num: number;
    white?: { san: string; ply: number; nodeId: string; altIds: string[] };
    black?: { san: string; ply: number; nodeId: string; altIds: string[] };
  }[] = [];
  activeBranchNodes.forEach((node, i) => {
    const absolute = i + (blackStarts ? 1 : 0);
    const num = firstMoveNumber + Math.floor(absolute / 2);
    const siblingIds = node.parentId
      ? variationTree.nodes[node.parentId]?.children ?? []
      : variationTree.rootIds;
    const altIds = siblingIds.filter(id => id !== node.id);
    const entry = { san: node.san, ply: i + 1, nodeId: node.id, altIds };
    if (absolute % 2 === 0) rows.push({ num, white: entry });
    else if (rows.length === 0 || rows[rows.length - 1].black) rows.push({ num, black: entry });
    else rows[rows.length - 1].black = entry;
  });

  const variationCount = useMemo(
    () =>
      Object.values(variationTree.nodes).filter(n => n.children.length > 1).length +
      (variationTree.rootIds.length > 1 ? 1 : 0),
    [variationTree]
  );

  const nextBranchChoices = useMemo(() => {
    const childIds = variationTree.currentNodeId
      ? variationTree.nodes[variationTree.currentNodeId]?.children ?? []
      : variationTree.rootIds;
    return childIds
      .map(id => variationTree.nodes[id])
      .filter((n): n is VariationMoveNode => Boolean(n));
  }, [variationTree]);

  const moveButton = (entry?: { san: string; ply: number; nodeId: string; altIds: string[] }) =>
    entry ? (
      <span className="inline-flex items-center gap-1 min-w-0">
        <button
          type="button"
          onClick={() => stepToNode(entry.nodeId)}
          className="text-left px-1.5 py-0.5 rounded font-bold transition truncate"
          style={{
            backgroundColor: variationTree.currentNodeId === entry.nodeId ? `${theme.accentHex}25` : 'transparent',
            color: variationTree.currentNodeId === entry.nodeId ? theme.accentHex : theme.textPrimary
          }}
        >
          {entry.san}
        </button>
        {entry.altIds.map(altId => {
          const altNode = variationTree.nodes[altId];
          if (!altNode) return null;
          return (
            <button
              key={altId}
              type="button"
              onClick={() => stepToNode(altId)}
              title={`Switch to variation ${altNode.san}`}
              className="px-1 py-0.5 rounded text-[10px] font-mono border transition hover:opacity-90 shrink-0"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex,
                color: theme.textSecondary
              }}
            >
              ({altNode.san})
            </button>
          );
        })}
      </span>
    ) : (
      <span className="px-1.5" style={{ color: theme.textMutedHex }}>
        …
      </span>
    );

  const analysisTickerMoves: TickerMoveItem[] = useMemo(() => {
    return activeBranchNodes.map((m, i) => {
      const abs = i + (blackStarts ? 1 : 0);
      const num = firstMoveNumber + Math.floor(abs / 2);
      const showLabel = abs % 2 === 0 ? `${num}.` : i === 0 ? `${num}...` : undefined;
      return {
        plyIndex: i,
        moveNumberLabel: showLabel,
        san: m.san
      };
    });
  }, [activeBranchNodes, firstMoveNumber, blackStarts]);

  const renderAnalysisBoard = (edgeToEdgeMode: boolean, offsetPx?: number) => {
    if (isCustomMode && customReplayState) {
      return (
        <ChessBoard
          customGrid={customReplayState.grid}
          customTurn={customReplayState.turn}
          customLegalMoves={customLegalMoves}
          customLastMove={customLastMove}
          customCheckSquare={customCheckSquare}
          customDuckPos={customReplayState.duckPos}
          customShieldedPos={customReplayState.shieldedPos ?? null}
          isFlipped={isFlipped}
          bestMoveArrow={arrow}
          multiPvArrows={multiPvArrows}
          tapAnnotationTool={tapAnnotationTool}
          onTapAnnotationToolChange={setTapAnnotationTool}
          onCustomMove={applyCustomMove}
          edgeToEdge={edgeToEdgeMode}
          maxViewportHeightOffsetPx={offsetPx}
        />
      );
    }
    return (
      <ChessBoard
        chess={board}
        isFlipped={isFlipped}
        premoveMode="off"
        bestMoveArrow={arrow}
        multiPvArrows={multiPvArrows}
        tapAnnotationTool={tapAnnotationTool}
        onTapAnnotationToolChange={setTapAnnotationTool}
        threatenedSquares={threatenedSquares}
        pendingDropTargets={crazyhouseDropTargets}
        onDropPiece={applyCrazyhouseDrop}
        onMakeMove={applyMove}
        edgeToEdge={edgeToEdgeMode}
        maxViewportHeightOffsetPx={offsetPx}
      />
    );
  };

  if (isPhoneViewport) {
    const phoneBoardOffset = computeLockedBoardOffsetPx('phone', viewportHeight, {
      hasEvalBar: true,
      hasSecondaryBanner: true,
      hasNoPlating: hideBoardPlating
    });
    const isWhiteTurn = activeTurn === 'w';

    return (
      <div
        ref={viewRef}
        className="h-[100dvh] w-full flex flex-col justify-between overflow-hidden"
        style={{ color: 'var(--gm-text)' }}
      >
        <MobileBoardTopBar
          backIcon="menu"
          backAriaLabel="Open navigation menu"
          title={opening ? `${opening.eco} · ${opening.name}` : variant === 'standard' ? 'Analysis Board' : activeVariantLabel}
          subtitle={overText ?? `${isWhiteTurn ? 'White' : 'Black'} to move · ${moves.length} ply`}
          rightContent={
            <button
              type="button"
              onClick={() => setAnalysisSheet('lines')}
              aria-busy={isAnalyzing || undefined}
              className="min-h-[40px] px-2.5 rounded-xl border font-mono text-xs font-extrabold tabular-nums inline-flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--gm-card-2)',
                borderColor: 'var(--gm-border)',
                color: theme.accentHex
              }}
            >
              <span>{evalDisplayText}</span>
            </button>
          }
        />

        {/* Compact Top Engine Line #1 Bar */}
        <div
          className="min-h-[38px] py-1 shrink-0 px-3 border-b flex items-center justify-between gap-2 text-xs font-mono"
          style={{
            backgroundColor: 'var(--gm-card)',
            borderColor: 'var(--gm-border)'
          }}
        >
          <button
            type="button"
            onClick={() => setAnalysisSheet('lines')}
            className="flex-1 min-w-0 flex items-center gap-2 text-left truncate"
          >
            <Cpu className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
            {overText ? (
              <span className="truncate font-sans font-semibold">{overText}</span>
            ) : activeLine ? (
              <span className="truncate">
                <strong style={{ color: theme.accentHex }}>{activeLine.san}</strong>{' '}
                <span style={{ color: 'var(--gm-text-2)' }}>{activeLine.pvSan.slice(1, 5).join(' ')}</span>
                {telemetryLabel && (
                  <span className="ml-2 text-[10px] tabular-nums" style={{ color: 'var(--gm-muted)' }}>
                    {telemetryLabel}
                  </span>
                )}
              </span>
            ) : isAnalyzing ? (
              <div aria-busy="true" aria-label="Analyzing position" className="flex-1 max-w-[200px]">
                <Skeleton width="100%" height={12} rounded="sm" />
              </div>
            ) : (
              <span className="truncate font-sans" style={{ color: 'var(--gm-muted)' }}>
                Engine paused
              </span>
            )}
          </button>
          {activeLine && !overText && (
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => playEngineLine(activeLine)}
              className="min-h-[28px] px-2.5 rounded-md text-[10px] font-sans font-bold shrink-0 disabled:opacity-45"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              Play {activeLine.san}
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 flex flex-col items-center justify-start pt-1 gap-1">
          <HorizontalMoveTicker
            moves={analysisTickerMoves}
            activePlyIndex={cursor - 1}
            onSelectPly={idx => setCursor(idx + 1)}
            onPrev={() => setCursor(c => Math.max(0, c - 1))}
            onNext={() => setCursor(c => Math.min(moves.length, c + 1))}
            canPrev={cursor > 0}
            canNext={cursor < moves.length}
            onOpenMoveList={() => setAnalysisSheet('moves')}
            emptyLabel="Play moves on the board to analyze"
          />

          {/* Horizontal Evaluation Bar */}
          <div className="w-full px-2 shrink-0">
            <EvalBar scoreCp={evalCp} isFlipped={isFlipped} isEvaluating={isAnalyzing} engineDepth={evalDepth} gameOverResult={evalGameOverResult} horizontal />
          </div>

          {renderAnalysisBoard(true, phoneBoardOffset)}

          {/* Compact Matte Turn & Opening Status Bar */}
          <div
            className="w-full px-3 min-h-[40px] py-1 flex items-center justify-between gap-2 text-xs border-y shrink-0"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
          >
            <div className="min-w-0 flex items-center gap-2">
              <span
                className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0 border"
                style={{
                  backgroundColor: isWhiteTurn ? '#f0f0ef' : '#262421',
                  borderColor: theme.cardBorderHex,
                  color: isWhiteTurn ? '#161512' : '#f0f0ef'
                }}
                aria-hidden="true"
              >
                {isWhiteTurn ? '♔' : '♚'}
              </span>
              <span className="font-bold truncate">
                {overText ?? `${isWhiteTurn ? 'White' : 'Black'} to move`}
              </span>
              {opening && (
                <span
                  className="text-[11px] truncate"
                  style={{ color: theme.textSecondary }}
                >
                  · {opening.eco} {opening.name}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {nextBranchChoices.length > 1 && (
                <span
                  className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1"
                  style={{
                    backgroundColor: `${theme.accentHex}18`,
                    borderColor: `${theme.accentHex}55`,
                    color: theme.accentHex
                  }}
                >
                  <GitBranch className="w-3 h-3" />
                  {nextBranchChoices.length}
                </span>
              )}
              <span
                className="font-mono text-[11px] font-bold tabular-nums"
                style={{ color: theme.textSecondary }}
              >
                Ply {cursor}/{moves.length}
              </span>
            </div>
          </div>
        </div>

        <MobileActionBar
          items={[
            {
              id: 'lines',
              label: 'Lines',
              icon: <Cpu className="w-4 h-4" />,
              onClick: () => setAnalysisSheet('lines'),
              active: analysisSheet === 'lines'
            },
            {
              id: 'explorer',
              label: 'Book',
              icon: <BookOpen className="w-4 h-4" />,
              onClick: () => setAnalysisSheet('explorer'),
              active: analysisSheet === 'explorer'
            },
            {
              id: 'prev',
              label: 'Prev',
              icon: <ChevronLeft className="w-4 h-4" />,
              disabled: cursor === 0,
              onClick: () => setCursor(c => Math.max(0, c - 1))
            },
            {
              id: 'next',
              label: 'Next',
              icon: <ChevronRight className="w-4 h-4" />,
              disabled: cursor >= moves.length,
              onClick: () => setCursor(c => Math.min(moves.length, c + 1))
            },
            {
              id: 'tools',
              label: 'Tools',
              icon: <Wrench className="w-4 h-4" />,
              onClick: () => setAnalysisSheet('tools'),
              active: analysisSheet === 'tools'
            }
          ]}
        />

        {/* Engine Multi-PV Lines Sheet */}
        <MobileBottomSheet
          open={analysisSheet === 'lines'}
          onClose={() => setAnalysisSheet('none')}
          title="Engine Lines & Settings"
          subtitle={opening ? `${opening.eco} · ${opening.name}` : `Eval ${evalDisplayText}`}
        >
          <div className="space-y-3 text-xs">
            <SyncRegion isBusy={engineSync.isBusy} liveMessage={engineSync.ariaLiveMessage} label="Engine lines" className="space-y-3">
              <InlineRefreshHairline active={isAnalyzing} reserveSpace label="Updating engine lines" />
              <div className="space-y-2">
              {overText ? (
                <div className="py-2">{overText}.</div>
              ) : lines.length === 0 ? (
                engineSync.showSkeleton ? (
                  <ListItemSkeleton count={3} compact label="Analyzing engine lines" />
                ) : engineError ? (
                  <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 space-y-1.5">
                    <div className="text-[11px] font-semibold text-rose-500">{engineError}</div>
                    <button
                      type="button"
                      onClick={() => {
                        resetEngineWorkers();
                        setEngineError(null);
                        setEngineRetryTick(n => n + 1);
                      }}
                      className="px-2.5 py-1 rounded-md border border-rose-500/40 text-[11px] font-bold text-rose-500 cursor-pointer"
                    >
                      Retry Engine
                    </button>
                  </div>
                ) : (
                  <div className="py-2" style={{ color: 'var(--gm-muted)' }}>
                    Engine paused — resume analysis to compute candidate lines.
                  </div>
                )
              ) : (
                lines.map((line, idx) => {
                  const active = idx === selectedLine;
                  return (
                    <button
                      key={`${line.san}-${idx}`}
                      type="button"
                      onClick={() => {
                        setSelectedLine(idx);
                        setAnalysisSheet('none');
                      }}
                      className="w-full text-left rounded-xl px-3 py-2.5 border"
                      style={{
                        backgroundColor: active ? `${theme.accentHex}16` : 'var(--gm-card-2)',
                        borderColor: active ? theme.accentHex : 'var(--gm-border)'
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[10px] font-bold" style={{ color: 'var(--gm-muted)' }}>
                            #{idx + 1}
                          </span>
                          <span className="font-bold text-sm">{line.san}</span>
                          <span className="font-mono text-[11px] truncate" style={{ color: 'var(--gm-muted)' }}>
                            {line.pvSan.slice(1).join(' ')}
                          </span>
                        </span>
                        <span className="font-mono font-bold shrink-0" style={{ color: theme.accentHex }}>
                          {line.formattedEval}
                        </span>
                      </div>
                      {line.reasons[0] && (
                        <div className="text-[11px] mt-1" style={{ color: 'var(--gm-text-2)' }}>
                          {line.reasons[0]}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </SyncRegion>

            <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
              <label className="flex items-center justify-between gap-2">
                <span className="font-semibold">Engine</span>
                <select
                  value={analysisSettings.preferredEngine}
                  onChange={e => setAnalysisSettings(s => ({ ...s, preferredEngine: e.target.value as PreferredEngineId }))}
                  className="px-2.5 py-1.5 rounded-lg border font-semibold"
                  style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}
                >
                  <option value="auto">Auto (Best WASM)</option>
                  <option value="stockfish">Stockfish 19 NNUE</option>
                  <option value="fairy">Fairy-Stockfish</option>
                  <option value="builtin">Built-in Engine</option>
                </select>
              </label>
              <label className="flex items-center justify-between gap-2">
                <span className="font-semibold">Engine lines</span>
                <select
                  value={analysisSettings.lineCount}
                  onChange={e => setAnalysisSettings(s => ({ ...s, lineCount: clampAnalysisMultiPv(Number(e.target.value)) }))}
                  className="px-2.5 py-1.5 rounded-lg border font-mono"
                  style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}
                >
                  {[1, 2, 3, 4, 5].map(n => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center justify-between gap-2">
                <span className="font-semibold">Think time</span>
                <select
                  value={analysisSettings.thinkMs}
                  onChange={e => setAnalysisSettings(s => ({ ...s, thinkMs: Number(e.target.value) }))}
                  className="px-2.5 py-1.5 rounded-lg border font-mono"
                  style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}
                >
                  <option value={400}>0.4s</option>
                  <option value={900}>0.9s</option>
                  <option value={2000}>2.0s</option>
                  <option value={4000}>4.0s</option>
                </select>
              </label>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Show threats</span>
                <button
                  type="button"
                  onClick={() => setAnalysisSettings(s => ({ ...s, showThreats: !s.showThreats }))}
                  className="min-h-[34px] px-3 rounded-lg border font-bold"
                  style={
                    analysisSettings.showThreats
                      ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                      : { backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }
                  }
                >
                  {analysisSettings.showThreats ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            {onPlayFromFen && !isCustomMode && (
              <button
                type="button"
                onClick={() => {
                  setAnalysisSheet('none');
                  onPlayFromFen(fen);
                }}
                className="w-full min-h-[44px] rounded-xl font-bold flex items-center justify-center gap-2"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                <Swords className="w-4 h-4" />
                <span>Play Position vs Engine</span>
              </button>
            )}
          </div>
        </MobileBottomSheet>

        {/* Opening Explorer Sheet */}
        <MobileBottomSheet
          open={analysisSheet === 'explorer'}
          onClose={() => setAnalysisSheet('none')}
          title="Opening Explorer"
          subtitle={opening ? `${opening.eco} · ${opening.name}` : 'Starting Position Explorer'}
        >
          <div className="space-y-3 text-xs">
            <HorizontalScrollRow ariaLabel="Opening explorer sources" activeKey={explorerSource} fadeColor="var(--gm-card)">
              {([
                { id: 'book', label: 'Book' },
                { id: 'masters', label: 'Masters' },
                { id: 'lichess', label: 'Lichess' },
                { id: 'my_games', label: 'My Games' }
              ] as const).map(src => (
                <button
                  key={src.id}
                  type="button"
                  aria-pressed={explorerSource === src.id}
                  onClick={() => setExplorerSource(src.id)}
                  className="min-h-[36px] px-3 rounded-lg font-bold shrink-0 whitespace-nowrap cursor-pointer border"
                  style={
                    explorerSource === src.id
                      ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                      : { backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)', color: 'var(--gm-text-2)' }
                  }
                >
                  {src.label}
                </button>
              ))}
            </HorizontalScrollRow>

            {explorerSource === 'lichess' && (
              <HorizontalScrollRow ariaLabel="Explorer speed and rating filters" activeKey={`${lichessSpeed}-${lichessRating}`} fadeColor="var(--gm-card)">
                {(['all', 'blitz', 'rapid'] as const).map(sp => (
                  <button
                    key={sp}
                    type="button"
                    aria-pressed={lichessSpeed === sp}
                    onClick={() => setLichessSpeed(sp)}
                    className="min-h-[34px] px-2.5 rounded-lg border font-bold text-[11px] shrink-0 whitespace-nowrap cursor-pointer"
                    style={{
                      backgroundColor: lichessSpeed === sp ? `${theme.accentHex}22` : 'var(--gm-card-2)',
                      borderColor: lichessSpeed === sp ? theme.accentHex : 'var(--gm-border)',
                      color: lichessSpeed === sp ? theme.accentHex : 'var(--gm-text-2)'
                    }}
                  >
                    {sp === 'all' ? 'All Speeds' : sp === 'blitz' ? 'Blitz' : 'Rapid+'}
                  </button>
                ))}
                {(['club', 'strong', 'master'] as const).map(rt => (
                  <button
                    key={rt}
                    type="button"
                    aria-pressed={lichessRating === rt}
                    onClick={() => setLichessRating(rt)}
                    className="min-h-[34px] px-2.5 rounded-lg border font-mono font-bold text-[11px] shrink-0 whitespace-nowrap cursor-pointer"
                    style={{
                      backgroundColor: lichessRating === rt ? `${theme.accentHex}22` : 'var(--gm-card-2)',
                      borderColor: lichessRating === rt ? theme.accentHex : 'var(--gm-border)',
                      color: lichessRating === rt ? theme.accentHex : 'var(--gm-text-2)'
                    }}
                  >
                    {rt === 'club' ? '1400+' : rt === 'strong' ? '1800+' : '2200+'}
                  </button>
                ))}
              </HorizontalScrollRow>
            )}

            {explorerFallbackNote && (
              <div className="text-[11px]" style={{ color: 'var(--gm-muted)' }}>
                Offline — showing local opening book.
              </div>
            )}

            {explorerSource === 'my_games' ? (
              !personalExplorer || personalExplorer.moves.length === 0 ? (
                <div className="py-3 space-y-2" style={{ color: 'var(--gm-muted)' }}>
                  <div>No saved standard games have reached this position yet.</div>
                  <button
                    type="button"
                    onClick={() => setExplorerSource('book')}
                    className="px-2.5 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer"
                    style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)', color: theme.accentHex }}
                  >
                    Switch to Book
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--gm-muted)' }}>
                    {personalExplorer.totalGames} {personalExplorer.totalGames === 1 ? 'game' : 'games'} · W {personalExplorer.wins} / D {personalExplorer.draws} / L {personalExplorer.losses}
                  </div>
                  {personalExplorer.moves.map(stat => (
                    <button
                      key={stat.san}
                      type="button"
                      onClick={() => {
                        try {
                          const m = new Chess(fen).move(stat.san);
                          if (m) applyMove({ from: m.from, to: m.to, promotion: m.promotion });
                        } catch {
                          /* ignore */
                        }
                      }}
                      className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 rounded-xl border text-left cursor-pointer"
                      style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-2">
                        <span className="font-mono font-bold text-sm">{stat.san}</span>
                        <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--gm-muted)' }}>
                          {stat.totalGames}g{stat.averageOpponentElo ? ` · ${stat.averageOpponentElo}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[10px] tabular-nums" style={{ color: 'var(--gm-text-2)' }}>
                          {stat.winPct}/{stat.drawPct}/{stat.lossPct}%
                        </span>
                        <div className="w-16 h-2.5 rounded-sm overflow-hidden flex border" style={{ borderColor: 'var(--gm-border)' }}>
                          <div style={{ width: `${stat.winPct}%`, backgroundColor: '#10b981' }} />
                          <div style={{ width: `${stat.drawPct}%`, backgroundColor: '#64748b' }} />
                          <div style={{ width: `${stat.lossPct}%`, backgroundColor: '#f43f5e' }} />
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : explorerSync.showSkeleton && openingContinuations.length === 0 ? (
              <ListItemSkeleton count={4} compact label="Loading opening explorer moves" />
            ) : openingContinuations.length === 0 ? (
              <div className="py-4" style={{ color: 'var(--gm-muted)' }}>
                Out of book lines — check Engine Lines.
              </div>
            ) : (
              <SyncRegion isBusy={explorerSync.isBusy} liveMessage={explorerSync.ariaLiveMessage} className="space-y-1.5">
                <InlineRefreshHairline active={explorerSync.showInlineRefresh} reserveSpace={false} label="Refreshing opening moves" />
                {openingContinuations.map(cont => (
                  <button
                    key={cont.san}
                    type="button"
                    onClick={() => {
                      try {
                        const m = new Chess(fen).move(cont.san);
                        if (m) applyMove({ from: m.from, to: m.to, promotion: m.promotion });
                      } catch {
                        /* ignore */
                      }
                    }}
                    className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3 rounded-xl border text-left"
                    style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
                  >
                    <div className="min-w-0 flex-1 flex items-center gap-2">
                      <span className="font-mono font-bold text-sm">{cont.san}</span>
                      <span className="text-[11px] truncate" style={{ color: 'var(--gm-muted)' }}>
                        {cont.openingName || (cont.averageRating ? `Avg ${cont.averageRating}` : 'Continuation')}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums shrink-0" style={{ color: 'var(--gm-text-2)' }}>
                      {cont.hasRealWinStats
                        ? `${cont.whitePct}/${cont.drawPct}/${cont.blackPct}`
                        : `${cont.sampleGames} ECO ${cont.sampleGames === 1 ? 'line' : 'lines'}`}
                    </span>
                  </button>
                ))}
              </SyncRegion>
            )}

            {currentSanHistory.length >= 2 && (
              <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--gm-border)' }}>
                <div className="flex items-center gap-2">
                  <span style={{ color: 'var(--gm-muted)' }}>Drill as:</span>
                  {(['w', 'b'] as const).map(side => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setSaveSide(side)}
                      className="min-h-[34px] px-3 rounded-lg border font-bold"
                      style={{
                        backgroundColor: saveSide === side ? `${theme.accentHex}22` : 'var(--gm-card-2)',
                        borderColor: saveSide === side ? theme.accentHex : 'var(--gm-border)',
                        color: saveSide === side ? theme.accentHex : 'var(--gm-text-2)'
                      }}
                    >
                      {side === 'w' ? 'White' : 'Black'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleSaveLineToRepertoire}
                  className="w-full min-h-[42px] rounded-xl font-bold flex items-center justify-center gap-2"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <BookmarkPlus className="w-4 h-4" />
                  <span>Save Line to Repertoire</span>
                </button>
                {saveFeedback && <div className="text-[11px] font-semibold text-emerald-400">{saveFeedback}</div>}
              </div>
            )}
          </div>
        </MobileBottomSheet>

        {/* Full Moves & Branches Sheet */}
        <MobileBottomSheet
          open={analysisSheet === 'moves'}
          onClose={() => setAnalysisSheet('none')}
          title={`Moves (${moves.length} ply${variationCount > 0 ? ` · ${variationCount} branch${variationCount > 1 ? 'es' : ''}` : ''})`}
        >
          <div className="space-y-2 font-mono text-xs">
            {nextBranchChoices.length > 1 && (
              <div className="p-2.5 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}>
                <div className="text-[10px] font-sans font-bold uppercase tracking-wider flex items-center gap-1" style={{ color: 'var(--gm-muted)' }}>
                  <GitBranch className="w-3 h-3" />
                  Next move branches
                </div>
                <HorizontalScrollRow ariaLabel="Next move branches" fadeColor="var(--gm-card-2)">
                  {nextBranchChoices.map((branchNode, idx) => (
                    <button
                      key={branchNode.id}
                      type="button"
                      onClick={() => {
                        stepToNode(branchNode.id);
                        setAnalysisSheet('none');
                      }}
                      className="min-h-[32px] px-2.5 rounded-lg border font-bold text-xs flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: idx === 0 ? `${theme.accentHex}22` : 'var(--gm-card)',
                        borderColor: idx === 0 ? theme.accentHex : 'var(--gm-border)',
                        color: idx === 0 ? theme.accentHex : 'var(--gm-text)'
                      }}
                    >
                      <span>{branchNode.san}</span>
                      {idx === 0 && <span className="text-[9px] font-sans uppercase opacity-75">Main</span>}
                    </button>
                  ))}
                </HorizontalScrollRow>
              </div>
            )}

            {rows.length === 0 ? (
              <div className="py-4" style={{ color: 'var(--gm-muted)' }}>No moves played yet.</div>
            ) : (
              rows.map(r => (
                <div key={`${r.num}-${r.white?.ply ?? r.black?.ply}`} className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-1">
                  <span style={{ color: 'var(--gm-muted)' }}>{r.num}.</span>
                  {r.white ? (
                    <div className="flex items-center gap-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          stepToNode(r.white!.nodeId);
                          setAnalysisSheet('none');
                        }}
                        className="min-h-[38px] flex-1 text-left px-2.5 rounded-lg font-bold truncate"
                        style={
                          variationTree.currentNodeId === r.white.nodeId
                            ? { backgroundColor: `${theme.accentHex}25`, color: theme.accentHex }
                            : { backgroundColor: 'var(--gm-card-2)' }
                        }
                      >
                        {r.white.san}
                      </button>
                      {r.white.altIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => stepToNode(r.white!.altIds[0])}
                          className="min-h-[38px] px-2 rounded-lg border text-[10px]"
                          style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}
                        >
                          +{r.white.altIds.length}
                        </button>
                      )}
                    </div>
                  ) : (
                    <span />
                  )}
                  {r.black ? (
                    <div className="flex items-center gap-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          stepToNode(r.black!.nodeId);
                          setAnalysisSheet('none');
                        }}
                        className="min-h-[38px] flex-1 text-left px-2.5 rounded-lg font-bold truncate"
                        style={
                          variationTree.currentNodeId === r.black.nodeId
                            ? { backgroundColor: `${theme.accentHex}25`, color: theme.accentHex }
                            : { backgroundColor: 'var(--gm-card-2)' }
                        }
                      >
                        {r.black.san}
                      </button>
                      {r.black.altIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => stepToNode(r.black!.altIds[0])}
                          className="min-h-[38px] px-2 rounded-lg border text-[10px]"
                          style={{ backgroundColor: 'var(--gm-card)', borderColor: 'var(--gm-border)' }}
                        >
                          +{r.black.altIds.length}
                        </button>
                      )}
                    </div>
                  ) : (
                    <span />
                  )}
                </div>
              ))
            )}
          </div>
        </MobileBottomSheet>

        {/* Tools & Position Setup Sheet */}
        <MobileBottomSheet
          open={analysisSheet === 'tools'}
          onClose={() => setAnalysisSheet('none')}
          title="Analysis Tools & Position"
        >
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--gm-muted)' }}>
                Chess Variant &amp; Rules
              </div>
              <select
                value={variant}
                onChange={e => handleSelectVariant(e.target.value as VariantId)}
                aria-label="Analysis variant"
                className="w-full min-h-[42px] px-3 rounded-xl border text-xs font-bold"
                style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)', color: 'var(--gm-text)' }}
              >
                {CHESS_VARIANTS.map(v => (
                  <option key={v.id} value={v.id} style={{ backgroundColor: theme.cardHex }}>
                    {v.name} ({v.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsFlipped(f => !f);
                  setAnalysisSheet('none');
                }}
                className="min-h-[44px] rounded-xl border font-bold flex items-center justify-center gap-2"
                style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
              >
                <ArrowUpDown className="w-4 h-4" />
                <span>Flip Board</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  resetCurrentVariant();
                  setAnalysisSheet('none');
                }}
                className="min-h-[44px] rounded-xl border font-bold flex items-center justify-center gap-2"
                style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset Board</span>
              </button>
              {(['fen', 'pgn'] as const).map(kind => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => copy(kind)}
                  className="min-h-[44px] rounded-xl border font-bold flex items-center justify-center gap-2"
                  style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
                >
                  {copied === kind ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>Copy {kind.toUpperCase()}</span>
                </button>
              ))}
              <button
                type="button"
                aria-pressed={tapAnnotationTool !== 'off'}
                onClick={() => {
                  setTapAnnotationTool(t => (t === 'off' ? 'arrow' : 'off'));
                  setAnalysisSheet('none');
                }}
                className="col-span-2 min-h-[44px] rounded-xl border font-bold flex items-center justify-center gap-2"
                style={{
                  backgroundColor: tapAnnotationTool !== 'off' ? `${theme.accentHex}22` : 'var(--gm-card-2)',
                  borderColor: tapAnnotationTool !== 'off' ? theme.accentHex : 'var(--gm-border)',
                  color: tapAnnotationTool !== 'off' ? theme.accentHex : 'var(--gm-text)'
                }}
              >
                <Pencil className="w-4 h-4" />
                <span>{tapAnnotationTool !== 'off' ? 'Hide Tap Arrows & Marks' : 'Draw Arrows & Marks'}</span>
              </button>
            </div>



            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--gm-muted)' }}>
                Load Preset Position
              </div>
              <HorizontalScrollRow ariaLabel="Preset positions" fadeColor="var(--gm-card)">
                {PRESETS.map(p => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      loadPosition(p.fen);
                      setAnalysisSheet('none');
                    }}
                    className="min-h-[38px] px-3 rounded-xl border font-bold shrink-0 whitespace-nowrap cursor-pointer"
                    style={{ backgroundColor: 'var(--gm-card-2)', borderColor: 'var(--gm-border)' }}
                  >
                    {p.label}
                  </button>
                ))}
              </HorizontalScrollRow>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--gm-muted)' }}>
                Import FEN or PGN
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={importText}
                  onChange={e => setImportText(e.target.value)}
                  placeholder="Paste FEN or PGN…"
                  className="flex-1 min-h-[42px] px-3 rounded-xl border font-mono text-xs"
                  style={{ backgroundColor: 'var(--gm-card-2)', borderColor: importError ? '#f43f5e' : 'var(--gm-border)' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    handleImport();
                  }}
                  className="min-h-[42px] px-4 rounded-xl font-bold"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  Load
                </button>
              </div>
              {importError && <div className="text-rose-400 font-semibold">{importError}</div>}
            </div>
          </div>
        </MobileBottomSheet>
      </div>
    );
  }

  return (
    <div ref={viewRef} className="gm-stage flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-stretch md:overflow-hidden">
      {/* Board + eval */}
      <div className="md:col-span-7 min-h-0 flex flex-col items-center md:justify-center gap-2 md:overflow-hidden">
        {isTabletViewport && (
          <div className="w-full" style={{ maxWidth: plateMaxWidth }}>
            <HorizontalMoveTicker
              moves={analysisTickerMoves}
              activePlyIndex={cursor - 1}
              onSelectPly={idx => setCursor(idx + 1)}
              onPrev={() => setCursor(c => Math.max(0, c - 1))}
              onNext={() => setCursor(c => Math.min(moves.length, c + 1))}
              canPrev={cursor > 0}
              canNext={cursor < moves.length}
              emptyLabel="Play moves on the board to analyze"
            />
          </div>
        )}
        {(() => {
          const isWhiteTurn = activeTurn === 'w';
          return (
            <div
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2 min-h-[44px] rounded-xl border text-xs font-semibold"
              style={{
                maxWidth: plateMaxWidth,
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0 border"
                  style={{
                    backgroundColor: isWhiteTurn ? '#f0f0ef' : '#262421',
                    borderColor: theme.cardBorderHex,
                    color: isWhiteTurn ? '#161512' : '#f0f0ef'
                  }}
                  aria-hidden="true"
                >
                  {isWhiteTurn ? '♔' : '♚'}
                </span>
                <span className="truncate font-bold text-[13px]">
                  {overText ?? `${isWhiteTurn ? 'White' : 'Black'} to move`}
                  {opening ? (
                    <span
                      className="font-normal text-xs"
                      style={{ color: theme.textSecondary }}
                    >
                      {' '}· {opening.eco} {opening.name}
                    </span>
                  ) : variant !== 'standard' ? (
                    <span
                      className="font-normal text-xs"
                      style={{ color: theme.textSecondary }}
                    >
                      {' '}· {activeVariantLabel}
                    </span>
                  ) : null}
                </span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={variant}
                  onChange={e => handleSelectVariant(e.target.value as VariantId)}
                  aria-label="Analysis variant selector"
                  className="px-2 py-1 rounded-md border text-[11px] font-bold max-w-[140px]"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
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
                <span
                  className="px-2.5 py-1 rounded-md font-mono font-bold tabular-nums shrink-0 border"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.accentHex
                  }}
                >
                  {evalDisplayText}
                </span>
              </div>
            </div>
          );
        })()}
        <div className="flex items-center justify-center gap-3 w-full">
          {!isPhoneViewport && !isTabletViewport && (
            <EvalBar scoreCp={evalCp} isFlipped={isFlipped} isEvaluating={isAnalyzing} engineDepth={evalDepth} gameOverResult={evalGameOverResult} />
          )}
          {renderAnalysisBoard(
            false,
            isTabletViewport
              ? computeLockedBoardOffsetPx('tablet', viewportHeight, {
                  tabletLandscape: isTabletLandscape,
                  hasNoPlating: hideBoardPlating
                })
              : isPhoneViewport
              ? computeLockedBoardOffsetPx('phone', viewportHeight, {
                  hasEvalBar: true,
                  hasSecondaryBanner: true,
                  hasNoPlating: hideBoardPlating
                })
              : desktopAnalysisOffset
          )}
        </div>
        {variant === 'crazyhouse' && !isCustomMode && !overText && (
          <div
            className="w-full rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              maxWidth: plateMaxWidth,
              backgroundColor: theme.cardHex,
              borderColor: selectedDropPiece ? theme.accentHex : theme.cardBorderHex
            }}
          >
            <span className="font-bold text-[11px] uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
              {selectedDropPiece
                ? `Click an empty square to drop ${selectedDropPiece.toUpperCase()}`
                : 'Crazyhouse Pocket'}
            </span>
            <HorizontalScrollRow ariaLabel="Pocket drop pieces" activeKey={selectedDropPiece} fadeColor={theme.cardHex}>
              {(['q', 'r', 'b', 'n', 'p'] as const).map(pt => {
                const turnColor = board.turn();
                const count = pockets[turnColor].filter(p => p === pt).length;
                if (count === 0) return null;
                const isSel = selectedDropPiece === pt;
                return (
                  <button
                    key={pt}
                    type="button"
                    aria-pressed={isSel}
                    onClick={() => setSelectedDropPiece(isSel ? null : pt)}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg border font-mono text-[11px] font-bold shrink-0 whitespace-nowrap cursor-pointer"
                    style={{
                      backgroundColor: isSel ? `${theme.accentHex}25` : theme.cardSecondaryHex,
                      borderColor: isSel ? theme.accentHex : theme.cardBorderHex
                    }}
                  >
                    <span className="w-4 h-4">
                      <ChessPieceIcon type={pt} color={turnColor} set={settings.pieceSet} />
                    </span>
                    <span>×{count}</span>
                  </button>
                );
              })}
              {pockets[board.turn()].length === 0 && (
                <span className="text-[11px] shrink-0 whitespace-nowrap" style={{ color: theme.textMutedHex }}>
                  Empty
                </span>
              )}
            </HorizontalScrollRow>
          </div>
        )}
        <div className="w-full flex gap-2" style={{ maxWidth: plateMaxWidth }}>
          {navButton('First move', <SkipBack className="w-4 h-4" />, () => setCursor(0), cursor === 0)}
          {navButton('Previous move (←)', <ChevronLeft className="w-4 h-4" />, () => setCursor(c => Math.max(0, c - 1)), cursor === 0)}
          {navButton('Next move (→)', <ChevronRight className="w-4 h-4" />, () => setCursor(c => Math.min(moves.length, c + 1)), cursor >= moves.length)}
          {navButton('Last move', <SkipForward className="w-4 h-4" />, () => setCursor(moves.length), cursor >= moves.length)}
          {navButton('Flip board', <ArrowUpDown className="w-4 h-4" />, () => setIsFlipped(f => !f), false)}
          <button
            type="button"
            aria-label="Toggle board annotation tools"
            aria-pressed={tapAnnotationTool !== 'off'}
            title="Draw arrows and square highlights (Shift=Green, Alt=Red, Ctrl=Blue)"
            onClick={() => setTapAnnotationTool(t => (t === 'off' ? 'arrow' : 'off'))}
            className="gm-3d-btn-surface flex items-center justify-center px-3 py-2 rounded-lg border transition hover:opacity-80"
            style={{
              backgroundColor: tapAnnotationTool !== 'off' ? `${theme.accentHex}22` : undefined,
              borderColor: tapAnnotationTool !== 'off' ? theme.accentHex : theme.cardBorderHex,
              color: tapAnnotationTool !== 'off' ? theme.accentHex : theme.textPrimary
            }}
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>

      </div>

      {/* Panel */}
      <div className="md:col-span-5 min-h-0 flex flex-col gap-4 md:overflow-y-auto md:pr-1">
        {/* Tablet Horizontal Eval Bar (above move history) */}
        {isTabletViewport && (
          <div className="w-full px-1 shrink-0">
            <EvalBar scoreCp={evalCp} isFlipped={isFlipped} isEvaluating={isAnalyzing} engineDepth={evalDepth} gameOverResult={evalGameOverResult} horizontal />
          </div>
        )}
        {/* Engine lines */}
        <div data-gm-enter className="gm-panel rounded-xl p-4 flex flex-col gap-2.5" style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: theme.textSecondary }}>
              <Cpu className="w-4 h-4" style={{ color: theme.accentHex }} />
              Engine lines
              {telemetryLabel && (
                <span className="font-mono text-[10px] font-semibold normal-case tracking-normal ml-1 tabular-nums" style={{ color: theme.textMutedHex }}>
                  · {telemetryLabel}
                </span>
              )}
            </span>
            <span className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowSettings(s => !s)}
                aria-expanded={showSettings}
                aria-label="Engine settings"
                title="Engine settings"
                className="gm-3d-btn-surface gm-3d-compact p-1 rounded-md transition hover:opacity-80"
                style={{ color: showSettings ? theme.accentHex : theme.textMutedHex }}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </span>
          </div>
          <InlineRefreshHairline active={isAnalyzing} reserveSpace label="Analyzing position" />

          {showSettings && (
            <div
              className="flex flex-col gap-2 rounded-lg p-2.5 border text-[11px]"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              <label className="flex items-center justify-between gap-2" style={{ color: theme.textSecondary }}>
                <span className="font-semibold">Engine</span>
                <select
                  value={analysisSettings.preferredEngine}
                  onChange={e => setAnalysisSettings(s => ({ ...s, preferredEngine: e.target.value as PreferredEngineId }))}
                  aria-label="Engine backend"
                  className="px-2 py-1 rounded-md border text-[11px] font-semibold"
                  style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                >
                  <option value="auto">Auto (Best WASM)</option>
                  <option value="stockfish">Stockfish 19 NNUE</option>
                  <option value="fairy">Fairy-Stockfish</option>
                  <option value="builtin">Built-in Engine</option>
                </select>
              </label>
              <label className="flex items-center justify-between gap-2" style={{ color: theme.textSecondary }}>
                <span className="font-semibold">Engine lines</span>
                <select
                  value={analysisSettings.lineCount}
                  onChange={e => setAnalysisSettings(s => ({ ...s, lineCount: clampAnalysisMultiPv(Number(e.target.value)) }))}
                  aria-label="Number of engine lines"
                  className="px-2 py-1 rounded-md border text-[11px] font-mono"
                  style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                >
                  {[1, 2, 3, 4, 5].map(n => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center justify-between gap-2" style={{ color: theme.textSecondary }}>
                <span className="font-semibold">Think time</span>
                <select
                  value={analysisSettings.thinkMs}
                  onChange={e => setAnalysisSettings(s => ({ ...s, thinkMs: Number(e.target.value) }))}
                  aria-label="Engine think time"
                  className="px-2 py-1 rounded-md border text-[11px] font-mono"
                  style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                >
                  <option value={400}>0.4s</option>
                  <option value={900}>0.9s</option>
                  <option value={2000}>2.0s</option>
                  <option value={4000}>4.0s</option>
                </select>
              </label>
              <div className="flex items-center justify-between gap-2" style={{ color: theme.textSecondary }}>
                <span className="font-semibold">Show threats</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={analysisSettings.showThreats}
                  aria-label="Show threats"
                  onClick={() => setAnalysisSettings(s => ({ ...s, showThreats: !s.showThreats }))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-bold"
                  style={
                    analysisSettings.showThreats
                      ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                      : { backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex, color: theme.textSecondary }
                  }
                >
                  {analysisSettings.showThreats ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {analysisSettings.showThreats ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          )}

          {overText ? (
            <div className="text-xs py-3" style={{ color: theme.textSecondary }}>
              {overText}.
            </div>
          ) : lines.length === 0 ? (
            engineSync.showSkeleton ? (
              <ListItemSkeleton count={analysisSettings.lineCount || 3} compact label="Analyzing engine lines" />
            ) : engineError ? (
              <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 space-y-1.5">
                <div className="text-[11px] font-semibold text-rose-500">{engineError}</div>
                <button
                  type="button"
                  onClick={() => {
                    resetEngineWorkers();
                    setEngineError(null);
                    setEngineRetryTick(n => n + 1);
                  }}
                  className="px-2.5 py-1 rounded-md border border-rose-500/40 text-[11px] font-bold text-rose-500 cursor-pointer"
                >
                  Retry Engine
                </button>
              </div>
            ) : (
              <div className="text-xs py-2" style={{ color: theme.textMutedHex }}>
                {isAnalyzing ? 'Starting analysis…' : 'Engine paused — resume analysis to compute candidate lines.'}
              </div>
            )
          ) : (
            <SyncRegion isBusy={engineSync.isBusy} liveMessage={engineSync.ariaLiveMessage} label="Candidate lines" className="flex flex-col gap-2">
              {lines.map((line, idx) => {
                const active = idx === selectedLine;
                return (
                  <button
                    key={`${line.san}-${idx}`}
                    type="button"
                    onClick={() => setSelectedLine(idx)}
                    className="text-left rounded-lg px-3 py-2 border transition"
                    style={{
                      backgroundColor: active ? `${theme.accentHex}14` : theme.cardSecondaryHex,
                      borderColor: active ? `${theme.accentHex}66` : theme.cardBorderHex,
                      opacity: isAnalyzing ? 0.72 : 1
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className={`${TABULAR_NUM_CLASSES} text-[10px] font-bold`} style={{ color: theme.textMutedHex }}>
                          #{idx + 1}
                        </span>
                        <span className="font-bold text-sm" style={{ color: theme.textPrimary }}>
                          {line.san}
                        </span>
                        <span className="font-mono text-[11px] truncate" style={{ color: theme.textMutedHex }}>
                          {line.pvSan.slice(1).join(' ')}
                        </span>
                      </span>
                      <span className={`${TABULAR_NUM_CLASSES} text-xs font-bold shrink-0`} style={{ color: theme.accentHex }}>
                        {line.formattedEval}
                      </span>
                    </div>
                    {active && line.reasons[0] && (
                      <div className="text-[11px] mt-1" style={{ color: theme.textSecondary }}>
                        {line.reasons[0]}
                      </div>
                    )}
                  </button>
                );
              })}
            </SyncRegion>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!activeLine || isAnalyzing}
              onClick={() => activeLine && playEngineLine(activeLine)}
              className="gm-3d-btn flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition hover:opacity-90 disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              <span className="gm-icon3d gm-icon-pulse">
                <Zap className="w-3.5 h-3.5" />
              </span>
              Play {activeLine ? activeLine.san : 'engine move'}
            </button>
            {onPlayFromFen && !isCustomMode && (
              <button
                type="button"
                onClick={() => onPlayFromFen(fen)}
                className="gm-3d-btn-surface inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-xs font-bold transition hover:opacity-85 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              >
                <span className="gm-icon3d">
                  <Swords className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
                </span>
                <span>Play vs Engine</span>
              </button>
            )}
          </div>
        </div>

        {/* Lichess-style Opening Explorer */}
        {startFen === START_FEN && variant === 'standard' && !isCustomMode && (
          <div className="gm-panel rounded-xl p-4 flex flex-col gap-2.5" style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: theme.textSecondary }}>
                <BookOpen className="w-4 h-4" style={{ color: theme.accentHex }} />
                Opening Explorer
                {opening && (
                  <span className="font-mono text-[11px] font-bold ml-1" style={{ color: theme.accentHex }}>
                    · {opening.eco}
                  </span>
                )}
              </span>

              <HorizontalScrollRow ariaLabel="Opening explorer sources" activeKey={explorerSource} fadeColor={theme.cardHex}>
                {([
                  { id: 'book', label: 'Book' },
                  { id: 'masters', label: 'Masters' },
                  { id: 'lichess', label: 'Lichess' },
                  { id: 'my_games', label: 'My Games' }
                ] as const).map(src => (
                  <button
                    key={src.id}
                    type="button"
                    aria-pressed={explorerSource === src.id}
                    onClick={() => setExplorerSource(src.id)}
                    className="px-2 py-1 rounded-md text-[10px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 border"
                    style={
                      explorerSource === src.id
                        ? { backgroundColor: theme.accentHex, borderColor: theme.accentHex, color: theme.accentTextHex }
                        : { backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textSecondary }
                    }
                  >
                    {src.label}
                  </button>
                ))}
              </HorizontalScrollRow>
            </div>

            {explorerSource === 'lichess' && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                <div className="flex items-center gap-1">
                  {([
                    { id: 'all', label: 'All Speeds' },
                    { id: 'blitz', label: 'Blitz' },
                    { id: 'rapid', label: 'Rapid+' }
                  ] as const).map(sp => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => setLichessSpeed(sp.id)}
                      className="px-2 py-0.5 rounded border font-bold whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: lichessSpeed === sp.id ? `${theme.accentHex}22` : theme.cardSecondaryHex,
                        borderColor: lichessSpeed === sp.id ? theme.accentHex : theme.cardBorderHex,
                        color: lichessSpeed === sp.id ? theme.accentHex : theme.textSecondary
                      }}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  {([
                    { id: 'club', label: '1400–1800' },
                    { id: 'strong', label: '1800–2200' },
                    { id: 'master', label: '2200+' }
                  ] as const).map(rt => (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => setLichessRating(rt.id)}
                      className="px-2 py-0.5 rounded border font-mono font-bold whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: lichessRating === rt.id ? `${theme.accentHex}22` : theme.cardSecondaryHex,
                        borderColor: lichessRating === rt.id ? theme.accentHex : theme.cardBorderHex,
                        color: lichessRating === rt.id ? theme.accentHex : theme.textSecondary
                      }}
                    >
                      {rt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {explorerFallbackNote && (
              <div className="text-[11px]" style={{ color: theme.textMutedHex }}>
                Live Lichess database unavailable offline — showing local opening book.
              </div>
            )}

            {explorerSource === 'my_games' ? (
              !personalExplorer || personalExplorer.moves.length === 0 ? (
                <div className="flex flex-col gap-2 py-1.5 text-xs" style={{ color: theme.textMutedHex }}>
                  <span>No saved standard games have reached this exact position yet.</span>
                  <button
                    type="button"
                    onClick={() => setExplorerSource('book')}
                    className="self-start px-2.5 py-1 rounded-md border font-bold text-[11px] cursor-pointer"
                    style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.accentHex }}
                  >
                    Back to Book
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto">
                  <div className="flex items-center justify-between text-[10px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                    <span>
                      {personalExplorer.totalGames} {personalExplorer.totalGames === 1 ? 'game' : 'games'} here
                    </span>
                    <span>
                      W {personalExplorer.wins} · D {personalExplorer.draws} · L {personalExplorer.losses}
                    </span>
                  </div>
                  {personalExplorer.moves.map(stat => (
                    <button
                      key={stat.san}
                      type="button"
                      onClick={() => {
                        try {
                          const m = new Chess(fen).move(stat.san);
                          if (m) applyMove({ from: m.from, to: m.to, promotion: m.promotion });
                        } catch {
                          /* ignore */
                        }
                      }}
                      className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg border text-left transition hover:opacity-90 cursor-pointer"
                      style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-2">
                        <span className="font-mono font-bold text-xs shrink-0" style={{ color: theme.textPrimary }}>
                          {stat.san}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums truncate" style={{ color: theme.textMutedHex }}>
                          {stat.totalGames}g{stat.averageOpponentElo ? ` · Avg ${stat.averageOpponentElo}` : ''}{stat.lastPlayedDate ? ` · ${stat.lastPlayedDate}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[10px] tabular-nums hidden sm:inline" style={{ color: theme.textSecondary }}>
                          {stat.winPct}/{stat.drawPct}/{stat.lossPct}%
                        </span>
                        <div
                          className="w-20 h-2.5 rounded-sm overflow-hidden flex border"
                          style={{ borderColor: theme.cardBorderHex }}
                          title={`Your Win ${stat.winPct}% · Draw ${stat.drawPct}% · Loss ${stat.lossPct}%`}
                        >
                          <div style={{ width: `${stat.winPct}%`, backgroundColor: '#10b981' }} />
                          <div style={{ width: `${stat.drawPct}%`, backgroundColor: '#64748b' }} />
                          <div style={{ width: `${stat.lossPct}%`, backgroundColor: '#f43f5e' }} />
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : explorerSync.showSkeleton && openingContinuations.length === 0 ? (
              <ListItemSkeleton count={4} compact label={`Loading ${explorerSource === 'masters' ? 'Masters' : 'Lichess'} continuations`} />
            ) : openingContinuations.length === 0 ? (
              <div className="text-xs py-1.5" style={{ color: theme.textMutedHex }}>
                Out of book lines — rely on Stockfish candidate lines above.
              </div>
            ) : (
              <SyncRegion isBusy={explorerSync.isBusy} liveMessage={explorerSync.ariaLiveMessage} className="flex flex-col gap-1.5 max-h-56 overflow-y-auto">
                <InlineRefreshHairline active={explorerSync.showInlineRefresh} reserveSpace={false} label="Updating explorer continuations" />
                {openingContinuations.map(cont => (
                  <button
                    key={cont.san}
                    type="button"
                    onClick={() => {
                      try {
                        const m = new Chess(fen).move(cont.san);
                        if (m) applyMove({ from: m.from, to: m.to, promotion: m.promotion });
                      } catch {
                        /* ignore */
                      }
                    }}
                    className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg border text-left transition hover:opacity-90 cursor-pointer"
                    style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs shrink-0" style={{ color: theme.textPrimary }}>
                          {cont.san}
                        </span>
                        <span className="text-[11px] truncate" style={{ color: theme.textMutedHex }}>
                          {cont.openingName || (cont.averageRating ? `Avg ${cont.averageRating}` : 'Continuation')}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {cont.hasRealWinStats ? (
                        <>
                          <span className="font-mono text-[10px] tabular-nums hidden sm:inline" style={{ color: theme.textSecondary }}>
                            {cont.whitePct}/{cont.drawPct}/{cont.blackPct}
                          </span>
                          <span className="font-mono text-[10px] tabular-nums" style={{ color: theme.textMutedHex }}>
                            {cont.sampleGames >= 1000 ? `${(cont.sampleGames / 1000).toFixed(1)}k` : cont.sampleGames}
                          </span>
                          <div
                            className="w-20 h-2.5 rounded-sm overflow-hidden flex text-[8px] font-bold border"
                            style={{ borderColor: theme.cardBorderHex }}
                            title={`White ${cont.whitePct}% · Draw ${cont.drawPct}% · Black ${cont.blackPct}%`}
                          >
                            <div style={{ width: `${cont.whitePct}%`, backgroundColor: '#f8fafc' }} />
                            <div style={{ width: `${cont.drawPct}%`, backgroundColor: '#64748b' }} />
                            <div style={{ width: `${cont.blackPct}%`, backgroundColor: '#0f172a' }} />
                          </div>
                        </>
                      ) : (
                        <span className="font-mono text-[10px] tabular-nums" style={{ color: theme.textMutedHex }}>
                          {cont.sampleGames} ECO {cont.sampleGames === 1 ? 'line' : 'lines'}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </SyncRegion>
            )}

            {currentSanHistory.length >= 2 && (
              <div
                className="pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
                style={{ borderColor: theme.cardBorderHex }}
              >
                <div className="flex items-center gap-1">
                  <span style={{ color: theme.textMutedHex }}>Drill as:</span>
                  {(['w', 'b'] as const).map(side => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setSaveSide(side)}
                      className="px-2 py-0.5 rounded border font-bold cursor-pointer"
                      style={{
                        backgroundColor: saveSide === side ? `${theme.accentHex}22` : theme.cardSecondaryHex,
                        borderColor: saveSide === side ? theme.accentHex : theme.cardBorderHex,
                        color: saveSide === side ? theme.accentHex : theme.textSecondary
                      }}
                    >
                      {side === 'w' ? 'White' : 'Black'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleSaveLineToRepertoire}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold transition hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Save Line to Repertoire</span>
                </button>
                {saveFeedback && (
                  <div className="w-full text-[11px] font-semibold text-emerald-400">
                    {saveFeedback}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Moves & Variations */}
        <div className="gm-panel rounded-xl p-4 flex flex-col gap-2" style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: theme.textSecondary }}>
              <span>Moves ({moves.length})</span>
              {variationCount > 0 && (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px]"
                  style={{
                    backgroundColor: `${theme.accentHex}18`,
                    color: theme.accentHex
                  }}
                >
                  <GitBranch className="w-3 h-3" />
                  {variationCount}
                </span>
              )}
            </span>
            <div className="flex items-center gap-1">
              {(['fen', 'pgn'] as const).map(kind => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => copy(kind)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold transition hover:opacity-80"
                  style={{ color: theme.textSecondary }}
                >
                  {copied === kind ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {kind.toUpperCase()}
                </button>
              ))}
              <button
                type="button"
                onClick={resetCurrentVariant}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold transition hover:opacity-80"
                style={{ color: theme.textSecondary }}
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
          </div>

          {nextBranchChoices.length > 1 && (
            <div
              className="rounded-lg border p-2 flex flex-wrap items-center gap-1.5 text-[11px]"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              <span className="font-semibold flex items-center gap-1" style={{ color: theme.textMutedHex }}>
                <GitBranch className="w-3 h-3" style={{ color: theme.accentHex }} />
                Branches:
              </span>
              {nextBranchChoices.map((bn, idx) => (
                <div key={bn.id} className="inline-flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => stepToNode(bn.id)}
                    className="px-2 py-0.5 rounded border font-mono font-bold transition hover:opacity-90"
                    style={{
                      backgroundColor: idx === 0 ? `${theme.accentHex}22` : theme.cardHex,
                      borderColor: idx === 0 ? theme.accentHex : theme.cardBorderHex,
                      color: idx === 0 ? theme.accentHex : theme.textPrimary
                    }}
                  >
                    {bn.san}
                  </button>
                  {idx > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => promoteVariationNode(bn.id)}
                        title="Promote variation to mainline"
                        aria-label={`Promote ${bn.san} to mainline`}
                        className="p-0.5 rounded hover:opacity-80"
                        style={{ color: theme.textSecondary }}
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteVariationNode(bn.id)}
                        title="Delete variation"
                        aria-label={`Delete ${bn.san} variation`}
                        className="p-0.5 rounded hover:text-rose-400"
                        style={{ color: theme.textMutedHex }}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="max-h-40 overflow-y-auto font-mono text-xs flex flex-col gap-0.5">
            {rows.length === 0 ? (
              <span className="py-2" style={{ color: theme.textMutedHex }}>
                Move pieces for either side to explore or branch lines.
              </span>
            ) : (
              rows.map(r => (
                <div key={`${r.num}-${r.white?.ply ?? r.black?.ply}`} className="grid grid-cols-[2.5rem_1fr_1fr] items-center">
                  <span style={{ color: theme.textMutedHex }}>{r.num}.</span>
                  {moveButton(r.white)}
                  {moveButton(r.black)}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Load */}
        <div className="gm-panel rounded-xl p-4 flex flex-col gap-2" style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}>
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider" style={{ color: theme.textSecondary }}>
            <FolderInput className="w-4 h-4" style={{ color: theme.accentHex }} />
            Set up a position
          </span>
          <HorizontalScrollRow ariaLabel="Position presets" fadeColor={theme.cardHex}>
            {PRESETS.map(p => (
              <button
                key={p.label}
                type="button"
                onClick={() => loadPosition(p.fen)}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold border transition hover:opacity-80 shrink-0 whitespace-nowrap cursor-pointer"
                style={{ borderColor: theme.cardBorderHex, color: theme.textSecondary }}
              >
                {p.label}
              </button>
            ))}
          </HorizontalScrollRow>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={importText}
              onChange={e => setImportText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') handleImport();
              }}
              aria-label="FEN or PGN"
              placeholder="Paste a FEN or PGN…"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono focus:outline-none"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: importError ? '#f43f5e' : theme.cardBorderHex,
                color: theme.textPrimary
              }}
            />
            <button
              type="button"
              onClick={handleImport}
              className="gm-3d-btn gm-3d-compact px-3 py-1.5 rounded-lg text-xs font-bold transition hover:opacity-90"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              Load
            </button>
          </div>
          {importError && (
            <span className="text-[11px] font-semibold" style={{ color: '#f43f5e' }} role="alert">
              {importError}
            </span>
          )}
          {importWarning && (
            <span className="text-[11px] font-medium" style={{ color: '#f59e0b' }} role="status">
              {importWarning}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

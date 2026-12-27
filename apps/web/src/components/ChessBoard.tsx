import React, { useState, useId, useRef, useEffect, useMemo, useCallback } from 'react';
import { Chess, Square, Move } from 'chess.js';
import {
  BoardThemeId,
  PieceSetId,
  PieceType,
  PieceColor,
  CustomBoardSquare,
  PremoveMode,
  MoveClassification
} from '../types/chess';
import { ChessPieceIcon } from './ChessPieces';
import { MoveClassificationBadge } from './MoveClassificationBadge';
import { hasTiledSquareTexture, resolveBoardTheme } from '../theme/themes';
import { getSignatureSkin } from '../theme/signatureSkins';
import { BoardFrame } from './BoardFrame';
import { SignatureChassis } from './SignatureChassis';
import { useBoardRuntime } from '../context/ThemeContext';
import { coordsToSquare } from '../engine/customVariantEngine';
import { parseSquareOrCoords } from '../engine/variantReplay';
import { BoardParticleCanvas, BoardParticleHandle } from './BoardParticleCanvas';

export interface CustomBoardMoveTarget {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  promotion?: PieceType;
  dropPiece?: PieceType;
  capturedPiece?: CustomBoardSquare | null;
}

export interface CustomSquareBadge {
  text: string;
  tone?: 'amber' | 'locked' | 'king' | 'hint';
  title?: string;
}

export interface QueuedPremove {
  from: Square;
  to: Square;
  promotion?: string;
}

export type TapAnnotationTool = 'off' | 'mark' | 'arrow';

export type AnnotationColorHex = '#f59e0b' | '#10b981' | '#f43f5e' | '#38bdf8';

export const ANNOTATION_COLORS: ReadonlyArray<{ hex: AnnotationColorHex; label: string; shortcut: string }> = [
  { hex: '#f59e0b', label: 'Amber', shortcut: 'Right-click' },
  { hex: '#10b981', label: 'Emerald', shortcut: 'Shift+Right-click' },
  { hex: '#f43f5e', label: 'Crimson', shortcut: 'Alt+Right-click' },
  { hex: '#38bdf8', label: 'Sky', shortcut: 'Ctrl+Right-click' }
];

export function resolveAnnotationColor(mods?: {
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}): AnnotationColorHex {
  if (mods?.shiftKey) return '#10b981';
  if (mods?.altKey) return '#f43f5e';
  if (mods?.ctrlKey || mods?.metaKey) return '#38bdf8';
  return '#f59e0b';
}

function annotationMarkerSlug(color: string): 'amber' | 'emerald' | 'crimson' | 'sky' {
  if (color === '#10b981') return 'emerald';
  if (color === '#f43f5e') return 'crimson';
  if (color === '#38bdf8') return 'sky';
  return 'amber';
}

export function toggleAnnotationSquare(
  highlights: Record<string, string>,
  squareId: string,
  color = '#f59e0b'
): Record<string, string> {
  const next = { ...highlights };
  if (next[squareId] === color) delete next[squareId];
  else next[squareId] = color;
  return next;
}

export function toggleAnnotationArrow(
  arrows: Array<{ from: string; to: string; color: string }>,
  from: string,
  to: string,
  color = '#f59e0b'
): Array<{ from: string; to: string; color: string }> {
  if (!from || !to || from === to) return arrows;
  const existsIdx = arrows.findIndex(a => a.from === from && a.to === to);
  if (existsIdx >= 0) {
    if (arrows[existsIdx].color === color) return arrows.filter((_, idx) => idx !== existsIdx);
    return arrows.map((a, idx) => (idx === existsIdx ? { ...a, color } : a));
  }
  return [...arrows, { from, to, color }];
}

interface ChessBoardProps {
  chess?: Chess;
  isFlipped: boolean;
  theme?: BoardThemeId;
  basicClassicBoardId?: BoardThemeId;
  pieceSet?: PieceSetId;
  showCoordinates?: 'inside' | 'outside' | 'hidden';
  bestMoveArrow?: { from: string; to: string } | null;
  multiPvArrows?: Array<{ from: string; to: string; color?: string; width?: number; opacity?: number }>;
  pendingMoveHighlight?: { from: string; to: string } | null;
  tapAnnotationTool?: TapAnnotationTool;
  onTapAnnotationToolChange?: (tool: TapAnnotationTool) => void;
  moveClassification?: { square: string; type: MoveClassification } | null;
  threatenedSquares?: Square[];
  duckSquare?: Square | null;
  isPlacingDuck?: boolean;
  blindfold?: boolean;
  fogVisibleSquares?: ReadonlySet<string>;
  pendingDropTargets?: ReadonlySet<string> | null;
  onDropPiece?: (square: Square) => void;
  onMakeMove?: (move: { from: Square; to: Square; promotion?: string }) => boolean | void;
  onPlaceDuck?: (square: Square) => void;
  disabled?: boolean;
  externalLastMove?: { from: string; to: string } | null;
  // Premove props (8x8 mode)
  playerColor?: PieceColor;
  premoveMode?: PremoveMode;
  premoves?: QueuedPremove[];
  onQueuePremove?: (move: QueuedPremove) => void;
  onCancelPremoves?: () => void;
  // Custom / Fairy Variant Engine Mode Props
  customGrid?: (CustomBoardSquare | null)[][];
  customTurn?: PieceColor;
  customLegalMoves?: CustomBoardMoveTarget[];
  customLastMove?: CustomBoardMoveTarget | null;
  customCheckSquare?: { row: number; col: number } | null;
  customDuckPos?: { row: number; col: number } | null;
  customShieldedPos?: { row: number; col: number } | null;
  customDropTargets?: { row: number; col: number }[] | null;
  /** Per-square corner badges for custom-grid modes (e.g. Solo Chess capture budgets). */
  customSquareBadges?: Record<string, CustomSquareBadge> | null;
  customBoardOverlays?: {
    gridChess?: boolean;
    riverBarrier?: boolean;
    palaceMode?: 'none' | 'xiangqi' | 'janggi';
  } | null;
  onCustomMove?: (move: CustomBoardMoveTarget) => void;
  onCustomDropClick?: (pos: { row: number; col: number }) => void;
  onCustomPlaceDuck?: (pos: { row: number; col: number }) => void;
  maxViewportHeightOffsetPx?: number;
  exactSizePx?: number;
  edgeToEdge?: boolean;
  isCheckmate?: boolean;
}

interface ActiveDragState {
  pieceType: PieceType;
  pieceColor: PieceColor;
  fromSquare?: Square;
  fromCustomPos?: { row: number; col: number };
  startX: number;
  startY: number;
  isDragging: boolean;
  pieceWidth: number;
  pieceHeight: number;
  touchOffsetPx?: number;
  isPremoveDrag?: boolean;
}

const PROMO_PIECE_LABELS: Partial<Record<PieceType, string>> = {
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
  k: 'King',
  f: 'Ferz',
  a: 'Archbishop',
  c: 'Chancellor',
  z: 'Amazon',
  u: 'Centaur',
  o: 'Cannon',
  e: 'Elephant',
  m: 'Mann',
  '+r': 'Dragon King',
  '+b': 'Dragon Horse'
};

type PendingPromotion =
  | {
      kind: 'standard';
      from: Square;
      to: Square;
      color: PieceColor;
      isPremove: boolean;
      options: PieceType[];
    }
  | {
      kind: 'custom';
      moves: CustomBoardMoveTarget[];
      label: string;
      color: PieceColor;
    };

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function buildVirtualBoard(
  chess: Chess,
  premoves: QueuedPremove[]
): Record<string, { type: PieceType; color: PieceColor }> {
  const map: Record<string, { type: PieceType; color: PieceColor }> = {};
  const b = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sqPiece = b[r][c];
      if (sqPiece) {
        const sq = `${FILES[c]}${8 - r}`;
        map[sq] = {
          type: sqPiece.type as PieceType,
          color: sqPiece.color as PieceColor
        };
      }
    }
  }

  for (const pm of premoves) {
    const moving = map[pm.from];
    if (!moving) continue;
    delete map[pm.from];

    // Handle simple castling rook translation in virtual preview
    if (moving.type === 'k') {
      const fromFile = pm.from.charCodeAt(0);
      const toFile = pm.to.charCodeAt(0);
      const rank = pm.from[1];
      if (toFile - fromFile === 2 && map[`h${rank}`]?.type === 'r') {
        map[`f${rank}`] = map[`h${rank}`];
        delete map[`h${rank}`];
      } else if (fromFile - toFile === 2 && map[`a${rank}`]?.type === 'r') {
        map[`d${rank}`] = map[`a${rank}`];
        delete map[`a${rank}`];
      }
    }

    const promoType =
      moving.type === 'p' && (pm.to[1] === '8' || pm.to[1] === '1')
        ? ((pm.promotion || 'q') as PieceType)
        : moving.type;

    map[pm.to] = { type: promoType, color: moving.color };
  }

  return map;
}

function getPseudoPremoveTargets(
  virtualBoard: Record<string, { type: PieceType; color: PieceColor }>,
  from: Square,
  color: PieceColor
): Square[] {
  const piece = virtualBoard[from];
  if (!piece || piece.color !== color) return [];

  const fileIdx = FILES.indexOf(from[0] as (typeof FILES)[number]);
  const rankNum = parseInt(from[1], 10);
  if (fileIdx < 0 || Number.isNaN(rankNum)) return [];

  const targets: Square[] = [];
  const pushIfValid = (f: number, r: number): boolean => {
    if (f < 0 || f > 7 || r < 1 || r > 8) return false;
    const sq = `${FILES[f]}${r}` as Square;
    const occ = virtualBoard[sq];
    if (occ && occ.color === color) return false;
    targets.push(sq);
    return true;
  };

  const t = piece.type;
  if (t === 'p') {
    const dir = color === 'w' ? 1 : -1;
    const startRank = color === 'w' ? 2 : 7;
    pushIfValid(fileIdx, rankNum + dir);
    if (rankNum === startRank) {
      const midSq = `${FILES[fileIdx]}${rankNum + dir}` as Square;
      if (!virtualBoard[midSq] || virtualBoard[midSq].color !== color) {
        pushIfValid(fileIdx, rankNum + dir * 2);
      }
    }
    pushIfValid(fileIdx - 1, rankNum + dir);
    pushIfValid(fileIdx + 1, rankNum + dir);
  } else if (t === 'n') {
    const jumps = [
      [1, 2], [2, 1], [-1, 2], [-2, 1],
      [1, -2], [2, -1], [-1, -2], [-2, -1]
    ];
    for (const [df, dr] of jumps) pushIfValid(fileIdx + df, rankNum + dr);
  } else if (t === 'k') {
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df === 0 && dr === 0) continue;
        pushIfValid(fileIdx + df, rankNum + dr);
      }
    }
    // Back-rank castling premove targets
    if ((color === 'w' && from === 'e1') || (color === 'b' && from === 'e8')) {
      pushIfValid(fileIdx + 2, rankNum);
      pushIfValid(fileIdx - 2, rankNum);
    }
  } else {
    const dirs: number[][] = [];
    if (t === 'b' || t === 'q') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
    if (t === 'r' || t === 'q') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
    for (const [df, dr] of dirs) {
      for (let step = 1; step < 8; step++) {
        const nf = fileIdx + df * step;
        const nr = rankNum + dr * step;
        if (nf < 0 || nf > 7 || nr < 1 || nr > 8) break;
        const sq = `${FILES[nf]}${nr}` as Square;
        const occ = virtualBoard[sq];
        if (occ && occ.color === color) break;
        targets.push(sq);
      }
    }
  }

  return targets;
}

/** Max board width in px for the Board Size setting (60–140% of the standard 540px board). */
export function getBoardMaxWidthPx(boardSize?: number): number {
  const percent = Math.min(140, Math.max(60, boardSize || 100));
  return Math.round(540 * (percent / 100));
}

/**
 * Computes the GPU translate3d(x, y, 0) coordinates relative to the board container
 * so the geometric center of the dragged piece sits directly under the pointer tip.
 */

/**
 * Computes the GPU translate3d(x, y, 0) coordinates relative to the board container
 * so the geometric center of the dragged piece sits directly under the pointer tip.
 */
export function computeDragTransformOffset(
  clientX: number,
  clientY: number,
  boardRect: { left: number; top: number },
  pieceWidth: number,
  pieceHeight: number,
  liftYOffsetPx = 0
): { x: number; y: number } {
  return {
    x: clientX - boardRect.left - pieceWidth / 2,
    y: clientY - liftYOffsetPx - boardRect.top - pieceHeight / 2
  };
}

/**
 * Computes the origin offset in square-percent units (`--gm-glide-x`, `--gm-glide-y`)
 * so a piece on the destination square smoothly glides via GPU translate3d from its
 * previous square center to (0%, 0%) at 60/120 FPS without layout thrashing.
 */
export function computePieceGlideOffsetPercent(
  fromSquare: string,
  toSquare: string,
  isFlipped: boolean
): { xPercent: number; yPercent: number } | null {
  if (!fromSquare || !toSquare || fromSquare === toSquare) return null;
  const fromFile = FILES.indexOf(fromSquare[0] as (typeof FILES)[number]);
  const toFile = FILES.indexOf(toSquare[0] as (typeof FILES)[number]);
  const fromRank = parseInt(fromSquare.slice(1), 10);
  const toRank = parseInt(toSquare.slice(1), 10);
  if (
    fromFile < 0 ||
    toFile < 0 ||
    Number.isNaN(fromRank) ||
    Number.isNaN(toRank) ||
    fromRank < 1 ||
    fromRank > 8 ||
    toRank < 1 ||
    toRank > 8
  ) {
    return null;
  }

  const fromVisCol = isFlipped ? 7 - fromFile : fromFile;
  const toVisCol = isFlipped ? 7 - toFile : toFile;
  const fromVisRow = isFlipped ? fromRank - 1 : 8 - fromRank;
  const toVisRow = isFlipped ? toRank - 1 : 8 - toRank;

  return {
    xPercent: (fromVisCol - toVisCol) * 100,
    yPercent: (fromVisRow - toVisRow) * 100
  };
}

export function computeCustomPieceGlideOffsetPercent(
  fromPos: { row: number; col: number },
  toPos: { row: number; col: number },
  gridWidth: number,
  gridHeight: number,
  isFlipped: boolean
): { xPercent: number; yPercent: number } | null {
  if (fromPos.row === toPos.row && fromPos.col === toPos.col) return null;
  const fromVisCol = isFlipped ? gridWidth - 1 - fromPos.col : fromPos.col;
  const toVisCol = isFlipped ? gridWidth - 1 - toPos.col : toPos.col;
  const fromVisRow = isFlipped ? gridHeight - 1 - fromPos.row : fromPos.row;
  const toVisRow = isFlipped ? gridHeight - 1 - toPos.row : toPos.row;
  return {
    xPercent: (fromVisCol - toVisCol) * 100,
    yPercent: (fromVisRow - toVisRow) * 100
  };
}

export const ChessBoard: React.FC<ChessBoardProps> = React.memo(({
  chess,
  isFlipped,
  theme,
  basicClassicBoardId,
  pieceSet,
  showCoordinates,
  bestMoveArrow = null,
  multiPvArrows = [],
  pendingMoveHighlight = null,
  tapAnnotationTool,
  onTapAnnotationToolChange,
  moveClassification = null,
  threatenedSquares = [],
  duckSquare = null,
  isPlacingDuck = false,
  blindfold = false,
  fogVisibleSquares,
  pendingDropTargets = null,
  onDropPiece,
  onMakeMove,
  onPlaceDuck,
  disabled = false,
  externalLastMove = null,
  playerColor,
  premoveMode = 'off',
  premoves = [],
  onQueuePremove,
  onCancelPremoves,
  customGrid,
  customTurn = 'w',
  customLegalMoves = [],
  customLastMove = null,
  customCheckSquare = null,
  customDuckPos = null,
  customShieldedPos = null,
  customDropTargets = null,
  customSquareBadges = null,
  customBoardOverlays = null,
  onCustomMove,
  onCustomDropClick,
  onCustomPlaceDuck,
  maxViewportHeightOffsetPx,
  exactSizePx,
  edgeToEdge = false,
  isCheckmate = false
}) => {
  const runtime = useBoardRuntime();
  const activePieceSet = pieceSet || runtime.pieceSet || 'neo';
  const activeCoordMode = showCoordinates || runtime.showCoordinates || 'inside';
  const activeFinial = runtime.kingFinial || 'crescent';
  const highlightLegal = runtime.highlightLegalMoves !== false;
  const inputMethod = runtime.moveInputMethod || 'both';
  const autoQueen = runtime.autoQueen === true;
  const reduceMotion = runtime.batterySaver || runtime.effectiveMotion === 'off';
  const keyboardControlEnabled = runtime.keyboardControl;
  const moveImpactFx = reduceMotion ? 'off' : runtime.moveImpactFx || 'subtle';
  const hideBoardPlating = Boolean(runtime.hideBoardPlating);
  const configuredMaxPx = getBoardMaxWidthPx(runtime.boardSize);
  const effectiveMaxPx =
    hideBoardPlating && (runtime.boardSize || 100) <= 100
      ? Math.round(configuredMaxPx * 1.08)
      : configuredMaxPx;
  const resolvedExactPx =
    typeof exactSizePx === 'number' && Number.isFinite(exactSizePx) && exactSizePx > 0
      ? Math.round(exactSizePx)
      : null;
  const boardMaxWidth = resolvedExactPx
    ? `${resolvedExactPx}px`
    : maxViewportHeightOffsetPx && ((runtime.boardSize || 100) <= 100 || edgeToEdge)
    ? `min(100%, ${effectiveMaxPx}px, max(240px, calc(100dvh - ${maxViewportHeightOffsetPx}px)))`
    : `min(100%, ${effectiveMaxPx}px)`;

  const gridHeight = customGrid ? customGrid.length : 8;
  const gridWidth = customGrid ? customGrid[0]?.length || 8 : 8;

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalMoves, setLegalMoves] = useState<Move[]>([]);
  const [premoveSelectedSq, setPremoveSelectedSq] = useState<Square | null>(null);
  const [premoveTargets, setPremoveTargets] = useState<Square[]>([]);
  const [selectedCustomPos, setSelectedCustomPos] = useState<{ row: number; col: number } | null>(null);
  const [keyboardCursor, setKeyboardCursor] = useState<{ row: number; col: number } | null>(null);

  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);

  // Right-click & WCAG 2.5.7 single-tap square annotations + tactical arrow drawing
  const [highlightedSquares, setHighlightedSquares] = useState<Record<string, string>>({});
  const [userArrows, setUserArrows] = useState<Array<{ from: string; to: string; color: string }>>([]);
  const [internalAnnotationTool, setInternalAnnotationTool] = useState<TapAnnotationTool>('off');
  const [tapAnnotationColor, setTapAnnotationColor] = useState<AnnotationColorHex>('#f59e0b');
  const [tapArrowOrigin, setTapArrowOrigin] = useState<string | null>(null);
  const rightDragOriginRef = useRef<string | null>(null);

  const activeAnnotationTool: TapAnnotationTool = tapAnnotationTool ?? internalAnnotationTool;
  const setActiveAnnotationTool = useCallback(
    (next: TapAnnotationTool) => {
      setTapArrowOrigin(null);
      if (onTapAnnotationToolChange) onTapAnnotationToolChange(next);
      else setInternalAnnotationTool(next);
    },
    [onTapAnnotationToolChange]
  );

  useEffect(() => {
    if (activeAnnotationTool !== 'arrow') {
      setTapArrowOrigin(null);
    }
  }, [activeAnnotationTool]);

  const [moveNonce, setMoveNonce] = useState<number>(0);
  const [skipGlideNonce, setSkipGlideNonce] = useState<number>(0);
  const wasDragCommitRef = useRef<boolean>(false);
  const prevLastMoveSigRef = useRef<string>('');
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const boardGridRef = useRef<HTMLDivElement | null>(null);
  const particleCanvasRef = useRef<BoardParticleHandle | null>(null);
  const hoverTargetRef = useRef<HTMLDivElement | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const suppressClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const justSelectedOnPointerDownRef = useRef<string | null>(null);

  const [hoveredCoord, setHoveredCoord] = useState<{ file: string; rank: string } | null>(null);
  const [pylonSurge, setPylonSurge] = useState<boolean>(false);
  const pylonSurgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (suppressClickTimerRef.current) clearTimeout(suppressClickTimerRef.current);
      if (pylonSurgeTimerRef.current) clearTimeout(pylonSurgeTimerRef.current);
    };
  }, []);

  const arrowMarkerId = useId();
  const boardTheme = useMemo(() => {
    const effectiveBasicId = basicClassicBoardId || runtime.basicClassicBoardId;
    if (!theme && !pieceSet && !basicClassicBoardId) return runtime.boardTheme;
    const candidate = resolveBoardTheme(
      {
        boardTheme: theme || runtime.boardThemeId,
        basicClassicBoardId: effectiveBasicId,
        matchBoardToPieces: runtime.matchBoardToPieces,
        boardGradient: runtime.boardGradient,
        pieceSet: activePieceSet,
        customBoards: runtime.customBoards
      },
      activePieceSet
    );
    return candidate.id === runtime.boardTheme.id &&
      candidate.lightHex === runtime.boardTheme.lightHex &&
      candidate.darkHex === runtime.boardTheme.darkHex &&
      candidate.squareTexture?.light === runtime.boardTheme.squareTexture?.light &&
      candidate.squareTexture?.dark === runtime.boardTheme.squareTexture?.dark
      ? runtime.boardTheme
      : candidate;
  }, [theme, pieceSet, basicClassicBoardId, activePieceSet, runtime]);

  const boardCssVars = useMemo<React.CSSProperties | undefined>(() => {
    if (boardTheme === runtime.boardTheme) return undefined;
    return {
      '--square-light': boardTheme.lightHex,
      '--square-dark': boardTheme.darkHex,
      '--square-selected': boardTheme.selectedHex,
      '--square-last-move': boardTheme.lastMoveHex,
      '--coord-light': boardTheme.coordLight,
      '--coord-dark': boardTheme.coordDark,
      '--square-tex-light': boardTheme.squareTexture?.light || 'none',
      '--square-tex-dark': boardTheme.squareTexture?.dark || 'none'
    } as React.CSSProperties;
  }, [boardTheme, runtime.boardTheme]);

  const activeSigSkin = useMemo(() => getSignatureSkin(boardTheme.id), [boardTheme.id]);
  const isElectricBoard = boardTheme.id === 'sig_modern';
  const isSigBoard = Boolean(activeSigSkin);
  const isSigChassisActive = isSigBoard && !hideBoardPlating;
  const activeFrame = hideBoardPlating || isSigBoard ? undefined : boardTheme.frame;
  const isFramed = Boolean(activeFrame);
  const hasTiledTex = hasTiledSquareTexture(boardTheme);

  const fenStr = chess?.fen() || '';
  const history = chess ? chess.history({ verbose: true }) : [];
  const lastMove = history.length > 0 ? history[history.length - 1] : externalLastMove ?? null;
  const lastMoveSignature = customGrid
    ? customLastMove
      ? `c:${customLastMove.fromRow},${customLastMove.fromCol}-${customLastMove.toRow},${customLastMove.toCol}`
      : ''
    : lastMove
    ? `s:${lastMove.from}-${lastMove.to}-${history.length}`
    : fenStr;

  const getSquareCenterPx = useCallback(
    (sqOrPos: Square | { row: number; col: number }) => {
      const gridEl = boardGridRef.current;
      if (!gridEl) return null;
      const rect = gridEl.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      if (width <= 0 || height <= 0) return null;

      if (typeof sqOrPos === 'object' && 'row' in sqOrPos) {
        const visRow = isFlipped ? gridHeight - 1 - sqOrPos.row : sqOrPos.row;
        const visCol = isFlipped ? gridWidth - 1 - sqOrPos.col : sqOrPos.col;
        const sw = width / (gridWidth || 8);
        const sh = height / (gridHeight || 8);
        return {
          x: (visCol + 0.5) * sw,
          y: (visRow + 0.5) * sh,
          squareSize: Math.min(sw, sh)
        };
      } else {
        const file = sqOrPos[0];
        const rank = parseInt(sqOrPos[1], 10);
        const fileIdx = FILES.indexOf(file as typeof FILES[number]);
        if (fileIdx === -1 || Number.isNaN(rank)) return null;

        const visCol = isFlipped ? 7 - fileIdx : fileIdx;
        const visRow = isFlipped ? rank - 1 : 8 - rank;
        const sw = width / 8;
        const sh = height / 8;
        return {
          x: (visCol + 0.5) * sw,
          y: (visRow + 0.5) * sh,
          squareSize: Math.min(sw, sh)
        };
      }
    },
    [gridWidth, gridHeight, isFlipped]
  );

  useEffect(() => {
    if (lastMoveSignature && lastMoveSignature !== prevLastMoveSigRef.current) {
      prevLastMoveSigRef.current = lastMoveSignature;
      const nextNonce = moveNonce + 1;
      setMoveNonce(nextNonce);
      if (wasDragCommitRef.current) {
        wasDragCommitRef.current = false;
        setSkipGlideNonce(nextNonce);
      }

      if (moveImpactFx !== 'off') {
        if (!customGrid && lastMove && 'captured' in lastMove && lastMove.captured) {
          const center = getSquareCenterPx(lastMove.to as Square);
          if (center && particleCanvasRef.current) {
            const m = lastMove as unknown as { color: PieceColor; captured: string };
            const capturedColor: PieceColor = m.color === 'w' ? 'b' : 'w';
            particleCanvasRef.current.emitCaptureBurst(
              center.x,
              center.y,
              m.captured,
              capturedColor,
              { squareSize: center.squareSize }
            );
          }
        } else if (
          customGrid &&
          customLastMove &&
          'capturedPiece' in customLastMove &&
          customLastMove.capturedPiece
        ) {
          const center = getSquareCenterPx({
            row: customLastMove.toRow,
            col: customLastMove.toCol
          });
          if (center && particleCanvasRef.current) {
            particleCanvasRef.current.emitCaptureBurst(
              center.x,
              center.y,
              customLastMove.capturedPiece.type,
              customLastMove.capturedPiece.color,
              { squareSize: center.squareSize }
            );
          }
        }
      }
      if (isSigChassisActive) {
        const isCaptureMove =
          (!customGrid && Boolean(lastMove && 'captured' in lastMove && lastMove.captured)) ||
          (Boolean(customGrid) &&
            Boolean(customLastMove && 'capturedPiece' in customLastMove && customLastMove.capturedPiece));
        const isCheckNow = customGrid ? Boolean(customCheckSquare) : Boolean(chess?.inCheck());
        if ((isCaptureMove || isCheckNow) && !reduceMotion) {
          setPylonSurge(false);
          if (pylonSurgeTimerRef.current) clearTimeout(pylonSurgeTimerRef.current);
          requestAnimationFrame(() => {
            setPylonSurge(true);
            pylonSurgeTimerRef.current = setTimeout(() => setPylonSurge(false), 540);
          });
        }
      }
    }
  }, [
    lastMoveSignature,
    lastMove,
    customGrid,
    customLastMove,
    customCheckSquare,
    chess,
    isSigChassisActive,
    reduceMotion,
    moveImpactFx,
    getSquareCenterPx
  ]);

  useEffect(() => {
    if (isCheckmate && moveImpactFx !== 'off') {
      if (!customGrid && chess) {
        const b = chess.board();
        let losingKingSq: Square | null = null;
        const losingColor = chess.turn();
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = b[r][c];
            if (p && p.type === 'k' && p.color === losingColor) {
              losingKingSq = `${FILES[c]}${8 - r}` as Square;
              break;
            }
          }
          if (losingKingSq) break;
        }
        if (losingKingSq) {
          const center = getSquareCenterPx(losingKingSq);
          if (center && particleCanvasRef.current) {
            particleCanvasRef.current.emitCheckmateShockwave(center.x, center.y, {
              squareSize: center.squareSize
            });
          }
        }
      } else if (customGrid && customCheckSquare) {
        const center = getSquareCenterPx(customCheckSquare);
        if (center && particleCanvasRef.current) {
          particleCanvasRef.current.emitCheckmateShockwave(center.x, center.y, {
            squareSize: center.squareSize
          });
        }
      }
    }
  }, [isCheckmate, customGrid, chess, customCheckSquare, moveImpactFx, getSquareCenterPx]);

  const canPremoveNow = Boolean(
    chess &&
      !customGrid &&
      playerColor &&
      premoveMode !== 'off' &&
      !isPlacingDuck &&
      onQueuePremove &&
      (chess.turn() !== playerColor || premoves.length > 0)
  );

  const virtualBoard = useMemo(() => {
    if (!chess) return {};
    return buildVirtualBoard(chess, premoves);
  }, [chess, fenStr, premoves]);

  const prevTurnRef = useRef<string>(chess?.turn() || 'w');

  // Clear stale selections on position updates, preserving click selection seamlessly if opponent moved mid-click
  useEffect(() => {
    if (!chess) {
      setSelectedSquare(null);
      setLegalMoves([]);
      setPremoveSelectedSq(null);
      setPremoveTargets([]);
      return;
    }

    const currentTurn = chess.turn();
    const prevTurn = prevTurnRef.current;
    prevTurnRef.current = currentTurn;

    if (
      prevTurn !== currentTurn &&
      playerColor &&
      currentTurn === playerColor &&
      premoves.length === 0 &&
      premoveSelectedSq
    ) {
      const pieceOnNewTurn = chess.get(premoveSelectedSq);
      if (pieceOnNewTurn && pieceOnNewTurn.color === playerColor) {
        const moves = chess.moves({ square: premoveSelectedSq, verbose: true });
        setSelectedSquare(premoveSelectedSq);
        setLegalMoves(duckSquare ? moves.filter(m => m.to !== duckSquare) : moves);
        setPremoveSelectedSq(null);
        setPremoveTargets([]);
        return;
      }
    }

    if (
      canPremoveNow &&
      playerColor &&
      chess.turn() !== playerColor &&
      premoveSelectedSq
    ) {
      const stillValidVirtual = virtualBoard[premoveSelectedSq];
      if (stillValidVirtual && stillValidVirtual.color === playerColor) {
        setPremoveTargets(getPseudoPremoveTargets(virtualBoard, premoveSelectedSq, playerColor));
        return;
      }
    }

    if (premoves.length > 0 && premoveSelectedSq) {
      const stillValidVirtual = virtualBoard[premoveSelectedSq];
      if (stillValidVirtual && playerColor && stillValidVirtual.color === playerColor) {
        setPremoveTargets(getPseudoPremoveTargets(virtualBoard, premoveSelectedSq, playerColor));
        return;
      }
    }

    setSelectedSquare(null);
    setLegalMoves([]);
    setPremoveSelectedSq(null);
    setPremoveTargets([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fenStr, customTurn]);

  // Clear stale premove selection immediately if premove capability ends or an invalidated queue is cleared
  useEffect(() => {
    if (!canPremoveNow && premoveSelectedSq) {
      setPremoveSelectedSq(null);
      setPremoveTargets([]);
    } else if (premoveSelectedSq && playerColor) {
      const stillValid = virtualBoard[premoveSelectedSq];
      if (!stillValid || stillValid.color !== playerColor) {
        setPremoveSelectedSq(null);
        setPremoveTargets([]);
      }
    }
  }, [canPremoveNow, premoves.length, premoveSelectedSq, playerColor, virtualBoard]);

  const hitTestGrid = (clientX: number, clientY: number, cachedRect?: DOMRect | null) => {
    const rect = cachedRect ?? boardGridRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }

    if (customGrid) {
      const height = customGrid.length;
      const width = customGrid[0]?.length || 8;
      const visCol = Math.min(width - 1, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * width)));
      const visRow = Math.min(height - 1, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * height)));
      const row = isFlipped ? height - 1 - visRow : visRow;
      const col = isFlipped ? width - 1 - visCol : visCol;
      return { kind: 'custom' as const, row, col, visRow, visCol, width, height, rect, key: `${row},${col}` };
    } else {
      const visCol = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
      const visRow = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
      const ranks = isFlipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
      const files = isFlipped ? ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'] : ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
      const sq = `${files[visCol]}${ranks[visRow]}` as Square;
      return { kind: 'standard' as const, square: sq, visRow, visCol, width: 8, height: 8, rect, key: sq };
    }
  };

  const commitStandardMoveOrPromo = (
    from: Square,
    to: Square,
    isPremove: boolean
  ) => {
    if (!chess) return;
    const movingPiece = isPremove ? virtualBoard[from] : chess.get(from);
    const isPromotion =
      movingPiece?.type === 'p' && (to[1] === '8' || to[1] === '1');

    const legalOptions: PieceType[] = isPromotion
      ? isPremove
        ? ['q', 'r', 'b', 'n']
        : Array.from(
            new Set(
              chess
                .moves({ square: from, verbose: true })
                .filter(m => m.to === to && Boolean(m.promotion))
                .map(m => m.promotion as PieceType)
            )
          )
      : [];

    if (isPromotion && !autoQueen && legalOptions.length > 1) {
      setPendingPromotion({
        kind: 'standard',
        from,
        to,
        color: (movingPiece?.color || playerColor || chess.turn()) as PieceColor,
        isPremove,
        options: legalOptions
      });
      return;
    }

    const promo = isPromotion
      ? legalOptions.includes('q')
        ? 'q'
        : legalOptions[0] || 'q'
      : undefined;
    if (isPremove) {
      onQueuePremove?.({ from, to, promotion: promo });
    } else {
      onMakeMove?.({ from, to, promotion: promo });
    }
  };

  const commitCustomMoveOrPromo = (candidates: CustomBoardMoveTarget[]) => {
    if (candidates.length === 0) return;
    const seenPromos = new Set<PieceType>();
    const promoMoves: CustomBoardMoveTarget[] = [];
    for (const m of candidates) {
      if (m.promotion && !seenPromos.has(m.promotion)) {
        seenPromos.add(m.promotion);
        promoMoves.push(m);
      }
    }

    if (promoMoves.length > 1 && !autoQueen) {
      const sample = promoMoves[0];
      const movingColor = (customGrid?.[sample.fromRow]?.[sample.fromCol]?.color ||
        customTurn ||
        'w') as PieceColor;
      setPendingPromotion({
        kind: 'custom',
        moves: promoMoves,
        label: coordsToSquare(sample.toRow, sample.toCol, gridHeight),
        color: movingColor
      });
      return;
    }

    const chosen =
      promoMoves.length > 0
        ? promoMoves.find(m => m.promotion === 'q') || promoMoves[0]
        : candidates[0];
    onCustomMove?.(chosen);
  };

  const isDragActive = Boolean(dragState);
  const dragSessionRef = useRef<ActiveDragState | null>(null);
  const dragContainerRectRef = useRef<DOMRect | null>(null);
  const dragGridRectRef = useRef<DOMRect | null>(null);
  const latestPointerRef = useRef<{ clientX: number; clientY: number }>({
    clientX: 0,
    clientY: 0
  });
  const dragPointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const floatingPieceRef = useRef<HTMLDivElement | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const hoverKeyRef = useRef<string | null>(null);
  const hoverSizeRef = useRef<{ w: number; h: number } | null>(null);

  const dragHandlersRef = useRef<{
    onMove: (e: PointerEvent) => void;
    onUp: (e: PointerEvent) => void;
  }>({
    onMove: () => {},
    onUp: () => {}
  });

  const updateDragVisuals = () => {
    dragRafRef.current = null;
    const session = dragSessionRef.current;
    if (!session || !session.isDragging) return;

    const containerRect =
      dragContainerRectRef.current ?? boardContainerRef.current?.getBoundingClientRect() ?? null;
    const gridRect = dragGridRectRef.current ?? boardGridRef.current?.getBoundingClientRect() ?? null;
    dragContainerRectRef.current = containerRect;
    dragGridRectRef.current = gridRect;

    const { clientX, clientY } = latestPointerRef.current;
    const liftY = session.touchOffsetPx ?? 0;
    const effectiveY = clientY - liftY;
    if (containerRect) {
      const nextPoint = computeDragTransformOffset(
        clientX,
        clientY,
        containerRect,
        session.pieceWidth,
        session.pieceHeight,
        liftY
      );
      dragPointRef.current = nextPoint;
      const el = floatingPieceRef.current;
      if (el) {
        el.style.transform = `translate3d(${nextPoint.x}px, ${nextPoint.y}px, 0)`;
      }
    }

    // Update hover square highlight directly on GPU layer with zero React re-renders
    const hoverEl = hoverTargetRef.current;
    if (hoverEl && gridRect) {
      const hit = hitTestGrid(clientX, effectiveY, gridRect);
      const nextKey = hit ? hit.key : null;
      if (nextKey !== hoverKeyRef.current) {
        hoverKeyRef.current = nextKey;
        if (hit) {
          const cellW = gridRect.width / hit.width;
          const cellH = gridRect.height / hit.height;
          if (
            !hoverSizeRef.current ||
            hoverSizeRef.current.w !== cellW ||
            hoverSizeRef.current.h !== cellH
          ) {
            hoverSizeRef.current = { w: cellW, h: cellH };
            hoverEl.style.width = `${cellW}px`;
            hoverEl.style.height = `${cellH}px`;
          }
          hoverEl.style.transform = `translate3d(${hit.visCol * cellW}px, ${hit.visRow * cellH}px, 0)`;
          hoverEl.style.opacity = '1';
        } else {
          hoverEl.style.opacity = '0';
        }
      }
    }
  };

  useEffect(() => {
    if (isDragActive) return;
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    hoverKeyRef.current = null;
    hoverSizeRef.current = null;
    if (hoverTargetRef.current) {
      hoverTargetRef.current.style.opacity = '0';
    }
  }, [isDragActive]);

  dragHandlersRef.current.onMove = (e: PointerEvent) => {
    const session = dragSessionRef.current;
    if (!session) return;

    latestPointerRef.current = { clientX: e.clientX, clientY: e.clientY };

    if (!session.isDragging) {
      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;
      if (Math.hypot(dx, dy) <= 5) return;

      session.isDragging = true;
      const containerRect =
        dragContainerRectRef.current ?? boardContainerRef.current?.getBoundingClientRect() ?? null;
      dragContainerRectRef.current = containerRect;
      if (containerRect) {
        dragPointRef.current = computeDragTransformOffset(
          e.clientX,
          e.clientY,
          containerRect,
          session.pieceWidth,
          session.pieceHeight,
          session.touchOffsetPx ?? 0
        );
      }
      // Single state commit to mount floating piece and dim origin square
      setDragState({ ...session });
    }

    if (dragRafRef.current === null) {
      dragRafRef.current = requestAnimationFrame(updateDragVisuals);
    }
  };

  dragHandlersRef.current.onUp = (e: PointerEvent) => {
    const session = dragSessionRef.current;
    if (!session) return;

    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }

    const hit = hitTestGrid(e.clientX, e.clientY - (session.isDragging ? (session.touchOffsetPx ?? 0) : 0));
    if (session.isDragging) {
      suppressNextClickRef.current = true;
      if (suppressClickTimerRef.current) clearTimeout(suppressClickTimerRef.current);
      suppressClickTimerRef.current = setTimeout(() => {
        suppressNextClickRef.current = false;
        suppressClickTimerRef.current = null;
      }, 150);

      if (hit && hit.kind === 'standard' && session.fromSquare && chess) {
        if (hit.square !== session.fromSquare) {
          if (session.isPremoveDrag && canPremoveNow && playerColor) {
            const pseudo = getPseudoPremoveTargets(virtualBoard, session.fromSquare, playerColor);
            if (pseudo.includes(hit.square)) {
              commitStandardMoveOrPromo(session.fromSquare, hit.square, true);
            }
          } else if (
            !disabled &&
            !isPlacingDuck &&
            (!session.isPremoveDrag || !playerColor || chess.turn() === playerColor)
          ) {
            const moves = chess.moves({ square: session.fromSquare, verbose: true });
            const filtered = duckSquare ? moves.filter(m => m.to !== duckSquare) : moves;
            if (filtered.some(m => m.to === hit.square)) {
              wasDragCommitRef.current = true;
              commitStandardMoveOrPromo(session.fromSquare, hit.square, false);
            }
          }
          setSelectedSquare(null);
          setLegalMoves([]);
          setPremoveSelectedSq(null);
          setPremoveTargets([]);
        }
      } else if (!hit) {
        setSelectedSquare(null);
        setLegalMoves([]);
        setPremoveSelectedSq(null);
        setPremoveTargets([]);
      } else if (hit && hit.kind === 'custom' && session.fromCustomPos && !disabled && !isPlacingDuck) {
        const matches = customLegalMoves.filter(
          m =>
            m.fromRow === session.fromCustomPos!.row &&
            m.fromCol === session.fromCustomPos!.col &&
            m.toRow === hit.row &&
            m.toCol === hit.col
        );
        if (matches.length > 0) {
          wasDragCommitRef.current = true;
          commitCustomMoveOrPromo(matches);
        }
        if (hit.row !== session.fromCustomPos.row || hit.col !== session.fromCustomPos.col) {
          setSelectedCustomPos(null);
        }
      }
    }

    dragSessionRef.current = null;
    dragContainerRectRef.current = null;
    dragGridRectRef.current = null;
    hoverKeyRef.current = null;
    hoverSizeRef.current = null;
    if (hoverTargetRef.current) {
      hoverTargetRef.current.style.opacity = '0';
    }
    setDragState(null);
  };

  useEffect(() => {
    if (!isDragActive) return;
    const handlePointerMove = (e: PointerEvent) => dragHandlersRef.current.onMove(e);
    const handlePointerUp = (e: PointerEvent) => dragHandlersRef.current.onUp(e);
    const invalidateCachedRects = () => {
      dragContainerRectRef.current = null;
      dragGridRectRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('scroll', invalidateCachedRects, { capture: true, passive: true });
    window.addEventListener('resize', invalidateCachedRects, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('scroll', invalidateCachedRects, { capture: true });
      window.removeEventListener('resize', invalidateCachedRects);
    };
  }, [isDragActive]);

  const beginDragCandidate = (session: ActiveDragState) => {
    dragSessionRef.current = session;
    dragContainerRectRef.current = boardContainerRef.current?.getBoundingClientRect() ?? null;
    dragGridRectRef.current = boardGridRef.current?.getBoundingClientRect() ?? null;
    latestPointerRef.current = { clientX: session.startX, clientY: session.startY };
    if (dragContainerRectRef.current) {
      dragPointRef.current = computeDragTransformOffset(
        session.startX,
        session.startY,
        dragContainerRectRef.current,
        session.pieceWidth,
        session.pieceHeight,
        session.touchOffsetPx ?? 0
      );
    }
    setDragState(session);
  };

  // Initialize / clear keyboard cursor cleanly when setting or board dimensions change
  useEffect(() => {
    if (!keyboardControlEnabled) {
      setKeyboardCursor(null);
      return;
    }
    setKeyboardCursor(prev => {
      if (prev && prev.row >= 0 && prev.row < gridHeight && prev.col >= 0 && prev.col < gridWidth) {
        return prev;
      }
      return {
        row: isFlipped ? Math.min(gridHeight - 1, 1) : Math.max(0, gridHeight - 2),
        col: Math.min(gridWidth - 1, 4)
      };
    });
  }, [keyboardControlEnabled, gridHeight, gridWidth, isFlipped]);

  const activateGridPosition = (row: number, col: number) => {
    if (customGrid) {
      if (disabled) return;
      if (isPlacingDuck) {
        if (!customGrid[row]?.[col] && !(customDuckPos?.row === row && customDuckPos?.col === col)) {
          onCustomPlaceDuck?.({ row, col });
        }
        return;
      }
      if (customDropTargets && customDropTargets.some(d => d.row === row && d.col === col)) {
        setSelectedCustomPos(null);
        onCustomDropClick?.({ row, col });
        return;
      }
      if (selectedCustomPos) {
        if (selectedCustomPos.row === row && selectedCustomPos.col === col) {
          setSelectedCustomPos(null);
          return;
        }
        const matches = customLegalMoves.filter(
          m =>
            m.fromRow === selectedCustomPos.row &&
            m.fromCol === selectedCustomPos.col &&
            m.toRow === row &&
            m.toCol === col
        );
        if (matches.length > 0) {
          commitCustomMoveOrPromo(matches);
          setSelectedCustomPos(null);
          return;
        }
      }
      const piece = customGrid[row]?.[col];
      if (piece && piece.color === customTurn && piece.type !== 'd') {
        setSelectedCustomPos({ row, col });
      } else {
        setSelectedCustomPos(null);
      }
      return;
    }

    if (!chess) return;
    const sq = `${FILES[col]}${8 - row}` as Square;

    if (isPlacingDuck) {
      if (!chess.get(sq) && sq !== duckSquare) {
        onPlaceDuck?.(sq);
      }
      return;
    }

    if (canPremoveNow && playerColor) {
      if (premoveSelectedSq) {
        if (premoveSelectedSq === sq) {
          setPremoveSelectedSq(null);
          setPremoveTargets([]);
          return;
        }
        if (premoveTargets.includes(sq)) {
          commitStandardMoveOrPromo(premoveSelectedSq, sq, true);
          setPremoveSelectedSq(null);
          setPremoveTargets([]);
          return;
        }
      }
      const vPiece = virtualBoard[sq];
      if (vPiece && vPiece.color === playerColor) {
        setPremoveSelectedSq(sq);
        setPremoveTargets(getPseudoPremoveTargets(virtualBoard, sq, playerColor));
      } else {
        setPremoveSelectedSq(null);
        setPremoveTargets([]);
        if (!premoveSelectedSq && premoves.length > 0) {
          onCancelPremoves?.();
        }
      }
      return;
    }

    if (disabled) return;
    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        setLegalMoves([]);
        return;
      }
      const matchMove = legalMoves.find(m => m.to === sq);
      if (matchMove) {
        commitStandardMoveOrPromo(selectedSquare, sq, false);
        setSelectedSquare(null);
        setLegalMoves([]);
        return;
      }
    }

    const piece = chess.get(sq);
    if (piece && piece.color === chess.turn()) {
      setSelectedSquare(sq);
      const moves = chess.moves({ square: sq, verbose: true });
      const filtered = duckSquare ? moves.filter(m => m.to !== duckSquare) : moves;
      setLegalMoves(filtered);
    } else {
      setSelectedSquare(null);
      setLegalMoves([]);
    }
  };

  // Escape clears annotations/selection; Keyboard Control handles Arrows/WASD + Space/Enter.
  // Stabilized via ref + empty deps so the global listener isn't torn down and re-attached on every render.
  const keyDownHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyDownHandlerRef.current = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setHighlightedSquares({});
      setUserArrows([]);
      setTapArrowOrigin(null);
      if (activeAnnotationTool !== 'off') {
        setActiveAnnotationTool('off');
      }
      setSelectedSquare(null);
      setLegalMoves([]);
      setSelectedCustomPos(null);
      setPremoveSelectedSq(null);
      setPremoveTargets([]);
      setPendingPromotion(null);
      onCancelPremoves?.();
      return;
    }

    if (!keyboardControlEnabled || pendingPromotion) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    const keyLower = e.key.toLowerCase();
    let dRow = 0;
    let dCol = 0;

    if (e.key === 'ArrowUp' || keyLower === 'w') dRow = isFlipped ? 1 : -1;
    else if (e.key === 'ArrowDown' || keyLower === 's') dRow = isFlipped ? -1 : 1;
    else if (e.key === 'ArrowLeft' || keyLower === 'a') dCol = isFlipped ? 1 : -1;
    else if (e.key === 'ArrowRight' || keyLower === 'd') dCol = isFlipped ? -1 : 1;

    if (dRow !== 0 || dCol !== 0) {
      e.preventDefault();
      setKeyboardCursor(prev => {
        const base = prev || {
          row: isFlipped ? Math.min(gridHeight - 1, 1) : Math.max(0, gridHeight - 2),
          col: Math.min(gridWidth - 1, 4)
        };
        return {
          row: Math.max(0, Math.min(gridHeight - 1, base.row + dRow)),
          col: Math.max(0, Math.min(gridWidth - 1, base.col + dCol))
        };
      });
      return;
    }

    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const activeCursor = keyboardCursor || {
        row: isFlipped ? Math.min(gridHeight - 1, 1) : Math.max(0, gridHeight - 2),
        col: Math.min(gridWidth - 1, 4)
      };
      if (!keyboardCursor) setKeyboardCursor(activeCursor);
      activateGridPosition(activeCursor.row, activeCursor.col);
    }
  };

  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyDownHandlerRef.current(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const handleRightPointerDown = (squareId: string) => {
    if (premoves.length > 0 && onCancelPremoves) {
      rightDragOriginRef.current = null;
      setPremoveSelectedSq(null);
      setPremoveTargets([]);
      onCancelPremoves();
      return;
    }
    if (premoveSelectedSq || selectedSquare || selectedCustomPos) {
      rightDragOriginRef.current = null;
      setPremoveSelectedSq(null);
      setPremoveTargets([]);
      setSelectedSquare(null);
      setLegalMoves([]);
      setSelectedCustomPos(null);
      return;
    }
    rightDragOriginRef.current = squareId;
  };

  const handleRightPointerUp = (squareId: string, e: React.PointerEvent) => {
    const origin = rightDragOriginRef.current;
    rightDragOriginRef.current = null;
    if (!origin) return;

    const color = resolveAnnotationColor(e);
    if (origin === squareId) {
      if (premoves.length > 0 && onCancelPremoves) {
        onCancelPremoves();
        return;
      }
      setHighlightedSquares(prev => toggleAnnotationSquare(prev, squareId, color));
    } else {
      setUserArrows(prev => toggleAnnotationArrow(prev, origin, squareId, color));
    }
  };

  const handleTapAnnotateSquare = (squareId: string): boolean => {
    if (activeAnnotationTool === 'off') return false;
    if (activeAnnotationTool === 'mark') {
      setHighlightedSquares(prev => toggleAnnotationSquare(prev, squareId, tapAnnotationColor));
      return true;
    }
    if (!tapArrowOrigin) {
      setTapArrowOrigin(squareId);
      return true;
    }
    if (tapArrowOrigin === squareId) {
      setTapArrowOrigin(null);
      return true;
    }
    setUserArrows(prev => toggleAnnotationArrow(prev, tapArrowOrigin, squareId, tapAnnotationColor));
    setTapArrowOrigin(null);
    return true;
  };

  const renderTapAnnotationBar = () => {
    if (activeAnnotationTool === 'off') return null;
    const statusText =
      activeAnnotationTool === 'mark'
        ? 'Tap squares to highlight'
        : tapArrowOrigin
        ? `Tap arrow target from ${tapArrowOrigin.toUpperCase()}`
        : 'Tap origin square for arrow';
    return (
      <div
        role="toolbar"
        aria-label="Single-tap board annotation tools"
        className="mt-1.5 w-full px-2.5 py-1.5 rounded-xl border flex flex-wrap items-center justify-between gap-1.5 text-xs"
        style={{
          backgroundColor: 'var(--gm-card)',
          borderColor: 'var(--gm-accent)',
          color: 'var(--gm-text)'
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold truncate">{statusText}</span>
          <div className="flex items-center gap-1" role="group" aria-label="Annotation ink color">
            {ANNOTATION_COLORS.map(c => {
              const isSelectedColor = tapAnnotationColor === c.hex;
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setTapAnnotationColor(c.hex)}
                  aria-label={`${c.label} annotation ink (${c.shortcut})`}
                  aria-pressed={isSelectedColor}
                  title={`${c.label} (${c.shortcut})`}
                  className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer flex items-center justify-center ${
                    isSelectedColor ? 'scale-110 ring-2 ring-white/80' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{
                    backgroundColor: c.hex,
                    borderColor: isSelectedColor ? '#ffffff' : 'rgba(15,23,42,0.55)'
                  }}
                />
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveAnnotationTool('mark')}
            aria-pressed={activeAnnotationTool === 'mark'}
            className="min-h-[44px] px-2.5 rounded-lg border text-[11px] font-bold"
            style={{
              backgroundColor: activeAnnotationTool === 'mark' ? 'var(--gm-accent)' : 'var(--gm-card-2)',
              color: activeAnnotationTool === 'mark' ? 'var(--gm-accent-text)' : 'var(--gm-text)',
              borderColor: 'var(--gm-border)'
            }}
          >
            Mark
          </button>
          <button
            type="button"
            onClick={() => setActiveAnnotationTool('arrow')}
            aria-pressed={activeAnnotationTool === 'arrow'}
            className="min-h-[44px] px-2.5 rounded-lg border text-[11px] font-bold"
            style={{
              backgroundColor: activeAnnotationTool === 'arrow' ? 'var(--gm-accent)' : 'var(--gm-card-2)',
              color: activeAnnotationTool === 'arrow' ? 'var(--gm-accent-text)' : 'var(--gm-text)',
              borderColor: 'var(--gm-border)'
            }}
          >
            Arrow
          </button>
          <button
            type="button"
            onClick={() => {
              setHighlightedSquares({});
              setUserArrows([]);
              setTapArrowOrigin(null);
            }}
            className="min-h-[44px] px-2.5 rounded-lg border text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--gm-card-2)',
              color: 'var(--gm-text-2)',
              borderColor: 'var(--gm-border)'
            }}
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => setActiveAnnotationTool('off')}
            className="min-h-[44px] px-2.5 rounded-lg border text-[11px] font-bold"
            style={{
              backgroundColor: 'var(--gm-card-2)',
              color: 'var(--gm-text)',
              borderColor: 'var(--gm-border)'
            }}
          >
            Done
          </button>
        </div>
      </div>
    );
  };

  const isActivelyDragging = Boolean(dragState?.isDragging);

  const renderFloatingDragPiece = () => {
    if (!dragState || !dragState.isDragging || blindfold) return null;
    const { x, y } = dragPointRef.current;
    return (
      <div
        ref={floatingPieceRef}
        className="pointer-events-none absolute left-0 top-0 z-50 m-0 p-0"
        style={{
          width: dragState.pieceWidth,
          height: dragState.pieceHeight,
          transform: `translate3d(${x}px, ${y}px, 0)`,
          willChange: 'transform'
        }}
      >
        <div className={reduceMotion ? 'w-full h-full' : 'w-full h-full gm-drag-lift'}>
          <ChessPieceIcon
            type={dragState.pieceType}
            color={dragState.pieceColor}
            set={activePieceSet}
            kingFinial={activeFinial}
            disableShadowFilter
          />
        </div>
      </div>
    );
  };

  const renderBoardShell = (
    innerContent: React.ReactNode,
    shellOpts: {
      cols: number;
      rows: number;
      rankLabels: string[];
      fileLabels: string[];
      selectedRank: string | null;
      selectedFile: string | null;
      outsideCoordsNode: React.ReactNode;
      aspectRatio?: string;
    }
  ) => {
    if (isSigChassisActive && activeSigSkin) {
      return (
        <SignatureChassis
          skin={activeSigSkin}
          cols={shellOpts.cols}
          rows={shellOpts.rows}
          rankLabels={shellOpts.rankLabels}
          fileLabels={shellOpts.fileLabels}
          hoveredRank={hoveredCoord?.rank ?? null}
          hoveredFile={hoveredCoord?.file ?? null}
          selectedRank={shellOpts.selectedRank}
          selectedFile={shellOpts.selectedFile}
          showBezelCoords={activeCoordMode !== 'hidden'}
          surge={pylonSurge}
          still={reduceMotion || isActivelyDragging}
          aspectRatio={shellOpts.aspectRatio || '1 / 1'}
        >
          {innerContent}
        </SignatureChassis>
      );
    }

    return (
      <BoardFrame frame={activeFrame} still={reduceMotion || isActivelyDragging}>
        <div
          onContextMenu={e => e.preventDefault()}
          data-board-tex-tiled={hasTiledTex ? 'true' : undefined}
          data-electric-board={isElectricBoard ? 'true' : undefined}
          data-sig-skin={activeSigSkin?.skinKey}
          data-sig-still={isSigBoard && (reduceMotion || isActivelyDragging) ? 'true' : undefined}
          className={`chess-board-shell${!reduceMotion && !edgeToEdge ? ' gm-board-perspective' : ''}${isElectricBoard ? ' electric-board' : isSigBoard && activeSigSkin ? ` sig-board sig-skin-${activeSigSkin.skinKey}` : ''} relative w-full overflow-hidden select-none touch-none ${
            edgeToEdge
              ? 'rounded-none sm:rounded-xl sm:shadow-2xl'
              : isFramed
              ? 'rounded-[3px]'
              : isActivelyDragging
              ? 'rounded-xl'
              : 'rounded-xl shadow-2xl'
          }`}
          style={{
            border: isFramed
              ? 'none'
              : edgeToEdge
              ? '1px solid var(--gm-border)'
              : '2px solid var(--gm-border)',
            backgroundColor: !isFramed && activeCoordMode === 'outside' ? 'var(--gm-card-2)' : undefined,
            aspectRatio: shellOpts.aspectRatio || '1 / 1',
            padding: activeCoordMode === 'outside' ? '18px' : '0px'
          }}
        >
          {innerContent}
          {shellOpts.outsideCoordsNode}
        </div>
      </BoardFrame>
    );
  };

  // ========================
  // 1. CUSTOM W x H GRID MODE
  // ========================
  if (customGrid) {
    const height = customGrid.length;
    const width = customGrid[0]?.length || 8;
    const rowIndices = isFlipped
      ? Array.from({ length: height }, (_, i) => height - 1 - i)
      : Array.from({ length: height }, (_, i) => i);
    const colIndices = isFlipped
      ? Array.from({ length: width }, (_, i) => width - 1 - i)
      : Array.from({ length: width }, (_, i) => i);

    const activeCustomTargets = selectedCustomPos
      ? customLegalMoves.filter(
          m => m.fromRow === selectedCustomPos.row && m.fromCol === selectedCustomPos.col
        )
      : [];

    const handleCustomSquareClick = (r: number, c: number) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const sqLabelTap = coordsToSquare(r, c, height);
      if (handleTapAnnotateSquare(sqLabelTap)) {
        return;
      }
      if (Object.keys(highlightedSquares).length > 0 || userArrows.length > 0) {
        setHighlightedSquares({});
        setUserArrows([]);
      }
      if (disabled) return;
      if (isPlacingDuck) {
        if (!customGrid[r][c] && !(customDuckPos?.row === r && customDuckPos?.col === c)) {
          onCustomPlaceDuck?.({ row: r, col: c });
        }
        return;
      }
      if (customDropTargets && customDropTargets.some(d => d.row === r && d.col === c)) {
        setSelectedCustomPos(null);
        onCustomDropClick?.({ row: r, col: c });
        return;
      }

      if (inputMethod === 'drag') return;

      const sqKey = `${r},${c}`;
      if (justSelectedOnPointerDownRef.current === sqKey) {
        justSelectedOnPointerDownRef.current = null;
        return;
      }

      if (selectedCustomPos) {
        if (selectedCustomPos.row === r && selectedCustomPos.col === c) {
          setSelectedCustomPos(null);
          return;
        }
        const matches = activeCustomTargets.filter(m => m.toRow === r && m.toCol === c);
        if (matches.length > 0) {
          commitCustomMoveOrPromo(matches);
          setSelectedCustomPos(null);
          return;
        }
      }

      const piece = customGrid[r][c];
      if (piece && piece.color === customTurn && piece.type !== 'd') {
        setSelectedCustomPos({ row: r, col: c });
      } else {
        setSelectedCustomPos(null);
      }
    };

    const handleCustomPointerDown = (r: number, c: number, e: React.PointerEvent) => {
      suppressNextClickRef.current = false;
      justSelectedOnPointerDownRef.current = null;
      const sqLabel = coordsToSquare(r, c, height);
      if (e.button === 2) {
        handleRightPointerDown(sqLabel);
        return;
      }
      if (activeAnnotationTool !== 'off') return;
      if (e.button !== 0 || disabled || isPlacingDuck || inputMethod === 'click') return;
      const piece = customGrid[r][c];
      if (!piece || piece.color !== customTurn || piece.type === 'd') return;
      const rect = boardGridRef.current?.getBoundingClientRect();
      const cellW = rect ? rect.width / width : 56;
      const cellH = rect ? rect.height / height : 56;
      const pieceWidth = cellW * 0.92;
      const pieceHeight = cellH * 0.92;

      if (!(selectedCustomPos?.row === r && selectedCustomPos?.col === c)) {
        justSelectedOnPointerDownRef.current = `${r},${c}`;
      }
      setSelectedCustomPos({ row: r, col: c });
      beginDragCandidate({
        pieceType: piece.type,
        pieceColor: piece.color,
        fromCustomPos: { row: r, col: c },
        startX: e.clientX,
        startY: e.clientY,
        isDragging: false,
        pieceWidth,
        pieceHeight,
        touchOffsetPx: e.pointerType === 'touch' ? Math.round(pieceHeight * 0.65) : 0
      });
    };

    const classifiedCustomPos = moveClassification
      ? parseSquareOrCoords(moveClassification.square, height, width)
      : null;

    const getCustomSquareGridCoords = (sq: string) => {
      const pos = parseSquareOrCoords(sq, height, width);
      if (!pos) return null;
      const visCol = isFlipped ? width - 1 - pos.col : pos.col;
      const visRow = isFlipped ? height - 1 - pos.row : pos.row;
      return {
        x: ((visCol + 0.5) / width) * 100,
        y: ((visRow + 0.5) / height) * 100
      };
    };

    return (
      <div
        ref={boardContainerRef}
        className={`relative flex flex-col items-center ${resolvedExactPx ? 'shrink-0' : 'w-full'} ${isActivelyDragging ? 'chess-board-dragging' : ''}`}
        style={{
          ...(resolvedExactPx ? { width: `${resolvedExactPx}px`, maxWidth: boardMaxWidth } : { maxWidth: boardMaxWidth }),
          ...(boardCssVars || {})
        }}
      >
        {isPlacingDuck && (
          <div
            className="mb-2 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 shadow-md"
            style={{
              backgroundColor: 'var(--gm-accent)',
              color: 'var(--gm-accent-text)'
            }}
          >
            <span className="w-4 h-4">
              <ChessPieceIcon type="d" color="w" set={activePieceSet} />
            </span>
            <span>Place the Rubber Duck on any empty square</span>
          </div>
        )}

        {renderBoardShell(
          <div className={`relative w-full h-full ${isSigChassisActive ? '' : edgeToEdge ? 'rounded-none sm:rounded-lg' : 'rounded-lg'} overflow-hidden`}>
          <BoardParticleCanvas ref={particleCanvasRef} impactMode={moveImpactFx} />
          <div
            ref={boardGridRef}
            className={`${isElectricBoard ? 'board-grid ' : isSigBoard ? 'sig-grid ' : ''}grid w-full h-full`}
            role="grid"
            aria-label="Chess Board"
            onPointerLeave={() => {
              if (isSigChassisActive) setHoveredCoord(null);
            }}
            style={{
              gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${height}, minmax(0, 1fr))`
            }}
          >
            {rowIndices.map((rIdx, visRowIdx) =>
              colIndices.map((cIdx, visColIdx) => {
                const sqLabel = coordsToSquare(rIdx, cIdx, height);
                const isDark = (rIdx + cIdx) % 2 === 1;
                const piece = customGrid[rIdx][cIdx];

                const isSelected = selectedCustomPos?.row === rIdx && selectedCustomPos?.col === cIdx;
                const isKeyCursor =
                  keyboardControlEnabled && keyboardCursor?.row === rIdx && keyboardCursor?.col === cIdx;
                const isLastMoveSquare =
                  customLastMove &&
                  ((customLastMove.fromRow === rIdx && customLastMove.fromCol === cIdx) ||
                    (customLastMove.toRow === rIdx && customLastMove.toCol === cIdx));
                const isSettling =
                  !reduceMotion &&
                  customLastMove?.toRow === rIdx &&
                  customLastMove?.toCol === cIdx;
                const customGlideDelta =
                  isSettling && customLastMove && skipGlideNonce !== moveNonce
                    ? computeCustomPieceGlideOffsetPercent(
                        { row: customLastMove.fromRow, col: customLastMove.fromCol },
                        { row: customLastMove.toRow, col: customLastMove.toCol },
                        width,
                        height,
                        isFlipped
                      )
                    : null;
                const isBeingDraggedOrigin =
                  dragState?.isDragging &&
                  dragState.fromCustomPos?.row === rIdx &&
                  dragState.fromCustomPos?.col === cIdx;

                const isDropLegal = Boolean(
                  !disabled && customDropTargets?.some(d => d.row === rIdx && d.col === cIdx)
                );
                const isTargetLegal =
                  isDropLegal ||
                  (highlightLegal && activeCustomTargets.some(m => m.toRow === rIdx && m.toCol === cIdx));
                const isKingInCheck = customCheckSquare?.row === rIdx && customCheckSquare?.col === cIdx;
                const isShielded = customShieldedPos?.row === rIdx && customShieldedPos?.col === cIdx;
                const hasDuck = (customDuckPos?.row === rIdx && customDuckPos?.col === cIdx) || piece?.type === 'd';

                const isDenseCustom = width >= 10 || height >= 10;
                const showRankLabel = !isSigChassisActive && activeCoordMode === 'inside' && visColIdx === 0;
                const showFileLabel = !isSigChassisActive && activeCoordMode === 'inside' && visRowIdx === height - 1;

                const gridRightLine = Boolean(
                  customBoardOverlays?.gridChess &&
                    (isFlipped ? cIdx % 2 === 0 && cIdx > 0 : cIdx % 2 === 1 && cIdx < width - 1)
                );
                const gridBottomLine = Boolean(
                  customBoardOverlays?.gridChess &&
                    (isFlipped ? rIdx % 2 === 0 && rIdx > 0 : rIdx % 2 === 1 && rIdx < height - 1)
                );
                const isRiverEdge = Boolean(
                  customBoardOverlays?.riverBarrier &&
                    height >= 8 &&
                    (isFlipped ? rIdx === Math.floor(height / 2) : rIdx === Math.floor(height / 2) - 1)
                );

                const squareStateClass = isElectricBoard
                  ? `square ${isDark ? 'dark' : 'light'}${isSelected ? ' selected' : ''}${isLastMoveSquare ? ' last-move' : ''}${isKingInCheck ? ' in-check' : ''}`
                  : isSigBoard
                  ? `sig-sq ${isDark ? 'sig-dark' : 'sig-light'}${isSelected ? ' sig-selected' : ''}${isLastMoveSquare ? ' sig-last-move' : ''}${isKingInCheck ? ' sig-in-check' : ''}`
                  : isSelected
                  ? 'chess-sq-selected'
                  : isLastMoveSquare
                  ? 'chess-sq-lastmove'
                  : isDark
                  ? 'chess-sq-dark'
                  : 'chess-sq-light';

                const pieceDesc = piece
                  ? `${piece.color === 'w' ? 'White' : 'Black'} ${piece.type.toUpperCase()}`
                  : 'empty';

                const isPendingMoveSq =
                  Boolean(
                    pendingMoveHighlight &&
                      (pendingMoveHighlight.from === sqLabel || pendingMoveHighlight.to === sqLabel)
                  );
                const isTapArrowOriginSq = tapArrowOrigin === sqLabel;

                return (
                  <button
                    key={`${rIdx}-${cIdx}`}
                    type="button"
                    data-square={sqLabel}
                    onPointerEnter={() => {
                      if (isSigChassisActive && !isActivelyDragging) {
                        setHoveredCoord({
                          file: String.fromCharCode(65 + cIdx),
                          rank: String(height - rIdx)
                        });
                      }
                    }}
                    onPointerDown={e => handleCustomPointerDown(rIdx, cIdx, e)}
                    onPointerUp={e => {
                      if (e.button === 2) handleRightPointerUp(sqLabel, e);
                    }}
                    onClick={() => {
                      if (keyboardControlEnabled) setKeyboardCursor({ row: rIdx, col: cIdx });
                      handleCustomSquareClick(rIdx, cIdx);
                    }}
                    aria-label={`Square ${sqLabel}, ${pieceDesc}${isTargetLegal ? ', legal move target' : ''}${isShielded ? ', shielded' : ''}${isPendingMoveSq ? ', pending confirmation' : ''}`}
                    style={{
                      borderRight: gridRightLine ? '2px solid rgba(15,23,42,0.5)' : undefined,
                      borderBottom: isRiverEdge
                        ? '2px dashed rgba(56,189,248,0.75)'
                        : gridBottomLine
                        ? '2px solid rgba(15,23,42,0.5)'
                        : undefined
                    }}
                    className={`chess-square-btn ${squareStateClass} relative flex items-center justify-center focus:outline-none focus:z-20 ${
                      isSelected && !isSigBoard ? 'ring-2 ring-inset ring-emerald-300 z-10' : ''
                    } ${isPendingMoveSq ? 'ring-2 ring-inset ring-amber-400 z-20' : ''} ${
                      isTapArrowOriginSq ? 'ring-2 ring-inset ring-sky-400 z-20' : ''
                    } ${isKeyCursor ? 'ring-2 ring-inset ring-sky-400 z-20' : ''} ${
                      isShielded ? 'ring-2 ring-inset ring-sky-400' : ''
                    } ${
                      customSquareBadges?.[sqLabel]?.tone === 'amber' ? 'ring-1 ring-inset ring-amber-400' : ''
                    } ${
                      customSquareBadges?.[sqLabel]?.tone === 'hint' ? 'ring-2 ring-inset ring-sky-400 z-20' : ''
                    } ${
                      isKingInCheck && !isSigBoard ? 'ring-3 ring-inset ring-rose-500' : ''
                    }`}
                  >
                    {isKingInCheck && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 pointer-events-none z-0"
                        style={{
                          background:
                            'radial-gradient(circle, rgba(239,68,68,0.85) 0%, rgba(220,38,38,0.45) 52%, transparent 76%)'
                        }}
                      />
                    )}
                    {isPendingMoveSq && (
                      <div className="absolute inset-0 pointer-events-none z-0 bg-amber-400/20" />
                    )}
                    {highlightedSquares[sqLabel] && (
                      <div
                        className="absolute inset-0 pointer-events-none z-0 opacity-45"
                        style={{ backgroundColor: highlightedSquares[sqLabel] }}
                      />
                    )}
                    {showRankLabel && (
                      <span
                        className={`${isDark ? 'chess-coord-dark' : 'chess-coord-light'} absolute top-0.5 left-0.5 ${
                          isDenseCustom ? 'text-[7px] sm:text-[9px] leading-none' : 'text-[9px] sm:text-[10px]'
                        } font-bold select-none pointer-events-none opacity-85 font-mono`}
                      >
                        {height - rIdx}
                      </span>
                    )}
                    {showFileLabel && (
                      <span
                        className={`${isDark ? 'chess-coord-dark' : 'chess-coord-light'} absolute bottom-0.5 right-0.5 ${
                          isDenseCustom ? 'text-[7px] sm:text-[9px] leading-none' : 'text-[9px] sm:text-[10px]'
                        } font-bold select-none pointer-events-none opacity-85 font-mono`}
                      >
                        {String.fromCharCode(97 + cIdx)}
                      </span>
                    )}

                    {classifiedCustomPos &&
                      classifiedCustomPos.row === rIdx &&
                      classifiedCustomPos.col === cIdx &&
                      moveClassification && (
                        <MoveClassificationBadge type={moveClassification.type} variant="board" />
                    )}

                    {isShielded && (
                      <span
                        className="absolute top-0.5 right-0.5 z-30 px-1 rounded bg-sky-500/90 text-white text-[8px] font-mono font-bold pointer-events-none shadow"
                        title="Gladiator Shield: protected from capture for 1 turn"
                      >
                        SHD
                      </span>
                    )}

                    {customSquareBadges?.[sqLabel] && (() => {
                      const badge = customSquareBadges[sqLabel];
                      const tone = badge.tone || 'amber';
                      const style =
                        tone === 'locked'
                          ? { backgroundColor: 'rgba(17,24,39,0.92)', color: '#f8fafc', border: '1px solid rgba(255,255,255,0.35)' }
                          : tone === 'king'
                          ? { backgroundColor: '#7c3aed', color: '#ffffff', border: '1px solid rgba(255,255,255,0.55)' }
                          : tone === 'hint'
                          ? { backgroundColor: '#0ea5e9', color: '#ffffff', border: '1px solid rgba(255,255,255,0.55)' }
                          : { backgroundColor: '#f59e0b', color: '#1f2937', border: '1px solid rgba(255,255,255,0.55)' };
                      return (
                        <span
                          data-testid={`custom-square-badge-${sqLabel}`}
                          title={badge.title}
                          aria-label={badge.title || badge.text}
                          className="absolute bottom-0.5 left-0.5 z-30 min-w-[14px] h-[14px] sm:min-w-[16px] sm:h-[16px] px-1 rounded-full text-[8px] sm:text-[9px] font-mono font-extrabold flex items-center justify-center pointer-events-none shadow"
                          style={style}
                        >
                          {badge.text}
                        </span>
                      );
                    })()}

                    {piece && piece.absorbed && piece.absorbed.length > 0 && !isShielded && (
                      <span
                        className="absolute top-0.5 right-0.5 z-30 min-w-[14px] h-[14px] px-0.5 rounded-full bg-violet-600/90 text-white text-[8px] font-mono font-bold flex items-center justify-center pointer-events-none shadow"
                        title={`Absorbed abilities: ${piece.absorbed.map(a => a.toUpperCase()).join(', ')}`}
                      >
                        +{piece.absorbed.length}
                      </span>
                    )}

                    {isTargetLegal && !piece && !hasDuck && (
                      isElectricBoard ? (
                        <div className="legal-orb" />
                      ) : isSigBoard ? (
                        <div className="sig-legal-orb" />
                      ) : (
                        <div className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-slate-950/35 ring-1 ring-white/45 z-10 pointer-events-none" />
                      )
                    )}
                    {isTargetLegal && piece && !hasDuck && (
                      isElectricBoard ? (
                        <div className="legal-capture-ring" />
                      ) : isSigBoard ? (
                        <div className="sig-legal-capture-ring" />
                      ) : (
                        <div className="absolute inset-1 rounded-full border-[3px] border-slate-950/45 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.45)] z-10 pointer-events-none" />
                      )
                    )}

                    {hasDuck && (
                      <div
                        className={`w-full h-full ${isDenseCustom || hideBoardPlating ? 'p-0.5 sm:p-1' : 'p-1 sm:p-1.5'} flex items-center justify-center z-20 pointer-events-none`}
                      >
                        <ChessPieceIcon type="d" color="w" set={activePieceSet} />
                      </div>
                    )}

                    {isSettling && moveImpactFx !== 'off' && (
                      <div
                        key={`fx-custom-${moveNonce}`}
                        aria-hidden="true"
                        className={`absolute inset-1.5 rounded-lg border-2 pointer-events-none z-10 ${
                          moveImpactFx === 'arcade' ? 'animate-impact-arcade' : 'animate-impact-subtle'
                        }`}
                        style={{
                          borderColor:
                            customCheckSquare?.row === rIdx && customCheckSquare?.col === cIdx
                              ? '#f43f5e'
                              : 'var(--gm-accent)'
                        }}
                      />
                    )}

                    {piece && !hasDuck && (
                      <div
                        key={isSettling ? `settle-${moveNonce}` : 'idle'}
                        className={`${isElectricBoard ? 'piece-wrap ' : isSigBoard ? 'sig-piece-wrap ' : ''}w-full h-full ${isDenseCustom || hideBoardPlating ? 'p-0.5 sm:p-1' : 'p-1 sm:p-1.5'} flex items-center justify-center z-10 transition-opacity duration-100 ${
                          isBeingDraggedOrigin ? 'opacity-20' : ''
                        } ${
                          customGlideDelta
                            ? 'animate-piece-glide'
                            : isSettling
                            ? 'animate-piece-settle'
                            : ''
                        }`}
                        style={
                          customGlideDelta
                            ? ({
                                '--gm-glide-x': `${customGlideDelta.xPercent}%`,
                                '--gm-glide-y': `${customGlideDelta.yPercent}%`
                              } as React.CSSProperties)
                            : undefined
                        }
                      >
                        {blindfold ? (
                          <div className="w-2.5 h-2.5 rounded-full bg-current opacity-30" />
                        ) : (
                          <ChessPieceIcon
                            type={piece.type}
                            color={piece.color}
                            set={activePieceSet}
                            kingFinial={activeFinial}
                          />
                        )}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
          {customBoardOverlays?.palaceMode && customBoardOverlays.palaceMode !== 'none' && width >= 5 && height >= 8 && (
            <svg
              aria-hidden="true"
              className="absolute inset-0 w-full h-full pointer-events-none z-10 opacity-35"
              viewBox={`0 0 ${width} ${height}`}
              preserveAspectRatio="none"
            >
              {(() => {
                const palLeft = Math.floor((width - 3) / 2);
                const x1 = palLeft + 0.5;
                const x2 = palLeft + 2.5;
                return (
                  <>
                    <line x1={x1} y1={0.5} x2={x2} y2={2.5} stroke="#94a3b8" strokeWidth="0.06" strokeDasharray="0.18 0.14" />
                    <line x1={x2} y1={0.5} x2={x1} y2={2.5} stroke="#94a3b8" strokeWidth="0.06" strokeDasharray="0.18 0.14" />
                    <line x1={x1} y1={height - 2.5} x2={x2} y2={height - 0.5} stroke="#94a3b8" strokeWidth="0.06" strokeDasharray="0.18 0.14" />
                    <line x1={x2} y1={height - 2.5} x2={x1} y2={height - 0.5} stroke="#94a3b8" strokeWidth="0.06" strokeDasharray="0.18 0.14" />
                  </>
                );
              })()}
            </svg>
          )}
          <div
            ref={hoverTargetRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 z-20 ring-2 ring-inset ring-white/80 opacity-0"
            style={{ willChange: 'transform' }}
          />
          {(bestMoveArrow || multiPvArrows.length > 0 || pendingMoveHighlight || userArrows.length > 0) && (
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none z-20"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <defs>
                <marker
                  id={`custom-arrowhead-${arrowMarkerId}`}
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.5"
                  refY="2"
                  orient="auto"
                >
                  <polygon points="0 0, 4 2, 0 4" fill="var(--gm-accent)" />
                </marker>
                <marker
                  id={`custom-arrowhead-amber-${arrowMarkerId}`}
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.5"
                  refY="2"
                  orient="auto"
                >
                  <polygon points="0 0, 4 2, 0 4" fill="#f59e0b" />
                </marker>
                <marker
                  id={`custom-arrowhead-emerald-${arrowMarkerId}`}
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.5"
                  refY="2"
                  orient="auto"
                >
                  <polygon points="0 0, 4 2, 0 4" fill="#10b981" />
                </marker>
                <marker
                  id={`custom-arrowhead-crimson-${arrowMarkerId}`}
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.5"
                  refY="2"
                  orient="auto"
                >
                  <polygon points="0 0, 4 2, 0 4" fill="#f43f5e" />
                </marker>
                <marker
                  id={`custom-arrowhead-sky-${arrowMarkerId}`}
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.5"
                  refY="2"
                  orient="auto"
                >
                  <polygon points="0 0, 4 2, 0 4" fill="#38bdf8" />
                </marker>
                {multiPvArrows.map((pv, idx) => (
                  <marker
                    key={`custom-pv-marker-${idx}`}
                    id={`custom-arrowhead-pv-${idx}-${arrowMarkerId}`}
                    markerWidth="4"
                    markerHeight="4"
                    refX="2.5"
                    refY="2"
                    orient="auto"
                  >
                    <polygon points="0 0, 4 2, 0 4" fill={pv.color ?? '#4E78C9'} />
                  </marker>
                ))}
              </defs>

              {userArrows.map((arrow, idx) => {
                const start = getCustomSquareGridCoords(arrow.from);
                const end = getCustomSquareGridCoords(arrow.to);
                if (!start || !end) return null;
                const slug = annotationMarkerSlug(arrow.color);
                return (
                  <line
                    key={`custom-user-${idx}`}
                    x1={start.x}
                    y1={start.y}
                    x2={end.x}
                    y2={end.y}
                    stroke={arrow.color}
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    opacity="0.86"
                    markerEnd={`url(#custom-arrowhead-${slug}-${arrowMarkerId})`}
                  />
                );
              })}

              {pendingMoveHighlight && (() => {
                const start = getCustomSquareGridCoords(pendingMoveHighlight.from);
                const end = getCustomSquareGridCoords(pendingMoveHighlight.to);
                if (!start || !end) return null;
                return (
                  <line
                    x1={start.x}
                    y1={start.y}
                    x2={end.x}
                    y2={end.y}
                    stroke="#f59e0b"
                    strokeWidth="2.4"
                    strokeDasharray="2.4 1.6"
                    strokeLinecap="round"
                    opacity="0.95"
                    markerEnd={`url(#custom-arrowhead-amber-${arrowMarkerId})`}
                  />
                );
              })()}

              {multiPvArrows.length > 0
                ? [...multiPvArrows].reverse().map((pv, revIdx) => {
                    const idx = multiPvArrows.length - 1 - revIdx;
                    const start = getCustomSquareGridCoords(pv.from);
                    const end = getCustomSquareGridCoords(pv.to);
                    if (!start || !end) return null;
                    return (
                      <line
                        key={`custom-pv-${idx}-${pv.from}-${pv.to}`}
                        x1={start.x}
                        y1={start.y}
                        x2={end.x}
                        y2={end.y}
                        stroke={pv.color ?? '#4E78C9'}
                        strokeWidth={pv.width ?? (idx === 0 ? 2.4 : 1.7)}
                        strokeLinecap="round"
                        opacity={pv.opacity ?? (idx === 0 ? 0.9 : 0.65)}
                        markerEnd={`url(#custom-arrowhead-pv-${idx}-${arrowMarkerId})`}
                      />
                    );
                  })
                : bestMoveArrow && (() => {
                    const start = getCustomSquareGridCoords(bestMoveArrow.from);
                    const end = getCustomSquareGridCoords(bestMoveArrow.to);
                    if (!start || !end) return null;
                    return (
                      <line
                        x1={start.x}
                        y1={start.y}
                        x2={end.x}
                        y2={end.y}
                        stroke="var(--gm-accent)"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                        opacity="0.88"
                        markerEnd={`url(#custom-arrowhead-${arrowMarkerId})`}
                      />
                    );
                  })()}
            </svg>
          )}
          </div>,
          {
            cols: width,
            rows: height,
            rankLabels: rowIndices.map(rIdx => String(height - rIdx)),
            fileLabels: colIndices.map(cIdx => String.fromCharCode(65 + cIdx)),
            selectedRank: selectedCustomPos ? String(height - selectedCustomPos.row) : null,
            selectedFile: selectedCustomPos ? String.fromCharCode(65 + selectedCustomPos.col) : null,
            aspectRatio: `${width} / ${height}`,
            outsideCoordsNode:
              activeCoordMode === 'outside' ? (
                <>
                  <div className="absolute left-0 top-[18px] bottom-[18px] w-[18px] flex flex-col justify-around items-center pointer-events-none">
                    {rowIndices.map(rIdx => (
                      <span
                        key={rIdx}
                        className="text-[9px] font-mono font-bold leading-none opacity-85"
                        style={{ color: activeFrame ? '#f1f5f9' : 'var(--gm-text)' }}
                      >
                        {height - rIdx}
                      </span>
                    ))}
                  </div>
                  <div className="absolute bottom-0 left-[18px] right-[18px] h-[18px] flex justify-around items-center pointer-events-none">
                    {colIndices.map(cIdx => (
                      <span
                        key={cIdx}
                        className="text-[9px] font-mono font-bold leading-none opacity-85"
                        style={{ color: activeFrame ? '#f1f5f9' : 'var(--gm-text)' }}
                      >
                        {String.fromCharCode(97 + cIdx)}
                      </span>
                    ))}
                  </div>
                </>
              ) : null
          }
        )}
        {renderFloatingDragPiece()}
        {renderTapAnnotationBar()}
        {keyboardControlEnabled && keyboardCursor && (
          <div className="mt-1.5 flex items-center justify-center gap-2 text-[11px] font-mono" style={{ color: 'var(--gm-muted)' }}>
            <span>Key Cursor:</span>
            <span className="font-bold" style={{ color: 'var(--gm-accent)' }}>
              {coordsToSquare(keyboardCursor.row, keyboardCursor.col, height)}
            </span>
            <span>· Arrows / WASD · Space / Enter</span>
          </div>
        )}
      </div>
    );
  }

  // ========================
  // 2. STANDARD 8x8 MODE
  // ========================
  if (!chess) return null;

  const board = chess.board();

  let kingInCheckSquare: Square | null = null;
  if (chess.inCheck()) {
    const turn = chess.turn();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          kingInCheckSquare = (String.fromCharCode(97 + c) + (8 - r)) as Square;
          break;
        }
      }
      if (kingInCheckSquare) break;
    }
  }

  const handleSquareClick = (square: Square) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (handleTapAnnotateSquare(square)) {
      return;
    }
    if (Object.keys(highlightedSquares).length > 0 || userArrows.length > 0) {
      setHighlightedSquares({});
      setUserArrows([]);
    }

    if (isPlacingDuck) {
      if (!chess.get(square) && square !== duckSquare) {
        onPlaceDuck?.(square);
      }
      return;
    }

    if (pendingDropTargets && !disabled) {
      if (pendingDropTargets.has(square)) {
        setSelectedSquare(null);
        setLegalMoves([]);
        onDropPiece?.(square);
        return;
      }
    }

    if (inputMethod === 'drag') return;

    if (justSelectedOnPointerDownRef.current === square) {
      justSelectedOnPointerDownRef.current = null;
      return;
    }
    justSelectedOnPointerDownRef.current = null;

    if (canPremoveNow && playerColor) {
      if (premoveSelectedSq) {
        if (premoveSelectedSq === square) {
          setPremoveSelectedSq(null);
          setPremoveTargets([]);
          return;
        }
        if (premoveTargets.includes(square)) {
          commitStandardMoveOrPromo(premoveSelectedSq, square, true);
          setPremoveSelectedSq(null);
          setPremoveTargets([]);
          return;
        }
      }

      const vPiece = virtualBoard[square];
      if (vPiece && vPiece.color === playerColor) {
        setPremoveSelectedSq(square);
        setPremoveTargets(getPseudoPremoveTargets(virtualBoard, square, playerColor));
      } else {
        const hadSelected = Boolean(premoveSelectedSq);
        setPremoveSelectedSq(null);
        setPremoveTargets([]);
        if (!hadSelected && premoves.length > 0) {
          onCancelPremoves?.();
        }
      }
      return;
    }

    if (disabled) return;

    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null);
        setLegalMoves([]);
        return;
      }

      const matchMove = legalMoves.find(m => m.to === square);
      if (matchMove) {
        commitStandardMoveOrPromo(selectedSquare, square, false);
        setSelectedSquare(null);
        setLegalMoves([]);
        return;
      }
    }

    const piece = chess.get(square);
    if (piece && piece.color === chess.turn()) {
      setSelectedSquare(square);
      const moves = chess.moves({ square, verbose: true });
      const filtered = duckSquare ? moves.filter(m => m.to !== duckSquare) : moves;
      setLegalMoves(filtered);
    } else {
      setSelectedSquare(null);
      setLegalMoves([]);
    }
  };

  const handleStandardPointerDown = (square: Square, e: React.PointerEvent) => {
    suppressNextClickRef.current = false;
    justSelectedOnPointerDownRef.current = null;

    if (e.button === 2) {
      handleRightPointerDown(square);
      return;
    }
    if (activeAnnotationTool !== 'off') return;
    if (e.button !== 0 || isPlacingDuck || inputMethod === 'click') return;

    const rect = boardGridRef.current?.getBoundingClientRect();
    const cellW = rect ? rect.width / 8 : 58;
    const cellH = rect ? rect.height / 8 : 58;
    const pieceWidth = cellW * 0.92;
    const pieceHeight = cellH * 0.92;

    if (canPremoveNow && playerColor) {
      const vPiece = virtualBoard[square];
      if (!vPiece || vPiece.color !== playerColor) return;
      if (premoveSelectedSq !== square) {
        justSelectedOnPointerDownRef.current = square;
      }
      setPremoveSelectedSq(square);
      setPremoveTargets(getPseudoPremoveTargets(virtualBoard, square, playerColor));
      beginDragCandidate({
        pieceType: vPiece.type,
        pieceColor: vPiece.color,
        fromSquare: square,
        startX: e.clientX,
        startY: e.clientY,
        isDragging: false,
        pieceWidth,
        pieceHeight,
        touchOffsetPx: e.pointerType === 'touch' ? Math.round(pieceHeight * 0.65) : 0,
        isPremoveDrag: true
      });
      return;
    }

    if (disabled) return;
    const piece = chess.get(square);
    if (!piece || piece.color !== chess.turn()) return;

    const moves = chess.moves({ square, verbose: true });
    const filtered = duckSquare ? moves.filter(m => m.to !== duckSquare) : moves;
    if (selectedSquare !== square) {
      justSelectedOnPointerDownRef.current = square;
    }
    setSelectedSquare(square);
    setLegalMoves(filtered);

    beginDragCandidate({
      pieceType: piece.type as PieceType,
      pieceColor: piece.color as PieceColor,
      fromSquare: square,
      startX: e.clientX,
      startY: e.clientY,
      isDragging: false,
      pieceWidth,
      pieceHeight,
      touchOffsetPx: e.pointerType === 'touch' ? Math.round(pieceHeight * 0.65) : 0,
      isPremoveDrag: false
    });
  };

  const ranks = isFlipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const files = isFlipped ? ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'] : ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  const getSquareGridCoords = (sq: string) => {
    if (!sq || sq.length < 2) return null;
    const file = sq[0];
    const rank = parseInt(sq.slice(1), 10);
    const colIdx = files.indexOf(file);
    const rowIdx = ranks.indexOf(rank);
    if (colIdx < 0 || rowIdx < 0) return null;
    return { x: colIdx * 12.5 + 6.25, y: rowIdx * 12.5 + 6.25 };
  };

  const showVirtualPieces = canPremoveNow && premoves.length > 0;

  return (
    <div
      ref={boardContainerRef}
      className={`relative flex flex-col items-center ${resolvedExactPx ? 'shrink-0' : 'w-full'} ${isActivelyDragging ? 'chess-board-dragging' : ''}`}
      style={{
        ...(resolvedExactPx ? { width: `${resolvedExactPx}px`, maxWidth: boardMaxWidth } : { maxWidth: boardMaxWidth }),
        ...(boardCssVars || {})
      }}
    >

      {isPlacingDuck && (
        <div
          className="mb-2 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 shadow-md"
          style={{
            backgroundColor: 'var(--gm-accent)',
            color: 'var(--gm-accent-text)'
          }}
        >
          <span className="w-4 h-4">
            <ChessPieceIcon type="d" color="w" set={activePieceSet} />
          </span>
          <span>Place the Rubber Duck on any empty square</span>
        </div>
      )}

      {renderBoardShell(
        <div className={`relative w-full h-full ${isSigChassisActive ? '' : edgeToEdge ? 'rounded-none sm:rounded-lg' : 'rounded-lg'} overflow-hidden`}>
        <BoardParticleCanvas ref={particleCanvasRef} impactMode={moveImpactFx} />
        <div
          ref={boardGridRef}
          className={`${isElectricBoard ? 'board-grid ' : isSigBoard ? 'sig-grid ' : ''}grid grid-cols-8 grid-rows-8 w-full h-full`}
          role="grid"
          aria-label="Chess Board"
          onPointerLeave={() => {
            if (isSigChassisActive) setHoveredCoord(null);
          }}
        >
          {ranks.map((rank, rIdx) =>
            files.map((file, fIdx) => {
              const square = `${file}${rank}` as Square;
              const isDark = (rIdx + fIdx) % 2 === 1;
              const isFogged = Boolean(fogVisibleSquares && !fogVisibleSquares.has(square));

              const realPiece = chess.get(square);
              const displayedPiece = isFogged
                ? undefined
                : showVirtualPieces
                ? virtualBoard[square]
                : realPiece;
              const isGhostVirtualPiece =
                !isFogged &&
                showVirtualPieces &&
                displayedPiece &&
                (!realPiece || realPiece.type !== displayedPiece.type || realPiece.color !== displayedPiece.color);

              const premoveStepsForTo = premoves
                .map((p, idx) => (p.to === square ? idx + 1 : -1))
                .filter(n => n > 0);
              const isPremoveFrom = premoves.some(p => p.from === square);
              const isPremoveTo = premoveStepsForTo.length > 0;

              const isSelected = selectedSquare === square || premoveSelectedSq === square;
              const stdRow = 8 - rank;
              const stdCol = FILES.indexOf(file as (typeof FILES)[number]);
              const isKeyCursor =
                keyboardControlEnabled && keyboardCursor?.row === stdRow && keyboardCursor?.col === stdCol;
              const isLastMoveSquare = !isFogged && lastMove && (lastMove.from === square || lastMove.to === square);
              const isSettling = !reduceMotion && !isFogged && lastMove?.to === square;
              const stdGlideDelta =
                isSettling && lastMove && skipGlideNonce !== moveNonce
                  ? computePieceGlideOffsetPercent(lastMove.from, lastMove.to, isFlipped)
                  : null;
              const isBeingDraggedOrigin = dragState?.isDragging && dragState.fromSquare === square;

              const isDropTarget = Boolean(!disabled && pendingDropTargets?.has(square));
              const isTargetLegal =
                isDropTarget ||
                (highlightLegal &&
                  (canPremoveNow
                    ? premoveTargets.includes(square)
                    : legalMoves.some(m => m.to === square)));
              const isKingInCheck = !isFogged && kingInCheckSquare === square;
              const isThreatened = !isFogged && !isKingInCheck && threatenedSquares.includes(square);
              const hasDuck = !isFogged && duckSquare === square;

              const showRankLabel = !isSigChassisActive && activeCoordMode === 'inside' && fIdx === 0;
              const showFileLabel = !isSigChassisActive && activeCoordMode === 'inside' && rIdx === 7;

              const pieceDescription = isFogged
                ? 'hidden by fog of war'
                : displayedPiece
                ? `${displayedPiece.color === 'w' ? 'White' : 'Black'} ${displayedPiece.type.toUpperCase()}`
                : 'empty';

              const squareStateClass = isElectricBoard
                ? isPremoveTo || isPremoveFrom
                  ? `square ${isDark ? 'chess-sq-premove-dark' : 'chess-sq-premove-light'}${isKingInCheck ? ' in-check' : ''}`
                  : `square ${isDark ? 'dark' : 'light'}${isSelected ? ' selected' : ''}${isLastMoveSquare ? ' last-move' : ''}${isKingInCheck ? ' in-check' : ''}`
                : isSigBoard
                ? isPremoveTo || isPremoveFrom
                  ? `sig-sq ${isDark ? 'chess-sq-premove-dark' : 'chess-sq-premove-light'}${isKingInCheck ? ' sig-in-check' : ''}`
                  : `sig-sq ${isDark ? 'sig-dark' : 'sig-light'}${isSelected ? ' sig-selected' : ''}${isLastMoveSquare ? ' sig-last-move' : ''}${isKingInCheck ? ' sig-in-check' : ''}`
                : isSelected
                ? 'chess-sq-selected'
                : isPremoveTo || isPremoveFrom
                ? isDark
                  ? 'chess-sq-premove-dark'
                  : 'chess-sq-premove-light'
                : isLastMoveSquare
                ? 'chess-sq-lastmove'
                : isDark
                ? 'chess-sq-dark'
                : 'chess-sq-light';

              const isPendingMoveSq =
                !isFogged &&
                Boolean(
                  pendingMoveHighlight &&
                    (pendingMoveHighlight.from === square || pendingMoveHighlight.to === square)
                );
              const isTapArrowOriginSq = tapArrowOrigin === square;

              return (
                <button
                  key={square}
                  type="button"
                  data-square={square}
                  onPointerEnter={() => {
                    if (isSigChassisActive && !isActivelyDragging) {
                      setHoveredCoord({
                        file: file.toUpperCase(),
                        rank: String(rank)
                      });
                    }
                  }}
                  onPointerDown={e => handleStandardPointerDown(square, e)}
                  onPointerUp={e => {
                    if (e.button === 2) handleRightPointerUp(square, e);
                  }}
                  onClick={() => {
                    if (keyboardControlEnabled) setKeyboardCursor({ row: stdRow, col: stdCol });
                    handleSquareClick(square);
                  }}
                  aria-label={`Square ${square}, ${pieceDescription}${isTargetLegal ? ', legal move target' : ''}${
                    isPremoveTo ? `, premove ${premoveStepsForTo.join(',')}` : ''
                  }${isThreatened ? ', threatened piece' : ''}${isPendingMoveSq ? ', pending confirmation' : ''}`}
                  className={`chess-square-btn ${squareStateClass} relative flex items-center justify-center focus:outline-none focus:z-20 ${
                    isSelected && !isSigBoard ? 'ring-2 ring-inset ring-emerald-300 z-10' : ''
                  } ${isPendingMoveSq ? 'ring-2 ring-inset ring-amber-400 z-20' : ''} ${
                    isTapArrowOriginSq ? 'ring-2 ring-inset ring-sky-400 z-20' : ''
                  } ${isKeyCursor ? 'ring-2 ring-inset ring-sky-400 z-20' : ''} ${
                    isThreatened ? 'ring-2 ring-inset ring-amber-400/90' : ''
                  } ${
                    isKingInCheck && !isSigBoard ? 'ring-3 ring-inset ring-rose-500' : ''
                  }`}
                >
                  {isKingInCheck && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none z-0"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(239,68,68,0.85) 0%, rgba(220,38,38,0.45) 52%, transparent 76%)'
                      }}
                    />
                  )}
                  {isPremoveFrom && !displayedPiece && !isPremoveTo && (
                    <div
                      aria-hidden="true"
                      data-premove-origin={square}
                      className="absolute inset-1.5 rounded-lg border border-dashed border-rose-300/70 pointer-events-none z-0"
                    />
                  )}
                  {isGhostVirtualPiece && (
                    <div
                      aria-hidden="true"
                      data-premove-ghost="true"
                      className="absolute inset-1 rounded-lg border-2 border-dashed border-rose-400/75 pointer-events-none z-20"
                    />
                  )}
                  {isPendingMoveSq && (
                    <div className="absolute inset-0 pointer-events-none z-0 bg-amber-400/20" />
                  )}
                  {highlightedSquares[square] && (
                    <div
                      className="absolute inset-0 pointer-events-none z-0 opacity-45"
                      style={{ backgroundColor: highlightedSquares[square] }}
                    />
                  )}

                  {showRankLabel && (
                    <span
                      className={`${isDark ? 'chess-coord-dark' : 'chess-coord-light'} absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-bold select-none pointer-events-none opacity-85 font-mono z-30`}
                    >
                      {rank}
                    </span>
                  )}
                  {showFileLabel && (
                    <span
                      className={`${isDark ? 'chess-coord-dark' : 'chess-coord-light'} absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-bold select-none pointer-events-none opacity-85 font-mono z-30`}
                    >
                      {file}
                    </span>
                  )}

                  {!isFogged && moveClassification && moveClassification.square === square && !isPremoveTo && (
                    <MoveClassificationBadge type={moveClassification.type} variant="board" />
                  )}

                  {isThreatened &&
                    !isPremoveTo &&
                    !(moveClassification && moveClassification.square === square) && (
                    <span
                      className="absolute top-0.5 right-0.5 z-30 w-[14px] h-[14px] rounded-full bg-amber-500 text-slate-950 text-[9px] font-mono font-extrabold flex items-center justify-center shadow pointer-events-none"
                      title="Piece is hanging or under attack"
                    >
                      !
                    </span>
                  )}

                  {isPremoveTo && (
                    <span
                      data-testid={`premove-badge-${square}`}
                      className="absolute top-0.5 right-0.5 z-30 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-mono font-bold flex items-center justify-center shadow pointer-events-none"
                    >
                      {premoveStepsForTo.join(',')}
                    </span>
                  )}

                  {isTargetLegal && !displayedPiece && (
                    isElectricBoard && !canPremoveNow && !isFogged ? (
                      <div className="legal-orb" />
                    ) : isSigBoard && !canPremoveNow && !isFogged ? (
                      <div className="sig-legal-orb" />
                    ) : (
                      <div
                        className={`w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full z-20 pointer-events-none ${
                          canPremoveNow
                            ? 'bg-rose-400/55 ring-1 ring-rose-200/60'
                            : isFogged
                            ? 'bg-sky-300/60 ring-1 ring-white/50'
                            : 'bg-slate-950/35 ring-1 ring-white/45'
                        }`}
                      />
                    )
                  )}
                  {isTargetLegal && displayedPiece && (
                    isElectricBoard && !canPremoveNow ? (
                      <div className="legal-capture-ring" />
                    ) : isSigBoard && !canPremoveNow ? (
                      <div className="sig-legal-capture-ring" />
                    ) : (
                      <div
                        className={`absolute inset-1 rounded-full border-[3px] z-20 pointer-events-none ${
                          canPremoveNow
                            ? 'border-rose-400/80 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.35)]'
                            : 'border-slate-950/45 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.45)]'
                        }`}
                      />
                    )
                  )}

                  {hasDuck && (
                    <div
                      className={`w-full h-full ${hideBoardPlating ? 'p-0.5 sm:p-1' : 'p-1 sm:p-1.5'} flex items-center justify-center z-20 pointer-events-none`}
                      title="Rubber Duck (Obstruction)"
                    >
                      <ChessPieceIcon type="d" color="w" set={activePieceSet} />
                    </div>
                  )}

                  {isSettling && moveImpactFx !== 'off' && (
                    <>
                      <div
                        key={`fx-std-${moveNonce}`}
                        aria-hidden="true"
                        className={`absolute inset-1 rounded-lg border-2 pointer-events-none z-10 ${
                          moveImpactFx === 'arcade' ? 'animate-impact-arcade' : 'animate-impact-subtle'
                        }`}
                        style={{
                          borderColor: isKingInCheck
                            ? '#f43f5e'
                            : lastMove && 'captured' in lastMove && lastMove.captured
                            ? '#f59e0b'
                            : 'var(--gm-accent)'
                        }}
                      />
                      {moveImpactFx === 'arcade' && ((lastMove && 'captured' in lastMove && lastMove.captured) || isKingInCheck || (lastMove && 'promotion' in lastMove && lastMove.promotion)) && (
                        <div
                          key={`fx-std-ring2-${moveNonce}`}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-xl border border-dashed pointer-events-none z-10 animate-impact-subtle"
                          style={{
                            borderColor: isKingInCheck ? '#f43f5e' : '#fbbf24'
                          }}
                        />
                      )}
                    </>
                  )}

                  {displayedPiece && !hasDuck && (
                    <div
                      key={isSettling ? `settle-${moveNonce}` : 'idle'}
                      data-premove-piece-ghost={isGhostVirtualPiece ? 'true' : undefined}
                      className={`${isElectricBoard ? 'piece-wrap ' : isSigBoard ? 'sig-piece-wrap ' : ''}w-full h-full ${hideBoardPlating ? 'p-0.5 sm:p-1' : 'p-1 sm:p-1.5'} flex items-center justify-center z-10 transition-opacity duration-100 ${
                        isBeingDraggedOrigin ? 'opacity-20' : isGhostVirtualPiece ? 'opacity-65' : ''
                      } ${
                        stdGlideDelta
                          ? 'animate-piece-glide'
                          : isSettling
                          ? 'animate-piece-settle'
                          : ''
                      }`}
                      style={
                        stdGlideDelta
                          ? ({
                              '--gm-glide-x': `${stdGlideDelta.xPercent}%`,
                              '--gm-glide-y': `${stdGlideDelta.yPercent}%`
                            } as React.CSSProperties)
                          : undefined
                      }
                    >
                      {blindfold ? (
                        <div className="w-2.5 h-2.5 rounded-full bg-current opacity-30" />
                      ) : (
                        <ChessPieceIcon
                          type={displayedPiece.type as PieceType}
                          color={displayedPiece.color as PieceColor}
                          set={activePieceSet}
                          kingFinial={activeFinial}
                        />
                      )}
                    </div>
                  )}

                  {isFogged && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none z-10"
                      style={{
                        background: isDark
                          ? 'radial-gradient(circle at 35% 35%, rgba(30,41,59,0.78), rgba(15,23,42,0.9))'
                          : 'radial-gradient(circle at 35% 35%, rgba(51,65,85,0.72), rgba(15,23,42,0.86))'
                      }}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
        <div
          ref={hoverTargetRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-20 ring-2 ring-inset ring-white/80 opacity-0"
          style={{ willChange: 'transform' }}
        />

        {/* Interactive Promotion Picker Modal when Auto-Queen is OFF */}
        {pendingPromotion && (
          <div
            className="absolute inset-0 z-40 bg-black/68 flex items-center justify-center p-4"
            onClick={() => setPendingPromotion(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Choose promotion piece"
              className="rounded-xl p-3 border shadow-2xl flex flex-col items-center gap-2 max-w-[92%]"
              style={{
                backgroundColor: 'var(--gm-card)',
                borderColor: 'var(--gm-border)',
                color: 'var(--gm-text)'
              }}
              onClick={e => e.stopPropagation()}
            >
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--gm-text-2)' }}>
                Promote Pawn ({(pendingPromotion.kind === 'standard' ? pendingPromotion.to : pendingPromotion.label).toUpperCase()})
              </span>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {pendingPromotion.kind === 'standard'
                  ? pendingPromotion.options.map(promoType => (
                      <button
                        key={promoType}
                        type="button"
                        aria-label={`Promote to ${PROMO_PIECE_LABELS[promoType] || promoType.toUpperCase()}`}
                        title={PROMO_PIECE_LABELS[promoType] || promoType.toUpperCase()}
                        onClick={() => {
                          const req = pendingPromotion;
                          setPendingPromotion(null);
                          if (req.isPremove) {
                            onQueuePremove?.({ from: req.from, to: req.to, promotion: promoType });
                          } else {
                            onMakeMove?.({ from: req.from, to: req.to, promotion: promoType });
                          }
                        }}
                        className="w-12 h-12 rounded-lg border p-1.5 transition-transform hover:scale-105 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--gm-card-2)',
                          borderColor: 'var(--gm-border)'
                        }}
                      >
                        <ChessPieceIcon
                          type={promoType}
                          color={pendingPromotion.color}
                          set={activePieceSet}
                          kingFinial={activeFinial}
                        />
                      </button>
                    ))
                  : pendingPromotion.moves.map(promoMove => {
                      const promoType = promoMove.promotion || 'q';
                      return (
                        <button
                          key={promoType}
                          type="button"
                          aria-label={`Promote to ${PROMO_PIECE_LABELS[promoType] || promoType.toUpperCase()}`}
                          title={PROMO_PIECE_LABELS[promoType] || promoType.toUpperCase()}
                          onClick={() => {
                            setPendingPromotion(null);
                            onCustomMove?.(promoMove);
                          }}
                          className="w-12 h-12 rounded-lg border p-1.5 transition-transform hover:scale-105 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--gm-card-2)',
                            borderColor: 'var(--gm-border)'
                          }}
                        >
                          <ChessPieceIcon
                            type={promoType}
                            color={pendingPromotion.color}
                            set={activePieceSet}
                            kingFinial={activeFinial}
                          />
                        </button>
                      );
                    })}
              </div>
            </div>
          </div>
        )}

        {/* Outside Coordinates Overlay Labels — rendered inside non-Electric shell via shellOpts */}

        {/* Unified SVG Overlay for Hint Arrow, Pending Move, Premove Chain Arrows & Right-Click Tactical Arrows */}
        {(bestMoveArrow || multiPvArrows.length > 0 || pendingMoveHighlight || premoves.length > 0 || userArrows.length > 0) && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none z-20"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <defs>
              <marker
                id={`arrowhead-${arrowMarkerId}`}
                markerWidth="4"
                markerHeight="4"
                refX="2.5"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="var(--gm-accent)" />
              </marker>
              <marker
                id={`arrowhead-premove-${arrowMarkerId}`}
                markerWidth="4"
                markerHeight="4"
                refX="2.5"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="#fb7185" />
              </marker>
              <marker
                id={`arrowhead-amber-${arrowMarkerId}`}
                markerWidth="4"
                markerHeight="4"
                refX="2.5"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="#f59e0b" />
              </marker>
              <marker
                id={`arrowhead-emerald-${arrowMarkerId}`}
                markerWidth="4"
                markerHeight="4"
                refX="2.5"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="#10b981" />
              </marker>
              <marker
                id={`arrowhead-crimson-${arrowMarkerId}`}
                markerWidth="4"
                markerHeight="4"
                refX="2.5"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="#f43f5e" />
              </marker>
              <marker
                id={`arrowhead-sky-${arrowMarkerId}`}
                markerWidth="4"
                markerHeight="4"
                refX="2.5"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="#38bdf8" />
              </marker>
              {multiPvArrows.map((pv, idx) => (
                <marker
                  key={`pv-marker-${idx}`}
                  id={`arrowhead-pv-${idx}-${arrowMarkerId}`}
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.5"
                  refY="2"
                  orient="auto"
                >
                  <polygon points="0 0, 4 2, 0 4" fill={pv.color ?? '#4E78C9'} />
                </marker>
              ))}
            </defs>

            {/* User Right-Click Drawn Arrows */}
            {userArrows.map((arrow, idx) => {
              const start = getSquareGridCoords(arrow.from);
              const end = getSquareGridCoords(arrow.to);
              if (!start || !end) return null;
              const slug = annotationMarkerSlug(arrow.color);
              return (
                <line
                  key={`user-${idx}`}
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke={arrow.color}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  opacity="0.86"
                  markerEnd={`url(#arrowhead-${slug}-${arrowMarkerId})`}
                />
              );
            })}

            {/* Pending Move Confirmation Preview Arrow */}
            {pendingMoveHighlight && (() => {
              const start = getSquareGridCoords(pendingMoveHighlight.from);
              const end = getSquareGridCoords(pendingMoveHighlight.to);
              if (!start || !end) return null;
              return (
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke="#f59e0b"
                  strokeWidth="2.4"
                  strokeDasharray="2.4 1.6"
                  strokeLinecap="round"
                  opacity="0.95"
                  markerEnd={`url(#arrowhead-amber-${arrowMarkerId})`}
                />
              );
            })()}

            {/* Queued Premoves Dashed Chain */}
            {premoves.map((pm, idx) => {
              const start = getSquareGridCoords(pm.from);
              const end = getSquareGridCoords(pm.to);
              if (!start || !end) return null;
              return (
                <line
                  key={`pm-${idx}`}
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke="#fb7185"
                  strokeWidth="1.9"
                  strokeDasharray="2.8 1.8"
                  strokeLinecap="round"
                  opacity="0.9"
                  markerEnd={`url(#arrowhead-premove-${arrowMarkerId})`}
                />
              );
            })}

            {/* Multi-PV Candidate Arrows or Single Hint Arrow */}
            {multiPvArrows.length > 0
              ? [...multiPvArrows].reverse().map((pv, revIdx) => {
                  const idx = multiPvArrows.length - 1 - revIdx;
                  if (
                    fogVisibleSquares &&
                    !(fogVisibleSquares.has(pv.to) && (!pv.from || pv.from.length === 1 || fogVisibleSquares.has(pv.from)))
                  ) {
                    return null;
                  }
                  const start = getSquareGridCoords(pv.from);
                  const end = getSquareGridCoords(pv.to);
                  if (!end) return null;
                  const stroke = pv.color ?? '#4E78C9';
                  if (!start) {
                    return (
                      <circle
                        key={`pv-drop-${idx}-${pv.to}`}
                        cx={end.x}
                        cy={end.y}
                        r="4.2"
                        fill="none"
                        stroke={stroke}
                        strokeWidth="1.8"
                        strokeDasharray="2 1.4"
                        opacity={pv.opacity ?? 0.85}
                      />
                    );
                  }
                  return (
                    <line
                      key={`pv-${idx}-${pv.from}-${pv.to}`}
                      x1={start.x}
                      y1={start.y}
                      x2={end.x}
                      y2={end.y}
                      stroke={stroke}
                      strokeWidth={pv.width ?? (idx === 0 ? 2.4 : 1.7)}
                      strokeLinecap="round"
                      opacity={pv.opacity ?? (idx === 0 ? 0.9 : 0.65)}
                      markerEnd={`url(#arrowhead-pv-${idx}-${arrowMarkerId})`}
                    />
                  );
                })
              : bestMoveArrow && (!fogVisibleSquares || (fogVisibleSquares.has(bestMoveArrow.to) && (!bestMoveArrow.from || bestMoveArrow.from.length === 1 || fogVisibleSquares.has(bestMoveArrow.from)))) && (() => {
                  const start = getSquareGridCoords(bestMoveArrow.from);
                  const end = getSquareGridCoords(bestMoveArrow.to);
                  if (!end) return null;
                  if (!start) {
                    return (
                      <circle
                        cx={end.x}
                        cy={end.y}
                        r="4.2"
                        fill="none"
                        stroke="var(--gm-accent)"
                        strokeWidth="1.8"
                        strokeDasharray="2 1.4"
                        opacity="0.9"
                      />
                    );
                  }
                  return (
                    <line
                      x1={start.x}
                      y1={start.y}
                      x2={end.x}
                      y2={end.y}
                      stroke="var(--gm-accent)"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      opacity="0.88"
                      markerEnd={`url(#arrowhead-${arrowMarkerId})`}
                    />
                  );
                })()}
          </svg>
        )}
        </div>,
        {
          cols: 8,
          rows: 8,
          rankLabels: ranks.map(r => String(r)),
          fileLabels: files.map(f => f.toUpperCase()),
          selectedRank: selectedSquare
            ? selectedSquare[1]
            : premoveSelectedSq
            ? premoveSelectedSq[1]
            : null,
          selectedFile: selectedSquare
            ? selectedSquare[0].toUpperCase()
            : premoveSelectedSq
            ? premoveSelectedSq[0].toUpperCase()
            : null,
          aspectRatio: '1 / 1',
          outsideCoordsNode:
            activeCoordMode === 'outside' ? (
              <>
                <div className="absolute left-0 top-[18px] bottom-[18px] w-[18px] flex flex-col justify-around items-center pointer-events-none">
                  {ranks.map(r => (
                    <span
                      key={r}
                      className="text-[9px] font-mono font-bold leading-none opacity-85"
                      style={{ color: activeFrame ? '#f1f5f9' : 'var(--gm-text)' }}
                    >
                      {r}
                    </span>
                  ))}
                </div>
                <div className="absolute bottom-0 left-[18px] right-[18px] h-[18px] flex justify-around items-center pointer-events-none">
                  {files.map(f => (
                    <span
                      key={f}
                      className="text-[9px] font-mono font-bold leading-none opacity-85"
                      style={{ color: activeFrame ? '#f1f5f9' : 'var(--gm-text)' }}
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </>
            ) : null
        }
      )}
      {renderFloatingDragPiece()}
      {renderTapAnnotationBar()}
      {canPremoveNow && premoves.length > 0 && onCancelPremoves && !disabled && (
        <div className="mt-1.5 flex items-center justify-center">
          <button
            type="button"
            onClick={onCancelPremoves}
            data-testid="cancel-premoves-btn"
            className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition hover:opacity-90 inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--gm-card)',
              borderColor: 'rgba(244,63,94,0.45)',
              color: 'var(--gm-text)'
            }}
          >
            <span className="inline-block w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" />
            <span>Clear Premoves ({premoves.length})</span>
            <span className="text-[10px] font-mono opacity-75">Right-click or Esc</span>
          </button>
        </div>
      )}
      {keyboardControlEnabled && keyboardCursor && (
        <div className="mt-1.5 flex items-center justify-center gap-2 text-[11px] font-mono" style={{ color: 'var(--gm-muted)' }}>
          <span>Key Cursor:</span>
          <span className="font-bold" style={{ color: 'var(--gm-accent)' }}>
            {`${FILES[keyboardCursor.col]}${8 - keyboardCursor.row}`}
          </span>
          <span>· Arrows / WASD · Space / Enter</span>
        </div>
      )}
    </div>
  );
});

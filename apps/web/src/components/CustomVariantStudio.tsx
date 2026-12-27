import React, { useState, useEffect, useRef } from 'react';
import {
  PieceType,
  PieceColor,
  CustomVariantConfig,
  CustomBoardSquare
} from '../types/chess';
import {
  ALL_CUSTOM_PIECE_DEFS,
  DEFAULT_CUSTOM_PRESETS,
  CustomGameState,
  CustomMove,
  createCustomGameState,
  chooseSmartDuckPos,
  getAllLegalMoves,
  executeCustomMove,
  getCustomAIMove,
  coordsToSquare,
  evaluateCustomBoard,
  collectPiecesUsed,
  variantToCustomConfig,
  findKingPosition,
  isKingInCheck,
  fenToGrid,
  gridToFen
} from '../engine/customVariantEngine';
import { engineGetCustomAIMove } from '../engine/engineClient';
import { CHESS_VARIANTS } from '../engine/variants';
import { ChessPieceIcon } from './ChessPieces';
import { MobileBottomSheet } from './MobileNativeUI';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { Skeleton } from './ui/Skeleton';
import {
  Sliders,
  Play,
  RotateCcw,
  Save,
  Trash2,
  Sparkles,
  Swords,
  Plus,
  Check,
  FlipVertical2,
  Trophy,
  Eraser,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Tag
} from 'lucide-react';

interface CustomVariantStudioProps {
  initialVariantConfig?: CustomVariantConfig | null;
  onBackToVariants?: () => void;
  onPlayInMainArena?: (config: CustomVariantConfig) => void;
}

const SavedMiniBoard: React.FC<{ config: CustomVariantConfig; sizePx?: number }> = React.memo(
  ({ config, sizePx = 52 }) => {
    const { boardTheme, pieceSet, settings } = useAppTheme();
    const w = config.boardWidth;
    const h = config.boardHeight;
    const aspect = w / h;
    const widthPx = aspect >= 1 ? sizePx : Math.round(sizePx * aspect);
    const heightPx = aspect >= 1 ? Math.round(sizePx / aspect) : sizePx;

    return (
      <div
        className="rounded-lg overflow-hidden border shrink-0 select-none"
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
            return (
              <div
                key={`${r}-${c}`}
                className="flex items-center justify-center"
                style={{ backgroundColor: isDark ? boardTheme.darkHex : boardTheme.lightHex }}
              >
                {cell && (
                  <div className="w-[82%] h-[82%] flex items-center justify-center">
                    <ChessPieceIcon
                      type={cell.type}
                      color={cell.color}
                      set={pieceSet}
                      kingFinial={settings.kingFinial || 'crescent'}
                    />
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

SavedMiniBoard.displayName = 'SavedMiniBoard';

export const CustomVariantStudio: React.FC<CustomVariantStudioProps> = ({
  initialVariantConfig = null,
  onPlayInMainArena
}) => {
  const { theme, boardTheme, pieceSet, settings } = useAppTheme();
  const autoQueen = settings.autoQueen === true;
  const viewRef = useSpatialView<HTMLDivElement>();

  const [savedVariants, setSavedVariants] = useState<CustomVariantConfig[]>(() => {
    try {
      const saved = localStorage.getItem('gm_chess_custom_variants');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return DEFAULT_CUSTOM_PRESETS;
  });

  const [currentVariant, setCurrentVariant] = useState<CustomVariantConfig>(() =>
    initialVariantConfig || DEFAULT_CUSTOM_PRESETS[0]
  );
  const [activeTab, setActiveTab] = useState<'editor' | 'play' | 'library'>('editor');
  const [openAccordion, setOpenAccordion] = useState<'palette' | 'rules' | 'identity' | null>(null);
  const [isPieceDrawerOpen, setIsPieceDrawerOpen] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  const [paletteColor, setPaletteColor] = useState<PieceColor>('w');
  const [selectedPieceType, setSelectedPieceType] = useState<PieceType | 'eraser'>('e');

  // Test Play state
  const [playState, setPlayState] = useState<CustomGameState | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<{ row: number; col: number } | null>(null);
  const [playLegalMoves, setPlayLegalMoves] = useState<CustomMove[]>([]);
  const [isAIThinking, setIsAIThinking] = useState<boolean>(false);
  const [aiEnabled, setAiEnabled] = useState<boolean>(true);
  const [isPlacingDuck, setIsPlacingDuck] = useState<boolean>(false);
  const [selectedPlayDropPiece, setSelectedPlayDropPiece] = useState<PieceType | null>(null);
  const [pendingPlayPromotion, setPendingPlayPromotion] = useState<{
    moves: CustomMove[];
    label: string;
    color: PieceColor;
  } | null>(null);
  const [fenDraft, setFenDraft] = useState<string>('');
  const [fenFeedback, setFenFeedback] = useState<string | null>(null);
  const aiTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const studioGenRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (initialVariantConfig) {
      if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
      studioGenRef.current += 1;
      setIsAIThinking(false);
      setPendingPlayPromotion(null);
      setCurrentVariant(initialVariantConfig);
      setActiveTab('editor');
    }
  }, [initialVariantConfig]);

  useEffect(() => {
    try {
      localStorage.setItem('gm_chess_custom_variants', JSON.stringify(savedVariants));
    } catch {
      // ignore
    }
  }, [savedVariants]);

  const handleResizeGrid = (newWidth: number, newHeight: number) => {
    newWidth = Math.max(3, Math.min(12, newWidth));
    newHeight = Math.max(3, Math.min(12, newHeight));

    const nextGrid: (CustomBoardSquare | null)[][] = [];
    for (let r = 0; r < newHeight; r++) {
      const row: (CustomBoardSquare | null)[] = [];
      for (let c = 0; c < newWidth; c++) {
        if (currentVariant.grid[r] && currentVariant.grid[r][c]) {
          row.push(currentVariant.grid[r][c]);
        } else {
          row.push(null);
        }
      }
      nextGrid.push(row);
    }

    setCurrentVariant(prev => ({
      ...prev,
      boardWidth: newWidth,
      boardHeight: newHeight,
      grid: nextGrid,
      customPiecesUsed: collectPiecesUsed(nextGrid)
    }));
  };

  const handleEditorSquareClick = (r: number, c: number) => {
    const nextGrid = currentVariant.grid.map(row => [...row]);
    if (selectedPieceType === 'eraser') {
      nextGrid[r][c] = null;
    } else {
      nextGrid[r][c] = {
        type: selectedPieceType,
        color: paletteColor
      };
    }

    setCurrentVariant(prev => ({
      ...prev,
      grid: nextGrid,
      customPiecesUsed: collectPiecesUsed(nextGrid)
    }));
  };

  const handleClearBoard = () => {
    const emptyGrid = Array.from({ length: currentVariant.boardHeight }, () =>
      Array.from({ length: currentVariant.boardWidth }, () => null)
    );
    setCurrentVariant(prev => ({
      ...prev,
      grid: emptyGrid,
      customPiecesUsed: []
    }));
  };

  const handleCreateBlankFromScratch = () => {
    const w = currentVariant.boardWidth;
    const h = currentVariant.boardHeight;
    const blankGrid: (CustomBoardSquare | null)[][] = Array.from({ length: h }, () =>
      Array.from({ length: w }, () => null)
    );
    const kingCol = Math.floor(w / 2);
    blankGrid[0][kingCol] = { type: 'k', color: 'b' };
    blankGrid[h - 1][kingCol] = { type: 'k', color: 'w' };

    setCurrentVariant({
      id: `custom_${Date.now()}`,
      name: 'Scratch Variant',
      tagline: `${w}x${h} custom board`,
      description: 'Built from scratch with custom piece army and rules.',
      boardWidth: w,
      boardHeight: h,
      grid: blankGrid,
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
  };

  const handleMirrorWhiteToBlack = () => {
    const h = currentVariant.boardHeight;
    const w = currentVariant.boardWidth;
    const nextGrid = currentVariant.grid.map(row => [...row]);
    const half = Math.floor(h / 2);
    for (let r = h - 1; r >= half; r--) {
      const mirrorR = h - 1 - r;
      if (mirrorR === r) continue;
      for (let c = 0; c < w; c++) {
        const cell = nextGrid[r][c];
        if (cell && cell.color === 'w') {
          nextGrid[mirrorR][c] = { type: cell.type, color: 'b' };
        }
      }
    }
    setCurrentVariant(prev => ({
      ...prev,
      grid: nextGrid,
      customPiecesUsed: collectPiecesUsed(nextGrid)
    }));
  };

  const handleLoadBaseVariant = (sourceId: string) => {
    if (sourceId.startsWith('preset_')) {
      const found = DEFAULT_CUSTOM_PRESETS.find(p => p.id === sourceId);
      if (found) {
        setCurrentVariant({
          ...found,
          grid: found.grid.map(r => r.map(c => (c ? { ...c } : null)))
        });
      }
      return;
    }
    const vId = sourceId as (typeof CHESS_VARIANTS)[number]['id'];
    setCurrentVariant(variantToCustomConfig(vId));
  };

  const handleSaveVariant = () => {
    const existingIdx = savedVariants.findIndex(v => v.id === currentVariant.id);
    let updated: CustomVariantConfig[];
    if (existingIdx >= 0) {
      updated = [...savedVariants];
      updated[existingIdx] = currentVariant;
    } else {
      const newV = {
        ...currentVariant,
        id: `custom_${Date.now()}`,
        createdAt: new Date().toISOString().split('T')[0]
      };
      updated = [newV, ...savedVariants];
      setCurrentVariant(newV);
    }
    setSavedVariants(updated);
    setSaveSuccessMsg(`Saved "${currentVariant.name}" to your Variant Library.`);
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  const handleDeleteSaved = (id: string) => {
    setSavedVariants(prev => prev.filter(v => v.id !== id));
  };

  const handleStartPlay = () => {
    if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
    studioGenRef.current += 1;
    setIsAIThinking(false);
    setPlayState(createCustomGameState(currentVariant));
    setSelectedSquare(null);
    setPlayLegalMoves([]);
    setSelectedPlayDropPiece(null);
    setPendingPlayPromotion(null);
    setIsPlacingDuck(false);
    setActiveTab('play');
  };

  const handleSelectPlayDropPiece = (pt: PieceType | null) => {
    if (!playState || playState.winner || isAIThinking || isPlacingDuck) return;
    if (!pt || selectedPlayDropPiece === pt) {
      setSelectedPlayDropPiece(null);
      setPlayLegalMoves([]);
      return;
    }
    setSelectedSquare(null);
    setSelectedPlayDropPiece(pt);
    const all = getAllLegalMoves(playState);
    setPlayLegalMoves(all.filter(m => m.fromRow < 0 && m.dropPiece === pt));
  };

  const handlePlaySquareClick = (r: number, c: number) => {
    if (!playState || playState.winner || isAIThinking) return;

    if (isPlacingDuck) {
      if (!playState.grid[r][c]) {
        const afterDuck: CustomGameState = { ...playState, duckPos: { row: r, col: c } };
        setPlayState(afterDuck);
        setIsPlacingDuck(false);

        if (aiEnabled && !afterDuck.winner && afterDuck.turn === 'b') {
          runAIForState(afterDuck);
        }
      }
      return;
    }

    if (selectedPlayDropPiece) {
      const dropMatch = playLegalMoves.find(
        m => m.fromRow < 0 && m.dropPiece === selectedPlayDropPiece && m.toRow === r && m.toCol === c
      );
      if (dropMatch) {
        const nextState = executeCustomMove(playState, dropMatch);
        setPlayState(nextState);
        setSelectedPlayDropPiece(null);
        setSelectedSquare(null);
        setPlayLegalMoves([]);

        if (nextState.config.rules.allowDuckPlacement && !nextState.winner) {
          setIsPlacingDuck(true);
          return;
        }

        if (aiEnabled && !nextState.winner && nextState.turn === 'b') {
          runAIForState(nextState);
        }
        return;
      }
      setSelectedPlayDropPiece(null);
      setPlayLegalMoves([]);
    }

    if (selectedSquare) {
      const matches = playLegalMoves.filter(m => m.fromRow >= 0 && m.toRow === r && m.toCol === c);
      if (matches.length > 0) {
        const promoChoices = Array.from(new Set(matches.map(m => m.promotion).filter((p): p is PieceType => Boolean(p))));
        if (promoChoices.length > 1 && !autoQueen) {
          const uniqueMoves = promoChoices
            .map(p => matches.find(m => m.promotion === p)!)
            .filter(Boolean);
          setPendingPlayPromotion({
            moves: uniqueMoves,
            label: coordsToSquare(r, c, playState.config.boardHeight),
            color: playState.turn
          });
          return;
        }
        const chosen =
          promoChoices.length > 0
            ? matches.find(m => m.promotion === 'q') || matches[0]
            : matches[0];
        const nextState = executeCustomMove(playState, chosen);
        setPlayState(nextState);
        setSelectedSquare(null);
        setPlayLegalMoves([]);

        if (nextState.config.rules.allowDuckPlacement && !nextState.winner) {
          setIsPlacingDuck(true);
          return;
        }

        if (aiEnabled && !nextState.winner && nextState.turn === 'b') {
          runAIForState(nextState);
        }
        return;
      }
    }

    const piece = playState.grid[r][c];
    if (piece && piece.color === playState.turn && piece.type !== 'd') {
      setSelectedSquare({ row: r, col: c });
      const all = getAllLegalMoves(playState);
      const pieceMoves = all.filter(m => m.fromRow === r && m.fromCol === c);
      setPlayLegalMoves(pieceMoves);
    } else {
      setSelectedSquare(null);
      setPlayLegalMoves([]);
    }
  };

  const runAIForState = (stateSnapshot: CustomGameState) => {
    if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
    const gen = studioGenRef.current;
    setIsAIThinking(true);
    const aiMoveRequest = engineGetCustomAIMove(stateSnapshot).catch(() => getCustomAIMove(stateSnapshot));
    aiTimeoutRef.current = setTimeout(() => {
      aiMoveRequest.then(aiMove => {
        if (gen !== studioGenRef.current) return;
        let latestState = stateSnapshot;
        if (aiMove) {
          let afterAI = executeCustomMove(stateSnapshot, aiMove);
          if (afterAI.config.rules.allowDuckPlacement && !afterAI.winner) {
            const smartDuck = chooseSmartDuckPos(afterAI);
            if (smartDuck) {
              afterAI = { ...afterAI, duckPos: smartDuck };
            }
          }
          latestState = afterAI;
          setPlayState(afterAI);
        }
        setIsAIThinking(false);
        if (!latestState.winner && latestState.turn === 'b') {
          runAIForState(latestState);
        }
      });
    }, 320);
  };

  const currentEval = playState ? evaluateCustomBoard(playState.grid) : 0;
  const playCheckSq =
    playState && isKingInCheck(playState.grid, playState.turn, playState.config.rules, playState.duckPos)
      ? findKingPosition(playState.grid, playState.turn)
      : null;

  const activeRuleItems = [
    {
      label: 'Pawn Initial Double-Step',
      sub: 'Disabled in historical Chaturanga',
      checked: currentVariant.rules.pawnDoubleStep,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, pawnDoubleStep: v } }))
    },
    {
      label: 'Castling (O-O / O-O-O)',
      sub: 'Allow standard or Chess960 castling rights',
      checked: currentVariant.rules.castling,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, castling: v } }))
    },
    {
      label: 'En Passant Captures',
      sub: 'Allow diagonal en passant pawn capture after double-step',
      checked: currentVariant.rules.enPassant,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, enPassant: v } }))
    },
    {
      label: 'Reverse Pawns',
      sub: 'White and Black start inverted and march toward opposite ends',
      checked: Boolean(currentVariant.rules.reversePawns),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, reversePawns: v } }))
    },
    {
      label: 'Checkmate Victory',
      sub: 'Protect the King from check and checkmate',
      checked: currentVariant.rules.winConditions.checkmate,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({
          ...prev,
          rules: { ...prev.rules, winConditions: { ...prev.rules.winConditions, checkmate: v } }
        }))
    },
    {
      label: 'Bare King Victory (Chaturanga Rule)',
      sub: 'Win immediately when opponent has only King left',
      checked: currentVariant.rules.winConditions.bareKing,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({
          ...prev,
          rules: { ...prev.rules, winConditions: { ...prev.rules.winConditions, bareKing: v } }
        }))
    },
    {
      label: 'Extinction Victory',
      sub: 'Capture all of an enemy piece type (Q, R, B, N, or P) to win',
      checked: Boolean(currentVariant.rules.winConditions.extinction),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({
          ...prev,
          rules: { ...prev.rules, winConditions: { ...prev.rules.winConditions, extinction: v } }
        }))
    },
    {
      label: 'Pawn Breakthrough Victory (Hexapawn)',
      sub: 'Win immediately when a pawn reaches the opposite back rank',
      checked: Boolean(currentVariant.rules.winConditions.breakthrough),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({
          ...prev,
          rules: { ...prev.rules, winConditions: { ...prev.rules.winConditions, breakthrough: v } }
        }))
    },
    {
      label: 'Center Hill Conquest',
      sub: 'King reaching center squares wins',
      checked: currentVariant.rules.winConditions.centerHill,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({
          ...prev,
          rules: { ...prev.rules, winConditions: { ...prev.rules.winConditions, centerHill: v } }
        }))
    },
    {
      label: 'Racing Kings Finish Rank',
      sub: 'King reaching opposite back rank wins',
      checked: currentVariant.rules.winConditions.racingKings,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({
          ...prev,
          rules: { ...prev.rules, winConditions: { ...prev.rules.winConditions, racingKings: v } }
        }))
    },
    {
      label: 'Three-Check Victory',
      sub: 'Deliver 3 checks to win immediately',
      checked: currentVariant.rules.winConditions.threeCheck,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({
          ...prev,
          rules: { ...prev.rules, winConditions: { ...prev.rules.winConditions, threeCheck: v } }
        }))
    },
    {
      label: 'Atomic Explosions on Capture',
      sub: 'Captures explode surrounding non-pawn pieces',
      checked: currentVariant.rules.atomicExplosions,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, atomicExplosions: v } }))
    },
    {
      label: 'Mandatory Captures (Antichess)',
      sub: 'Force captures & win by losing all pieces',
      checked: currentVariant.rules.mandatoryCaptures,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, mandatoryCaptures: v } }))
    },
    {
      label: 'Duck Blocker Placement',
      sub: 'Place neutral blocker after each move',
      checked: currentVariant.rules.allowDuckPlacement,
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, allowDuckPlacement: v } }))
    },
    {
      label: 'Checkless Chess',
      sub: 'Giving non-checkmating check is illegal',
      checked: Boolean(currentVariant.rules.checkless),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, checkless: v } }))
    },
    {
      label: 'Capture Absorption',
      sub: 'Capturing piece absorbs victim movement powers',
      checked: Boolean(currentVariant.rules.absorption),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, absorption: v } }))
    },
    {
      label: 'Knightmare Mode',
      sub: 'All non-King pieces gain extra Knight leaps',
      checked: Boolean(currentVariant.rules.knightmare),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, knightmare: v } }))
    },
    {
      label: 'Anti-Queen Protection',
      sub: 'Queens cannot capture Kings or deliver check',
      checked: Boolean(currentVariant.rules.antiQueen),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, antiQueen: v } }))
    },
    {
      label: 'Gladiator Shield',
      sub: 'Capturing piece gains one-turn capture immunity',
      checked: Boolean(currentVariant.rules.gladiator),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, gladiator: v } }))
    },
    {
      label: 'Cylinder Board Wrap',
      sub: 'Left and right file edges wrap around seamlessly',
      checked: Boolean(currentVariant.rules.cylinderWrap),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, cylinderWrap: v } }))
    },
    {
      label: '2×2 Grid Chess Crossing',
      sub: 'Every move must cross a 2×2 sub-grid boundary',
      checked: Boolean(currentVariant.rules.gridChess),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, gridChess: v } }))
    },
    {
      label: 'Reserve Drops (Shogi / Seirawan)',
      sub: 'Drop captured or reserve pieces onto empty squares',
      checked: Boolean(currentVariant.rules.allowDrops),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, allowDrops: v } }))
    },
    {
      label: 'Monster Double Move',
      sub: 'White makes two consecutive moves each turn',
      checked: Boolean(currentVariant.rules.monsterDoubleMove),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({
          ...prev,
          rules: { ...prev.rules, monsterDoubleMove: v, progressiveTurns: v ? false : prev.rules.progressiveTurns }
        }))
    },
    {
      label: 'Progressive Escalating Turns',
      sub: 'Turn sequence grows 1, 2, 3, 4... moves per turn',
      checked: Boolean(currentVariant.rules.progressiveTurns),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({
          ...prev,
          rules: { ...prev.rules, progressiveTurns: v, monsterDoubleMove: v ? false : prev.rules.monsterDoubleMove }
        }))
    },
    {
      label: 'River Barrier (Xiangqi)',
      sub: 'Elephants cannot cross the center river divider',
      checked: Boolean(currentVariant.rules.riverBarrier),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, riverBarrier: v } }))
    },
    {
      label: 'Stalemate Wins (Xiangqi / Shogi)',
      sub: 'Stalemating the opponent counts as a win',
      checked: Boolean(currentVariant.rules.stalemateWins),
      onChange: (v: boolean) =>
        setCurrentVariant(prev => ({ ...prev, rules: { ...prev.rules, stalemateWins: v } }))
    }
  ];

  const activeRuleCount = activeRuleItems.filter(r => r.checked).length;
  const activePieceDef = ALL_CUSTOM_PIECE_DEFS.find(p => p.type === selectedPieceType);

  return (
    <div ref={viewRef} className="gm-stage flex flex-col gap-2.5" style={{ color: theme.textPrimary }}>
      {/* Slim Studio Sub-Bar matching Studio Settings Segmented Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Custom studio modes"
          className="grid grid-cols-3 gap-1 h-9 p-0.5 rounded-xl text-xs font-semibold sm:w-auto"
          style={{
            backgroundColor: theme.cardSecondaryHex,
            border: `1px solid ${theme.cardBorderHex}`
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'editor'}
            onClick={() => {
              if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
              studioGenRef.current += 1;
              setIsAIThinking(false);
              setActiveTab('editor');
            }}
            className="h-full px-2.5 rounded-[10px] flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer min-w-0"
            style={
              activeTab === 'editor'
                ? { backgroundColor: theme.accentHex, color: theme.accentTextHex, fontWeight: 700 }
                : { color: theme.textSecondary }
            }
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Editor</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'play'}
            onClick={handleStartPlay}
            className="h-full px-2.5 rounded-[10px] flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer min-w-0"
            style={
              activeTab === 'play'
                ? { backgroundColor: theme.accentHex, color: theme.accentTextHex, fontWeight: 700 }
                : { color: theme.textSecondary }
            }
          >
            <Play className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Test vs AI</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'library'}
            onClick={() => {
              if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
              studioGenRef.current += 1;
              setIsAIThinking(false);
              setActiveTab('library');
            }}
            className="h-full px-2.5 rounded-[10px] flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer min-w-0"
            style={
              activeTab === 'library'
                ? { backgroundColor: theme.accentHex, color: theme.accentTextHex, fontWeight: 700 }
                : { color: theme.textSecondary }
            }
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Saved ({savedVariants.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Load variant template"
            value=""
            onChange={e => {
              if (e.target.value) handleLoadBaseVariant(e.target.value);
            }}
            className="flex-1 sm:flex-initial h-9 px-2.5 rounded-lg border text-xs font-semibold focus:outline-none cursor-pointer"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
          >
            <option value="" style={{ backgroundColor: theme.cardHex, color: theme.textPrimary }}>
              Load template...
            </option>
            <optgroup label="Custom Presets" style={{ backgroundColor: theme.cardHex, color: theme.textPrimary }}>
              {DEFAULT_CUSTOM_PRESETS.map(p => (
                <option key={p.id} value={p.id} style={{ backgroundColor: theme.cardHex, color: theme.textPrimary }}>
                  {p.name}
                </option>
              ))}
            </optgroup>
            <optgroup label={`All ${CHESS_VARIANTS.length} Variants`} style={{ backgroundColor: theme.cardHex, color: theme.textPrimary }}>
              {CHESS_VARIANTS.map(v => (
                <option key={v.id} value={v.id} style={{ backgroundColor: theme.cardHex, color: theme.textPrimary }}>
                  {v.name}
                </option>
              ))}
            </optgroup>
          </select>

          <button
            type="button"
            onClick={handleCreateBlankFromScratch}
            className="h-9 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
            <span>Blank</span>
          </button>
        </div>
      </div>

      {saveSuccessMsg && (
        <div
          className="px-3 py-2 rounded-xl border flex items-center gap-2 text-xs font-bold"
          style={{
            backgroundColor: `${theme.accentHex}15`,
            borderColor: theme.accentHex,
            color: theme.accentHex
          }}
        >
          <Check className="w-4 h-4 shrink-0" />
          <span className="truncate">{saveSuccessMsg}</span>
        </div>
      )}

      {/* TAB 1: STUDIO EDITOR */}
      {activeTab === 'editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* Left Column: Board Grid Canvas & Compact Size Controls */}
          <div
            className="lg:col-span-7 flex flex-col gap-2.5 p-3 rounded-xl border"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex
            }}
          >
            {/* Full-Width Responsive Board Editor Controls */}
            <div className="flex flex-col gap-2.5 pb-3 border-b" style={{ borderColor: theme.cardBorderHex }}>
              {/* Width & Height Steppers (Full-Width 2-Column Grid, 4 to 12) */}
              <div className="w-full grid grid-cols-2 gap-3">
                <div
                  className="flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs min-w-0"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: theme.textMutedHex }}>
                    <span className="sm:hidden">W</span>
                    <span className="hidden sm:inline">Width (W)</span>
                  </span>
                  <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="Decrease board width"
                      onClick={() => handleResizeGrid(currentVariant.boardWidth - 1, currentVariant.boardHeight)}
                      disabled={currentVariant.boardWidth <= 3}
                      className="w-7 h-7 rounded-md border text-xs font-bold flex items-center justify-center disabled:opacity-30 cursor-pointer transition hover:opacity-85"
                      style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
                    >
                      -
                    </button>
                    <span className="w-5 text-center font-mono font-bold tabular-nums text-sm">{currentVariant.boardWidth}</span>
                    <button
                      type="button"
                      aria-label="Increase board width"
                      onClick={() => handleResizeGrid(currentVariant.boardWidth + 1, currentVariant.boardHeight)}
                      disabled={currentVariant.boardWidth >= 12}
                      className="w-7 h-7 rounded-md border text-xs font-bold flex items-center justify-center disabled:opacity-30 cursor-pointer transition hover:opacity-85"
                      style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div
                  className="flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs min-w-0"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                >
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: theme.textMutedHex }}>
                    <span className="sm:hidden">H</span>
                    <span className="hidden sm:inline">Height (H)</span>
                  </span>
                  <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="Decrease board height"
                      onClick={() => handleResizeGrid(currentVariant.boardWidth, currentVariant.boardHeight - 1)}
                      disabled={currentVariant.boardHeight <= 3}
                      className="w-7 h-7 rounded-md border text-xs font-bold flex items-center justify-center disabled:opacity-30 cursor-pointer transition hover:opacity-85"
                      style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
                    >
                      -
                    </button>
                    <span className="w-5 text-center font-mono font-bold tabular-nums text-sm">{currentVariant.boardHeight}</span>
                    <button
                      type="button"
                      aria-label="Increase board height"
                      onClick={() => handleResizeGrid(currentVariant.boardWidth, currentVariant.boardHeight + 1)}
                      disabled={currentVariant.boardHeight >= 12}
                      className="w-7 h-7 rounded-md border text-xs font-bold flex items-center justify-center disabled:opacity-30 cursor-pointer transition hover:opacity-85"
                      style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Board Size Presets (Full-Width 6-Column Grid: 3x3, 4x4, 5x5, 8x8, 10x8, 12x12) */}
              <div className="grid grid-cols-6 gap-1.5 w-full">
                {[
                  [3, 3],
                  [4, 4],
                  [5, 5],
                  [8, 8],
                  [10, 8],
                  [12, 12]
                ].map(([gw, gh]) => {
                  const active = currentVariant.boardWidth === gw && currentVariant.boardHeight === gh;
                  return (
                    <button
                      key={`${gw}x${gh}`}
                      type="button"
                      onClick={() => handleResizeGrid(gw, gh)}
                      className="h-8 rounded-lg text-[11px] sm:text-xs font-mono font-bold tabular-nums transition cursor-pointer flex items-center justify-center border"
                      style={{
                        backgroundColor: active ? theme.accentHex : theme.cardSecondaryHex,
                        color: active ? theme.accentTextHex : theme.textSecondary,
                        borderColor: active ? theme.accentHex : theme.cardBorderHex
                      }}
                    >
                      {gw}×{gh}
                    </button>
                  );
                })}
              </div>

              {/* Board Action Buttons (Full-Width 3-Column Grid) */}
              <div className="grid grid-cols-3 gap-2 w-full">
                <button
                  type="button"
                  onClick={handleMirrorWhiteToBlack}
                  className="h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                  title="Mirror White pieces onto Black side"
                >
                  <FlipVertical2 className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
                  <span>Mirror</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearBoard}
                  className="h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center hover:opacity-85 transition cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textSecondary }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={handleStartPlay}
                  className="h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition hover:opacity-90 cursor-pointer whitespace-nowrap shadow-sm"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  <span>Test</span>
                </button>
              </div>
            </div>

            {/* Interactive Grid Canvas with Responsive Scaling */}
            <div className="flex justify-center w-full">
              <div
                className="relative rounded-2xl overflow-hidden shadow-xl border select-none w-full max-w-[520px] mx-auto"
                style={{
                  borderColor: theme.cardBorderHex,
                  aspectRatio: `${currentVariant.boardWidth} / ${currentVariant.boardHeight}`
                }}
              >
                <div
                  className="grid w-full h-full"
                  style={{
                    gridTemplateColumns: `repeat(${currentVariant.boardWidth}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${currentVariant.boardHeight}, minmax(0, 1fr))`
                  }}
                >
                  {currentVariant.grid.map((row, rIdx) =>
                    row.map((cell, cIdx) => {
                      const isDark = (rIdx + cIdx) % 2 === 1;
                      const squareColor = isDark ? boardTheme.darkHex : boardTheme.lightHex;
                      const sqLabel = coordsToSquare(rIdx, cIdx, currentVariant.boardHeight);
                      const isDense = currentVariant.boardWidth >= 10 || currentVariant.boardHeight >= 10;
                      const gridBorderRight =
                        currentVariant.rules.gridChess && cIdx % 2 === 1 && cIdx < currentVariant.boardWidth - 1;
                      const gridBorderBottom =
                        currentVariant.rules.gridChess && rIdx % 2 === 1 && rIdx < currentVariant.boardHeight - 1;
                      const isRiverBorder =
                        currentVariant.rules.riverBarrier &&
                        currentVariant.boardHeight >= 8 &&
                        rIdx === Math.floor(currentVariant.boardHeight / 2) - 1;

                      return (
                        <button
                          key={`${rIdx}-${cIdx}`}
                          type="button"
                          onClick={() => handleEditorSquareClick(rIdx, cIdx)}
                          style={{
                            backgroundColor: squareColor,
                            borderRight: gridBorderRight ? '2px solid rgba(15,23,42,0.45)' : undefined,
                            borderBottom: isRiverBorder
                              ? '2px dashed rgba(56,189,248,0.65)'
                              : gridBorderBottom
                              ? '2px solid rgba(15,23,42,0.45)'
                              : undefined
                          }}
                          className={`relative flex items-center justify-center ${
                            isDense ? 'p-0.5' : 'p-1'
                          } cursor-pointer transition hover:brightness-110 active:scale-95`}
                          aria-label={`Square ${sqLabel}${cell ? `, ${cell.color === 'w' ? 'White' : 'Black'} ${cell.type}` : ', empty'}`}
                          title={`Square ${sqLabel}`}
                        >
                          {cIdx === 0 && (
                            <span
                              style={{ color: isDark ? boardTheme.coordDark : boardTheme.coordLight }}
                              className={`absolute top-0.5 left-0.5 ${
                                isDense ? 'text-[7px] sm:text-[8px]' : 'text-[8px] sm:text-[9px]'
                              } font-mono font-bold leading-none pointer-events-none opacity-80`}
                            >
                              {currentVariant.boardHeight - rIdx}
                            </span>
                          )}
                          {rIdx === currentVariant.boardHeight - 1 && (
                            <span
                              style={{ color: isDark ? boardTheme.coordDark : boardTheme.coordLight }}
                              className={`absolute bottom-0.5 right-0.5 ${
                                isDense ? 'text-[7px] sm:text-[8px]' : 'text-[8px] sm:text-[9px]'
                              } font-mono font-bold leading-none pointer-events-none opacity-80`}
                            >
                              {String.fromCharCode(97 + cIdx)}
                            </span>
                          )}

                          {cell && (
                            <div className="w-full h-full flex items-center justify-center z-10 pointer-events-none">
                              <ChessPieceIcon
                                type={cell.type}
                                color={cell.color}
                                set={pieceSet}
                              />
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Floating Active-Piece Pill (Color Flip + Active Piece Drawer Trigger + Quick Eraser) */}
            <div className="w-full max-w-[520px] mx-auto -mt-1">
              <div
                className="rounded-2xl p-1.5 flex items-center justify-between gap-1.5 shadow-lg"
                style={{ backgroundColor: theme.cardSecondaryHex }}
              >
                <button
                  type="button"
                  onClick={() => setPaletteColor(c => (c === 'w' ? 'b' : 'w'))}
                  aria-label={`Switch piece placement color (current: ${paletteColor === 'w' ? 'White' : 'Black'})`}
                  className="min-h-[44px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold shrink-0 active:scale-95 transition-transform cursor-pointer"
                  style={{ backgroundColor: theme.cardHex, color: theme.textPrimary }}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border shrink-0"
                    style={{
                      backgroundColor: paletteColor === 'w' ? '#F5F4F0' : '#161512',
                      borderColor: paletteColor === 'w' ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.35)'
                    }}
                  />
                  <span>{paletteColor === 'w' ? 'White' : 'Black'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPieceDrawerOpen(true)}
                  aria-label="Open 28-piece palette drawer"
                  className="min-h-[44px] flex-1 min-w-0 px-3 rounded-xl flex items-center justify-between gap-2 text-xs font-bold active:scale-[0.99] transition-transform cursor-pointer"
                  style={{
                    backgroundColor: theme.accent2Hex,
                    color: theme.textPrimary
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {selectedPieceType === 'eraser' ? (
                      <Eraser className="w-4 h-4 text-rose-400 shrink-0" />
                    ) : (
                      <span className="w-6 h-6 shrink-0 flex items-center justify-center">
                        <ChessPieceIcon type={selectedPieceType} color={paletteColor} set={pieceSet} />
                      </span>
                    )}
                    <span className="truncate">
                      {activePieceDef?.name.split('(')[0].split('/')[0].trim() || 'Eraser'}
                    </span>
                    {activePieceDef?.betza && (
                      <span className="font-mono text-[10px] opacity-75 shrink-0">
                        {activePieceDef.betza}
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] font-semibold shrink-0" style={{ color: theme.accentHex }}>
                    28 Pieces ▾
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedPieceType(prev => (prev === 'eraser' ? 'p' : 'eraser'))}
                  aria-pressed={selectedPieceType === 'eraser'}
                  aria-label="Toggle Eraser tool"
                  title="Eraser (Clear Square)"
                  className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center active:scale-95 transition-transform cursor-pointer shrink-0"
                  style={{
                    backgroundColor: selectedPieceType === 'eraser' ? 'rgba(244, 63, 94, 0.18)' : theme.cardHex,
                    color: selectedPieceType === 'eraser' ? '#fb7185' : theme.textSecondary
                  }}
                >
                  <Eraser className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-[11px] text-center" style={{ color: theme.textMutedHex }}>
              Tap squares to place {paletteColor === 'w' ? 'White' : 'Black'}{' '}
              <strong style={{ color: theme.textPrimary }}>{activePieceDef?.name.split('(')[0].trim() || 'Eraser'}</strong>.
            </p>
          </div>

          {/* Right Column: Studio Settings-Style Collapsible Accordions */}
          <div className="lg:col-span-5 flex flex-col gap-2.5">
            {/* Accordion 1: Piece Palette (Opens Bottom Sheet Drawer cleanly on tap) */}
            <div
              className="rounded-2xl overflow-hidden"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                border: `1px solid ${openAccordion === 'palette' ? theme.accentHex : theme.cardBorderHex}`
              }}
            >
              <div className="min-h-[52px] px-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setIsPieceDrawerOpen(true)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 py-2 text-left cursor-pointer"
                >
                  <div
                    className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                    style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex }}
                  >
                    {selectedPieceType === 'eraser' ? (
                      <Eraser className="w-4 h-4 text-rose-500" />
                    ) : (
                      <div className="w-6 h-6">
                        <ChessPieceIcon type={selectedPieceType} color={paletteColor} set={pieceSet} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider leading-tight" style={{ color: theme.textMutedHex }}>
                      Piece Palette ({ALL_CUSTOM_PIECE_DEFS.length})
                    </div>
                    <div className="text-xs font-bold truncate leading-tight mt-0.5" style={{ color: theme.textPrimary }}>
                      {paletteColor === 'w' ? 'White' : 'Black'} · {activePieceDef?.name.split('(')[0].trim() || 'Eraser'}
                      {activePieceDef?.betza ? ` · ${activePieceDef.betza}` : ''}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPieceDrawerOpen(true)}
                  className="min-h-[40px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                  style={{ backgroundColor: theme.accent2Hex, color: theme.textPrimary }}
                >
                  <span>Choose</span>
                </button>
              </div>

              {openAccordion === 'palette' && (
                <div className="px-3 pb-3 pt-2.5 border-t space-y-2.5" style={{ borderColor: theme.cardBorderHex, backgroundColor: theme.cardHex }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px]" style={{ color: theme.textMutedHex }}>
                      {ALL_CUSTOM_PIECE_DEFS.length} pieces · {activePieceDef ? `${activePieceDef.betza || activePieceDef.type.toUpperCase()} (${activePieceDef.aiValue}cp)` : 'Clear square'}
                    </span>
                    <div
                      className="flex items-center p-0.5 rounded-lg border text-[11px]"
                      style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                    >
                      <button
                        type="button"
                        onClick={() => setPaletteColor('w')}
                        className="px-2.5 py-1 rounded-md font-bold transition flex items-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor: paletteColor === 'w' ? '#ffffff' : 'transparent',
                          color: paletteColor === 'w' ? '#0f172a' : theme.textSecondary
                        }}
                      >
                        <span className="w-2 h-2 rounded-full bg-white border border-black/30" />
                        <span>White</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaletteColor('b')}
                        className="px-2.5 py-1 rounded-md font-bold transition flex items-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor: paletteColor === 'b' ? '#111827' : 'transparent',
                          color: paletteColor === 'b' ? '#ffffff' : theme.textSecondary
                        }}
                      >
                        <span className="w-2 h-2 rounded-full bg-black border border-white/30" />
                        <span>Black</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 max-h-[300px] overflow-y-auto pr-0.5">
                    {ALL_CUSTOM_PIECE_DEFS.map(piece => {
                      const isSelected = selectedPieceType === piece.type;
                      const shortLabel = piece.name.split('(')[0].split('/')[0].trim();
                      return (
                        <button
                          key={piece.type}
                          type="button"
                          onClick={() => setSelectedPieceType(piece.type)}
                          className="flex flex-col items-center justify-center p-1.5 rounded-lg border transition hover:opacity-90 cursor-pointer"
                          style={{
                            backgroundColor: isSelected ? `${theme.accentHex}1c` : theme.cardSecondaryHex,
                            borderColor: isSelected ? theme.accentHex : theme.cardBorderHex
                          }}
                          title={`${piece.name} [${piece.betza || piece.type.toUpperCase()}] (${piece.aiValue}cp) — ${piece.tagline}`}
                        >
                          <div className="w-7 h-7 flex items-center justify-center mb-0.5">
                            <ChessPieceIcon type={piece.type} color={paletteColor} set={pieceSet} />
                          </div>
                          <span className="text-[10px] font-bold truncate max-w-full" style={{ color: theme.textPrimary }}>
                            {shortLabel}
                          </span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => setSelectedPieceType('eraser')}
                      className="flex flex-col items-center justify-center p-1.5 rounded-lg border transition cursor-pointer"
                      style={{
                        backgroundColor: selectedPieceType === 'eraser' ? 'rgba(244, 63, 94, 0.16)' : theme.cardSecondaryHex,
                        borderColor: selectedPieceType === 'eraser' ? '#f43f5e' : theme.cardBorderHex
                      }}
                      title="Eraser (Clear Square)"
                    >
                      <Eraser className="w-5 h-5 text-rose-500 mb-1" />
                      <span className="text-[10px] font-bold text-rose-500">Eraser</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Accordion 2: Rules & Special Abilities (52px closed, Studio Settings divide-y rows inside) */}
            <div
              className="rounded-xl overflow-hidden"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                border: `1px solid ${openAccordion === 'rules' ? theme.accentHex : theme.cardBorderHex}`
              }}
            >
              <div className="min-h-[52px] px-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={openAccordion === 'rules'}
                  onClick={() => setOpenAccordion(prev => (prev === 'rules' ? null : 'rules'))}
                  className="flex items-center gap-2.5 min-w-0 flex-1 py-2 text-left cursor-pointer"
                >
                  <div
                    className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                    style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex, color: theme.accentHex }}
                  >
                    <Sliders className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider leading-tight" style={{ color: theme.textMutedHex }}>
                      Rules &amp; Abilities
                    </div>
                    <div className="text-xs font-bold truncate leading-tight mt-0.5 tabular-nums" style={{ color: theme.textPrimary }}>
                      {activeRuleCount} active · Promote {(currentVariant.rules.promotionPiece || 'q').toUpperCase()}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenAccordion(prev => (prev === 'rules' ? null : 'rules'))}
                  className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                  style={
                    openAccordion === 'rules'
                      ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                      : { backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}`, color: theme.textPrimary }
                  }
                >
                  <span>{openAccordion === 'rules' ? 'Close' : 'Change'}</span>
                  {openAccordion === 'rules' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {openAccordion === 'rules' && (
                <div
                  className="border-t divide-y max-h-[360px] overflow-y-auto text-xs"
                  style={{ borderColor: theme.cardBorderHex, backgroundColor: theme.cardHex }}
                >
                  {activeRuleItems.map((item, idx) => (
                    <label
                      key={idx}
                      className="min-h-[48px] px-3 py-2 flex items-center justify-between gap-2.5 cursor-pointer"
                      style={{ borderColor: theme.cardBorderHex }}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[11px] truncate" style={{ color: theme.textPrimary }}>
                          {item.label}
                        </div>
                        <div className="text-[10px] truncate" style={{ color: theme.textMutedHex }}>
                          {item.sub}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={e => item.onChange(e.target.checked)}
                        className="w-4 h-4 rounded cursor-pointer shrink-0"
                        style={{ accentColor: theme.accentHex }}
                      />
                    </label>
                  ))}

                  <div
                    className="min-h-[48px] px-3 py-2 flex items-center justify-between gap-2"
                    style={{ borderColor: theme.cardBorderHex }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[11px] truncate" style={{ color: theme.textPrimary }}>
                        Pawn Promotion Piece
                      </div>
                      <div className="text-[10px] truncate" style={{ color: theme.textMutedHex }}>
                        Mantri in Chaturanga, Queen in Standard
                      </div>
                    </div>
                    <select
                      aria-label="Pawn promotion piece"
                      value={currentVariant.rules.promotionPiece || 'q'}
                      onChange={e =>
                        setCurrentVariant(prev => ({
                          ...prev,
                          rules: { ...prev.rules, promotionPiece: e.target.value as PieceType }
                        }))
                      }
                      className="h-8 px-2 rounded-lg border text-[11px] font-bold focus:outline-none shrink-0"
                      style={{
                        backgroundColor: theme.cardSecondaryHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textPrimary
                      }}
                    >
                      <option value="q">Queen</option>
                      <option value="z">Amazon</option>
                      <option value="c">Chancellor</option>
                      <option value="a">Archbishop</option>
                      <option value="+r">Dragon King (+R)</option>
                      <option value="+b">Dragon Horse (+B)</option>
                      <option value="u">Centaur</option>
                      <option value="r">Rook</option>
                      <option value="b">Bishop</option>
                      <option value="n">Knight</option>
                      <option value="f">Mantri / Ferz</option>
                    </select>
                  </div>

                  <div
                    className="min-h-[48px] px-3 py-2 flex items-center justify-between gap-2"
                    style={{ borderColor: theme.cardBorderHex }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[11px] truncate" style={{ color: theme.textPrimary }}>
                        Palace Bounds
                      </div>
                      <div className="text-[10px] truncate" style={{ color: theme.textMutedHex }}>
                        Confine King &amp; Advisors to 3×3 palace
                      </div>
                    </div>
                    <select
                      aria-label="Palace bounds mode"
                      value={currentVariant.rules.palaceMode || 'none'}
                      onChange={e =>
                        setCurrentVariant(prev => ({
                          ...prev,
                          rules: {
                            ...prev.rules,
                            palaceMode: e.target.value as 'none' | 'xiangqi' | 'janggi'
                          }
                        }))
                      }
                      className="h-8 px-2 rounded-lg border text-[11px] font-bold focus:outline-none shrink-0"
                      style={{
                        backgroundColor: theme.cardSecondaryHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textPrimary
                      }}
                    >
                      <option value="none">None (Open Board)</option>
                      <option value="xiangqi">Xiangqi Palace</option>
                      <option value="janggi">Janggi Palace</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Accordion 3: Variant Identity & Metadata (52px closed) */}
            <div
              className="rounded-xl overflow-hidden"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                border: `1px solid ${openAccordion === 'identity' ? theme.accentHex : theme.cardBorderHex}`
              }}
            >
              <div className="min-h-[52px] px-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={openAccordion === 'identity'}
                  onClick={() => setOpenAccordion(prev => (prev === 'identity' ? null : 'identity'))}
                  className="flex items-center gap-2.5 min-w-0 flex-1 py-2 text-left cursor-pointer"
                >
                  <div
                    className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                    style={{ backgroundColor: theme.cardHex, borderColor: theme.cardBorderHex, color: theme.accentHex }}
                  >
                    <Tag className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider leading-tight" style={{ color: theme.textMutedHex }}>
                      Name &amp; FEN
                    </div>
                    <div className="text-xs font-bold truncate leading-tight mt-0.5" style={{ color: theme.textPrimary }}>
                      {currentVariant.name}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenAccordion(prev => (prev === 'identity' ? null : 'identity'))}
                  className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                  style={
                    openAccordion === 'identity'
                      ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                      : { backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}`, color: theme.textPrimary }
                  }
                >
                  <span>{openAccordion === 'identity' ? 'Close' : 'Edit'}</span>
                  {openAccordion === 'identity' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {openAccordion === 'identity' && (
                <div className="px-3 pb-3 pt-2.5 border-t space-y-2.5" style={{ borderColor: theme.cardBorderHex, backgroundColor: theme.cardHex }}>
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider block mb-1" style={{ color: theme.textMutedHex }}>
                      Variant Name
                    </label>
                    <input
                      type="text"
                      value={currentVariant.name}
                      onChange={e => setCurrentVariant(prev => ({ ...prev, name: e.target.value }))}
                      className="w-full h-9 px-2.5 rounded-lg border text-xs font-semibold focus:outline-none"
                      style={{
                        backgroundColor: theme.cardSecondaryHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textPrimary
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-wider block mb-1" style={{ color: theme.textMutedHex }}>
                      Tagline
                    </label>
                    <input
                      type="text"
                      value={currentVariant.tagline}
                      onChange={e => setCurrentVariant(prev => ({ ...prev, tagline: e.target.value }))}
                      className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none"
                      style={{
                        backgroundColor: theme.cardSecondaryHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textPrimary
                      }}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                        Board FEN ({currentVariant.boardWidth}×{currentVariant.boardHeight})
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const fen = gridToFen(currentVariant.grid);
                          setFenDraft(fen);
                          if (navigator.clipboard?.writeText) {
                            navigator.clipboard
                              .writeText(fen)
                              .then(() => {
                                setFenFeedback('Copied current grid FEN.');
                              })
                              .catch((err: unknown) => {
                                console.warn('[CustomVariantStudio] Clipboard write failed:', err);
                                setFenFeedback('FEN loaded into input (clipboard copy unavailable).');
                              });
                          } else {
                            setFenFeedback('FEN loaded into input (clipboard unavailable).');
                          }
                          setTimeout(() => setFenFeedback(null), 2500);
                        }}
                        className="text-[10px] font-bold hover:underline cursor-pointer"
                        style={{ color: theme.accentHex }}
                      >
                        Copy Current FEN
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        aria-label="Custom variant FEN input"
                        placeholder={gridToFen(currentVariant.grid)}
                        value={fenDraft}
                        onChange={e => {
                          setFenDraft(e.target.value);
                          setFenFeedback(null);
                        }}
                        className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border font-mono text-[11px] focus:outline-none"
                        style={{
                          backgroundColor: theme.cardSecondaryHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textPrimary
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const raw = fenDraft.trim();
                          if (!raw) return;
                          try {
                            const parsed = fenToGrid(raw);
                            const h = parsed.length;
                            const w = parsed[0]?.length || 0;
                            if (h < 4 || h > 12 || w < 4 || w > 12 || parsed.some(r => r.length !== w)) {
                              setFenFeedback('FEN grid must be rectangular 4×4 to 12×12.');
                              return;
                            }
                            setCurrentVariant(prev => ({
                              ...prev,
                              boardWidth: w,
                              boardHeight: h,
                              grid: parsed,
                              customPiecesUsed: collectPiecesUsed(parsed)
                            }));
                            setFenFeedback(`Loaded ${w}×${h} board from FEN.`);
                          } catch {
                            setFenFeedback('Invalid variant FEN string.');
                          }
                        }}
                        className="h-9 px-3 rounded-lg text-xs font-bold shrink-0 cursor-pointer"
                        style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                      >
                        Load
                      </button>
                    </div>
                    {fenFeedback && (
                      <p className="text-[10px] mt-1 font-semibold" style={{ color: theme.accentHex }}>
                        {fenFeedback}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Always-Visible Primary Save & Arena Actions */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleSaveVariant}
                className="flex-1 h-10 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition hover:opacity-90 cursor-pointer"
                style={{
                  backgroundColor: theme.accentHex,
                  color: theme.accentTextHex
                }}
              >
                <Save className="w-4 h-4" />
                <span>Save Variant</span>
              </button>
              {onPlayInMainArena && (
                <button
                  type="button"
                  onClick={() => onPlayInMainArena(currentVariant)}
                  className="h-10 px-3.5 flex items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition hover:opacity-85 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                  title="Launch this custom variant inside the full timed Play Arena"
                >
                  <ArrowUpRight className="w-4 h-4" style={{ color: theme.accentHex }} />
                  <span>Main Arena</span>
                </button>
              )}
            </div>
            {/* Collapsible 28-Piece Bottom Sheet Drawer */}
            <MobileBottomSheet
              open={isPieceDrawerOpen}
              onClose={() => setIsPieceDrawerOpen(false)}
              title={`Piece Palette (${ALL_CUSTOM_PIECE_DEFS.length})`}
              subtitle={
                activePieceDef
                  ? `${activePieceDef.name.split('(')[0].trim()} · ${activePieceDef.betza || activePieceDef.type.toUpperCase()} (${activePieceDef.aiValue}cp)`
                  : 'Eraser · Clear any square'
              }
              headerRight={
                <div
                  className="flex items-center p-0.5 rounded-xl text-[11px]"
                  style={{ backgroundColor: theme.cardHex }}
                >
                  <button
                    type="button"
                    onClick={() => setPaletteColor('w')}
                    className="min-h-[38px] px-2.5 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: paletteColor === 'w' ? '#F5F4F0' : 'transparent',
                      color: paletteColor === 'w' ? '#161512' : theme.textSecondary
                    }}
                  >
                    <span>White</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaletteColor('b')}
                    className="min-h-[38px] px-2.5 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: paletteColor === 'b' ? '#161512' : 'transparent',
                      color: paletteColor === 'b' ? '#F5F4F0' : theme.textSecondary
                    }}
                  >
                    <span>Black</span>
                  </button>
                </div>
              }
            >
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {ALL_CUSTOM_PIECE_DEFS.map(piece => {
                  const isSelected = selectedPieceType === piece.type;
                  const shortLabel = piece.name.split('(')[0].split('/')[0].trim();
                  return (
                    <button
                      key={piece.type}
                      type="button"
                      onClick={() => {
                        setSelectedPieceType(piece.type);
                        setIsPieceDrawerOpen(false);
                      }}
                      className="min-h-[62px] flex flex-col items-center justify-center p-2 rounded-2xl transition hover:opacity-90 active:scale-95 cursor-pointer"
                      style={{
                        backgroundColor: isSelected ? theme.accent2Hex : theme.cardHex,
                        color: theme.textPrimary
                      }}
                      title={`${piece.name} [${piece.betza || piece.type.toUpperCase()}] (${piece.aiValue}cp) — ${piece.tagline}`}
                    >
                      <div className="w-8 h-8 flex items-center justify-center mb-1">
                        <ChessPieceIcon type={piece.type} color={paletteColor} set={pieceSet} />
                      </div>
                      <span className="text-[11px] font-bold truncate max-w-full leading-tight">
                        {shortLabel}
                      </span>
                      {piece.betza && (
                        <span className="text-[9px] font-mono opacity-65 leading-tight">
                          {piece.betza}
                        </span>
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setSelectedPieceType('eraser');
                    setIsPieceDrawerOpen(false);
                  }}
                  className="min-h-[62px] flex flex-col items-center justify-center p-2 rounded-2xl transition active:scale-95 cursor-pointer"
                  style={{
                    backgroundColor: selectedPieceType === 'eraser' ? 'rgba(244, 63, 94, 0.2)' : theme.cardHex
                  }}
                  title="Eraser (Clear Square)"
                >
                  <Eraser className="w-5 h-5 text-rose-400 mb-1" />
                  <span className="text-[11px] font-bold text-rose-400">Eraser</span>
                </button>
              </div>
            </MobileBottomSheet>
          </div>
        </div>
      )}

      {/* TAB 2: PLAY / TEST VS AI */}
      {activeTab === 'play' && playState && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          <div
            className="lg:col-span-8 flex flex-col gap-3 p-3 sm:p-4 rounded-xl border"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b" style={{ borderColor: theme.cardBorderHex }}>
              <div className="min-w-0">
                <h2 className="font-display font-bold text-sm sm:text-base truncate" style={{ color: theme.textPrimary }}>
                  {playState.config.name} · {playState.config.boardWidth}×{playState.config.boardHeight}
                </h2>
                <div className="flex items-center gap-2 text-xs mt-0.5" style={{ color: theme.textSecondary }}>
                  <span>
                    Turn:{' '}
                    <strong style={{ color: theme.accentHex }}>
                      {isPlacingDuck ? 'Place Rubber Duck' : playState.turn === 'w' ? 'White' : 'Black (AI)'}
                    </strong>
                  </span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">Move {playState.moveNumber}</span>
                  {playState.config.rules.winConditions.threeCheck && (
                    <>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        Checks W:{playState.whiteChecks}/3 B:{playState.blackChecks}/3
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAiEnabled(!aiEnabled)}
                  className="h-9 px-3 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: aiEnabled ? `${theme.accentHex}18` : theme.cardSecondaryHex,
                    borderColor: aiEnabled ? theme.accentHex : theme.cardBorderHex,
                    color: aiEnabled ? theme.accentHex : theme.textSecondary
                  }}
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>AI: {aiEnabled ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleStartPlay}
                  className="w-9 h-9 rounded-lg border flex items-center justify-center hover:opacity-80 transition cursor-pointer"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex, color: theme.textPrimary }}
                  title="Restart Match"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {playState.winner && (
              <div
                className="p-3 rounded-xl border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: `${theme.accentHex}18`,
                  borderColor: theme.accentHex,
                  color: theme.textPrimary
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Trophy className="w-5 h-5 shrink-0" style={{ color: theme.accentHex }} />
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-xs uppercase">Game Over</h3>
                    <p className="text-xs truncate">{playState.winReason || `Winner: ${playState.winner === 'w' ? 'White' : 'Black'}`}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleStartPlay}
                  className="h-9 px-3 rounded-lg text-xs font-bold shrink-0 cursor-pointer"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  Play Again
                </button>
              </div>
            )}

            <div className="flex justify-center">
              <div
                className="relative rounded-xl overflow-hidden shadow-lg border select-none"
                style={{
                  borderColor: theme.cardBorderHex,
                  width: '100%',
                  maxWidth: '480px',
                  aspectRatio: `${playState.config.boardWidth} / ${playState.config.boardHeight}`
                }}
              >
                <div
                  className="grid w-full h-full"
                  style={{
                    gridTemplateColumns: `repeat(${playState.config.boardWidth}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${playState.config.boardHeight}, minmax(0, 1fr))`
                  }}
                >
                  {playState.grid.map((row, rIdx) =>
                    row.map((cell, cIdx) => {
                      const isDark = (rIdx + cIdx) % 2 === 1;
                      const squareColor = isDark ? boardTheme.darkHex : boardTheme.lightHex;
                      const isSelected = selectedSquare?.row === rIdx && selectedSquare?.col === cIdx;
                      const isLegalTarget = playLegalMoves.some(m => m.toRow === rIdx && m.toCol === cIdx);
                      const isCheck = playCheckSq?.row === rIdx && playCheckSq?.col === cIdx;
                      const isShielded = Boolean(
                        playState.shieldedPos && playState.shieldedPos.row === rIdx && playState.shieldedPos.col === cIdx
                      );
                      const hasDuck = (playState.duckPos?.row === rIdx && playState.duckPos?.col === cIdx) || cell?.type === 'd';
                      const sqLabel = coordsToSquare(rIdx, cIdx, playState.config.boardHeight);
                      const isDensePlay = playState.config.boardWidth >= 10 || playState.config.boardHeight >= 10;
                      const gridBorderRight =
                        playState.config.rules.gridChess && cIdx % 2 === 1 && cIdx < playState.config.boardWidth - 1;
                      const gridBorderBottom =
                        playState.config.rules.gridChess && rIdx % 2 === 1 && rIdx < playState.config.boardHeight - 1;
                      const isRiverBorder =
                        playState.config.rules.riverBarrier &&
                        playState.config.boardHeight >= 8 &&
                        rIdx === Math.floor(playState.config.boardHeight / 2) - 1;

                      return (
                        <button
                          key={`${rIdx}-${cIdx}`}
                          type="button"
                          onClick={() => handlePlaySquareClick(rIdx, cIdx)}
                          aria-label={`Play Square ${sqLabel}${cell ? `, ${cell.color === 'w' ? 'White' : 'Black'} ${cell.type}` : ', empty'}`}
                          style={{
                            backgroundColor: isSelected ? boardTheme.selectedHex : squareColor,
                            borderRight: gridBorderRight ? '2px solid rgba(15,23,42,0.45)' : undefined,
                            borderBottom: isRiverBorder
                              ? '2px dashed rgba(56,189,248,0.65)'
                              : gridBorderBottom
                              ? '2px solid rgba(15,23,42,0.45)'
                              : undefined
                          }}
                          className={`relative flex items-center justify-center ${
                            isDensePlay ? 'p-0.5' : 'p-1'
                          } cursor-pointer transition hover:brightness-110 active:scale-95 ${
                            isCheck ? 'ring-3 ring-inset ring-rose-500' : isShielded ? 'ring-2 ring-inset ring-amber-400' : ''
                          }`}
                        >
                          {isLegalTarget && !cell && !hasDuck && (
                            <div className="w-3.5 h-3.5 rounded-full bg-black/25 ring-1 ring-white/30 z-20 pointer-events-none" />
                          )}
                          {isLegalTarget && cell && !hasDuck && (
                            <div className="absolute inset-1 rounded-full border-[3px] border-black/35 z-20 pointer-events-none" />
                          )}

                          {isShielded && (
                            <span className="absolute top-0.5 left-0.5 px-1 rounded bg-amber-500/90 text-slate-950 font-mono font-bold text-[8px] leading-tight z-30 pointer-events-none">
                              SHD
                            </span>
                          )}
                          {cell?.absorbed && cell.absorbed.length > 0 && (
                            <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-emerald-500/90 text-slate-950 font-mono font-bold text-[8px] leading-tight z-30 pointer-events-none">
                              +{cell.absorbed.length}
                            </span>
                          )}

                          {hasDuck && (
                            <div className="w-full h-full flex items-center justify-center z-20 pointer-events-none">
                              <ChessPieceIcon type="d" color="w" set={pieceSet} />
                            </div>
                          )}

                          {cell && !hasDuck && (
                            <div className="w-full h-full flex items-center justify-center z-10 pointer-events-none">
                              <ChessPieceIcon
                                type={cell.type}
                                color={cell.color}
                                set={pieceSet}
                              />
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {pendingPlayPromotion && (
                  <div
                    className="absolute inset-0 z-40 bg-black/68 flex items-center justify-center p-4"
                    onClick={() => setPendingPlayPromotion(null)}
                  >
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label="Choose promotion piece"
                      className="rounded-xl p-3 border shadow-2xl flex flex-col items-center gap-2 max-w-[92%]"
                      style={{
                        backgroundColor: theme.cardHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textPrimary
                      }}
                      onClick={e => e.stopPropagation()}
                    >
                      <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textSecondary }}>
                        Promote Pawn ({pendingPlayPromotion.label.toUpperCase()})
                      </span>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {pendingPlayPromotion.moves.map(promoMove => {
                          const promoType = promoMove.promotion || 'q';
                          return (
                            <button
                              key={promoType}
                              type="button"
                              aria-label={`Promote to ${promoType.toUpperCase()}`}
                              onClick={() => {
                                setPendingPlayPromotion(null);
                                const nextState = executeCustomMove(playState, promoMove);
                                setPlayState(nextState);
                                setSelectedSquare(null);
                                setPlayLegalMoves([]);
                                if (nextState.config.rules.allowDuckPlacement && !nextState.winner) {
                                  setIsPlacingDuck(true);
                                  return;
                                }
                                if (aiEnabled && !nextState.winner && nextState.turn === 'b') {
                                  runAIForState(nextState);
                                }
                              }}
                              className="w-12 h-12 rounded-lg border p-1.5 transition-transform hover:scale-105 cursor-pointer"
                              style={{
                                backgroundColor: theme.cardSecondaryHex,
                                borderColor: theme.cardBorderHex
                              }}
                            >
                              <ChessPieceIcon
                                type={promoType}
                                color={pendingPlayPromotion.color}
                                set={pieceSet}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {playState.config.rules.allowDrops && playState.pockets && (
              <div
                className="p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: selectedPlayDropPiece ? theme.accentHex : theme.cardBorderHex
                }}
              >
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                  {selectedPlayDropPiece ? `Drop ${selectedPlayDropPiece.toUpperCase()} on empty square` : `${playState.turn === 'w' ? 'White' : 'Black'} Reserve`}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from(new Set(playState.pockets[playState.turn])).map(pt => {
                    const count = playState.pockets![playState.turn].filter(p => p === pt).length;
                    const active = selectedPlayDropPiece === pt;
                    return (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => handleSelectPlayDropPiece(pt)}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg border font-mono font-bold cursor-pointer"
                        style={{
                          backgroundColor: active ? `${theme.accentHex}24` : theme.cardHex,
                          borderColor: active ? theme.accentHex : theme.cardBorderHex
                        }}
                      >
                        <span className="w-4 h-4">
                          <ChessPieceIcon type={pt} color={playState.turn} set={pieceSet} />
                        </span>
                        <span>×{count}</span>
                      </button>
                    );
                  })}
                  {playState.pockets[playState.turn].length === 0 && (
                    <span className="text-[11px]" style={{ color: theme.textMutedHex }}>
                      Empty reserve
                    </span>
                  )}
                </div>
              </div>
            )}

            {(playState.progressivePliesRemaining ?? 1) > 1 && (
              <div className="text-center text-xs font-mono font-bold" style={{ color: theme.accentHex }}>
                {playState.turn === 'w' ? 'White' : 'Black'} multi-move turn · {playState.progressivePliesRemaining} move(s) remaining
              </div>
            )}

            {isAIThinking && (
              <div aria-busy="true" className="flex items-center justify-center gap-2 text-center text-xs font-semibold" style={{ color: theme.accentHex }}>
                <Skeleton className="w-3 h-3 rounded-sm shrink-0" />
                <span>Engine evaluating candidate lines...</span>
              </div>
            )}
          </div>

          <div
            className="lg:col-span-4 flex flex-col gap-3 p-3 sm:p-4 rounded-xl border"
            style={{
              backgroundColor: theme.cardHex,
              borderColor: theme.cardBorderHex
            }}
          >
            <div className="flex items-center justify-between pb-2.5 border-b" style={{ borderColor: theme.cardBorderHex }}>
              <h3 className="font-display text-sm font-bold tracking-tight" style={{ color: theme.textPrimary }}>
                Move History &amp; Eval
              </h3>
              <span
                className="text-xs font-mono font-bold tabular-nums"
                style={{ color: currentEval >= 0 ? theme.accentHex : '#ef4444' }}
              >
                {currentEval > 0 ? `+${(currentEval / 100).toFixed(1)}` : (currentEval / 100).toFixed(1)}
              </span>
            </div>

            <div
              className="max-h-56 overflow-y-auto flex flex-col gap-1 p-2 rounded-lg border font-mono text-xs tabular-nums"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex
              }}
            >
              {playState.history.length === 0 ? (
                <div className="p-3 text-center" style={{ color: theme.textMutedHex }}>
                  Select a piece to make the opening move.
                </div>
              ) : (
                playState.history.map((m, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between px-2 py-1 rounded"
                    style={{ backgroundColor: idx % 2 === 1 ? theme.surfaceHoverHex : 'transparent' }}
                  >
                    <span style={{ color: theme.textMutedHex }}>
                      {Math.floor(idx / 2) + 1}.{idx % 2 === 0 ? '' : '..'}
                    </span>
                    <span className="font-bold" style={{ color: m.piece.color === 'w' ? theme.textPrimary : theme.accentHex }}>
                      {m.san}
                    </span>
                    <span className="text-[10px]" style={{ color: theme.textMutedHex }}>
                      {coordsToSquare(m.fromRow, m.fromCol, playState.config.boardHeight)} → {coordsToSquare(m.toRow, m.toCol, playState.config.boardHeight)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('editor')}
                className="w-full h-9 rounded-lg border text-xs font-bold transition hover:opacity-85 cursor-pointer"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              >
                Back to Board &amp; Rules Editor
              </button>
              {onPlayInMainArena && (
                <button
                  type="button"
                  onClick={() => onPlayInMainArena(currentVariant)}
                  className="w-full h-9 rounded-lg text-xs font-bold transition hover:opacity-90 cursor-pointer"
                  style={{
                    backgroundColor: theme.accentHex,
                    color: theme.accentTextHex
                  }}
                >
                  Open in Main Timed Arena
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SAVED PRESET LIBRARY (Compact High-Density Studio Rows) */}
      {activeTab === 'library' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {savedVariants.map(variant => (
            <div
              key={variant.id}
              className="min-h-[76px] px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2.5"
              style={{
                backgroundColor: theme.cardHex,
                borderColor: theme.cardBorderHex
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setCurrentVariant(variant);
                  setActiveTab('editor');
                }}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
              >
                <SavedMiniBoard config={variant} sizePx={52} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <h3 className="font-display font-bold text-sm truncate group-hover:underline" style={{ color: theme.textPrimary }}>
                      {variant.name}
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0" style={{ color: theme.accentHex }}>
                      {variant.boardWidth}×{variant.boardHeight}
                    </span>
                  </div>
                  <p className="text-[11px] truncate mt-0.5" style={{ color: theme.textSecondary }}>
                    {variant.description}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentVariant(variant);
                    handleStartPlay();
                  }}
                  className="h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1 transition hover:opacity-90 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Play</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCurrentVariant(variant);
                    setActiveTab('editor');
                  }}
                  className="h-9 px-2.5 rounded-lg border text-xs font-semibold transition hover:opacity-85 cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: theme.textPrimary
                  }}
                >
                  Edit
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteSaved(variant.id)}
                  aria-label={`Delete ${variant.name}`}
                  className="w-9 h-9 rounded-lg border flex items-center justify-center hover:opacity-80 text-rose-500 cursor-pointer"
                  style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
                  title="Delete saved variant"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

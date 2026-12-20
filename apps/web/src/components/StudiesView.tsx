import React, { useEffect, useMemo, useState } from 'react';
import { HorizontalScrollRow } from './HorizontalScrollRow';
import { Chess, Square } from 'chess.js';
import {
  AlertTriangle,
  ArrowUpRight,
  BookMarked,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  GitBranch,
  HelpCircle,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X
} from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
import { useSpatialView } from '../hooks/useSpatialMotion';
import { ChessBoard, getBoardMaxWidthPx } from './ChessBoard';
import { sounds } from '../utils/sound';
import {
  broadcastCrossTabUpdate,
  safeLocalStorageSet,
  subscribeCrossTabUpdates,
  subscribeStorageIssues
} from '../utils/asyncStorage';
import {
  ChessStudy,
  NagBadge,
  QuarantinedStudyEntry,
  STUDIES_STORAGE_KEY,
  StudyChapter,
  StudyMoveNode,
  addOrNavigateStudyMove,
  clearQuarantinedStudies,
  countStudyTreePlies,
  createStudyNodeId,
  deleteStudyNodeAndTail,
  exportStudyChapterPgn,
  findStudyNodeContext,
  getNextCandidateMoves,
  loadStudiesWithQuarantine,
  parseStudyPgnTree,
  promoteStudyVariation,
  replayStudyToNode,
  updateStudyNodeById
} from '../engine/studyTree';

export type { ChessStudy, NagBadge, StudyChapter, StudyMoveNode };

const START_FEN = new Chess().fen();

function buildSeedStudies(): ChessStudy[] {
  const buildNodes = (
    startFen: string,
    sans: string[],
    annotations: Record<
      number,
      { comment?: string; nag?: NagBadge; variations?: StudyMoveNode[][] }
    >
  ): StudyMoveNode[] => {
    const chess = new Chess(startFen);
    const out: StudyMoveNode[] = [];
    for (let idx = 0; idx < sans.length; idx++) {
      try {
        const m = chess.move(sans[idx]);
        const ann = annotations[idx];
        out.push({
          id: createStudyNodeId(),
          from: m.from,
          to: m.to,
          ...(m.promotion ? { promotion: m.promotion } : {}),
          san: m.san,
          ...(ann?.comment ? { comment: ann.comment } : {}),
          ...(ann?.nag ? { nag: ann.nag } : {}),
          ...(ann?.variations ? { variations: ann.variations } : {})
        });
      } catch {
        break;
      }
    }
    return out;
  };

  const buildSubline = (
    beforeFen: string,
    sans: string[],
    comments: Record<number, { comment?: string; nag?: NagBadge }> = {}
  ): StudyMoveNode[] => {
    return buildNodes(beforeFen, sans, comments);
  };

  // Precompute fork FENs cleanly for seed variations
  const operaBeforeBg4 = new Chess();
  ['e4', 'e5', 'Nf3', 'd6', 'd4'].forEach(m => operaBeforeBg4.move(m));
  const operaSidelineNf6 = buildSubline(operaBeforeBg4.fen(), ['Nf6', 'Nc3', 'Nbd7', 'Bc4'], {
    0: { comment: 'Solid Philidor alternative keeping the bishop on c8.', nag: '!?' }
  });

  const lucenaBeforeLift = new Chess('1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1');
  ['Rd1+', 'Ke7'].forEach(m => lucenaBeforeLift.move(m));
  const lucenaWrongKingWalk = buildSubline(lucenaBeforeLift.fen(), ['Kc7', 'Rc2+', 'Kb6', 'Rb2+'], {
    0: { comment: 'Premature king walk fails — Black checks relentlessly without a rook shield.', nag: '?' }
  });

  return [
    {
      id: 'study-opera-game',
      title: "Morphy's Opera House Attack",
      author: 'GM Studio Library',
      chapters: [
        {
          id: 'ch-opera-main',
          title: '01. Rapid Development & Open Files',
          startFen: START_FEN,
          orientation: 'w',
          notes: 'Prioritize piece tempo over material when an opponent lags behind in development.',
          moves: buildNodes(
            START_FEN,
            ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5', 'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3'],
            {
              5: { variations: [operaSidelineNf6] },
              6: { comment: 'Opening the center immediately against Black’s bishop pin.', nag: '!' },
              12: { comment: 'Double attack targeting b7 and f7 simultaneously.', nag: '!' },
              14: { comment: 'Developing rather than grabbing b7 allows all pieces into the attack.', nag: '!!' }
            }
          )
        }
      ]
    },
    {
      id: 'study-lucena-bridge',
      title: 'Lucena & Rook Endgame Blueprint',
      author: 'GM Studio Library',
      chapters: [
        {
          id: 'ch-lucena-bridge',
          title: '01. Building the 4th-Rank Bridge',
          startFen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
          orientation: 'w',
          notes: 'Step 1: cut off the enemy king vertically. Step 2: lift your rook to the 4th rank to shield checks.',
          moves: buildNodes(
            '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
            ['Rd1+', 'Ke7', 'Rd4', 'Rb2', 'Kc7', 'Rc2+', 'Kb6', 'Rb2+', 'Kc6', 'Rc2+', 'Kb5', 'Rb2+', 'Rb4'],
            {
              0: { comment: 'Push the Black king another file away from the promotion path.', nag: '!' },
              2: {
                comment: 'The classic 4th-rank bridge lift — ready to interpose on b4 after walking the king out.',
                nag: '!!',
                variations: [lucenaWrongKingWalk]
              },
              12: { comment: 'The rook shields the final check on b4 and the b7 pawn promotes.', nag: '!' }
            }
          )
        }
      ]
    }
  ];
}

/** Interactive Studies with Chapters, Recursive PGN RAV Variations, NAG Annotations & Guess-the-Move Quiz. */
export const StudiesView: React.FC = () => {
  const { theme, settings } = useAppTheme();
  const viewRef = useSpatialView<HTMLDivElement>();

  const [initialBundle] = useState(() => loadStudiesWithQuarantine(buildSeedStudies));
  const [studies, setStudies] = useState<ChessStudy[]>(() => initialBundle.studies);
  const [quarantinedEntries, setQuarantinedEntries] = useState<QuarantinedStudyEntry[]>(
    () => initialBundle.quarantined
  );
  const [quarantineBannerDismissed, setQuarantineBannerDismissed] = useState(false);
  const [copiedQuarantine, setCopiedQuarantine] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [studyId, setStudyId] = useState<string>(() => initialBundle.studies[0]?.id ?? '');
  const [chapterId, setChapterId] = useState<string>(
    () => initialBundle.studies[0]?.chapters[0]?.id ?? ''
  );
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);

  const [quizMode, setQuizMode] = useState(false);
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
  const [newStudyTitle, setNewStudyTitle] = useState('');
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [newChapterPgnOrFen, setNewChapterPgnOrFen] = useState('');
  const [chapterInputError, setChapterInputError] = useState<string | null>(null);
  const [chapterImportWarnings, setChapterImportWarnings] = useState<string[]>([]);
  const [copiedPgn, setCopiedPgn] = useState(false);

  useEffect(() => {
    const unsubSync = subscribeCrossTabUpdates(msg => {
      if (msg.topic !== 'studies') return;
      const loaded = loadStudiesWithQuarantine(buildSeedStudies);
      setStudies(loaded.studies);
      setQuarantinedEntries(loaded.quarantined);
    });
    const unsubStorage = subscribeStorageIssues(issue => {
      if (issue.key === STUDIES_STORAGE_KEY || issue.quotaExceeded) {
        setStorageWarning(issue.message);
      }
    });
    return () => {
      unsubSync();
      unsubStorage();
    };
  }, []);

  const persist = (next: ChessStudy[]) => {
    setStudies(next);
    const res = safeLocalStorageSet(STUDIES_STORAGE_KEY, JSON.stringify(next));
    if (!res.ok && res.error) {
      setStorageWarning(res.error);
    } else {
      setStorageWarning(null);
    }
    broadcastCrossTabUpdate('studies', next);
  };

  const activeStudy = studies.find(s => s.id === studyId) ?? studies[0];
  const activeChapter =
    activeStudy.chapters.find(c => c.id === chapterId) ?? activeStudy.chapters[0];

  const activeContext = useMemo(
    () => findStudyNodeContext(activeChapter.moves, activeNodeId),
    [activeChapter.moves, activeNodeId]
  );

  const board = useMemo(
    () => replayStudyToNode(activeChapter.startFen, activeChapter.moves, activeNodeId),
    [activeChapter.startFen, activeChapter.moves, activeNodeId]
  );

  const totalPlies = useMemo(() => countStudyTreePlies(activeChapter.moves), [activeChapter.moves]);

  const updateActiveChapter = (updater: (ch: StudyChapter) => StudyChapter) => {
    const next = studies.map(st =>
      st.id !== activeStudy.id
        ? st
        : {
            ...st,
            chapters: st.chapters.map(ch => (ch.id === activeChapter.id ? updater(ch) : ch))
          }
    );
    persist(next);
  };

  const stepNextId = useMemo(() => {
    if (!activeNodeId) return activeChapter.moves[0]?.id ?? null;
    return activeContext?.nextId ?? null;
  }, [activeNodeId, activeChapter.moves, activeContext]);

  const handleMakeMove = ({
    from,
    to,
    promotion
  }: {
    from: Square;
    to: Square;
    promotion?: string;
  }) => {
    let san: string;
    let playedFrom: string;
    let playedTo: string;
    let playedPromo: string | undefined;
    try {
      const probe = replayStudyToNode(activeChapter.startFen, activeChapter.moves, activeNodeId);
      const m = probe.move({ from, to, promotion: promotion || 'q' });
      san = m.san;
      playedFrom = m.from;
      playedTo = m.to;
      playedPromo = m.promotion;
    } catch {
      return false;
    }

    const candidates = getNextCandidateMoves(activeChapter.moves, activeNodeId);
    if (quizMode && candidates.length > 0) {
      const primary = candidates[0];
      const matched = candidates.find(
        c =>
          c.san === san ||
          (c.from === playedFrom &&
            c.to === playedTo &&
            (c.promotion || '') === (playedPromo || ''))
      );
      if (matched) {
        sounds.playPuzzleSuccess();
        setActiveNodeId(matched.id);
        setQuizFeedback(
          matched.id === primary.id
            ? `Correct: ${matched.san}${matched.nag ?? ''}`
            : `Sideline found (${matched.san}${matched.nag ?? ''}) — mainline was ${primary.san}${primary.nag ?? ''}.`
        );
      } else {
        sounds.playBlunder();
        setQuizFeedback(`Try again — neither the mainline nor recorded sidelines play ${san} here.`);
      }
      return true;
    }

    sounds.playMove();
    const result = addOrNavigateStudyMove(activeChapter.moves, activeNodeId, {
      from: playedFrom,
      to: playedTo,
      ...(playedPromo ? { promotion: playedPromo } : {}),
      san
    });
    if (result.moves !== activeChapter.moves) {
      updateActiveChapter(ch => ({
        ...ch,
        moves: result.moves
      }));
    }
    setActiveNodeId(result.activeNodeId);
    return true;
  };

  const handleCreateStudy = () => {
    const title = newStudyTitle.trim();
    if (!title) return;
    const chId = `ch-${Date.now()}`;
    const created: ChessStudy = {
      id: `study-${Date.now()}`,
      title,
      author: 'You',
      chapters: [
        {
          id: chId,
          title: '01. Starting Chapter',
          startFen: START_FEN,
          orientation: 'w',
          moves: [],
          notes: ''
        }
      ]
    };
    persist([created, ...studies]);
    setStudyId(created.id);
    setChapterId(chId);
    setActiveNodeId(null);
    setQuizFeedback(null);
    setNewStudyTitle('');
  };

  const handleAddChapter = () => {
    const title = newChapterTitle.trim() || `Chapter ${activeStudy.chapters.length + 1}`;
    const raw = newChapterPgnOrFen.trim();
    let startFen = START_FEN;
    let parsedMoves: StudyMoveNode[] = [];
    let parsedNotes = '';
    setChapterInputError(null);
    setChapterImportWarnings([]);

    if (raw) {
      try {
        const fenBoard = new Chess(raw);
        startFen = fenBoard.fen();
      } catch {
        try {
          const parsed = parseStudyPgnTree(raw);
          if (parsed.moves.length === 0 && !parsed.headers.FEN) {
            throw new Error('Empty PGN');
          }
          startFen = parsed.startFen;
          parsedMoves = parsed.moves;
          parsedNotes = parsed.notes;
          if (parsed.warnings.length > 0) {
            setChapterImportWarnings(parsed.warnings.map(w => w.message));
          }
        } catch {
          setChapterInputError('Could not parse FEN or PGN notation. Please verify your text.');
          return;
        }
      }
    }

    const created: StudyChapter = {
      id: `ch-${Date.now()}`,
      title,
      startFen,
      orientation: 'w',
      moves: parsedMoves,
      notes: parsedNotes
    };
    const next = studies.map(st =>
      st.id === activeStudy.id ? { ...st, chapters: [...st.chapters, created] } : st
    );
    persist(next);
    setChapterId(created.id);
    setActiveNodeId(null);
    setQuizFeedback(null);
    setNewChapterTitle('');
    setNewChapterPgnOrFen('');
  };

  const handleDeleteChapter = (id: string) => {
    if (activeStudy.chapters.length <= 1) return;
    const remaining = activeStudy.chapters.filter(c => c.id !== id);
    const next = studies.map(st => (st.id === activeStudy.id ? { ...st, chapters: remaining } : st));
    persist(next);
    if (chapterId === id) {
      setChapterId(remaining[0].id);
      setActiveNodeId(null);
      setQuizFeedback(null);
    }
  };

  const exportChapterPgn = async () => {
    const pgnText = exportStudyChapterPgn(activeStudy.title, activeChapter);
    try {
      await navigator.clipboard.writeText(pgnText);
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const handlePromoteActiveLine = () => {
    if (!activeContext || activeContext.isMainline) return;
    const promoted = promoteStudyVariation(activeChapter.moves, activeContext.node.id);
    updateActiveChapter(ch => ({ ...ch, moves: promoted }));
  };

  const handleDeleteActiveBranch = () => {
    if (!activeContext) return;
    const res = deleteStudyNodeAndTail(activeChapter.moves, activeContext.node.id);
    updateActiveChapter(ch => ({ ...ch, moves: res.moves }));
    setActiveNodeId(res.nextActiveId);
  };

  const currentNode = activeContext?.node ?? null;
  const visibleQuizIds = useMemo(() => {
    if (!quizMode) return null;
    const ids = new Set<string>();
    if (activeContext) {
      for (const n of activeContext.path) ids.add(n.id);
    }
    return ids;
  }, [quizMode, activeContext]);

  const renderMoveTreeLine = (
    line: StudyMoveNode[],
    lineStartFen: string,
    depth: number
  ): React.ReactNode => {
    const fenParts = lineStartFen.split(' ');
    let turn: 'w' | 'b' = fenParts[1] === 'b' ? 'b' : 'w';
    let moveNo = parseInt(fenParts[5] || '1', 10) || 1;
    let forceNumber = depth > 0;
    const sim = new Chess(lineStartFen);

    const elements: React.ReactNode[] = [];
    for (let i = 0; i < line.length; i += 1) {
      const node = line[i];
      if (visibleQuizIds && !visibleQuizIds.has(node.id)) {
        break;
      }
      const preFen = sim.fen();
      const labelPrefix =
        turn === 'w' ? `${moveNo}. ` : i === 0 || forceNumber ? `${moveNo}... ` : '';
      forceNumber = false;

      const isActive = node.id === activeNodeId;
      elements.push(
        <button
          key={node.id}
          type="button"
          onClick={() => setActiveNodeId(node.id)}
          className="px-2 py-1 rounded-md font-bold font-mono tabular-nums text-xs cursor-pointer transition-colors"
          style={
            isActive
              ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
              : {
                  backgroundColor: depth === 0 ? theme.cardSecondaryHex : 'transparent',
                  color: depth === 0 ? theme.textPrimary : theme.textSecondary
                }
          }
        >
          {labelPrefix}
          {node.san}
          {node.nag ?? ''}
        </button>
      );

      if (node.comment && node.comment.trim() && !quizMode) {
        elements.push(
          <span
            key={`${node.id}-cmt`}
            className="text-[11px] px-1 self-center italic"
            style={{ color: theme.textMutedHex }}
          >
            {node.comment}
          </span>
        );
        forceNumber = true;
      }

      if (Array.isArray(node.variations) && node.variations.length > 0 && !quizMode) {
        elements.push(
          <div
            key={`${node.id}-vars`}
            className="w-full mt-1 mb-1.5 pl-2.5 pr-1.5 py-1.5 rounded-lg flex flex-col gap-1 border"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex
            }}
          >
            {node.variations.map((variation, vIdx) => (
              <div key={variation[0]?.id ?? `${node.id}-v-${vIdx}`} className="flex flex-wrap items-center gap-1">
                <span
                  className="text-[10px] font-mono select-none mr-0.5"
                  style={{ color: theme.textMutedHex }}
                  aria-hidden="true"
                >
                  (
                </span>
                {renderMoveTreeLine(variation, preFen, depth + 1)}
                <span
                  className="text-[10px] font-mono select-none ml-0.5"
                  style={{ color: theme.textMutedHex }}
                  aria-hidden="true"
                >
                  )
                </span>
              </div>
            ))}
          </div>
        );
        forceNumber = true;
      }

      try {
        sim.move({ from: node.from, to: node.to, promotion: node.promotion });
      } catch {
        break;
      }
      if (turn === 'b') moveNo += 1;
      turn = turn === 'w' ? 'b' : 'w';
    }

    return elements;
  };

  const plateMaxWidth = `${getBoardMaxWidthPx(settings.boardSize)}px`;

  return (
    <div
      ref={viewRef}
      className={`gm-stage flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch lg:overflow-hidden ${
        storageWarning || (quarantinedEntries.length > 0 && !quarantineBannerDismissed)
          ? 'lg:grid-rows-[auto_minmax(0,1fr)]'
          : 'lg:grid-rows-[minmax(0,1fr)]'
      }`}
    >
      {(storageWarning || (quarantinedEntries.length > 0 && !quarantineBannerDismissed)) && (
        <div className="lg:col-span-12 flex flex-col gap-2">
          {storageWarning && (
            <div
              role="alert"
              className="rounded-xl px-4 py-2.5 border flex items-center justify-between gap-3 text-xs"
              style={{
                backgroundColor: '#f43f5e18',
                borderColor: '#f43f5e55',
                color: theme.textPrimary
              }}
            >
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                {storageWarning}
              </span>
              <button
                type="button"
                onClick={() => setStorageWarning(null)}
                aria-label="Dismiss storage warning"
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {quarantinedEntries.length > 0 && !quarantineBannerDismissed && (
            <div
              role="status"
              className="rounded-xl px-4 py-2.5 border flex flex-wrap items-center justify-between gap-3 text-xs"
              style={{
                backgroundColor: '#f59e0b16',
                borderColor: '#f59e0b55',
                color: theme.textPrimary
              }}
            >
              <span className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
                <span>
                  Isolated {quarantinedEntries.length}{' '}
                  {quarantinedEntries.length === 1 ? 'corrupted chapter/study entry' : 'corrupted chapter/study entries'} into quarantine without wiping valid studies.
                </span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(JSON.stringify(quarantinedEntries, null, 2));
                      setCopiedQuarantine(true);
                      window.setTimeout(() => setCopiedQuarantine(false), 1500);
                    } catch {
                      /* ignore clipboard errors */
                    }
                  }}
                  className="px-2.5 py-1 rounded-md border font-bold cursor-pointer whitespace-nowrap"
                  style={{ borderColor: theme.cardBorderHex, backgroundColor: theme.cardSecondaryHex }}
                >
                  {copiedQuarantine ? 'Copied Backup' : 'Copy Quarantined JSON'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearQuarantinedStudies();
                    setQuarantinedEntries([]);
                  }}
                  className="px-2.5 py-1 rounded-md border font-bold cursor-pointer whitespace-nowrap"
                  style={{ borderColor: theme.cardBorderHex, backgroundColor: theme.cardSecondaryHex }}
                >
                  Clear Quarantine
                </button>
                <button
                  type="button"
                  onClick={() => setQuarantineBannerDismissed(true)}
                  aria-label="Dismiss quarantine notice"
                  className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {/* Left Column: Study & Chapter Browser */}
      <aside className="lg:col-span-3 min-h-0 flex flex-col gap-4 lg:overflow-y-auto lg:pr-1">
        <div
          className="gm-panel rounded-xl p-4 flex flex-col gap-3"
          style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
        >
          <div
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider"
            style={{ color: theme.accentHex }}
          >
            <BookMarked className="w-4 h-4" />
            <span>Studies</span>
          </div>

          <div className="flex flex-col gap-1">
            {studies.map(st => {
              const selected = st.id === activeStudy.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setStudyId(st.id);
                    setChapterId(st.chapters[0].id);
                    setActiveNodeId(null);
                    setQuizFeedback(null);
                  }}
                  className="text-left px-3 py-2 rounded-lg text-xs border transition cursor-pointer"
                  style={{
                    backgroundColor: selected ? `${theme.accentHex}18` : theme.cardSecondaryHex,
                    borderColor: selected ? `${theme.accentHex}55` : theme.cardBorderHex,
                    color: selected ? theme.accentHex : theme.textPrimary
                  }}
                >
                  <div className="font-bold truncate">{st.title}</div>
                  <div className="text-[10px] font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
                    {st.chapters.length} {st.chapters.length === 1 ? 'chapter' : 'chapters'} · {st.author}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex gap-1.5 pt-2 border-t" style={{ borderColor: theme.cardBorderHex }}>
            <input
              type="text"
              value={newStudyTitle}
              onChange={e => setNewStudyTitle(e.target.value)}
              placeholder="New study title…"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            />
            <button
              type="button"
              onClick={handleCreateStudy}
              aria-label="Create study"
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer shrink-0"
              style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Chapters inside active study */}
        <div
          className="gm-panel rounded-xl p-4 flex flex-col gap-2.5"
          style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
        >
          <div
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: theme.textSecondary }}
          >
            Chapters ({activeStudy.chapters.length})
          </div>
          <div className="flex flex-col gap-1">
            {activeStudy.chapters.map(ch => {
              const selected = ch.id === activeChapter.id;
              return (
                <div
                  key={ch.id}
                  className="flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: selected ? `${theme.accentHex}18` : theme.cardSecondaryHex,
                    borderColor: selected ? `${theme.accentHex}55` : theme.cardBorderHex
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setChapterId(ch.id);
                      setActiveNodeId(null);
                      setQuizFeedback(null);
                    }}
                    className="flex-1 min-w-0 text-left font-semibold truncate cursor-pointer"
                    style={{ color: selected ? theme.accentHex : theme.textPrimary }}
                  >
                    {ch.title}
                  </button>
                  {activeStudy.chapters.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteChapter(ch.id)}
                      aria-label={`Delete ${ch.title}`}
                      className="p-1 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                      style={{ color: theme.textMutedHex }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: theme.cardBorderHex }}>
            <input
              type="text"
              value={newChapterTitle}
              onChange={e => setNewChapterTitle(e.target.value)}
              placeholder="New chapter name"
              className="w-full px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            />
            <input
              type="text"
              value={newChapterPgnOrFen}
              onChange={e => {
                setNewChapterPgnOrFen(e.target.value);
                if (chapterInputError) setChapterInputError(null);
              }}
              placeholder="Optional FEN or PGN (RAV supported)"
              className="w-full px-2.5 py-1.5 rounded-lg border text-[11px] font-mono focus:outline-none"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary
              }}
            />
            {chapterInputError && (
              <div className="text-[11px] font-semibold text-rose-400 px-1">
                {chapterInputError}
              </div>
            )}
            {chapterImportWarnings.length > 0 && (
              <div className="text-[11px] font-medium text-amber-400 px-1" role="status">
                {chapterImportWarnings.slice(0, 2).join(' ')}
              </div>
            )}
            <button
              type="button"
              onClick={handleAddChapter}
              className="w-full py-2 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap"
              style={{
                borderColor: theme.cardBorderHex,
                color: theme.textPrimary,
                backgroundColor: theme.cardSecondaryHex
              }}
            >
              Add Chapter
            </button>
          </div>
        </div>
      </aside>

      {/* Center: Interactive Board */}
      <div className="lg:col-span-5 min-h-0 flex flex-col items-center lg:justify-center gap-2.5 lg:overflow-hidden">
        <div
          className="w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold"
          style={{
            maxWidth: plateMaxWidth,
            backgroundColor: theme.cardHex,
            borderColor: theme.cardBorderHex
          }}
        >
          <span className="truncate min-w-0" style={{ color: theme.textPrimary }}>
            {activeChapter.title}
          </span>
          <button
            type="button"
            onClick={() => {
              setQuizMode(q => !q);
              setQuizFeedback(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer shrink-0 whitespace-nowrap"
            style={
              quizMode
                ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                : { backgroundColor: theme.cardSecondaryHex, color: theme.textSecondary }
            }
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{quizMode ? 'Quiz Mode On' : 'Quiz Mode'}</span>
          </button>
        </div>

        <ChessBoard
          chess={board}
          isFlipped={activeChapter.orientation === 'b'}
          premoveMode="off"
          onMakeMove={handleMakeMove}
        />

        <div className="w-full flex gap-2" style={{ maxWidth: plateMaxWidth }}>
          <button
            type="button"
            onClick={() => setActiveNodeId(null)}
            disabled={!activeNodeId}
            aria-label="Jump to start position"
            className="gm-3d-btn-surface flex-1 min-h-[44px] py-2 rounded-lg border text-xs font-bold disabled:opacity-30 cursor-pointer flex items-center justify-center"
            style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveNodeId(activeContext?.parentId ?? null)}
            disabled={!activeNodeId}
            aria-label="Previous move"
            className="gm-3d-btn-surface flex-1 min-h-[44px] py-2 rounded-lg border text-xs font-bold disabled:opacity-30 cursor-pointer flex items-center justify-center"
            style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (stepNextId) setActiveNodeId(stepNextId);
            }}
            disabled={!stepNextId || quizMode}
            aria-label="Next move"
            className="gm-3d-btn-surface flex-1 min-h-[44px] py-2 rounded-lg border text-xs font-bold disabled:opacity-30 cursor-pointer flex items-center justify-center"
            style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={exportChapterPgn}
            className="gm-3d-btn-surface flex-1 min-h-[44px] py-2 px-2 rounded-lg border text-xs font-bold cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap"
            style={{ borderColor: theme.cardBorderHex, color: theme.accentHex }}
          >
            {copiedPgn ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
            <span className="truncate">{copiedPgn ? 'Copied' : 'PGN'}</span>
          </button>
        </div>
      </div>

      {/* Right Column: Branching Variation Tree, NAGs & Chapter Comments */}
      <div className="lg:col-span-4 min-h-0 flex flex-col gap-4 lg:overflow-y-auto lg:pr-1">
        {quizFeedback && (
          <div
            role="status"
            className="rounded-xl p-3 border text-xs font-semibold"
            style={{
              backgroundColor: quizFeedback.startsWith('Correct') || quizFeedback.startsWith('Sideline')
                ? '#10b98118'
                : '#f43f5e16',
              borderColor: quizFeedback.startsWith('Correct') || quizFeedback.startsWith('Sideline')
                ? '#10b98155'
                : '#f43f5e55',
              color: theme.textPrimary
            }}
          >
            {quizFeedback}
          </div>
        )}

        <div
          className="gm-panel rounded-xl p-4 flex flex-col gap-3"
          style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: theme.textSecondary }}
            >
              <GitBranch className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
              <span>Variation Tree</span>
            </span>
            <span className="font-mono tabular-nums text-[11px]" style={{ color: theme.textMutedHex }}>
              {activeContext ? `Ply ${activeContext.path.length}` : 'Start'} · {totalPlies} total
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs max-h-64 overflow-y-auto pr-1">
            {activeChapter.moves.length === 0 ? (
              <span style={{ color: theme.textMutedHex }}>
                Play moves on the board to record this chapter’s mainline or step back to branch a variation.
              </span>
            ) : (
              renderMoveTreeLine(activeChapter.moves, activeChapter.startFen, 0)
            )}
          </div>
        </div>

        {/* Move Annotation, Variation Actions & NAG Editor */}
        <div
          className="gm-panel rounded-xl p-4 flex flex-col gap-3"
          style={{ backgroundColor: theme.cardHex, border: `1px solid ${theme.cardBorderHex}` }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-xs font-bold uppercase tracking-wider truncate"
              style={{ color: theme.textSecondary }}
            >
              {currentNode ? `Annotate ${currentNode.san}` : 'Chapter Overview Notes'}
            </span>
            {currentNode && (
              <div className="flex items-center gap-1.5 shrink-0">
                {!activeContext?.isMainline && (
                  <button
                    type="button"
                    onClick={handlePromoteActiveLine}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.accentHex
                    }}
                  >
                    <ArrowUpRight className="w-3 h-3 shrink-0" />
                    <span>Promote</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDeleteActiveBranch}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: theme.cardSecondaryHex,
                    borderColor: theme.cardBorderHex,
                    color: '#f43f5e'
                  }}
                >
                  <Trash2 className="w-3 h-3 shrink-0" />
                  <span>Prune</span>
                </button>
              </div>
            )}
          </div>

          {currentNode && (
            <HorizontalScrollRow ariaLabel="Move annotation badges" activeKey={currentNode.nag ?? ''} fadeColor={theme.cardHex}>
              {(['', '!', '!!', '!?', '?!', '?'] as NagBadge[]).map(nag => (
                <button
                  key={nag || 'none'}
                  type="button"
                  aria-pressed={(currentNode.nag ?? '') === nag}
                  onClick={() =>
                    updateActiveChapter(ch => ({
                      ...ch,
                      moves: updateStudyNodeById(ch.moves, currentNode.id, mv => ({ ...mv, nag }))
                    }))
                  }
                  className="px-2.5 py-1 rounded-md border text-xs font-mono font-bold cursor-pointer shrink-0 whitespace-nowrap"
                  style={
                    (currentNode.nag ?? '') === nag
                      ? {
                          backgroundColor: theme.accentHex,
                          borderColor: theme.accentHex,
                          color: theme.accentTextHex
                        }
                      : {
                          backgroundColor: theme.cardSecondaryHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textSecondary
                        }
                  }
                >
                  {nag || 'Clear'}
                </button>
              ))}
            </HorizontalScrollRow>
          )}

          <textarea
            rows={4}
            value={currentNode ? currentNode.comment ?? '' : activeChapter.notes}
            onChange={e => {
              const text = e.target.value;
              if (currentNode) {
                updateActiveChapter(ch => ({
                  ...ch,
                  moves: updateStudyNodeById(ch.moves, currentNode.id, mv => ({
                    ...mv,
                    comment: text
                  }))
                }));
              } else {
                updateActiveChapter(ch => ({ ...ch, notes: text }));
              }
            }}
            placeholder={
              currentNode
                ? 'Write tactical or strategic notes for this move…'
                : 'Summarize the core plan for this chapter…'
            }
            className="w-full p-2.5 rounded-lg border text-xs leading-relaxed focus:outline-none"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex,
              color: theme.textPrimary
            }}
          />
        </div>
      </div>
    </div>
  );
};

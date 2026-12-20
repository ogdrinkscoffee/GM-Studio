import { Chess } from 'chess.js';
import {
  NagBadge,
  ParsedPgnTreeDocument,
  PgnMoveNode,
  PgnWarning,
  createPgnNodeId,
  parsePgnTree,
  serializePgnTree,
  STANDARD_START_FEN
} from './pgnTree';
import { PieceColor, VariantId } from '../types/chess';
import {
  EMPTY_TREE,
  insertMoveIntoTree,
  pgnTreeToVariationTreeState,
  VariationTreeState,
  variationTreeStateToPgnTree
} from './variationTreeOps';
import { isQuotaExceededError, reportStorageIssue, StorageIssueEvent } from '../utils/asyncStorage';
import { publishCrossTabChange } from '../utils/storageEvents';

export type { NagBadge };

export interface StudyMoveNode {
  from: string;
  to: string;
  promotion?: string;
  san: string;
  comment?: string;
  nag?: NagBadge;
}

export interface StudyChapter {
  id: string;
  title: string;
  startFen: string;
  orientation: 'w' | 'b';
  moves: StudyMoveNode[];
  notes: string;
  variant?: VariantId;
  /** Optional full RAV document retained from PGN imports so nested sidelines survive round-trips. */
  pgnTree?: ParsedPgnTreeDocument;
}

export interface ChessStudy {
  id: string;
  title: string;
  author: string;
  chapters: StudyChapter[];
}

export interface QuarantinedStudyEntry {
  quarantinedAt: string;
  reason: string;
  studyTitle?: string;
  rawChapterOrStudy: unknown;
}

export interface LoadStudiesResult {
  studies: ChessStudy[];
  quarantinedCount: number;
  quarantineReasons: string[];
  usedSeedFallback: boolean;
}

export interface ImportChapterResult {
  ok: boolean;
  chapter?: StudyChapter;
  warnings: PgnWarning[];
  error?: string;
}

function notifyStudiesStorageError(key: string, err: unknown): StorageIssueEvent {
  const quotaExceeded = isQuotaExceededError(err);
  const rawMsg = err instanceof Error ? err.message : String(err || 'Storage write failed');
  return reportStorageIssue({
    key,
    quotaExceeded,
    message: quotaExceeded
      ? `Browser storage quota exceeded while saving "${key}".`
      : `Could not persist "${key}": ${rawMsg}`
  });
}

export const STUDIES_STORAGE_KEY = 'gm_studies_v1';
export const STUDIES_QUARANTINE_KEY = 'gm_studies_quarantine_v1';

const VALID_NAG_BADGES = new Set<string>(['', '!', '!!', '?', '?!', '!?']);

export function buildSeedStudies(): ChessStudy[] {
  const buildNodes = (
    startFen: string,
    sans: string[],
    annotations: Record<number, { comment?: string; nag?: NagBadge }>
  ): StudyMoveNode[] => {
    const chess = new Chess(startFen);
    const out: StudyMoveNode[] = [];
    for (let idx = 0; idx < sans.length; idx++) {
      try {
        const m = chess.move(sans[idx]);
        const ann = annotations[idx];
        out.push({
          from: m.from,
          to: m.to,
          promotion: m.promotion,
          san: m.san,
          comment: ann?.comment,
          nag: ann?.nag
        });
      } catch {
        break;
      }
    }
    return out;
  };

  return [
    {
      id: 'study-opera-game',
      title: "Morphy's Opera House Attack",
      author: 'GM Studio Library',
      chapters: [
        {
          id: 'ch-opera-main',
          title: '01. Rapid Development & Open Files',
          startFen: STANDARD_START_FEN,
          orientation: 'w',
          notes: 'Prioritize piece tempo over material when an opponent lags behind in development.',
          moves: buildNodes(
            STANDARD_START_FEN,
            ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5', 'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3'],
            {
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
              2: { comment: 'The classic 4th-rank bridge lift — ready to interpose on b4 after walking the king out.', nag: '!!' },
              12: { comment: 'The rook shields the final check on b4 and the b7 pawn promotes.', nag: '!' }
            }
          )
        }
      ]
    }
  ];
}

export function isStudyChapterValid(ch: unknown): ch is StudyChapter {
  if (!ch || typeof ch !== 'object') return false;
  const candidate = ch as Partial<StudyChapter>;
  if (typeof candidate.id !== 'string' || typeof candidate.title !== 'string') return false;
  if (!Array.isArray(candidate.moves)) return false;

  try {
    const board = new Chess(candidate.startFen || STANDARD_START_FEN);
    for (const m of candidate.moves) {
      if (!m || typeof m.from !== 'string' || typeof m.to !== 'string') return false;
      board.move({ from: m.from, to: m.to, promotion: m.promotion });
    }
    return true;
  } catch {
    return false;
  }
}

export function readQuarantinedStudies(): QuarantinedStudyEntry[] {
  try {
    const raw = localStorage.getItem(STUDIES_QUARANTINE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuarantinedStudyEntry[]) : [];
  } catch {
    return [];
  }
}

function appendQuarantineEntries(entries: QuarantinedStudyEntry[]) {
  if (entries.length === 0) return;
  try {
    const existing = readQuarantinedStudies();
    const merged = [...entries, ...existing].slice(0, 25);
    localStorage.setItem(STUDIES_QUARANTINE_KEY, JSON.stringify(merged));
  } catch (err) {
    notifyStudiesStorageError(STUDIES_QUARANTINE_KEY, err);
  }
}

export function clearStudiesQuarantine(): void {
  try {
    localStorage.removeItem(STUDIES_QUARANTINE_KEY);
  } catch (err) {
    notifyStudiesStorageError(STUDIES_QUARANTINE_KEY, err);
  }
}

/**
 * Non-destructive study loader: keeps all valid studies and valid chapters intact,
 * and isolates any malformed studies/chapters or unparseable JSON into
 * `STUDIES_QUARANTINE_KEY` instead of discarding user data.
 */
export function loadStudiesSafely(): LoadStudiesResult {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STUDIES_STORAGE_KEY);
  } catch (err) {
    notifyStudiesStorageError(STUDIES_STORAGE_KEY, err);
    return {
      studies: buildSeedStudies(),
      quarantinedCount: 0,
      quarantineReasons: [],
      usedSeedFallback: true
    };
  }

  if (!raw) {
    return {
      studies: buildSeedStudies(),
      quarantinedCount: 0,
      quarantineReasons: [],
      usedSeedFallback: true
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const reason = 'Corrupt study JSON backup quarantined.';
    appendQuarantineEntries([
      {
        quarantinedAt: new Date().toISOString(),
        reason,
        rawChapterOrStudy: raw
      }
    ]);
    return {
      studies: buildSeedStudies(),
      quarantinedCount: 1,
      quarantineReasons: [reason],
      usedSeedFallback: true
    };
  }

  if (!Array.isArray(parsed)) {
    const reason = 'Unexpected non-array study storage payload quarantined.';
    appendQuarantineEntries([
      {
        quarantinedAt: new Date().toISOString(),
        reason,
        rawChapterOrStudy: parsed
      }
    ]);
    return {
      studies: buildSeedStudies(),
      quarantinedCount: 1,
      quarantineReasons: [reason],
      usedSeedFallback: true
    };
  }

  const validStudies: ChessStudy[] = [];
  const quarantined: QuarantinedStudyEntry[] = [];

  for (const item of parsed) {
    if (!item || typeof item !== 'object') {
      quarantined.push({
        quarantinedAt: new Date().toISOString(),
        reason: 'Malformed study record quarantined.',
        rawChapterOrStudy: item
      });
      continue;
    }

    const st = item as Partial<ChessStudy>;
    if (typeof st.id !== 'string' || typeof st.title !== 'string' || !Array.isArray(st.chapters)) {
      quarantined.push({
        quarantinedAt: new Date().toISOString(),
        reason: `Malformed study "${String(st.title || st.id || 'unknown')}" quarantined.`,
        studyTitle: typeof st.title === 'string' ? st.title : undefined,
        rawChapterOrStudy: item
      });
      continue;
    }

    const validChapters: StudyChapter[] = [];
    for (const ch of st.chapters) {
      if (isStudyChapterValid(ch)) {
        validChapters.push({
          ...ch,
          notes: typeof ch.notes === 'string' ? ch.notes : '',
          orientation: ch.orientation === 'b' ? 'b' : 'w'
        });
      } else {
        const chTitle = ch && typeof ch === 'object' ? (ch as { title?: string }).title : undefined;
        quarantined.push({
          quarantinedAt: new Date().toISOString(),
          reason: `Malformed chapter "${chTitle || 'untitled'}" in "${st.title}" quarantined.`,
          studyTitle: st.title,
          rawChapterOrStudy: ch
        });
      }
    }

    if (validChapters.length > 0) {
      validStudies.push({
        id: st.id,
        title: st.title,
        author: typeof st.author === 'string' ? st.author : 'You',
        chapters: validChapters
      });
    } else if (st.chapters.length === 0) {
      quarantined.push({
        quarantinedAt: new Date().toISOString(),
        reason: `Empty study "${st.title}" quarantined.`,
        studyTitle: st.title,
        rawChapterOrStudy: item
      });
    }
  }

  if (quarantined.length > 0) {
    appendQuarantineEntries(quarantined);
    if (validStudies.length > 0) {
      try {
        localStorage.setItem(STUDIES_STORAGE_KEY, JSON.stringify(validStudies));
      } catch (err) {
        notifyStudiesStorageError(STUDIES_STORAGE_KEY, err);
      }
    }
  }

  if (validStudies.length === 0) {
    return {
      studies: buildSeedStudies(),
      quarantinedCount: quarantined.length,
      quarantineReasons: quarantined.map(q => q.reason),
      usedSeedFallback: true
    };
  }

  return {
    studies: validStudies,
    quarantinedCount: quarantined.length,
    quarantineReasons: quarantined.map(q => q.reason),
    usedSeedFallback: false
  };
}

export function persistStudiesSafely(studies: ChessStudy[]): { ok: boolean; errorEvent?: StorageIssueEvent } {
  try {
    localStorage.setItem(STUDIES_STORAGE_KEY, JSON.stringify(studies));
    publishCrossTabChange('studies', STUDIES_STORAGE_KEY);
    return { ok: true };
  } catch (err) {
    const errorEvent = notifyStudiesStorageError(STUDIES_STORAGE_KEY, err);
    return { ok: false, errorEvent };
  }
}

const BADGE_TO_NAG_TOKEN: Partial<Record<NagBadge, string>> = {
  '!': '$1',
  '?': '$2',
  '!!': '$3',
  '!?': '$5',
  '?!': '$6'
};

const NAG_TOKEN_TO_BADGE: Record<string, NagBadge> = {
  $1: '!',
  $2: '?',
  $3: '!!',
  $4: '?',
  $5: '!?',
  $6: '?!'
};

function resolveBadgeFromNode(node: PgnMoveNode): NagBadge | undefined {
  if (node.nag && VALID_NAG_BADGES.has(node.nag)) return node.nag;
  if (Array.isArray(node.nags)) {
    for (const token of node.nags) {
      const badge = NAG_TOKEN_TO_BADGE[token];
      if (badge) return badge;
    }
  }
  return undefined;
}

function clonePgnNodes(nodes: PgnMoveNode[]): PgnMoveNode[] {
  return nodes.map(n => ({
    ...n,
    ...(n.nags ? { nags: [...n.nags] } : {}),
    ...(n.variations ? { variations: n.variations.map(clonePgnNodes) } : {})
  }));
}

/**
 * Parse a chapter from raw FEN or full PGN (retaining comments, NAGs, headers,
 * `[SetUp "1"]`/`[FEN]`, `[Variant]`, and nested RAV sidelines).
 */
export function importChapterFromPgnOrFen(
  rawInput: string,
  title: string,
  id: string = `ch-${Date.now()}`
): ImportChapterResult {
  const raw = rawInput.trim();
  if (!raw) {
    return {
      ok: true,
      warnings: [],
      chapter: {
        id,
        title,
        startFen: STANDARD_START_FEN,
        orientation: 'w',
        moves: [],
        notes: ''
      }
    };
  }

  const looksLikeFen = !raw.includes('[') && raw.split(/\s+/).length >= 4 && raw.split('/').length === 8;
  if (looksLikeFen) {
    try {
      const fenBoard = new Chess(raw);
      return {
        ok: true,
        warnings: [],
        chapter: {
          id,
          title,
          startFen: fenBoard.fen(),
          orientation: fenBoard.turn() === 'b' ? 'b' : 'w',
          moves: [],
          notes: ''
        }
      };
    } catch {
      // fall through to PGN parser
    }
  }

  const doc = parsePgnTree(raw);
  if (doc.moves.length === 0 && doc.startFen === STANDARD_START_FEN && doc.warnings.length > 0) {
    return {
      ok: false,
      warnings: doc.warnings,
      error: doc.warnings[0].message
    };
  }

  const moves: StudyMoveNode[] = doc.moves.map(n => {
    const badge = resolveBadgeFromNode(n);
    return {
      from: n.from,
      to: n.to,
      ...(n.promotion ? { promotion: n.promotion } : {}),
      san: n.san,
      ...(n.comment ? { comment: n.comment } : {}),
      ...(badge ? { nag: badge } : {})
    };
  });

  const hasVariations = doc.moves.some(n => Array.isArray(n.variations) && n.variations.length > 0);
  const hasHeaders = Object.keys(doc.headers).length > 0;

  return {
    ok: true,
    warnings: doc.warnings,
    chapter: {
      id,
      title,
      startFen: doc.startFen || STANDARD_START_FEN,
      orientation: 'w',
      moves,
      notes: doc.notes.trim(),
      variant: doc.variant,
      ...(hasVariations || hasHeaders ? { pgnTree: doc } : {})
    }
  };
}

/**
 * Serialize a `StudyChapter` back into lossless PGN, preserving headers,
 * `[SetUp "1"]` / `[FEN]`, chapter overview notes, move comments, `$n` NAGs,
 * and any nested RAV sidelines preserved from `pgnTree`.
 */
export function chapterToPgn(
  chapter: StudyChapter,
  studyTitle?: string,
  author?: string
): string {
  const startFen = chapter.startFen || STANDARD_START_FEN;

  if (chapter.pgnTree) {
    const baseMoves = clonePgnNodes(chapter.pgnTree.moves);
    const minLen = Math.min(baseMoves.length, chapter.moves.length);
    const matchesPrefix = chapter.moves
      .slice(0, minLen)
      .every(
        (m, i) =>
          baseMoves[i].from === m.from &&
          baseMoves[i].to === m.to &&
          baseMoves[i].san === m.san
      );

    if (matchesPrefix) {
      for (let i = 0; i < minLen; i += 1) {
        const chMove = chapter.moves[i];
        baseMoves[i].comment = chMove.comment && chMove.comment.trim() ? chMove.comment.trim() : undefined;
        baseMoves[i].nag = chMove.nag || undefined;
      }
      if (chapter.moves.length < baseMoves.length) {
        baseMoves.splice(chapter.moves.length);
      } else if (chapter.moves.length > baseMoves.length) {
        for (let i = baseMoves.length; i < chapter.moves.length; i += 1) {
          const mv = chapter.moves[i];
          baseMoves.push({
            id: createPgnNodeId(),
            from: mv.from,
            to: mv.to,
            ...(mv.promotion ? { promotion: mv.promotion } : {}),
            san: mv.san,
            ...(mv.comment && mv.comment.trim() ? { comment: mv.comment.trim() } : {}),
            ...(mv.nag ? { nag: mv.nag } : {})
          });
        }
      }
    }

    return serializePgnTree({
      headers: {
        ...chapter.pgnTree.headers,
        Event: studyTitle || chapter.pgnTree.headers.Event || 'GM Studio Study',
        Chapter: chapter.title,
        ...(author ? { Annotator: author } : {})
      },
      startFen,
      variant: chapter.variant || chapter.pgnTree.variant || 'standard',
      result: chapter.pgnTree.result || '*',
      notes: chapter.notes.trim(),
      moves: baseMoves
    });
  }

  let board: Chess;
  try {
    board = new Chess(startFen);
  } catch {
    board = new Chess();
  }

  const moves: PgnMoveNode[] = [];
  for (let i = 0; i < chapter.moves.length; i += 1) {
    const mv = chapter.moves[i];
    try {
      const played = board.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
      moves.push({
        id: `ch_n_${i + 1}`,
        from: played.from,
        to: played.to,
        ...(played.promotion ? { promotion: played.promotion } : {}),
        san: played.san,
        ...(mv.comment && mv.comment.trim() ? { comment: mv.comment.trim() } : {}),
        ...(mv.nag ? { nag: mv.nag } : {})
      });
    } catch {
      break;
    }
  }

  let result: ParsedPgnTreeDocument['result'] = '*';
  if (board.isCheckmate()) {
    result = board.turn() === 'w' ? '0-1' : '1-0';
  } else if (board.isDraw()) {
    result = '1/2-1/2';
  }

  return serializePgnTree({
    headers: {
      Event: studyTitle || 'GM Studio Study',
      Site: 'Grandmaster Studio',
      Chapter: chapter.title,
      ...(author ? { Annotator: author } : {})
    },
    startFen,
    variant: chapter.variant || 'standard',
    result,
    notes: chapter.notes.trim(),
    moves
  });
}

/**
 * Hydrates a `StudyChapter` into a `VariationTreeState` for interactive branching navigation.
 */
export function chapterToVariationTree(chapter: StudyChapter): VariationTreeState {
  if (chapter.pgnTree && chapter.pgnTree.moves.length > 0) {
    return pgnTreeToVariationTreeState(chapter.pgnTree, true);
  }

  let tree: VariationTreeState = EMPTY_TREE;
  const startFen = chapter.startFen || STANDARD_START_FEN;
  const probe = new Chess(startFen);

  for (let i = 0; i < chapter.moves.length; i += 1) {
    const mv = chapter.moves[i];
    try {
      const played = probe.move({
        from: mv.from,
        to: mv.to,
        promotion: mv.promotion || 'q'
      });
      const nodeId = `ch_n_${i + 1}`;
      tree = insertMoveIntoTree(
        tree,
        {
          from: played.from,
          to: played.to,
          promotion: played.promotion,
          san: played.san
        },
        probe.fen(),
        probe.turn() as PieceColor,
        () => nodeId
      );
      if (tree.nodes[nodeId]) {
        const nagToken = mv.nag ? BADGE_TO_NAG_TOKEN[mv.nag] : undefined;
        tree.nodes[nodeId].comment = mv.comment;
        if (nagToken) {
          tree.nodes[nodeId].nags = [nagToken];
        }
      }
    } catch {
      break;
    }
  }

  return tree;
}

/**
 * Synchronizes an updated `VariationTreeState` back into a `StudyChapter`,
 * updating both the active `moves` path and full `pgnTree` (with all sidelines preserved).
 */
export function syncChapterWithVariationTree(
  chapter: StudyChapter,
  tree: VariationTreeState,
  studyTitle?: string,
  author?: string
): StudyChapter {
  const pgnTree = variationTreeStateToPgnTree(
    tree,
    chapter.startFen || STANDARD_START_FEN,
    chapter.variant || 'standard',
    {
      Event: studyTitle || 'GM Studio Study',
      Chapter: chapter.title,
      ...(author ? { Annotator: author } : {})
    },
    chapter.notes || ''
  );

  const moves: StudyMoveNode[] = pgnTree.moves.map(n => {
    const badge = resolveBadgeFromNode(n);
    return {
      from: n.from,
      to: n.to,
      ...(n.promotion ? { promotion: n.promotion } : {}),
      san: n.san,
      ...(n.comment ? { comment: n.comment } : {}),
      ...(badge ? { nag: badge } : {})
    };
  });

  return {
    ...chapter,
    moves,
    pgnTree
  };
}

/**
 * Counts total branching points and sidelines in a variation tree.
 */
export function countChapterVariations(tree: VariationTreeState): { branchPoints: number; totalNodes: number } {
  let branchPoints = 0;
  if (tree.rootIds.length > 1) {
    branchPoints += 1;
  }
  for (const n of Object.values(tree.nodes)) {
    if (n.children.length > 1) {
      branchPoints += 1;
    }
  }
  return {
    branchPoints,
    totalNodes: Object.keys(tree.nodes).length
  };
}

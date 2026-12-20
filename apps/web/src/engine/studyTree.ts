import { Chess } from 'chess.js';
import {
  NagBadge,
  PgnMoveNode,
  PgnWarning,
  STANDARD_START_FEN,
  countPgnTreePlies,
  createPgnNodeId,
  parsePgnTree,
  serializePgnTree
} from './pgnTree';
import { safeLocalStorageGet, safeLocalStorageRemove, safeLocalStorageSet } from '../utils/asyncStorage';

export type { NagBadge, PgnWarning };

export interface StudyMoveNode {
  id: string;
  from: string;
  to: string;
  promotion?: string;
  san: string;
  comment?: string;
  nag?: NagBadge;
  nags?: string[];
  /** Alternative lines branching instead of this move from the same parent position. */
  variations?: StudyMoveNode[][];
}

export interface StudyChapter {
  id: string;
  title: string;
  startFen: string;
  orientation: 'w' | 'b';
  moves: StudyMoveNode[];
  notes: string;
}

export interface ChessStudy {
  id: string;
  title: string;
  author: string;
  chapters: StudyChapter[];
}

export interface QuarantinedStudyEntry {
  id: string;
  studyId: string;
  studyTitle: string;
  chapterTitle?: string;
  reason: string;
  quarantinedAt: string;
  rawPayload: unknown;
}

export const STUDIES_STORAGE_KEY = 'gm_studies_v1';
export const STUDIES_QUARANTINE_KEY = 'gm_studies_quarantine_v1';

export interface StudyNodeContext {
  node: StudyMoveNode;
  /** Sequence of moves from startFen leading to and including `node`. */
  path: StudyMoveNode[];
  /** Owning move line array containing `node` at `index`. */
  line: StudyMoveNode[];
  index: number;
  /** Previous move id along the active path, or null if parent is startFen. */
  parentId: string | null;
  /** Next move id along the active branch, or null at leaf. */
  nextId: string | null;
  isMainline: boolean;
}

let studyNodeSeq = 0;

export function createStudyNodeId(): string {
  studyNodeSeq += 1;
  return `sn-${Date.now().toString(36)}-${studyNodeSeq.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function sameMove(
  a: Pick<StudyMoveNode, 'from' | 'to' | 'promotion'>,
  b: Pick<StudyMoveNode, 'from' | 'to' | 'promotion'>
): boolean {
  return (
    a.from === b.from &&
    a.to === b.to &&
    (a.promotion || '') === (b.promotion || '')
  );
}

/** Recursively clone and ensure every node has an id and valid variations array. */
export function normalizeStudyLine(moves: StudyMoveNode[] = []): StudyMoveNode[] {
  return moves.map(m => ({
    id: m.id || createStudyNodeId(),
    from: m.from,
    to: m.to,
    ...(m.promotion ? { promotion: m.promotion } : {}),
    san: m.san,
    ...(m.comment ? { comment: m.comment } : {}),
    ...(m.nag ? { nag: m.nag } : {}),
    ...(Array.isArray(m.nags) && m.nags.length > 0 ? { nags: [...m.nags] } : {}),
    ...(Array.isArray(m.variations) && m.variations.length > 0
      ? {
          variations: m.variations
            .filter(v => Array.isArray(v) && v.length > 0)
            .map(v => normalizeStudyLine(v))
        }
      : {})
  }));
}

export function normalizeStudyChapter(ch: StudyChapter): StudyChapter {
  return {
    ...ch,
    startFen: ch.startFen || STANDARD_START_FEN,
    orientation: ch.orientation === 'b' ? 'b' : 'w',
    notes: ch.notes || '',
    moves: normalizeStudyLine(ch.moves || [])
  };
}

export function validateStudyLine(startFen: string, moves: StudyMoveNode[]): boolean {
  let board: Chess;
  try {
    board = new Chess(startFen || STANDARD_START_FEN);
  } catch {
    return false;
  }
  if (!Array.isArray(moves)) return false;
  for (const m of moves) {
    if (!m || typeof m.from !== 'string' || typeof m.to !== 'string' || typeof m.san !== 'string') {
      return false;
    }
    const beforeFen = board.fen();
    try {
      board.move({ from: m.from, to: m.to, promotion: m.promotion });
    } catch {
      return false;
    }
    if (Array.isArray(m.variations)) {
      for (const variation of m.variations) {
        if (!validateStudyLine(beforeFen, variation)) return false;
      }
    }
  }
  return true;
}

export function isStudyChapterTreeValid(ch: StudyChapter): boolean {
  return Boolean(ch && typeof ch.id === 'string') && validateStudyLine(ch.startFen || STANDARD_START_FEN, ch.moves || []);
}

export function readQuarantinedStudies(): QuarantinedStudyEntry[] {
  const raw = safeLocalStorageGet(STUDIES_QUARANTINE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuarantinedStudyEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendQuarantinedStudies(entries: QuarantinedStudyEntry[]): QuarantinedStudyEntry[] {
  if (entries.length === 0) return readQuarantinedStudies();
  const existing = readQuarantinedStudies();
  const merged = [...entries, ...existing].slice(0, 25);
  safeLocalStorageSet(STUDIES_QUARANTINE_KEY, JSON.stringify(merged));
  return merged;
}

export function clearQuarantinedStudies(): void {
  safeLocalStorageRemove(STUDIES_QUARANTINE_KEY);
}

/**
 * Backup-and-quarantine isolation for persisted studies:
 * preserves every valid study/chapter and isolates only corrupt/malformed chapters into
 * `STUDIES_QUARANTINE_KEY` instead of wiping user data cleanly back to seeds.
 */
export function loadStudiesWithQuarantine(
  buildSeeds: () => ChessStudy[],
  rawOverride?: string | null
): {
  studies: ChessStudy[];
  quarantined: QuarantinedStudyEntry[];
  recoveredCount: number;
} {
  const raw = rawOverride !== undefined ? rawOverride : safeLocalStorageGet(STUDIES_STORAGE_KEY);
  const existingQuarantine = readQuarantinedStudies();
  if (!raw) {
    return { studies: buildSeeds(), quarantined: existingQuarantine, recoveredCount: 0 };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const entry: QuarantinedStudyEntry = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      studyId: 'corrupt-json',
      studyTitle: 'Corrupted Studies Backup',
      reason: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Corrupted studies JSON payload',
      quarantinedAt: new Date().toISOString(),
      rawPayload: raw
    };
    const nextQ = rawOverride === undefined ? appendQuarantinedStudies([entry]) : [entry, ...existingQuarantine];
    return { studies: buildSeeds(), quarantined: nextQ, recoveredCount: 0 };
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    const entry: QuarantinedStudyEntry = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      studyId: 'empty-or-invalid-list',
      studyTitle: 'Unrecognized Studies Format',
      reason: 'Persisted studies value was empty or not a list of studies.',
      quarantinedAt: new Date().toISOString(),
      rawPayload: parsed
    };
    const nextQ = rawOverride === undefined ? appendQuarantinedStudies([entry]) : [entry, ...existingQuarantine];
    return { studies: buildSeeds(), quarantined: nextQ, recoveredCount: 0 };
  }

  const validStudies: ChessStudy[] = [];
  const newlyQuarantined: QuarantinedStudyEntry[] = [];

  for (const rawStudy of parsed) {
    const candidate = rawStudy as Partial<ChessStudy> | null;
    const stId = typeof candidate?.id === 'string' && candidate.id ? candidate.id : `unknown-${Date.now()}`;
    const stTitle = typeof candidate?.title === 'string' && candidate.title ? candidate.title : 'Untitled Study';
    const rawChapters = Array.isArray(candidate?.chapters) ? candidate.chapters : [];

    if (rawChapters.length === 0) {
      newlyQuarantined.push({
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        studyId: stId,
        studyTitle: stTitle,
        reason: 'Study contained no readable chapters.',
        quarantinedAt: new Date().toISOString(),
        rawPayload: rawStudy
      });
      continue;
    }

    const validChapters: StudyChapter[] = [];
    for (const rawChapter of rawChapters) {
      try {
        const normalizedCh = normalizeStudyChapter(rawChapter as StudyChapter);
        if (isStudyChapterTreeValid(normalizedCh)) {
          validChapters.push(normalizedCh);
        } else {
          newlyQuarantined.push({
            id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            studyId: stId,
            studyTitle: stTitle,
            chapterTitle: rawChapter?.title || 'Untitled Chapter',
            reason: 'Chapter move tree failed legal-move / FEN validation.',
            quarantinedAt: new Date().toISOString(),
            rawPayload: rawChapter
          });
        }
      } catch (err) {
        newlyQuarantined.push({
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          studyId: stId,
          studyTitle: stTitle,
          chapterTitle: rawChapter?.title || 'Untitled Chapter',
          reason: err instanceof Error ? err.message : 'Chapter normalization error',
          quarantinedAt: new Date().toISOString(),
          rawPayload: rawChapter
        });
      }
    }

    if (validChapters.length > 0) {
      validStudies.push({
        id: stId,
        title: stTitle,
        author: typeof candidate?.author === 'string' && candidate.author ? candidate.author : 'You',
        chapters: validChapters
      });
    }
  }

  const allQuarantined =
    rawOverride === undefined && newlyQuarantined.length > 0
      ? appendQuarantinedStudies(newlyQuarantined)
      : [...newlyQuarantined, ...existingQuarantine];

  if (validStudies.length === 0) {
    return { studies: buildSeeds(), quarantined: allQuarantined, recoveredCount: 0 };
  }

  if (rawOverride === undefined && newlyQuarantined.length > 0) {
    safeLocalStorageSet(STUDIES_STORAGE_KEY, JSON.stringify(validStudies));
  }

  return {
    studies: validStudies,
    quarantined: allQuarantined,
    recoveredCount: validStudies.reduce((sum, s) => sum + s.chapters.length, 0)
  };
}

export function findStudyNodeContext(
  rootMoves: StudyMoveNode[],
  targetId: string | null
): StudyNodeContext | null {
  if (!targetId) return null;

  const walk = (
    line: StudyMoveNode[],
    prefix: StudyMoveNode[],
    isMainline: boolean
  ): StudyNodeContext | null => {
    const currentPrefix = [...prefix];
    for (let i = 0; i < line.length; i += 1) {
      const node = line[i];
      const pathWithNode = [...currentPrefix, node];
      if (node.id === targetId) {
        const parentNode = currentPrefix[currentPrefix.length - 1] ?? null;
        return {
          node,
          path: pathWithNode,
          line,
          index: i,
          parentId: parentNode ? parentNode.id : null,
          nextId: line[i + 1]?.id ?? null,
          isMainline
        };
      }
      if (Array.isArray(node.variations)) {
        for (const variation of node.variations) {
          const found = walk(variation, currentPrefix, false);
          if (found) return found;
        }
      }
      currentPrefix.push(node);
    }
    return null;
  };

  return walk(rootMoves, [], true);
}

export function replayStudyToNode(
  startFen: string,
  rootMoves: StudyMoveNode[],
  activeNodeId: string | null
): Chess {
  let board: Chess;
  try {
    board = new Chess(startFen || STANDARD_START_FEN);
  } catch {
    board = new Chess();
  }
  if (!activeNodeId) return board;
  const ctx = findStudyNodeContext(rootMoves, activeNodeId);
  if (!ctx) return board;
  for (const step of ctx.path) {
    try {
      board.move({ from: step.from, to: step.to, promotion: step.promotion });
    } catch {
      break;
    }
  }
  return board;
}

export function getNextCandidateMoves(
  rootMoves: StudyMoveNode[],
  activeNodeId: string | null
): StudyMoveNode[] {
  if (!activeNodeId) {
    const first = rootMoves[0];
    if (!first) return [];
    return [first, ...(first.variations || []).map(v => v[0]).filter(Boolean)];
  }
  const ctx = findStudyNodeContext(rootMoves, activeNodeId);
  if (!ctx) return [];
  const next = ctx.line[ctx.index + 1];
  if (!next) return [];
  return [next, ...(next.variations || []).map(v => v[0]).filter(Boolean)];
}

/**
 * Play or branch a legal move from `activeNodeId`.
 * - If the continuation matches the line's next move, advances into that node without overwriting.
 * - If the continuation matches an existing variation at that ply, jumps to that variation's head.
 * - Otherwise, appends to the end of the line (if at leaf) or forks a new variation branch.
 */
export function addOrNavigateStudyMove(
  rootMoves: StudyMoveNode[],
  activeNodeId: string | null,
  played: Omit<StudyMoveNode, 'id' | 'variations'>
): { moves: StudyMoveNode[]; activeNodeId: string } {
  const clone = normalizeStudyLine(rootMoves);

  const insertIntoLine = (line: StudyMoveNode[], insertIdx: number): string => {
    const existing = line[insertIdx];
    if (!existing) {
      const created: StudyMoveNode = {
        ...played,
        id: createStudyNodeId()
      };
      line.push(created);
      return created.id;
    }
    if (sameMove(existing, played)) {
      return existing.id;
    }
    const existingVars = existing.variations || [];
    for (const variation of existingVars) {
      if (variation[0] && sameMove(variation[0], played)) {
        return variation[0].id;
      }
    }
    const forked: StudyMoveNode = {
      ...played,
      id: createStudyNodeId()
    };
    existing.variations = [...existingVars, [forked]];
    return forked.id;
  };

  if (!activeNodeId) {
    const nextId = insertIntoLine(clone, 0);
    return { moves: clone, activeNodeId: nextId };
  }

  const locateLine = (
    line: StudyMoveNode[]
  ): { line: StudyMoveNode[]; index: number } | null => {
    for (let i = 0; i < line.length; i += 1) {
      const node = line[i];
      if (node.id === activeNodeId) {
        return { line, index: i };
      }
      if (node.variations) {
        for (const variation of node.variations) {
          const found = locateLine(variation);
          if (found) return found;
        }
      }
    }
    return null;
  };

  const located = locateLine(clone);
  if (!located) {
    const nextId = insertIntoLine(clone, clone.length);
    return { moves: clone, activeNodeId: nextId };
  }

  const nextId = insertIntoLine(located.line, located.index + 1);
  return { moves: clone, activeNodeId: nextId };
}

export function updateStudyNodeById(
  rootMoves: StudyMoveNode[],
  targetId: string,
  updater: (node: StudyMoveNode) => StudyMoveNode
): StudyMoveNode[] {
  return rootMoves.map(node => {
    const updatedVariations = node.variations
      ? node.variations.map(v => updateStudyNodeById(v, targetId, updater))
      : undefined;
    const base =
      updatedVariations !== undefined
        ? { ...node, variations: updatedVariations }
        : { ...node };
    return node.id === targetId ? updater(base) : base;
  });
}

/**
 * Promote a sideline containing `targetId` up one level (making it the primary continuation
 * from its fork point, while turning the displaced continuation into its first sideline).
 */
export function promoteStudyVariation(
  rootMoves: StudyMoveNode[],
  targetId: string
): StudyMoveNode[] {
  const clone = normalizeStudyLine(rootMoves);

  const promoteInLine = (line: StudyMoveNode[]): boolean => {
    for (let i = 0; i < line.length; i += 1) {
      const node = line[i];
      const vars = node.variations || [];
      for (let vIdx = 0; vIdx < vars.length; vIdx += 1) {
        const variation = vars[vIdx];
        if (variation.some(vn => vn.id === targetId)) {
          const head = variation[0];
          const remainingTailVars = vars.filter((_, idx) => idx !== vIdx);
          const displacedMainTail = line.splice(i);
          const displacedHead = displacedMainTail[0];
          const cleanedDisplacedHead: StudyMoveNode = {
            ...displacedHead,
            variations: undefined
          };
          const displacedLine = [cleanedDisplacedHead, ...displacedMainTail.slice(1)];
          const mergedHeadVariations = [
            displacedLine,
            ...remainingTailVars,
            ...(head.variations || [])
          ];
          const promotedHead: StudyMoveNode = {
            ...head,
            variations: mergedHeadVariations.length > 0 ? mergedHeadVariations : undefined
          };
          line.push(promotedHead, ...variation.slice(1));
          return true;
        }
        if (promoteInLine(variation)) return true;
      }
    }
    return false;
  };

  promoteInLine(clone);
  return clone;
}

/**
 * Delete `targetId` and any subsequent moves in its sub-line, returning the parent node id (or null).
 */
export function deleteStudyNodeAndTail(
  rootMoves: StudyMoveNode[],
  targetId: string
): { moves: StudyMoveNode[]; nextActiveId: string | null } {
  const ctx = findStudyNodeContext(rootMoves, targetId);
  const fallbackActiveId = ctx?.parentId ?? null;
  const clone = normalizeStudyLine(rootMoves);

  const pruneLine = (line: StudyMoveNode[]): boolean => {
    for (let i = 0; i < line.length; i += 1) {
      const node = line[i];
      if (node.id === targetId) {
        if (i === 0 && node.variations && node.variations.length > 0) {
          const [firstVar, ...restVars] = node.variations;
          const promoted = [...firstVar];
          if (restVars.length > 0 && promoted[0]) {
            promoted[0] = {
              ...promoted[0],
              variations: [...(promoted[0].variations || []), ...restVars]
            };
          }
          line.splice(0, line.length, ...promoted);
        } else {
          line.splice(i);
        }
        return true;
      }
      if (node.variations) {
        for (let vIdx = 0; vIdx < node.variations.length; vIdx += 1) {
          const variation = node.variations[vIdx];
          if (variation[0]?.id === targetId) {
            node.variations.splice(vIdx, 1);
            if (node.variations.length === 0) delete node.variations;
            return true;
          }
          if (pruneLine(variation)) return true;
        }
      }
    }
    return false;
  };

  pruneLine(clone);
  const stillExists =
    fallbackActiveId && findStudyNodeContext(clone, fallbackActiveId)
      ? fallbackActiveId
      : clone[0]?.id ?? null;
  return { moves: clone, nextActiveId: fallbackActiveId ? stillExists : null };
}

function pgnNodesToStudyNodes(nodes: PgnMoveNode[]): StudyMoveNode[] {
  return nodes.map(n => ({
    id: n.id || createPgnNodeId(),
    from: n.from,
    to: n.to,
    ...(n.promotion ? { promotion: n.promotion } : {}),
    san: n.san,
    ...(n.comment ? { comment: n.comment } : {}),
    ...(n.nag ? { nag: n.nag } : {}),
    ...(n.nags ? { nags: n.nags } : {}),
    ...(n.variations && n.variations.length > 0
      ? { variations: n.variations.map(pgnNodesToStudyNodes) }
      : {})
  }));
}

function studyNodesToPgnNodes(nodes: StudyMoveNode[]): PgnMoveNode[] {
  return nodes.map(n => ({
    id: n.id || createStudyNodeId(),
    from: n.from,
    to: n.to,
    ...(n.promotion ? { promotion: n.promotion } : {}),
    san: n.san,
    ...(n.comment ? { comment: n.comment } : {}),
    ...(n.nag ? { nag: n.nag } : {}),
    ...(n.nags ? { nags: n.nags } : {}),
    ...(n.variations && n.variations.length > 0
      ? { variations: n.variations.map(studyNodesToPgnNodes) }
      : {})
  }));
}

export function parseStudyPgnTree(rawPgn: string): {
  startFen: string;
  moves: StudyMoveNode[];
  notes: string;
  headers: Record<string, string>;
  warnings: PgnWarning[];
} {
  const doc = parsePgnTree(rawPgn);
  return {
    startFen: doc.startFen,
    moves: pgnNodesToStudyNodes(doc.moves),
    notes: doc.notes,
    headers: doc.headers,
    warnings: doc.warnings
  };
}

export function exportStudyChapterPgn(studyTitle: string, chapter: StudyChapter): string {
  return serializePgnTree({
    headers: {
      Event: `${studyTitle}: ${chapter.title}`,
      Site: 'Grandmaster Studio'
    },
    startFen: chapter.startFen || STANDARD_START_FEN,
    result: '*',
    notes: chapter.notes || '',
    moves: studyNodesToPgnNodes(chapter.moves || [])
  });
}

export function countStudyTreePlies(moves: StudyMoveNode[]): number {
  return countPgnTreePlies(studyNodesToPgnNodes(moves));
}


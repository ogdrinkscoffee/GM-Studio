import { Chess } from 'chess.js';
import { PieceColor, VariationMoveNode, VariantId } from '../types/chess';
import {
  NagBadge,
  ParsedPgnTreeDocument,
  PgnMoveNode,
  STANDARD_START_FEN,
  createPgnNodeId
} from './pgnTree';
import { loadChessLenient } from './variantReplay';

export interface PlayedMove {
  from: string;
  to: string;
  promotion?: string;
  san: string;
}

export interface VariationTreeState {
  nodes: Record<string, VariationMoveNode>;
  rootIds: string[];
  currentNodeId: string | null;
  preferredChildByParent: Record<string, string>;
}

export const ROOT_KEY = '__root__';

export const EMPTY_TREE: VariationTreeState = {
  nodes: {},
  rootIds: [],
  currentNodeId: null,
  preferredChildByParent: {}
};

/** Get the path of nodes from the root down to `nodeId`. */
export function getPathToNode(
  nodes: Record<string, VariationMoveNode>,
  nodeId: string | null
): VariationMoveNode[] {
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

/** Get the suffix line following preferred/primary children down from `afterNodeId`. */
export function getPreferredSuffix(
  tree: VariationTreeState,
  afterNodeId: string | null
): VariationMoveNode[] {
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

/** Collect all descendant node IDs belonging to a subtree rooted at `rootId`. */
export function collectSubtreeIds(
  nodes: Record<string, VariationMoveNode>,
  rootId: string
): Set<string> {
  const out = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.pop()!;
    out.add(id);
    const n = nodes[id];
    if (n) {
      for (const cid of n.children) {
        queue.push(cid);
      }
    }
  }
  return out;
}

/**
 * Inserts a move into the tree at the current cursor node.
 * If the exact move already exists among the children, advances to it without creating duplicates.
 * If an alternative move is played, it creates a new branch (sideline) under the same parent!
 */
export function insertMoveIntoTree(
  tree: VariationTreeState,
  move: PlayedMove,
  fenAfter: string,
  turnAfter: PieceColor,
  makeNodeId: () => string = () => `node_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
): VariationTreeState {
  const parentId = tree.currentNodeId;
  const siblingIds = parentId ? tree.nodes[parentId]?.children ?? [] : tree.rootIds;
  const existingId = siblingIds.find(id => {
    const n = tree.nodes[id];
    return (
      n &&
      n.from === move.from &&
      n.to === move.to &&
      (n.promotion || 'q') === (move.promotion || 'q') &&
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

/**
 * Promotes a variation node so it becomes the first child (mainline) among its siblings.
 */
export function promoteVariationNode(
  tree: VariationTreeState,
  nodeId: string
): VariationTreeState {
  const node = tree.nodes[nodeId];
  if (!node) return tree;

  if (node.parentId) {
    const parent = tree.nodes[node.parentId];
    if (!parent || parent.children[0] === nodeId) return tree;
    const reordered = [nodeId, ...parent.children.filter(id => id !== nodeId)];
    return {
      ...tree,
      nodes: {
        ...tree.nodes,
        [node.parentId]: { ...parent, children: reordered }
      },
      preferredChildByParent: {
        ...tree.preferredChildByParent,
        [node.parentId]: nodeId
      }
    };
  }

  if (tree.rootIds[0] === nodeId) return tree;
  return {
    ...tree,
    rootIds: [nodeId, ...tree.rootIds.filter(id => id !== nodeId)],
    preferredChildByParent: {
      ...tree.preferredChildByParent,
      [ROOT_KEY]: nodeId
    }
  };
}

/**
 * Deletes a variation branch and all its descendants from the tree.
 */
export function deleteVariationNode(
  tree: VariationTreeState,
  nodeId: string
): VariationTreeState {
  const target = tree.nodes[nodeId];
  if (!target) return tree;

  const toRemove = collectSubtreeIds(tree.nodes, nodeId);
  const nextNodes: Record<string, VariationMoveNode> = {};

  for (const [id, n] of Object.entries(tree.nodes)) {
    if (!toRemove.has(id)) {
      nextNodes[id] = {
        ...n,
        children: n.children.filter(cid => !toRemove.has(cid))
      };
    }
  }

  const nextRootIds = tree.rootIds.filter(id => !toRemove.has(id));
  const nextCurrent =
    tree.currentNodeId && toRemove.has(tree.currentNodeId) ? target.parentId : tree.currentNodeId;

  return {
    nodes: nextNodes,
    rootIds: nextRootIds,
    currentNodeId: nextCurrent,
    preferredChildByParent: tree.preferredChildByParent
  };
}

/**
 * Builds a `VariationTreeState` from a linear sequence of moves.
 */
export function buildTreeFromLinearMoves(
  moves: PlayedMove[],
  startFen: string,
  makeNodeId: () => string = () => `node_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
): VariationTreeState {
  let tree: VariationTreeState = EMPTY_TREE;
  const probe = loadChessLenient(startFen);

  for (const mv of moves) {
    try {
      const played = probe.move({
        from: mv.from,
        to: mv.to,
        promotion: mv.promotion || 'q'
      });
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
        makeNodeId
      );
    } catch {
      break;
    }
  }

  return tree;
}

const NAG_SYMBOL_TO_TOKEN: Partial<Record<NagBadge, string>> = {
  '!': '$1',
  '?': '$2',
  '!!': '$3',
  '!?': '$5',
  '?!': '$6'
};

const NAG_TOKEN_TO_SYMBOL: Record<string, NagBadge> = {
  $1: '!',
  $2: '?',
  $3: '!!',
  $4: '?',
  $5: '!?',
  $6: '?!'
};

function parseNagTokens(node: PgnMoveNode): string[] {
  const out: string[] = [];
  if (node.nag && NAG_SYMBOL_TO_TOKEN[node.nag]) {
    out.push(NAG_SYMBOL_TO_TOKEN[node.nag]!);
  }
  if (Array.isArray(node.nags)) {
    for (const raw of node.nags) {
      if (/^\$\d+$/.test(raw) && !out.includes(raw)) {
        out.push(raw);
      }
    }
  }
  return out;
}

/**
 * Converts a `ParsedPgnTreeDocument` into `VariationTreeState` for interactive branching navigation.
 */
export function pgnTreeToVariationTreeState(
  doc: ParsedPgnTreeDocument,
  activeCursorAtStart = false
): VariationTreeState {
  const nodes: Record<string, VariationMoveNode> = {};
  const rootIds: string[] = [];
  const preferredChildByParent: Record<string, string> = {};

  const attachChild = (parentId: string | null, childId: string) => {
    if (parentId) {
      const parent = nodes[parentId];
      if (parent && !parent.children.includes(childId)) {
        parent.children.push(childId);
      }
      if (!preferredChildByParent[parentId]) {
        preferredChildByParent[parentId] = childId;
      }
    } else {
      if (!rootIds.includes(childId)) rootIds.push(childId);
      if (!preferredChildByParent[ROOT_KEY]) {
        preferredChildByParent[ROOT_KEY] = childId;
      }
    }
  };

  const walkLine = (line: PgnMoveNode[], startFen: string, parentId: string | null, basePly: number) => {
    const board = loadChessLenient(startFen || STANDARD_START_FEN);
    let currentParentId = parentId;

    for (let i = 0; i < line.length; i += 1) {
      const mv = line[i];
      const beforeFen = board.fen();

      // Any variations attached to this move branch off the SAME parent position (before `mv` is played)
      const id = mv.id || createPgnNodeId();
      try {
        board.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
      } catch {
        try {
          board.move(mv.san);
        } catch {
          // keep board state if variant/drop move cannot be replayed by chess.js
        }
      }

      const nags = parseNagTokens(mv);
      const node: VariationMoveNode = {
        id,
        parentId: currentParentId,
        ply: basePly + i + 1,
        san: mv.san,
        from: mv.from,
        to: mv.to,
        ...(mv.promotion ? { promotion: mv.promotion } : {}),
        fenAfter: board.fen(),
        turnAfter: board.turn() as PieceColor,
        children: [],
        ...(nags.length > 0 ? { nags } : {}),
        ...(mv.comment ? { comment: mv.comment } : {})
      };
      nodes[id] = node;
      attachChild(currentParentId, id);

      if (Array.isArray(mv.variations) && mv.variations.length > 0) {
        for (const variation of mv.variations) {
          if (variation.length > 0) {
            walkLine(variation, beforeFen, currentParentId, basePly + i);
          }
        }
      }

      currentParentId = id;
    }
  };

  walkLine(doc.moves, doc.startFen || STANDARD_START_FEN, null, 0);

  let tipId: string | null = null;
  if (!activeCursorAtStart) {
    let curId: string | undefined = rootIds[0];
    let guard = 0;
    while (curId && guard < 2000) {
      tipId = curId;
      curId = nodes[curId]?.children[0];
      guard += 1;
    }
  }

  return {
    nodes,
    rootIds,
    currentNodeId: tipId,
    preferredChildByParent
  };
}

/**
 * Converts a `VariationTreeState` back into a `ParsedPgnTreeDocument` retaining all sidelines, comments, and NAGs.
 */
export function variationTreeStateToPgnTree(
  tree: VariationTreeState,
  startFen: string,
  variant: VariantId = 'standard',
  headers: Record<string, string> = {},
  notes = ''
): ParsedPgnTreeDocument {
  const buildLine = (firstId: string | undefined): PgnMoveNode[] => {
    const line: PgnMoveNode[] = [];
    let curId = firstId;
    let guard = 0;

    while (curId && guard < 2000) {
      const n = tree.nodes[curId];
      if (!n) break;

      const siblingIds = n.parentId ? tree.nodes[n.parentId]?.children ?? [] : tree.rootIds;
      const altSiblingIds =
        siblingIds[0] === curId ? siblingIds.filter(sid => sid !== curId) : [];

      const rawNags = Array.isArray(n.nags) ? [...n.nags] : [];
      const firstBadge = rawNags.map(tok => NAG_TOKEN_TO_SYMBOL[tok]).find(Boolean);

      const variations = altSiblingIds
        .map(sid => buildLine(sid))
        .filter(v => v.length > 0);

      line.push({
        id: n.id,
        from: n.from,
        to: n.to,
        ...(n.promotion ? { promotion: n.promotion } : {}),
        san: n.san,
        ...(n.comment && n.comment.trim() ? { comment: n.comment.trim() } : {}),
        ...(firstBadge ? { nag: firstBadge } : {}),
        ...(rawNags.length > 0 ? { nags: rawNags } : {}),
        ...(variations.length > 0 ? { variations } : {})
      });

      curId = n.children[0];
      guard += 1;
    }

    return line;
  };

  const mergedHeaders: Record<string, string> = {
    Event: 'GM Studio Study',
    Site: 'Grandmaster Studio',
    ...headers
  };

  return {
    headers: mergedHeaders,
    startFen: startFen || STANDARD_START_FEN,
    variant,
    result: '*',
    notes,
    moves: buildLine(tree.rootIds[0]),
    warnings: [],
    gameCountInSource: 1
  };
}

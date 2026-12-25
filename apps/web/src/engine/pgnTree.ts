import { Chess, PieceSymbol, Square } from 'chess.js';
import { GameHistoryItem, PieceColor, VariantId } from '../types/chess';
import { CHESS_VARIANTS } from './variants';
import {
  CrazyhousePockets,
  addPocketPiece,
  applyCrazyhouseDropToChess,
  isCrazyhouseDropNotation,
  loadChessLenient
} from './variantReplay';

export type NagBadge = '' | '!' | '!!' | '?' | '??' | '?!' | '!?';

export type PgnWarningCode =
  | 'empty_input'
  | 'multi_game_truncated'
  | 'invalid_fen'
  | 'unclosed_comment'
  | 'unclosed_variation'
  | 'stray_closing_paren'
  | 'orphan_variation'
  | 'illegal_move'
  | 'partial_recovery';

export interface PgnWarning {
  code: PgnWarningCode;
  message: string;
  token?: string;
  ply?: number;
  depth?: number;
}

export interface PgnMoveNode {
  id: string;
  from: string;
  to: string;
  promotion?: string;
  san: string;
  comment?: string;
  nag?: NagBadge;
  /** Raw numeric NAG tokens beyond the 6 primary glyph badges (e.g. "$10", "$14"). */
  nags?: string[];
  /** Alternative sidelines branching at this ply (before this move is played). */
  variations?: PgnMoveNode[][];
}

export interface ParsedPgnTreeDocument {
  headers: Record<string, string>;
  startFen: string;
  variant: VariantId;
  variantRaw?: string;
  result: GameHistoryItem['result'];
  notes: string;
  moves: PgnMoveNode[];
  warnings: PgnWarning[];
  gameCountInSource: number;
}

export const STANDARD_START_FEN = new Chess().fen();
const VALID_RESULTS = new Set<GameHistoryItem['result']>(['1-0', '0-1', '1/2-1/2', '*']);

type RawToken =
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comment'; value: string }
  | { type: 'nag'; value: string }
  | { type: 'word'; value: string };

const NAG_CODE_MAP: Record<string, NagBadge> = {
  $1: '!',
  $2: '?',
  $3: '!!',
  $4: '??',
  $5: '!?',
  $6: '?!'
};

const BADGE_TO_PGN_NAG: Partial<Record<NagBadge, string>> = {
  '!': '$1',
  '?': '$2',
  '!!': '$3',
  '??': '$4',
  '!?': '$5',
  '?!': '$6'
};

let pgnNodeSeq = 0;

export function createPgnNodeId(): string {
  pgnNodeSeq += 1;
  return `pgn-${Date.now().toString(36)}-${pgnNodeSeq.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function normalizeVariantHeader(rawVariant: string | undefined): {
  variant: VariantId;
  variantRaw?: string;
} {
  const clean = (rawVariant || '').trim();
  if (!clean) return { variant: 'standard' };
  const lower = clean.toLowerCase().replace(/[\s_-]+/g, '');
  const map: Record<string, VariantId> = {
    standard: 'standard',
    chess: 'standard',
    fromposition: 'standard',
    crazyhouse: 'crazyhouse',
    zh: 'crazyhouse',
    chess960: 'chess960',
    fischerandom: 'chess960',
    fischer960: 'chess960',
    kingofthehill: 'king_of_the_hill',
    koth: 'king_of_the_hill',
    threecheck: 'three_check',
    '3check': 'three_check',
    atomic: 'atomic',
    horde: 'horde',
    antichess: 'antichess',
    suicide: 'antichess',
    giveaway: 'giveaway',
    racingkings: 'racing_kings',
    chaturanga: 'chaturanga',
    shatranj: 'shatranj',
    capablanca: 'capablanca_10x8',
    capablanca10x8: 'capablanca_10x8',
    gothic: 'gothic',
    grand: 'grand_10x10',
    grand10x10: 'grand_10x10',
    janus: 'janus',
    embassy: 'embassy',
    losalamos: 'los_alamos',
    gardner: 'minichess_5x5',
    minichess5x5: 'minichess_5x5',
    micro: 'microchess_4x5',
    makruk: 'makruk',
    almost: 'almost_chess',
    amazon: 'amazon_chess',
    extinction: 'extinction',
    duckchess: 'duck_chess',
    absorption: 'absorption',
    knightmare: 'knightmare',
    checkless: 'checkless',
    transcendental: 'transcendental',
    cylinderchess: 'cylinder_chess',
    gridchess: 'grid_chess',
    progressivechess: 'progressive_chess',
    shogi: 'shogi',
    minishogi: 'minishogi',
    xiangqi: 'xiangqi',
    janggi: 'janggi'
  };
  if (lower in map) {
    return { variant: map[lower], variantRaw: clean };
  }
  const byId = CHESS_VARIANTS.find(v => v.id === clean.toLowerCase());
  if (byId) {
    return { variant: byId.id, variantRaw: clean };
  }
  return { variant: 'standard', variantRaw: clean };
}

export function splitPgnGames(rawText: string): string[] {
  const normalized = rawText.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];
  const starts = [...normalized.matchAll(/^\s*\[Event\s+"/gm)].map(m => m.index ?? 0);
  if (starts.length <= 1) return [normalized];
  const games: string[] = [];
  for (let i = 0; i < starts.length; i += 1) {
    const end = i + 1 < starts.length ? starts[i + 1] : normalized.length;
    const slice = normalized.slice(starts[i], end).trim();
    if (slice) games.push(slice);
  }
  return games.length > 0 ? games : [normalized];
}

function tokenizePgnBody(body: string, warnings: PgnWarning[]): RawToken[] {
  const tokens: RawToken[] = [];
  let i = 0;
  const n = body.length;

  while (i < n) {
    const ch = body[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === ';') {
      const end = body.indexOf('\n', i);
      const comment = (end === -1 ? body.slice(i + 1) : body.slice(i + 1, end)).trim();
      if (comment) tokens.push({ type: 'comment', value: comment });
      i = end === -1 ? n : end + 1;
      continue;
    }
    if (ch === '{') {
      const end = body.indexOf('}', i + 1);
      if (end === -1) {
        const rest = body.slice(i + 1).trim();
        warnings.push({
          code: 'unclosed_comment',
          message: 'Unclosed "{" comment at end of PGN was auto-closed cleanly.'
        });
        if (rest) tokens.push({ type: 'comment', value: rest });
        break;
      }
      const comment = body.slice(i + 1, end).trim();
      if (comment) tokens.push({ type: 'comment', value: comment });
      i = end + 1;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i += 1;
      continue;
    }
    if (ch === '$') {
      let j = i + 1;
      while (j < n && /\d/.test(body[j])) j += 1;
      if (j > i + 1) {
        tokens.push({ type: 'nag', value: body.slice(i, j) });
      }
      i = j;
      continue;
    }
    let j = i;
    while (j < n && !/[\s{}();]/.test(body[j])) j += 1;
    tokens.push({ type: 'word', value: body.slice(i, j) });
    i = j;
  }

  return tokens;
}

function splitSanSuffix(rawWord: string): { san: string; nag: NagBadge } {
  const stripped = rawWord.replace(/^\d+\.+/, '').replace(/\.{1,3}$/, '');
  const suffixes: NagBadge[] = ['!!', '!?', '?!', '!', '?'];
  for (const sfx of suffixes) {
    if (stripped.endsWith(sfx)) {
      return { san: stripped.slice(0, stripped.length - sfx.length), nag: sfx };
    }
  }
  return { san: stripped, nag: '' };
}

function clonePockets(pockets: CrazyhousePockets): CrazyhousePockets {
  return { w: [...pockets.w], b: [...pockets.b] };
}

function resolveStartFen(
  headers: Record<string, string>,
  variant: VariantId,
  warnings: PgnWarning[]
): string {
  const explicitFen = headers.FEN?.trim();
  if (explicitFen) {
    try {
      return new Chess(explicitFen).fen();
    } catch {
      try {
        // Allow variant FENs (e.g. Horde, Crazyhouse w/ brackets stripped, Racing Kings)
        const baseFen = explicitFen.replace(/\[[^\]]*\]/, '');
        return loadChessLenient(baseFen).fen();
      } catch {
        warnings.push({
          code: 'invalid_fen',
          message: `Invalid [FEN] header "${explicitFen}"; fell back to starting position.`,
          token: explicitFen
        });
      }
    }
  }
  const variantFen = CHESS_VARIANTS.find(v => v.id === variant)?.startFen;
  if (variantFen) {
    try {
      return loadChessLenient(variantFen).fen();
    } catch {
      return STANDARD_START_FEN;
    }
  }
  return STANDARD_START_FEN;
}

function extractSeedPockets(rawFen: string | undefined): CrazyhousePockets {
  if (!rawFen) return { w: [], b: [] };
  const m = /\[([PNBRQpnbrq]+)\]/.exec(rawFen);
  if (!m) return { w: [], b: [] };
  const w: PieceSymbol[] = [];
  const b: PieceSymbol[] = [];
  for (const ch of m[1]) {
    const low = ch.toLowerCase() as PieceSymbol;
    if (ch === ch.toUpperCase()) w.push(low);
    else b.push(low);
  }
  return { w, b };
}

function tryPlaySan(board: Chess, san: string) {
  const candidates = [san];
  // Normalize 0-0 / 0-0-0 to O-O / O-O-O
  if (/^0-0-0([+#]?)$/.test(san)) {
    candidates.push(san.replace(/^0-0-0/, 'O-O-O'));
  } else if (/^0-0([+#]?)$/.test(san)) {
    candidates.push(san.replace(/^0-0/, 'O-O'));
  }
  // Normalize compact underpromotion like e8N+ -> e8=N+
  const compactPromo = /^([a-h](?:x[a-h])?[18])([QRBNqrbn])([+#]?)$/.exec(san);
  if (compactPromo) {
    candidates.push(`${compactPromo[1]}=${compactPromo[2].toUpperCase()}${compactPromo[3]}`);
  }

  for (const candidate of candidates) {
    try {
      const m = board.move(candidate);
      if (m) return m;
    } catch {
      // try next normalization or UCI fallback
    }
  }

  // Handle UCI coordinate fallback (e.g. e7e8n)
  const uci = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/i.exec(san);
  if (uci) {
    try {
      return board.move({
        from: uci[1].toLowerCase() as Square,
        to: uci[2].toLowerCase() as Square,
        ...(uci[3] ? { promotion: uci[3].toLowerCase() } : {})
      });
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Lossless recursive PGN parser supporting nested RAV `( ... )`, `{ comments }`, `; comments`,
 * `$NAG`s, underpromotions (`e8=N+`), Crazyhouse `@` drops (`N@f3+`), and dirty-PGN fault tolerance.
 */
export function parsePgnTree(rawPgn: string): ParsedPgnTreeDocument {
  const warnings: PgnWarning[] = [];
  const sourceGames = splitPgnGames(rawPgn);
  if (sourceGames.length === 0) {
    warnings.push({
      code: 'empty_input',
      message: 'Empty PGN input.'
    });
    return {
      headers: {},
      startFen: STANDARD_START_FEN,
      variant: 'standard',
      result: '*',
      notes: '',
      moves: [],
      warnings,
      gameCountInSource: 0
    };
  }
  if (sourceGames.length > 1) {
    warnings.push({
      code: 'multi_game_truncated',
      message: `Detected ${sourceGames.length} games in PGN; loaded the first game into the tree.`
    });
  }

  const normalized = sourceGames[0];
  const headers: Record<string, string> = {};
  let bodyStart = 0;
  const headerRegex = /^\s*\[([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\]\s*(?:\n|$)/gm;
  let match: RegExpExecArray | null;
  while ((match = headerRegex.exec(normalized)) !== null) {
    headers[match[1]] = match[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    bodyStart = match.index + match[0].length;
  }

  const { variant, variantRaw } = normalizeVariantHeader(headers.Variant);
  const startFen = resolveStartFen(headers, variant, warnings);
  const initialPockets = extractSeedPockets(headers.FEN);
  const body = normalized.slice(bodyStart);
  const tokens = tokenizePgnBody(body, warnings);

  let cursor = 0;
  let notes = '';
  let detectedResult: GameHistoryItem['result'] = VALID_RESULTS.has(
    headers.Result as GameHistoryItem['result']
  )
    ? (headers.Result as GameHistoryItem['result'])
    : '*';

  const parseLine = (
    lineStartFen: string,
    lineStartPockets: CrazyhousePockets,
    allowLeadingNotes: boolean,
    depth: number
  ): { moves: PgnMoveNode[]; closedByParen: boolean } => {
    const board = loadChessLenient(lineStartFen);
    let pockets = clonePockets(lineStartPockets);
    const out: PgnMoveNode[] = [];
    let lastPreMoveFen = lineStartFen;
    let lastPreMovePockets = clonePockets(lineStartPockets);
    let lineCorrupted = false;

    while (cursor < tokens.length) {
      const tok = tokens[cursor];

      if (tok.type === 'paren') {
        if (tok.value === ')') {
          cursor += 1;
          if (depth === 0) {
            warnings.push({
              code: 'stray_closing_paren',
              message: 'Ignored stray ")" closing parenthesis in mainline.',
              ply: out.length,
              depth
            });
            continue;
          }
          return { moves: out, closedByParen: true };
        }
        // Opening "(" variation branching from last move's pre-move state
        cursor += 1;
        const subResult = parseLine(lastPreMoveFen, lastPreMovePockets, false, depth + 1);
        const anchor = out[out.length - 1];
        if (anchor && subResult.moves.length > 0) {
          anchor.variations = [...(anchor.variations || []), subResult.moves];
        } else if (subResult.moves.length > 0 && !anchor) {
          warnings.push({
            code: 'orphan_variation',
            message: 'Variation "(" appeared before any move in its parent line and could not anchor.',
            ply: out.length,
            depth: depth + 1
          });
        }
        continue;
      }

      if (tok.type === 'comment') {
        cursor += 1;
        const last = out[out.length - 1];
        if (last) {
          last.comment = last.comment ? `${last.comment} ${tok.value}` : tok.value;
        } else if (allowLeadingNotes) {
          notes = notes ? `${notes}\n${tok.value}` : tok.value;
        }
        continue;
      }

      if (tok.type === 'nag') {
        cursor += 1;
        const last = out[out.length - 1];
        if (last) {
          const mapped = NAG_CODE_MAP[tok.value];
          if (mapped && !last.nag) {
            last.nag = mapped;
          }
          const existing = last.nags || [];
          if (!existing.includes(tok.value)) {
            last.nags = [...existing, tok.value];
          }
        }
        continue;
      }

      cursor += 1;
      const word = tok.value;
      if (!word || /^\d+\.+$/.test(word)) {
        continue;
      }
      if (word === '1-0' || word === '0-1' || word === '1/2-1/2' || word === '*') {
        if (depth === 0 && detectedResult === '*') {
          detectedResult = word;
        }
        continue;
      }

      // Clean leftover trailing move number or punctuation noise cleanly
      const { san, nag } = splitSanSuffix(word);
      if (!san) continue;

      if (lineCorrupted) {
        // Still allow nested sibling/child parens to be skipped cleanly above, while warning once
        continue;
      }

      const beforeFen = board.fen();
      const beforePockets = clonePockets(pockets);

      if (isCrazyhouseDropNotation(san)) {
        const dropRes = applyCrazyhouseDropToChess(board, san, pockets);
        if (!dropRes) {
          warnings.push({
            code: 'illegal_move',
            message: `Skipped invalid Crazyhouse drop token "${san}" at ply ${out.length + 1}.`,
            token: san,
            ply: out.length + 1,
            depth
          });
          lineCorrupted = true;
          warnings.push({
            code: 'partial_recovery',
            message: `Recovered ${out.length} valid ply/plies in branch before invalid token "${san}".`,
            token: san,
            ply: out.length,
            depth
          });
          continue;
        }
        const checkSuffix = dropRes.chess.isCheckmate()
          ? '#'
          : dropRes.chess.inCheck()
          ? '+'
          : '';
        lastPreMoveFen = beforeFen;
        lastPreMovePockets = beforePockets;
        board.load(dropRes.chess.fen(), { skipValidation: true });
        pockets = dropRes.pockets;
        out.push({
          id: createPgnNodeId(),
          from: dropRes.piece.toUpperCase(),
          to: dropRes.to,
          san: `${dropRes.san}${checkSuffix}`,
          ...(nag ? { nag, nags: BADGE_TO_PGN_NAG[nag] ? [BADGE_TO_PGN_NAG[nag]!] : undefined } : {})
        });
        continue;
      }

      const played = tryPlaySan(board, san);
      if (!played) {
        warnings.push({
          code: 'illegal_move',
          message: `Skipped illegal or unrecognized move "${san}" at ply ${out.length + 1}.`,
          token: san,
          ply: out.length + 1,
          depth
        });
        lineCorrupted = true;
        warnings.push({
          code: 'partial_recovery',
          message: `Recovered ${out.length} valid ply/plies in branch before illegal move "${san}".`,
          token: san,
          ply: out.length,
          depth
        });
        continue;
      }

      if (variant === 'crazyhouse' && played.captured) {
        pockets = addPocketPiece(pockets, played.color as PieceColor, played.captured);
      }

      lastPreMoveFen = beforeFen;
      lastPreMovePockets = beforePockets;
      out.push({
        id: createPgnNodeId(),
        from: played.from,
        to: played.to,
        ...(played.promotion ? { promotion: played.promotion } : {}),
        san: played.san,
        ...(nag ? { nag, nags: BADGE_TO_PGN_NAG[nag] ? [BADGE_TO_PGN_NAG[nag]!] : undefined } : {})
      });
    }

    if (depth > 0) {
      warnings.push({
        code: 'unclosed_variation',
        message: `Unclosed "(" variation at depth ${depth} was auto-closed at end of PGN.`,
        ply: out.length,
        depth
      });
    }

    return { moves: out, closedByParen: false };
  };

  const root = parseLine(startFen, initialPockets, true, 0);

  return {
    headers,
    startFen,
    variant,
    ...(variantRaw ? { variantRaw } : {}),
    result: detectedResult,
    notes,
    moves: root.moves,
    warnings,
    gameCountInSource: sourceGames.length
  };
}

function escapeHeaderValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function serializePgnMoveLine(
  line: PgnMoveNode[],
  startFen: string = STANDARD_START_FEN,
  forceMoveNumberOnFirst: boolean = false
): string {
  const parts: string[] = [];
  const fenParts = (startFen || STANDARD_START_FEN).split(' ');
  let turn: PieceColor = fenParts[1] === 'b' ? 'b' : 'w';
  let moveNo = parseInt(fenParts[5] || '1', 10) || 1;
  let needMoveNo = forceMoveNumberOnFirst;
  const sim = loadChessLenient(startFen || STANDARD_START_FEN);
  let pockets: CrazyhousePockets = extractSeedPockets(startFen);

  for (let i = 0; i < line.length; i += 1) {
    const node = line[i];
    const preFen = sim.fen();
    if (turn === 'w') {
      parts.push(`${moveNo}.`);
    } else if (i === 0 || needMoveNo) {
      parts.push(`${moveNo}...`);
    }
    needMoveNo = false;

    const tokenParts: string[] = [node.san];
    const writtenNags = new Set<string>();
    if (node.nag && BADGE_TO_PGN_NAG[node.nag]) {
      const code = BADGE_TO_PGN_NAG[node.nag]!;
      tokenParts.push(code);
      writtenNags.add(code);
    }
    if (Array.isArray(node.nags)) {
      for (const n of node.nags) {
        if (/^\$\d+$/.test(n) && !writtenNags.has(n)) {
          tokenParts.push(n);
          writtenNags.add(n);
        }
      }
    }
    parts.push(tokenParts.join(' '));

    if (node.comment && node.comment.trim()) {
      parts.push(`{ ${node.comment.replace(/[{}]/g, '').trim()} }`);
      needMoveNo = true;
    }

    if (Array.isArray(node.variations) && node.variations.length > 0) {
      for (const variation of node.variations) {
        if (variation.length === 0) continue;
        parts.push(`(${serializePgnMoveLine(variation, preFen, true)})`);
        needMoveNo = true;
      }
    }

    if (isCrazyhouseDropNotation(node.san)) {
      const drop = applyCrazyhouseDropToChess(sim, node.san, pockets);
      if (!drop) break;
      sim.load(drop.chess.fen(), { skipValidation: true });
      pockets = drop.pockets;
    } else {
      try {
        const played = sim.move({
          from: node.from as Square,
          to: node.to as Square,
          promotion: node.promotion as PieceSymbol | undefined
        });
        if (played.captured) {
          pockets = addPocketPiece(pockets, played.color as PieceColor, played.captured);
        }
      } catch {
        try {
          const playedBySan = sim.move(node.san);
          if (playedBySan.captured) {
            pockets = addPocketPiece(pockets, playedBySan.color as PieceColor, playedBySan.captured);
          }
        } catch {
          break;
        }
      }
    }

    if (turn === 'b') moveNo += 1;
    turn = turn === 'w' ? 'b' : 'w';
  }

  return parts.join(' ');
}

export interface SerializePgnTreeInput {
  headers?: Record<string, string>;
  startFen?: string;
  variant?: VariantId;
  variantRaw?: string;
  result?: GameHistoryItem['result'];
  notes?: string;
  moves: PgnMoveNode[];
}

/**
 * Losslessly serialize a PGN tree document preserving metadata tags (`[FEN]`, `[SetUp]`,
 * `[Variant]`, `[Result]`), comments, `$NAG`s, nested RAVs, underpromotions, and `@` drops.
 */
export function serializePgnTree(doc: SerializePgnTreeInput): string {
  const startFen = doc.startFen || STANDARD_START_FEN;
  const result: GameHistoryItem['result'] = doc.result || (doc.headers?.Result as GameHistoryItem['result']) || '*';
  const orderedHeaders: [string, string][] = [];
  const seenKeys = new Set<string>();

  const pushHeader = (key: string, value: string | undefined) => {
    if (!value) return;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    orderedHeaders.push([key, value]);
  };

  const baseHeaders = doc.headers || {};
  pushHeader('Event', baseHeaders.Event || 'Grandmaster Studio');
  pushHeader('Site', baseHeaders.Site || 'Grandmaster Studio');
  if (baseHeaders.Date) pushHeader('Date', baseHeaders.Date);
  if (baseHeaders.Round) pushHeader('Round', baseHeaders.Round);
  if (baseHeaders.White) pushHeader('White', baseHeaders.White);
  if (baseHeaders.Black) pushHeader('Black', baseHeaders.Black);
  pushHeader('Result', result);

  for (const [k, v] of Object.entries(baseHeaders)) {
    if (k === 'SetUp' || k === 'FEN' || k === 'Variant' || k === 'Result') continue;
    pushHeader(k, v);
  }

  const variantLabel =
    doc.variantRaw ||
    baseHeaders.Variant ||
    (doc.variant && doc.variant !== 'standard'
      ? CHESS_VARIANTS.find(v => v.id === doc.variant)?.name || doc.variant
      : undefined);
  if (variantLabel) {
    pushHeader('Variant', variantLabel);
  }

  if (baseHeaders.FEN || (startFen && startFen !== STANDARD_START_FEN)) {
    pushHeader('SetUp', baseHeaders.SetUp || '1');
    pushHeader('FEN', baseHeaders.FEN || startFen);
  }

  const headerBlock = orderedHeaders
    .map(([k, v]) => `[${k} "${escapeHeaderValue(v)}"]`)
    .join('\n');

  const leadingNote = doc.notes && doc.notes.trim() ? `{ ${doc.notes.replace(/[{}]/g, '').trim()} } ` : '';
  const moveBody = serializePgnMoveLine(doc.moves, startFen, false);
  const body = `${leadingNote}${moveBody}${moveBody ? ' ' : ''}${result}`.trim();

  return `${headerBlock}\n\n${body}\n`;
}

export function countPgnTreePlies(moves: PgnMoveNode[]): number {
  let total = 0;
  for (const m of moves) {
    total += 1;
    if (m.variations) {
      for (const v of m.variations) {
        total += countPgnTreePlies(v);
      }
    }
  }
  return total;
}

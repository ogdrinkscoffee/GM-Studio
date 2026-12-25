import { ChessRulesAdapter } from '../rules/chessRulesAdapter';
import { SubsystemStore, studioSubsystemStore } from '../types/subsystem';
import { POLYGLOT_RANDOM64 } from './polyglotRandom64';

/**
 * Polyglot book.bin binary reader + exact Zobrist hashing engine.
 *
 * - Queries 16-byte big-endian sorted entries via O(log N) binary seek (ByteRangeReader)
 *   so ~177.98 MB (~11.12M entries) never needs to load into JS heap memory.
 * - Uses the official 781-entry Fabien Letouzey Polyglot Random64 Zobrist table by default.
 * - Implements the exact Polyglot en-passant invariant: XOR Random64[772 + epFile]
 *   ONLY when an enemy pawn is actually adjacent on the capture rank.
 * - Decodes Polyglot castling encodings (king-captures-rook e1h1 -> e1g1, etc.).
 * - Fails closed explicitly (DEGRADED) when book.bin is missing — never fabricates opening moves.
 */

export const POLYGLOT_ENTRY_BYTES = 16;
export const POLYGLOT_TABLE_LENGTH = 781;

export interface PolyglotEntry {
  key: bigint;
  rawMove: number;
  uci: string;
  weight: number;
  learn: number;
}

export interface BookExplorerCandidate {
  uci: string;
  san: string;
  weight: number;
  sharePercent: number;
  learn: number;
}

export interface ByteRangeReader {
  readonly totalBytes: number;
  readRange(offset: number, length: number): Promise<Uint8Array>;
}

const PIECE_INDEX: Record<string, number> = {
  p: 0,
  P: 1,
  n: 2,
  N: 3,
  b: 4,
  B: 5,
  r: 6,
  R: 7,
  q: 8,
  Q: 9,
  k: 10,
  K: 11
};

const PROMO_CHARS = ['', 'n', 'b', 'r', 'q'] as const;

export function decodePolyglotMove(rawMove: number, turn: 'w' | 'b', fenPlacement?: string): string {
  const toFile = rawMove & 0x7;
  const toRow = (rawMove >> 3) & 0x7;
  const fromFile = (rawMove >> 6) & 0x7;
  const fromRow = (rawMove >> 9) & 0x7;
  const promoIdx = (rawMove >> 12) & 0x7;

  const from = `${String.fromCharCode(97 + fromFile)}${fromRow + 1}`;
  let to = `${String.fromCharCode(97 + toFile)}${toRow + 1}`;
  const promo = PROMO_CHARS[promoIdx] ?? '';

  // Polyglot encodes castling as king moving to rook square.
  const isKingStart =
    (turn === 'w' && from === 'e1' && (to === 'h1' || to === 'a1')) ||
    (turn === 'b' && from === 'e8' && (to === 'h8' || to === 'a8'));

  if (isKingStart && (!fenPlacement || hasKingOnStart(fenPlacement, turn))) {
    if (from === 'e1' && to === 'h1') to = 'g1';
    else if (from === 'e1' && to === 'a1') to = 'c1';
    else if (from === 'e8' && to === 'h8') to = 'g8';
    else if (from === 'e8' && to === 'a8') to = 'c8';
  }

  return `${from}${to}${promo}`;
}

export function encodePolyglotMove(uci: string): number {
  const clean = uci.trim().toLowerCase();
  if (!/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(clean)) {
    throw new Error(`Invalid UCI move for Polyglot encoding: "${uci}"`);
  }
  const fromFile = clean.charCodeAt(0) - 97;
  const fromRow = Number(clean[1]) - 1;
  const toFile = clean.charCodeAt(2) - 97;
  const toRow = Number(clean[3]) - 1;
  const promoChar = clean[4] ?? '';
  const promoIdx = promoChar ? PROMO_CHARS.indexOf(promoChar as (typeof PROMO_CHARS)[number]) : 0;
  return toFile | (toRow << 3) | (fromFile << 6) | (fromRow << 9) | (Math.max(0, promoIdx) << 12);
}

function hasKingOnStart(placement: string, turn: 'w' | 'b'): boolean {
  const board = expandPlacement(placement);
  return turn === 'w' ? board[0][4] === 'K' : board[7][4] === 'k';
}

function expandPlacement(placement: string): (string | null)[][] {
  const ranks = placement.split('/');
  if (ranks.length !== 8) {
    throw new Error('Polyglot hashing requires a standard 8×8 FEN placement.');
  }
  const board: (string | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r += 1) {
    const row = 7 - r;
    let file = 0;
    for (const ch of ranks[r]) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
      } else {
        board[row][file] = ch;
        file += 1;
      }
    }
    if (file !== 8) throw new Error(`Invalid rank width in FEN row ${r}`);
  }
  return board;
}

/**
 * Polyglot en-passant invariant check:
 * Returns true ONLY if a pawn of the side to move sits directly adjacent
 * to the pushed enemy pawn on the capture rank.
 */
export function hasCapturableEnPassantPawn(
  placement: string,
  turn: 'w' | 'b',
  epSquare: string
): boolean {
  if (!/^[a-h][36]$/.test(epSquare)) return false;
  const board = expandPlacement(placement);
  const epFile = epSquare.charCodeAt(0) - 97;
  const expectedRow = turn === 'w' ? 4 : 3; // rank 5 for White, rank 4 for Black (0-indexed)
  const expectedEpRank = turn === 'w' ? '6' : '3';
  if (epSquare[1] !== expectedEpRank) return false;

  const friendlyPawn = turn === 'w' ? 'P' : 'p';
  const left = epFile > 0 && board[expectedRow][epFile - 1] === friendlyPawn;
  const right = epFile < 7 && board[expectedRow][epFile + 1] === friendlyPawn;
  return left || right;
}

/**
 * Exact 64-bit Polyglot Zobrist hash calculation given the official 781-entry Random64 table.
 */
export function computePolyglotHash(
  fen: string,
  randomTable: readonly bigint[] = POLYGLOT_RANDOM64
): bigint {
  if (randomTable.length !== POLYGLOT_TABLE_LENGTH) {
    throw new Error(
      `Polyglot Random64 table must contain exactly ${POLYGLOT_TABLE_LENGTH} entries (got ${randomTable.length}).`
    );
  }
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) throw new Error('Invalid FEN for Polyglot hashing.');

  const [placement, turnRaw, castling, epSquare] = parts;
  const turn: 'w' | 'b' = turnRaw === 'w' ? 'w' : 'b';
  const board = expandPlacement(placement);
  let hash = 0n;

  for (let row = 0; row < 8; row += 1) {
    for (let file = 0; file < 8; file += 1) {
      const piece = board[row][file];
      if (!piece) continue;
      const pIdx = PIECE_INDEX[piece];
      if (pIdx === undefined) continue;
      hash ^= randomTable[64 * pIdx + 8 * row + file];
    }
  }

  if (castling.includes('K')) hash ^= randomTable[768];
  if (castling.includes('Q')) hash ^= randomTable[769];
  if (castling.includes('k')) hash ^= randomTable[770];
  if (castling.includes('q')) hash ^= randomTable[771];

  if (hasCapturableEnPassantPawn(placement, turn, epSquare)) {
    const epFile = epSquare.charCodeAt(0) - 97;
    hash ^= randomTable[772 + epFile];
  }

  if (turn === 'w') {
    hash ^= randomTable[780];
  }

  return BigInt.asUintN(64, hash);
}

export function parsePolyglotEntry(bytes: Uint8Array, offset: number, turn: 'w' | 'b', fenPlacement?: string): PolyglotEntry {
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, POLYGLOT_ENTRY_BYTES);
  const key = view.getBigUint64(0, false); // big-endian
  const rawMove = view.getUint16(8, false);
  const weight = view.getUint16(10, false);
  const learn = view.getUint32(12, false);
  return {
    key,
    rawMove,
    uci: decodePolyglotMove(rawMove, turn, fenPlacement),
    weight,
    learn
  };
}

/**
 * O(log N) binary seek across sorted 16-byte big-endian Polyglot entries.
 */
export async function binarySeekPolyglotEntries(
  reader: ByteRangeReader,
  targetKey: bigint,
  turn: 'w' | 'b',
  fenPlacement?: string
): Promise<PolyglotEntry[]> {
  const totalEntries = Math.floor(reader.totalBytes / POLYGLOT_ENTRY_BYTES);
  if (totalEntries <= 0) return [];

  let low = 0;
  let high = totalEntries - 1;
  let firstIdx = -1;

  while (low <= high) {
    const mid = (low + high) >>> 1;
    const chunk = await reader.readRange(mid * POLYGLOT_ENTRY_BYTES, POLYGLOT_ENTRY_BYTES);
    if (chunk.byteLength < POLYGLOT_ENTRY_BYTES) break;
    const key = new DataView(chunk.buffer, chunk.byteOffset, 8).getBigUint64(0, false);
    if (key < targetKey) {
      low = mid + 1;
    } else if (key > targetKey) {
      high = mid - 1;
    } else {
      firstIdx = mid;
      high = mid - 1; // keep searching left for first matching key
    }
  }

  if (firstIdx === -1) return [];

  const results: PolyglotEntry[] = [];
  for (let idx = firstIdx; idx < totalEntries; idx += 1) {
    const chunk = await reader.readRange(idx * POLYGLOT_ENTRY_BYTES, POLYGLOT_ENTRY_BYTES);
    if (chunk.byteLength < POLYGLOT_ENTRY_BYTES) break;
    const entry = parsePolyglotEntry(chunk, 0, turn, fenPlacement);
    if (entry.key !== targetKey) break;
    results.push(entry);
  }

  return results.sort((a, b) => b.weight - a.weight);
}

export function selectBookMove(
  entries: readonly BookExplorerCandidate[],
  strategy: 'weighted' | 'top' = 'weighted',
  rng: () => number = Math.random
): BookExplorerCandidate | null {
  if (entries.length === 0) return null;
  if (strategy === 'top') {
    return [...entries].sort((a, b) => b.weight - a.weight)[0] ?? null;
  }
  const totalWeight = entries.reduce((sum, e) => sum + Math.max(0, e.weight), 0);
  if (totalWeight <= 0) return entries[0] ?? null;
  let draw = Math.max(0, Math.min(0.999999, rng())) * totalWeight;
  for (const entry of entries) {
    draw -= Math.max(0, entry.weight);
    if (draw <= 0) return entry;
  }
  return entries[entries.length - 1] ?? null;
}

export class OpeningBookAdapter {
  private readonly store: SubsystemStore;
  private reader: ByteRangeReader | null;
  private randomTable: readonly bigint[] | null;

  constructor(options: {
    store?: SubsystemStore;
    reader?: ByteRangeReader | null;
    randomTable?: readonly bigint[] | null;
  } = {}) {
    this.store = options.store ?? studioSubsystemStore;
    this.reader = options.reader ?? null;
    this.randomTable =
      options.randomTable === undefined ? POLYGLOT_RANDOM64 : options.randomTable;
  }

  attachReader(reader: ByteRangeReader | null): void {
    this.reader = reader;
    this.init();
  }

  init(): void {
    if (!this.reader) {
      this.store.update('openingBook', {
        state: 'DEGRADED',
        mode: 'asset_missing',
        reason: 'Polyglot book.bin (~177.98 MB) is not staged locally.',
        error: {
          code: 'BOOK_ASSET_MISSING',
          message: 'book.bin not found in staged assets.',
          retryable: true,
          hint: 'Stage book.bin with scripts/stage-maxed-assets.sh or .ps1.'
        }
      });
      return;
    }
    if (!this.randomTable || this.randomTable.length !== POLYGLOT_TABLE_LENGTH) {
      this.store.update('openingBook', {
        state: 'DEGRADED',
        mode: 'zobrist_table_missing',
        reason: 'Official 781-entry Polyglot Random64 table is not loaded.',
        error: {
          code: 'ZOBRIST_TABLE_MISSING',
          message: 'Missing official 781-entry Polyglot Random64 table.',
          retryable: true,
          hint: 'Verify apps/web/src/core/book/polyglotRandom64.ts exports 781 entries.'
        }
      });
      return;
    }

    const entriesCount = Math.floor(this.reader.totalBytes / POLYGLOT_ENTRY_BYTES);
    this.store.update('openingBook', {
      state: 'READY',
      mode: 'polyglot_binary_seek',
      reason: `Loaded Polyglot book (${entriesCount.toLocaleString()} entries via binary seek).`,
      error: null,
      meta: { bytes: this.reader.totalBytes, entries: entriesCount }
    });
  }

  async lookup(fen: string): Promise<BookExplorerCandidate[]> {
    if (!this.reader || !this.randomTable || this.randomTable.length !== POLYGLOT_TABLE_LENGTH) {
      throw new Error('OpeningBookAdapter is not READY (missing book.bin or Polyglot Random64 table).');
    }
    const rules = new ChessRulesAdapter(fen);
    const legalMap = new Map(rules.listLegalMoves().map(m => [m.uci, m.san]));
    const parts = rules.fen.split(/\s+/);
    const key = computePolyglotHash(rules.fen, this.randomTable);
    const rawEntries = await binarySeekPolyglotEntries(this.reader, key, rules.turn, parts[0]);

    const filtered = rawEntries
      .map(entry => ({ entry, san: legalMap.get(entry.uci) }))
      .filter((x): x is { entry: PolyglotEntry; san: string } => Boolean(x.san));

    const totalWeight = filtered.reduce((s, x) => s + x.entry.weight, 0);
    return filtered.map(({ entry, san }) => ({
      uci: entry.uci,
      san,
      weight: entry.weight,
      sharePercent: totalWeight > 0 ? Math.round((entry.weight / totalWeight) * 1000) / 10 : 0,
      learn: entry.learn
    }));
  }

  /**
   * Detect transpositions by comparing exact Polyglot Zobrist keys across move orders.
   */
  samePositionKey(fenA: string, fenB: string): boolean {
    if (!this.randomTable || this.randomTable.length !== POLYGLOT_TABLE_LENGTH) {
      throw new Error('Polyglot Random64 table required for transposition detection.');
    }
    return (
      computePolyglotHash(fenA, this.randomTable) ===
      computePolyglotHash(fenB, this.randomTable)
    );
  }
}

export function createInMemoryRangeReader(buffer: Uint8Array): ByteRangeReader {
  return {
    totalBytes: buffer.byteLength,
    async readRange(offset: number, length: number): Promise<Uint8Array> {
      const start = Math.max(0, Math.min(buffer.byteLength, offset));
      const end = Math.max(start, Math.min(buffer.byteLength, start + length));
      return buffer.subarray(start, end);
    }
  };
}

/**
 * Block-cached HTTP Byte-Range reader for Base bundled `/books/book.bin` (~177.98 MB).
 * Works across Vite web origin and Capacitor Android WebViewAssetLoader without buffering the file in RAM.
 */
export function createHttpByteRangeReader(
  url: string,
  totalBytes: number,
  pageSizeBytes = 4096
): ByteRangeReader {
  const safeTotal = Math.max(0, Math.floor(totalBytes));
  const safePageSize = Math.max(POLYGLOT_ENTRY_BYTES, Math.floor(pageSizeBytes));
  const pageCache = new Map<number, Uint8Array>();

  return {
    totalBytes: safeTotal,
    async readRange(offset: number, length: number): Promise<Uint8Array> {
      if (safeTotal <= 0 || length <= 0 || offset >= safeTotal) {
        return new Uint8Array(0);
      }
      const start = Math.max(0, Math.floor(offset));
      const end = Math.min(safeTotal, start + Math.floor(length));
      const pageStart = Math.floor(start / safePageSize) * safePageSize;

      if (end <= pageStart + safePageSize && pageCache.has(pageStart)) {
        const cached = pageCache.get(pageStart)!;
        const localStart = start - pageStart;
        return cached.subarray(localStart, localStart + (end - start));
      }

      const fetchEnd = Math.min(safeTotal - 1, Math.max(end - 1, pageStart + safePageSize - 1));
      const res = await fetch(url, {
        headers: { Range: `bytes=${pageStart}-${fetchEnd}` }
      });
      if (!res.ok) {
        throw new Error(`HTTP Range request failed for ${url} (${res.status})`);
      }
      const chunk = new Uint8Array(await res.arrayBuffer());
      if (res.status === 206) {
        if (pageCache.size >= 64) {
          const oldestKey = pageCache.keys().next().value;
          if (oldestKey !== undefined) pageCache.delete(oldestKey);
        }
        pageCache.set(pageStart, chunk);
        const localStart = start - pageStart;
        return chunk.subarray(localStart, Math.min(chunk.byteLength, localStart + (end - start)));
      }
      // Server returned 200 full body fallback
      return chunk.subarray(start, Math.min(chunk.byteLength, end));
    }
  };
}

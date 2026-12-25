import {
  VerifiedAssetManifestEntry,
  fetchVerifiedAssetBytes,
  validateAssetManifestEntry
} from '../utils/assetIntegrity';
import { PieceColor, Puzzle, PuzzleCategory } from '../types/chess';

/**
 * Optional downloadable asset pack loaders (Q08, Q14, Q37):
 * - Stockfish 19 ships with the bundled 1.8 MB lite single-threaded WASM by default.
 *   Larger NNUE weight nets are strictly opt-in and SHA-256 verified before caching.
 * - The bundled 1,620-puzzle corpus works fully offline. Additional puzzle packs
 *   are strictly opt-in, size-bounded, schema-validated, and SHA-256 verified.
 */

export const MAX_OPTIONAL_NNUE_BYTES = 120 * 1024 * 1024; // 120 MB safety ceiling
export const MAX_OPTIONAL_PUZZLE_PACK_BYTES = 10 * 1024 * 1024; // 10 MB safety ceiling
export const MAX_OPTIONAL_PUZZLES_PER_PACK = 5000;

export interface VerifiedNnuePack {
  entry: VerifiedAssetManifestEntry;
  bytes: Uint8Array;
  verifiedAt: string;
}

export interface VerifiedPuzzlePack {
  entry: VerifiedAssetManifestEntry;
  puzzles: Puzzle[];
  verifiedAt: string;
}

function sanitizePlainText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Download and verify an optional Stockfish NNUE weight pack via SHA-256 before returning bytes.
 */
export async function downloadAndVerifyNnuePack(
  entry: VerifiedAssetManifestEntry,
  signal?: AbortSignal
): Promise<VerifiedNnuePack> {
  const validated = validateAssetManifestEntry(entry);
  if (validated.kind !== 'nnue') {
    throw new Error(`Expected asset kind "nnue", got "${validated.kind}"`);
  }
  if (validated.sizeBytes > MAX_OPTIONAL_NNUE_BYTES) {
    throw new Error(`NNUE pack exceeds maximum allowed size (${MAX_OPTIONAL_NNUE_BYTES} bytes)`);
  }
  const bytes = await fetchVerifiedAssetBytes(validated, signal);
  return {
    entry: validated,
    bytes,
    verifiedAt: new Date().toISOString()
  };
}

/**
 * Validate and normalize parsed JSON from an optional downloadable puzzle pack.
 */
export function validatePuzzlePackRecords(raw: unknown): Puzzle[] {
  if (!Array.isArray(raw)) {
    throw new Error('Puzzle pack JSON must be an array of puzzle objects');
  }
  if (raw.length === 0) {
    throw new Error('Puzzle pack contains no puzzles');
  }
  if (raw.length > MAX_OPTIONAL_PUZZLES_PER_PACK) {
    throw new Error(`Puzzle pack exceeds ${MAX_OPTIONAL_PUZZLES_PER_PACK} puzzle limit`);
  }

  const out: Puzzle[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const rec = raw[i];
    if (!rec || typeof rec !== 'object') {
      throw new Error(`Puzzle entry ${i} is not an object`);
    }
    const obj = rec as Record<string, unknown>;
    const id = sanitizePlainText(obj.id, 80);
    const fen = sanitizePlainText(obj.fen, 200);
    const moves = Array.isArray(obj.moves)
      ? obj.moves.map(m => sanitizePlainText(m, 16)).filter(Boolean)
      : [];
    if (!id || !fen || moves.length === 0) {
      throw new Error(`Puzzle entry ${i} is missing required id, fen, or moves`);
    }
    const ratingRaw = Number(obj.rating);
    const rating = Number.isFinite(ratingRaw) ? Math.max(400, Math.min(3500, Math.round(ratingRaw))) : 1200;
    const theme = sanitizePlainText(obj.theme, 60) || 'tactics';
    const description = sanitizePlainText(obj.description, 400);
    const playerColor: PieceColor = obj.playerColor === 'b' ? 'b' : 'w';
    const rawCategory = sanitizePlainText(obj.category, 60);
    const category =
      rawCategory && rawCategory !== 'All Themes'
        ? (rawCategory as Exclude<PuzzleCategory, 'All Themes'>)
        : undefined;

    out.push({
      id,
      fen,
      moves,
      rating,
      theme,
      description,
      playerColor,
      ...(category ? { category } : {})
    });
  }
  return out;
}

/**
 * Download, SHA-256 verify, and schema-validate an optional puzzle pack.
 */
export async function downloadAndVerifyPuzzlePack(
  entry: VerifiedAssetManifestEntry,
  signal?: AbortSignal
): Promise<VerifiedPuzzlePack> {
  const validated = validateAssetManifestEntry(entry);
  if (validated.kind !== 'puzzle_pack') {
    throw new Error(`Expected asset kind "puzzle_pack", got "${validated.kind}"`);
  }
  if (validated.sizeBytes > MAX_OPTIONAL_PUZZLE_PACK_BYTES) {
    throw new Error(`Puzzle pack exceeds maximum allowed size (${MAX_OPTIONAL_PUZZLE_PACK_BYTES} bytes)`);
  }
  const bytes = await fetchVerifiedAssetBytes(validated, signal);
  const text = new TextDecoder('utf-8').decode(bytes);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error(`Puzzle pack JSON is malformed: ${err instanceof Error ? err.message : String(err)}`);
  }
  const puzzles = validatePuzzlePackRecords(parsed);
  return {
    entry: validated,
    puzzles,
    verifiedAt: new Date().toISOString()
  };
}

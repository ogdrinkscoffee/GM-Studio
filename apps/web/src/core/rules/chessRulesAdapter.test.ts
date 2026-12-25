import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ChessRulesAdapter,
  MAX_PGN_BYTES,
  MAX_PGN_NESTING_DEPTH,
  sanitizePgnComment,
  sanitizePgnTagValue,
  validateAndParseUntrustedPgn
} from './chessRulesAdapter.ts';

test('rejects malformed FENs and control-char injection', () => {
  const adapter = new ChessRulesAdapter();
  assert.equal(adapter.loadFen('not a fen').ok, false);
  assert.equal(adapter.loadFen('8/8/8/8/8/8/8/8 w - - 0 1').ok, false); // missing kings
  assert.equal(adapter.loadFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1\nquit').ok, false);
  assert.equal(adapter.loadFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1').ok, true);
});

test('enforces castling out of and through check', () => {
  const adapter = new ChessRulesAdapter();
  // Place Black rook on f8 with open f-file attacking f1 (Black king on a8).
  const loaded = adapter.loadFen('k4r2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  assert.equal(loaded.ok, true);
  assert.equal(adapter.applyMoveUci('e1g1').ok, false); // through check on f1
  assert.equal(adapter.applyMoveUci('e1c1').ok, true); // queenside is legal

  // Black rook on e8 puts White king on e1 in check -> neither castle is legal.
  assert.equal(adapter.loadFen('k3r3/8/8/8/8/8/8/R3K2R w KQ - 0 1').ok, true);
  assert.equal(adapter.applyMoveUci('e1g1').ok, false);
  assert.equal(adapter.applyMoveUci('e1c1').ok, false);
});

test('enforces en passant and pawn promotion legality', () => {
  const adapter = new ChessRulesAdapter();
  // En passant setup
  assert.equal(adapter.loadFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1').ok, true);
  const epMove = adapter.applyMoveUci('e5d6');
  assert.equal(epMove.ok, true);
  assert.equal(epMove.san, 'exd6');

  // Promotion setup
  assert.equal(adapter.loadFen('7k/4P3/8/8/8/8/8/4K3 w - - 0 1').ok, true);
  assert.equal(adapter.applyMoveUci('e7e8').ok, false); // missing promo char
  const promo = adapter.applyMoveUci('e7e8q');
  assert.equal(promo.ok, true);
  assert.equal(promo.san, 'e8=Q+');
});

test('adjudicates checkmate, stalemate, insufficient material, 50-move and 75-move rules', () => {
  const adapter = new ChessRulesAdapter();
  // Fool's mate
  assert.equal(adapter.loadFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3').ok, true);
  assert.equal(adapter.getAdjudication().status, 'checkmate');
  assert.equal(adapter.getAdjudication().winner, 'b');

  // Stalemate
  assert.equal(adapter.loadFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').ok, true);
  assert.equal(adapter.getAdjudication().status, 'stalemate');

  // Insufficient material (K+N vs K)
  assert.equal(adapter.loadFen('7k/8/8/8/8/5N2/8/4K3 w - - 0 1').ok, true);
  assert.equal(adapter.getAdjudication().status, 'draw_mandatory');
  assert.equal(adapter.getAdjudication().reason, 'insufficient_material');

  // Claimable 50-move draw (halfmove clock = 100)
  assert.equal(adapter.loadFen('7k/8/8/8/8/8/4R3/4K3 w - - 100 60').ok, true);
  assert.equal(adapter.getAdjudication().status, 'draw_claimable');
  assert.equal(adapter.getAdjudication().reason, 'fifty_move_rule');

  // Mandatory 75-move draw (halfmove clock = 150)
  assert.equal(adapter.loadFen('7k/8/8/8/8/8/4R3/4K3 w - - 150 85').ok, true);
  assert.equal(adapter.getAdjudication().status, 'draw_mandatory');
  assert.equal(adapter.getAdjudication().reason, 'seventy_five_move_rule');
});

test('distinguishes claimable 3-fold and mandatory 5-fold repetition', () => {
  const adapter = new ChessRulesAdapter();
  // Repeat starting position with knight shuffles.
  const cycle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
  for (let i = 0; i < 2; i += 1) {
    for (const uci of cycle) assert.equal(adapter.applyMoveUci(uci).ok, true);
  }
  const adj3 = adapter.getAdjudication();
  assert.equal(adj3.status, 'draw_claimable');
  assert.equal(adj3.reason, 'threefold_repetition');

  for (let i = 0; i < 2; i += 1) {
    for (const uci of cycle) assert.equal(adapter.applyMoveUci(uci).ok, true);
  }
  const adj5 = adapter.getAdjudication();
  assert.equal(adj5.status, 'draw_mandatory');
  assert.equal(adj5.reason, 'fivefold_repetition');
});

test('sanitizes untrusted PGN tags and comments against XSS and control chars', () => {
  const dirty = '<script>alert(1)</script>Great fork! <img src=x onerror=evil()> javascript:void(0)\u0007';
  const cleaned = sanitizePgnComment(dirty);
  assert.equal(cleaned.includes('<script'), false);
  assert.equal(cleaned.includes('<img'), false);
  assert.equal(cleaned.includes('javascript:'), false);
  assert.equal(cleaned.includes('\u0007'), false);
  assert.equal(cleaned.includes('Great fork!'), true);

  const tag = sanitizePgnTagValue('<b>Magnus</b>\r\n[Injected "1"]');
  assert.equal(tag.includes('<b'), false);
  assert.equal(tag.includes('\n'), false);
});

test('rejects oversized and deeply nested untrusted PGN payloads', () => {
  const huge = `[Event "Test"]\n\n${'e4 e5 '.repeat(MAX_PGN_BYTES)}`;
  const hugeRes = validateAndParseUntrustedPgn(huge);
  assert.equal(hugeRes.ok, false);
  assert.equal(hugeRes.errorCode, 'PGN_TOO_LARGE');

  const deepNested = `[Event "Nest"]\n\n1. e4 ${'('.repeat(MAX_PGN_NESTING_DEPTH + 4)}e5${')'.repeat(MAX_PGN_NESTING_DEPTH + 4)} 1-0`;
  const deepRes = validateAndParseUntrustedPgn(deepNested);
  assert.equal(deepRes.ok, false);
  assert.equal(deepRes.errorCode, 'PGN_NESTING_EXCEEDED');

  const validPgn = '[Event "Clean"]\n[White "<b>Alice</b>"]\n[Black "Bob"]\n\n1. e4 {<script>x</script>Best by test} e5 $1 2. Nf3 Nc6 1-0';
  const okRes = validateAndParseUntrustedPgn(validPgn);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.headers?.White, 'Alice');
  assert.equal(okRes.sanMoves?.length, 4);
  assert.equal(okRes.comments?.some(c => c.includes('<script')), false);
  assert.equal(okRes.nags?.includes('$1'), true);
});

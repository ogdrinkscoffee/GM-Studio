import test from 'node:test';
import assert from 'node:assert/strict';
import { GameHistoryItem } from '../types/chess';
import {
  AGAIN_RETRY_DELAY_MS,
  DAY_MS,
  SrsCard,
  buildFirestoreSrsCardPayload,
  computeSrsDailySummary,
  getDueSrsCards,
  mergeSrsCardSets,
  previewNextIntervalLabel,
  sanitizeSrsCardId,
  scheduleSrsCard,
  syncSrsCardsWithMatches
} from './spacedRepetition';

function makeSampleCard(overrides: Partial<SrsCard> = {}): SrsCard {
  return {
    id: 'blunder_g1_ply_2',
    drillId: 'g1-ply-2',
    kind: 'blunder',
    sourceGameId: 'g1',
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2',
    playedSan: 'g4',
    bestSan: 'e4',
    winLossPct: 75,
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    dueAtMs: 1000,
    lastReviewedAtMs: 0,
    ...overrides
  };
}

test('scheduleSrsCard follows SM-2 progression across again, hard, good, and easy', () => {
  const t0 = 1_700_000_000_000;
  let card = makeSampleCard({ dueAtMs: t0 });

  // First Good -> 1 day
  card = scheduleSrsCard(card, 'good', t0);
  assert.equal(card.repetitions, 1);
  assert.equal(card.intervalDays, 1);
  assert.equal(card.dueAtMs, t0 + 1 * DAY_MS);

  // Second Good -> 6 days
  const t1 = t0 + DAY_MS;
  card = scheduleSrsCard(card, 'good', t1);
  assert.equal(card.repetitions, 2);
  assert.equal(card.intervalDays, 6);
  assert.equal(card.dueAtMs, t1 + 6 * DAY_MS);

  // Third Easy -> > 6 days, interval multiplied by ease * 1.3
  const t2 = t1 + 6 * DAY_MS;
  const easyNext = scheduleSrsCard(card, 'easy', t2);
  assert.equal(easyNext.repetitions, 3);
  assert.ok(easyNext.intervalDays >= 18);
  assert.ok(easyNext.easeFactor >= card.easeFactor);

  // Lapse ('again') resets repetitions and schedules short retry
  const lapsed = scheduleSrsCard(easyNext, 'again', t2 + 1000);
  assert.equal(lapsed.repetitions, 0);
  assert.equal(lapsed.intervalDays, 0);
  assert.equal(lapsed.lapses, 1);
  assert.equal(lapsed.dueAtMs, t2 + 1000 + AGAIN_RETRY_DELAY_MS);
  assert.equal(previewNextIntervalLabel(lapsed, 'again', t2), '<10m');
  assert.equal(previewNextIntervalLabel(lapsed, 'hard', t2), '1d');
});

test('syncSrsCardsWithMatches auto-builds cards from mistakes and preserves existing schedules', () => {
  const analyzedGame: GameHistoryItem = {
    id: 'match:with/slashes',
    date: '2026-12-27',
    variant: 'standard',
    playerColor: 'w',
    opponentName: 'Stockfish 1500',
    opponentElo: 1500,
    timeControl: 'Rapid 10 + 0',
    result: '0-1',
    reason: 'checkmate',
    movesCount: 2,
    pgn: '1. f3 e5 2. g4 Qh4#',
    analyzedMoves: [
      {
        san: 'f3',
        from: 'f2',
        to: 'f3',
        evalBefore: 20,
        evalAfter: -140,
        classification: 'mistake',
        bestMoveFrom: 'e2',
        bestMoveTo: 'e4',
        bestMoveSan: 'e4'
      },
      {
        san: 'e5',
        from: 'e7',
        to: 'e5',
        evalBefore: -140,
        evalAfter: -120,
        classification: 'best'
      },
      {
        san: 'g4',
        from: 'g2',
        to: 'g4',
        evalBefore: -120,
        evalAfter: -9900,
        classification: 'blunder',
        bestMoveFrom: 'e2',
        bestMoveTo: 'e4',
        bestMoveSan: 'e4'
      }
    ]
  };

  const t0 = 1_700_000_000_000;
  const first = syncSrsCardsWithMatches([], [analyzedGame], t0);
  assert.equal(first.newlyAdded, 2);
  assert.equal(first.cards.length, 2);
  for (const c of first.cards) {
    assert.match(c.id, /^[a-zA-Z0-9_-]+$/);
    const firestorePayload = buildFirestoreSrsCardPayload('user_123', c);
    assert.equal(firestorePayload.uid, 'user_123');
    assert.match(String(firestorePayload.sourceGameId), /^[a-zA-Z0-9_-]+$/);
  }

  // Review one card, re-sync same game: existing progress must be preserved
  const updated = [scheduleSrsCard(first.cards[0], 'easy', t0), first.cards[1]];
  const second = syncSrsCardsWithMatches(updated, [analyzedGame], t0 + 5000);
  assert.equal(second.newlyAdded, 0);
  const due = getDueSrsCards(second.cards, t0 + 5000);
  assert.equal(due.length, 1);

  const summary = computeSrsDailySummary(second.cards, t0 + 5000);
  assert.equal(summary.totalCards, 2);
  assert.equal(summary.dueNowCount, 1);
  assert.equal(summary.reviewedTodayCount, 1);
});

test('mergeSrsCardSets keeps most recently reviewed card across devices and sanitizes IDs', () => {
  const local = [
    makeSampleCard({ id: 'card:alpha', lastReviewedAtMs: 5000, repetitions: 2, intervalDays: 6 }),
    makeSampleCard({ id: 'card_local_only', lastReviewedAtMs: 1000 })
  ];
  const cloud = [
    makeSampleCard({ id: sanitizeSrsCardId('card:alpha'), lastReviewedAtMs: 2000, repetitions: 1, intervalDays: 1 }),
    makeSampleCard({ id: 'card_cloud_newer', lastReviewedAtMs: 9000, repetitions: 3, intervalDays: 14 })
  ];

  const merged = mergeSrsCardSets(local, cloud);
  assert.equal(merged.length, 3);
  const alpha = merged.find(c => c.id === 'card_alpha');
  assert.ok(alpha);
  assert.equal(alpha.repetitions, 2);
  assert.equal(alpha.intervalDays, 6);
});

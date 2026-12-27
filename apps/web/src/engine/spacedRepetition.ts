import { GameHistoryItem } from '../types/chess';
import { BlunderDrill, extractBlunderDrills } from './blunderBuster';
import { toFirestoreSafeGameId } from './cloudSyncMerge';
import { notifyProgressUpdated } from './progressEvents';

export const SRS_CARDS_STORAGE_KEY = 'gm_srs_cards_v1';
export const DAY_MS = 24 * 60 * 60 * 1000;
export const AGAIN_RETRY_DELAY_MS = 10 * 60 * 1000;

export type SrsCardKind = 'blunder' | 'puzzle';
export type SrsQuality = 'again' | 'hard' | 'good' | 'easy';

export interface SrsCard {
  id: string;
  drillId: string;
  kind: SrsCardKind;
  sourceGameId: string;
  fen: string;
  playedSan: string;
  bestSan: string;
  winLossPct: number;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  dueAtMs: number;
  lastReviewedAtMs: number;
}

export interface SrsDailySummary {
  totalCards: number;
  dueNowCount: number;
  masteredCount: number;
  reviewedTodayCount: number;
}

export function sanitizeSrsCardId(rawId: string): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const base = cleaned || `card_${Date.now()}`;
  return base.slice(0, 128);
}

export function makeBlunderSrsCardId(drillId: string): string {
  return sanitizeSrsCardId(`blunder_${drillId}`);
}

export function createSrsCardFromDrill(drill: BlunderDrill, nowMs = Date.now()): SrsCard {
  return {
    id: makeBlunderSrsCardId(drill.id),
    drillId: drill.id,
    kind: 'blunder',
    sourceGameId: toFirestoreSafeGameId(drill.gameId),
    fen: String(drill.fen || '').slice(0, 200),
    playedSan: String(drill.playedSan || '').slice(0, 24),
    bestSan: String(drill.bestSan || '').slice(0, 24),
    winLossPct: Math.max(0, Math.min(100, Number(drill.winLossPct || 0))),
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    dueAtMs: nowMs,
    lastReviewedAtMs: 0
  };
}

function qualityGrade(quality: SrsQuality): number {
  switch (quality) {
    case 'again':
      return 1;
    case 'hard':
      return 3;
    case 'good':
      return 4;
    case 'easy':
      return 5;
  }
}

function clampEaseFactor(ef: number): number {
  return Math.max(1.3, Math.min(3.5, Number(ef.toFixed(2))));
}

/**
 * Pure SM-2 spaced repetition scheduler tuned for chess mistake retention.
 * - 'again': resets repetitions to 0, increments lapses, reschedules +10 minutes.
 * - 'hard': smaller interval bump (1d -> 3d -> round(interval * 1.2)).
 * - 'good': standard SM-2 progression (1d -> 6d -> round(interval * EF)).
 * - 'easy': accelerated progression (4d -> 10d -> round(interval * EF * 1.3)).
 */
export function scheduleSrsCard(
  card: SrsCard,
  quality: SrsQuality,
  nowMs = Date.now()
): SrsCard {
  const q = qualityGrade(quality);
  const prevEf = Number.isFinite(card.easeFactor) ? card.easeFactor : 2.5;
  const rawNextEf = prevEf + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  const easeFactor = clampEaseFactor(rawNextEf);

  if (quality === 'again') {
    return {
      ...card,
      easeFactor: clampEaseFactor(prevEf - 0.2),
      intervalDays: 0,
      repetitions: 0,
      lapses: Math.min(10000, (card.lapses || 0) + 1),
      dueAtMs: nowMs + AGAIN_RETRY_DELAY_MS,
      lastReviewedAtMs: nowMs
    };
  }

  const nextReps = Math.min(10000, (card.repetitions || 0) + 1);
  let nextIntervalDays: number;

  if (quality === 'hard') {
    if (card.repetitions <= 0) {
      nextIntervalDays = 1;
    } else if (card.repetitions === 1) {
      nextIntervalDays = 3;
    } else {
      nextIntervalDays = Math.max(card.intervalDays + 1, Math.round(card.intervalDays * 1.2));
    }
  } else if (quality === 'good') {
    if (card.repetitions <= 0) {
      nextIntervalDays = 1;
    } else if (card.repetitions === 1) {
      nextIntervalDays = 6;
    } else {
      nextIntervalDays = Math.max(card.intervalDays + 1, Math.round(card.intervalDays * easeFactor));
    }
  } else {
    // easy
    if (card.repetitions <= 0) {
      nextIntervalDays = 4;
    } else if (card.repetitions === 1) {
      nextIntervalDays = 10;
    } else {
      nextIntervalDays = Math.max(card.intervalDays + 2, Math.round(card.intervalDays * easeFactor * 1.3));
    }
  }

  nextIntervalDays = Math.max(1, Math.min(3650, nextIntervalDays));

  return {
    ...card,
    easeFactor,
    intervalDays: nextIntervalDays,
    repetitions: nextReps,
    dueAtMs: nowMs + nextIntervalDays * DAY_MS,
    lastReviewedAtMs: nowMs
  };
}

export function previewNextIntervalLabel(
  card: SrsCard,
  quality: SrsQuality,
  nowMs = Date.now()
): string {
  const simulated = scheduleSrsCard(card, quality, nowMs);
  if (simulated.intervalDays === 0) return '<10m';
  if (simulated.intervalDays === 1) return '1d';
  if (simulated.intervalDays < 30) return `${simulated.intervalDays}d`;
  const months = Math.round(simulated.intervalDays / 30);
  return `${months}mo`;
}

export function isSrsCardDue(card: SrsCard, nowMs = Date.now()): boolean {
  return card.dueAtMs <= nowMs;
}

export function isSrsCardMastered(card: SrsCard): boolean {
  return card.repetitions >= 2 && card.intervalDays >= 6;
}

export function getDueSrsCards(cards: SrsCard[], nowMs = Date.now()): SrsCard[] {
  return cards
    .filter(c => isSrsCardDue(c, nowMs))
    .sort((a, b) => {
      if (a.dueAtMs !== b.dueAtMs) return a.dueAtMs - b.dueAtMs;
      return b.winLossPct - a.winLossPct;
    });
}

export function computeSrsDailySummary(cards: SrsCard[], nowMs = Date.now()): SrsDailySummary {
  const startOfDayMs = new Date(nowMs);
  startOfDayMs.setHours(0, 0, 0, 0);
  const dayFloor = startOfDayMs.getTime();

  let dueNowCount = 0;
  let masteredCount = 0;
  let reviewedTodayCount = 0;

  for (const c of cards) {
    if (isSrsCardDue(c, nowMs)) dueNowCount += 1;
    if (isSrsCardMastered(c)) masteredCount += 1;
    if (c.lastReviewedAtMs >= dayFloor) reviewedTodayCount += 1;
  }

  return {
    totalCards: cards.length,
    dueNowCount,
    masteredCount,
    reviewedTodayCount
  };
}

/**
 * Auto-builds SM-2 cards from all reviewed games (blunders, missed wins, and >=12% Win% mistakes)
 * while preserving existing scheduling metadata on already-created cards.
 */
export function syncSrsCardsWithMatches(
  existingCards: SrsCard[],
  matches: GameHistoryItem[],
  nowMs = Date.now()
): { cards: SrsCard[]; newlyAdded: number } {
  const drills = extractBlunderDrills(matches, { includeMistakes: true, minWinDropPct: 12 });
  const byId = new Map<string, SrsCard>();
  for (const card of existingCards) {
    if (card?.id) byId.set(card.id, card);
  }

  let newlyAdded = 0;
  for (const drill of drills) {
    const id = makeBlunderSrsCardId(drill.id);
    if (!byId.has(id)) {
      byId.set(id, createSrsCardFromDrill(drill, nowMs));
      newlyAdded += 1;
    }
  }

  return {
    cards: Array.from(byId.values()).sort((a, b) => a.dueAtMs - b.dueAtMs),
    newlyAdded
  };
}

export function mergeSrsCardSets(localCards: SrsCard[], cloudCards: SrsCard[]): SrsCard[] {
  const merged = new Map<string, SrsCard>();

  for (const c of cloudCards) {
    if (!c?.id) continue;
    merged.set(sanitizeSrsCardId(c.id), { ...c, id: sanitizeSrsCardId(c.id) });
  }

  for (const local of localCards) {
    if (!local?.id) continue;
    const id = sanitizeSrsCardId(local.id);
    const existing = merged.get(id);
    if (!existing || local.lastReviewedAtMs > existing.lastReviewedAtMs) {
      merged.set(id, { ...local, id });
    }
  }

  return Array.from(merged.values()).sort((a, b) => a.dueAtMs - b.dueAtMs);
}

export function buildFirestoreSrsCardPayload(
  uid: string,
  card: SrsCard
): Record<string, unknown> {
  const safeId = sanitizeSrsCardId(card.id);
  return {
    uid,
    id: safeId,
    kind: card.kind === 'puzzle' ? 'puzzle' : 'blunder',
    sourceGameId: String(card.sourceGameId || 'unknown').slice(0, 64),
    fen: String(card.fen || '').slice(0, 200),
    playedSan: String(card.playedSan || '').slice(0, 24),
    bestSan: String(card.bestSan || '').slice(0, 24),
    winLossPct: Math.max(0, Math.min(100, Number(card.winLossPct || 0))),
    easeFactor: clampEaseFactor(Number(card.easeFactor || 2.5)),
    intervalDays: Math.max(0, Math.min(3650, Math.round(Number(card.intervalDays || 0)))),
    repetitions: Math.max(0, Math.min(10000, Math.round(Number(card.repetitions || 0)))),
    lapses: Math.max(0, Math.min(10000, Math.round(Number(card.lapses || 0)))),
    dueAtMs: Math.max(0, Math.round(Number(card.dueAtMs || 0))),
    lastReviewedAtMs: Math.max(0, Math.round(Number(card.lastReviewedAtMs || 0)))
  };
}

export function loadSrsCards(): SrsCard[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SRS_CARDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SrsCard =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.fen === 'string' &&
        typeof item.bestSan === 'string'
    );
  } catch {
    return [];
  }
}

export function saveSrsCards(cards: SrsCard[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SRS_CARDS_STORAGE_KEY, JSON.stringify(cards));
  } catch {
    // ignore storage quota errors
  }
  notifyProgressUpdated();
}

export function ensureSrsCardsSyncedFromMatches(
  matches: GameHistoryItem[],
  nowMs = Date.now()
): { cards: SrsCard[]; newlyAdded: number } {
  const existing = loadSrsCards();
  const res = syncSrsCardsWithMatches(existing, matches, nowMs);
  if (res.newlyAdded > 0) {
    saveSrsCards(res.cards);
  }
  return res;
}

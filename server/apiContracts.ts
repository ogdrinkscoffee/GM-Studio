import crypto from 'crypto';
import { redactSensitiveText } from './promptGuard.js';

export const IDEMPOTENCY_KEY_REGEX = /^[!-~]{16,128}$/;
export const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const DEFAULT_IDEMPOTENCY_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours
export const DEFAULT_MAX_IDEMPOTENCY_ENTRIES = 1000;
export const DEFAULT_MAX_AUDIT_EVENTS = 200;

/**
 * Recursively detects prototype-pollution property names on parsed JSON inputs.
 * Bounded by maxDepth so deeply nested payloads fail safely.
 */
export function hasForbiddenPrototypeKey(value: unknown, maxDepth = 20, depth = 0): boolean {
  if (depth > maxDepth) return true;
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (hasForbiddenPrototypeKey(value[i], maxDepth, depth + 1)) return true;
    }
    return false;
  }
  const keys = Object.keys(value as Record<string, unknown>);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (FORBIDDEN_OBJECT_KEYS.has(key)) return true;
    if (hasForbiddenPrototypeKey((value as Record<string, unknown>)[key], maxDepth, depth + 1)) {
      return true;
    }
  }
  return false;
}

export function normalizeIdempotencyKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!IDEMPOTENCY_KEY_REGEX.test(trimmed)) return null;
  return trimmed;
}

export function formatVersionEtag(version: number): string {
  const safe = Number.isInteger(version) && version >= 1 ? version : 1;
  return `"v${safe}"`;
}

/**
 * Parses an HTTP If-Match header ("v3", W/"v3", or "3") into a positive integer version.
 */
export function parseIfMatchVersion(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*') return null;
  const match = /^(?:W\/)?"?v?(\d{1,12})"?$/i.exec(trimmed);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return null;
  return parsed;
}

export function hashRequestBody(value: unknown): string {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value ?? null);
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

export interface IdempotencyRecord {
  requestHash: string;
  statusCode: number;
  body: Record<string, unknown>;
  etag?: string;
  expiresAt: number;
}

export type IdempotencyLookup =
  | { kind: 'miss' }
  | { kind: 'replay'; record: IdempotencyRecord }
  | { kind: 'mismatch' };

export class BoundedIdempotencyStore {
  private readonly store = new Map<string, IdempotencyRecord>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlMs = DEFAULT_IDEMPOTENCY_TTL_MS, maxEntries = DEFAULT_MAX_IDEMPOTENCY_ENTRIES) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }

  private purgeExpired(now: number): void {
    for (const [key, entry] of this.store.entries()) {
      if (now >= entry.expiresAt) {
        this.store.delete(key);
      }
    }
  }

  lookup(scopedKey: string, requestHash: string, now = Date.now()): IdempotencyLookup {
    const existing = this.store.get(scopedKey);
    if (!existing) return { kind: 'miss' };
    if (now >= existing.expiresAt) {
      this.store.delete(scopedKey);
      return { kind: 'miss' };
    }
    if (existing.requestHash !== requestHash) {
      return { kind: 'mismatch' };
    }
    return { kind: 'replay', record: existing };
  }

  save(
    scopedKey: string,
    record: Omit<IdempotencyRecord, 'expiresAt'>,
    now = Date.now()
  ): void {
    this.purgeExpired(now);
    if (!this.store.has(scopedKey) && this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (typeof oldestKey === 'string') {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(scopedKey, {
      ...record,
      expiresAt: now + this.ttlMs
    });
  }

  get size(): number {
    return this.store.size;
  }
}

export interface RedactedAuditEvent {
  ts: string;
  event: string;
  outcome: 'allowed' | 'denied' | 'failed' | 'succeeded';
  status: number;
  code: string | null;
  traceId: string;
  durationMs: number;
}

export class RedactedAuditRingBuffer {
  private readonly events: RedactedAuditEvent[] = [];
  private readonly maxEvents: number;

  constructor(maxEvents = DEFAULT_MAX_AUDIT_EVENTS) {
    this.maxEvents = Math.max(10, maxEvents);
  }

  record(input: {
    event: string;
    outcome: RedactedAuditEvent['outcome'];
    status: number;
    code?: string | null;
    traceId: string;
    durationMs?: number;
  }): RedactedAuditEvent {
    const entry: RedactedAuditEvent = {
      ts: new Date().toISOString(),
      event: redactSensitiveText(input.event).slice(0, 80),
      outcome: input.outcome,
      status: input.status,
      code: input.code ? redactSensitiveText(input.code).slice(0, 64) : null,
      traceId: redactSensitiveText(input.traceId).slice(0, 64),
      durationMs: Math.max(0, Math.round(input.durationMs ?? 0))
    };
    this.events.push(entry);
    if (this.events.length > this.maxEvents) {
      this.events.splice(0, this.events.length - this.maxEvents);
    }
    return entry;
  }

  list(limit = 50): RedactedAuditEvent[] {
    const bounded = Math.max(1, Math.min(limit, this.maxEvents));
    return this.events.slice(-bounded).reverse();
  }

  get size(): number {
    return this.events.length;
  }
}

/**
 * Evicts expired fixed-window rate limiter buckets and caps total Map cardinality
 * so spoofed IPs or route scans cannot exhaust process memory.
 */
export function evictExpiredRateCounters(
  counters: Map<string, { count: number; resetAt: number }>,
  now = Date.now(),
  maxEntries = 5000
): void {
  for (const [key, value] of counters.entries()) {
    if (now >= value.resetAt) {
      counters.delete(key);
    }
  }
  while (counters.size > maxEntries) {
    const oldestKey = counters.keys().next().value;
    if (typeof oldestKey !== 'string') break;
    counters.delete(oldestKey);
  }
}

/**
 * Bounded, persistent Offline Sync Outbox (docs/SPEC.md §2.7 / FR-013).
 * - Never silently drops failed mutations: items exceeding MAX_OUTBOX_ATTEMPTS pause cleanly.
 * - Tracks explicit CONFLICT status for 409 stale-version responses until resolved by the user.
 */

export const OFFLINE_OUTBOX_STORAGE_KEY = 'gm_offline_sync_outbox_v1';
export const MAX_OUTBOX_ITEMS = 200;
export const MAX_OUTBOX_ATTEMPTS = 5;

export type OutboxItemStatus = 'pending' | 'sync_paused' | 'conflict';
export type OutboxItemKind = 'firestore_state' | 'e2ee_vault_push';

export interface OutboxItem {
  id: string;
  kind: OutboxItemKind;
  idempotencyKey: string;
  baseVersion: number | null;
  createdAt: number;
  attemptCount: number;
  status: OutboxItemStatus;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  traceId: string | null;
}

export interface OutboxSummary {
  total: number;
  pending: number;
  paused: number;
  conflicts: number;
  full: boolean;
}

export function createIdempotencyKey(prefix = 'idem'): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID().replace(/-/g, '')}`;
  }
  const rand = Math.random().toString(36).slice(2, 12).padEnd(10, '0');
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export interface OutboxStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): OutboxStorageAdapter | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    return null;
  }
  return null;
}

export class OfflineOutboxQueue {
  private items: OutboxItem[] = [];
  private readonly listeners = new Set<(items: OutboxItem[]) => void>();
  private readonly storage: OutboxStorageAdapter | null;

  constructor(storage: OutboxStorageAdapter | null = getDefaultStorage()) {
    this.storage = storage;
    this.items = this.load();
  }

  private load(): OutboxItem[] {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(OFFLINE_OUTBOX_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item): item is OutboxItem => {
          return (
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as OutboxItem).id === 'string' &&
            typeof (item as OutboxItem).idempotencyKey === 'string' &&
            typeof (item as OutboxItem).status === 'string'
          );
        })
        .slice(0, MAX_OUTBOX_ITEMS);
    } catch {
      return [];
    }
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(OFFLINE_OUTBOX_STORAGE_KEY, JSON.stringify(this.items));
    } catch (err) {
      console.warn('Could not persist offline sync outbox:', err);
    }
  }

  private notify(): void {
    const snapshot = this.getAll();
    this.listeners.forEach(listener => listener(snapshot));
  }

  subscribe(listener: (items: OutboxItem[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.getAll());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getAll(): OutboxItem[] {
    return this.items.map(item => ({ ...item }));
  }

  getSummary(): OutboxSummary {
    let pending = 0;
    let paused = 0;
    let conflicts = 0;
    for (const item of this.items) {
      if (item.status === 'pending') pending += 1;
      else if (item.status === 'sync_paused') paused += 1;
      else if (item.status === 'conflict') conflicts += 1;
    }
    return {
      total: this.items.length,
      pending,
      paused,
      conflicts,
      full: this.items.length >= MAX_OUTBOX_ITEMS
    };
  }

  /**
   * Enqueues or coalesces a pending sync mutation of the same kind.
   * Returns { ok: false, reason: 'OUTBOX_FULL' } without silently dropping old entries.
   */
  enqueue(input: {
    kind: OutboxItemKind;
    idempotencyKey?: string;
    baseVersion?: number | null;
    lastErrorCode?: string | null;
    lastErrorMessage?: string | null;
    traceId?: string | null;
  }): { ok: true; item: OutboxItem } | { ok: false; reason: 'OUTBOX_FULL' } {
    const existingPendingIdx = this.items.findIndex(
      i => i.kind === input.kind && i.status === 'pending'
    );
    if (existingPendingIdx !== -1) {
      const existing = this.items[existingPendingIdx];
      const updated: OutboxItem = {
        ...existing,
        baseVersion: input.baseVersion ?? existing.baseVersion,
        idempotencyKey: input.idempotencyKey ?? existing.idempotencyKey,
        lastErrorCode: input.lastErrorCode ?? existing.lastErrorCode,
        lastErrorMessage: input.lastErrorMessage ?? existing.lastErrorMessage,
        traceId: input.traceId ?? existing.traceId
      };
      this.items[existingPendingIdx] = updated;
      this.persist();
      this.notify();
      return { ok: true, item: { ...updated } };
    }

    if (this.items.length >= MAX_OUTBOX_ITEMS) {
      return { ok: false, reason: 'OUTBOX_FULL' };
    }

    const item: OutboxItem = {
      id: createIdempotencyKey('outbox'),
      kind: input.kind,
      idempotencyKey: input.idempotencyKey ?? createIdempotencyKey('idem'),
      baseVersion: input.baseVersion ?? null,
      createdAt: Date.now(),
      attemptCount: 0,
      status: 'pending',
      lastErrorCode: input.lastErrorCode ?? null,
      lastErrorMessage: input.lastErrorMessage ?? null,
      traceId: input.traceId ?? null
    };
    this.items.push(item);
    this.persist();
    this.notify();
    return { ok: true, item: { ...item } };
  }

  markAttemptFailed(
    id: string,
    error: { code?: string | null; message?: string | null; traceId?: string | null }
  ): OutboxItem | null {
    const idx = this.items.findIndex(i => i.id === id);
    if (idx === -1) return null;
    const nextAttempts = this.items[idx].attemptCount + 1;
    const updated: OutboxItem = {
      ...this.items[idx],
      attemptCount: nextAttempts,
      status: nextAttempts >= MAX_OUTBOX_ATTEMPTS ? 'sync_paused' : 'pending',
      lastErrorCode: error.code ?? this.items[idx].lastErrorCode,
      lastErrorMessage: error.message ?? this.items[idx].lastErrorMessage,
      traceId: error.traceId ?? this.items[idx].traceId
    };
    this.items[idx] = updated;
    this.persist();
    this.notify();
    return { ...updated };
  }

  markConflict(
    id: string,
    error: { code?: string | null; message?: string | null; traceId?: string | null }
  ): OutboxItem | null {
    const idx = this.items.findIndex(i => i.id === id);
    if (idx === -1) return null;
    const updated: OutboxItem = {
      ...this.items[idx],
      status: 'conflict',
      lastErrorCode: error.code ?? 'CONFLICT_STALE_VERSION',
      lastErrorMessage: error.message ?? 'Remote data changed on another device.',
      traceId: error.traceId ?? this.items[idx].traceId
    };
    this.items[idx] = updated;
    this.persist();
    this.notify();
    return { ...updated };
  }

  remove(id: string): void {
    const next = this.items.filter(i => i.id !== id);
    if (next.length !== this.items.length) {
      this.items = next;
      this.persist();
      this.notify();
    }
  }

  removeByKind(kind: OutboxItemKind): void {
    const next = this.items.filter(i => i.kind !== kind);
    if (next.length !== this.items.length) {
      this.items = next;
      this.persist();
      this.notify();
    }
  }

  resumePaused(): void {
    let changed = false;
    this.items = this.items.map(item => {
      if (item.status === 'sync_paused') {
        changed = true;
        return { ...item, status: 'pending', attemptCount: 0 };
      }
      return item;
    });
    if (changed) {
      this.persist();
      this.notify();
    }
  }
}

export const offlineOutbox = new OfflineOutboxQueue();

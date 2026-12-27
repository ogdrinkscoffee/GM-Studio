import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BoundedIdempotencyStore,
  RedactedAuditRingBuffer,
  evictExpiredRateCounters,
  formatVersionEtag,
  hasForbiddenPrototypeKey,
  hashRequestBody,
  normalizeIdempotencyKey,
  parseIfMatchVersion
} from '../server/apiContracts.js';
import { ApiProblemError, parseProblemResponse } from '../apps/web/src/utils/problemDetails.js';
import {
  MAX_OUTBOX_ATTEMPTS,
  MAX_OUTBOX_ITEMS,
  OfflineOutboxQueue,
  OutboxStorageAdapter
} from '../apps/web/src/core/storage/offlineOutbox.js';
import {
  createAtomicBackupBundle,
  createPgnArchiveManifest,
  validateBackupPayload
} from '../apps/web/src/utils/backupAndDiagnostics.js';

function createMemoryStorage(): OutboxStorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    }
  };
}

describe('server/apiContracts hardening helpers', () => {
  it('rejects prototype-pollution keys and excessive nesting depth', () => {
    assert.equal(hasForbiddenPrototypeKey({ safe: { nested: [1, { ok: true }] } }), false);
    const withProto = JSON.parse('{"a":{"__proto__":{"polluted":true}}}');
    assert.equal(hasForbiddenPrototypeKey(withProto), true);
    assert.equal(hasForbiddenPrototypeKey({ constructor: {} }), true);
    assert.equal(hasForbiddenPrototypeKey([{ prototype: {} }]), true);

    let deep: Record<string, unknown> = { leaf: 1 };
    for (let i = 0; i < 25; i++) {
      deep = { child: deep };
    }
    assert.equal(hasForbiddenPrototypeKey(deep), true);
  });

  it('validates Idempotency-Key format and parses If-Match ETags', () => {
    assert.equal(normalizeIdempotencyKey('short'), null);
    assert.equal(normalizeIdempotencyKey('has space in key value'), null);
    assert.equal(normalizeIdempotencyKey('idem_0123456789abcdef'), 'idem_0123456789abcdef');

    assert.equal(formatVersionEtag(3), '"v3"');
    assert.equal(parseIfMatchVersion('"v3"'), 3);
    assert.equal(parseIfMatchVersion('W/"v12"'), 12);
    assert.equal(parseIfMatchVersion('7'), 7);
    assert.equal(parseIfMatchVersion('*'), null);
    assert.equal(parseIfMatchVersion('"invalid"'), null);
  });

  it('enforces idempotency replay, hash mismatch, TTL, and capacity eviction', () => {
    const store = new BoundedIdempotencyStore(1_000, 2);
    const h1 = hashRequestBody({ a: 1 });
    const h2 = hashRequestBody({ a: 2 });

    assert.equal(store.lookup('ws:route:k1', h1, 100).kind, 'miss');
    store.save('ws:route:k1', { requestHash: h1, statusCode: 200, body: { ok: true }, etag: '"v1"' }, 100);

    const replay = store.lookup('ws:route:k1', h1, 500);
    assert.equal(replay.kind, 'replay');
    if (replay.kind === 'replay') {
      assert.equal(replay.record.etag, '"v1"');
    }

    assert.equal(store.lookup('ws:route:k1', h2, 500).kind, 'mismatch');
    assert.equal(store.lookup('ws:route:k1', h1, 1_200).kind, 'miss');

    store.save('k2', { requestHash: h1, statusCode: 200, body: { n: 2 } }, 1_200);
    store.save('k3', { requestHash: h1, statusCode: 200, body: { n: 3 } }, 1_200);
    store.save('k4', { requestHash: h1, statusCode: 200, body: { n: 4 } }, 1_200);
    assert.equal(store.size, 2);
  });

  it('redacts sensitive data and bounds audit ring buffer and rate counters', () => {
    const ring = new RedactedAuditRingBuffer(12);
    ring.record({
      event: 'POST /api/sync/push sk-1234567890abcdefghijklmnop',
      outcome: 'denied',
      status: 401,
      code: 'VAULT_UNAUTHORIZED',
      traceId: 'trc_abc'
    });
    const list = ring.list(5);
    assert.equal(list.length, 1);
    assert.equal(list[0].event.includes('sk-1234567890'), false);

    const counters = new Map<string, { count: number; resetAt: number }>([
      ['old', { count: 1, resetAt: 100 }],
      ['active1', { count: 2, resetAt: 5000 }],
      ['active2', { count: 3, resetAt: 6000 }]
    ]);
    evictExpiredRateCounters(counters, 1000, 2);
    assert.equal(counters.has('old'), false);
    assert.equal(counters.size, 2);
  });
});

describe('client problemDetails parser', () => {
  it('captures traceId, category, retryable, ETag, and Retry-After from 409/429 responses', async () => {
    const conflictRes = new Response(
      JSON.stringify({
        schemaVersion: 1,
        traceId: 'trc_conflict_01',
        category: 'conflict',
        retryable: false,
        code: 'CONFLICT_STALE_VERSION',
        detail: 'Vault updated remotely at /app/secret.ts:12:4\n at Handler (file:///app/server.ts:10:2)',
        currentVersion: 4,
        remoteUpdatedAt: 1700000000000
      }),
      {
        status: 409,
        headers: {
          'content-type': 'application/problem+json',
          etag: '"v4"'
        }
      }
    );

    const parsed = await parseProblemResponse(conflictRes, 'Fallback');
    assert.equal(parsed.status, 409);
    assert.equal(parsed.traceId, 'trc_conflict_01');
    assert.equal(parsed.category, 'conflict');
    assert.equal(parsed.retryable, false);
    assert.equal(parsed.etag, '"v4"');
    assert.equal(parsed.currentVersion, 4);
    assert.equal(parsed.message.includes('/app/'), false);

    const err = new ApiProblemError(parsed);
    assert.ok(err.message.includes('trc_conflict_01'));

    const rateRes = new Response('', {
      status: 429,
      headers: {
        'x-trace-id': 'trc_rl_99',
        'retry-after': '17'
      }
    });
    const rl = await parseProblemResponse(rateRes, 'Rate limited');
    assert.equal(rl.retryable, true);
    assert.equal(rl.retryAfterSec, 17);
    assert.equal(rl.traceId, 'trc_rl_99');
  });
});

describe('offline sync outbox', () => {
  it('coalesces pending items, pauses after max retries, tracks conflicts, and caps size', () => {
    const storage = createMemoryStorage();
    const queue = new OfflineOutboxQueue(storage);

    const first = queue.enqueue({ kind: 'e2ee_vault_push', idempotencyKey: 'idem_aaaaaaaaaaaaaaaa' });
    assert.equal(first.ok, true);
    const second = queue.enqueue({ kind: 'e2ee_vault_push', lastErrorCode: 'NET_DROP' });
    assert.equal(second.ok, true);
    assert.equal(queue.getSummary().total, 1);

    if (first.ok) {
      for (let i = 0; i < MAX_OUTBOX_ATTEMPTS; i++) {
        queue.markAttemptFailed(first.item.id, { code: 'NET_DROP', message: 'Offline' });
      }
      assert.equal(queue.getSummary().paused, 1);
      queue.resumePaused();
      assert.equal(queue.getSummary().pending, 1);
      queue.markConflict(first.item.id, { code: 'CONFLICT_STALE_VERSION', traceId: 'trc_x' });
      assert.equal(queue.getSummary().conflicts, 1);
      queue.removeByKind('e2ee_vault_push');
      assert.equal(queue.getSummary().total, 0);
    }

    // Fill queue to cap using conflict items so they do not coalesce
    for (let i = 0; i < MAX_OUTBOX_ITEMS; i++) {
      const added = queue.enqueue({ kind: 'firestore_state', idempotencyKey: `idem_cap_${String(i).padStart(10, '0')}` });
      assert.equal(added.ok, true);
      if (added.ok) {
        queue.markConflict(added.item.id, { code: 'TEST' });
      }
    }
    const overflow = queue.enqueue({ kind: 'firestore_state', idempotencyKey: 'idem_overflow_item_1' });
    assert.equal(overflow.ok, false);
  });
});

describe('backup manifest and prototype-key validation', () => {
  it('verifies SHA-256 bundles, rejects tampering and prototype keys, and signs PGN archives', async () => {
    const sampleMatch = {
      id: 'm1',
      date: '2026-12-27',
      white: 'White',
      black: 'Black',
      result: '1-0',
      pgn: '1. e4 e5 2. Nf3 Nc6 1-0',
      mode: 'human',
      timeControl: '5+0',
      movesCount: 4
    };

    const bundle = await createAtomicBackupBundle({ matches: [sampleMatch as never] });
    const ok = await validateBackupPayload(bundle);
    assert.equal(ok.valid, true);
    assert.equal(ok.checksumVerified, true);
    assert.equal(ok.matches.length, 1);

    const tampered = {
      ...bundle,
      payload: { ...bundle.payload, matches: [{ ...sampleMatch, pgn: '1. d4 d5 *' }] }
    };
    const bad = await validateBackupPayload(tampered);
    assert.equal(bad.valid, false);
    assert.equal(bad.checksumVerified, false);

    const protoObj = JSON.parse('{"matches":[],"__proto__":{"evil":true}}');
    const protoCheck = await validateBackupPayload(protoObj);
    assert.equal(protoCheck.valid, false);

    const { pgn, manifest } = await createPgnArchiveManifest([sampleMatch as never]);
    assert.ok(pgn.includes('1. e4 e5'));
    assert.equal(manifest.gameCount, 1);
    assert.match(manifest.sha256, /^[0-9a-f]{64}$/);
  });
});

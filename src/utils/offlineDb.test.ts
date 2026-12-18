import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineMutation,
  getOfflineSnapshot,
  listPendingOfflineMutations,
  putOfflineSnapshot,
  replayOfflineMutations,
} from './offlineDb';

test('offlineDb stores and retrieves catalog snapshots with freshness metadata', async () => {
  await putOfflineSnapshot('catalog_test', [{ id: 'p1', title: 'عسل' }], 60_000);
  const snap = await getOfflineSnapshot<Array<{ id: string; title: string }>>('catalog_test');
  assert.ok(snap);
  assert.equal(snap.isStale, false);
  assert.equal(snap.data[0].title, 'عسل');
});

test('offlineDb deduplicates mutations by operationId and replays idempotently', async () => {
  const opId = `op-test-${Date.now()}`;
  await enqueueOfflineMutation({
    operationId: opId,
    actionType: 'ORDER_CREATE',
    endpoint: '/api/offline/replay',
    method: 'POST',
    payload: { total: 5000 },
  });
  // duplicate enqueue with same opId must not duplicate
  await enqueueOfflineMutation({
    operationId: opId,
    actionType: 'ORDER_CREATE',
    endpoint: '/api/offline/replay',
    method: 'POST',
    payload: { total: 5000 },
  });

  const before = await listPendingOfflineMutations();
  assert.equal(before.filter((i) => i.operationId === opId).length, 1);

  const calls: string[] = [];
  const result = await replayOfflineMutations({
    fetchImpl: async (_url, init) => {
      const headers = (init?.headers || {}) as Record<string, string>;
      calls.push(headers['X-Idempotency-Key']);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });
  assert.ok(result.flushed >= 1);
  assert.ok(calls.includes(opId));
  const after = await listPendingOfflineMutations();
  assert.equal(after.filter((i) => i.operationId === opId).length, 0);
});

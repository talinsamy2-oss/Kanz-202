import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasServerBuildChanged,
  parseSyncEventPayload,
  preserveStableReference,
  shouldHydrateEditForm,
  shouldSyncForRevision,
} from './syncHelper';

test('parseSyncEventPayload parses valid revision payloads and rejects invalid ones', () => {
  assert.deepEqual(parseSyncEventPayload('{"revision":12,"buildId":"b1"}'), {
    revision: 12,
    buildId: 'b1',
  });
  assert.equal(parseSyncEventPayload('{"revision":7}')?.revision, 7);
  assert.equal(parseSyncEventPayload(''), null);
  assert.equal(parseSyncEventPayload('not-json'), null);
  assert.equal(parseSyncEventPayload('{"revision":-1}'), null);
  assert.equal(parseSyncEventPayload('{"revision":"12"}'), null);
});

test('shouldSyncForRevision triggers only when incoming revision advances', () => {
  assert.equal(shouldSyncForRevision(null, 1), true);
  assert.equal(shouldSyncForRevision(5, 5), false);
  assert.equal(shouldSyncForRevision(5, 4), false);
  assert.equal(shouldSyncForRevision(5, 6), true);
  assert.equal(shouldSyncForRevision(5, 0), false);
});

test('hasServerBuildChanged detects deployed build ID changes safely', () => {
  assert.equal(hasServerBuildChanged(null, 'b1'), false);
  assert.equal(hasServerBuildChanged('b1', 'b1'), false);
  assert.equal(hasServerBuildChanged('b1', 'b2'), true);
});

test('preserveStableReference preserves identical object references across sync refreshes', () => {
  const original = { id: 'usr-1', name: 'أحمد', walletBalance: 5000 };
  const cloneSame = { id: 'usr-1', name: 'أحمد', walletBalance: 5000 };
  const changed = { id: 'usr-1', name: 'أحمد صالح', walletBalance: 5000 };

  assert.equal(preserveStableReference(original, cloneSame), original);
  assert.equal(preserveStableReference(original, changed), changed);
});

test('shouldHydrateEditForm hydrates only on initial open or entity change, never mid-edit', () => {
  assert.equal(
    shouldHydrateEditForm({
      isOpen: false,
      entityKey: 'usr-1',
      lastHydratedKey: null,
    }),
    false
  );
  assert.equal(
    shouldHydrateEditForm({
      isOpen: true,
      entityKey: 'usr-1',
      lastHydratedKey: null,
    }),
    true
  );
  assert.equal(
    shouldHydrateEditForm({
      isOpen: true,
      entityKey: 'usr-1',
      lastHydratedKey: 'usr-1',
    }),
    false
  );
  assert.equal(
    shouldHydrateEditForm({
      isOpen: true,
      entityKey: 'usr-2',
      lastHydratedKey: 'usr-1',
    }),
    true
  );
});


import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BRANCH,
  DEFAULT_REMOTE_URL,
  buildGitRemoteUrl,
  detectSensitiveContent,
  isBlockedSyncPath,
  parseSyncCliArgs,
  sanitizeCommitMessage,
} from '../../scripts/vscode-sync.mjs';

test('vscode-sync blocks sensitive paths and secret payloads while allowing .env.example and source files', () => {
  assert.equal(isBlockedSyncPath('.env'), true);
  assert.equal(isBlockedSyncPath('.env.local'), true);
  assert.equal(isBlockedSyncPath('.env.example'), false);
  assert.equal(isBlockedSyncPath('data/platform-db.json'), true);
  assert.equal(isBlockedSyncPath('dist/assets/index.js'), true);
  assert.equal(isBlockedSyncPath('.aistudio/state.json'), true);
  assert.equal(isBlockedSyncPath('src/data/seedData.ts'), false);
  assert.equal(isBlockedSyncPath('.vscode/tasks.json'), false);

  assert.ok(detectSensitiveContent('password = "scrypt$abcd1234$ef5678"'));
  assert.ok(detectSensitiveContent('const x = "abraheemz245222";'));
  assert.ok(detectSensitiveContent('GITHUB_TOKEN="ghp_1234567890abcdefghijklmnop"'));
  assert.ok(detectSensitiveContent('GITHUB_TOKEN="github_pat_1234567890abcdefghijklmnop"'));
  assert.equal(detectSensitiveContent('export const safe = "hello";'), null);
});

test('vscode-sync CLI parser & commit sanitizer normalize flags and defaults safely', () => {
  const parsed = parseSyncCliArgs([
    'push',
    '--branch',
    'main',
    '--message',
    'تحديث واجهة\nالمتجر',
    '--verify',
  ]);
  assert.equal(parsed.command, 'push');
  assert.equal(parsed.branch, 'main');
  assert.equal(parsed.remote, DEFAULT_REMOTE_URL);
  assert.equal(parsed.message, 'تحديث واجهة المتجر');
  assert.equal(parsed.verify, true);

  const def = parseSyncCliArgs([]);
  assert.equal(def.command, 'status');
  assert.equal(def.branch, DEFAULT_BRANCH);
  assert.equal(buildGitRemoteUrl(''), DEFAULT_REMOTE_URL);
  assert.ok(sanitizeCommitMessage('').startsWith('sync: update from workspace'));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WASLA_APK_PACKAGE_ID,
  isValidApkDownloadUrl,
  isValidApkMagicHeader,
  normalizeApkDownloadUrl,
  resolveApkDownloadState,
} from './apkHelper';

test('isValidApkDownloadUrl accepts safe https URLs and root-relative paths', () => {
  assert.equal(isValidApkDownloadUrl('https://cdn.example.com/wasla.apk'), true);
  assert.equal(isValidApkDownloadUrl('/waslat-al-yemen.apk'), true);
  assert.equal(isValidApkDownloadUrl('/downloads/waslat-v1.apk'), true);
  assert.equal(isValidApkDownloadUrl('http://localhost:3000/app.apk'), true);
});

test('isValidApkDownloadUrl rejects XSS schemes, protocol-relative URLs, traversal, and plain http', () => {
  assert.equal(isValidApkDownloadUrl('javascript:alert(1)'), false);
  assert.equal(isValidApkDownloadUrl('data:text/html,<script>1</script>'), false);
  assert.equal(isValidApkDownloadUrl('//evil.com/app.apk'), false);
  assert.equal(isValidApkDownloadUrl('/../secret.apk'), false);
  assert.equal(isValidApkDownloadUrl('http://insecure.example.com/app.apk'), false);
  assert.equal(isValidApkDownloadUrl(''), false);
  assert.equal(isValidApkDownloadUrl(null), false);
});

test('resolveApkDownloadState prioritizes adminConfigUrl > envUrl > localStaticPath > pwa_fallback', () => {
  const fromAdmin = resolveApkDownloadState({
    adminConfigUrl: 'https://releases.example.com/admin-app.apk',
    envUrl: 'https://releases.example.com/env-app.apk',
    localStaticPath: '/waslat-al-yemen.apk',
  });
  assert.equal(fromAdmin.available, true);
  assert.equal(fromAdmin.source, 'admin_config');
  assert.equal(fromAdmin.downloadUrl, 'https://releases.example.com/admin-app.apk');

  const fromEnv = resolveApkDownloadState({
    adminConfigUrl: '',
    envUrl: 'https://releases.example.com/env-app.apk',
    localStaticPath: '/waslat-al-yemen.apk',
  });
  assert.equal(fromEnv.available, true);
  assert.equal(fromEnv.source, 'env_url');

  const fromStatic = resolveApkDownloadState({
    adminConfigUrl: '',
    envUrl: '',
    localStaticPath: '/waslat-al-yemen.apk',
  });
  assert.equal(fromStatic.available, true);
  assert.equal(fromStatic.source, 'static_file');

  const fallback = resolveApkDownloadState({
    adminConfigUrl: 'javascript:alert(1)',
    envUrl: '',
    localStaticPath: null,
  });
  assert.equal(fallback.available, false);
  assert.equal(fallback.downloadUrl, null);
  assert.equal(fallback.source, 'pwa_fallback');
  assert.equal(fallback.packageId, WASLA_APK_PACKAGE_ID);
  assert.equal(fallback.webApkReady, true);
});

test('normalizeApkDownloadUrl trims valid values and clears invalid ones', () => {
  assert.equal(
    normalizeApkDownloadUrl('  https://example.com/app.apk  '),
    'https://example.com/app.apk'
  );
  assert.equal(normalizeApkDownloadUrl('javascript:void(0)'), '');
});

test('isValidApkMagicHeader accepts ZIP/APK PK magic bytes and rejects HTML/text/short buffers', () => {
  assert.equal(
    isValidApkMagicHeader(Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])),
    true
  );
  assert.equal(
    isValidApkMagicHeader(Buffer.from('PK\x03\x04dummy-apk-header')),
    true
  );
  assert.equal(
    isValidApkMagicHeader(Buffer.from('<!DOCTYPE html><html></html>')),
    false
  );
  assert.equal(isValidApkMagicHeader(Uint8Array.from([0x50, 0x4b, 0x03])), false);
  assert.equal(isValidApkMagicHeader(new Uint8Array(0)), false);
});

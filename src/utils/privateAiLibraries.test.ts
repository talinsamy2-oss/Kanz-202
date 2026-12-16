import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';
import {
  resolveEffectivePrivateAiState,
  resolveRoutingDecisionForDomain,
} from '../../server/privateAiEngine';
import {
  INTERFACE_AI_LIBRARIES,
  createDefaultPrivateAiPublicConfig,
  mapScreenToAiInterfaceDomain,
  maskSecretKeyHint,
  sanitizePrivateAiConfigUpdate,
  sanitizePrivateAiSubpath,
  toPublicPrivateAiConfig,
  validatePrivateAiEndpointUrl,
} from '../lib/ai/privateModelCore';

async function startPrivateAiTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-private-ai-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const mediaDir = path.join(tmpDir, 'generated-media');
  const sessionSecret = 'kanz-private-ai-test-secret-32b!!';

  const { app, db } = createPlatformApp({
    dbFilePath,
    mediaDir,
    sessionSecret,
    disableRateLimit: true,
  });

  const admin = db.users.find((u) => u.role === 'admin');
  assert.ok(admin, 'Expected seeded admin user');
  admin.passwordHash = hashPassword('AdminAiPass#2026');
  admin.mustResetPassword = false;

  const merch = db.users.find((u) => u.role === 'merchant');
  assert.ok(merch, 'Expected seeded merchant user');
  merch.passwordHash = hashPassword('MerchAiPass#2026');
  merch.mustResetPassword = false;

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    adminPhone: admin.phone,
    merchPhone: merch.phone,
    cleanup: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          resolve();
        });
      }),
  };
}

async function loginAs(
  baseUrl: string,
  identifier: string,
  password: string
): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  const data = (await res.json()) as { token?: string; error?: string };
  assert.equal(res.status, 200, `Login failed: ${data.error}`);
  assert.ok(data.token);
  return data.token;
}

test('validatePrivateAiEndpointUrl blocks SSRF private/loopback/metadata addresses and normalizes valid URLs', () => {
  const blockedUrls = [
    'http://localhost:11434/v1',
    'http://127.0.0.1:8080/v1',
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.5/v1',
    'http://192.168.1.20/v1',
    'http://172.16.0.10/v1',
    'http://[::1]:8000/v1',
    'https://user:pass@ai.example.com/v1',
    'ftp://ai.example.com/v1',
    'https://internal-service.local/v1',
  ];

  for (const url of blockedUrls) {
    const check = validatePrivateAiEndpointUrl(url);
    assert.equal(check.valid, false, `Expected SSRF block for ${url}`);
  }

  const valid = validatePrivateAiEndpointUrl('https://ai.kanz-example.com/v1///');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, 'https://ai.kanz-example.com/v1');

  const empty = validatePrivateAiEndpointUrl('   ');
  assert.equal(empty.valid, true);
  assert.equal(empty.normalized, '');
});

test('sanitizePrivateAiSubpath prevents traversal and protocol injection', () => {
  assert.equal(sanitizePrivateAiSubpath('/../etc/passwd').valid, false);
  assert.equal(sanitizePrivateAiSubpath('https://evil.com/path').valid, false);
  assert.equal(sanitizePrivateAiSubpath('/images/generations').valid, true);
  assert.equal(
    sanitizePrivateAiSubpath('images/generations').normalized,
    '/images/generations'
  );
});

test('sanitizePrivateAiConfigUpdate masks secrets and enforces URL + Model ID when enabled', () => {
  const missingUrl = sanitizePrivateAiConfigUpdate({
    enabled: true,
    baseUrl: '',
    modelId: 'kanz-pro-70b',
  });
  assert.equal(missingUrl.valid, false);

  const saved = sanitizePrivateAiConfigUpdate({
    enabled: true,
    providerName: 'نموذج كنز الخاص Pro',
    protocol: 'openai_compatible',
    baseUrl: 'https://model.kanz-example.com/v1/',
    modelId: 'kanz-yemen-pro-70b',
    apiKey: 'sk-private-live-1234567890abcd',
    interfaceRouting: {
      business_erp: 'private_only',
      storefront: 'cloud_gemini',
    },
  });
  assert.equal(saved.valid, true);
  assert.ok(saved.config);
  assert.equal(saved.config.apiKey, 'sk-private-live-1234567890abcd');

  const publicView = toPublicPrivateAiConfig(saved.config);
  assert.equal(publicView.hasApiKey, true);
  assert.equal(publicView.maskedKeyHint, maskSecretKeyHint('sk-private-live-1234567890abcd'));
  assert.equal((publicView as { apiKey?: string }).apiKey, undefined);
  assert.equal(publicView.interfaceRouting.business_erp, 'private_only');
  assert.equal(publicView.interfaceRouting.storefront, 'cloud_gemini');

  const cleared = sanitizePrivateAiConfigUpdate(
    { clearApiKey: true },
    saved.config
  );
  assert.equal(cleared.valid, true);
  assert.equal(cleared.config?.hasApiKey, false);
  assert.equal(cleared.config?.apiKey, undefined);
});

test('separate per-interface AI libraries registry & routing resolution cover all 6 interfaces', () => {
  assert.equal(INTERFACE_AI_LIBRARIES.length, 6);
  const domains = new Set(INTERFACE_AI_LIBRARIES.map((lib) => lib.domain));
  assert.deepEqual(
    domains,
    new Set([
      'storefront',
      'merchant_catalog',
      'craftsman_services',
      'business_erp',
      'media_studio',
      'admin_ops',
    ])
  );

  assert.equal(mapScreenToAiInterfaceDomain('merchant'), 'merchant_catalog');
  assert.equal(mapScreenToAiInterfaceDomain('craftsman'), 'craftsman_services');
  assert.equal(mapScreenToAiInterfaceDomain('business'), 'business_erp');
  assert.equal(mapScreenToAiInterfaceDomain('admin'), 'admin_ops');
  assert.equal(mapScreenToAiInterfaceDomain('home'), 'storefront');

  const cfg = createDefaultPrivateAiPublicConfig();
  cfg.enabled = true;
  cfg.baseUrl = 'https://model.kanz-example.com/v1';
  cfg.modelId = 'kanz-pro-70b';
  cfg.interfaceRouting.business_erp = 'private_only';
  cfg.interfaceRouting.storefront = 'cloud_gemini';

  const state = resolveEffectivePrivateAiState({
    config: { privateAiConfig: cfg } as unknown as import('../types/platform').CommissionConfig,
    dbSecret: 'sk-secret-xyz',
  });

  const bizDecision = resolveRoutingDecisionForDomain({
    state,
    domain: 'business_erp',
  });
  assert.equal(bizDecision.usePrivateModel, true);
  assert.equal(bizDecision.requirePrivateOnly, true);

  const storefrontDecision = resolveRoutingDecisionForDomain({
    state,
    domain: 'storefront',
  });
  assert.equal(storefrontDecision.usePrivateModel, false);
  assert.equal(storefrontDecision.requirePrivateOnly, false);

  const merchantDecision = resolveRoutingDecisionForDomain({
    state,
    domain: 'merchant_catalog',
  });
  assert.equal(merchantDecision.usePrivateModel, true);
  assert.equal(merchantDecision.requirePrivateOnly, false);
});

test('HTTP routes enforce admin RBAC, block SSRF endpoints, and keep privateAiSecret strictly server-side', async () => {
  const srv = await startPrivateAiTestServer();
  try {
    const adminToken = await loginAs(srv.baseUrl, srv.adminPhone, 'AdminAiPass#2026');
    const merchToken = await loginAs(srv.baseUrl, srv.merchPhone, 'MerchAiPass#2026');

    // Merchant cannot mutate private model settings or trigger probe
    const forbiddenPut = await fetch(`${srv.baseUrl}/api/ai/private-model`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        enabled: true,
        baseUrl: 'https://model.kanz-example.com/v1',
        modelId: 'kanz-pro-70b',
      }),
    });
    assert.equal(forbiddenPut.status, 403);

    const forbiddenProbe = await fetch(`${srv.baseUrl}/api/ai/private-model/probe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(forbiddenProbe.status, 403);

    // Admin SSRF check
    const ssrfPut = await fetch(`${srv.baseUrl}/api/ai/private-model`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        enabled: true,
        baseUrl: 'http://169.254.169.254/latest',
        modelId: 'kanz-pro-70b',
      }),
    });
    assert.equal(ssrfPut.status, 400);

    // Valid Admin save with private API key
    const secretKey = 'sk-private-super-secret-9988';
    const okPut = await fetch(`${srv.baseUrl}/api/ai/private-model`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        enabled: true,
        providerName: 'كنز المتطور',
        protocol: 'openai_compatible',
        baseUrl: 'https://model.kanz-example.com/v1',
        modelId: 'kanz-pro-70b',
        apiKey: secretKey,
        interfaceRouting: {
          business_erp: 'private_only',
          storefront: 'cloud_gemini',
        },
      }),
    });
    assert.equal(okPut.status, 200);
    const putJson = (await okPut.json()) as {
      config: { hasApiKey: boolean; maskedKeyHint: string; apiKey?: string };
      libraries: unknown[];
    };
    assert.equal(putJson.config.hasApiKey, true);
    assert.equal(putJson.config.maskedKeyHint, 'sk-••••9988');
    assert.equal(putJson.config.apiKey, undefined);
    assert.equal(putJson.libraries.length, 6);

    // Verify secret never leaks in /api/state or /api/admin/database/export
    const stateRes = await fetch(`${srv.baseUrl}/api/state`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const stateText = await stateRes.text();
    assert.equal(stateRes.status, 200);
    assert.equal(stateText.includes(secretKey), false);

    const exportRes = await fetch(`${srv.baseUrl}/api/admin/database/export`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const exportText = await exportRes.text();
    assert.equal(exportRes.status, 200);
    assert.equal(exportText.includes(secretKey), false);

    // Verify private_only fails cleanly when private model disabled
    const disableRes = await fetch(`${srv.baseUrl}/api/ai/private-model`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        enabled: false,
        clearApiKey: true,
        interfaceRouting: {
          business_erp: 'private_only',
        },
      }),
    });
    assert.equal(disableRes.status, 200);
    const disableJson = (await disableRes.json()) as {
      config: { hasApiKey: boolean; enabled: boolean };
    };
    assert.equal(disableJson.config.enabled, false);
    assert.equal(disableJson.config.hasApiKey, false);

    const privateOnlyBlocked = await fetch(`${srv.baseUrl}/api/ai/assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        interfaceDomain: 'business_erp',
        mode: 'merchant_assist',
        prompt: 'حلل أداء المبيعات اليومية لمتجر الاختبار',
      }),
    });
    assert.equal(privateOnlyBlocked.status, 503);
  } finally {
    await srv.cleanup();
  }
});

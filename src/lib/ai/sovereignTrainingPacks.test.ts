import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../../server/app';
import { hashPassword } from '../../../server/security';
import { runSovereignLocalAssistant } from '../../../server/sovereignAiEngine';
import {
  sanitizeSovereignTrainingInput,
  type SovereignTrainingEntry,
} from './sovereignNlpCore';
import {
  COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS,
  buildComprehensiveTrainingEntries,
  mergeSovereignTrainingPack,
} from './sovereignTrainingPacks';

test('COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS are valid, unique, and cover every app domain', () => {
  assert.ok(
    COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length >= 40,
    'Expected at least 40 comprehensive training rules'
  );

  const built = buildComprehensiveTrainingEntries();
  assert.equal(built.length, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length);

  const ids = new Set<string>();
  const domainsCovered = new Set<string>();

  for (const seed of COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS) {
    assert.equal(ids.has(seed.id), false, `Duplicate rule id: ${seed.id}`);
    ids.add(seed.id);
    domainsCovered.add(seed.domain);

    const check = sanitizeSovereignTrainingInput({
      domain: seed.domain,
      questionOrPrompt: seed.questionOrPrompt,
      triggerKeywords: seed.triggerKeywords,
      answerTemplate: seed.answerTemplate,
      suggestedTitle: seed.suggestedTitle,
      promoHint: seed.promoHint,
      priority: seed.priority,
    });
    assert.equal(check.valid, true, `Seed ${seed.id} failed validation: ${check.error}`);
    assert.ok(seed.triggerKeywords.length >= 3, `Seed ${seed.id} needs >= 3 keywords`);
  }

  for (const expectedDomain of [
    'all',
    'storefront',
    'merchant_catalog',
    'craftsman_services',
    'business_erp',
    'media_studio',
    'admin_ops',
  ]) {
    assert.equal(
      domainsCovered.has(expectedDomain),
      true,
      `Missing rules for domain: ${expectedDomain}`
    );
  }
});

test('mergeSovereignTrainingPack preserves admin custom rules and is idempotent', () => {
  const customRule: SovereignTrainingEntry = {
    id: 'custom-rule-1',
    domain: 'storefront',
    questionOrPrompt: 'ما هي أوقات الدوام الرسمي؟',
    triggerKeywords: ['دوام', 'ساعات العمل'],
    answerTemplate: 'الخدمة متاحة يومياً من 8 صباحاً حتى 11 مساءً.',
    active: true,
    priority: 99,
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  const firstMerge = mergeSovereignTrainingPack({
    existing: [customRule],
    overwriteBuiltIn: false,
  });

  assert.equal(firstMerge.addedCount, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length);
  assert.equal(firstMerge.updatedCount, 0);
  assert.ok(firstMerge.entries.some((e) => e.id === 'custom-rule-1'));

  const secondMerge = mergeSovereignTrainingPack({
    existing: firstMerge.entries,
    overwriteBuiltIn: false,
  });
  assert.equal(secondMerge.addedCount, 0);
  assert.equal(secondMerge.updatedCount, 0);
  assert.equal(secondMerge.entries.length, firstMerge.entries.length);
});

test('runSovereignLocalAssistant matches comprehensive trained rules across domains without shadowing math or ERP telemetry', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-unit-'));
  try {
    const { db } = createPlatformApp({
      dbFilePath: path.join(tmpDir, 'db.json'),
      mediaDir: path.join(tmpDir, 'media'),
      sessionSecret: 'test-secret-key-32-chars-minimum!!',
      disableRateLimit: true,
    });

    const admin = db.users.find((u) => u.role === 'admin')!;

    // 1. Open-box 24h in storefront
    const openBoxRes = runSovereignLocalAssistant({
      db,
      actor: admin,
      interfaceDomain: 'storefront',
      mode: 'customer_chat',
      prompt: 'كيف تحميني سياسة فحص الصندوق 24 ساعة؟',
      dialect: 'sanaani',
      personaName: 'أبو يحيى',
    });
    assert.equal(openBoxRes.matchedRule?.id, 'sov-pack-all-openbox-24h');
    assert.ok(openBoxRes.reply.includes('24'));

    // 2. Multi-invoice & barcode POS in business_erp
    const erpPosRes = runSovereignLocalAssistant({
      db,
      actor: admin,
      interfaceDomain: 'business_erp',
      mode: 'merchant_assist',
      prompt: 'كيف أستخدم ماسح الباركود وأفتح أكثر من فاتورة في كنز أعمال؟',
      dialect: 'yemeni_balanced',
      personaName: 'الخبير',
    });
    assert.ok(erpPosRes.matchedRule?.id.startsWith('sov-pack-erp-'));
    assert.equal(erpPosRes.matches.length, 0);

    // 3. Voice personas & speed rate in all
    const voiceRes = runSovereignLocalAssistant({
      db,
      actor: admin,
      interfaceDomain: 'storefront',
      mode: 'companion_chat',
      prompt: 'كيف أغير صوت المساعد الصوتي إلى صوت رجل وأتحكم بسرعة الصوت؟',
      dialect: 'adeni',
      personaName: 'نور',
    });
    assert.equal(voiceRes.matchedRule?.id, 'sov-pack-all-dialects-voice');
    assert.ok(voiceRes.reply.includes('Lahgtna-OmniVoice'));

    // 4. Safe arithmetic MUST calculate rather than match static rule
    const mathRes = runSovereignLocalAssistant({
      db,
      actor: admin,
      interfaceDomain: 'business_erp',
      mode: 'merchant_assist',
      prompt: '12500 * 4',
      dialect: 'yemeni_balanced',
      personaName: 'الخبير',
    });
    assert.equal(mathRes.matchedRule, undefined);
    assert.ok(mathRes.reply.includes('50,000'));

    // 5. Structured ERP telemetry MUST run dynamic margin analysis
    const telemetryRes = runSovereignLocalAssistant({
      db,
      actor: admin,
      interfaceDomain: 'business_erp',
      mode: 'merchant_assist',
      prompt: 'المبيعات: 500000 ر.ي، المصروفات: 150000 ر.ي، أصناف منخفضة المخزون: 3',
      dialect: 'yemeni_balanced',
      personaName: 'الخبير',
    });
    assert.equal(telemetryRes.matchedRule, undefined);
    assert.ok(telemetryRes.reply.includes('350,000') || telemetryRes.reply.includes('إعادة التوريد'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP Integration: pre-seeded training pack, CRUD (GET/POST/PATCH/DELETE), load-defaults, and live assistant without GEMINI_API_KEY', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-http-'));
  const { app, db } = createPlatformApp({
    dbFilePath: path.join(tmpDir, 'db.json'),
    mediaDir: path.join(tmpDir, 'media'),
    sessionSecret: 'test-secret-key-32-chars-minimum!!',
    disableRateLimit: true,
  });

  const admin = db.users.find((u) => u.role === 'admin')!;
  admin.passwordHash = hashPassword('AdminSov#2026');
  admin.mustResetPassword = false;

  const customer = db.users.find((u) => u.role === 'customer')!;
  customer.passwordHash = hashPassword('CustSov#2026');
  customer.mustResetPassword = false;

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const login = async (id: string, pw: string) => {
      const r = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: id, password: pw }),
      });
      const j = (await r.json()) as { token: string };
      assert.equal(r.status, 200);
      return j.token;
    };

    const adminToken = await login(admin.phone, 'AdminSov#2026');
    const custToken = await login(customer.phone, 'CustSov#2026');

    // 1. Pre-seeded comprehensive entries on initial DB
    const listRes = await fetch(`${baseUrl}/api/ai/sovereign-training`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { entries: SovereignTrainingEntry[] };
    assert.equal(listJson.entries.length, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length);

    // 2. Customer cannot mutate training rules (403)
    const forbidPost = await fetch(`${baseUrl}/api/ai/sovereign-training`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        questionOrPrompt: 'اختبار غير مصرح',
        answerTemplate: 'إجابة غير مصرح بها',
      }),
    });
    assert.equal(forbidPost.status, 403);

    // 3. POST returns updated entries list + new entry
    const postRes = await fetch(`${baseUrl}/api/ai/sovereign-training`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        domain: 'storefront',
        questionOrPrompt: 'ما هي سياسة الشحن السريع لمحافظة إب؟',
        triggerKeywords: ['شحن اب', 'توصيل اب', 'محافظة اب'],
        answerTemplate: 'يتم الشحن لمحافظة إب خلال 24 ساعة عبر مندوبي النقل السريع.',
        priority: 97,
      }),
    });
    assert.equal(postRes.status, 200);
    const postJson = (await postRes.json()) as {
      entry: SovereignTrainingEntry;
      entries: SovereignTrainingEntry[];
    };
    assert.ok(postJson.entry.id);
    assert.equal(postJson.entries.length, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length + 1);

    // 4. PATCH toggles active -> false then back -> true
    const patchRes = await fetch(
      `${baseUrl}/api/ai/sovereign-training/${encodeURIComponent(postJson.entry.id)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ active: false }),
      }
    );
    assert.equal(patchRes.status, 200);
    const patchJson = (await patchRes.json()) as { entry: SovereignTrainingEntry };
    assert.equal(patchJson.entry.active, false);

    // 5. DELETE removes custom rule, and load-defaults restores any missing built-in rules
    const delRes = await fetch(
      `${baseUrl}/api/ai/sovereign-training/${encodeURIComponent(postJson.entry.id)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      }
    );
    assert.equal(delRes.status, 200);

    const loadRes = await fetch(`${baseUrl}/api/ai/sovereign-training/load-defaults`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ overwriteBuiltIn: false }),
    });
    assert.equal(loadRes.status, 200);
    const loadJson = (await loadRes.json()) as {
      addedCount: number;
      entries: SovereignTrainingEntry[];
    };
    assert.equal(loadJson.addedCount, 0);
    assert.equal(loadJson.entries.length, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length);

    // 6. Live Assistant works with ZERO GEMINI_API_KEY and matchAllDomains works for admin
    const testRes = await fetch(`${baseUrl}/api/ai/assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        interfaceDomain: 'admin_ops',
        mode: 'customer_chat',
        prompt: 'كيف أفتح أكثر من فاتورة مبيعات مع الباركود في كنز أعمال؟',
        matchAllDomains: true,
      }),
    });
    assert.equal(testRes.status, 200);
    const testJson = (await testRes.json()) as {
      engineUsed?: string;
      reply: string;
      spokenReply?: string;
      matches?: unknown[];
      matchedRule?: { id: string };
    };
    assert.equal(testJson.engineUsed, 'sovereign_local');
    assert.ok(testJson.matchedRule?.id.startsWith('sov-pack-erp-'));
    assert.equal((testJson.matches || []).length, 0);
    assert.ok(typeof testJson.spokenReply === 'string' && testJson.spokenReply.length > 5);

    // 7. Live Assistant currency conversion + admin status voice diagnostics + TTS input validation
    const currRes = await fetch(`${baseUrl}/api/ai/assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        interfaceDomain: 'storefront',
        mode: 'customer_chat',
        prompt: 'كم 100 دولار باليمني؟',
      }),
    });
    assert.equal(currRes.status, 200);
    const currJson = (await currRes.json()) as { reply: string; spokenReply?: string };
    assert.ok(currJson.reply.includes('53,500'));
    assert.ok(currJson.spokenReply?.includes('ريال يمني'));

    const statusRes = await fetch(`${baseUrl}/api/ai/status`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      voiceLibraries?: { engine: string; calibration: { ok: boolean; presetCount: number } };
      sovereignSummary?: { voiceLibrariesCount: number; enabledCurrencies: string[] };
    };
    assert.equal(statusJson.voiceLibraries?.engine, 'Lahgtna-OmniVoice');
    assert.equal(statusJson.voiceLibraries?.calibration.ok, true);
    assert.ok((statusJson.sovereignSummary?.enabledCurrencies || []).includes('SAR'));

    const ttsBadRes = await fetch(`${baseUrl}/api/ai/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ text: 'ا' }),
    });
    assert.equal(ttsBadRes.status, 400);
  } finally {
    if (prevGemini !== undefined) {
      process.env.GEMINI_API_KEY = prevGemini;
    }
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        resolve();
      });
    });
  }
});

test('Legacy db.json with older sov-pack-* entries auto-merges newly upgraded Sovereign AI seeds on startup', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-upgrade-'));
  const dbPath = path.join(tmpDir, 'db.json');
  try {
    const first = createPlatformApp({
      dbFilePath: dbPath,
      mediaDir: path.join(tmpDir, 'media'),
      sessionSecret: 'test-secret-key-32-chars-minimum!!',
      disableRateLimit: true,
    });
    // Simulate a legacy DB that only had one built-in seed and one custom rule
    first.db.sovereignTrainingEntries = [
      first.db.sovereignTrainingEntries.find((e) => e.id === 'sov-pack-all-identity')!,
      {
        id: 'custom-legacy-1',
        domain: 'all',
        questionOrPrompt: 'قاعدة قديمة مخصصة',
        triggerKeywords: ['قاعدة قديمة'],
        answerTemplate: 'إجابة مخصصة محفوظة',
        active: true,
        priority: 90,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    first.saveDb();

    const reloaded = createPlatformApp({
      dbFilePath: dbPath,
      mediaDir: path.join(tmpDir, 'media'),
      sessionSecret: 'test-secret-key-32-chars-minimum!!',
      disableRateLimit: true,
    });
    assert.ok(reloaded.db.sovereignTrainingEntries.some((e) => e.id === 'custom-legacy-1'));
    assert.ok(reloaded.db.sovereignTrainingEntries.some((e) => e.id === 'sov-pack-all-multi-currency'));
    assert.ok(reloaded.db.sovereignTrainingEntries.some((e) => e.id === 'sov-pack-all-live-voice'));
    assert.ok(reloaded.db.sovereignTrainingEntries.some((e) => e.id === 'sov-pack-admin-voice-studio-sync'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

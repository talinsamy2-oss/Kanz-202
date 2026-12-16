import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { WebSocket } from 'ws';
import { createPlatformApp } from './app';

function createTempDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-live-ai-test-'));
  return { dir, dbFilePath: path.join(dir, 'platform-db.json') };
}

async function startTestServer() {
  const { dir, dbFilePath } = createTempDbPath();
  const { app, db, sessionManager, handleLiveAiUpgrade } = createPlatformApp({
    dbFilePath,
    disableRateLimit: true,
  });

  const server = http.createServer(app);
  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/ai-live') {
      handleLiveAiUpgrade(req, socket, head);
    } else {
      socket.destroy();
    }
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsBaseUrl = `ws://127.0.0.1:${addr.port}`;

  const customer = db.users.find((u) => u.role === 'customer');
  assert.ok(customer, 'Expected seeded customer user');
  customer.walletBalance = 200_000;
  const { token } = sessionManager.createSession(
    customer.id,
    customer.tokenVersion ?? 1
  );

  const cleanup = async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(dir, { recursive: true, force: true });
  };

  return { baseUrl, wsBaseUrl, token, customer, db, sessionManager, cleanup };
}

test('Live AI Bridge enforces authentication on HTTP and WebSocket /ws/ai-live', async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'interpret_and_prepare', command: 'عسل سدر' }),
    });
    assert.equal(res.status, 401);

    // Unauthenticated WS must reject with 401
    const wsStatus = await new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(`${ctx.wsBaseUrl}/ws/ai-live`);
      ws.on('unexpected-response', (_req, incoming) => {
        resolve(incoming.statusCode || 0);
      });
      ws.on('open', () => reject(new Error('Expected unauthenticated WS to fail')));
      ws.on('error', () => {
        // unexpected-response fires before close/error when status != 101
      });
    });
    assert.equal(wsStatus, 401);

    // Authenticated WS connects and sends honest session_info
    const firstMsg = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const ws = new WebSocket(`${ctx.wsBaseUrl}/ws/ai-live?token=${encodeURIComponent(ctx.token)}`);
      ws.on('message', (raw) => {
        const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (parsed.type === 'session_info') {
          ws.close();
          resolve(parsed);
        }
      });
      ws.on('error', reject);
    });
    assert.equal(firstMsg.type, 'session_info');
    assert.equal(firstMsg.model, 'gemini-4-live');
  } finally {
    await ctx.cleanup();
  }
});

test('Live AI Bridge reports missing Gemini configuration and closes the unused audio socket', async () => {
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const ctx = await startTestServer();
  try {
    const result = await new Promise<{
      messages: Record<string, unknown>[];
      closeCode: number;
    }>((resolve, reject) => {
      const messages: Record<string, unknown>[] = [];
      const timeout = setTimeout(() => {
        ws.terminate();
        reject(new Error('Live socket did not close after reporting missing configuration'));
      }, 5000);
      const ws = new WebSocket(
        `${ctx.wsBaseUrl}/ws/ai-live?token=${encodeURIComponent(ctx.token)}`
      );
      ws.on('message', (raw) => {
        messages.push(JSON.parse(raw.toString()) as Record<string, unknown>);
      });
      ws.on('close', (closeCode) => {
        clearTimeout(timeout);
        resolve({ messages, closeCode });
      });
      ws.on('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });

    assert.ok(result.messages.some((message) => message.type === 'session_info'));
    assert.ok(
      result.messages.some(
        (message) => message.type === 'error' && message.code === 'MISSING_API_KEY'
      )
    );
    assert.equal(result.closeCode, 1013);
  } finally {
    if (previousGeminiKey !== undefined) process.env.GEMINI_API_KEY = previousGeminiKey;
    await ctx.cleanup();
  }
});

test('Live AI Bridge restricts platform control tools to active admin owners', async () => {
  const ctx = await startTestServer();
  try {
    const customerStatus = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ctx.token}`,
      },
      body: JSON.stringify({ action: 'admin_database_status' }),
    });
    assert.equal(customerStatus.status, 403);

    const admin = ctx.db.users.find((user) => user.role === 'admin');
    assert.ok(admin, 'Expected seeded admin user');
    admin.isPlatformOwner = true;
    const { token: adminToken } = ctx.sessionManager.createSession(
      admin.id,
      admin.tokenVersion ?? 1
    );
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    };

    const statusRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ action: 'admin_database_status' }),
    });
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as { ok: boolean; reply: string };
    assert.equal(statusJson.ok, true);
    assert.match(statusJson.reply, /حالة المنصة/);

    const previewRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        action: 'admin_preview_config_update',
        setting: 'requireAdminApprovalForAll',
        value: 'true',
      }),
    });
    assert.equal(previewRes.status, 200);
    assert.match((await previewRes.text()), /معاينة فقط/);

    const noConfirmRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        action: 'admin_apply_config_update',
        setting: 'requireAdminApprovalForAll',
        value: 'true',
        confirmed: false,
      }),
    });
    assert.equal(noConfirmRes.status, 400);

    const applyRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        action: 'admin_apply_config_update',
        setting: 'requireAdminApprovalForAll',
        value: 'true',
        confirmed: true,
      }),
    });
    assert.equal(applyRes.status, 200);
    assert.equal(ctx.db.config.requireAdminApprovalForAll, true);
  } finally {
    await ctx.cleanup();
  }
});

test('Live AI Bridge completes full prepare -> confirm purchase -> check_live_status flow', async () => {
  const ctx = await startTestServer();
  try {
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ctx.token}`,
    };

    const prepRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'أريد شراء ٢ عسل سدر دوعني',
        currencyCode: 'YER',
      }),
    });
    assert.equal(prepRes.status, 200);
    const prepJson = (await prepRes.json()) as {
      ok: boolean;
      draft: { kind: string; storeId: string; items: { productId: string; qty: number }[]; totalPayableYer: number };
    };
    assert.equal(prepJson.ok, true);
    assert.equal(prepJson.draft.kind, 'order');
    assert.equal(prepJson.draft.items[0].productId, 'prd-201');
    assert.equal(prepJson.draft.items[0].qty, 2);

    const beforeBalance = ctx.customer.walletBalance;
    const product = ctx.db.products.find((p) => p.id === 'prd-201');
    const beforeStock = product?.stockQty ?? 0;

    const confirmRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'confirm_purchase',
        storeId: prepJson.draft.storeId,
        items: prepJson.draft.items.map((i) => ({ productId: i.productId, qty: i.qty })),
        dropoffGovernorate: 'أمانة العاصمة',
        dropoffDistrict: 'السبعين',
        dropoffAddress: 'شارع الخمسين جوار المستشفى السعودي',
        paymentMethod: 'cod',
        payFromWallet: true,
        currencyCode: 'YER',
      }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmJson = (await confirmRes.json()) as {
      ok: boolean;
      receipt: { kind: string; trackingCode: string; deliveryPin: string; id: string };
      walletBalance: number;
    };
    assert.equal(confirmJson.ok, true);
    assert.equal(confirmJson.receipt.kind, 'order');
    assert.match(confirmJson.receipt.trackingCode, /^KNZ-\d{4}$/);
    assert.ok(confirmJson.receipt.deliveryPin && confirmJson.receipt.deliveryPin.length >= 4);
    assert.equal(confirmJson.walletBalance, beforeBalance - prepJson.draft.totalPayableYer);
    assert.equal(product?.stockQty, beforeStock - 2);

    // Stage 4 status lookup returns trackingCode + deliveryPin
    const trackRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'check_live_status',
        trackingCode: confirmJson.receipt.trackingCode,
      }),
    });
    assert.equal(trackRes.status, 200);
    const trackJson = (await trackRes.json()) as {
      ok: boolean;
      receipt: { trackingCode: string; deliveryPin: string };
    };
    assert.equal(trackJson.receipt.trackingCode, confirmJson.receipt.trackingCode);
    assert.equal(trackJson.receipt.deliveryPin, confirmJson.receipt.deliveryPin);

    // Hands-free voice confirmation ("نعم اعتمد") directly confirms activeDraft without extra button clicks
    const voicePrepRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'أريد شراء عسل سدر دوعني',
        currencyCode: 'YER',
      }),
    });
    assert.equal(voicePrepRes.status, 200);
    const voicePrepJson = (await voicePrepRes.json()) as {
      draft: Record<string, unknown>;
    };
    const voiceConfirmRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'نعم اعتمد',
        activeDraftKind: 'order',
        activeDraft: {
          ...voicePrepJson.draft,
          dropoffGovernorate: 'أمانة العاصمة',
          dropoffDistrict: 'السبعين',
          dropoffAddress: 'شارع حدة جوار جولة المصباحي',
          paymentMethod: 'cod',
          payFromWallet: true,
        },
        currencyCode: 'YER',
      }),
    });
    assert.equal(voiceConfirmRes.status, 200);
    const voiceConfirmJson = (await voiceConfirmRes.json()) as {
      ok: boolean;
      receipt?: { kind: string; trackingCode: string; deliveryPin: string };
    };
    assert.equal(voiceConfirmJson.ok, true);
    assert.equal(voiceConfirmJson.receipt?.kind, 'order');
    assert.match(voiceConfirmJson.receipt?.trackingCode || '', /^KNZ-\d{4}$/);
  } finally {
    await ctx.cleanup();
  }
});

test('Live AI Bridge completes craft quote, transport booking, and rejects duplicate transfer references', async () => {
  const ctx = await startTestServer();
  try {
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ctx.token}`,
    };

    // Craft draft & confirm
    const craftPrep = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'احجز لي فني صيانة طاقة شمسية عاجل',
      }),
    });
    assert.equal(craftPrep.status, 200);
    const craftPrepJson = (await craftPrep.json()) as { draft: { kind: string; storeId: string; problemTitle: string } };
    assert.equal(craftPrepJson.draft.kind, 'craft_quote');

    const craftConfirm = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'confirm_craft_booking',
        ...craftPrepJson.draft,
      }),
    });
    assert.equal(craftConfirm.status, 200);
    const craftConfirmJson = (await craftConfirm.json()) as { receipt: { kind: string; status: string } };
    assert.equal(craftConfirmJson.receipt.kind, 'craft_quote');
    assert.equal(craftConfirmJson.receipt.status, 'pending_quote');

    // Transport draft & confirm
    const trPrep = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'أبغى توصيل طرد عاجل سيارة بيك اب',
      }),
    });
    assert.equal(trPrep.status, 200);
    const trPrepJson = (await trPrep.json()) as { draft: { kind: string; vehicleType: string; cargoTitle: string } };
    assert.equal(trPrepJson.draft.kind, 'transport');

    const trConfirm = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'confirm_transport_booking',
        ...trPrepJson.draft,
        paymentMethod: 'cod',
      }),
    });
    assert.equal(trConfirm.status, 200);
    const trConfirmJson = (await trConfirm.json()) as { receipt: { kind: string; trackingCode: string } };
    assert.equal(trConfirmJson.receipt.kind, 'transport');
    assert.match(trConfirmJson.receipt.trackingCode, /^TR-\d{4}$/);

    // Duplicate transfer reference must fail with 409
    const uniqueRef = 'JB-99887766';
    const topup1 = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'submit_wallet_topup',
        amount: 5000,
        walletProvider: 'jaib',
        referenceCode: uniqueRef,
      }),
    });
    assert.equal(topup1.status, 200);

    const topupDup = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'submit_wallet_topup',
        amount: 5000,
        walletProvider: 'jaib',
        referenceCode: uniqueRef,
      }),
    });
    assert.equal(topupDup.status, 409);
  } finally {
    await ctx.cleanup();
  }
});

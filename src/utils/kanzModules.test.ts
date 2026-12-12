import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';
import {
  createDoorstepQrPayload,
  normalizeYemeniWalletProvider,
  verifyYemeniWalletWebhookSignature,
} from '../../server/yemeniWallets';
import { calculateSmartZonedDelivery } from '../data/yemenLocations';
import {
  computeDriverTier,
  confirmPickupWithCustodyTransfer,
  evaluateCustomerCodEligibility,
  validateDriverCodCreditLimit,
} from './accountingEngine';
import {
  enqueueOfflineAction,
  flushOfflineActionQueue,
  readOfflineQueue,
} from './offlineQueue';
import type { CustomerTrustScore, DriverWallet, PlatformOrder } from '../types/platform';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  } as Storage;
}

async function startKanzModulesTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-modules-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'kanz-modules-test-secret-minimum-32-bytes!!';

  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
  });

  const cust = db.users.find((u) => u.id === 'usr-customer-1');
  if (cust) {
    cust.passwordHash = hashPassword('CustMod#2026');
    cust.mustResetPassword = false;
    cust.walletBalance = 200000;
  }
  const drv = db.users.find((u) => u.id === 'usr-driver-1');
  if (drv) {
    drv.passwordHash = hashPassword('DriverMod#2026');
    drv.mustResetPassword = false;
    drv.walletBalance = 40000;
    drv.isOnline = true;
    drv.governorate = 'أمانة العاصمة';
    drv.district = 'السبعين';
  }
  const merch = db.users.find((u) => u.id === 'usr-merchant-1');
  if (merch) {
    merch.passwordHash = hashPassword('MerchMod#2026');
    merch.mustResetPassword = false;
  }

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    db,
    cleanup: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          resolve();
        });
      }),
  };
}

test('Module 1: validateDriverCodCreditLimit enforces 50,000 YER ceiling and computeDriverTier upgrades by performance', () => {
  const wallet: DriverWallet = {
    driverId: 'drv-1',
    creditLimit: 50000,
    currentCashCustody: 35000,
    availableEarnings: 4500,
    status: 'ACTIVE',
    tier: 'BRONZE',
    onTimeDeliveryRate: 96,
    remittanceComplianceScore: 98,
    totalOrdersDelivered: 52,
    updatedAt: new Date().toISOString(),
  };

  const okSmall = validateDriverCodCreditLimit({ wallet, orderTotalAmount: 15000 });
  assert.equal(okSmall.allowed, true);
  assert.equal(okSmall.remainingCredit, 15000);

  const blockedOver = validateDriverCodCreditLimit({ wallet, orderTotalAmount: 15001 });
  assert.equal(blockedOver.allowed, false);
  assert.ok(blockedOver.error?.includes('50,000'));

  const blockedStatus = validateDriverCodCreditLimit({
    wallet: { ...wallet, currentCashCustody: 0, status: 'SETTLEMENT_REQUIRED' },
    orderTotalAmount: 1000,
  });
  assert.equal(blockedStatus.allowed, false);

  assert.equal(computeDriverTier(wallet), 'DIAMOND');
  assert.equal(
    computeDriverTier({ totalOrdersDelivered: 25, onTimeDeliveryRate: 90, remittanceComplianceScore: 90 }),
    'GOLD'
  );
  assert.equal(
    computeDriverTier({ totalOrdersDelivered: 10, onTimeDeliveryRate: 85, remittanceComplianceScore: 85 }),
    'SILVER'
  );
  assert.equal(
    computeDriverTier({ totalOrdersDelivered: 2, onTimeDeliveryRate: 100, remittanceComplianceScore: 100 }),
    'BRONZE'
  );
});

test('Module 2 & 3: Pickup OTP custody transfer and customer COD trust score guardrails', () => {
  const sampleOrder = {
    id: 'ord-custody-1',
    status: 'driver_assigned',
    pickupPin: '4829',
    coordinates: {
      pickupLat: 15.35,
      pickupLng: 44.2,
      dropoffLat: 15.32,
      dropoffLng: 44.21,
      driverProgress: 10,
      dropoffSource: 'district_centroid',
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  } as unknown as PlatformOrder;

  const wrongPin = confirmPickupWithCustodyTransfer({
    order: sampleOrder,
    pickupPinInput: '0000',
    driverId: 'usr-driver-1',
  });
  assert.equal(wrongPin.ok, false);

  const validPickup = confirmPickupWithCustodyTransfer({
    order: sampleOrder,
    pickupPinInput: '4829',
    driverId: 'usr-driver-1',
    driverLat: 15.351,
    driverLng: 44.201,
    now: '2026-11-28T10:00:00.000Z',
  });
  assert.equal(validPickup.ok, true);
  assert.equal(sampleOrder.status, 'in_transit');
  assert.equal(sampleOrder.custodyTransferredAt, '2026-11-28T10:00:00.000Z');
  assert.deepEqual(sampleOrder.custodyGps, { lat: 15.351, lng: 44.201 });

  const cleanScore: CustomerTrustScore = {
    customerId: 'cust-1',
    phone: '770123456',
    completedOrdersCount: 3,
    rejectedCodCount: 0,
    isCodBlocked: false,
    trustScore: 100,
    updatedAt: '2026-11-28T10:00:00.000Z',
  };
  const highValCheck = evaluateCustomerCodEligibility({
    trustScore: cleanScore,
    orderTotal: 55000,
  });
  assert.equal(highValCheck.isCodAllowed, true);
  assert.equal(highValCheck.requiresHighValueConfirmation, true);

  const blockedCheck = evaluateCustomerCodEligibility({
    trustScore: { ...cleanScore, rejectedCodCount: 2, isCodBlocked: true },
    orderTotal: 5000,
  });
  assert.equal(blockedCheck.isCodAllowed, false);
});

test('Module 4: Yemeni e-wallet QR payload generation & HMAC-SHA256 webhook verification', () => {
  assert.equal(normalizeYemeniWalletProvider('jeeb'), 'jaib');
  assert.equal(normalizeYemeniWalletProvider('JAWALI'), 'jawali');
  assert.equal(normalizeYemeniWalletProvider('unknown_wallet'), null);

  const qr = createDoorstepQrPayload({
    orderId: 'ord-qr-1',
    trackingCode: 'KNZ-QR-99',
    provider: 'jawali',
    amountYer: 14500,
    merchantAccount: '770000001',
  });
  assert.equal(qr.provider, 'jawali');
  assert.equal(qr.amountYer, 14500);
  assert.ok(qr.qrText.startsWith('kanzpay://doorstep?data='));

  const secret = 'yemen-wallet-webhook-hmac-secret-key';
  const rawBody = JSON.stringify({ orderId: 'ord-qr-1', reference: qr.paymentReference, status: 'PAID' });
  const validSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  assert.equal(
    verifyYemeniWalletWebhookSignature({
      provider: 'jawali',
      rawBody,
      signatureHeader: `sha256=${validSig}`,
      secret,
    }),
    true
  );
  assert.equal(
    verifyYemeniWalletWebhookSignature({
      provider: 'jawali',
      rawBody,
      signatureHeader: 'sha256=' + '0'.repeat(64),
      secret,
    }),
    false
  );
});

test('Module 5: Smart Yemen zoning and Offline Sync Queue deduplication + flush', async () => {
  const localZone = calculateSmartZonedDelivery({
    pickupGov: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGov: 'أمانة العاصمة',
    dropoffDistrict: 'السبعين',
  });
  assert.equal(localZone.isSameDistrict, true);
  assert.equal(localZone.estimatedMinutes, 25);

  const interGovZone = calculateSmartZonedDelivery({
    pickupGov: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGov: 'عدن',
    dropoffDistrict: 'كريتر',
  });
  assert.equal(interGovZone.isSameGovernorate, false);
  assert.ok(interGovZone.baseFee >= 3000);

  const storage = createMemoryStorage();
  enqueueOfflineAction(
    {
      type: 'DELIVERY_OTP_VERIFY',
      endpoint: '/api/orders/ord-1/status',
      method: 'PATCH',
      payload: { status: 'delivered', deliveryPin: '1234' },
      operationId: 'op-dedup-1',
    },
    storage
  );
  enqueueOfflineAction(
    {
      type: 'DELIVERY_OTP_VERIFY',
      endpoint: '/api/orders/ord-1/status',
      method: 'PATCH',
      payload: { status: 'delivered', deliveryPin: '1234' },
      operationId: 'op-dedup-1',
    },
    storage
  );
  assert.equal(readOfflineQueue(storage).length, 1);

  let calledCount = 0;
  const flushed = await flushOfflineActionQueue({
    storage,
    fetchImpl: async () => {
      calledCount += 1;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });
  assert.equal(calledCount, 1);
  assert.equal(flushed.flushedCount, 1);
  assert.equal(flushed.remainingCount, 0);
});

test('HTTP Integration: Dual OTP, COD 50k limit & Admin Remittance, Doorstep QR Webhook, 2x Reject Block, 24h Open-Box Dispute', async (t) => {
  const ctx = await startKanzModulesTestServer();
  const prevJawaliSecret = process.env.JAWALI_WEBHOOK_SECRET;
  const testWebhookSecret = 'jawali-test-hmac-secret-2026';
  process.env.JAWALI_WEBHOOK_SECRET = testWebhookSecret;

  t.after(async () => {
    if (prevJawaliSecret !== undefined) {
      process.env.JAWALI_WEBHOOK_SECRET = prevJawaliSecret;
    } else {
      delete process.env.JAWALI_WEBHOOK_SECRET;
    }
    await ctx.cleanup();
  });

  // Login Admin, Merchant, Driver, Customer
  const bootRes = await fetch(`${ctx.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'Abraheemz', password: 'KanzAdmin#2026!' }),
  });
  assert.equal(bootRes.status, 200);
  const { token: adminToken } = (await bootRes.json()) as { token: string };

  const merchUser = ctx.db.users.find((u) => u.id === 'usr-merchant-1')!;
  const drvUser = ctx.db.users.find((u) => u.id === 'usr-driver-1')!;
  const custUser = ctx.db.users.find((u) => u.id === 'usr-customer-1')!;

  const login = async (identifier: string, password: string) => {
    const r = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    assert.equal(r.status, 200);
    return ((await r.json()) as { token: string }).token;
  };

  const merchToken = await login(merchUser.phone, 'MerchMod#2026');
  const drvToken = await login(drvUser.phone, 'DriverMod#2026');
  const custToken = await login(custUser.phone, 'CustMod#2026');

  const store = ctx.db.stores[0];
  const product = ctx.db.products.find((p) => p.storeId === store.id)!;

  // Helper to place COD order
  const placeCodOrder = async (qty: number, highValueConfirmed?: boolean) => {
    return fetch(`${ctx.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        customerName: custUser.name,
        customerPhone: custUser.phone,
        storeId: store.id,
        dropoffGovernorate: store.governorate,
        dropoffDistrict: store.district,
        dropoffAddress: 'شارع حدة',
        items: [{ productId: product.id, title: product.title, qty, unitPrice: 12000 }],
        paymentMethod: 'cod',
        payFromWallet: false,
        highValueConfirmed,
      }),
    });
  };

  // 1. Place COD order #1 (12,000 YER + fee), advance to driver_assigned
  const o1Res = await placeCodOrder(1);
  assert.equal(o1Res.status, 201);
  const { order: ord1 } = (await o1Res.json()) as { order: PlatformOrder };
  const rawOrd1 = ctx.db.orders.find((o) => o.id === ord1.id)!;
  rawOrd1.status = 'awaiting_driver';

  const accept1 = await fetch(`${ctx.baseUrl}/api/orders/${ord1.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
    body: JSON.stringify({ status: 'driver_assigned' }),
  });
  assert.equal(accept1.status, 200);

  // Confirm Pickup with wrong pin fails -> valid pin succeeds
  const badPickup = await fetch(`${ctx.baseUrl}/api/orders/${ord1.id}/confirm-pickup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
    body: JSON.stringify({ pickupPin: '0000' }),
  });
  assert.equal(badPickup.status, 400);

  const okPickup = await fetch(`${ctx.baseUrl}/api/orders/${ord1.id}/confirm-pickup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
    body: JSON.stringify({ pickupPin: rawOrd1.pickupPin, lat: 15.351, lng: 44.202 }),
  });
  assert.equal(okPickup.status, 200);
  assert.equal(rawOrd1.status, 'in_transit');

  // 2. Doorstep Hybrid QR payment + signed HMAC webhook settles ord1 WITHOUT increasing driver cash custody
  const qrRes = await fetch(`${ctx.baseUrl}/api/orders/${ord1.id}/doorstep-qr-pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
    body: JSON.stringify({ provider: 'jawali' }),
  });
  assert.equal(qrRes.status, 200);
  const { qrPayload } = (await qrRes.json()) as { qrPayload: { paymentReference: string } };

  const whPayload = JSON.stringify({
    orderId: ord1.id,
    reference: qrPayload.paymentReference,
    status: 'PAID',
  });
  const whSig = crypto.createHmac('sha256', testWebhookSecret).update(whPayload).digest('hex');

  const whRes = await fetch(`${ctx.baseUrl}/api/payments/webhooks/jawali`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Jawali-Signature': `sha256=${whSig}`,
    },
    body: whPayload,
  });
  assert.equal(whRes.status, 200);
  const whJson = (await whRes.json()) as { driverCashCustody: number; ok: boolean };
  assert.equal(whJson.ok, true);
  assert.equal(whJson.driverCashCustody, 0);

  // 3. 24h Open-Box Dispute freezes delivered order
  const disputeRes = await fetch(`${ctx.baseUrl}/api/orders/${ord1.id}/open-box-dispute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
    body: JSON.stringify({ reason: 'تلف ظاهر بعد فتح الصندوق خلال 24 ساعة' }),
  });
  assert.equal(disputeRes.status, 200);
  assert.equal(rawOrd1.disputeStatus, 'open');

  // 4. COD Credit Limit (> 50,000 YER) blocks driver once cash custody hits ceiling & Admin verify-remittance clears it
  const drvWallet = ctx.db.driverWallets.find((w) => w.driverId === drvUser.id);
  assert.ok(drvWallet);
  drvWallet.currentCashCustody = 48000;
  drvWallet.status = 'ACTIVE';

  const o2Res = await placeCodOrder(2, true);
  assert.equal(o2Res.status, 201);
  const { order: ord2 } = (await o2Res.json()) as { order: PlatformOrder };
  const rawOrd2 = ctx.db.orders.find((o) => o.id === ord2.id)!;
  rawOrd2.status = 'awaiting_driver';

  const blockedAccept = await fetch(`${ctx.baseUrl}/api/orders/${ord2.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
    body: JSON.stringify({ status: 'driver_assigned' }),
  });
  assert.equal(blockedAccept.status, 400);

  const clearRemit = await fetch(`${ctx.baseUrl}/api/admin/driver-wallets/${drvUser.id}/verify-remittance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ remittedAmount: 48000 }),
  });
  assert.equal(clearRemit.status, 200);
  const { driverWallet: clearedWallet } = (await clearRemit.json()) as { driverWallet: DriverWallet };
  assert.equal(clearedWallet.currentCashCustody, 0);
  assert.equal(clearedWallet.status, 'ACTIVE');

  // Now driver can accept ord2, pick up, and deliver with deliveryPin
  const okAccept2 = await fetch(`${ctx.baseUrl}/api/orders/${ord2.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
    body: JSON.stringify({ status: 'driver_assigned' }),
  });
  assert.equal(okAccept2.status, 200);
  assert.equal(
    (
      await fetch(`${ctx.baseUrl}/api/orders/${ord2.id}/confirm-pickup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
        body: JSON.stringify({ pickupPin: rawOrd2.pickupPin }),
      })
    ).status,
    200
  );

  // Delivery with wrong PIN fails for COD, valid PIN succeeds
  const badDeliver = await fetch(`${ctx.baseUrl}/api/orders/${ord2.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
    body: JSON.stringify({ status: 'delivered', deliveryPin: '9999' }),
  });
  assert.equal(badDeliver.status, 400);

  const okDeliver = await fetch(`${ctx.baseUrl}/api/orders/${ord2.id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
    body: JSON.stringify({ status: 'delivered', deliveryPin: rawOrd2.deliveryPin }),
  });
  assert.equal(okDeliver.status, 200);
  assert.ok(drvWallet.currentCashCustody > 0);

  // 5. Reject COD twice -> blocks customer from subsequent COD orders
  for (let i = 0; i < 2; i += 1) {
    const oRejRes = await placeCodOrder(1);
    assert.equal(oRejRes.status, 201);
    const { order: oRej } = (await oRejRes.json()) as { order: PlatformOrder };
    const rejRes = await fetch(`${ctx.baseUrl}/api/orders/${oRej.id}/reject-cod`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({}),
    });
    assert.equal(rejRes.status, 200);
  }

  const codBlockedOrder = await placeCodOrder(1);
  assert.equal(codBlockedOrder.status, 403);
  assert.ok(merchToken.length > 0);
});

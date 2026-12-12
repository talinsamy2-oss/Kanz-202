import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_ORDERS } from '../data/seedData';
import {
  buildOrderRouteCoordinates,
  computeLiveDriverProgressAndRemainingKm,
  estimateDeliveryEtaMinutes,
  getInterpolatedDriverPosition,
} from './accountingEngine';
import {
  clearSavedLogin,
  isValidGeoCoordinate,
  loadSavedLogin,
  saveSavedLogin,
  type StorageLike,
} from './authPersistence';
import {
  buildAdminWhatsappReplyUrl,
  buildWhatsappChallengeUrl,
} from './commissionEngine';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

test('saved login persistence stores only non-secret identifier when rememberMe is enabled and purges legacy keys', () => {
  const storage = createMemoryStorage();
  storage.setItem(
    'wasla_saved_login_v1',
    JSON.stringify({ identifier: 'legacy', password: 'leaked', rememberMe: true })
  );
  assert.equal(loadSavedLogin(storage), null);
  assert.equal(storage.getItem('wasla_saved_login_v1'), null);

  // When rememberMe is false, nothing is persisted
  const skipped = saveSavedLogin(
    { identifier: '773221100', rememberMe: false },
    storage
  );
  assert.equal(skipped, null);
  assert.equal(loadSavedLogin(storage), null);

  // Save with rememberMe true -> stores identifier only
  const saved = saveSavedLogin(
    { identifier: '773221100', rememberMe: true },
    storage
  );
  assert.ok(saved);
  assert.equal(saved.identifier, '773221100');
  assert.equal(saved.rememberMe, true);
  assert.equal('password' in saved, false);

  const loaded = loadSavedLogin(storage);
  assert.ok(loaded);
  assert.equal(loaded.identifier, '773221100');

  // Clear wipes all saved login info
  clearSavedLogin(storage);
  assert.equal(loadSavedLogin(storage), null);
});

test('live GPS route progress and remaining distance calculate accurately when driver coordinates update', () => {
  const coords = buildOrderRouteCoordinates({
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'التحرير',
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'السبعين',
    dropoffLat: 15.32,
    dropoffLng: 44.21,
  });
  assert.equal(coords.dropoffSource, 'gps');
  assert.equal(coords.dropoffLat, 15.32);

  // Driver midway toward dropoff
  const midLat = (coords.pickupLat + coords.dropoffLat) / 2;
  const midLng = (coords.pickupLng + coords.dropoffLng) / 2;
  const metrics = computeLiveDriverProgressAndRemainingKm({
    pickupLat: coords.pickupLat,
    pickupLng: coords.pickupLng,
    dropoffLat: coords.dropoffLat,
    dropoffLng: coords.dropoffLng,
    driverLat: midLat,
    driverLng: midLng,
  });
  assert.equal(metrics.isLiveGps, true);
  assert.ok(metrics.progressPercent >= 45 && metrics.progressPercent <= 55);

  const pos = getInterpolatedDriverPosition({
    ...coords,
    driverLat: midLat,
    driverLng: midLng,
  });
  assert.equal(pos.isLiveGps, true);
  assert.equal(pos.lat, midLat);

  const order = structuredClone(INITIAL_ORDERS[0]);
  order.coordinates = {
    ...order.coordinates,
    driverLat: order.coordinates.dropoffLat - 0.005,
    driverLng: order.coordinates.dropoffLng - 0.005,
  };
  const liveEta = estimateDeliveryEtaMinutes({ order });
  assert.ok(liveEta >= 2 && liveEta <= 20);
});

test('isValidGeoCoordinate rejects invalid or zeroed coordinates', () => {
  assert.equal(isValidGeoCoordinate(15.3694, 44.191), true);
  assert.equal(isValidGeoCoordinate(0, 0), false);
  assert.equal(isValidGeoCoordinate(95, 44), false);
  assert.equal(isValidGeoCoordinate('15.3', 44.1), false);
});

test('WhatsApp challenge URL and admin reply URL omit OTP codes and address user phone cleanly', () => {
  const challengeUrl = buildWhatsappChallengeUrl({
    supportNumber: '967770000001',
    userPhone: '771234567',
    userName: 'سالم الحميري',
    roleLabel: 'عميل',
    challengeId: 'WA-4821',
    purpose: 'register',
  });
  assert.ok(challengeUrl.startsWith('https://wa.me/967770000001?text='));
  const decodedChallenge = decodeURIComponent(challengeUrl);
  assert.ok(decodedChallenge.includes('WA-4821'));

  const replyUrl = buildAdminWhatsappReplyUrl({
    userPhone: '771234567',
    userName: 'سالم الحميري',
    challengeId: 'WA-4821',
    purpose: 'register',
  });
  assert.ok(replyUrl.startsWith('https://wa.me/967771234567?text='));
  const decodedReply = decodeURIComponent(replyUrl);
  assert.ok(decodedReply.includes('WA-4821'));
});

test('4-party payment guarantee cycle protects customer, merchant, driver, and platform through delivery PIN and dispute mediation', async () => {
  const { INITIAL_ORDERS, INITIAL_STORES, INITIAL_USERS } = await import(
    '../data/seedData'
  );
  const {
    computeFourPartyEscrowState,
    confirmDeliveryWithEscrowRelease,
    openOrderDispute,
    resolveOrderDispute,
    verifyIncomingEscrowPayment,
  } = await import('./accountingEngine');

  const users = structuredClone(INITIAL_USERS);
  const stores = structuredClone(INITIAL_STORES);
  const customer = users.find((u) => u.id === 'usr-customer-1')!;
  const merchant = users.find((u) => u.id === 'usr-merchant-1')!;
  const driver = users.find((u) => u.id === 'usr-driver-1')!;
  const admin = users.find((u) => u.id === 'usr-admin-1')!;

  // 1) External transfer order starts unverified
  const order = structuredClone(INITIAL_ORDERS[0]);
  order.id = 'ord-escrow-test-1';
  order.trackingCode = 'WAS-9001';
  order.status = 'pending_review';
  order.settlementStatus = 'pending';
  order.escrowStage = 'awaiting_payment_verification';
  order.paymentVerificationStatus = 'pending_transfer_check';
  order.deliveryPin = '4321';
  order.pickupPin = '1234';
  order.disputeStatus = 'none';
  order.paidFromWallet = false;

  const financials = order.financials;

  // Math invariant holds
  const preVerifyState = computeFourPartyEscrowState(order);
  assert.equal(preVerifyState.mathInvariantValid, true);
  assert.equal(preVerifyState.stage, 'awaiting_payment_verification');

  // Trying to deliver before finance verifies external transfer is blocked
  const blockedBeforeVerify = confirmDeliveryWithEscrowRelease({
    order,
    users,
    stores,
    deliveryPinInput: '4321',
    actorRole: 'driver',
  });
  assert.equal(blockedBeforeVerify.ok, false);

  // Finance verifies incoming transfer -> order becomes held_in_escrow & awaiting_driver
  const txs: import('../types/platform').WalletTransaction[] = [
    {
      id: 'tx-ext-1',
      orderId: order.id,
      txType: 'customer_payment',
      walletProvider: 'jaib',
      amount: financials.totalCustomerPayable,
      fromUser: customer.name,
      toUser: 'حساب ضمان وصلة اليمن',
      referenceCode: 'JB-TEST-77',
      status: 'pending',
      createdAt: new Date().toISOString(),
    },
  ];

  const verifiedRes = verifyIncomingEscrowPayment({
    order,
    transactions: txs,
    approved: true,
    verifiedByName: admin.name,
  });
  assert.equal(verifiedRes.ok, true);
  assert.equal(order.paymentVerificationStatus, 'verified_transfer');
  assert.equal(order.escrowStage, 'held_in_escrow');
  assert.equal(order.status, 'awaiting_driver');

  // Advance to in_transit
  order.status = 'in_transit';

  // Wrong PIN fails without crediting anyone
  const merchStart = merchant.walletBalance;
  const drvStart = driver.walletBalance;
  const admStart = admin.walletBalance;
  const wrongPinRes = confirmDeliveryWithEscrowRelease({
    order,
    users,
    stores,
    deliveryPinInput: '0000',
    actorRole: 'driver',
  });
  assert.equal(wrongPinRes.ok, false);
  assert.equal(merchant.walletBalance, merchStart);

  // Driver marks delivered without PIN -> waits for customer confirmation (Escrow stays locked!)
  const noPinRes = confirmDeliveryWithEscrowRelease({
    order,
    users,
    stores,
    actorRole: 'driver',
  });
  assert.equal(noPinRes.ok, true);
  assert.equal(noPinRes.released, false);
  assert.equal(noPinRes.awaitingCustomerConfirm, true);
  assert.equal(order.status, 'delivered');
  assert.equal(order.escrowStage, 'held_in_escrow');
  assert.equal(merchant.walletBalance, merchStart);

  // Customer confirms receipt -> releases exact 4-party shares without loss or gain
  const releaseRes = confirmDeliveryWithEscrowRelease({
    order,
    users,
    stores,
    customerConfirmed: true,
    actorRole: 'customer',
  });
  assert.equal(releaseRes.ok, true);
  assert.equal(releaseRes.released, true);
  assert.equal(order.settlementStatus, 'transferred');
  assert.equal(order.escrowStage, 'released_to_all');

  const merchDelta = merchant.walletBalance - merchStart;
  const drvDelta = driver.walletBalance - drvStart;
  const admDelta = admin.walletBalance - admStart;
  assert.equal(merchDelta, financials.merchantNetPayout);
  assert.equal(drvDelta, financials.driverNetEarnings);
  assert.equal(admDelta, financials.totalPlatformRevenue);
  assert.equal(merchDelta + drvDelta + admDelta, financials.totalCustomerPayable);

  // 2) Test dispute opening & fair refund resolution
  const disputedOrder = structuredClone(INITIAL_ORDERS[0]);
  disputedOrder.id = 'ord-escrow-test-2';
  disputedOrder.trackingCode = 'WAS-9002';
  disputedOrder.status = 'in_transit';
  disputedOrder.settlementStatus = 'pending';
  disputedOrder.escrowStage = 'held_in_escrow';
  disputedOrder.paymentVerificationStatus = 'verified_wallet';
  disputedOrder.deliveryPin = '4321';
  disputedOrder.disputeStatus = 'none';

  const openRes = openOrderDispute({
    order: disputedOrder,
    reason: 'المنتج تالف',
    openedByName: customer.name,
  });
  assert.equal(openRes.ok, true);
  assert.equal(disputedOrder.disputeStatus, 'open');
  assert.equal(disputedOrder.escrowStage, 'disputed');

  const blockedDuringDispute = confirmDeliveryWithEscrowRelease({
    order: disputedOrder,
    users,
    stores,
    deliveryPinInput: '4321',
    actorRole: 'driver',
  });
  assert.equal(blockedDuringDispute.ok, false);

  const custBeforeRefund = customer.walletBalance;
  const resolvedRefund = resolveOrderDispute({
    order: disputedOrder,
    users,
    stores,
    resolution: 'refund_customer',
    actorName: admin.name,
    note: 'تمت الموافقة على إرجاع المبلغ بالكامل للعميل',
  });
  assert.equal(resolvedRefund.ok, true);
  assert.equal(disputedOrder.status, 'cancelled');
  assert.equal(disputedOrder.escrowStage, 'refunded');
  assert.equal(
    customer.walletBalance,
    custBeforeRefund + disputedOrder.financials.totalCustomerPayable
  );
});


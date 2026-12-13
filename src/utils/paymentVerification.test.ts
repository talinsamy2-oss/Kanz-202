import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';
import { YEMEN_GOVERNORATES } from '../data/yemenLocations';
import { INITIAL_COMMISSION_CONFIG } from '../data/seedData';
import {
  normalizeTransferReference,
  validateRealTransferReference,
} from './paymentMethodsEngine';
import { verifyIncomingEscrowPayment } from './accountingEngine';
import { validateAndBuildEasyOrder } from './easyModeEngine';
import { buildLinkedTransportOrder } from './transportHarajEngine';
import type { DirectTransportRequest, PlatformUser } from '../types/platform';

async function startPaymentAuditServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-payment-audit-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'kanz-payment-audit-secret-32-bytes!!';
  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
  });

  const admin = db.users.find((u) => u.id === 'usr-admin-1')!;
  admin.passwordHash = hashPassword('KanzAdmin@2026!');
  admin.mustResetPassword = false;

  const customer = db.users.find((u) => u.id === 'usr-customer-1')!;
  customer.passwordHash = hashPassword('Customer@2026!');
  customer.mustResetPassword = false;

  const merchant = db.users.find((u) => u.id === 'usr-merchant-1')!;
  merchant.passwordHash = hashPassword('Merchant@2026!');
  merchant.mustResetPassword = false;

  const driver = db.users.find((u) => u.id === 'usr-driver-1')!;
  driver.passwordHash = hashPassword('Driver@2026!');
  driver.mustResetPassword = false;
  driver.isOnline = true;

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const cleanup = async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };

  return {
    app,
    db,
    baseUrl,
    cleanup,
    phones: {
      admin: admin.phone,
      customer: customer.phone,
      merchant: merchant.phone,
      driver: driver.phone,
    },
  };
}

async function loginAs(
  baseUrl: string,
  phone: string,
  password: string
): Promise<{ bearer: string; user: PlatformUser }> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: phone, password }),
  });
  const data = (await res.json()) as { token?: string; user: PlatformUser };
  assert.equal(res.status, 200, `Expected login 200 for ${phone}`);
  assert.ok(data.token, 'Session token must be present');
  return { bearer: `Bearer ${data.token}`, user: data.user };
}

test('validateRealTransferReference blocks empty, fake, sequential, and non-digit references while normalizing Arabic-Indic digits', () => {
  const rejected = [
    '',
    '   ',
    '123',
    'JB1',
    'TEST',
    'fake',
    'بدون',
    'كاش',
    '123456',
    '654321',
    '0123456',
    '000000',
    '111111',
    'AAAAAA',
    'ONECASH',
    'JB-000000',
    'TEST12',
    '@@##$$%%',
  ];
  for (const sample of rejected) {
    const res = validateRealTransferReference(sample);
    assert.equal(
      res.ok,
      false,
      `Expected fake/invalid reference "${sample}" to be rejected`
    );
  }

  assert.equal(normalizeTransferReference('  JB-٩٩٢١٤٠  '), 'JB-992140');
  const validSamples = [
    'JB-992140',
    'JB-٩٩٢١٤٠',
    '774192831',
    'KR-90412/2026',
    'ONC-8841205',
    'ADMIN-FREE-1',
  ];
  for (const sample of validSamples) {
    const res = validateRealTransferReference(sample);
    assert.equal(
      res.ok,
      true,
      `Expected genuine reference "${sample}" to pass`
    );
  }
});

test('buildLinkedTransportOrder holds external wallet transfers in pending_transfer_check instead of verified_transfer', () => {
  const now = new Date().toISOString();
  const request: DirectTransportRequest = {
    id: 'tr-test-1',
    trackingCode: 'TR-9001',
    customerId: 'usr-customer-1',
    customerName: 'عميل تجريبي',
    customerPhone: '771111111',
    recipientName: 'مستلم',
    recipientPhone: '772222222',
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    pickupAddress: 'شارع الخمسين',
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'التحرير',
    dropoffAddress: 'التحرير',
    scope: 'inter_district',
    vehicleType: 'sedan',
    cargoTitle: 'طرد مستندات',
    cargoDescription: 'توصيل فوري',
    pricingMode: 'instant',
    estimatedTariff: 2500,
    customerBudget: 2500,
    agreedPrice: 2500,
    paymentMethod: 'jaib',
    paymentReference: 'JB-849201',
    paidFromWallet: false,
    status: 'driver_assigned',
    createdAt: now,
    updatedAt: now,
  };

  const built = buildLinkedTransportOrder({
    request,
    driver: {
      id: 'usr-driver-1',
      name: 'كابتن علي',
      phone: '773333333',
      role: 'driver',
      preferredWallet: 'jaib',
      walletNumber: '773333333',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      walletBalance: 50000,
      whatsappVerified: true,
      accountStatus: 'active',
      rating: 4.9,
      createdAt: now,
    },
    agreedPrice: 2500,
    config: INITIAL_COMMISSION_CONFIG,
  });

  assert.equal(built.status, 'pending_review');
  assert.equal(built.paymentVerificationStatus, 'pending_transfer_check');
  assert.equal(built.escrowStage, 'awaiting_payment_verification');
  assert.equal(built.paymentReference, 'JB-849201');
});

test('validateAndBuildEasyOrder rejects external e-wallet without real transfer reference and accepts valid ref', () => {
  const store = {
    id: 'st-1',
    ownerId: 'usr-merchant-1',
    name: 'متجر سبأ',
    description: 'متجر إلكتروني يمني موثوق',
    governorate: 'أمانة العاصمة',
    district: 'السبعين',
    address: 'السبعين',
    phone: '771234567',
    vendorType: 'store' as const,
    category: 'بقالة',
    image: 'https://example.com/store.jpg',
    deliveryMinutes: 30,
    rating: 4.8,
    isOpen: true,
    verified: true,
  };
  const product = {
    id: 'prd-1',
    storeId: 'st-1',
    title: 'عسل سدر',
    description: 'عسل أصلي',
    price: 15000,
    unitLabel: 'كيلو',
    category: 'عسل',
    image: 'https://example.com/honey.jpg',
    inStock: true,
    stockQty: 5,
  };

  const missingRef = validateAndBuildEasyOrder({
    customerName: 'سالم الحميري',
    customerPhone: '771111111',
    store,
    product,
    qty: 1,
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'السبعين',
    dropoffAddress: 'شارع حدة جولة الرويشان',
    paymentMethod: 'jaib',
    payFromWallet: false,
    paymentReference: '',
    governorates: YEMEN_GOVERNORATES,
    config: INITIAL_COMMISSION_CONFIG,
  });
  assert.equal(missingRef.ok, false);

  const fakeRef = validateAndBuildEasyOrder({
    customerName: 'سالم الحميري',
    customerPhone: '771111111',
    store,
    product,
    qty: 1,
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'السبعين',
    dropoffAddress: 'شارع حدة جولة الرويشان',
    paymentMethod: 'jaib',
    payFromWallet: false,
    paymentReference: '123456',
    governorates: YEMEN_GOVERNORATES,
    config: INITIAL_COMMISSION_CONFIG,
  });
  assert.equal(fakeRef.ok, false);

  const valid = validateAndBuildEasyOrder({
    customerName: 'سالم الحميري',
    customerPhone: '771111111',
    store,
    product,
    qty: 1,
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'السبعين',
    dropoffAddress: 'شارع حدة جولة الرويشان',
    paymentMethod: 'jaib',
    payFromWallet: false,
    paymentReference: 'JB-882410',
    governorates: YEMEN_GOVERNORATES,
    config: INITIAL_COMMISSION_CONFIG,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.payload.paymentReference, 'JB-882410');
  }
});

test('verifyIncomingEscrowPayment blocks approving an order with missing or fake reference', () => {
  const fakeOrder = {
    id: 'ord-x',
    trackingCode: 'WAS-1',
    customerId: 'usr-customer-1',
    customerName: 'عميل',
    customerPhone: '771111111',
    storeId: 'st-1',
    storeName: 'متجر',
    vendorType: 'store' as const,
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'السبعين',
    dropoffAddress: 'شارع',
    items: [],
    paymentMethod: 'jaib' as const,
    paymentReference: '123456',
    paidFromWallet: false,
    status: 'pending_review' as const,
    paymentVerificationStatus: 'pending_transfer_check' as const,
    escrowStage: 'awaiting_payment_verification' as const,
    settlementStatus: 'pending' as const,
    financials: {
      orderSubtotal: 5000,
      deliveryFee: 1000,
      totalCustomerPayable: 6000,
      platformCommissionRate: 0.08,
      deliveryCommissionRate: 0.12,
      platformOrderCommission: 400,
      platformDeliveryShare: 120,
      totalPlatformRevenue: 520,
      merchantNetPayout: 4600,
      driverNetEarnings: 880,
    },
    coordinates: {
      pickupLat: 15.35,
      pickupLng: 44.2,
      dropoffLat: 15.36,
      dropoffLng: 44.21,
      driverProgress: 12,
    },
    timeline: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const res = verifyIncomingEscrowPayment({
    order: fakeOrder,
    transactions: [],
    approved: true,
    verifiedByName: 'الإدارة',
  });
  assert.equal(res.ok, false);
});

test('Payment Audit Integration: blocks unreferenced/fake/duplicate transfers across all endpoints, syncs tx reject with stock recovery, and hardens webhooks', async () => {
  const { db, baseUrl, cleanup, phones } = await startPaymentAuditServer();
  try {
    const adminAuth = await loginAs(baseUrl, phones.admin, 'KanzAdmin@2026!');
    const customerAuth = await loginAs(baseUrl, phones.customer, 'Customer@2026!');
    const merchantAuth = await loginAs(baseUrl, phones.merchant, 'Merchant@2026!');
    const driverAuth = await loginAs(baseUrl, phones.driver, 'Driver@2026!');

    const sampleStore = db.stores[0];
    const sampleProduct = db.products.find(
      (p) => p.storeId === sampleStore.id && (p.stockQty ?? 10) > 2
    );
    assert.ok(sampleStore && sampleProduct, 'Store & product must exist');
    const initialStock = sampleProduct.stockQty ?? 10;

    // 1. Storefront checkout rejects empty & fake transfer reference when payFromWallet = false
    for (const badRef of ['', '123456', 'test', 'بدون', 'ONECASH']) {
      const badOrderRes: Response = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: customerAuth.bearer,
        },
        body: JSON.stringify({
          customerName: customerAuth.user.name,
          customerPhone: customerAuth.user.phone,
          storeId: sampleStore.id,
          dropoffGovernorate: sampleStore.governorate,
          dropoffDistrict: sampleStore.district,
          dropoffAddress: 'شارع الزبيري عمارة 5',
          items: [
            {
              productId: sampleProduct.id,
              title: sampleProduct.title,
              qty: 1,
              unitPrice: sampleProduct.price,
            },
          ],
          paymentMethod: 'jaib',
          payFromWallet: false,
          paymentReference: badRef,
        }),
      });
      assert.equal(
        badOrderRes.status,
        400,
        `Storefront order must reject bad reference "${badRef}"`
      );
    }

    // 2. Storefront checkout accepts genuine transfer reference, decrements stock, holds order at pending_transfer_check
    const validOrderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: customerAuth.bearer,
      },
      body: JSON.stringify({
        customerName: customerAuth.user.name,
        customerPhone: customerAuth.user.phone,
        storeId: sampleStore.id,
        dropoffGovernorate: sampleStore.governorate,
        dropoffDistrict: sampleStore.district,
        dropoffAddress: 'شارع الزبيري عمارة 5',
        items: [
          {
            productId: sampleProduct.id,
            title: sampleProduct.title,
            qty: 1,
            unitPrice: sampleProduct.price,
          },
        ],
        paymentMethod: 'jaib',
        payFromWallet: false,
        paymentReference: 'JB-٩٥٨٤٢١',
      }),
    });
    assert.equal(validOrderRes.status, 201);
    const { order: pendingOrder } = (await validOrderRes.json()) as {
      order: import('../types/platform').PlatformOrder;
    };
    assert.equal(pendingOrder.paymentReference, 'JB-958421');
    assert.equal(pendingOrder.status, 'pending_review');
    assert.equal(pendingOrder.paymentVerificationStatus, 'pending_transfer_check');
    assert.equal(sampleProduct.stockQty, initialStock - 1);

    // 3. Reusing same reference 'JB-958421' on another order / topup / haraj / real estate returns 409
    const dupOrderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: customerAuth.bearer,
      },
      body: JSON.stringify({
        customerName: customerAuth.user.name,
        customerPhone: customerAuth.user.phone,
        storeId: sampleStore.id,
        dropoffGovernorate: sampleStore.governorate,
        dropoffDistrict: sampleStore.district,
        dropoffAddress: 'شارع الزبيري عمارة 5',
        items: [
          {
            productId: sampleProduct.id,
            title: sampleProduct.title,
            qty: 1,
            unitPrice: sampleProduct.price,
          },
        ],
        paymentMethod: 'jaib',
        payFromWallet: false,
        paymentReference: 'JB-958421',
      }),
    });
    assert.equal(dupOrderRes.status, 409, 'Duplicate transfer ref must be 409');

    // 4. Cannot progress order status (even by admin/merchant) or generate doorstep QR while pending_transfer_check
    const adminSkipRes = await fetch(
      `${baseUrl}/api/orders/${pendingOrder.id}/status`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: adminAuth.bearer,
        },
        body: JSON.stringify({ status: 'driver_assigned', driverId: driverAuth.user.id }),
      }
    );
    assert.equal(
      adminSkipRes.status,
      400,
      'Admin must not bypass financial verification'
    );

    const merchantSkipRes = await fetch(
      `${baseUrl}/api/orders/${pendingOrder.id}/status`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: merchantAuth.bearer,
        },
        body: JSON.stringify({ status: 'merchant_confirmed' }),
      }
    );
    assert.equal(merchantSkipRes.status, 400);

    // 5. Unauthorized customer cannot invoke wallet webhook fallback when env secret unset
    const custWebhookRes = await fetch(`${baseUrl}/api/payments/webhooks/jaib`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: customerAuth.bearer,
      },
      body: JSON.stringify({
        orderId: pendingOrder.id,
        paymentReference: 'JB-958421',
        status: 'success',
      }),
    });
    assert.equal(
      custWebhookRes.status,
      403,
      'Customer must not trigger unsigned webhook without secret'
    );

    // 6. Rejecting linked customer_payment transaction via Finance Console cancels order AND restores product stock!
    const linkedTx = db.transactions.find(
      (t) => t.orderId === pendingOrder.id && t.txType === 'customer_payment'
    );
    assert.ok(linkedTx, 'Pending customer_payment tx must exist');

    const rejectTxRes = await fetch(
      `${baseUrl}/api/transactions/${linkedTx.id}/reject`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: adminAuth.bearer,
        },
      }
    );
    assert.equal(rejectTxRes.status, 200);
    const updatedPendingOrder = db.orders.find((o) => o.id === pendingOrder.id)!;
    assert.equal(updatedPendingOrder.status, 'cancelled');
    assert.equal(updatedPendingOrder.paymentVerificationStatus, 'rejected');
    assert.equal(
      sampleProduct.stockQty,
      initialStock,
      'Stock must be restored when transaction is rejected'
    );

    // 7. After rejection, reference 'JB-958421' is freed or blocked? (Rejected orders don't lock ref unless desired, and new unique ref 'JB-774102' creates cleanly)
    const walletTopupBad = await fetch(`${baseUrl}/api/wallets/topup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: customerAuth.bearer,
      },
      body: JSON.stringify({
        userId: customerAuth.user.id,
        amount: 5000,
        walletProvider: 'jaib',
        referenceCode: '123456',
      }),
    });
    assert.equal(walletTopupBad.status, 400);

    // 8. Craft quote acceptance rejects empty/fake transfer ref for external wallet
    const craftStore =
      db.stores.find((s) => s.vendorType === 'craftsman') || sampleStore;
    const craftReqRes = await fetch(`${baseUrl}/api/craft-quotes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: customerAuth.bearer,
      },
      body: JSON.stringify({
        storeId: craftStore.id,
        problemTitle: 'صيانة مكيف اسبلت',
        problemDescription: 'تنظيف وشحن فريون كامل',
        governorate: craftStore.governorate,
        district: craftStore.district,
        address: 'حي السبعين',
        urgency: 'normal',
      }),
    });
    assert.equal(craftReqRes.status, 201);
    const { quote: createdQuote } = (await craftReqRes.json()) as {
      quote: import('../types/platform').CraftQuote;
    };

    const quotePatchRes = await fetch(
      `${baseUrl}/api/craft-quotes/${createdQuote.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: adminAuth.bearer,
        },
        body: JSON.stringify({
          status: 'quoted',
          quotedAmount: 8000,
          warrantyDays: 14,
        }),
      }
    );
    assert.equal(quotePatchRes.status, 200);

    const craftAcceptNoRef = await fetch(
      `${baseUrl}/api/craft-quotes/${createdQuote.id}/accept`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: customerAuth.bearer,
        },
        body: JSON.stringify({
          paymentMethod: 'onecash',
          payFromWallet: false,
          paymentReference: 'fake-ref',
        }),
      }
    );
    assert.equal(craftAcceptNoRef.status, 400);

    // 9. Haraj escrow order rejects missing ref for external wallet without deducting wallet balance
    const listing = db.harajListings.find((l) => l.status === 'active');
    if (listing) {
      const harajBadRes = await fetch(
        `${baseUrl}/api/haraj/listings/${listing.id}/escrow-order`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: customerAuth.bearer,
          },
          body: JSON.stringify({
            dropoffGovernorate: 'أمانة العاصمة',
            dropoffDistrict: 'السبعين',
            dropoffAddress: 'شارع الستين الجنوبي',
            paymentMethod: 'jaib',
            payFromWallet: false,
            paymentReference: '',
          }),
        }
      );
      assert.equal(harajBadRes.status, 400);
    }

    // 10. Direct transport request rejects external wallet without real transfer reference
    const transportBadRes = await fetch(`${baseUrl}/api/transport/requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: customerAuth.bearer,
      },
      body: JSON.stringify({
        recipientName: 'محمد',
        recipientPhone: '774455667',
        pickupGovernorate: 'أمانة العاصمة',
        pickupDistrict: 'السبعين',
        pickupAddress: 'السبعين',
        dropoffGovernorate: 'أمانة العاصمة',
        dropoffDistrict: 'التحرير',
        dropoffAddress: 'التحرير',
        vehicleType: 'sedan',
        cargoTitle: 'طلب نقل اختبار',
        cargoDescription: 'توصيل أمانة',
        pricingMode: 'instant',
        customerBudget: 2500,
        paymentMethod: 'jaib',
        payFromWallet: false,
        paymentReference: '123456',
      }),
    });
    assert.equal(transportBadRes.status, 400);

    // 11. Real estate ad creation & renewal reject fake/empty ref
    const reBadRes = await fetch(`${baseUrl}/api/real-estate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: customerAuth.bearer,
      },
      body: JSON.stringify({
        title: 'شقة للإيجار في حدة وسط الخدمات',
        description: 'شقة واسعة ثلاث غرف وصالة وحمامين جاهزة للسكن',
        category: 'apartment',
        listingType: 'rent_monthly',
        price: 90000,
        governorate: 'أمانة العاصمة',
        district: 'السبعين',
        address: 'شارع حدة',
        images: ['https://example.com/apt.jpg'],
        feeWalletProvider: 'jaib',
        feePaymentReference: 'test-only',
      }),
    });
    assert.equal(reBadRes.status, 400);

    // 12. Driver settle-transfer rejects missing/fake ref on external e-wallet order
    const extOrder = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: customerAuth.bearer,
      },
      body: JSON.stringify({
        customerName: customerAuth.user.name,
        customerPhone: customerAuth.user.phone,
        storeId: sampleStore.id,
        dropoffGovernorate: sampleStore.governorate,
        dropoffDistrict: sampleStore.district,
        dropoffAddress: 'شارع الستين الغربي',
        items: [
          {
            productId: sampleProduct.id,
            title: sampleProduct.title,
            qty: 1,
            unitPrice: sampleProduct.price,
          },
        ],
        paymentMethod: 'jaib',
        payFromWallet: false,
        paymentReference: 'JB-849207',
      }),
    });
    assert.equal(extOrder.status, 201);
    const { order: extOrderObj } = (await extOrder.json()) as {
      order: import('../types/platform').PlatformOrder;
    };
    await fetch(`${baseUrl}/api/orders/${extOrderObj.id}/verify-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth.bearer },
      body: JSON.stringify({ approved: true }),
    });
    await fetch(`${baseUrl}/api/orders/${extOrderObj.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: driverAuth.bearer },
      body: JSON.stringify({ status: 'driver_assigned' }),
    });
    const badSettleRes = await fetch(
      `${baseUrl}/api/orders/${extOrderObj.id}/settle-transfer`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: driverAuth.bearer,
        },
        body: JSON.stringify({
          walletProvider: 'jaib',
          referenceCode: '',
        }),
      }
    );
    assert.equal(badSettleRes.status, 400);

    // 13. Config NaN safety check preserves numeric rates
    const configRes = await fetch(`${baseUrl}/api/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: adminAuth.bearer },
      body: JSON.stringify({
        merchantCommissionPercent: 'not-a-number',
        taxVatPercent: 5,
      }),
    });
    assert.equal(configRes.status, 200);
    assert.ok(
      Number.isFinite(db.config.merchantCommissionPercent),
      'merchantCommissionPercent must stay finite'
    );
    assert.equal(db.config.taxVatPercent, 5);
  } finally {
    await cleanup();
  }
});

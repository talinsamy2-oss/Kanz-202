import test from 'node:test';
import assert from 'node:assert/strict';
import { YEMEN_GOVERNORATES } from '../data/yemenLocations';
import type {
  CommissionConfig,
  DirectTransportRequest,
  HarajListing,
  PlatformUser,
} from '../types/platform';
import {
  buildHarajShippingDraft,
  buildLinkedTransportOrder,
  calculateDirectTransportEstimate,
  calculateHarajEscrowFinancials,
  computeDirectTransportFinancials,
  resolveTransportScope,
  validateDirectTransportPayload,
  validateHarajListingPayload,
} from './transportHarajEngine';
import {
  settleOrderOnDelivery,
} from './accountingEngine';
import { getVisibleOrdersForUser } from './permissions';

const SAMPLE_CONFIG: CommissionConfig = {
  merchantCommissionPercent: 5,
  craftsmanCommissionPercent: 5,
  driverDeliveryCommissionPercent: 10,
  directTransportCommissionPercent: 12,
  harajEscrowCommissionPercent: 3,
  transportVehicleMultipliers: {
    motorcycle: 1,
    sedan: 1.5,
    taxi: 1.6,
    suv: 2.2,
    van: 2.5,
    bus: 3.2,
    luxury: 3.8,
    pickup: 2.8,
    truck: 4.5,
  },
  interDistrictSurcharge: 500,
  interGovernorateSurcharge: 1500,
  requireWhatsappOtp: true,
  escrowAutoHold: true,
  supportWhatsappNumber: '967770000001',
};

test('resolveTransportScope distinguishes same_district, inter_district, and inter_governorate', () => {
  assert.equal(
    resolveTransportScope('أمانة العاصمة', 'السبعين', 'أمانة العاصمة', 'السبعين'),
    'same_district'
  );
  assert.equal(
    resolveTransportScope('أمانة العاصمة', 'السبعين', 'أمانة العاصمة', 'التحرير'),
    'inter_district'
  );
  assert.equal(
    resolveTransportScope('أمانة العاصمة', 'السبعين', 'عدن', 'المنصورة'),
    'inter_governorate'
  );
});

test('calculateDirectTransportEstimate scales cleanly across vehicle types & maintains split invariant', () => {
  const moto = calculateDirectTransportEstimate({
    baseGovernorateFee: 1000,
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'عدن',
    dropoffDistrict: 'المنصورة',
    vehicleType: 'motorcycle',
    config: SAMPLE_CONFIG,
  });
  const pickup = calculateDirectTransportEstimate({
    baseGovernorateFee: 1000,
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'عدن',
    dropoffDistrict: 'المنصورة',
    vehicleType: 'pickup',
    config: SAMPLE_CONFIG,
  });

  assert.equal(moto.scope, 'inter_governorate');
  assert.equal(moto.estimatedTariff, 2500);
  assert.equal(pickup.estimatedTariff, 7000);
  assert.equal(
    pickup.platformCommission + pickup.driverNetEarnings,
    pickup.estimatedTariff
  );
});

test('calculateHarajEscrowFinancials satisfies 4-party accounting invariant', () => {
  const financials = calculateHarajEscrowFinancials({
    itemPrice: 120000,
    deliveryFee: 5000,
    config: SAMPLE_CONFIG,
  });

  assert.equal(financials.platformOrderCommission, 3600); // 3% of 120000
  assert.equal(financials.platformDeliveryShare, 500); // 10% of 5000
  assert.equal(financials.merchantNetPayout, 116400);
  assert.equal(financials.driverNetEarnings, 4500);
  assert.equal(
    financials.merchantNetPayout +
      financials.driverNetEarnings +
      financials.totalPlatformRevenue,
    financials.totalCustomerPayable
  );
});

test('validateDirectTransportPayload rejects invalid Yemeni mobile and accepts valid payload', () => {
  const bad = validateDirectTransportPayload(
    {
      pickupGovernorate: 'أمانة العاصمة',
      pickupDistrict: 'السبعين',
      pickupAddress: 'شارع الخمسين جولة بيت بوس',
      dropoffGovernorate: 'عدن',
      dropoffDistrict: 'المنصورة',
      dropoffAddress: 'شارع التسعين بجانب البريد',
      recipientName: 'محمد علي',
      recipientPhone: '12345',
      vehicleType: 'sedan',
      cargoTitle: 'طرد مستلزمات',
      pricingMode: 'bidding',
    },
    YEMEN_GOVERNORATES
  );
  assert.equal(bad.ok, false);

  const good = validateDirectTransportPayload(
    {
      pickupGovernorate: 'أمانة العاصمة',
      pickupDistrict: 'السبعين',
      pickupAddress: 'شارع الخمسين جولة بيت بوس',
      dropoffGovernorate: 'عدن',
      dropoffDistrict: 'المنصورة',
      dropoffAddress: 'شارع التسعين بجانب البريد',
      recipientName: 'محمد علي',
      recipientPhone: '+967771234567',
      vehicleType: 'sedan',
      cargoTitle: 'طرد مستلزمات',
      pricingMode: 'bidding',
    },
    YEMEN_GOVERNORATES
  );
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.normalizedRecipientPhone, '771234567');
  }
});

test('validateHarajListingPayload blocks prohibited keywords & validates prices', () => {
  const blocked = validateHarajListingPayload(
    {
      title: 'أسلحة صيد تقليدية',
      description: 'وصف تفصيلي للسلعة بحالة ممتازة جداً',
      category: 'general',
      condition: 'used',
      price: 50000,
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
    },
    YEMEN_GOVERNORATES
  );
  assert.equal(blocked.ok, false);

  const valid = validateHarajListingPayload(
    {
      title: 'طقم كنب خشب زان فاخر',
      description: 'مستخدم نظيف جداً بحالة المصنع 7 مقاعد مع طاولة وسط',
      category: 'furniture',
      condition: 'used_like_new',
      price: 185000,
      governorate: 'أمانة العاصمة',
      district: 'التحرير',
      images: ['asset://haraj_wooden_sofa'],
    },
    YEMEN_GOVERNORATES
  );
  assert.equal(valid.ok, true);
});

test('buildHarajShippingDraft & buildLinkedTransportOrder connect Haraj -> Transport -> Escrow Order cleanly', () => {
  const listing: HarajListing = {
    id: 'haraj-99',
    sellerId: 'usr-customer-1',
    sellerName: 'عمر الصنعاني',
    sellerPhone: '771223344',
    sellerRating: 5,
    title: 'مجلس عربي خشب جوز مع طاولة',
    description: 'حالة ممتازة جداً، استخدام خفيف',
    category: 'furniture',
    condition: 'used_like_new',
    price: 140000,
    negotiable: true,
    governorate: 'أمانة العاصمة',
    district: 'التحرير',
    address: 'التحرير - شارع القصر',
    images: ['asset://haraj_wooden_sofa'],
    suggestedVehicle: 'pickup',
    status: 'active',
    viewsCount: 12,
    reportsCount: 0,
    createdAt: '2026-11-25T10:00:00Z',
    updatedAt: '2026-11-25T10:00:00Z',
  };

  const draft = buildHarajShippingDraft(listing);
  assert.equal(draft.linkedHarajId, 'haraj-99');
  assert.equal(draft.pickupGovernorate, 'أمانة العاصمة');
  assert.equal(draft.vehicleType, 'pickup');

  const request: DirectTransportRequest = {
    id: 'trn-100',
    trackingCode: 'TRN-8841',
    customerId: 'usr-buyer-2',
    customerName: 'سالم العدني',
    customerPhone: '773998877',
    recipientName: 'سالم العدني',
    recipientPhone: '773998877',
    pickupGovernorate: draft.pickupGovernorate,
    pickupDistrict: draft.pickupDistrict,
    pickupAddress: draft.pickupAddress,
    dropoffGovernorate: 'عدن',
    dropoffDistrict: 'المنصورة',
    dropoffAddress: 'المنصورة - بلوك 5',
    scope: 'inter_governorate',
    vehicleType: draft.vehicleType,
    cargoTitle: draft.cargoTitle,
    cargoDescription: draft.cargoDescription,
    pricingMode: 'bidding',
    estimatedTariff: 7000,
    customerBudget: 7000,
    paymentMethod: 'jaib',
    paidFromWallet: true,
    status: 'open',
    linkedHarajId: draft.linkedHarajId,
    createdAt: '2026-11-25T10:05:00Z',
    updatedAt: '2026-11-25T10:05:00Z',
  };

  const driver: PlatformUser = {
    id: 'usr-driver-1',
    name: 'كابتن طارق',
    phone: '775889900',
    role: 'driver',
    governorate: 'أمانة العاصمة',
    district: 'الوحدة',
    whatsappVerified: true,
    accountStatus: 'active',
    walletBalance: 10000,
    preferredWallet: 'jaib',
    walletNumber: '775889900',
    rating: 5,
    createdAt: '2026-11-01T00:00:00Z',
  };
  const admin: PlatformUser = {
    ...driver,
    id: 'usr-admin-1',
    name: 'الإدارة',
    role: 'admin',
    walletBalance: 0,
  };

  const order = buildLinkedTransportOrder({
    request,
    driver,
    agreedPrice: 6500,
    config: SAMPLE_CONFIG,
  });

  assert.equal(order.sourceKind, 'direct_transport');
  assert.equal(order.driverId, driver.id);
  assert.equal(order.financials.deliveryFee, 6500);
  assert.equal(order.financials.merchantNetPayout, 0);
  assert.equal(order.financials.platformDeliveryShare, 780); // 12% of 6500
  assert.equal(order.financials.driverNetEarnings, 5720);

  const settleRes = settleOrderOnDelivery({
    order,
    users: [driver, admin],
    stores: [],
  });
  assert.equal(settleRes.settled, true);
  assert.equal(driver.walletBalance, 15720);
  assert.equal(admin.walletBalance, 780);
  // Zero-amount merchant transaction must not be created
  assert.equal(
    settleRes.transactions.some((t) => t.txType === 'merchant_payout'),
    false
  );
});

test('Haraj seller can see their escrow order in getVisibleOrdersForUser', () => {
  const seller: PlatformUser = {
    id: 'usr-customer-1',
    name: 'بائع حراج',
    phone: '771223344',
    role: 'customer',
    governorate: 'أمانة العاصمة',
    district: 'السبعين',
    whatsappVerified: true,
    accountStatus: 'active',
    walletBalance: 0,
    preferredWallet: 'jaib',
    walletNumber: '771223344',
    rating: 5,
    createdAt: '2026-11-01T00:00:00Z',
  };

  const harajFin = calculateHarajEscrowFinancials({
    itemPrice: 50000,
    deliveryFee: 2000,
    config: SAMPLE_CONFIG,
  });
  const harajOrder = {
    id: 'ord-hrj-1',
    trackingCode: 'HRJ-1010',
    customerId: 'usr-buyer-2',
    customerName: 'مشتري',
    customerPhone: '773998877',
    storeId: 'haraj-market',
    storeName: 'حراج: بائع حراج',
    vendorType: 'store' as const,
    sourceKind: 'haraj' as const,
    sellerUserId: 'usr-customer-1',
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'التحرير',
    dropoffAddress: 'التحرير',
    coordinates: {
      pickupLat: 15.35,
      pickupLng: 44.2,
      dropoffLat: 15.36,
      dropoffLng: 44.21,
      driverProgress: 20,
    },
    items: [{ productId: 'haraj-1', title: 'جوال', qty: 1, unitPrice: 50000 }],
    paymentMethod: 'jaib' as const,
    paidFromWallet: true,
    status: 'awaiting_driver' as const,
    financials: harajFin,
    settlementStatus: 'pending' as const,
    createdAt: '2026-11-25T10:00:00Z',
    updatedAt: '2026-11-25T10:00:00Z',
  };

  const visible = getVisibleOrdersForUser(seller, [harajOrder], []);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].id, 'ord-hrj-1');

  const computedOnly = computeDirectTransportFinancials({
    agreedDeliveryFee: 4000,
    config: SAMPLE_CONFIG,
  });
  assert.equal(computedOnly.driverNetEarnings + computedOnly.totalPlatformRevenue, 4000);
});

test('supports all 9 transport vehicle types and passenger ride calculation', () => {
  const allVehicleTypes = [
    'motorcycle',
    'sedan',
    'taxi',
    'suv',
    'van',
    'bus',
    'luxury',
    'pickup',
    'truck',
  ] as const;

  // Verify all 9 vehicle types produce non-zero valid estimates adhering to multipliers
  for (const vType of allVehicleTypes) {
    const est = calculateDirectTransportEstimate({
      baseGovernorateFee: 1000,
      pickupGovernorate: 'أمانة العاصمة',
      pickupDistrict: 'السبعين',
      dropoffGovernorate: 'أمانة العاصمة',
      dropoffDistrict: 'السبعين',
      vehicleType: vType,
      config: SAMPLE_CONFIG,
    });
    assert.ok(est.estimatedTariff > 0, `Tariff for ${vType} must be > 0`);
    assert.equal(
      est.driverNetEarnings + est.platformCommission,
      est.estimatedTariff,
      `Split must match tariff for ${vType}`
    );
  }

  // Passenger ride payload validation
  const passengerPayload = validateDirectTransportPayload(
    {
      pickupGovernorate: 'أمانة العاصمة',
      pickupDistrict: 'السبعين',
      pickupAddress: 'شارع حدة أمام برج الأمل',
      dropoffGovernorate: 'أمانة العاصمة',
      dropoffDistrict: 'الوحدة',
      dropoffAddress: 'شارع الزبيري',
      recipientName: 'عادل الحميري',
      recipientPhone: '777112233',
      vehicleType: 'bus',
      cargoTitle: 'توصيل ركاب رحلة جماعية (25 راكب)',
      pricingMode: 'instant',
      customerBudget: 15000,
    },
    YEMEN_GOVERNORATES
  );
  assert.equal(passengerPayload.ok, true);

  // SUV ride payload validation
  const suvPayload = validateDirectTransportPayload(
    {
      pickupGovernorate: 'أمانة العاصمة',
      pickupDistrict: 'السبعين',
      pickupAddress: 'جولة ريماس',
      dropoffGovernorate: 'صنعاء',
      dropoffDistrict: 'سنحان',
      dropoffAddress: 'بيت بوس',
      recipientName: 'عائلة أحمد',
      recipientPhone: '733221100',
      vehicleType: 'suv',
      cargoTitle: 'مشوار عائلي دفع رباعي',
      pricingMode: 'bidding',
    },
    YEMEN_GOVERNORATES
  );
  assert.equal(suvPayload.ok, true);
});


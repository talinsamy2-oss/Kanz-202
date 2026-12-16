import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CURRENCY_CONFIG,
  convertFromBaseYer,
  convertToBaseYer,
  formatCurrencyAmount,
  sanitizeCurrencyConfig,
} from './currencyEngine';
import {
  computeReviewStats,
  hasCustomerVerifiedPurchase,
  recomputeStoreRatingFromReviews,
  sanitizeReviewInput,
} from './reviewsEngine';
import {
  buildComprehensiveSalesCsv,
  buildComprehensiveSalesReport,
  summarizeStoreSalesForAdmin,
} from './salesReportEngine';
import type {
  PlatformOrder,
  ProductItem,
  QuickReview,
  StorageRequest,
  StoreVendor,
} from '../types/platform';

test('currencyEngine sanitizes config and converts YER <-> SAR/USD/AED accurately', () => {
  const cfg = sanitizeCurrencyConfig({
    defaultDisplayCurrency: 'SAR',
    enabledCurrencies: ['SAR', 'USD'],
    ratesToBaseYer: { YER: 1, SAR: 140, USD: 530, AED: 145 },
  });

  // YER is always retained in enabledCurrencies
  assert.deepEqual(cfg.enabledCurrencies, ['YER', 'SAR', 'USD']);
  assert.equal(cfg.defaultDisplayCurrency, 'SAR');
  assert.equal(convertFromBaseYer(14000, 'SAR', cfg), 100);
  assert.equal(convertToBaseYer(100, 'SAR', cfg), 14000);
  assert.equal(convertFromBaseYer(5300, 'USD', cfg), 10);
  assert.match(formatCurrencyAmount(5300, 'USD', cfg), /\$10\.00/);
  assert.match(formatCurrencyAmount(14000, 'SAR', cfg, { compactDecimals: true }), /100/);
});

test('reviewsEngine validates quick reviews, checks verified purchase, and recomputes rating', () => {
  const bad = sanitizeReviewInput({ targetType: 'store', targetId: '', rating: 5, comment: 'ممتاز' });
  assert.equal(bad.ok, false);

  const badRating = sanitizeReviewInput({ targetType: 'store', targetId: 'st-1', rating: 8, comment: 'ok' });
  assert.equal(badRating.ok, false);

  const valid = sanitizeReviewInput({
    targetType: 'product',
    targetId: 'pr-1',
    storeId: 'st-1',
    rating: 4.6,
    comment: 'جودة رائعة\nوسرعة توصيل',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.rating, 5);
  assert.equal(valid.comment, 'جودة رائعة وسرعة توصيل');

  const orders: PlatformOrder[] = [
    {
      id: 'ord-1',
      trackingCode: 'KZ-1001',
      customerId: 'u-1',
      customerName: 'أحمد',
      customerPhone: '777000111',
      storeId: 'st-1',
      storeName: 'متجر سبأ',
      vendorType: 'store',
      pickupGovernorate: 'صنعاء',
      pickupDistrict: 'السبعين',
      dropoffGovernorate: 'صنعاء',
      dropoffDistrict: 'حدة',
      dropoffAddress: 'شارع حدة',
      coordinates: {
        pickupLat: 15.35,
        pickupLng: 44.2,
        dropoffLat: 15.33,
        dropoffLng: 44.19,
        driverProgress: 100,
      },
      items: [{ productId: 'pr-1', title: 'عسل سدر', qty: 2, unitPrice: 5000 }],
      paymentMethod: 'jaib',
      status: 'delivered',
      financials: {
        orderSubtotal: 10000,
        deliveryFee: 1000,
        totalCustomerPayable: 11000,
        platformCommissionRate: 5,
        deliveryCommissionRate: 10,
        platformOrderCommission: 500,
        platformDeliveryShare: 100,
        totalPlatformRevenue: 600,
        merchantNetPayout: 9500,
        driverNetEarnings: 900,
      },
      settlementStatus: 'verified',
      currencyCode: 'SAR',
      exchangeRateAtOrder: 142,
      displayTotal: 77.46,
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T11:00:00.000Z',
    },
  ];

  assert.equal(
    hasCustomerVerifiedPurchase({ userId: 'u-1', storeId: 'st-1', productId: 'pr-1', orders }),
    true
  );
  assert.equal(
    hasCustomerVerifiedPurchase({ userId: 'u-2', storeId: 'st-1', productId: 'pr-1', orders }),
    false
  );

  const reviews: QuickReview[] = [
    {
      id: 'rev-1',
      targetType: 'store',
      targetId: 'st-1',
      storeId: 'st-1',
      authorId: 'u-1',
      authorName: 'أحمد',
      rating: 5,
      comment: 'ممتاز',
      verifiedPurchase: true,
      createdAt: '2026-12-10T12:00:00.000Z',
    },
    {
      id: 'rev-2',
      targetType: 'product',
      targetId: 'pr-1',
      storeId: 'st-1',
      authorId: 'u-2',
      authorName: 'سالم',
      rating: 4,
      comment: 'جيد',
      verifiedPurchase: false,
      createdAt: '2026-12-11T12:00:00.000Z',
    },
  ];

  const stats = computeReviewStats(reviews, { storeId: 'st-1' });
  assert.equal(stats.totalCount, 2);
  assert.equal(stats.verifiedCount, 1);
  assert.equal(stats.averageRating, 4.5);
  assert.equal(recomputeStoreRatingFromReviews({ id: 'st-1', rating: 4.0 }, reviews), 4.5);
});

test('salesReportEngine aggregates multi-currency KPIs, inventory health, and CSV export', () => {
  const stores: StoreVendor[] = [
    {
      id: 'st-1',
      ownerId: 'm-1',
      name: 'متجر سبأ',
      vendorType: 'store',
      category: 'عسل',
      governorate: 'صنعاء',
      district: 'السبعين',
      description: 'عسل بلدي',
      image: '',
      rating: 4.8,
      deliveryMinutes: 30,
      verified: true,
      isOpen: true,
    },
  ];
  const products: ProductItem[] = [
    {
      id: 'pr-1',
      storeId: 'st-1',
      title: 'عسل سدر ملكي',
      description: 'نقي',
      price: 5000,
      purchasePrice: 3500,
      unitLabel: 'كيلو',
      stockQty: 3,
      minStock: 5,
      category: 'عسل',
      image: '',
      inStock: true,
    },
    {
      id: 'pr-2',
      storeId: 'st-1',
      title: 'حبة سوداء',
      description: 'عضوي',
      price: 2000,
      unitLabel: 'علبة',
      stockQty: 0,
      minStock: 5,
      category: 'بهارات',
      image: '',
      inStock: false,
    },
  ];
  const orders: PlatformOrder[] = [
    {
      id: 'ord-1',
      trackingCode: 'KZ-1001',
      customerId: 'u-1',
      customerName: 'أحمد',
      customerPhone: '777000111',
      storeId: 'st-1',
      storeName: 'متجر سبأ',
      vendorType: 'store',
      pickupGovernorate: 'صنعاء',
      pickupDistrict: 'السبعين',
      dropoffGovernorate: 'صنعاء',
      dropoffDistrict: 'حدة',
      dropoffAddress: 'حدة',
      coordinates: {
        pickupLat: 15.35,
        pickupLng: 44.2,
        dropoffLat: 15.33,
        dropoffLng: 44.19,
        driverProgress: 100,
      },
      items: [{ productId: 'pr-1', title: 'عسل سدر ملكي', qty: 4, unitPrice: 5000 }],
      paymentMethod: 'jaib',
      status: 'delivered',
      financials: {
        orderSubtotal: 20000,
        deliveryFee: 1400,
        totalCustomerPayable: 21400,
        platformCommissionRate: 5,
        deliveryCommissionRate: 10,
        platformOrderCommission: 1000,
        platformDeliveryShare: 140,
        totalPlatformRevenue: 1140,
        merchantNetPayout: 19000,
        driverNetEarnings: 1260,
      },
      settlementStatus: 'verified',
      currencyCode: 'USD',
      exchangeRateAtOrder: 535,
      displayTotal: 40,
      createdAt: '2026-12-12T08:00:00.000Z',
      updatedAt: '2026-12-12T09:00:00.000Z',
    },
  ];
  const storageRequests: StorageRequest[] = [
    {
      id: 'sr-1',
      storeId: 'st-1',
      storeName: 'متجر سبأ',
      productId: 'pr-1',
      productTitle: 'عسل سدر ملكي',
      requestedQty: 20,
      requestType: 'restock',
      priority: 'urgent',
      status: 'assigned',
      assignedToName: 'أمين المستودع',
      createdAt: '2026-12-12T08:30:00.000Z',
      updatedAt: '2026-12-12T08:30:00.000Z',
    },
  ];

  const report = buildComprehensiveSalesReport({
    orders,
    products,
    storageRequests,
    currency: 'SAR',
    currencyConfig: DEFAULT_CURRENCY_CONFIG,
  });

  assert.equal(report.totalOrders, 1);
  assert.equal(report.deliveredOrders, 1);
  assert.equal(report.grossSalesYer, 20000);
  assert.equal(report.netMerchantRevenueYer, 19000);
  assert.equal(report.inventoryHealth.lowStockCount, 1);
  assert.equal(report.inventoryHealth.outOfStockCount, 1);
  assert.equal(report.storageHealth.assignedCount, 1);
  assert.equal(report.topProducts[0].estimatedProfitYer, 6000);
  assert.equal(report.currencyBreakdown[0].currency, 'USD');

  const csv = buildComprehensiveSalesCsv(report, 'متجر سبأ', DEFAULT_CURRENCY_CONFIG);
  assert.match(csv, /تقرير المبيعات الشامل/);
  assert.match(csv, /عسل سدر ملكي/);

  const summary = summarizeStoreSalesForAdmin({ stores, orders });
  assert.equal(summary[0].grossYer, 20000);
});

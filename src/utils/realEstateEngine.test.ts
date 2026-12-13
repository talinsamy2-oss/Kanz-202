import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRealEstateExpiration,
  formatRealEstateSpecsSummary,
  isRealEstateAdExpired,
  validateRealEstatePayload,
} from './realEstateEngine';
import type { RealEstateAd, YemenGovernorate } from '../types/platform';

const MOCK_GOVS: YemenGovernorate[] = [
  {
    id: 'gov-1',
    code: 'SAN',
    name: 'أمانة العاصمة',
    active: true,
    baseDeliveryFee: 1200,
    districts: ['السبعين', 'التحرير', 'الوحدة'],
  },
  {
    id: 'gov-2',
    code: 'ADE',
    name: 'عدن',
    active: true,
    baseDeliveryFee: 1500,
    districts: ['صيرة', 'الشيخ عثمان', 'المنصورة'],
  },
];

test('validateRealEstatePayload validates valid rental ad and sanitizes fields', () => {
  const result = validateRealEstatePayload(
    {
      title: 'شقة فاخرة للإيجار الشهري - حدة',
      description: 'شقة واسعة مكونة من 3 غرف وصالة مع منظومة طاقة شمسية وخزان مستقل',
      category: 'apartment',
      listingType: 'rent_monthly',
      price: 180000,
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      address: 'شارع حدة، خلف مجمع الكميم',
      contactPhone: '777123456',
      images: [
        'data:image/jpeg;base64,mock1',
        'https://example.com/photo.jpg',
        'invalid-scheme',
      ],
      amenities: ['ماء حكومي مستمر', 'كهرباء عمومي', ' '],
    },
    MOCK_GOVS
  );

  assert.equal(result.ok, true);
  assert.equal(result.cleanImages.length, 2);
  assert.equal(result.cleanAmenities.length, 2);
  assert.equal(result.normalizedPhone, '777123456');
});

test('validateRealEstatePayload rejects invalid price, category, or district', () => {
  const badPrice = validateRealEstatePayload(
    {
      title: 'محل تجاري للإيجار',
      description: 'محل تجاري واسع في الشارع العام',
      category: 'shop',
      listingType: 'rent_monthly',
      price: 100, // below 500
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      address: 'الشارع العام',
    },
    MOCK_GOVS
  );
  assert.equal(badPrice.ok, false);
  assert.match(badPrice.error!, /500 ر\.ي/);

  const badDistrict = validateRealEstatePayload(
    {
      title: 'محل تجاري للإيجار',
      description: 'محل تجاري واسع في الشارع العام',
      category: 'shop',
      listingType: 'rent_monthly',
      price: 50000,
      governorate: 'أمانة العاصمة',
      district: 'مديرية غير موجودة',
      address: 'الشارع العام',
    },
    MOCK_GOVS
  );
  assert.equal(badDistrict.ok, false);
  assert.match(badDistrict.error!, /مديرية/);
});

test('calculateRealEstateExpiration adds safe duration days in ms', () => {
  const start = '2026-11-25T12:00:00.000Z';
  const exp = calculateRealEstateExpiration(start, 30);
  const startMs = new Date(start).getTime();
  const expMs = new Date(exp).getTime();
  assert.equal(expMs - startMs, 30 * 24 * 60 * 60 * 1000);
});

test('isRealEstateAdExpired checks active ad against expiration timestamp', () => {
  const activeAd: RealEstateAd = {
    id: 're-1',
    trackingCode: 'RE-1001',
    publisherId: 'usr-1',
    publisherName: 'محمد أحمد',
    publisherPhone: '770338281',
    title: 'شقة للإيجار',
    description: 'شقة للإيجار في صنعاء',
    category: 'apartment',
    listingType: 'rent_monthly',
    price: 150000,
    currency: 'YER',
    amenities: [],
    governorate: 'أمانة العاصمة',
    district: 'السبعين',
    address: 'شارع حدة',
    images: [],
    listingFee: 3000,
    feeWalletProvider: 'jaib',
    feePaymentReference: 'JB-123456',
    durationDays: 30,
    status: 'active',
    expiresAt: '2026-12-01T00:00:00.000Z',
    renewedCount: 0,
    viewsCount: 10,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };

  const beforeExpMs = new Date('2026-11-25T00:00:00.000Z').getTime();
  assert.equal(isRealEstateAdExpired(activeAd, beforeExpMs), false);

  const afterExpMs = new Date('2026-12-05T00:00:00.000Z').getTime();
  assert.equal(isRealEstateAdExpired(activeAd, afterExpMs), true);
});

test('formatRealEstateSpecsSummary produces readable arabic metadata', () => {
  const ad: RealEstateAd = {
    id: 're-2',
    trackingCode: 'RE-1002',
    publisherId: 'usr-2',
    publisherName: 'صالح',
    publisherPhone: '770000002',
    title: 'شقة',
    description: 'وصف',
    category: 'apartment',
    listingType: 'rent_monthly',
    price: 120000,
    currency: 'YER',
    areaSquareMeters: 140,
    roomsCount: 4,
    bathroomsCount: 2,
    floorsCount: 2,
    furnishingStatus: 'furnished',
    amenities: [],
    governorate: 'أمانة العاصمة',
    district: 'السبعين',
    address: 'حدة',
    images: [],
    listingFee: 3000,
    feeWalletProvider: 'jaib',
    feePaymentReference: 'JB-999',
    durationDays: 30,
    status: 'active',
    renewedCount: 0,
    viewsCount: 0,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };

  const summary = formatRealEstateSpecsSummary(ad);
  assert.equal(summary, '140 م² · 4 غرف · 2 حمام · طابق 2 · مفروش بالكامل');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEasyWhatsappHelpUrl,
  buildProductSpeechText,
  matchEasyVoiceOrTextIntent,
  simplifyOrderProgress,
  validateAndBuildEasyOrder,
} from './easyModeEngine';
import {
  INITIAL_CATEGORIES,
  INITIAL_COMMISSION_CONFIG,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_STORES,
} from '../data/seedData';
import { YEMEN_GOVERNORATES } from '../data/yemenLocations';
import type { PlatformOrder } from '../types/platform';

test('matchEasyVoiceOrTextIntent detects order tracking, craftsman, transport, and product queries', () => {
  const trackIntent = matchEasyVoiceOrTextIntent({
    query: 'وين وصل طلبي الآن',
    stores: INITIAL_STORES,
    products: INITIAL_PRODUCTS,
  });
  assert.equal(trackIntent.targetTab, 'track');

  const craftIntent = matchEasyVoiceOrTextIntent({
    query: 'أحتاج سباك للبيت',
    stores: INITIAL_STORES,
    products: INITIAL_PRODUCTS,
  });
  assert.equal(craftIntent.targetTab, 'craft');

  const transportIntent = matchEasyVoiceOrTextIntent({
    query: 'ابغى سيارة توصيل',
    stores: INITIAL_STORES,
    products: INITIAL_PRODUCTS,
  });
  assert.equal(transportIntent.targetTab, 'transport');

  const honeyIntent = matchEasyVoiceOrTextIntent({
    query: 'عسل سدر',
    stores: INITIAL_STORES,
    products: INITIAL_PRODUCTS,
  });
  assert.equal(honeyIntent.targetTab, 'buy');
  assert.ok(honeyIntent.matchedProducts.length >= 1);
  assert.ok(
    honeyIntent.matchedProducts.some((p) => p.title.includes('عسل'))
  );
});

test('simplifyOrderProgress maps technical statuses into 3 clear human steps with PIN in voice summary', () => {
  const baseOrder = INITIAL_ORDERS[0];
  assert.ok(baseOrder);

  const step1Order: PlatformOrder = {
    ...baseOrder,
    status: 'pending_review',
    deliveryPin: '4921',
  };
  const step1 = simplifyOrderProgress(step1Order);
  assert.equal(step1.step, 1);
  assert.equal(step1.isCancelled, false);
  assert.ok(step1.voiceSummary.includes('4921'));

  const step2Order: PlatformOrder = {
    ...baseOrder,
    status: 'in_transit',
    driverName: 'طارق الريمي',
    deliveryPin: '4921',
  };
  const step2 = simplifyOrderProgress(step2Order);
  assert.equal(step2.step, 2);
  assert.equal(step2.canConfirmReceipt, true);
  assert.ok(step2.voiceSummary.includes('طارق الريمي'));
  assert.ok(step2.voiceSummary.includes('4921'));

  const step3Order: PlatformOrder = {
    ...baseOrder,
    status: 'delivered',
  };
  const step3 = simplifyOrderProgress(step3Order);
  assert.equal(step3.step, 3);
  assert.equal(step3.isDelivered, true);

  const cancelledOrder: PlatformOrder = {
    ...baseOrder,
    status: 'cancelled',
  };
  const cancelled = simplifyOrderProgress(cancelledOrder);
  assert.equal(cancelled.isCancelled, true);
});

test('validateAndBuildEasyOrder rejects invalid Yemeni phone or short address and computes accurate totals', () => {
  const openStore = INITIAL_STORES.find(
    (s) => s.vendorType === 'store' && s.isOpen
  )!;
  const product = INITIAL_PRODUCTS.find(
    (p) => p.storeId === openStore.id && p.inStock
  )!;
  assert.ok(openStore && product);

  const badPhone = validateAndBuildEasyOrder({
    customerName: 'علي حسن',
    customerPhone: '12345',
    store: openStore,
    product,
    qty: 2,
    dropoffGovernorate: openStore.governorate,
    dropoffDistrict: openStore.district,
    dropoffAddress: 'شارع الخمسين جوار المسجد',
    paymentMethod: 'cod',
    governorates: YEMEN_GOVERNORATES,
    config: INITIAL_COMMISSION_CONFIG,
  });
  assert.equal(badPhone.ok, false);

  const badAddress = validateAndBuildEasyOrder({
    customerName: 'علي حسن',
    customerPhone: '771223344',
    store: openStore,
    product,
    qty: 1,
    dropoffGovernorate: openStore.governorate,
    dropoffDistrict: openStore.district,
    dropoffAddress: 'هنا',
    paymentMethod: 'cod',
    governorates: YEMEN_GOVERNORATES,
    config: INITIAL_COMMISSION_CONFIG,
  });
  assert.equal(badAddress.ok, false);

  const valid = validateAndBuildEasyOrder({
    customerName: 'علي حسن',
    customerPhone: '+967 771 223 344',
    store: openStore,
    product,
    qty: 2,
    dropoffGovernorate: openStore.governorate,
    dropoffDistrict: openStore.district,
    dropoffAddress: 'شارع الزبيري جوار الصيدلية',
    paymentMethod: 'cod',
    governorates: YEMEN_GOVERNORATES,
    config: INITIAL_COMMISSION_CONFIG,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.payload.customerPhone, '771223344');
    assert.equal(valid.payload.items[0].qty, 2);
    assert.equal(valid.summary.subtotal, product.price * 2);
    assert.equal(
      valid.summary.total,
      valid.summary.subtotal + valid.summary.deliveryFee
    );
  }
});

test('buildEasyWhatsappHelpUrl and buildProductSpeechText generate safe customer-friendly outputs', () => {
  const url = buildEasyWhatsappHelpUrl('770338281', 'أحتاج مساعدة في الطلب');
  assert.ok(url.startsWith('https://wa.me/967770338281?text='));

  const product = INITIAL_PRODUCTS[0];
  const speech = buildProductSpeechText(product, 'متجر الخير');
  assert.ok(speech.includes(product.title));
  assert.ok(speech.includes('متجر الخير'));
  assert.ok(INITIAL_CATEGORIES.length > 0);
});

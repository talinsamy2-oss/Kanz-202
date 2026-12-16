import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORE_ORDER_PLANS,
  inferStoreBusinessType,
  resolveStoreOrderPlan,
  resolveOrderStationStage,
  getStationStageMeta,
  buildWhatsAppCustomerMessage,
  resolveOrderItemImage,
  resolveOrderItemUnitLabel,
  type StationStageKey,
} from './restaurantOrderStationEngine';
import type {
  PlatformOrder,
  ProductItem,
  StoreBusinessType,
} from '../types/platform';

function createMockOrder(partial: Partial<PlatformOrder> = {}): PlatformOrder {
  return {
    id: 'ord-123',
    trackingCode: 'TRK-987654',
    customerId: 'cust-1',
    customerName: 'صالح بن عمر',
    customerPhone: '771234567',
    storeId: 'store-1',
    storeName: 'شواية ومندي السعيد',
    vendorType: 'store',
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'التحرير',
    dropoffAddress: 'شارع القصر جوار البريد',
    coordinates: {
      pickupLat: 15.35,
      pickupLng: 44.2,
      dropoffLat: 15.36,
      dropoffLng: 44.21,
      driverProgress: 0,
    },
    items: [
      {
        productId: 'prod-mandi-1',
        title: 'نفر مندي لحم بلدي',
        unitPrice: 4500,
        qty: 2,
      },
    ],
    paymentMethod: 'cod',
    status: 'pending_review',
    financials: {
      orderSubtotal: 9000,
      deliveryFee: 1000,
      platformCommissionRate: 5,
      deliveryCommissionRate: 10,
      platformOrderCommission: 450,
      platformDeliveryShare: 100,
      totalPlatformRevenue: 550,
      totalCustomerPayable: 10000,
      merchantNetPayout: 8550,
      driverNetEarnings: 900,
    },
    settlementStatus: 'pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...partial,
  };
}

test('resolveOrderStationStage accurately maps lifecycle statuses to station stages', () => {
  assert.equal(
    resolveOrderStationStage(createMockOrder({ status: 'pending_review' })),
    'pending_approval'
  );
  assert.equal(
    resolveOrderStationStage(createMockOrder({ status: 'merchant_confirmed' })),
    'in_preparation'
  );
  assert.equal(
    resolveOrderStationStage(createMockOrder({ status: 'awaiting_driver' })),
    'ready_for_pickup'
  );
  assert.equal(
    resolveOrderStationStage(createMockOrder({ status: 'driver_assigned' })),
    'ready_for_pickup'
  );
  assert.equal(
    resolveOrderStationStage(createMockOrder({ status: 'picked_up' })),
    'with_driver'
  );
  assert.equal(
    resolveOrderStationStage(createMockOrder({ status: 'in_transit' })),
    'with_driver'
  );
  assert.equal(
    resolveOrderStationStage(createMockOrder({ status: 'delivered' })),
    'delivered'
  );
  assert.equal(
    resolveOrderStationStage(createMockOrder({ status: 'cancelled' })),
    'disputed_or_cancelled'
  );
  assert.equal(
    resolveOrderStationStage(
      createMockOrder({ status: 'in_transit', disputeStatus: 'open' })
    ),
    'disputed_or_cancelled'
  );
});

test('inferStoreBusinessType detects distinct store departments accurately without forcing restaurant mode', () => {
  assert.equal(
    inferStoreBusinessType({ category: 'سوبر ماركت وبقالة', name: 'تموينات العامري' }),
    'retail_market'
  );
  assert.equal(
    inferStoreBusinessType({ category: 'البن والمشروبات', name: 'بن حميد الفاخر' }),
    'boutique_luxury'
  );
  assert.equal(
    inferStoreBusinessType({ category: 'مطاعم ومأكولات', name: 'مطعم الشيباني' }),
    'restaurant_cafe'
  );
  assert.equal(
    inferStoreBusinessType({ category: 'إلكترونيات وطاقة شمسية', name: 'رواد الطاقة' }),
    'tech_hardware'
  );
  assert.equal(
    inferStoreBusinessType({ category: 'أزياء وعطور', name: 'بيت العطور الملكي' }),
    'fashion_style'
  );
  assert.equal(
    inferStoreBusinessType({ vendorType: 'craftsman', category: 'صيانة', name: 'ورشة النور' }),
    'craft_services'
  );
  assert.equal(
    inferStoreBusinessType({ category: 'توريد وجملة للشركات', name: 'مستودع الأمل' }),
    'wholesale_hub'
  );
});

test('each store department has an isolated workflow plan and non-restaurants never use kitchen wording', () => {
  const allTypes: StoreBusinessType[] = [
    'restaurant_cafe',
    'retail_market',
    'boutique_luxury',
    'tech_hardware',
    'fashion_style',
    'craft_services',
    'wholesale_hub',
  ];

  const titles = new Set<string>();
  const stages: StationStageKey[] = [
    'pending_approval',
    'in_preparation',
    'ready_for_pickup',
    'with_driver',
    'delivered',
    'disputed_or_cancelled',
  ];

  allTypes.forEach((dept) => {
    const plan = resolveStoreOrderPlan(dept);
    assert.equal(plan.storeType, dept);
    assert.ok(plan.workflowStepsAr.length >= 4);
    assert.ok(!titles.has(plan.stationTitleAr), `Duplicate title for ${dept}`);
    titles.add(plan.stationTitleAr);

    if (dept !== 'restaurant_cafe') {
      assert.ok(
        !plan.stationTitleAr.includes('المطبخ'),
        `${dept} stationTitleAr should not say المطبخ`
      );
      assert.ok(
        !plan.stageMeta.in_preparation.labelAr.includes('المطبخ'),
        `${dept} in_preparation label should not say المطبخ`
      );
    }

    stages.forEach((st) => {
      const meta = getStationStageMeta(st, dept);
      assert.ok(meta.labelAr.length > 0);
      assert.ok(meta.shortKpiLabelAr.length > 0);
      assert.ok(meta.badgeLabel.length > 0);
    });
  });

  assert.equal(Object.keys(STORE_ORDER_PLANS).length, 7);
});

test('buildWhatsAppCustomerMessage generates tailored Arabic notifications per department', () => {
  const order = createMockOrder({
    customerName: 'فؤاد اليماني',
    customerPhone: '771234567',
    trackingCode: 'TRK-5544',
  });

  const msgTechPrep = buildWhatsAppCustomerMessage(
    order,
    'مركز الطاقة الحديثة',
    'in_preparation',
    'tech_hardware'
  );
  assert.ok(msgTechPrep.includes('https://wa.me/967771234567'));
  assert.ok(decodeURIComponent(msgTechPrep).includes('للفحص الفني'));

  const msgRetailPrep = buildWhatsAppCustomerMessage(
    order,
    'سوبرماركت العامري',
    'in_preparation',
    'retail_market'
  );
  assert.ok(decodeURIComponent(msgRetailPrep).includes('جمع وتعبئة'));

  const msgRestPrep = buildWhatsAppCustomerMessage(
    order,
    'مطعم السعيد',
    'in_preparation',
    'restaurant_cafe'
  );
  assert.ok(decodeURIComponent(msgRestPrep).includes('المطبخ'));
});

test('resolveOrderItemImage and resolveOrderItemUnitLabel resolve item photos from snapshot or store catalog', () => {
  const catalog: ProductItem[] = [
    {
      id: 'prod-coffee-1',
      storeId: 'st-1',
      title: 'بن حرازي فاخر',
      description: 'درجة أولى',
      price: 14000,
      unitLabel: 'كجم',
      category: 'البن والمشروبات',
      image: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
      inStock: true,
    },
  ];

  // Snapshot image takes priority
  assert.equal(
    resolveOrderItemImage(
      {
        productId: 'prod-coffee-1',
        title: 'بن حرازي فاخر',
        qty: 1,
        unitPrice: 14000,
        image: 'https://cdn.example.com/custom.jpg',
        unitLabel: 'كيس 500جم',
      },
      catalog
    ),
    'https://cdn.example.com/custom.jpg'
  );
  assert.equal(
    resolveOrderItemUnitLabel(
      {
        productId: 'prod-coffee-1',
        title: 'بن حرازي فاخر',
        qty: 1,
        unitPrice: 14000,
        unitLabel: 'كيس 500جم',
      },
      catalog
    ),
    'كيس 500جم'
  );

  // Fallback by productId
  assert.equal(
    resolveOrderItemImage(
      {
        productId: 'prod-coffee-1',
        title: 'بن حرازي فاخر',
        qty: 2,
        unitPrice: 14000,
      },
      catalog
    ),
    '/src/assets/images/store_mocha_coffee_1794956799801.jpg'
  );
  assert.equal(
    resolveOrderItemUnitLabel(
      {
        productId: 'prod-coffee-1',
        title: 'بن حرازي فاخر',
        qty: 2,
        unitPrice: 14000,
      },
      catalog
    ),
    'كجم'
  );

  // Fallback by title when productId changed
  assert.equal(
    resolveOrderItemImage(
      {
        productId: 'legacy-id',
        title: 'بن حرازي فاخر',
        qty: 1,
        unitPrice: 14000,
      },
      catalog
    ),
    '/src/assets/images/store_mocha_coffee_1794956799801.jpg'
  );
});

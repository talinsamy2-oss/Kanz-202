import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  BusinessContact,
  BusinessExpense,
  BusinessInvoice,
  BusinessOffer,
  PlatformOrder,
  ProductItem,
  StoreVendor,
  WholesaleListing,
} from '../types/platform';
import {
  applyStockMovementToProduct,
  buildStocktakeItems,
  calculateBusinessInvoiceTotals,
  calculateWholesaleOrderBreakdown,
  computeStoreFinancialSummary,
  computeTrialBalance,
  createDefaultStoreAccounts,
  escapeCsvCell,
  evaluateOfferEffectiveStatus,
  getDefaultStorePermissions,
  hasStorePermission,
  minorToYerInt,
  parseMoneyToMinor,
  resolveProductUnit,
  resolveWholesaleTierUnitPrice,
  validateImportedContactsCsv,
} from './businessEngine';

const sampleStore: StoreVendor = {
  id: 'st-test-1',
  ownerId: 'usr-1',
  vendorType: 'store',
  name: 'متجر الأمل التجاري',
  category: 'بقالة',
  governorate: 'صنعاء',
  district: 'السبعين',
  description: 'تجريبي',
  image: '',
  rating: 5,
  deliveryMinutes: 25,
  verified: true,
  isOpen: true,
};

const sampleProduct: ProductItem = {
  id: 'prod-test-1',
  storeId: 'st-test-1',
  barcode: '6291000000011',
  title: 'زيت طبخ 1 لتر',
  description: 'عبوة 1 لتر',
  price: 1500,
  purchasePrice: 1200,
  unitLabel: 'قطعة',
  baseUnit: 'قطعة',
  unitConversions: [
    {
      unitName: 'كرتون',
      factorToBase: 12,
      salePrice: 17400,
      purchasePrice: 14000,
      barcode: '6291000000012',
    },
  ],
  stockQty: 25,
  minStock: 10,
  trackInventory: true,
  category: 'مواد غذائية',
  image: '',
  inStock: true,
};

test('businessEngine: BigInt minor-unit invoice totals avoid floating point drift and resolve statuses accurately', () => {
  // Ensure 0.1 + 0.2 style float trap never corrupts minor units
  assert.equal(parseMoneyToMinor(1500.25), 150025n);
  assert.equal(minorToYerInt(150025n), 1500);
  assert.equal(minorToYerInt(150050n), 1501); // Half-up rounding

  const calc = calculateBusinessInvoiceTotals({
    items: [
      {
        productId: 'prod-test-1',
        title: 'زيت طبخ 1 لتر',
        unitName: 'كرتون',
        conversionFactor: 12,
        qty: 2,
        unitPrice: 17400,
        discount: 400,
      },
      {
        productId: 'prod-test-2',
        title: 'أرز 5 كجم',
        unitName: 'كيس',
        conversionFactor: 1,
        qty: 3,
        unitPrice: 6500,
        discount: 0,
      },
    ],
    taxRateBps: 500, // 5%
    extraFee: 500,
    paidAmount: 20000,
  });

  // 2*17400 = 34800; 3*6500 = 19500 -> gross subtotal = 54300, discount = 400, net = 53900
  assert.equal(calc.subtotal, 54300);
  assert.equal(calc.discountTotal, 400);
  // 5% of 53900 = 2695
  assert.equal(calc.taxAmount, 2695);
  assert.equal(calc.extraFee, 500);
  // 53900 + 2695 + 500 = 57095
  assert.equal(calc.grandTotal, 57095);
  assert.equal(calc.paidAmount, 20000);
  assert.equal(calc.dueAmount, 37095);
  assert.equal(calc.status, 'partial');

  const fullPaid = calculateBusinessInvoiceTotals({
    items: [
      {
        productId: 'prod-test-1',
        title: 'زيت',
        unitName: 'قطعة',
        conversionFactor: 1,
        qty: 1,
        unitPrice: 1500,
        discount: 0,
      },
    ],
    taxRateBps: 0,
    extraFee: 0,
    paidAmount: 1500,
  });
  assert.equal(fullPaid.status, 'paid');
  assert.equal(fullPaid.dueAmount, 0);

  const creditSale = calculateBusinessInvoiceTotals({
    items: [
      {
        productId: 'prod-test-1',
        title: 'زيت',
        unitName: 'قطعة',
        conversionFactor: 1,
        qty: 1,
        unitPrice: 1500,
        discount: 0,
      },
    ],
    taxRateBps: 0,
    extraFee: 0,
    paidAmount: 0,
  });
  assert.equal(creditSale.status, 'credit');
  assert.equal(creditSale.dueAmount, 1500);
});

test('businessEngine: unit conversions and stock ledger reject negative stock unless policy explicitly allows it', () => {
  const cartonUnit = resolveProductUnit(sampleProduct, 'كرتون');
  assert.equal(cartonUnit.factorToBase, 12);
  assert.equal(cartonUnit.salePrice, 17400);

  // Selling 2 cartons = 24 pieces from 25 available -> succeeds cleanly, leaving 1 piece
  const okSale = applyStockMovementToProduct({
    product: sampleProduct,
    movementType: 'sale',
    unitQty: 2,
    conversionFactor: cartonUnit.factorToBase,
    unitName: cartonUnit.unitName,
    allowNegativeStock: false,
    referenceType: 'invoice',
    referenceId: 'inv-1',
    actorUserId: 'usr-1',
    actorName: 'التاجر',
    now: '2026-05-01T10:00:00.000Z',
  });
  assert.equal(okSale.ok, true);
  if (okSale.ok) {
    assert.equal(okSale.nextStockQty, 1);
    assert.equal(okSale.nextInStock, true);
    assert.equal(okSale.movement.qtyDelta, -24);
  }

  // Selling 3 cartons = 36 pieces from 25 available when allowNegativeStock=false -> rejected
  const blockedNeg = applyStockMovementToProduct({
    product: sampleProduct,
    movementType: 'sale',
    unitQty: 3,
    conversionFactor: cartonUnit.factorToBase,
    unitName: cartonUnit.unitName,
    allowNegativeStock: false,
    referenceType: 'invoice',
    referenceId: 'inv-2',
    actorUserId: 'usr-1',
    actorName: 'التاجر',
    now: '2026-05-01T10:01:00.000Z',
  });
  assert.equal(blockedNeg.ok, false);

  // When allowNegativeStock=true -> allowed
  const allowedNeg = applyStockMovementToProduct({
    product: sampleProduct,
    movementType: 'sale',
    unitQty: 3,
    conversionFactor: cartonUnit.factorToBase,
    unitName: cartonUnit.unitName,
    allowNegativeStock: true,
    referenceType: 'invoice',
    referenceId: 'inv-3',
    actorUserId: 'usr-1',
    actorName: 'التاجر',
    now: '2026-05-01T10:02:00.000Z',
  });
  assert.equal(allowedNeg.ok, true);
  if (allowedNeg.ok) {
    assert.equal(allowedNeg.nextStockQty, -11);
    assert.equal(allowedNeg.nextInStock, true);
  }
});

test('businessEngine: stocktake variance calculation, store RBAC, and CSV import/export safety', () => {
  const items = buildStocktakeItems(
    [sampleProduct],
    [{ productId: sampleProduct.id, actualQty: 22, reason: 'تلف جزئي' }]
  );
  assert.equal(items.length, 1);
  assert.equal(items[0].recordedQty, 25);
  assert.equal(items[0].actualQty, 22);
  assert.equal(items[0].varianceQty, -3);

  const cashierPerms = getDefaultStorePermissions('cashier');
  assert.equal(hasStorePermission({ storeRole: 'cashier', permissions: cashierPerms, active: true }, 'pos_sale'), true);
  assert.equal(hasStorePermission({ storeRole: 'cashier', permissions: cashierPerms, active: true }, 'manage_store_staff'), false);
  assert.equal(hasStorePermission({ storeRole: 'cashier', permissions: cashierPerms, active: false }, 'pos_sale'), false);
  assert.equal(hasStorePermission({ storeRole: 'owner', permissions: [], active: true }, 'manage_store_accounting'), true);

  const defaults = createDefaultStoreAccounts('st-test-1', '2026-05-01T10:00:00.000Z');
  assert.ok(defaults.length >= 10);
  assert.ok(defaults.some((a) => a.code === '1010' && a.accountType === 'asset'));
  assert.ok(defaults.some((a) => a.code === '2200' && a.accountType === 'liability'));
  assert.ok(defaults.some((a) => a.code === '3010' && a.accountType === 'equity'));

  // CSV formula neutralization
  assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), `"'=CMD|""/C calc""!A0"`);

  // CSV validation
  const goodCsv = validateImportedContactsCsv(
    'name,phone,contactType,companyName\nشركة سبأ,771234567,supplier,مؤسسة سبأ\nعلي صالح,733333333,customer,'
  );
  assert.equal(goodCsv.ok, true);
  if (goodCsv.ok) {
    assert.equal(goodCsv.contacts.length, 2);
    assert.equal(goodCsv.contacts[0].contactType, 'supplier');
  }

  const badCsv = validateImportedContactsCsv('title,amount\nTest,100');
  assert.equal(badCsv.ok, false);
});

test('businessEngine: offer lifecycle, wholesale tiers, trial balance, and financial report separation', () => {
  const offer: BusinessOffer = {
    id: 'off-1',
    storeId: 'st-test-1',
    productId: sampleProduct.id,
    productTitle: sampleProduct.title,
    title: 'عرض التوفير',
    offerPrice: 1300,
    originalPrice: 1500,
    maxQuantity: 10,
    soldQuantity: 10,
    startsAt: '2026-01-01T00:00:00.000Z',
    endsAt: '2030-01-01T00:00:00.000Z',
    status: 'active',
    publishedToStorefront: true,
    createdByUserId: 'usr-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  assert.equal(evaluateOfferEffectiveStatus(offer, sampleProduct, Date.parse('2026-06-01T00:00:00.000Z')), 'depleted');

  const activeOffer: BusinessOffer = { ...offer, soldQuantity: 2 };
  assert.equal(evaluateOfferEffectiveStatus(activeOffer, sampleProduct, Date.parse('2026-06-01T00:00:00.000Z')), 'active');
  assert.equal(evaluateOfferEffectiveStatus(activeOffer, sampleProduct, Date.parse('2031-01-01T00:00:00.000Z')), 'expired');

  const listing: WholesaleListing = {
    id: 'wl-1',
    sellerStoreId: 'st-test-1',
    sellerStoreName: sampleStore.name,
    productId: sampleProduct.id,
    productTitle: sampleProduct.title,
    productImage: '',
    unitName: 'كرتون',
    conversionFactor: 12,
    minOrderQty: 5,
    baseWholesalePrice: 16500,
    tiers: [
      { minQty: 10, unitPrice: 16000 },
      { minQty: 25, unitPrice: 15400 },
    ],
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  assert.equal(resolveWholesaleTierUnitPrice(listing, 5), 16500);
  assert.equal(resolveWholesaleTierUnitPrice(listing, 12), 16000);
  assert.equal(resolveWholesaleTierUnitPrice(listing, 30), 15400);

  const breakdown = calculateWholesaleOrderBreakdown({
    subtotal: 160000,
    requiresDelivery: true,
    deliveryFee: 2000,
    commissionPercent: 5,
  });
  assert.equal(breakdown.platformCommissionAmount, 8000);
  assert.equal(breakdown.sellerNetPayout, 152000);
  assert.equal(breakdown.buyerTotalPayable, 162000);

  const invoices: BusinessInvoice[] = [
    {
      id: 'inv-1',
      storeId: 'st-test-1',
      invoiceNumber: 'INV-00001',
      invoiceType: 'sale',
      contactName: 'عميل',
      items: [
        {
          productId: sampleProduct.id,
          title: sampleProduct.title,
          unitName: 'قطعة',
          conversionFactor: 1,
          qty: 2,
          baseQty: 2,
          unitPrice: 1500,
          discount: 0,
          lineTotal: 3000,
        },
        {
          productId: 'custom-srv-1',
          title: 'رسوم تغليف وخدمة خاصة',
          unitName: 'خدمة',
          conversionFactor: 1,
          qty: 1,
          baseQty: 1,
          unitPrice: 500,
          discount: 0,
          lineTotal: 500,
          isCustomItem: true,
        },
      ],
      subtotal: 3500,
      discountTotal: 0,
      taxRateBps: 0,
      taxAmount: 0,
      extraFee: 0,
      grandTotal: 3500,
      paidAmount: 3500,
      dueAmount: 0,
      paymentMethod: 'cod',
      status: 'paid',
      payments: [],
      createdByUserId: 'usr-1',
      createdByName: 'التاجر',
      createdAt: '2026-05-01T10:00:00.000Z',
      updatedAt: '2026-05-01T10:00:00.000Z',
    },
  ];
  const expenses: BusinessExpense[] = [
    {
      id: 'exp-1',
      storeId: 'st-test-1',
      category: 'إيجار',
      title: 'كهرباء',
      amount: 500,
      accountId: 'acc-1',
      paymentMethod: 'cod',
      expenseDate: '2026-05-02T10:00:00.000Z',
      createdByUserId: 'usr-1',
      createdByName: 'التاجر',
      createdAt: '2026-05-02T10:00:00.000Z',
    },
  ];
  const platformOrders: PlatformOrder[] = [
    {
      id: 'ord-1',
      trackingCode: 'WSL-1001',
      customerId: 'usr-2',
      customerName: 'عميل',
      customerPhone: '777777777',
      storeId: 'st-test-1',
      storeName: sampleStore.name,
      vendorType: 'store',
      pickupGovernorate: 'صنعاء',
      pickupDistrict: 'السبعين',
      dropoffGovernorate: 'صنعاء',
      dropoffDistrict: 'حدة',
      dropoffAddress: 'شارع حدة',
      coordinates: { pickupLat: 15.3, pickupLng: 44.2, dropoffLat: 15.3, dropoffLng: 44.2, driverProgress: 0 },
      items: [{ productId: sampleProduct.id, title: sampleProduct.title, qty: 1, unitPrice: 1500 }],
      paymentMethod: 'cod',
      status: 'delivered',
      financials: {
        orderSubtotal: 1500,
        deliveryFee: 1200,
        totalCustomerPayable: 2700,
        platformCommissionRate: 8,
        deliveryCommissionRate: 15,
        platformOrderCommission: 120,
        platformDeliveryShare: 180,
        totalPlatformRevenue: 300,
        merchantNetPayout: 1380,
        driverNetEarnings: 1020,
      },
      settlementStatus: 'verified',
      createdAt: '2026-05-03T10:00:00.000Z',
      updatedAt: '2026-05-03T10:00:00.000Z',
    },
  ];
  const contacts: BusinessContact[] = [];
  const report = computeStoreFinancialSummary({
    store: sampleStore,
    invoices,
    expenses,
    platformOrders,
    products: [sampleProduct],
    contacts,
  });
  assert.equal(report.directSalesTotal, 3500);
  assert.equal(report.platformOrdersSubtotal, 1500);
  assert.equal(report.platformOrdersDeliveryFees, 1200);
  assert.equal(report.platformOrdersCommission, 120);
  assert.equal(report.platformOrdersMerchantNet, 1380);
  assert.equal(report.expensesTotal, 500);
  // Custom item does not break COGS calculation for catalog products
  assert.equal(report.estimatedCogsForInvoices, 2400);

  // Trial Balance verification (balanced double-entry & imbalance detection)
  const accounts = createDefaultStoreAccounts('st-test-1', '2026-05-01T10:00:00.000Z');
  const cashAcc = accounts.find((a) => a.code === '1010')!;
  const revAcc = accounts.find((a) => a.code === '4010')!;
  const vatAcc = accounts.find((a) => a.code === '2200')!;

  const balancedTrial = computeTrialBalance(accounts, [
    {
      id: 'e1',
      storeId: 'st-test-1',
      accountId: cashAcc.id,
      accountName: cashAcc.name,
      direction: 'debit',
      amount: 10500,
      description: 'مبيعات نقدية شاملة الضريبة',
      sourceType: 'invoice',
      sourceId: 'inv-tb-1',
      createdByUserId: 'usr-1',
      createdByName: 'التاجر',
      createdAt: '2026-05-01T10:00:00.000Z',
    },
    {
      id: 'e2',
      storeId: 'st-test-1',
      accountId: revAcc.id,
      accountName: revAcc.name,
      direction: 'credit',
      amount: 10000,
      description: 'صافي إيراد المبيعات',
      sourceType: 'invoice',
      sourceId: 'inv-tb-1',
      createdByUserId: 'usr-1',
      createdByName: 'التاجر',
      createdAt: '2026-05-01T10:00:00.000Z',
    },
    {
      id: 'e3',
      storeId: 'st-test-1',
      accountId: vatAcc.id,
      accountName: vatAcc.name,
      direction: 'credit',
      amount: 500,
      description: 'ضريبة مبيعات محصلة',
      sourceType: 'invoice',
      sourceId: 'inv-tb-1',
      createdByUserId: 'usr-1',
      createdByName: 'التاجر',
      createdAt: '2026-05-01T10:00:00.000Z',
    },
  ]);
  assert.equal(balancedTrial.isBalanced, true);
  assert.equal(balancedTrial.totalDebits, 10500);
  assert.equal(balancedTrial.totalCredits, 10500);
  assert.equal(balancedTrial.difference, 0);

  const unbalancedTrial = computeTrialBalance(accounts, [
    {
      id: 'e4',
      storeId: 'st-test-1',
      accountId: cashAcc.id,
      accountName: cashAcc.name,
      direction: 'debit',
      amount: 5000,
      description: 'قيد غير متوازن',
      sourceType: 'manual_journal',
      sourceId: 'man-tb-1',
      createdByUserId: 'usr-1',
      createdByName: 'التاجر',
      createdAt: '2026-05-01T10:00:00.000Z',
    },
  ]);
  assert.equal(unbalancedTrial.isBalanced, false);
  assert.equal(unbalancedTrial.difference, 5000);
});

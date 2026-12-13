import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleJpegPagesToPdfBytes,
  buildBusinessInvoicePdfSpec,
  buildContactStatementPdfSpec,
  buildCraftServicesReportPdfSpec,
  buildCustomerOrdersSummaryPdfSpec,
  buildDocumentWhatsAppText,
  buildFinancialReportPdfSpec,
  buildMerchantSalesReportPdfSpec,
  buildStoreTrialBalancePdfSpec,
  buildWalletStatementPdfSpec,
  buildWhatsAppUrl,
  formatYemenWhatsAppPhone,
} from './pdfExport';
import type {
  BusinessContact,
  BusinessInvoice,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  StoreVendor,
  WalletTransaction,
} from '../types/platform';
import type { StoreFinancialSummary, TrialBalanceReport } from './businessEngine';

test('Yemen WhatsApp phone normalization handles local, 07, 967 and +967 formats', () => {
  assert.equal(formatYemenWhatsAppPhone('771223344'), '967771223344');
  assert.equal(formatYemenWhatsAppPhone('0771223344'), '967771223344');
  assert.equal(formatYemenWhatsAppPhone('+967 77-122-3344'), '967771223344');
  assert.equal(formatYemenWhatsAppPhone('00967771223344'), '967771223344');
  assert.equal(formatYemenWhatsAppPhone('123'), '');
  assert.equal(formatYemenWhatsAppPhone(''), '');
});

test('assembleJpegPagesToPdfBytes outputs valid multi-page %PDF-1.4 binary with xref and EOF', () => {
  const fakeJpeg1 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const fakeJpeg2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x01, 0x02, 0xff, 0xd9]);
  const pdf = assembleJpegPagesToPdfBytes([
    { jpegBytes: fakeJpeg1, widthPx: 1240, heightPx: 1754 },
    { jpegBytes: fakeJpeg2, widthPx: 1240, heightPx: 1754 },
  ]);

  const text = new TextDecoder('latin1').decode(pdf);
  assert.ok(text.startsWith('%PDF-1.4\n'), 'PDF must start with %PDF-1.4 header');
  assert.ok(text.includes('/Type /Catalog /Pages 2 0 R'), 'PDF must include catalog');
  assert.ok(text.includes('/Count 2'), 'PDF must declare 2 pages');
  assert.ok(text.includes('/Im1 Do'), 'Page 1 must reference Im1');
  assert.ok(text.includes('/Im2 Do'), 'Page 2 must reference Im2');
  assert.ok(text.includes('\nxref\n0 9\n'), 'PDF must contain 9-entry xref table (2 + 2*3 + 1)');
  assert.ok(text.endsWith('%%EOF'), 'PDF must end with %%EOF');
});

test('Document specs build invoice, contact ledger statement, financial report & WhatsApp URL accurately', () => {
  const store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district' | 'businessSettings'> = {
    id: 'st-1',
    name: 'متجر سبأ التجاري',
    governorate: 'أمانة العاصمة',
    district: 'السبعين',
  };

  const inv: BusinessInvoice = {
    id: 'binv-1',
    storeId: 'st-1',
    invoiceNumber: 'INV-00015',
    invoiceType: 'sale',
    contactId: 'cnt-1',
    contactName: 'سوبرماركت الوحدة',
    contactPhone: '771223344',
    items: [
      {
        productId: 'p1',
        title: 'أرز بسمتي 5 كجم',
        unitName: 'كيس',
        conversionFactor: 1,
        qty: 3,
        baseQty: 3,
        unitPrice: 4500,
        discount: 0,
        lineTotal: 13500,
      },
    ],
    subtotal: 13500,
    discountTotal: 500,
    taxRateBps: 0,
    taxAmount: 0,
    extraFee: 0,
    grandTotal: 13000,
    paidAmount: 5000,
    dueAmount: 8000,
    paymentMethod: 'cod',
    status: 'partial',
    payments: [],
    createdByUserId: 'u1',
    createdByName: 'أحمد التاجر',
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  };

  const invSpec = buildBusinessInvoicePdfSpec(inv, store);
  assert.equal(invSpec.fileName, 'INV-00015.pdf');
  assert.equal(invSpec.rows.length, 1);
  assert.equal(invSpec.whatsappDefaultPhone, '771223344');

  const waText = buildDocumentWhatsAppText(invSpec);
  assert.ok(waText.includes('INV-00015'));
  assert.ok(waText.includes('متجر سبأ التجاري'));
  const waUrl = buildWhatsAppUrl(invSpec.whatsappDefaultPhone, waText);
  assert.ok(waUrl.startsWith('https://wa.me/967771223344?text='));

  const contact: BusinessContact = {
    id: 'cnt-1',
    storeId: 'st-1',
    contactType: 'customer',
    name: 'سوبرماركت الوحدة',
    phone: '771223344',
    receivableBalance: 8000,
    payableBalance: 0,
    active: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  };
  const stmtSpec = buildContactStatementPdfSpec(store, contact, [inv]);
  // Should show invoice line + upfront paid line = 2 ledger rows, ending balance = 8000
  assert.equal(stmtSpec.rows.length, 2);
  assert.equal(stmtSpec.rows[1].balance, '8,000 ر.ي');

  const summary: StoreFinancialSummary = {
    directSalesTotal: 13000,
    directSalesCollected: 5000,
    directSalesCashCollected: 3000,
    directSalesWalletCollected: 2000,
    directSalesReceivables: 8000,
    salesReturnsTotal: 0,
    purchasesTotal: 9000,
    purchasesPaid: 9000,
    supplierPayables: 0,
    expensesTotal: 1200,
    expensesCashTotal: 1200,
    expensesWalletTotal: 0,
    platformOrdersSubtotal: 10000,
    platformOrdersDeliveryFees: 1500,
    platformOrdersCommission: 1000,
    platformOrdersMerchantNet: 9000,
    estimatedCogsForInvoices: 9500,
    grossOperatingSurplusOrDeficit: 11800,
    documentedGrossMarginNote: 'مؤشر موثق بناءً على تكلفة الشراء',
  };
  const finSpec = buildFinancialReportPdfSpec(store, summary, '2026-11-01', '2026-11-24', []);
  assert.equal(finSpec.kind, 'report');
  assert.ok(finSpec.rows.some((r) => String(r.amount).includes('9,000')));

  const user: Pick<
    PlatformUser,
    'id' | 'name' | 'phone' | 'role' | 'walletBalance' | 'preferredWallet' | 'walletNumber' | 'governorate' | 'district'
  > = {
    id: 'usr-1',
    name: 'كابتن علي',
    phone: '770001122',
    role: 'driver',
    walletBalance: 14500,
    preferredWallet: 'jaib',
    walletNumber: '770001122',
    governorate: 'صنعاء',
    district: 'السبعين',
  };
  const txs: WalletTransaction[] = [
    {
      id: 'tx-1',
      actorUserId: 'usr-1',
      fromUser: 'منصة كنز اليمن',
      toUser: 'كابتن علي',
      walletProvider: 'jaib',
      referenceCode: 'REF-101',
      amount: 14500,
      txType: 'driver_settlement',
      status: 'verified',
      createdAt: '2026-11-22T09:00:00.000Z',
    },
  ];
  const walSpec = buildWalletStatementPdfSpec(user, txs);
  assert.equal(walSpec.rows.length, 1);
  assert.equal(walSpec.whatsappDefaultPhone, '770001122');

  // Trial Balance PDF spec
  const trial: TrialBalanceReport = {
    rows: [
      {
        accountId: 'acc-1',
        code: '1010',
        name: 'الصندوق النقدي',
        accountType: 'asset',
        debitTotal: 15000,
        creditTotal: 0,
        closingBalance: 15000,
      },
      {
        accountId: 'acc-2',
        code: '4010',
        name: 'إيرادات المبيعات',
        accountType: 'revenue',
        debitTotal: 0,
        creditTotal: 15000,
        closingBalance: 15000,
      },
    ],
    totalDebits: 15000,
    totalCredits: 15000,
    difference: 0,
    isBalanced: true,
    entryCount: 2,
  };
  const tbSpec = buildStoreTrialBalancePdfSpec(store, trial);
  assert.equal(tbSpec.fileName, 'trial-balance-st-1.pdf');
  assert.equal(tbSpec.rows.length, 2);
  assert.ok(tbSpec.subtitle?.includes('متوازن'));

  // Merchant, Craftsman & Customer PDF specs
  const prod: ProductItem = {
    id: 'prd-1',
    storeId: 'st-1',
    title: 'قهوة عربية',
    description: 'فاخرة',
    price: 5000,
    unitLabel: 'كجم',
    category: 'بن',
    image: '',
    inStock: true,
    estimatedDurationMinutes: 60,
  };
  const ord: PlatformOrder = {
    id: 'ord-1',
    trackingCode: 'WSL-9001',
    customerId: 'usr-1',
    customerName: 'عميل',
    customerPhone: '770001122',
    storeId: 'st-1',
    storeName: store.name,
    vendorType: 'store',
    pickupGovernorate: 'صنعاء',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'صنعاء',
    dropoffDistrict: 'حدة',
    dropoffAddress: 'حدة',
    coordinates: { pickupLat: 15.3, pickupLng: 44.2, dropoffLat: 15.3, dropoffLng: 44.2, driverProgress: 0 },
    items: [{ productId: 'prd-1', title: 'قهوة عربية', qty: 2, unitPrice: 5000 }],
    paymentMethod: 'cod',
    status: 'delivered',
    financials: {
      orderSubtotal: 10000,
      deliveryFee: 1000,
      totalCustomerPayable: 11000,
      platformCommissionRate: 8,
      deliveryCommissionRate: 15,
      platformOrderCommission: 800,
      platformDeliveryShare: 150,
      totalPlatformRevenue: 950,
      merchantNetPayout: 9200,
      driverNetEarnings: 850,
    },
    settlementStatus: 'verified',
    createdAt: '2026-11-22T10:00:00.000Z',
    updatedAt: '2026-11-22T10:00:00.000Z',
  };

  const merSpec = buildMerchantSalesReportPdfSpec(store, [ord], [prod]);
  assert.equal(merSpec.rows.length, 1);
  assert.ok(merSpec.totals?.[0].value.includes('9,200'));

  const craftSpec = buildCraftServicesReportPdfSpec(store, [prod], [], [ord]);
  assert.equal(craftSpec.rows.length, 1);
  assert.equal(craftSpec.rows[0].duration, '60 د');

  const custSpec = buildCustomerOrdersSummaryPdfSpec(user, [ord]);
  assert.equal(custSpec.rows.length, 1);
  assert.ok(custSpec.totals?.[0].value.includes('11,000'));
});

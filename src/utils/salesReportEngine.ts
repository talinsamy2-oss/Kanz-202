import type {
  CurrencyConfig,
  PlatformOrder,
  ProductItem,
  StorageRequest,
  StoreVendor,
  SupportedCurrencyCode,
} from '../types/platform';
import {
  CURRENCY_META,
  convertFromBaseYer,
  formatCurrencyAmount,
  normalizeCurrencyCode,
} from './currencyEngine';
import { WALLET_LABELS } from './commissionEngine';

export type SalesReportDatePreset = 'today' | '7d' | '30d' | 'all' | 'custom';

export interface SalesReportProductRow {
  productId: string;
  title: string;
  category: string;
  qtySold: number;
  grossRevenueYer: number;
  estimatedCostYer: number | null;
  estimatedProfitYer: number | null;
  currentStockQty: number;
  minStock: number;
  isService: boolean;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock' | 'service';
}

export interface SalesReportCategoryRow {
  category: string;
  unitsSold: number;
  grossRevenueYer: number;
  sharePercent: number;
}

export interface SalesReportCurrencyRow {
  currency: SupportedCurrencyCode;
  labelAr: string;
  orderCount: number;
  grossBaseYer: number;
  nativeOrdersTotal: number;
}

export interface SalesReportPaymentRow {
  method: string;
  labelAr: string;
  orderCount: number;
  grossBaseYer: number;
  sharePercent: number;
}

export interface ComprehensiveSalesReport {
  currency: SupportedCurrencyCode;
  currencySymbol: string;
  totalOrders: number;
  deliveredOrders: number;
  activeOrders: number;
  cancelledOrders: number;
  fulfillmentRatePercent: number;
  grossSalesYer: number;
  deliveryFeesYer: number;
  platformCommissionYer: number;
  netMerchantRevenueYer: number;
  averageOrderValueYer: number;
  totalCustomerPayableYer: number;
  converted: {
    grossSales: number;
    deliveryFees: number;
    platformCommission: number;
    netMerchantRevenue: number;
    averageOrderValue: number;
    totalCustomerPayable: number;
  };
  currencyBreakdown: SalesReportCurrencyRow[];
  paymentMethodBreakdown: SalesReportPaymentRow[];
  topProducts: SalesReportProductRow[];
  categoryBreakdown: SalesReportCategoryRow[];
  inventoryHealth: {
    totalSkus: number;
    totalUnitsInStock: number;
    stockRetailValueYer: number;
    stockCostValueYer: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  storageHealth: {
    totalRequests: number;
    pendingCount: number;
    assignedCount: number;
    fulfilledCount: number;
    totalUnitsRequested: number;
  };
}

export function resolveReportDateBounds(
  preset: SalesReportDatePreset,
  customFrom?: string,
  customTo?: string,
  nowMs: number = Date.now()
): { fromMs?: number; toMs?: number } {
  if (preset === 'all') return {};
  const nowDate = new Date(nowMs);
  const todayStr = nowDate.toISOString().slice(0, 10);
  if (preset === 'today') {
    return {
      fromMs: Date.parse(`${todayStr}T00:00:00.000Z`),
      toMs: Date.parse(`${todayStr}T23:59:59.999Z`),
    };
  }
  if (preset === '7d') {
    const startDate = new Date(nowMs - 6 * 86400_000).toISOString().slice(0, 10);
    return {
      fromMs: Date.parse(`${startDate}T00:00:00.000Z`),
      toMs: Date.parse(`${todayStr}T23:59:59.999Z`),
    };
  }
  if (preset === '30d') {
    const startDate = new Date(nowMs - 29 * 86400_000).toISOString().slice(0, 10);
    return {
      fromMs: Date.parse(`${startDate}T00:00:00.000Z`),
      toMs: Date.parse(`${todayStr}T23:59:59.999Z`),
    };
  }
  return {
    fromMs: customFrom ? Date.parse(`${customFrom}T00:00:00.000Z`) : undefined,
    toMs: customTo ? Date.parse(`${customTo}T23:59:59.999Z`) : undefined,
  };
}

export function buildComprehensiveSalesReport(params: {
  orders: PlatformOrder[];
  products: ProductItem[];
  storageRequests?: StorageRequest[];
  storeId?: string;
  currency?: SupportedCurrencyCode;
  currencyConfig?: CurrencyConfig | null;
  fromMs?: number;
  toMs?: number;
}): ComprehensiveSalesReport {
  const currency = normalizeCurrencyCode(params.currency || 'YER');
  const storeFilteredOrders = params.storeId
    ? params.orders.filter((o) => o.storeId === params.storeId)
    : params.orders;

  const ordersInWindow = storeFilteredOrders.filter((o) => {
    const ts = Date.parse(o.createdAt);
    if (params.fromMs && !Number.isNaN(ts) && ts < params.fromMs) return false;
    if (params.toMs && !Number.isNaN(ts) && ts > params.toMs) return false;
    return true;
  });

  const scopedProducts = params.storeId
    ? params.products.filter((p) => p.storeId === params.storeId)
    : params.products;
  const productById = new Map(scopedProducts.map((p) => [p.id, p]));

  const scopedStorage = (params.storageRequests || []).filter((r) =>
    params.storeId ? r.storeId === params.storeId : true
  );

  const validOrders = ordersInWindow.filter((o) => o.status !== 'cancelled');
  const deliveredOrders = validOrders.filter((o) => o.status === 'delivered').length;
  const cancelledOrders = ordersInWindow.filter((o) => o.status === 'cancelled').length;
  const activeOrders = Math.max(0, validOrders.length - deliveredOrders);

  const grossSalesYer = validOrders.reduce(
    (s, o) => s + (o.financials?.orderSubtotal || 0),
    0
  );
  const deliveryFeesYer = validOrders.reduce(
    (s, o) => s + (o.financials?.deliveryFee || 0),
    0
  );
  const platformCommissionYer = validOrders.reduce(
    (s, o) => s + (o.financials?.platformOrderCommission || 0),
    0
  );
  const netMerchantRevenueYer = validOrders.reduce(
    (s, o) => s + (o.financials?.merchantNetPayout || 0),
    0
  );
  const totalCustomerPayableYer = validOrders.reduce(
    (s, o) => s + (o.financials?.totalCustomerPayable || 0),
    0
  );
  const averageOrderValueYer =
    validOrders.length > 0 ? Math.round(grossSalesYer / validOrders.length) : 0;
  const fulfillmentRatePercent =
    ordersInWindow.length > 0
      ? Math.round((deliveredOrders / ordersInWindow.length) * 100)
      : 0;

  // Multi-currency breakdown
  const currMap = new Map<
    SupportedCurrencyCode,
    { orderCount: number; grossBaseYer: number; nativeOrdersTotal: number }
  >();
  for (const ord of validOrders) {
    const code = normalizeCurrencyCode(ord.currencyCode || 'YER');
    const prev = currMap.get(code) || {
      orderCount: 0,
      grossBaseYer: 0,
      nativeOrdersTotal: 0,
    };
    const baseSub = ord.financials?.orderSubtotal || 0;
    const nativeVal =
      typeof ord.displayTotal === 'number' && ord.displayTotal > 0
        ? ord.displayTotal
        : convertFromBaseYer(
            ord.financials?.totalCustomerPayable || baseSub,
            code,
            params.currencyConfig
          );
    prev.orderCount += 1;
    prev.grossBaseYer += baseSub;
    prev.nativeOrdersTotal = Math.round((prev.nativeOrdersTotal + nativeVal) * 100) / 100;
    currMap.set(code, prev);
  }
  const currencyBreakdown: SalesReportCurrencyRow[] = Array.from(currMap.entries())
    .map(([code, data]) => ({
      currency: code,
      labelAr: CURRENCY_META[code].labelAr,
      orderCount: data.orderCount,
      grossBaseYer: data.grossBaseYer,
      nativeOrdersTotal: data.nativeOrdersTotal,
    }))
    .sort((a, b) => b.grossBaseYer - a.grossBaseYer);

  // Payment methods breakdown
  const payMap = new Map<string, { orderCount: number; grossBaseYer: number }>();
  for (const ord of validOrders) {
    const method = ord.paymentMethod || 'cod';
    const prev = payMap.get(method) || { orderCount: 0, grossBaseYer: 0 };
    prev.orderCount += 1;
    prev.grossBaseYer += ord.financials?.orderSubtotal || 0;
    payMap.set(method, prev);
  }
  const paymentMethodBreakdown: SalesReportPaymentRow[] = Array.from(payMap.entries())
    .map(([method, data]) => ({
      method,
      labelAr: WALLET_LABELS[method] || method,
      orderCount: data.orderCount,
      grossBaseYer: data.grossBaseYer,
      sharePercent:
        grossSalesYer > 0
          ? Math.round((data.grossBaseYer / grossSalesYer) * 100)
          : 0,
    }))
    .sort((a, b) => b.grossBaseYer - a.grossBaseYer);

  // Top products & categories
  const prodAgg = new Map<
    string,
    { title: string; category: string; qtySold: number; grossRevenueYer: number }
  >();
  const catAgg = new Map<string, { unitsSold: number; grossRevenueYer: number }>();

  for (const ord of validOrders) {
    for (const item of ord.items || []) {
      const prod = productById.get(item.productId);
      const catName = prod?.category || 'أصناف متنوعة';
      const lineRev = Math.round((item.unitPrice || 0) * (item.qty || 0));
      const prevP = prodAgg.get(item.productId) || {
        title: item.title || prod?.title || item.productId,
        category: catName,
        qtySold: 0,
        grossRevenueYer: 0,
      };
      prevP.qtySold += item.qty || 0;
      prevP.grossRevenueYer += lineRev;
      prodAgg.set(item.productId, prevP);

      const prevC = catAgg.get(catName) || { unitsSold: 0, grossRevenueYer: 0 };
      prevC.unitsSold += item.qty || 0;
      prevC.grossRevenueYer += lineRev;
      catAgg.set(catName, prevC);
    }
  }

  const topProducts: SalesReportProductRow[] = Array.from(prodAgg.entries())
    .map(([productId, data]) => {
      const prod = productById.get(productId);
      const isSvc = Boolean(prod?.isService);
      const qty = Math.round(prod?.stockQty ?? (prod?.inStock ? 10 : 0));
      const min = Math.round(prod?.minStock ?? 5);
      const stockStatus: SalesReportProductRow['stockStatus'] = isSvc
        ? 'service'
        : !prod?.inStock || qty <= 0
          ? 'out_of_stock'
          : qty <= min
            ? 'low_stock'
            : 'in_stock';
      const unitCost = prod?.purchasePrice;
      const estimatedCostYer =
        typeof unitCost === 'number' && unitCost >= 0
          ? Math.round(unitCost * data.qtySold)
          : null;
      const estimatedProfitYer =
        estimatedCostYer !== null ? data.grossRevenueYer - estimatedCostYer : null;
      return {
        productId,
        title: data.title,
        category: data.category,
        qtySold: data.qtySold,
        grossRevenueYer: data.grossRevenueYer,
        estimatedCostYer,
        estimatedProfitYer,
        currentStockQty: qty,
        minStock: min,
        isService: isSvc,
        stockStatus,
      };
    })
    .sort((a, b) => b.grossRevenueYer - a.grossRevenueYer);

  const totalCatRev = Array.from(catAgg.values()).reduce(
    (s, c) => s + c.grossRevenueYer,
    0
  );
  const categoryBreakdown: SalesReportCategoryRow[] = Array.from(catAgg.entries())
    .map(([category, data]) => ({
      category,
      unitsSold: data.unitsSold,
      grossRevenueYer: data.grossRevenueYer,
      sharePercent:
        totalCatRev > 0
          ? Math.round((data.grossRevenueYer / totalCatRev) * 100)
          : 0,
    }))
    .sort((a, b) => b.grossRevenueYer - a.grossRevenueYer);

  // Inventory health
  const physicalProducts = scopedProducts.filter((p) => !p.isService);
  let totalUnitsInStock = 0;
  let stockRetailValueYer = 0;
  let stockCostValueYer = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const p of physicalProducts) {
    const qty = Math.max(0, Math.round(p.stockQty ?? 0));
    const min = Math.max(0, Math.round(p.minStock ?? 5));
    totalUnitsInStock += qty;
    stockRetailValueYer += qty * (p.price || 0);
    stockCostValueYer += qty * (p.purchasePrice ?? p.price * 0.7);
    if (!p.inStock || qty <= 0) {
      outOfStockCount += 1;
    } else if (qty <= min) {
      lowStockCount += 1;
    }
  }

  // Storage request health
  const storageHealth = {
    totalRequests: scopedStorage.length,
    pendingCount: scopedStorage.filter((r) => r.status === 'pending').length,
    assignedCount: scopedStorage.filter(
      (r) => r.status === 'assigned' || r.status === 'approved'
    ).length,
    fulfilledCount: scopedStorage.filter((r) => r.status === 'fulfilled').length,
    totalUnitsRequested: scopedStorage.reduce(
      (s, r) => s + (r.requestedQty || 0),
      0
    ),
  };

  return {
    currency,
    currencySymbol: CURRENCY_META[currency].symbol,
    totalOrders: ordersInWindow.length,
    deliveredOrders,
    activeOrders,
    cancelledOrders,
    fulfillmentRatePercent,
    grossSalesYer,
    deliveryFeesYer,
    platformCommissionYer,
    netMerchantRevenueYer,
    averageOrderValueYer,
    totalCustomerPayableYer,
    converted: {
      grossSales: convertFromBaseYer(grossSalesYer, currency, params.currencyConfig),
      deliveryFees: convertFromBaseYer(deliveryFeesYer, currency, params.currencyConfig),
      platformCommission: convertFromBaseYer(
        platformCommissionYer,
        currency,
        params.currencyConfig
      ),
      netMerchantRevenue: convertFromBaseYer(
        netMerchantRevenueYer,
        currency,
        params.currencyConfig
      ),
      averageOrderValue: convertFromBaseYer(
        averageOrderValueYer,
        currency,
        params.currencyConfig
      ),
      totalCustomerPayable: convertFromBaseYer(
        totalCustomerPayableYer,
        currency,
        params.currencyConfig
      ),
    },
    currencyBreakdown,
    paymentMethodBreakdown,
    topProducts,
    categoryBreakdown,
    inventoryHealth: {
      totalSkus: physicalProducts.length,
      totalUnitsInStock,
      stockRetailValueYer: Math.round(stockRetailValueYer),
      stockCostValueYer: Math.round(stockCostValueYer),
      lowStockCount,
      outOfStockCount,
    },
    storageHealth,
  };
}

export function buildComprehensiveSalesCsv(
  report: ComprehensiveSalesReport,
  scopeTitle: string,
  currencyConfig?: CurrencyConfig | null
): string {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return `"${s.replace(/"/g, '""')}"`;
  };
  const fmt = (yer: number) =>
    formatCurrencyAmount(yer, report.currency, currencyConfig);

  const lines: string[] = [];
  lines.push([esc('تقرير المبيعات الشامل'), esc(scopeTitle), esc(`العملة: ${report.currency}`)].join(','));
  lines.push([esc('إجمالي الطلبات'), report.totalOrders, esc('طلبات مسلمة'), report.deliveredOrders].join(','));
  lines.push([esc('إجمالي المبيعات'), esc(fmt(report.grossSalesYer)), esc('صافي المستحق'), esc(fmt(report.netMerchantRevenueYer))].join(','));
  lines.push([esc('عمولة المنصة'), esc(fmt(report.platformCommissionYer)), esc('رسوم التوصيل'), esc(fmt(report.deliveryFeesYer))].join(','));
  lines.push('');
  lines.push([esc('الصنف'), esc('القسم'), esc('الكمية المباعة'), esc('الإيراد'), esc('المخزون الحالي')].join(','));
  for (const row of report.topProducts) {
    lines.push([
      esc(row.title),
      esc(row.category),
      row.qtySold,
      esc(fmt(row.grossRevenueYer)),
      row.isService ? esc('خدمة') : row.currentStockQty,
    ].join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function summarizeStoreSalesForAdmin(params: {
  stores: StoreVendor[];
  orders: PlatformOrder[];
}) {
  return params.stores.map((st) => {
    const storeOrds = params.orders.filter(
      (o) => o.storeId === st.id && o.status !== 'cancelled'
    );
    const grossYer = storeOrds.reduce((s, o) => s + (o.financials?.orderSubtotal || 0), 0);
    const commissionYer = storeOrds.reduce(
      (s, o) => s + (o.financials?.platformOrderCommission || 0),
      0
    );
    const netYer = storeOrds.reduce((s, o) => s + (o.financials?.merchantNetPayout || 0), 0);
    return {
      storeId: st.id,
      storeName: st.name,
      vendorType: st.vendorType,
      orderCount: storeOrds.length,
      grossYer,
      commissionYer,
      netYer,
    };
  }).sort((a, b) => b.grossYer - a.grossYer);
}

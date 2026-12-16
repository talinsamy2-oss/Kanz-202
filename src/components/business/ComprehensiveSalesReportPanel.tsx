import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  FileText,
  Package,
  TrendingUp,
} from 'lucide-react';
import type {
  CommissionConfig,
  PlatformOrder,
  ProductItem,
  StorageRequest,
  StoreVendor,
  SupportedCurrencyCode,
} from '../../types/platform';
import {
  CURRENCY_META,
  formatCurrencyAmount,
  sanitizeCurrencyConfig,
  DEFAULT_CURRENCY_CONFIG,
} from '../../utils/currencyEngine';
import {
  buildComprehensiveSalesCsv,
  buildComprehensiveSalesReport,
  resolveReportDateBounds,
  summarizeStoreSalesForAdmin,
  type SalesReportDatePreset,
} from '../../utils/salesReportEngine';

interface ComprehensiveSalesReportPanelProps {
  orders: PlatformOrder[];
  products: ProductItem[];
  storageRequests?: StorageRequest[];
  stores?: StoreVendor[];
  config: CommissionConfig;
  activeCurrency: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
  scopeStoreId?: string;
  scopeTitle?: string;
  onExportPdf?: () => void;
  allowStoreFilter?: boolean;
}

export const ComprehensiveSalesReportPanel: React.FC<
  ComprehensiveSalesReportPanelProps
> = ({
  orders,
  products,
  storageRequests = [],
  stores = [],
  config,
  activeCurrency,
  onChangeCurrency,
  scopeStoreId,
  scopeTitle = 'تقرير المبيعات الشامل',
  onExportPdf,
  allowStoreFilter = false,
}) => {
  const currencyConfig = useMemo(
    () => sanitizeCurrencyConfig(config.currencyConfig, DEFAULT_CURRENCY_CONFIG),
    [config.currencyConfig]
  );
  const enabledCurrencies = currencyConfig.enabledCurrencies || ['YER'];
  const [reportCurrency, setReportCurrency] =
    useState<SupportedCurrencyCode>(activeCurrency);
  const [datePreset, setDatePreset] = useState<SalesReportDatePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [selectedStoreId, setSelectedStoreId] = useState<string>(
    scopeStoreId || 'all'
  );

  const effectiveStoreId = scopeStoreId
    ? scopeStoreId
    : selectedStoreId !== 'all'
      ? selectedStoreId
      : undefined;

  const currentCurrency: SupportedCurrencyCode = enabledCurrencies.includes(
    reportCurrency
  )
    ? reportCurrency
    : activeCurrency;

  const fmt = (yer: number) =>
    formatCurrencyAmount(yer, currentCurrency, currencyConfig, {
      compactDecimals: true,
    });

  const bounds = useMemo(
    () => resolveReportDateBounds(datePreset, customFrom, customTo),
    [datePreset, customFrom, customTo]
  );

  const report = useMemo(
    () =>
      buildComprehensiveSalesReport({
        orders,
        products,
        storageRequests,
        storeId: effectiveStoreId,
        currency: currentCurrency,
        currencyConfig,
        fromMs: bounds.fromMs,
        toMs: bounds.toMs,
      }),
    [
      orders,
      products,
      storageRequests,
      effectiveStoreId,
      currentCurrency,
      currencyConfig,
      bounds,
    ]
  );

  const storeBreakdown = useMemo(() => {
    if (!allowStoreFilter || stores.length === 0 || effectiveStoreId) return [];
    return summarizeStoreSalesForAdmin({ stores, orders });
  }, [allowStoreFilter, stores, orders, effectiveStoreId]);

  const handleDownloadCsv = () => {
    const csv = buildComprehensiveSalesCsv(report, scopeTitle, currencyConfig);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kanz-sales-report-${currentCurrency.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      data-testid="comprehensive-sales-report"
      className="space-y-5"
      dir="rtl"
    >
      {/* Controls Bar */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#121619]">
            <BarChart3 className="w-4 h-4 text-[#0E7C5B]" />
            <span>{scopeTitle}</span>
          </div>
          <p className="text-xs text-[#4B5563]">
            تحليل حي للمبيعات والعملات المتعددة وصافي المستحق وحركة المخزون
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {allowStoreFilter && stores.length > 0 && (
            <select
              aria-label="تصفية التقرير حسب المتجر"
              value={selectedStoreId}
              onChange={(e) => setSelectedStoreId(e.target.value)}
              className="h-9 px-3 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
            >
              <option value="all">جميع المتاجر ({stores.length})</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="عملة التقرير"
            data-testid="sales-report-currency"
            value={currentCurrency}
            onChange={(e) => {
              const next = e.target.value as SupportedCurrencyCode;
              setReportCurrency(next);
              onChangeCurrency?.(next);
            }}
            className="h-9 px-3 text-xs font-bold bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
          >
            {enabledCurrencies.map((c) => (
              <option key={c} value={c}>
                {CURRENCY_META[c]?.labelAr || c} ({c})
              </option>
            ))}
          </select>

          <select
            aria-label="الفترة الزمنية للتقرير"
            value={datePreset}
            onChange={(e) => setDatePreset(e.target.value as SalesReportDatePreset)}
            className="h-9 px-3 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
          >
            <option value="all">كل الفترات</option>
            <option value="today">اليوم</option>
            <option value="7d">آخر 7 أيام</option>
            <option value="30d">آخر 30 يوماً</option>
            <option value="custom">فترة مخصصة</option>
          </select>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-bold bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] rounded-lg hover:bg-[#ECEAE3] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#0E7C5B]" />
            <span>CSV</span>
          </button>

          {onExportPdf && (
            <button
              type="button"
              onClick={onExportPdf}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-bold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          )}
        </div>
      </div>

      {datePreset === 'custom' && (
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-3 flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2">
            <span>من:</span>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg font-mono-num"
            />
          </label>
          <label className="flex items-center gap-2">
            <span>إلى:</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg font-mono-num"
            />
          </label>
        </div>
      )}

      {/* Headline KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-1">
          <div className="text-[11px] font-semibold text-[#4B5563]">
            إجمالي المبيعات (صافي السلع)
          </div>
          <div className="text-lg sm:text-xl font-extrabold text-[#121619] font-mono-num">
            {fmt(report.grossSalesYer)}
          </div>
          <div className="text-[11px] text-[#0E7C5B] font-mono-num">
            {report.totalOrders} طلب ({report.deliveredOrders} مسلم)
          </div>
        </div>

        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-1">
          <div className="text-[11px] font-semibold text-[#4B5563]">
            صافي مستحق المتاجر
          </div>
          <div className="text-lg sm:text-xl font-extrabold text-[#0E7C5B] font-mono-num">
            {fmt(report.netMerchantRevenueYer)}
          </div>
          <div className="text-[11px] text-[#4B5563] font-mono-num">
            متوسط الطلب: {fmt(report.averageOrderValueYer)}
          </div>
        </div>

        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-1">
          <div className="text-[11px] font-semibold text-[#4B5563]">
            عمولة المنصة والتوصيل
          </div>
          <div className="text-lg sm:text-xl font-extrabold text-[#121619] font-mono-num">
            {fmt(report.platformCommissionYer)}
          </div>
          <div className="text-[11px] text-[#4B5563] font-mono-num">
            توصيل: {fmt(report.deliveryFeesYer)}
          </div>
        </div>

        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-1">
          <div className="text-[11px] font-semibold text-[#4B5563]">
            صحة المخزون وطلبات التخزين
          </div>
          <div className="text-lg sm:text-xl font-extrabold text-[#121619] font-mono-num">
            {report.inventoryHealth.totalUnitsInStock} وحدة
          </div>
          <div className="text-[11px] text-[#4B5563] font-mono-num">
            منخفض: {report.inventoryHealth.lowStockCount} · نفذ:{' '}
            {report.inventoryHealth.outOfStockCount} · تخزين:{' '}
            {report.storageHealth.totalRequests}
          </div>
        </div>
      </div>

      {/* Currency & Payment Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-extrabold text-[#121619] flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-[#0E7C5B]" />
            <span>المبيعات حسب عملة الدفع</span>
          </h3>
          {report.currencyBreakdown.length === 0 ? (
            <p className="text-xs text-[#6B7280] py-4 text-center">
              لا توجد طلبات مكتملة أو نشطة في هذه الفترة.
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {report.currencyBreakdown.map((row) => (
                <div
                  key={row.currency}
                  className="flex items-center justify-between p-2.5 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl"
                >
                  <div>
                    <div className="font-bold text-[#121619]">
                      {row.labelAr} ({row.currency})
                    </div>
                    <div className="text-[11px] text-[#4B5563] font-mono-num">
                      {row.orderCount} طلب
                    </div>
                  </div>
                  <div className="text-left font-mono-num">
                    <div className="font-bold text-[#0E7C5B]">
                      {fmt(row.grossBaseYer)}
                    </div>
                    <div className="text-[10px] text-[#6B7280]">
                      بالمعروض: {row.nativeOrdersTotal} {CURRENCY_META[row.currency]?.symbol}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-extrabold text-[#121619]">
            توزيع وسائل الدفع والأقسام
          </h3>
          <div className="space-y-2 text-xs">
            {report.paymentMethodBreakdown.map((pm) => (
              <div
                key={pm.method}
                className="flex items-center justify-between p-2.5 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl"
              >
                <span className="font-semibold text-[#121619]">
                  {pm.labelAr} ({pm.orderCount})
                </span>
                <span className="font-mono-num font-bold text-[#0E7C5B]">
                  {fmt(pm.grossBaseYer)} ({pm.sharePercent}%)
                </span>
              </div>
            ))}
            {report.paymentMethodBreakdown.length === 0 && (
              <p className="text-xs text-[#6B7280] py-4 text-center">
                لا توجد بيانات دفع مسجلة بعد.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Top Products & Stock Table */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between">
          <h3 className="text-xs font-extrabold text-[#121619] flex items-center gap-1.5">
            <Package className="w-4 h-4 text-[#0E7C5B]" />
            <span>الأصناف الأكثر مبيعاً وحالة المخزون ({report.topProducts.length})</span>
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-[#F7F6F2] border-b border-[#E2DFD7] text-[#4B5563]">
                <th className="py-2.5 px-3">الصنف</th>
                <th className="py-2.5 px-3">القسم</th>
                <th className="py-2.5 px-3">المباع</th>
                <th className="py-2.5 px-3">الإيراد</th>
                <th className="py-2.5 px-3">المخزون المتبقي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DFD7]">
              {report.topProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#6B7280]">
                    لا توجد مبيعات مسجلة في هذه الفترة.
                  </td>
                </tr>
              ) : (
                report.topProducts.slice(0, 12).map((row) => (
                  <tr key={row.productId} className="hover:bg-[#FAF9F6]">
                    <td className="py-2.5 px-3 font-bold text-[#121619]">
                      {row.title}
                    </td>
                    <td className="py-2.5 px-3 text-[#4B5563]">{row.category}</td>
                    <td className="py-2.5 px-3 font-mono-num font-bold">
                      {row.qtySold}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num font-bold text-[#0E7C5B]">
                      {fmt(row.grossRevenueYer)}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num">
                      {row.isService
                        ? 'خدمة'
                        : row.stockStatus === 'out_of_stock'
                          ? 'نفذ (0)'
                          : `${row.currentStockQty} وحدة`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Multi-Store Summary (Admin Only) */}
      {storeBreakdown.length > 0 && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2DFD7] bg-[#FAF9F6]">
            <h3 className="text-xs font-extrabold text-[#121619]">
              ملخص المبيعات حسب المتجر ({storeBreakdown.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse min-w-[540px]">
              <thead>
                <tr className="bg-[#F7F6F2] border-b border-[#E2DFD7] text-[#4B5563]">
                  <th className="py-2.5 px-3">المتجر</th>
                  <th className="py-2.5 px-3">الطلبات</th>
                  <th className="py-2.5 px-3">الإجمالي</th>
                  <th className="py-2.5 px-3">عمولة المنصة</th>
                  <th className="py-2.5 px-3">صافي المتجر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DFD7]">
                {storeBreakdown.map((st) => (
                  <tr key={st.storeId} className="hover:bg-[#FAF9F6]">
                    <td className="py-2.5 px-3 font-bold text-[#121619]">
                      {st.storeName}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num">{st.orderCount}</td>
                    <td className="py-2.5 px-3 font-mono-num font-bold">
                      {fmt(st.grossYer)}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-[#4B5563]">
                      {fmt(st.commissionYer)}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num font-bold text-[#0E7C5B]">
                      {fmt(st.netYer)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

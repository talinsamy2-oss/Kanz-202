import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { ReconciliationSummary } from '../../utils/reconciliationEngine';

interface SettlementBatchRow {
  id: string;
  batchCode: string;
  periodStart: string;
  periodEnd: string;
  totalOrders: number;
  grossVolumeYer: number;
  platformCommissionYer: number;
  merchantNetYer: number;
  driverNetYer: number;
  discrepancyYer: number;
  discrepancyCount: number;
  status: 'draft' | 'approved' | 'paid' | 'discrepancy';
  notes?: string | null;
  createdByName?: string | null;
  createdAt: string;
}

interface ReconciliationResponse extends ReconciliationSummary {
  driverWallets?: {
    activeWalletsCount: number;
    totalCashCustodyYer: number;
    totalAvailableEarningsYer: number;
  };
  generatedAt?: string;
}

interface RiskDecisionResult {
  model: string;
  answers?: {
    suspicious_activity?: { type: string; noul?: number; confidence?: number };
    recommended_action?: { type: string; choice?: string; confidence?: number };
    risk_score?: { type: string; score?: number; confidence?: number };
  };
}

export const FinancialReconciliationPanel: React.FC = () => {
  const [summary, setSummary] = useState<ReconciliationResponse | null>(null);
  const [batches, setBatches] = useState<SettlementBatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creatingBatch, setCreatingBatch] = useState(false);
  const [batchNote, setBatchNote] = useState('');
  const [riskInput, setRiskInput] = useState('');
  const [riskBusy, setRiskBusy] = useState(false);
  const [riskResult, setRiskResult] = useState<RiskDecisionResult | null>(null);
  const [riskError, setRiskError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, batchRes] = await Promise.all([
        fetch('/api/admin/reconciliation/summary', { credentials: 'include' }),
        fetch('/api/admin/reconciliation/batches', { credentials: 'include' }),
      ]);
      if (!sumRes.ok) {
        const msg = await sumRes.json().catch(() => ({}));
        throw new Error(msg.error || 'تعذر تحميل ملخص المطابقة المالية.');
      }
      const sumData = (await sumRes.json()) as ReconciliationResponse;
      setSummary(sumData);
      if (batchRes.ok) {
        const batchData = (await batchRes.json()) as { batches?: SettlementBatchRow[] };
        setBatches(batchData.batches || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateBatch = async () => {
    setCreatingBatch(true);
    setError('');
    try {
      const res = await fetch('/api/admin/reconciliation/batches', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: batchNote || undefined }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'تعذر إنشاء دفعة التسوية.');
      }
      setBatchNote('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطأ غير متوقع.');
    } finally {
      setCreatingBatch(false);
    }
  };

  const handleUpdateBatchStatus = async (id: string, status: SettlementBatchRow['status']) => {
    const res = await fetch(`/api/admin/reconciliation/batches/${id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadData();
    }
  };

  const handleAnalyzeRisk = async () => {
    if (!riskInput.trim()) return;
    setRiskBusy(true);
    setRiskError('');
    setRiskResult(null);
    try {
      const res = await fetch('/api/ai/risk-decision', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: riskInput.trim(), kind: 'order_or_dispute' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تشغيل فحص المخاطر الذكي.');
      }
      setRiskResult(data as RiskDecisionResult);
    } catch (err) {
      setRiskError(err instanceof Error ? err.message : 'تعذر الاتصال بخدمة التحليل.');
    } finally {
      setRiskBusy(false);
    }
  };

  const formatYer = (val: number) => `${Math.round(val).toLocaleString('ar-YE')} ر.ي`;

  const statusMeta = {
    balanced: {
      label: 'الدفاتر متوازنة',
      icon: <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      className: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60',
    },
    review_needed: {
      label: 'تحتاج مراجعة',
      icon: <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      className: 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800/60',
    },
    critical: {
      label: 'فروقات حرجة',
      icon: <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      className: 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 border-rose-200 dark:border-rose-800/60',
    },
  };

  return (
    <div className="space-y-6" data-testid="financial-reconciliation-panel">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            المطابقة المالية وتسويات الضمان الرباعي
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            تدقيق فوري للطلبات المكتملة والمبالغ المحجوزة وحوالات المحافظ وتوازن دفعات التسوية.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث التدقيق</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold">
          {error}
        </div>
      )}

      {loading && !summary ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl kanz-skeleton" />
          ))}
        </div>
      ) : summary ? (
        <>
          {/* Status Header */}
          <div
            className={`px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
              statusMeta[summary.healthStatus].className
            }`}
          >
            <div className="flex items-center gap-2">
              {statusMeta[summary.healthStatus].icon}
              <span>{statusMeta[summary.healthStatus].label}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{summary.totalOrdersScanned} طلب تم فحصه</span>
            </div>
            <span className="font-mono-num">
              {summary.discrepancyCount} ملاحظة · فروقات بقيمة {formatYer(summary.discrepancyYer)}
            </span>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#131920] border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">إجمالي حجم المبيعات</p>
              <p className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
                {formatYer(summary.grossVolumeYer)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 font-mono-num">
                {summary.completedOrdersCount} طلب مكتمل
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#131920] border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">صافي التجار</p>
              <p className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
                {formatYer(summary.merchantNetYer)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 font-mono-num">
                عمولة المنصة: {formatYer(summary.platformCommissionYer)}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#131920] border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">المحجوز في الضمان</p>
              <p className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
                {formatYer(summary.heldEscrowYer)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 font-mono-num">
                حوالات معلقة: {formatYer(summary.pendingTransactionsYer)}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-[#131920] border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">عُهد وأرباح السائقين</p>
              <p className="text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
                {formatYer(summary.driverWallets?.totalAvailableEarningsYer || summary.driverNetYer)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 font-mono-num">
                عهدة نقدية: {formatYer(summary.driverWallets?.totalCashCustodyYer || 0)}
              </p>
            </div>
          </div>

          {/* Discrepancies List */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#131920] border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              الملاحظات والفروقات المرصودة
            </h3>
            {summary.discrepancies.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                <span>لا توجد فروقات محاسبية أو مبالغ عالقة في الضمان حالياً.</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {summary.discrepancies.map((item, idx) => (
                  <div
                    key={`${item.orderId}-${item.kind}-${idx}`}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.summaryAr}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {item.trackingCode} · {item.severity === 'critical' ? 'حرج' : 'تحذير'}
                      </p>
                    </div>
                    {item.deltaYer > 0 && (
                      <span className="font-mono-num font-bold text-rose-700 dark:text-rose-300 shrink-0">
                        فرق {formatYer(item.deltaYer)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Settlement Batches */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#131920] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#0E7C5B]" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  دفعات التسوية الدورية
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={batchNote}
                  onChange={(e) => setBatchNote(e.target.value)}
                  placeholder="ملاحظة الدفعة (اختياري)"
                  className="px-3 py-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateBatch()}
                  disabled={creatingBatch}
                  className="px-4 py-2 min-h-[44px] rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {creatingBatch ? 'جارٍ الإنشاء...' : 'إصدار دفعة تسوية'}
                </button>
              </div>
            </div>

            {batches.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                لم يتم إصدار أي دفعة تسوية بعد. اضغط «إصدار دفعة تسوية» لحفظ لقطة محاسبية جديدة.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pl-3 font-semibold">رقم الدفعة</th>
                      <th className="py-2 pl-3 font-semibold">الفترة</th>
                      <th className="py-2 pl-3 font-semibold">إجمالي المبيعات</th>
                      <th className="py-2 pl-3 font-semibold">صافي التجار</th>
                      <th className="py-2 pl-3 font-semibold">الحالة</th>
                      <th className="py-2 font-semibold">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {batches.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2.5 pl-3 font-mono-num font-bold">{b.batchCode}</td>
                        <td className="py-2.5 pl-3 font-mono-num text-slate-500">
                          {b.periodStart} / {b.periodEnd}
                        </td>
                        <td className="py-2.5 pl-3 font-mono-num">{formatYer(b.grossVolumeYer)}</td>
                        <td className="py-2.5 pl-3 font-mono-num">{formatYer(b.merchantNetYer)}</td>
                        <td className="py-2.5 pl-3">
                          {b.status === 'paid'
                            ? 'مدفوعة'
                            : b.status === 'approved'
                              ? 'معتمدة'
                              : b.status === 'discrepancy'
                                ? 'تحتاج مراجعة'
                                : 'مسودة'}
                        </td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-1.5">
                            {b.status !== 'approved' && b.status !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => void handleUpdateBatchStatus(b.id, 'approved')}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                              >
                                اعتماد
                              </button>
                            )}
                            {b.status === 'approved' && (
                              <button
                                type="button"
                                onClick={() => void handleUpdateBatchStatus(b.id, 'paid')}
                                className="px-2.5 py-1.5 rounded-lg bg-[#0E7C5B] text-white text-[11px] font-bold hover:bg-[#0B6449] cursor-pointer"
                              >
                                تأكيد الصرف
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Calibrated Risk & Dispute Decision Helper */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#131920] border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              فحص مخاطر الطلبات والنزاعات بالذكاء المعايَر
            </h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                value={riskInput}
                onChange={(e) => setRiskInput(e.target.value)}
                placeholder="الصق ملخص طلب، شكوى نزاع، أو رقم حوالة مشبوه لتقييم درجة المخاطر..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleAnalyzeRisk()}
                disabled={riskBusy || !riskInput.trim()}
                className="px-4 py-2 min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {riskBusy ? 'جارٍ الفحص...' : 'تحليل المخاطر'}
              </button>
            </div>
            {riskError && (
              <p className="text-xs text-rose-700 dark:text-rose-300 font-semibold">{riskError}</p>
            )}
            {riskResult?.answers && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500">احتمال نشاط مشبوه</span>
                  <p className="text-base font-bold font-mono-num mt-0.5">
                    {Math.round((riskResult.answers.suspicious_activity?.noul ?? 0) * 100)}%
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500">الإجراء المقترح</span>
                  <p className="text-base font-bold mt-0.5">
                    {riskResult.answers.recommended_action?.choice === 'escalate'
                      ? 'تصعيد فوري للأمان'
                      : riskResult.answers.recommended_action?.choice === 'hold_for_review'
                        ? 'تعليق للمراجعة'
                        : 'اعتماد عادي'}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500">مؤشر المخاطر (0 إلى 3)</span>
                  <p className="text-base font-bold font-mono-num mt-0.5">
                    {(riskResult.answers.risk_score?.score ?? 0).toFixed(2)}
                  </p>
                </div>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
};

import React from 'react';
import {
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Store,
  Truck,
  UserCheck,
  Landmark,
} from 'lucide-react';
import type {
  CurrencyConfig,
  PlatformOrder,
  SupportedCurrencyCode,
  UserRole,
} from '../types/platform';
import {
  DISPUTE_STATUS_LABELS,
  ESCROW_STAGE_LABELS,
} from '../utils/commissionEngine';
import { createCurrencyFormatter } from '../utils/currencyEngine';
import { computeFourPartyEscrowState } from '../utils/accountingEngine';

interface FourPartyEscrowCardProps {
  order: PlatformOrder;
  viewerRole?: UserRole;
  compact?: boolean;
  currency?: SupportedCurrencyCode;
  currencyConfig?: CurrencyConfig;
  onOpenBoxDispute?: (orderId: string, reason: string) => Promise<void>;
}

export const FourPartyEscrowCard: React.FC<FourPartyEscrowCardProps> = ({
  order,
  viewerRole,
  compact = false,
  currency = 'YER',
  currencyConfig,
  onOpenBoxDispute,
}) => {
  const formatYER = React.useMemo(
    () => createCurrencyFormatter(currency, currencyConfig),
    [currency, currencyConfig]
  );
  const [openBoxExpanded, setOpenBoxExpanded] = React.useState(false);
  const [openBoxReason, setOpenBoxReason] = React.useState('');
  const [openBoxBusy, setOpenBoxBusy] = React.useState(false);
  const [openBoxFeedback, setOpenBoxFeedback] = React.useState('');

  const breakdown = computeFourPartyEscrowState(order);

  const openBoxDeadlineMs = order.openBoxDisputeAllowedUntil
    ? new Date(order.openBoxDisputeAllowedUntil).getTime()
    : 0;
  const canFileOpenBoxDispute =
    Boolean(onOpenBoxDispute) &&
    viewerRole === 'customer' &&
    order.status === 'delivered' &&
    (!order.disputeStatus || order.disputeStatus === 'none') &&
    order.settlementStatus !== 'refunded' &&
    (openBoxDeadlineMs === 0 || Date.now() <= openBoxDeadlineMs);

  const openBoxHoursLeft =
    openBoxDeadlineMs > Date.now()
      ? Math.max(1, Math.ceil((openBoxDeadlineMs - Date.now()) / 3600000))
      : 24;

  const stageToneClass =
    breakdown.stage === 'disputed'
      ? 'bg-red-50 border-red-200 text-red-800'
      : breakdown.stage === 'awaiting_payment_verification'
        ? 'bg-amber-50 border-amber-200 text-amber-900'
        : breakdown.stage === 'refunded'
          ? 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
          : breakdown.stage === 'released_to_all'
            ? 'bg-[#0E7C5B]/10 border-[#0E7C5B]/30 text-[#0B6449]'
            : 'bg-[#0E7C5B]/8 border-[#0E7C5B]/25 text-[#121619]';

  const cycleSteps = breakdown.isPrepaidEscrow
    ? [
        {
          id: 'verify',
          label: 'تأكيد الضمان',
          done: breakdown.isPaymentVerified,
        },
        {
          id: 'held',
          label: 'تجهيز وتوصيل',
          done:
            breakdown.isPaymentVerified &&
            (order.status === 'picked_up' ||
              order.status === 'in_transit' ||
              order.status === 'delivered'),
        },
        {
          id: 'pin',
          label: 'رمز التسليم / الاستلام',
          done:
            Boolean(order.customerConfirmedReceipt) ||
            breakdown.isSettled,
        },
        {
          id: 'released',
          label: 'توزيع للأطراف الأربعة',
          done: breakdown.isSettled,
        },
      ]
    : [
        {
          id: 'dispatch',
          label: 'اعتماد الطلب',
          done: order.status !== 'pending_review' && order.status !== 'cancelled',
        },
        {
          id: 'transit',
          label: 'التسليم والفحص',
          done: order.status === 'delivered',
        },
        {
          id: 'cod',
          label: 'التحصيل النقدي',
          done: order.status === 'delivered',
        },
        {
          id: 'settle',
          label: 'تصفية التاجر والموقع',
          done: breakdown.isSettled,
        },
      ];

  return (
    <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-3">
        <div className="flex items-center gap-2">
          {breakdown.isDisputed ? (
            <ShieldAlert className="w-5 h-5 text-red-700 shrink-0" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-[#0E7C5B] shrink-0" />
          )}
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#121619]">
              آلية ضمان دورة الدفع الرباعية (العميل · الموقع · التاجر · السائق)
            </h3>
            <p className="text-xs text-[#4B5563]">
              توزيع عادل ومحمي تلقائياً لكل طرف في هذا الطلب
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold ${stageToneClass}`}
        >
          {breakdown.stage === 'released_to_all' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-[#0E7C5B]" />
          ) : breakdown.stage === 'disputed' ? (
            <ShieldAlert className="w-3.5 h-3.5 text-red-700" />
          ) : (
            <Clock className="w-3.5 h-3.5 text-[#B4741E]" />
          )}
          <span>{ESCROW_STAGE_LABELS[breakdown.stage]}</span>
        </span>
      </div>

      {/* 4-Stage Payment Guarantee Progress */}
      {!compact && order.status !== 'cancelled' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {cycleSteps.map((step, idx) => (
            <div
              key={step.id}
              className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                step.done
                  ? 'bg-[#0E7C5B]/8 border-[#0E7C5B]/40 text-[#121619] font-semibold'
                  : 'bg-[#F7F6F2] border-[#E2DFD7] text-[#6B7280]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-mono-num shrink-0 ${
                  step.done
                    ? 'bg-[#0E7C5B] text-white'
                    : 'bg-white border border-[#D1CEC5] text-[#4B5563]'
                }`}
              >
                {idx + 1}
              </span>
              <span className="leading-tight">{step.label}</span>
            </div>
          ))}
        </div>
      )}

      {/* 4 Parties Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
        {/* 1. Customer */}
        <div
          className={`p-3 rounded-xl border space-y-1.5 ${
            viewerRole === 'customer'
              ? 'bg-[#0E7C5B]/5 border-[#0E7C5B]'
              : 'bg-[#F7F6F2] border-[#E2DFD7]'
          }`}
        >
          <div className="flex items-center justify-between text-[#4B5563]">
            <span className="inline-flex items-center gap-1 font-bold text-[#121619]">
              <UserCheck className="w-3.5 h-3.5 text-[#0E7C5B]" />
              1. العميل
            </span>
            <span className="font-mono-num font-bold text-[#121619]">
              {formatYER(breakdown.customer.amountPaidOrDue)}
            </span>
          </div>
          <p className="text-[11px] text-[#4B5563] leading-relaxed">
            {breakdown.customer.statusLabel}
          </p>
        </div>

        {/* 2. Platform / Site */}
        <div
          className={`p-3 rounded-xl border space-y-1.5 ${
            viewerRole === 'admin' || viewerRole === 'staff'
              ? 'bg-[#0E7C5B]/5 border-[#0E7C5B]'
              : 'bg-[#F7F6F2] border-[#E2DFD7]'
          }`}
        >
          <div className="flex items-center justify-between text-[#4B5563]">
            <span className="inline-flex items-center gap-1 font-bold text-[#121619]">
              <Landmark className="w-3.5 h-3.5 text-[#B4741E]" />
              2. الموقع (الوسيط)
            </span>
            <span className="font-mono-num font-bold text-[#B4741E]">
              {formatYER(breakdown.platform.commissionAmount)}
            </span>
          </div>
          <p className="text-[11px] text-[#4B5563] leading-relaxed">
            {breakdown.platform.statusLabel}
          </p>
        </div>

        {/* 3. Merchant */}
        <div
          className={`p-3 rounded-xl border space-y-1.5 ${
            viewerRole === 'merchant' || viewerRole === 'craftsman'
              ? 'bg-[#0E7C5B]/5 border-[#0E7C5B]'
              : 'bg-[#F7F6F2] border-[#E2DFD7]'
          }`}
        >
          <div className="flex items-center justify-between text-[#4B5563]">
            <span className="inline-flex items-center gap-1 font-bold text-[#121619]">
              <Store className="w-3.5 h-3.5 text-[#0E7C5B]" />
              3. التاجر / المهني
            </span>
            <span className="font-mono-num font-bold text-[#0E7C5B]">
              {formatYER(breakdown.merchant.netPayout)}
            </span>
          </div>
          <p className="text-[11px] text-[#4B5563] leading-relaxed">
            {breakdown.merchant.statusLabel}
          </p>
        </div>

        {/* 4. Driver */}
        <div
          className={`p-3 rounded-xl border space-y-1.5 ${
            viewerRole === 'driver'
              ? 'bg-[#0E7C5B]/5 border-[#0E7C5B]'
              : 'bg-[#F7F6F2] border-[#E2DFD7]'
          }`}
        >
          <div className="flex items-center justify-between text-[#4B5563]">
            <span className="inline-flex items-center gap-1 font-bold text-[#121619]">
              <Truck className="w-3.5 h-3.5 text-[#0E7C5B]" />
              4. السائق
            </span>
            <span className="font-mono-num font-bold text-[#0E7C5B]">
              {formatYER(breakdown.driver.netEarnings)}
            </span>
          </div>
          <p className="text-[11px] text-[#4B5563] leading-relaxed">
            {breakdown.driver.statusLabel}
          </p>
        </div>
      </div>

      {/* Dispute Banner if Open or Resolved */}
      {order.disputeStatus && order.disputeStatus !== 'none' && (
        <div
          className={`p-3 rounded-lg border text-xs space-y-1 ${
            order.disputeStatus === 'open'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#121619]'
          }`}
        >
          <div className="font-bold">
            {DISPUTE_STATUS_LABELS[order.disputeStatus]}
            {order.disputeOpenedBy ? ` · بواسطة: ${order.disputeOpenedBy}` : ''}
          </div>
          {order.disputeReason && <div>سبب النزاع: {order.disputeReason}</div>}
          {order.disputeResolvedNote && (
            <div className="font-semibold text-[#0E7C5B]">
              {order.disputeResolvedNote}
            </div>
          )}
        </div>
      )}

      {/* Module 5: 24-Hour Post-Delivery Open-Box Guarantee */}
      {canFileOpenBoxDispute && (
        <div className="p-3.5 bg-[#FDF8EE] border border-[#E6CE9A] rounded-xl space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold text-[#78350F]">
                ضمان فحص الصندوق والاستبدال (متبقي {openBoxHoursLeft} ساعة)
              </div>
              <p className="text-[#4B5563] text-[11px] mt-0.5">
                في حال وجود عيب أو مخالفة للمواصفات يمكنك تجميد تسوية التاجر فوراً خلال 24 ساعة من التسليم.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpenBoxExpanded((v) => !v)}
              className="px-3.5 py-2 bg-[#121619] text-white text-xs font-bold rounded-lg hover:bg-[#272D33] cursor-pointer whitespace-nowrap"
            >
              {openBoxExpanded ? 'إخفاء النموذج' : 'بلاغ فحص الصندوق / إرجاع'}
            </button>
          </div>
          {openBoxExpanded && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!onOpenBoxDispute || openBoxReason.trim().length < 4) return;
                setOpenBoxBusy(true);
                setOpenBoxFeedback('');
                try {
                  await onOpenBoxDispute(order.id, openBoxReason.trim());
                  setOpenBoxExpanded(false);
                  setOpenBoxReason('');
                } catch (err) {
                  setOpenBoxFeedback(
                    err instanceof Error ? err.message : 'تعذر تسجيل بلاغ فحص الصندوق.'
                  );
                } finally {
                  setOpenBoxBusy(false);
                }
              }}
              className="space-y-2 pt-1"
            >
              <input
                type="text"
                required
                minLength={4}
                value={openBoxReason}
                onChange={(e) => setOpenBoxReason(e.target.value)}
                placeholder="صف العيب أو سبب الإرجاع بوضوح..."
                aria-label="سبب بلاغ فحص الصندوق"
                className="w-full px-3 py-2 text-xs bg-white border border-[#E6CE9A] rounded-lg"
              />
              {openBoxFeedback && (
                <div className="text-red-700 font-semibold">{openBoxFeedback}</div>
              )}
              <button
                type="submit"
                disabled={openBoxBusy || openBoxReason.trim().length < 4}
                className="px-4 py-2 bg-red-700 text-white text-xs font-bold rounded-lg hover:bg-red-800 disabled:opacity-50 cursor-pointer"
              >
                {openBoxBusy ? 'جاري التجميد...' : 'تجميد التسوية وفتح بلاغ 24 ساعة'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

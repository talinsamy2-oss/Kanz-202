import type { EscrowStage, PlatformOrder, WalletTransaction } from '../types/platform';

export interface EscrowTransitionCheck {
  allowed: boolean;
  reason?: string;
}

export interface OrderDiscrepancy {
  orderId: string;
  trackingCode: string;
  kind:
    | 'FINANCIAL_SUM_MISMATCH'
    | 'MISSING_ESCROW_RELEASE_TX'
    | 'DUPLICATE_REFERENCE'
    | 'NEGATIVE_NET'
    | 'STUCK_ESCROW';
  severity: 'warning' | 'critical';
  expectedYer: number;
  actualYer: number;
  deltaYer: number;
  summaryAr: string;
}

export interface ReconciliationSummary {
  totalOrdersScanned: number;
  completedOrdersCount: number;
  grossVolumeYer: number;
  platformCommissionYer: number;
  merchantNetYer: number;
  driverNetYer: number;
  heldEscrowYer: number;
  releasedTransactionsYer: number;
  pendingTransactionsYer: number;
  discrepancyCount: number;
  discrepancyYer: number;
  healthStatus: 'balanced' | 'review_needed' | 'critical';
  discrepancies: OrderDiscrepancy[];
}

const VALID_ESCROW_TRANSITIONS: Record<EscrowStage, EscrowStage[]> = {
  awaiting_payment_verification: ['held_in_escrow', 'refunded', 'disputed'],
  held_in_escrow: ['released_to_all', 'disputed', 'refunded'],
  cod_pending_collection: ['cod_awaiting_settlement', 'disputed', 'refunded'],
  cod_awaiting_settlement: ['released_to_all', 'disputed', 'refunded'],
  disputed: ['released_to_all', 'refunded'],
  released_to_all: [],
  refunded: [],
};

export function validateEscrowTransition(
  current: EscrowStage | undefined | null,
  next: EscrowStage
): EscrowTransitionCheck {
  const from: EscrowStage = current || 'awaiting_payment_verification';
  if (from === next) {
    return { allowed: true };
  }
  const allowedTargets = VALID_ESCROW_TRANSITIONS[from] || [];
  if (!allowedTargets.includes(next)) {
    return {
      allowed: false,
      reason: `لا يمكن نقل حالة الضمان مباشرة من ${from} إلى ${next}.`,
    };
  }
  return { allowed: true };
}

export function checkDoubleEntryBalance(entries: { debit: number; credit: number }[]): {
  balanced: boolean;
  totalDebit: number;
  totalCredit: number;
  delta: number;
} {
  let totalDebit = 0;
  let totalCredit = 0;
  for (const entry of entries) {
    totalDebit += Number(entry.debit) || 0;
    totalCredit += Number(entry.credit) || 0;
  }
  const roundedDebit = Math.round(totalDebit * 100) / 100;
  const roundedCredit = Math.round(totalCredit * 100) / 100;
  const delta = Math.round((roundedDebit - roundedCredit) * 100) / 100;
  return {
    balanced: Math.abs(delta) <= 0.01,
    totalDebit: roundedDebit,
    totalCredit: roundedCredit,
    delta,
  };
}

export function computeFinancialReconciliation(params: {
  orders: PlatformOrder[];
  transactions: WalletTransaction[];
  nowIso?: string;
  stuckEscrowHoursThreshold?: number;
}): ReconciliationSummary {
  const orders = params.orders || [];
  const transactions = params.transactions || [];
  const nowMs = params.nowIso ? Date.parse(params.nowIso) : Date.now();
  const stuckThresholdMs = (params.stuckEscrowHoursThreshold ?? 72) * 3600 * 1000;

  let completedOrdersCount = 0;
  let grossVolumeYer = 0;
  let platformCommissionYer = 0;
  let merchantNetYer = 0;
  let driverNetYer = 0;
  let heldEscrowYer = 0;
  const discrepancies: OrderDiscrepancy[] = [];

  const txByOrderId = new Map<string, WalletTransaction[]>();
  const refSeen = new Map<string, string>();
  let releasedTransactionsYer = 0;
  let pendingTransactionsYer = 0;

  for (const tx of transactions) {
    if (tx.orderId) {
      const list = txByOrderId.get(tx.orderId) || [];
      list.push(tx);
      txByOrderId.set(tx.orderId, list);
    }
    if (tx.status === 'verified' || tx.status === 'transferred') {
      releasedTransactionsYer += Number(tx.amount) || 0;
    }
    if (tx.status === 'pending' || tx.status === 'driver_remitted') {
      pendingTransactionsYer += Number(tx.amount) || 0;
    }

    const cleanRef = String(tx.referenceCode || '').trim().toUpperCase();
    if (cleanRef && cleanRef.length >= 6 && !cleanRef.startsWith('SYS-')) {
      const prevId = refSeen.get(cleanRef);
      if (prevId && prevId !== tx.id) {
        discrepancies.push({
          orderId: tx.orderId || tx.id,
          trackingCode: cleanRef,
          kind: 'DUPLICATE_REFERENCE',
          severity: 'warning',
          expectedYer: 0,
          actualYer: Number(tx.amount) || 0,
          deltaYer: Math.round(Number(tx.amount) || 0),
          summaryAr: `تكرار رقم الحوالة المرجعي (${cleanRef}) بين عمليتين ماليتين.`,
        });
      } else {
        refSeen.set(cleanRef, tx.id);
      }
    }
  }

  for (const order of orders) {
    const fin = order.financials;
    if (!fin) continue;
    const customerTotal = Number(fin.totalCustomerPayable) || 0;
    const subtotal = Number(fin.orderSubtotal) || 0;
    const deliveryFee = Number(fin.deliveryFee) || 0;
    const discountAmount = Number(fin.discountAmount) || 0;
    const vendorNet = Number(fin.merchantNetPayout) || 0;
    const driverNet = Number(fin.driverNetEarnings) || 0;
    const commission = Number(fin.totalPlatformRevenue) || 0;

    if (vendorNet < -0.01 || driverNet < -0.01 || commission < -0.01) {
      discrepancies.push({
        orderId: order.id,
        trackingCode: order.trackingCode,
        kind: 'NEGATIVE_NET',
        severity: 'critical',
        expectedYer: 0,
        actualYer: Math.min(vendorNet, driverNet, commission),
        deltaYer: Math.abs(Math.round(Math.min(vendorNet, driverNet, commission))),
        summaryAr: `صافي سالب غير صالح في الطلب ${order.trackingCode}.`,
      });
    }

    const expectedTotal = Math.round(Math.max(0, subtotal + deliveryFee - discountAmount));
    const totalDelta = Math.round(customerTotal - expectedTotal);
    if (Math.abs(totalDelta) > 5) {
      discrepancies.push({
        orderId: order.id,
        trackingCode: order.trackingCode,
        kind: 'FINANCIAL_SUM_MISMATCH',
        severity: Math.abs(totalDelta) > 500 ? 'critical' : 'warning',
        expectedYer: expectedTotal,
        actualYer: Math.round(customerTotal),
        deltaYer: Math.abs(totalDelta),
        summaryAr: `فرق ${Math.abs(totalDelta).toLocaleString('ar-YE')} ر.ي بين مجموع الطلب (${order.trackingCode}) والبنود.`,
      });
    }

    const stage = order.escrowStage;
    if (stage === 'held_in_escrow' || stage === 'disputed' || stage === 'cod_awaiting_settlement') {
      heldEscrowYer += customerTotal;
      const updatedMs = Date.parse(order.updatedAt || order.createdAt || '');
      if (Number.isFinite(updatedMs) && nowMs - updatedMs > stuckThresholdMs) {
        discrepancies.push({
          orderId: order.id,
          trackingCode: order.trackingCode,
          kind: 'STUCK_ESCROW',
          severity: 'warning',
          expectedYer: Math.round(customerTotal),
          actualYer: Math.round(customerTotal),
          deltaYer: 0,
          summaryAr: `مبلغ محجوز في الضمان للطلب ${order.trackingCode} منذ أكثر من ${params.stuckEscrowHoursThreshold ?? 72} ساعة.`,
        });
      }
    }

    if (order.status === 'delivered' || stage === 'released_to_all') {
      completedOrdersCount += 1;
      grossVolumeYer += customerTotal;
      platformCommissionYer += commission;
      merchantNetYer += vendorNet;
      driverNetYer += driverNet;

      if (stage === 'released_to_all') {
        const orderTxs = txByOrderId.get(order.id) || [];
        if (orderTxs.length === 0 && customerTotal > 0) {
          discrepancies.push({
            orderId: order.id,
            trackingCode: order.trackingCode,
            kind: 'MISSING_ESCROW_RELEASE_TX',
            severity: 'warning',
            expectedYer: Math.round(customerTotal),
            actualYer: 0,
            deltaYer: Math.round(customerTotal),
            summaryAr: `تم الإفراج عن ضمان الطلب ${order.trackingCode} بدون قيد معاملة مرتبط في سجل المحافظ.`,
          });
        }
      }
    }
  }

  const discrepancyYer = discrepancies.reduce((sum, d) => sum + Math.abs(d.deltaYer), 0);
  const hasCritical = discrepancies.some((d) => d.severity === 'critical');
  const healthStatus: ReconciliationSummary['healthStatus'] = hasCritical
    ? 'critical'
    : discrepancies.length > 0
      ? 'review_needed'
      : 'balanced';

  return {
    totalOrdersScanned: orders.length,
    completedOrdersCount,
    grossVolumeYer: Math.round(grossVolumeYer),
    platformCommissionYer: Math.round(platformCommissionYer),
    merchantNetYer: Math.round(merchantNetYer),
    driverNetYer: Math.round(driverNetYer),
    heldEscrowYer: Math.round(heldEscrowYer),
    releasedTransactionsYer: Math.round(releasedTransactionsYer),
    pendingTransactionsYer: Math.round(pendingTransactionsYer),
    discrepancyCount: discrepancies.length,
    discrepancyYer: Math.round(discrepancyYer),
    healthStatus,
    discrepancies: discrepancies.slice(0, 50),
  };
}

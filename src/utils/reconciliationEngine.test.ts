import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkDoubleEntryBalance,
  computeFinancialReconciliation,
  validateEscrowTransition,
} from './reconciliationEngine';
import type { PlatformOrder, WalletTransaction } from '../types/platform';

test('validateEscrowTransition allows legal flow and blocks illegal jump', () => {
  assert.equal(validateEscrowTransition('awaiting_payment_verification', 'held_in_escrow').allowed, true);
  assert.equal(validateEscrowTransition('held_in_escrow', 'released_to_all').allowed, true);
  assert.equal(validateEscrowTransition('released_to_all', 'refunded').allowed, false);
  assert.equal(validateEscrowTransition('refunded', 'released_to_all').allowed, false);
});

test('checkDoubleEntryBalance validates zero-delta entries', () => {
  assert.equal(checkDoubleEntryBalance([{ debit: 1000, credit: 0 }, { debit: 0, credit: 1000 }]).balanced, true);
  assert.equal(checkDoubleEntryBalance([{ debit: 1000, credit: 0 }, { debit: 0, credit: 950 }]).balanced, false);
});

test('computeFinancialReconciliation detects sum mismatches, stuck escrow, and missing release tx', () => {
  const orders = [
    {
      id: 'o-1',
      trackingCode: 'KY-1001',
      status: 'delivered',
      escrowStage: 'released_to_all',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
      financials: {
        orderSubtotal: 10000,
        deliveryFee: 1000,
        totalCustomerPayable: 11000,
        platformCommissionRate: 0.05,
        deliveryCommissionRate: 0.1,
        platformOrderCommission: 500,
        platformDeliveryShare: 100,
        totalPlatformRevenue: 600,
        merchantNetPayout: 9500,
        driverNetEarnings: 900,
      },
    },
    {
      id: 'o-2',
      trackingCode: 'KY-1002',
      status: 'preparing',
      escrowStage: 'held_in_escrow',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      financials: {
        orderSubtotal: 5000,
        deliveryFee: 1000,
        totalCustomerPayable: 7500, // intentional 1500 mismatch
        platformCommissionRate: 0.05,
        deliveryCommissionRate: 0.1,
        platformOrderCommission: 250,
        platformDeliveryShare: 100,
        totalPlatformRevenue: 350,
        merchantNetPayout: 4750,
        driverNetEarnings: 900,
      },
    },
  ] as unknown as PlatformOrder[];

  const txs = [
    {
      id: 'tx-1',
      orderId: 'o-99',
      referenceCode: 'DUP12345',
      amount: 1000,
      status: 'verified',
    },
    {
      id: 'tx-2',
      orderId: 'o-98',
      referenceCode: 'DUP12345',
      amount: 1000,
      status: 'pending',
    },
  ] as unknown as WalletTransaction[];

  const summary = computeFinancialReconciliation({
    orders,
    transactions: txs,
    nowIso: '2026-12-10T00:00:00.000Z',
    stuckEscrowHoursThreshold: 72,
  });

  assert.equal(summary.grossVolumeYer, 11000);
  assert.equal(summary.heldEscrowYer, 7500);
  assert.ok(summary.discrepancies.some((d) => d.kind === 'MISSING_ESCROW_RELEASE_TX'));
  assert.ok(summary.discrepancies.some((d) => d.kind === 'FINANCIAL_SUM_MISMATCH'));
  assert.ok(summary.discrepancies.some((d) => d.kind === 'STUCK_ESCROW'));
  assert.ok(summary.discrepancies.some((d) => d.kind === 'DUPLICATE_REFERENCE'));
  assert.equal(summary.healthStatus, 'critical');
});

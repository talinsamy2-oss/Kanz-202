import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsappVerificationUrl,
  calculateDeliveryFee,
  calculateOrderFinancials,
  canTransitionOrderStatus,
  computeDriverSettlementDue,
  isValidYemeniMobile,
  normalizeYemeniPhone,
} from './commissionEngine';
import type { CommissionConfig } from '../types/platform';

const DEFAULT_CONFIG: CommissionConfig = {
  merchantCommissionPercent: 8,
  craftsmanCommissionPercent: 10,
  driverDeliveryCommissionPercent: 15,
  interDistrictSurcharge: 400,
  interGovernorateSurcharge: 2500,
  requireWhatsappOtp: true,
  escrowAutoHold: true,
  supportWhatsappNumber: '967770000001',
};

test('Yemeni mobile normalization and validation supports all carriers', () => {
  assert.equal(normalizeYemeniPhone('+967 770 000 001'), '770000001');
  assert.equal(normalizeYemeniPhone('00967734112233'), '734112233');
  assert.equal(normalizeYemeniPhone('0711223344'), '711223344');

  assert.equal(isValidYemeniMobile('770000001'), true);
  assert.equal(isValidYemeniMobile('781234567'), true);
  assert.equal(isValidYemeniMobile('731234567'), true);
  assert.equal(isValidYemeniMobile('711234567'), true);
  assert.equal(isValidYemeniMobile('701234567'), true);
  assert.equal(isValidYemeniMobile('12345'), false);
  assert.equal(isValidYemeniMobile('751234567'), false);
});

test('Delivery fee accounts for same-district, inter-district, and inter-governorate routes', () => {
  assert.equal(
    calculateDeliveryFee({
      baseGovernorateFee: 1000,
      pickupGovernorate: 'أمانة العاصمة',
      pickupDistrict: 'السبعين',
      dropoffGovernorate: 'أمانة العاصمة',
      dropoffDistrict: 'السبعين',
      config: DEFAULT_CONFIG,
    }),
    1000
  );

  assert.equal(
    calculateDeliveryFee({
      baseGovernorateFee: 1000,
      pickupGovernorate: 'أمانة العاصمة',
      pickupDistrict: 'السبعين',
      dropoffGovernorate: 'أمانة العاصمة',
      dropoffDistrict: 'معين',
      config: DEFAULT_CONFIG,
    }),
    1400
  );

  assert.equal(
    calculateDeliveryFee({
      baseGovernorateFee: 1000,
      pickupGovernorate: 'أمانة العاصمة',
      pickupDistrict: 'السبعين',
      dropoffGovernorate: 'عدن',
      dropoffDistrict: 'خور مكسر',
      config: DEFAULT_CONFIG,
    }),
    3500
  );
});

test('Order financials split order commission, delivery commission, merchant net, and driver net accurately', () => {
  const storeFinancials = calculateOrderFinancials({
    orderSubtotal: 10000,
    deliveryFee: 1000,
    vendorType: 'store',
    config: DEFAULT_CONFIG,
  });

  assert.equal(storeFinancials.totalCustomerPayable, 11000);
  assert.equal(storeFinancials.platformOrderCommission, 800);
  assert.equal(storeFinancials.merchantNetPayout, 9200);
  assert.equal(storeFinancials.platformDeliveryShare, 150);
  assert.equal(storeFinancials.driverNetEarnings, 850);
  assert.equal(storeFinancials.totalPlatformRevenue, 950);

  // Sum conservation check
  assert.equal(
    storeFinancials.merchantNetPayout +
      storeFinancials.driverNetEarnings +
      storeFinancials.totalPlatformRevenue,
    storeFinancials.totalCustomerPayable
  );
});

test('COD driver settlement calculates exact transfers due to platform and merchant', () => {
  const financials = calculateOrderFinancials({
    orderSubtotal: 20000,
    deliveryFee: 2000,
    vendorType: 'craftsman',
    config: DEFAULT_CONFIG,
  });

  const codDue = computeDriverSettlementDue({
    paymentMethod: 'cod',
    financials,
  });
  assert.equal(codDue.collectedFromCustomer, 22000);
  assert.equal(codDue.driverKeeps, 1700);
  assert.equal(codDue.transferToPlatform, 2300);
  assert.equal(codDue.transferToMerchant, 18000);

  const jaibDue = computeDriverSettlementDue({
    paymentMethod: 'jaib',
    financials,
  });
  assert.equal(jaibDue.collectedFromCustomer, 0);
  assert.equal(jaibDue.transferToPlatform, 0);
});

test('Order status state machine enforces valid progression', () => {
  assert.equal(canTransitionOrderStatus('awaiting_driver', 'driver_assigned'), true);
  assert.equal(canTransitionOrderStatus('driver_assigned', 'picked_up'), true);
  assert.equal(canTransitionOrderStatus('delivered', 'in_transit'), false);
  assert.equal(canTransitionOrderStatus('awaiting_driver', 'delivered'), false);
});

test('WhatsApp verification URL targets official support number 967770000001', () => {
  const url = buildWhatsappVerificationUrl({
    supportNumber: '967770000001',
    userPhone: '771234567',
    userName: 'أحمد اليماني',
    roleLabel: 'سائق',
    otpCode: '482910',
  });
  assert.ok(url.startsWith('https://wa.me/967770000001?text='));
  assert.ok(decodeURIComponent(url).includes('482910'));
});

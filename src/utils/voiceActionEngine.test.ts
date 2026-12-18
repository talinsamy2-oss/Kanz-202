import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAmountYer,
  extractArabicQuantity,
  parseVoiceCommerceCommand,
} from './voiceActionEngine';

test('extractArabicQuantity and extractAmountYer handle Arabic digits and shorthand', () => {
  assert.equal(extractArabicQuantity('أضف ٣ علب عسل'), 3);
  assert.equal(extractArabicQuantity('هات لي علبتين قهوة'), 2);
  assert.equal(extractAmountYer('سجل مصروف ١٥ ألف ريال'), 15000);
  assert.equal(extractAmountYer('دفعت 2500 كهرباء'), 2500);
});

test('parseVoiceCommerceCommand maps Arabic intents to safe draft previews', () => {
  const addDraft = parseVoiceCommerceCommand('أضف ٢ عسل سدر للسلة', 'customer');
  assert.equal(addDraft.kind, 'ADD_TO_CART_DRAFT');
  assert.equal(addDraft.requiresConfirmation, true);
  assert.equal(addDraft.payload.quantity, 2);

  const track = parseVoiceCommerceCommand('تتبع الطلب KY-9842A', 'customer');
  assert.equal(track.kind, 'TRACK_ORDER');
  assert.equal(track.requiresConfirmation, false);
  assert.equal(track.payload.trackingCode, 'KY-9842A');

  const expense = parseVoiceCommerceCommand('سجل مصروف 12 الف بترول', 'merchant');
  assert.equal(expense.kind, 'CREATE_EXPENSE_DRAFT');
  assert.equal(expense.requiresConfirmation, true);
  assert.equal(expense.payload.amountYer, 12000);

  const coupon = parseVoiceCommerceCommand('طبق كوبون kanz10', 'customer');
  assert.equal(coupon.kind, 'APPLY_COUPON');
  assert.equal(coupon.payload.couponCode, 'KANZ10');
});

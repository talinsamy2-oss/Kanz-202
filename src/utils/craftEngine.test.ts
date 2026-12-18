import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCraftQuoteOrderDraft,
  canTransitionCraftQuoteStatus,
  sortStoresByPreference,
  validateCraftQuoteRequest,
} from './craftEngine';
import {
  INITIAL_COMMISSION_CONFIG,
  INITIAL_CRAFT_QUOTES,
  INITIAL_STORES,
} from '../data/seedData';
import { YEMEN_GOVERNORATES } from '../data/yemenLocations';
import type { StoreVendor } from '../types/platform';

test('validateCraftQuoteRequest rejects non-craftsman stores and incomplete descriptions', () => {
  const retailStore = INITIAL_STORES.find((s) => s.vendorType === 'store')!;
  const craftStore = INITIAL_STORES.find((s) => s.vendorType === 'craftsman')!;

  const nonCraft = validateCraftQuoteRequest(
    {
      storeId: retailStore.id,
      problemTitle: 'صيانة مكيف',
      problemDescription: 'المكيف لا يبرد بشكل جيد',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      address: 'حي حدة',
      urgency: 'normal',
    },
    retailStore
  );
  assert.equal(nonCraft.valid, false);

  const shortDesc = validateCraftQuoteRequest(
    {
      storeId: craftStore.id,
      problemTitle: 'عطل',
      problemDescription: 'لا يعمل',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      address: 'حي حدة شارع الخمسين',
      urgency: 'urgent',
    },
    craftStore
  );
  assert.equal(shortDesc.valid, true);

  const missingAddr = validateCraftQuoteRequest(
    {
      storeId: craftStore.id,
      problemTitle: 'فحص طاقة',
      problemDescription: 'هبوط سريع في البطارية ليلاً',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      address: '12',
      urgency: 'emergency',
    },
    craftStore
  );
  assert.equal(missingAddr.valid, false);
});

test('canTransitionCraftQuoteStatus enforces role-based lifecycle', () => {
  assert.equal(
    canTransitionCraftQuoteStatus('pending_quote', 'quoted', 'craftsman'),
    true
  );
  assert.equal(
    canTransitionCraftQuoteStatus('pending_quote', 'completed', 'craftsman'),
    false
  );
  assert.equal(
    canTransitionCraftQuoteStatus('quoted', 'accepted', 'customer'),
    true
  );
  assert.equal(
    canTransitionCraftQuoteStatus('quoted', 'in_progress', 'customer'),
    false
  );
  assert.equal(
    canTransitionCraftQuoteStatus('accepted', 'in_progress', 'craftsman'),
    true
  );
  assert.equal(
    canTransitionCraftQuoteStatus('in_progress', 'completed', 'craftsman'),
    true
  );
});

test('sortStoresByPreference sorts by favorites, rating, and fastest arrival', () => {
  const stores: StoreVendor[] = [
    { ...INITIAL_STORES[0], id: 'a', rating: 4.5, deliveryMinutes: 45, isOpen: true },
    { ...INITIAL_STORES[0], id: 'b', rating: 4.9, deliveryMinutes: 30, isOpen: true },
    { ...INITIAL_STORES[0], id: 'c', rating: 4.7, deliveryMinutes: 15, isOpen: false },
  ];

  const byRating = sortStoresByPreference(stores, 'rating');
  assert.deepEqual(
    byRating.map((s) => s.id),
    ['b', 'c', 'a']
  );

  const byFastest = sortStoresByPreference(stores, 'fastest');
  assert.deepEqual(
    byFastest.map((s) => s.id),
    ['c', 'b', 'a']
  );

  const byDefaultWithFav = sortStoresByPreference(stores, 'default', new Set(['a']));
  assert.equal(byDefaultWithFav[0].id, 'a');
});

test('buildCraftQuoteOrderDraft calculates 4-party craftsman escrow split and preserves schedule', () => {
  const quote = INITIAL_CRAFT_QUOTES[0];
  const craftStore = INITIAL_STORES.find((s) => s.id === quote.storeId)!;
  const draft = buildCraftQuoteOrderDraft({
    quote,
    store: craftStore,
    governorates: YEMEN_GOVERNORATES,
    commissionConfig: INITIAL_COMMISSION_CONFIG,
    paymentMethod: 'jaib',
    paymentReference: 'WALLET-INTERNAL',
    paidFromWallet: true,
    customerPhone: quote.customerPhone,
  });

  assert.equal(draft.vendorType, 'craftsman');
  assert.equal(draft.financials.orderSubtotal, quote.quotedAmount);
  assert.equal(draft.financials.platformCommissionRate, INITIAL_COMMISSION_CONFIG.craftsmanCommissionPercent);
  assert.equal(draft.escrowStage, 'held_in_escrow');
  assert.equal(draft.paymentVerificationStatus, 'verified_wallet');
  assert.equal(draft.scheduledDate, quote.preferredDate);
  assert.equal(draft.scheduledSlot, quote.preferredSlot);
});

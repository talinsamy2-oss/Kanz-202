import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToPcm16Float32,
  computeLiveWorkflowStage,
  formatLiveDraftSummaryArabic,
  mapLiveOrderStatusArabic,
  normalizeArabicDigits,
  parseLiveCommandToActionIntent,
  pcm16FloatToBase64,
  type LiveOrderDraft,
} from './liveAssistantEngine';

test('pcm16FloatToBase64 and base64ToPcm16Float32 round-trip 16-bit little-endian PCM accurately', () => {
  const input = new Float32Array([0, 0.5, -0.5, 1, -1, 0.25, -0.75]);
  const encoded = pcm16FloatToBase64(input);
  assert.ok(encoded.length > 0);
  const decoded = base64ToPcm16Float32(encoded);
  assert.equal(decoded.length, input.length);
  for (let i = 0; i < input.length; i += 1) {
    assert.ok(
      Math.abs(decoded[i] - input[i]) < 0.001,
      `sample ${i} mismatch: got ${decoded[i]}, expected ${input[i]}`
    );
  }
});

test('pcm16 handles empty input safely', () => {
  assert.equal(pcm16FloatToBase64(new Float32Array(0)), '');
  assert.equal(base64ToPcm16Float32('').length, 0);
});

test('computeLiveWorkflowStage tracks progress from intent -> draft -> confirming -> tracking', () => {
  assert.equal(
    computeLiveWorkflowStage({ hasDraft: false, isSubmitting: false, hasReceipt: false }),
    'intent'
  );
  assert.equal(
    computeLiveWorkflowStage({ hasDraft: true, isSubmitting: false, hasReceipt: false }),
    'draft_review'
  );
  assert.equal(
    computeLiveWorkflowStage({ hasDraft: true, isSubmitting: true, hasReceipt: false }),
    'confirming'
  );
  assert.equal(
    computeLiveWorkflowStage({ hasDraft: false, isSubmitting: false, hasReceipt: true }),
    'tracking'
  );
});

test('parseLiveCommandToActionIntent classifies Arabic purchase, craft, transport, topup, and tracking', () => {
  assert.equal(normalizeArabicDigits('٢ عسل سدر'), '2 عسل سدر');

  const buy = parseLiveCommandToActionIntent('أريد شراء ٢ عسل سدر والدفع عند الاستلام');
  assert.equal(buy.kind, 'purchase');
  assert.equal(buy.quantity, 2);
  assert.equal(buy.paymentHint, 'cod');

  const craft = parseLiveCommandToActionIntent('احجز لي فني صيانة طاقة شمسية عاجل');
  assert.equal(craft.kind, 'craft_booking');
  assert.equal(craft.urgency, 'urgent');

  const transport = parseLiveCommandToActionIntent('أبغى توصيل طرد من صنعاء إلى تعز بسيارة دينا');
  assert.equal(transport.kind, 'transport_booking');
  assert.equal(transport.vehicleType, 'truck');

  const track = parseLiveCommandToActionIntent('تتبع طلبي KNZ-4521');
  assert.equal(track.kind, 'order_tracking');
  assert.equal(track.trackingCode, 'KNZ-4521');

  const topup = parseLiveCommandToActionIntent('شحن المحفظة بمبلغ ١٥٠٠٠ عبر جيب');
  assert.equal(topup.kind, 'wallet_topup');
  assert.equal(topup.amountYer, 15000);
  assert.equal(topup.paymentHint, 'jaib');

  const confirm = parseLiveCommandToActionIntent('نعم اعتمد');
  assert.equal(confirm.kind, 'confirm');
});

test('formatLiveDraftSummaryArabic & mapLiveOrderStatusArabic render accurate Arabic details', () => {
  const draft: LiveOrderDraft = {
    kind: 'order',
    draftId: 'dr-1',
    storeId: 'st-2',
    storeName: 'مناحل دوعن للعسل الملكي',
    vendorType: 'retail',
    items: [{ productId: 'prd-201', title: 'عسل سدر دوعني', qty: 1, unitPriceYer: 38000 }],
    subtotalYer: 38000,
    deliveryFeeYer: 1200,
    totalPayableYer: 39200,
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'حدة',
    dropoffAddress: 'شارع حدة أمام المركز التجاري',
    currencyCode: 'YER',
    displayTotal: 39200,
    exchangeRate: 1,
    codEligible: true,
    walletBalanceYer: 50000,
    canPayFromWallet: true,
    availablePaymentMethods: [{ code: 'cod', nameAr: 'الدفع عند الاستلام', requiresReference: false }],
  };

  const summary = formatLiveDraftSummaryArabic(draft);
  assert.ok(summary.includes('عسل سدر دوعني'));
  assert.ok(summary.includes('مناحل دوعن'));
  assert.equal(mapLiveOrderStatusArabic('awaiting_driver', 'order'), 'جاهز — بانتظار قبول الكابتن');
});

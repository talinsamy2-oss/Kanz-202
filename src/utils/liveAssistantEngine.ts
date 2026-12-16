import type {
  CurrencyConfig,
  SupportedCurrencyCode,
  TransportVehicleType,
  WalletProvider,
} from '../types/platform';
import {
  DEFAULT_CURRENCY_CONFIG,
  convertFromBaseYer,
  formatCurrencyAmount,
} from './currencyEngine';

export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'reconnecting'
  | 'error';

export type LiveWorkflowStage =
  | 'intent'
  | 'draft_review'
  | 'confirming'
  | 'tracking';

export type LiveTaskCategory =
  | 'purchase'
  | 'craft_booking'
  | 'transport_booking'
  | 'wallet_topup'
  | 'order_tracking'
  | 'confirm'
  | 'unknown';

export interface LivePaymentOptionSummary {
  code: WalletProvider;
  nameAr: string;
  requiresReference: boolean;
  accountNumber?: string;
  instructions?: string;
}

export interface LiveOrderDraft {
  kind: 'order';
  draftId: string;
  storeId: string;
  storeName: string;
  vendorType: string;
  items: {
    productId: string;
    title: string;
    qty: number;
    unitPriceYer: number;
    image?: string;
    unitLabel?: string;
  }[];
  subtotalYer: number;
  deliveryFeeYer: number;
  totalPayableYer: number;
  pickupGovernorate: string;
  pickupDistrict: string;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  dropoffAddress: string;
  currencyCode: SupportedCurrencyCode;
  displayTotal: number;
  exchangeRate: number;
  codEligible: boolean;
  codReason?: string;
  walletBalanceYer: number;
  canPayFromWallet: boolean;
  availablePaymentMethods: LivePaymentOptionSummary[];
}

export interface LiveCraftQuoteDraft {
  kind: 'craft_quote';
  draftId: string;
  storeId: string;
  storeName: string;
  serviceCategory: string;
  problemTitle: string;
  problemDescription: string;
  governorate: string;
  district: string;
  address: string;
  urgency: 'normal' | 'urgent' | 'emergency';
  estimatedInspectionFeeYer?: number;
  currencyCode: SupportedCurrencyCode;
}

export interface LiveTransportDraft {
  kind: 'transport';
  draftId: string;
  transportType: 'cargo' | 'passenger';
  vehicleType: TransportVehicleType;
  cargoTitle: string;
  cargoDescription: string;
  pickupGovernorate: string;
  pickupDistrict: string;
  pickupAddress: string;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  dropoffAddress: string;
  recipientName: string;
  recipientPhone: string;
  estimatedTariffYer: number;
  customerBudgetYer: number;
  currencyCode: SupportedCurrencyCode;
  displayTotal: number;
  walletBalanceYer: number;
  canPayFromWallet: boolean;
  availablePaymentMethods: LivePaymentOptionSummary[];
}

export interface LiveWalletTopupDraft {
  kind: 'wallet_topup';
  draftId: string;
  amountYer: number;
  currencyCode: SupportedCurrencyCode;
  displayAmount: number;
  walletProvider: WalletProvider;
  referenceCode?: string;
  availablePaymentMethods: LivePaymentOptionSummary[];
}

export type LiveActionDraft =
  | LiveOrderDraft
  | LiveCraftQuoteDraft
  | LiveTransportDraft
  | LiveWalletTopupDraft;

export interface LiveCompletedReceipt {
  kind: 'order' | 'craft_quote' | 'transport' | 'wallet_topup';
  id: string;
  trackingCode?: string;
  deliveryPin?: string;
  status: string;
  statusLabelAr: string;
  totalYer?: number;
  currencyCode?: SupportedCurrencyCode;
  displayTotal?: number;
  summaryAr: string;
  createdAt: string;
}

export interface LiveTranscriptEntry {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
  interim?: boolean;
}

export interface LiveWorkflowStepDef {
  stage: LiveWorkflowStage;
  stepNumber: number;
  labelAr: string;
  shortDescAr: string;
}

export const LIVE_WORKFLOW_STEPS: LiveWorkflowStepDef[] = [
  {
    stage: 'intent',
    stepNumber: 1,
    labelAr: 'التحديد',
    shortDescAr: 'افهم طلبك وحدد المنتج أو الحجز',
  },
  {
    stage: 'draft_review',
    stepNumber: 2,
    labelAr: 'الدفع',
    shortDescAr: 'مراجعة الفاتورة والعنوان وطريقة السداد',
  },
  {
    stage: 'confirming',
    stepNumber: 3,
    labelAr: 'التأكيد',
    shortDescAr: 'اعتماد العملية وحجز الضمان',
  },
  {
    stage: 'tracking',
    stepNumber: 4,
    labelAr: 'التتبع',
    shortDescAr: 'متابعة التوصيل ورمز الاستلام',
  },
];

export function computeLiveWorkflowStage(input: {
  hasDraft: boolean;
  isSubmitting: boolean;
  hasReceipt: boolean;
}): LiveWorkflowStage {
  if (input.hasReceipt) return 'tracking';
  if (input.isSubmitting) return 'confirming';
  if (input.hasDraft) return 'draft_review';
  return 'intent';
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = (base64 || '').trim();
  if (!clean) return new Uint8Array(0);
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(clean, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(clean);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Encodes Float32 PCM samples [-1, 1] into little-endian signed 16-bit PCM base64
 * for Gemini Live API (`audio/pcm;rate=16000`).
 */
export function pcm16FloatToBase64(float32: Float32Array): string {
  if (!float32 || float32.length === 0) return '';
  const bytes = new Uint8Array(float32.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < float32.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, float32[i]));
    const int16 = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
    view.setInt16(i * 2, int16, true);
  }
  return bytesToBase64(bytes);
}

/**
 * Decodes little-endian signed 16-bit PCM base64 from Gemini Live API (`24kHz`)
 * into Float32 samples [-1, 1] for Web Audio playback.
 */
export function base64ToPcm16Float32(base64: string): Float32Array {
  const bytes = base64ToBytes(base64);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  if (sampleCount <= 0) return new Float32Array(0);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    const int16 = view.getInt16(i * 2, true);
    out[i] = int16 / 32768;
  }
  return out;
}

export interface ParsedLiveIntent {
  kind: LiveTaskCategory;
  query: string;
  quantity: number;
  paymentHint?: WalletProvider | 'wallet';
  trackingCode?: string;
  urgency?: 'normal' | 'urgent' | 'emergency';
  amountYer?: number;
  vehicleType?: TransportVehicleType;
}

const ARABIC_DIGIT_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function normalizeArabicDigits(text: string): string {
  return (text || '').replace(/[٠-٩]/g, (d) => ARABIC_DIGIT_MAP[d] ?? d);
}

export function parseLiveCommandToActionIntent(rawCommand: string): ParsedLiveIntent {
  const normalized = normalizeArabicDigits(rawCommand).trim();
  const lower = normalized.toLowerCase();

  if (!normalized) {
    return { kind: 'unknown', query: '', quantity: 1 };
  }

  // Tracking code detection (KNZ-1234 or TR-1234)
  const trackingMatch = normalized.match(/\b(KNZ-\d{3,6}|TR-\d{3,6})\b/i);
  if (
    trackingMatch ||
    /تتبع|وين طلبي|حالة الطلب|شحنتي|رمز الاستلام|pin/i.test(lower)
  ) {
    return {
      kind: 'order_tracking',
      query: normalized,
      quantity: 1,
      trackingCode: trackingMatch ? trackingMatch[1].toUpperCase() : undefined,
    };
  }

  // Explicit confirmation command
  if (
    /^(نعم|أكد|تاكيد|تأكيد|اعتمد|موافق|نفذ|نفّذ|خلاص تم|اتمام|إتمام|confirm|yes)(?=$|\s|[،.!؟])/i.test(
      normalized
    ) &&
    normalized.length <= 40
  ) {
    return { kind: 'confirm', query: normalized, quantity: 1 };
  }

  let paymentHint: WalletProvider | 'wallet' | undefined;
  if (/محفظتي|من الرصيد|رصيدي/i.test(lower)) {
    paymentHint = 'wallet';
  } else if (/عند الاستلام|كاش|نقد|cod/i.test(lower)) {
    paymentHint = 'cod';
  } else if (/جيب|jaib/i.test(lower)) {
    paymentHint = 'jaib';
  } else if (/ون كاش|onecash/i.test(lower)) {
    paymentHint = 'onecash';
  } else if (/فلوسك|floosak/i.test(lower)) {
    paymentHint = 'floosak';
  } else if (/جوالي|jawali/i.test(lower)) {
    paymentHint = 'jawali';
  } else if (/سبأ|sabacash/i.test(lower)) {
    paymentHint = 'sabacash';
  } else if (/كريمي|kuraimi/i.test(lower)) {
    paymentHint = 'kuraimi';
  }

  // Wallet topup
  if (/شحن المحفظة|شحن محفظتي|ايداع|إيداع|تغذية الرصيد|تعبئة الرصيد/i.test(lower)) {
    const numMatch = normalized.match(/\b(\d{3,7})\b/);
    return {
      kind: 'wallet_topup',
      query: normalized,
      quantity: 1,
      amountYer: numMatch ? Number(numMatch[1]) : 10000,
      paymentHint,
    };
  }

  // Craft / maintenance booking
  if (
    /فني|صيانة|كهرباء|سباكة|تكييف|طاقة شمسية|معاينة|مهني|إصلاح|اصلاح|تصليح|عطل|سباك|كهربائي/i.test(
      lower
    )
  ) {
    const urgency: 'normal' | 'urgent' | 'emergency' = /طوارئ|فوري جدا/i.test(
      lower
    )
      ? 'emergency'
      : /عاجل|مستعجل|اليوم/i.test(lower)
        ? 'urgent'
        : 'normal';
    return {
      kind: 'craft_booking',
      query: normalized,
      quantity: 1,
      urgency,
      paymentHint,
    };
  }

  // Direct transport booking
  if (
    /توصيل|نقل|شحن|دينا|دباب|موتور|باص|سيارة|سائق|طرد|كراتين|رحلة|حجز مشوار/i.test(
      lower
    )
  ) {
    let vehicleType: TransportVehicleType = 'sedan';
    if (/دينا|شاحنة|نقل ثقيل|تريلا/i.test(lower)) vehicleType = 'truck';
    else if (/دباب|موتور|دراجة/i.test(lower)) vehicleType = 'motorcycle';
    else if (/بيك اب|هايلوكس|شاص/i.test(lower)) vehicleType = 'pickup';
    else if (/باص|حافلة|فان/i.test(lower)) vehicleType = 'van';

    return {
      kind: 'transport_booking',
      query: normalized,
      quantity: 1,
      vehicleType,
      paymentHint,
    };
  }

  // Quantity extraction for purchase
  let quantity = 1;
  const qtyMatch = normalized.match(/\b(\d{1,2})\b/);
  if (qtyMatch) {
    quantity = Math.max(1, Math.min(20, Number(qtyMatch[1])));
  } else if (/حبتين|علبتين|عبوتين|اثنين|ثنتين/i.test(lower)) {
    quantity = 2;
  } else if (/ثلاث|ثلاثة/i.test(lower)) {
    quantity = 3;
  }

  if (
    /شراء|اشتري|أشتري|اطلب|أطلب|طلب|ابي|أبي|ابغى|أبغى|عايز|عسل|بن|قشر|بهارات|منتج|سلعة|كم سعر|سعر/i.test(
      lower
    ) ||
    normalized.length >= 2
  ) {
    return {
      kind: 'purchase',
      query: normalized,
      quantity,
      paymentHint,
    };
  }

  return { kind: 'unknown', query: normalized, quantity: 1, paymentHint };
}

export function mapLiveOrderStatusArabic(
  status: string,
  kind: 'order' | 'craft_quote' | 'transport' | 'wallet_topup'
): string {
  if (kind === 'order') {
    const map: Record<string, string> = {
      pending_review: 'بانتظار مراجعة الدفع / التأكيد',
      merchant_confirmed: 'تم التأكيد من التاجر',
      awaiting_driver: 'جاهز — بانتظار قبول الكابتن',
      driver_assigned: 'تم تعيين الكابتن للتوصيل',
      picked_up: 'استلم الكابتن الطلب من المتجر',
      in_transit: 'الكابتن في الطريق إليك الآن',
      delivered: 'تم التسليم بنجاح',
      cancelled: 'تم إلغاء الطلب',
    };
    return map[status] || status;
  }
  if (kind === 'craft_quote') {
    const map: Record<string, string> = {
      pending_quote: 'تم إرسال الطلب — بانتظار تسعيرة الفني',
      quoted: 'تم تسعير المعاينة — بانتظار قبولك',
      accepted: 'تم القبول وحجز المبلغ بالضمان',
      accepted_escrow_locked: 'تم القبول وحجز المبلغ بالضمان',
      scheduled: 'تم تحديد موعد الزيارة',
      in_progress: 'الفني في موقع العمل الآن',
      completed: 'تم إنجاز العمل بنجاح',
      completed_pending_release: 'أُنجز العمل وبانتظار تأكيدك',
      completed_released: 'مكتمل ومؤكد',
      declined: 'معتذر من الفني',
      cancelled: 'ملغي',
    };
    return map[status] || status;
  }
  if (kind === 'transport') {
    const map: Record<string, string> = {
      open: 'طلب النقل مفتوح لاستقبال عروض الكباتن',
      bidding: 'تصل عروض الأسعار من الكباتن',
      assigned: 'تم تعيين السائق للرحلة',
      picked_up: 'تم استلام الشحنة / انطلاق الرحلة',
      in_transit: 'الرحلة جارية في الطريق',
      delivered: 'وصلت الشحنة / انتهت الرحلة',
      cancelled: 'ملغي',
    };
    return map[status] || status;
  }
  const map: Record<string, string> = {
    pending: 'قيد المراجعة المالية لإضافة الرصيد',
    verified: 'تم تأكيد الشحن وإضافة الرصيد',
    rejected: 'مرفوض — يرجى التحقق من رقم الإشعار',
  };
  return map[status] || status;
}

export function formatLiveDraftSummaryArabic(
  draft: LiveActionDraft,
  currencyConfig: CurrencyConfig = DEFAULT_CURRENCY_CONFIG
): string {
  if (draft.kind === 'order') {
    const itemLine = draft.items.map((i) => `${i.title} × ${i.qty}`).join(' + ');
    const displayStr = formatCurrencyAmount(
      convertFromBaseYer(draft.totalPayableYer, draft.currencyCode, currencyConfig),
      draft.currencyCode
    );
    const yerStr = formatCurrencyAmount(draft.totalPayableYer, 'YER');
    return `طلب شراء (${itemLine}) من ${draft.storeName} إلى ${draft.dropoffGovernorate} - ${draft.dropoffDistrict}. الإجمالي شامل التوصيل: ${displayStr}${draft.currencyCode !== 'YER' ? ` (${yerStr})` : ''}.`;
  }
  if (draft.kind === 'craft_quote') {
    return `طلب معاينة وحجز مهني (${draft.problemTitle}) لدى ${draft.storeName} في ${draft.governorate} - ${draft.district}.`;
  }
  if (draft.kind === 'transport') {
    const displayStr = formatCurrencyAmount(
      convertFromBaseYer(draft.customerBudgetYer, draft.currencyCode, currencyConfig),
      draft.currencyCode
    );
    return `حجز نقل مباشر (${draft.cargoTitle}) من ${draft.pickupGovernorate} إلى ${draft.dropoffGovernorate} بتعرفة تقديرية ${displayStr}.`;
  }
  const displayStr = formatCurrencyAmount(
    convertFromBaseYer(draft.amountYer, draft.currencyCode, currencyConfig),
    draft.currencyCode
  );
  return `طلب شحن محفظة بقيمة ${displayStr} عبر ${draft.walletProvider}.`;
}

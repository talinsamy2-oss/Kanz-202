import { normalizeArabicSearchText } from './growthAndLoyalty';

export type VoiceActionKind =
  | 'SEARCH_PRODUCTS'
  | 'ADD_TO_CART_DRAFT'
  | 'TRACK_ORDER'
  | 'CREATE_EXPENSE_DRAFT'
  | 'CHECK_WALLET'
  | 'APPLY_COUPON';

export interface VoiceActionDraft {
  id: string;
  kind: VoiceActionKind;
  titleAr: string;
  summaryAr: string;
  requiresConfirmation: boolean;
  confidence: number;
  payload: {
    query?: string;
    quantity?: number;
    trackingCode?: string;
    amountYer?: number;
    couponCode?: string;
    note?: string;
  };
}

function convertArabicDigitsToAscii(text: string): string {
  const map: Record<string, string> = {
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  };
  return text.replace(/[٠-٩]/g, (ch) => map[ch] ?? ch);
}

export function extractArabicQuantity(raw: string): number {
  const normalized = normalizeArabicSearchText(convertArabicDigitsToAscii(raw));
  const numMatch = normalized.match(/\b(\d{1,3})\b/);
  if (numMatch) {
    const val = Number(numMatch[1]);
    if (Number.isFinite(val) && val > 0) return Math.min(99, val);
  }
  if (/(كيلوين|علبتين|حبتين|قطعتين|اثنين|ثنتين|٢)/.test(normalized)) return 2;
  if (/(ثلاثه|ثلاث)/.test(normalized)) return 3;
  if (/(اربعه|اربع)/.test(normalized)) return 4;
  if (/(خمسه|خمس)/.test(normalized)) return 5;
  return 1;
}

export function extractAmountYer(raw: string): number | null {
  const cleaned = convertArabicDigitsToAscii(raw).replace(/[,،]/g, '');
  const thousandMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:ألف|الف|الاف|آلاف|k)/i);
  if (thousandMatch) {
    return Math.round(Number(thousandMatch[1]) * 1000);
  }
  const numMatch = cleaned.match(/(\d{2,9})/);
  if (numMatch) {
    const val = Number(numMatch[1]);
    return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
  }
  return null;
}

export function parseVoiceCommerceCommand(
  rawTranscript: string,
  role: 'customer' | 'merchant' | 'driver' | 'craftsman' | 'admin' | 'staff' | 'guest' = 'customer'
): VoiceActionDraft {
  const transcript = String(rawTranscript || '').trim();
  const normalized = normalizeArabicSearchText(convertArabicDigitsToAscii(transcript));
  const id = `va-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  // 1. Track order by code or phrase
  const codeMatch = convertArabicDigitsToAscii(transcript).match(/\b(KY-[A-Z0-9-]{4,}|ORD-[A-Z0-9-]{4,})\b/i);
  if (codeMatch || /(تتبع|وين وصل|فين الطلب|حاله الطلب|رقمه)/.test(normalized)) {
    const code = codeMatch ? codeMatch[1].toUpperCase() : undefined;
    return {
      id,
      kind: 'TRACK_ORDER',
      titleAr: 'تتبع طلب',
      summaryAr: code ? `فتح تتبع الطلب رقم ${code}` : 'عرض الطلبات الجارية وحالة التوصيل',
      requiresConfirmation: false,
      confidence: code ? 0.96 : 0.8,
      payload: { trackingCode: code },
    };
  }

  // 2. Apply coupon code
  const couponMatch = transcript.match(/(?:كوبون|كود خصم|كود)\s*[:\-]?\s*([A-Za-z0-9_-]{3,20})/i);
  if (couponMatch) {
    const couponCode = couponMatch[1].toUpperCase();
    return {
      id,
      kind: 'APPLY_COUPON',
      titleAr: 'تطبيق كود خصم',
      summaryAr: `التحقق من كود الخصم ${couponCode} وتطبيقه على السلة`,
      requiresConfirmation: true,
      confidence: 0.92,
      payload: { couponCode },
    };
  }

  // 3. Merchant / Driver expense draft
  if (
    (role === 'merchant' || role === 'admin' || role === 'staff' || role === 'driver') &&
    /(سجل مصروف|مصروف|دفعت|ايجار|كهرباء|وقود|بترول|صرف)/.test(normalized)
  ) {
    const amountYer = extractAmountYer(transcript);
    return {
      id,
      kind: 'CREATE_EXPENSE_DRAFT',
      titleAr: 'مسودة مصروف',
      summaryAr: amountYer
        ? `تسجيل مسودة مصروف بمبلغ ${amountYer.toLocaleString('ar-YE')} ر.ي (يلزم تأكيدك)`
        : 'إنشاء مسودة مصروف جديدة للمراجعة قبل الحفظ',
      requiresConfirmation: true,
      confidence: amountYer ? 0.9 : 0.72,
      payload: { amountYer: amountYer ?? undefined, note: transcript },
    };
  }

  // 4. Check wallet balance
  if (/(رصيدي|المحفظه|الارباح|مستحقاتي|كم معي|كم رصيد)/.test(normalized)) {
    return {
      id,
      kind: 'CHECK_WALLET',
      titleAr: 'ملخص المحفظة',
      summaryAr: 'فتح عرض رصيد المحفظة والحركات المالية الأخيرة',
      requiresConfirmation: false,
      confidence: 0.88,
      payload: {},
    };
  }

  // 5. Add to cart draft
  if (/(اضف|ضيف|اشتري|اطلب|ابغي|أبغى|هات|أبي|زيد|حط في السله)/.test(normalized)) {
    const quantity = extractArabicQuantity(transcript);
    const cleanedQuery = transcript
      .replace(/(?:أضف|اضف|ضيف|اشتري|أشتري|اطلب|أطلب|أبغى|ابغي|هات|لي|من|فضلك|إلى|الى|في|السلة|السله|لو سمحت|المنتج|حط)/gi, ' ')
      .replace(/[٠-٩\d]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      id,
      kind: 'ADD_TO_CART_DRAFT',
      titleAr: 'مسودة إضافة للسلة',
      summaryAr: cleanedQuery
        ? `البحث عن «${cleanedQuery}» وإضافة الكمية (${quantity}) للسلة بعد تأكيدك`
        : 'تحديد المنتج وإضافته للسلة بعد تأكيدك',
      requiresConfirmation: true,
      confidence: cleanedQuery ? 0.89 : 0.65,
      payload: { query: cleanedQuery || transcript, quantity },
    };
  }

  // 6. Default: smart product search
  return {
    id,
    kind: 'SEARCH_PRODUCTS',
    titleAr: 'بحث ذكي في المتجر',
    summaryAr: `البحث الدلالي عن «${transcript}»`,
    requiresConfirmation: false,
    confidence: 0.78,
    payload: { query: transcript },
  };
}

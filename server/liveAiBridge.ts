import { GoogleGenAI, Modality, Type, type FunctionDeclaration } from '@google/genai';
import type express from 'express';
import type http from 'http';
import type { Duplex } from 'stream';
import { WebSocketServer, type WebSocket } from 'ws';
import type {
  CraftQuote,
  DirectTransportRequest,
  PlatformOrder,
  PlatformUser,
  SupportedCurrencyCode,
  TransportVehicleType,
  WalletProvider,
  WalletTransaction,
} from '../src/types/platform';
import type { DispatchNotificationInput, PlatformDatabase } from './app';
import { parseCookies, SESSION_COOKIE_NAME, SessionManager, generateChallengeId, sanitizePlainText, validateMoneyAmount } from './security';
import {
  buildOrderRouteCoordinates,
  evaluateCustomerCodEligibility,
  generateSecurityPin,
} from '../src/utils/accountingEngine';
import {
  calculateDeliveryFee,
  calculateOrderFinancials,
  isValidYemeniMobile,
  normalizeYemeniPhone,
} from '../src/utils/commissionEngine';
import {
  DEFAULT_CURRENCY_CONFIG,
  convertFromBaseYer,
  convertToBaseYer,
  formatCurrencyAmount,
  getCurrencyRateToBaseYer,
  normalizeCurrencyCode,
  sanitizeCurrencyConfig,
} from '../src/utils/currencyEngine';
import {
  findDuplicateTransferReference,
  getActivePaymentMethods,
  mergePaymentMethods,
  validateRealTransferReference,
} from '../src/utils/paymentMethodsEngine';
import { applyStockMovementToProduct, evaluateOfferEffectiveStatus } from '../src/utils/businessEngine';
import { validateCraftQuoteRequest } from '../src/utils/craftEngine';
import {
  TRANSPORT_VEHICLE_LABELS,
  calculateDirectTransportEstimate,
  validateDirectTransportPayload,
} from '../src/utils/transportHarajEngine';
import { isValidGeoCoordinate } from '../src/utils/authPersistence';
import { hasPermission } from '../src/utils/permissions';
import { resolveActiveAiPersona, YEMENI_DIALECT_LABELS } from '../src/utils/kanzAiHelpers';
import {
  mapLiveOrderStatusArabic,
  parseLiveCommandToActionIntent,
  type LiveActionDraft,
  type LiveCompletedReceipt,
  type LiveCraftQuoteDraft,
  type LiveOrderDraft,
  type LivePaymentOptionSummary,
  type LiveTransportDraft,
  type LiveWalletTopupDraft,
} from '../src/utils/liveAssistantEngine';

export const LIVE_GEMINI_MODEL = 'gemini-4-live';

// Module-scope GoogleGenAI Live client explicitly pinned to v1beta
// as required by @google/genai >= 3.x for BidiGenerateContent.
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY?.trim() || '',
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export function hasGeminiLiveKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export interface LiveAiBridgeDeps {
  app: express.Express;
  db: PlatformDatabase;
  sessionManager: SessionManager;
  withDbLock: <T>(fn: () => Promise<T> | T) => Promise<T>;
  saveDb: () => void;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
  checkRateLimit: (
    req: express.Request,
    res: express.Response,
    bucket: string,
    maxRequests: number,
    windowMs: number,
    suffix?: string
  ) => boolean;
  appendAudit: (
    actorName: string,
    actorRole: PlatformUser['role'],
    action: string,
    target: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
  getOrCreateCustomerTrustScore: (customer: PlatformUser) => {
    customerId: string;
    phone: string;
    completedOrdersCount: number;
    rejectedCodCount: number;
    isCodBlocked: boolean;
    trustScore: number;
    lastHighValueOtpVerifiedAt?: string;
    updatedAt: string;
  };
  sanitizeOrderForActor: (order: PlatformOrder, actor: PlatformUser | null) => PlatformOrder;
  dispatchNotification: (input: DispatchNotificationInput) => unknown;
}

const LIVE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'search_marketplace',
    description:
      'البحث في المتاجر والمنتجات والمهنيين المتاحين في منصة كنز اليمن لتحديد المنتج أو الفني قبل تجهيز المسودة.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'كلمة البحث بالعربية مثل عسل سدر أو بن أو فني تكييف' },
        categoryHint: { type: Type.STRING, description: 'retail | craftsman | all' },
      },
      required: ['query'],
    },
  },
  {
    name: 'prepare_purchase_draft',
    description:
      'تجهيز مسودة طلب شراء مع احتساب الإجمالي ورسوم التوصيل وخيارات الدفع المتاحة قبل التأكيد النهائي من العميل.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        productId: { type: Type.STRING, description: 'معرف المنتج مثل prd-201' },
        query: { type: Type.STRING, description: 'اسم المنتج إذا لم يتوفر المعرف' },
        quantity: { type: Type.NUMBER, description: 'الكمية المطلوبة' },
        dropoffGovernorate: { type: Type.STRING },
        dropoffDistrict: { type: Type.STRING },
        dropoffAddress: { type: Type.STRING },
        currencyCode: { type: Type.STRING, description: 'YER | SAR | USD | AED' },
      },
    },
  },
  {
    name: 'confirm_purchase',
    description:
      'تأكيد وإتمام طلب الشراء فعلياً وحجز المبلغ وإصدار رمز التسليم (deliveryPin) بعد موافقة العميل الصريحة.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        storeId: { type: Type.STRING },
        productId: { type: Type.STRING },
        quantity: { type: Type.NUMBER },
        dropoffGovernorate: { type: Type.STRING },
        dropoffDistrict: { type: Type.STRING },
        dropoffAddress: { type: Type.STRING },
        paymentMethod: { type: Type.STRING, description: 'cod | jaib | onecash | floosak | jawali | kuraimi' },
        paymentReference: { type: Type.STRING, description: 'رقم الحوالة الحقيقي إذا كان الدفع عبر محفظة خارجية' },
        payFromWallet: { type: Type.BOOLEAN, description: 'true للدفع المباشر من محفظة المنصة' },
        currencyCode: { type: Type.STRING },
      },
      required: ['productId'],
    },
  },
  {
    name: 'prepare_craft_draft',
    description: 'تجهيز مسودة حجز فني صيانة أو معاينة مهنية قبل إرسال الطلب.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        storeId: { type: Type.STRING },
        query: { type: Type.STRING },
        problemTitle: { type: Type.STRING },
        problemDescription: { type: Type.STRING },
        governorate: { type: Type.STRING },
        district: { type: Type.STRING },
        address: { type: Type.STRING },
        urgency: { type: Type.STRING, description: 'normal | urgent | emergency' },
        currencyCode: { type: Type.STRING },
      },
    },
  },
  {
    name: 'confirm_craft_booking',
    description: 'إتمام وتأكيد حجز خدمة الصيانة / المعاينة المهنية بعد موافقة العميل.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        storeId: { type: Type.STRING },
        problemTitle: { type: Type.STRING },
        problemDescription: { type: Type.STRING },
        governorate: { type: Type.STRING },
        district: { type: Type.STRING },
        address: { type: Type.STRING },
        urgency: { type: Type.STRING },
      },
      required: ['storeId', 'problemTitle'],
    },
  },
  {
    name: 'prepare_transport_draft',
    description: 'تجهيز مسودة حجز نقل مباشر أو توصيل طرود مع احتساب التعرفة التقديرية.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        cargoTitle: { type: Type.STRING },
        vehicleType: { type: Type.STRING, description: 'motorcycle | sedan | pickup | van | truck | bus | taxi' },
        transportType: { type: Type.STRING, description: 'cargo | passenger' },
        pickupGovernorate: { type: Type.STRING },
        pickupDistrict: { type: Type.STRING },
        pickupAddress: { type: Type.STRING },
        dropoffGovernorate: { type: Type.STRING },
        dropoffDistrict: { type: Type.STRING },
        dropoffAddress: { type: Type.STRING },
        currencyCode: { type: Type.STRING },
      },
    },
  },
  {
    name: 'confirm_transport_booking',
    description: 'إتمام حجز النقل المباشر وإصدار كود التتبع TR-XXXX بعد تأكيد العميل.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        cargoTitle: { type: Type.STRING },
        cargoDescription: { type: Type.STRING },
        vehicleType: { type: Type.STRING },
        transportType: { type: Type.STRING },
        pickupGovernorate: { type: Type.STRING },
        pickupDistrict: { type: Type.STRING },
        pickupAddress: { type: Type.STRING },
        dropoffGovernorate: { type: Type.STRING },
        dropoffDistrict: { type: Type.STRING },
        dropoffAddress: { type: Type.STRING },
        recipientName: { type: Type.STRING },
        recipientPhone: { type: Type.STRING },
        customerBudgetYer: { type: Type.NUMBER },
        paymentMethod: { type: Type.STRING },
        paymentReference: { type: Type.STRING },
        payFromWallet: { type: Type.BOOLEAN },
        currencyCode: { type: Type.STRING },
      },
      required: ['cargoTitle'],
    },
  },
  {
    name: 'check_live_status',
    description: 'الاستعلام عن حالة أحدث طلب أو حجز مهني أو طلب توصيل للعميل وإظهار رمز الاستلام PIN.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        trackingCode: { type: Type.STRING, description: 'اختياري مثل KNZ-1234 أو TR-1234' },
        entityId: { type: Type.STRING },
      },
    },
  },
  {
    name: 'admin_database_status',
    description: 'للمالك والمدير فقط: قراءة حالة قاعدة المنصة وعدد المستخدمين والمتاجر والطلبات دون تعديل أي بيانات.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'admin_preview_config_update',
    description: 'للمالك والمدير فقط: تجهيز معاينة آمنة لتغيير إعداد منصة محدد مع القيم القديمة والجديدة قبل الحفظ.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        setting: {
          type: Type.STRING,
          description: 'requireAdminApprovalForAll | requireWhatsappOtp | escrowAutoHold | taxVatPercent | merchantCommissionPercent | craftsmanCommissionPercent | driverDeliveryCommissionPercent | interDistrictSurcharge | interGovernorateSurcharge | realEstateListingFee | realEstateAdDurationDays | supportWhatsappNumber',
        },
        value: { type: Type.STRING, description: 'القيمة الجديدة بصيغة نصية؛ true أو false للقيم المنطقية، ورقم للقيم الرقمية.' },
      },
      required: ['setting', 'value'],
    },
  },
  {
    name: 'admin_apply_config_update',
    description: 'للمالك والمدير فقط: تطبيق معاينة إعداد كانت جاهزة، ويجب أن يرسل المستخدم تأكيده الصريح في confirmed=true.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        setting: { type: Type.STRING },
        value: { type: Type.STRING },
        confirmed: { type: Type.BOOLEAN, description: 'يجب أن تكون true بعد موافقة المالك/المدير الصريحة.' },
      },
      required: ['setting', 'value', 'confirmed'],
    },
  },
];

interface LiveToolResult {
  ok: boolean;
  statusCode?: number;
  error?: string;
  reply: string;
  draft?: LiveActionDraft;
  receipt?: LiveCompletedReceipt;
  order?: PlatformOrder;
  quote?: CraftQuote;
  transportRequest?: DirectTransportRequest;
  transaction?: WalletTransaction;
  walletBalance?: number;
  matches?: { kind: 'product' | 'store'; id: string; title: string; subtitle: string; price?: number; storeId?: string }[];
}

function normalizeArabicMatchText(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u0652]/g, '')
    .trim();
}

function buildPaymentMethodOptions(db: PlatformDatabase): LivePaymentOptionSummary[] {
  const active = getActivePaymentMethods(
    mergePaymentMethods(db.config.paymentMethods, db.config),
    db.config
  );
  return active.map((m) => ({
    code: m.code as WalletProvider,
    nameAr: m.nameAr,
    requiresReference: m.requiresReference !== false && m.code !== 'cod',
    accountNumber: m.accountNumber,
    instructions: m.instructions,
  }));
}

function resolveUserAddressDefaults(db: PlatformDatabase, user: PlatformUser) {
  const govObj =
    db.governorates.find((g) => g.name === user.governorate) ||
    db.governorates[0];
  const gov = govObj?.name || 'أمانة العاصمة';
  const dist =
    user.district && govObj?.districts.includes(user.district)
      ? user.district
      : govObj?.districts[0] || 'السبعين';
  const addr =
    (user.savedAddress && user.savedAddress.trim().length >= 4
      ? user.savedAddress.trim()
      : `${gov} - ${dist} - العنوان المسجل`) || `${gov} - ${dist}`;
  return { gov, dist, addr };
}

function findMatchingProducts(db: PlatformDatabase, query: string, limit = 5) {
  const norm = normalizeArabicMatchText(query);
  const stopWords = new Set(['اريد', 'شراء', 'اشتري', 'اطلب', 'طلب', 'ابغى', 'ابي', 'من', 'في', 'على', 'الدفع', 'عند', 'الاستلام', 'محفظتي', 'كم', 'سعر', 'لو', 'سمحت', 'عاجل']);
  const tokens = norm
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t) && !/^\d+$/.test(t));

  const scored = db.products
    .map((p) => {
      const store = db.stores.find((s) => s.id === p.storeId);
      if (!store || !store.isOpen) return null;
      const hay = normalizeArabicMatchText(`${p.title} ${p.description} ${p.category} ${store.name}`);
      let score = 0;
      if (norm && hay.includes(norm)) score += 10;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 3;
      }
      if (p.inStock) score += 1;
      return { product: p, store, score };
    })
    .filter((x): x is { product: (typeof db.products)[number]; store: (typeof db.stores)[number]; score: number } => Boolean(x))
    .sort((a, b) => b.score - a.score);

  const matched = tokens.length > 0 ? scored.filter((s) => s.score >= 3) : scored;
  return (matched.length > 0 ? matched : scored).slice(0, limit);
}

function findMatchingCraftStore(db: PlatformDatabase, query: string, storeId?: string) {
  if (storeId) {
    const exact = db.stores.find((s) => s.id === storeId && s.isOpen);
    if (exact) return exact;
  }
  const craftStores = db.stores.filter((s) => s.isOpen && s.vendorType === 'craftsman');
  const norm = normalizeArabicMatchText(query);
  const tokens = norm.split(/\s+/).filter((t) => t.length >= 2);
  let best = craftStores[0] || null;
  let bestScore = -1;
  for (const st of craftStores) {
    const hay = normalizeArabicMatchText(`${st.name} ${st.category} ${st.subCategory || ''} ${st.description}`);
    let score = 0;
    for (const t of tokens) {
      if (hay.includes(t)) score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      best = st;
    }
  }
  return best;
}

export async function executeLiveAction(
  deps: LiveAiBridgeDeps,
  actor: PlatformUser,
  action: string,
  payload: Record<string, unknown> = {}
): Promise<LiveToolResult> {
  const {
    db,
    withDbLock,
    saveDb,
    appendAudit,
    getOrCreateCustomerTrustScore,
    sanitizeOrderForActor,
    dispatchNotification,
  } = deps;

  const currCfg = sanitizeCurrencyConfig(db.config.currencyConfig, DEFAULT_CURRENCY_CONFIG);
  const requestedCurr = normalizeCurrencyCode(typeof payload.currencyCode === 'string' ? payload.currencyCode : currCfg.defaultDisplayCurrency);
  const activeCurrency: SupportedCurrencyCode = currCfg.enabledCurrencies.includes(requestedCurr)
    ? requestedCurr
    : currCfg.defaultDisplayCurrency;

  const isLiveAdmin =
    actor.accountStatus === 'active' &&
    (actor.role === 'admin' || Boolean(actor.isPlatformOwner));

  const allowedAdminSettings = new Set([
    'requireAdminApprovalForAll',
    'requireWhatsappOtp',
    'escrowAutoHold',
    'taxVatPercent',
    'merchantCommissionPercent',
    'craftsmanCommissionPercent',
    'driverDeliveryCommissionPercent',
    'interDistrictSurcharge',
    'interGovernorateSurcharge',
    'realEstateListingFee',
    'realEstateAdDurationDays',
    'supportWhatsappNumber',
  ]);

  const booleanAdminSettings = new Set([
    'requireAdminApprovalForAll',
    'requireWhatsappOtp',
    'escrowAutoHold',
  ]);

  const readAdminSetting = (setting: string): unknown => {
    const configRecord = db.config as unknown as Record<string, unknown>;
    return configRecord[setting];
  };

  const parseAdminSettingValue = (setting: string, rawValue: unknown): unknown => {
    if (booleanAdminSettings.has(setting)) {
      const normalized = String(rawValue).trim().toLowerCase();
      if (!['true', 'false', '1', '0', 'نعم', 'لا'].includes(normalized)) {
        throw new Error('القيمة المنطقية يجب أن تكون true أو false.');
      }
      return normalized === 'true' || normalized === '1' || normalized === 'نعم';
    }
    if (setting === 'supportWhatsappNumber') {
      const phone = String(rawValue).replace(/[^0-9+]/g, '').trim();
      if (!/^[0-9]{9,15}$/.test(phone)) {
        throw new Error('رقم واتساب الدعم غير صالح؛ أدخل أرقامًا دولية من 9 إلى 15 رقمًا.');
      }
      return phone;
    }
    const number = Number(String(rawValue).replace(/[^0-9.-]/g, ''));
    if (!Number.isFinite(number) || number < 0) {
      throw new Error('القيمة يجب أن تكون رقمًا موجبًا صالحًا.');
    }
    return number;
  };

  if (action === 'admin_database_status') {
    if (!isLiveAdmin) {
      return {
        ok: false,
        statusCode: 403,
        error: 'هذه العملية متاحة للمدير والمالك فقط.',
        reply: 'لا أستطيع عرض حالة الإدارة خارج حساب مدير أو مالك نشط.',
      };
    }
    return {
      ok: true,
      reply: `حالة المنصة: ${db.users.length} حسابًا، ${db.stores.length} متجرًا، ${db.products.length} منتجًا، ${db.orders.length} طلبًا، و${db.auditLogs.length} سجل مراقبة محفوظًا.`,
    };
  }

  if (action === 'admin_preview_config_update') {
    if (!isLiveAdmin) {
      return {
        ok: false,
        statusCode: 403,
        error: 'هذه العملية متاحة للمدير والمالك فقط.',
        reply: 'تعديل إعدادات المنصة متاح للمالك والمدير النشطين فقط.',
      };
    }
    const setting = sanitizePlainText(String(payload.setting || ''), 80);
    if (!allowedAdminSettings.has(setting)) {
      return {
        ok: false,
        statusCode: 400,
        error: 'الإعداد غير مسموح بالتعديل من المساعد الحي.',
        reply: 'لا أستطيع تغيير هذا الإعداد مباشرةً. اختر إعدادًا ماليًا أو تشغيليًا محددًا من قائمة الأمان.',
      };
    }
    try {
      const oldValue = readAdminSetting(setting);
      const newValue = parseAdminSettingValue(setting, payload.value);
      return {
        ok: true,
        reply: `معاينة فقط: سأغير «${setting}» من ${JSON.stringify(oldValue)} إلى ${JSON.stringify(newValue)}. لن يحفظ أي شيء قبل قولك: أكد التغيير.`,
      };
    } catch (error) {
      return {
        ok: false,
        statusCode: 400,
        error: error instanceof Error ? error.message : 'القيمة غير صالحة.',
        reply: error instanceof Error ? error.message : 'القيمة غير صالحة.',
      };
    }
  }

  if (action === 'admin_apply_config_update') {
    if (!isLiveAdmin) {
      return {
        ok: false,
        statusCode: 403,
        error: 'هذه العملية متاحة للمدير والمالك فقط.',
        reply: 'لا أستطيع تنفيذ التعديل خارج حساب المالك أو المدير النشط.',
      };
    }
    if (payload.confirmed !== true) {
      return {
        ok: false,
        statusCode: 400,
        error: 'التأكيد الصريح مطلوب قبل تطبيق التغيير.',
        reply: 'التغيير لم ينفذ؛ أرسل تأكيدًا صريحًا بعبارة «أكد التغيير» أولًا.',
      };
    }
    const setting = sanitizePlainText(String(payload.setting || ''), 80);
    if (!allowedAdminSettings.has(setting)) {
      return {
        ok: false,
        statusCode: 400,
        error: 'الإعداد غير مسموح بالتعديل من المساعد الحي.',
        reply: 'الإعداد المطلوب خارج قائمة التحديثات المسموحة.',
      };
    }
    try {
      const configRecord = db.config as unknown as Record<string, unknown>;
      const oldValue = configRecord[setting];
      const newValue = parseAdminSettingValue(setting, payload.value);
      configRecord[setting] = newValue;
      saveDb();
      appendAudit(
        actor.name,
        actor.role,
        'تحديث إعداد المنصة عبر المساعد التفاعلي',
        `${setting}: ${JSON.stringify(oldValue)} -> ${JSON.stringify(newValue)}`,
        'critical'
      );
      saveDb();
      return {
        ok: true,
        reply: `تم تحديث «${setting}» إلى ${JSON.stringify(newValue)} بعد التأكيد، وحُفظ في قاعدة المنصة مع سجل تدقيق حرج.`,
      };
    } catch (error) {
      return {
        ok: false,
        statusCode: 400,
        error: error instanceof Error ? error.message : 'تعذر تطبيق التغيير.',
        reply: error instanceof Error ? error.message : 'تعذر تطبيق التغيير.',
      };
    }
  }

  // 0. Interpret free-form command (from text bar / voice transcript)
  if (action === 'interpret_and_prepare') {
    const command = sanitizePlainText(String(payload.command || payload.text || ''), 400);
    const activeDraftKind = typeof payload.activeDraftKind === 'string' ? payload.activeDraftKind : '';
    const intent = parseLiveCommandToActionIntent(command);

    if (intent.kind === 'order_tracking') {
      return executeLiveAction(deps, actor, 'check_live_status', {
        trackingCode: intent.trackingCode,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'wallet_topup') {
      const amountYer = Math.max(500, intent.amountYer || 10000);
      const pmOptions = buildPaymentMethodOptions(db).filter((m) => m.code !== 'cod');
      const provider = (intent.paymentHint && intent.paymentHint !== 'wallet' && intent.paymentHint !== 'cod'
        ? intent.paymentHint
        : pmOptions[0]?.code || 'jaib') as WalletProvider;
      const draft: LiveWalletTopupDraft = {
        kind: 'wallet_topup',
        draftId: `dr-top-${Date.now()}`,
        amountYer,
        currencyCode: activeCurrency,
        displayAmount: convertFromBaseYer(amountYer, activeCurrency, currCfg),
        walletProvider: provider,
        availablePaymentMethods: pmOptions,
      };
      return {
        ok: true,
        draft,
        reply: `جهزت لك طلب شحن المحفظة بمبلغ ${formatCurrencyAmount(draft.displayAmount, activeCurrency)} عبر ${provider}. أدخل رقم الحوالة الحقيقي واضغط تأكيد لإرسال الطلب.`,
      };
    }
    if (intent.kind === 'craft_booking') {
      return executeLiveAction(deps, actor, 'prepare_craft_draft', {
        query: command,
        urgency: intent.urgency,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'transport_booking') {
      return executeLiveAction(deps, actor, 'prepare_transport_draft', {
        cargoTitle: command,
        vehicleType: intent.vehicleType || 'sedan',
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'confirm') {
      const activeDraft = payload.activeDraft as Record<string, unknown> | undefined;
      if (activeDraft && typeof activeDraft.kind === 'string') {
        if (activeDraft.kind === 'order') {
          return executeLiveAction(deps, actor, 'confirm_purchase', {
            ...activeDraft,
            ...payload,
            currencyCode: activeCurrency,
          });
        }
        if (activeDraft.kind === 'craft_quote') {
          return executeLiveAction(deps, actor, 'confirm_craft_booking', {
            ...activeDraft,
            ...payload,
            currencyCode: activeCurrency,
          });
        }
        if (activeDraft.kind === 'transport') {
          return executeLiveAction(deps, actor, 'confirm_transport_booking', {
            ...activeDraft,
            ...payload,
            currencyCode: activeCurrency,
          });
        }
      }
      if (!activeDraftKind) {
        return {
          ok: false,
          statusCode: 400,
          error: 'لا توجد مسودة جاهزة للتأكيد بعد — أخبرني بما تريد شراءه أو حجزه أولاً.',
          reply: 'أخبرني بما تريد شراءه أو حجزه أولاً وسأجهزه لك فوراً.',
        };
      }
    }
    return executeLiveAction(deps, actor, 'prepare_purchase_draft', {
      query: command,
      quantity: intent.quantity,
      currencyCode: activeCurrency,
    });
  }

  // 1. Search marketplace
  if (action === 'search_marketplace') {
    const query = sanitizePlainText(String(payload.query || ''), 200);
    const hits = findMatchingProducts(db, query, 5);
    return {
      ok: true,
      matches: hits.map((h) => ({
        kind: 'product',
        id: h.product.id,
        title: h.product.title,
        subtitle: `${h.store.name} · ${h.store.governorate}`,
        price: h.product.price,
        storeId: h.store.id,
      })),
      reply:
        hits.length > 0
          ? `وجدت لك: ${hits
              .slice(0, 3)
              .map((h) => `${h.product.title} من ${h.store.name} (${formatCurrencyAmount(convertFromBaseYer(h.product.price, activeCurrency, currCfg), activeCurrency)})`)
              .join('، ')}. هل تحب أجهز لك طلب شراء؟`
          : 'لم أجد منتجاً مطابقاً، جرب اسم منتج آخر مثل عسل سدر أو بن حرازي.',
    };
  }

  // 2. Prepare Purchase Draft
  if (action === 'prepare_purchase_draft') {
    const productId = typeof payload.productId === 'string' ? payload.productId.trim() : '';
    const query = sanitizePlainText(String(payload.query || ''), 200);
    const qty = Math.min(99, Math.max(1, Math.round(Number(payload.quantity || 1))));

    let product = productId ? db.products.find((p) => p.id === productId) : undefined;
    const initStoreId = product ? product.storeId : '';
    let store = initStoreId ? db.stores.find((s) => s.id === initStoreId) : undefined;
    if (!product || !store) {
      const hit = findMatchingProducts(db, query || 'عسل', 1)[0];
      if (!hit) {
        return {
          ok: false,
          statusCode: 404,
          error: 'لم أتمكن من العثور على منتج متاح مطابق لطلبك.',
          reply: 'لم أجد هذا المنتج متوفراً الآن، يمكنك كتابة أو قول اسم منتج آخر مثل عسل سدر أو بن حرازي.',
        };
      }
      product = hit.product;
      store = hit.store;
    }
    if (!store.isOpen) {
      return {
        ok: false,
        statusCode: 400,
        error: `المتجر (${store.name}) مغلق حالياً.`,
        reply: `متجر ${store.name} مغلق حالياً، دعني أرشح لك متجراً مفتوحاً بدلاً منه.`,
      };
    }

    const userDefaults = resolveUserAddressDefaults(db, actor);
    const dropoffGovernorate = String(payload.dropoffGovernorate || userDefaults.gov).trim() || userDefaults.gov;
    const dropoffDistrict = String(payload.dropoffDistrict || userDefaults.dist).trim() || userDefaults.dist;
    const dropoffAddress = String(payload.dropoffAddress || userDefaults.addr).trim() || userDefaults.addr;

    const unitPriceYer = product.price;
    const subtotalYer = unitPriceYer * qty;
    const pickupGovObj = db.governorates.find((g) => g.name === store!.governorate);
    const baseFee = pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200;
    const deliveryFeeYer = calculateDeliveryFee({
      baseGovernorateFee: baseFee,
      pickupGovernorate: store.governorate,
      pickupDistrict: store.district,
      dropoffGovernorate,
      dropoffDistrict,
      config: db.config,
    });
    const financials = calculateOrderFinancials({
      orderSubtotal: subtotalYer,
      deliveryFee: deliveryFeeYer,
      vendorType: store.vendorType,
      config: db.config,
      commissionOverridePercent: store.commissionOverridePercent,
    });

    const customerTrust = getOrCreateCustomerTrustScore(actor);
    const codEligibility = evaluateCustomerCodEligibility({
      trustScore: customerTrust,
      orderTotal: financials.totalCustomerPayable,
    });
    const paymentMethods = buildPaymentMethodOptions(db);
    const displayTotal = convertFromBaseYer(financials.totalCustomerPayable, activeCurrency, currCfg);
    const exchangeRate = getCurrencyRateToBaseYer(activeCurrency, currCfg);

    const draft: LiveOrderDraft = {
      kind: 'order',
      draftId: `dr-ord-${Date.now()}`,
      storeId: store.id,
      storeName: store.name,
      vendorType: store.vendorType,
      items: [
        {
          productId: product.id,
          title: product.title,
          qty,
          unitPriceYer,
          image: product.image,
          unitLabel: product.unitLabel,
        },
      ],
      subtotalYer,
      deliveryFeeYer,
      totalPayableYer: financials.totalCustomerPayable,
      pickupGovernorate: store.governorate,
      pickupDistrict: store.district,
      dropoffGovernorate,
      dropoffDistrict,
      dropoffAddress,
      currencyCode: activeCurrency,
      displayTotal,
      exchangeRate,
      codEligible: codEligibility.isCodAllowed,
      codReason: codEligibility.reason,
      walletBalanceYer: actor.walletBalance,
      canPayFromWallet: actor.walletBalance >= financials.totalCustomerPayable,
      availablePaymentMethods: paymentMethods,
    };

    return {
      ok: true,
      draft,
      reply: `جهزت لك مسودة شراء ${product.title} (الكمية ${qty}) من ${store.name}. الإجمالي شامل التوصيل ${formatCurrencyAmount(displayTotal, activeCurrency)}. راجع العنوان وطريقة الدفع ثم اضغط تأكيد وإتمام العملية.`,
    };
  }

  // 3. Confirm Purchase (Real PlatformOrder inside withDbLock)
  if (action === 'confirm_purchase') {
    if (!hasPermission(actor, 'place_orders')) {
      return {
        ok: false,
        statusCode: 403,
        error: 'حسابك لا يمتلك صلاحية إنشاء الطلبات.',
        reply: 'حسابك الحالي لا يملك صلاحية تنفيذ طلبات الشراء.',
      };
    }

    return withDbLock(() => {
      const productId = String(payload.productId || '').trim();
      const rawItems = Array.isArray(payload.items)
        ? (payload.items as { productId: string; qty: number; offerId?: string }[])
        : productId
          ? [{ productId, qty: Number(payload.quantity || 1) }]
          : [];

      if (rawItems.length === 0) {
        return {
          ok: false,
          statusCode: 400,
          error: 'يرجى تحديد منتج واحد على الأقل لتأكيد الشراء.',
          reply: 'لم يتحدد المنتج بعد، يرجى اختيار المنتج أولاً.',
        };
      }

      const firstProd = db.products.find((p) => p.id === rawItems[0].productId);
      const store = db.stores.find((s) => s.id === (payload.storeId || firstProd?.storeId));
      if (!store) {
        return { ok: false, statusCode: 404, error: 'المتجر غير موجود.', reply: 'المتجر غير موجود.' };
      }
      if (!store.isOpen) {
        return { ok: false, statusCode: 400, error: 'المتجر مغلق حالياً.', reply: 'هذا المتجر مغلق حالياً.' };
      }

      const defaults = resolveUserAddressDefaults(db, actor);
      const targetGov = String(payload.dropoffGovernorate || defaults.gov).trim() || defaults.gov;
      const targetDist = String(payload.dropoffDistrict || defaults.dist).trim() || defaults.dist;
      const dropoffAddress = String(payload.dropoffAddress || defaults.addr).trim();
      if (dropoffAddress.length < 4) {
        return {
          ok: false,
          statusCode: 400,
          error: 'يرجى إدخال عنوان التوصيل التفصيلي (4 أحرف على الأقل).',
          reply: 'أحتاج عنوان التوصيل التفصيلي لإتمام الطلب.',
        };
      }

      const now = new Date().toISOString();
      const allowNegativeStock = Boolean(store.businessSettings?.allowNegativeStock);
      const verifiedItems: PlatformOrder['items'] = [];

      for (const item of rawItems) {
        const product = db.products.find((p) => p.id === item.productId && p.storeId === store.id);
        if (!product) {
          return {
            ok: false,
            statusCode: 400,
            error: 'أحد المنتجات لم يعد متاحاً في المتجر.',
            reply: 'أحد المنتجات لم يعد متاحاً في المتجر.',
          };
        }
        if (!product.inStock && !allowNegativeStock) {
          return {
            ok: false,
            statusCode: 400,
            error: `الصنف (${product.title}) نفذت كميته حالياً.`,
            reply: `عذراً، الصنف ${product.title} نفذت كميته حالياً.`,
          };
        }
        const cleanQty = Math.min(99, Math.max(1, Math.round(Number(item.qty || 1))));
        if (product.trackInventory !== false && !product.isService) {
          const avail = Math.round(product.stockQty ?? (product.inStock ? 100 : 0));
          if (avail - cleanQty < 0 && !allowNegativeStock) {
            return {
              ok: false,
              statusCode: 409,
              error: `الكمية المطلوبة من (${product.title}) تتجاوز المخزون المتاح (${avail}).`,
              reply: `الكمية المتاحة من ${product.title} هي ${avail} فقط.`,
            };
          }
        }
        let unitPrice = product.price;
        let verifiedOfferId: string | undefined;
        if (item.offerId) {
          const offer = db.businessOffers.find(
            (o) => o.id === item.offerId && o.storeId === store.id && o.productId === product.id
          );
          if (offer && offer.publishedToStorefront && evaluateOfferEffectiveStatus(offer, product, Date.now()) === 'active') {
            unitPrice = offer.offerPrice;
            verifiedOfferId = offer.id;
          }
        }
        verifiedItems.push({
          productId: product.id,
          title: product.title,
          qty: cleanQty,
          unitPrice,
          offerId: verifiedOfferId,
          image: product.image,
          unitLabel: product.unitLabel,
        });
      }

      const subtotal = verifiedItems.reduce((acc, i) => acc + i.unitPrice * i.qty, 0);
      const pickupGovObj = db.governorates.find((g) => g.name === store.governorate);
      const deliveryFee = calculateDeliveryFee({
        baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
        pickupGovernorate: store.governorate,
        pickupDistrict: store.district,
        dropoffGovernorate: targetGov,
        dropoffDistrict: targetDist,
        config: db.config,
      });
      const financials = calculateOrderFinancials({
        orderSubtotal: subtotal,
        deliveryFee,
        vendorType: store.vendorType,
        config: db.config,
        commissionOverridePercent: store.commissionOverridePercent,
      });

      const activePaymentMethods = getActivePaymentMethods(
        mergePaymentMethods(db.config.paymentMethods, db.config),
        db.config
      );
      const payFromWallet = Boolean(payload.payFromWallet);
      const method: WalletProvider =
        typeof payload.paymentMethod === 'string' && payload.paymentMethod.trim()
          ? (payload.paymentMethod.trim() as WalletProvider)
          : 'cod';
      const selectedPm = activePaymentMethods.find((m) => m.code === method);
      if (!payFromWallet && !selectedPm) {
        return {
          ok: false,
          statusCode: 400,
          error: 'وسيلة الدفع المختارة معطلة مؤقتاً أو غير متاحة.',
          reply: 'وسيلة الدفع المختارة غير متاحة حالياً، اختر وسيلة أخرى.',
        };
      }

      const customerUser = db.users.find((u) => u.id === actor.id) || actor;
      const customerTrust = getOrCreateCustomerTrustScore(customerUser);
      const codEligibility = evaluateCustomerCodEligibility({
        trustScore: customerTrust,
        orderTotal: financials.totalCustomerPayable,
      });
      if (method === 'cod' && !payFromWallet && !codEligibility.isCodAllowed) {
        return {
          ok: false,
          statusCode: 403,
          error: codEligibility.reason || 'تم إيقاف الدفع عند الاستلام مؤقتاً لحسابك.',
          reply: codEligibility.reason || 'الدفع عند الاستلام غير متاح لهذا الطلب؛ يمكنك السداد بالمحفظة.',
        };
      }

      const isCodOrder = method === 'cod' && !payFromWallet;
      const isExternalTransfer = !isCodOrder && !payFromWallet;
      let validatedExternalRef: string | undefined;

      if (isExternalTransfer) {
        if (selectedPm?.requiresReference !== false) {
          const refCheck = validateRealTransferReference(
            typeof payload.paymentReference === 'string' ? payload.paymentReference : ''
          );
          if (refCheck.ok === false) {
            return { ok: false, statusCode: 400, error: refCheck.error, reply: refCheck.error };
          }
          if (
            findDuplicateTransferReference({
              reference: refCheck.reference,
              orders: db.orders,
              transactions: db.transactions,
              transportRequests: db.directTransportRequests,
              realEstateAds: db.realEstateAds,
            })
          ) {
            const dupMsg = 'رقم الحوالة / الإشعار المرجعي مستخدم مسبقاً في طلب أو عملية أخرى.';
            return { ok: false, statusCode: 409, error: dupMsg, reply: dupMsg };
          }
          validatedExternalRef = refCheck.reference;
        }
      }

      if (payFromWallet) {
        if (customerUser.walletBalance < financials.totalCustomerPayable) {
          const lowMsg = 'رصيد محفظتك داخل المنصة لا يكفي لتغطية قيمة الطلب والتوصيل.';
          return { ok: false, statusCode: 400, error: lowMsg, reply: lowMsg };
        }
        customerUser.walletBalance = Math.round(
          customerUser.walletBalance - financials.totalCustomerPayable
        );
      }

      const newOrderId = `ord-${Date.now()}`;
      const trackingCode = `KNZ-${Math.floor(1000 + Math.random() * 9000)}`;

      for (const item of verifiedItems) {
        const product = db.products.find((p) => p.id === item.productId);
        if (product && product.trackInventory !== false && !product.isService) {
          const applied = applyStockMovementToProduct({
            product,
            movementType: 'sale',
            unitQty: item.qty,
            conversionFactor: 1,
            unitName: product.baseUnit || product.unitLabel || 'قطعة',
            allowNegativeStock,
            referenceType: 'storefront_order',
            referenceId: newOrderId,
            reason: `طلب مساعد لايف ${trackingCode}`,
            actorUserId: customerUser.id,
            actorName: customerUser.name,
            now,
          });
          if (applied.ok) {
            product.stockQty = applied.nextStockQty;
            product.inStock = applied.nextInStock;
            db.stockMovements.unshift(applied.movement);
          }
        }
      }

      const refCode = payFromWallet
        ? `WLT-${generateChallengeId('WA').slice(3)}`
        : validatedExternalRef;
      const dropoffLat = typeof payload.dropoffLat === 'number' ? payload.dropoffLat : undefined;
      const dropoffLng = typeof payload.dropoffLng === 'number' ? payload.dropoffLng : undefined;
      const hasValidGps = isValidGeoCoordinate(dropoffLat, dropoffLng);
      const routeCoords = buildOrderRouteCoordinates({
        pickupGovernorate: store.governorate,
        pickupDistrict: store.district,
        dropoffGovernorate: targetGov,
        dropoffDistrict: targetDist,
        driverProgress: 12,
        dropoffLat: hasValidGps ? dropoffLat : undefined,
        dropoffLng: hasValidGps ? dropoffLng : undefined,
      });

      const deliveryPin = generateSecurityPin();
      const pickupPin = generateSecurityPin();
      const rateAtOrder = getCurrencyRateToBaseYer(activeCurrency, currCfg);
      const displayTotal = convertFromBaseYer(financials.totalCustomerPayable, activeCurrency, currCfg);

      const newOrder: PlatformOrder = {
        id: newOrderId,
        trackingCode,
        customerId: customerUser.id,
        customerName: customerUser.name,
        customerPhone: customerUser.phone,
        storeId: store.id,
        storeName: store.name,
        vendorType: store.vendorType,
        pickupGovernorate: store.governorate,
        pickupDistrict: store.district,
        dropoffGovernorate: targetGov,
        dropoffDistrict: targetDist,
        dropoffAddress,
        coordinates: routeCoords,
        items: verifiedItems,
        paymentMethod: method,
        paymentReference: refCode,
        paidFromWallet: payFromWallet,
        status: isExternalTransfer ? 'pending_review' : 'awaiting_driver',
        financials,
        settlementStatus: 'pending',
        paymentVerificationStatus: payFromWallet
          ? 'verified_wallet'
          : isCodOrder
            ? 'cod_cash'
            : 'pending_transfer_check',
        escrowStage: payFromWallet
          ? 'held_in_escrow'
          : isCodOrder
            ? 'cod_pending_collection'
            : 'awaiting_payment_verification',
        deliveryPin,
        pickupPin,
        disputeStatus: 'none',
        escrowVerifiedAt: payFromWallet ? now : undefined,
        currencyCode: activeCurrency,
        exchangeRateAtOrder: rateAtOrder,
        displayTotal,
        createdAt: now,
        updatedAt: now,
      };

      db.orders.unshift(newOrder);

      if (newOrder.paymentMethod !== 'cod' || payFromWallet) {
        db.transactions.unshift({
          id: `tx-${Date.now()}`,
          orderId: newOrder.id,
          actorUserId: customerUser.id,
          fromUser: newOrder.customerName,
          toUser: 'حساب ضمان كنز اليمن',
          walletProvider: newOrder.paymentMethod,
          referenceCode: refCode || 'WALLET-TX',
          amount: financials.totalCustomerPayable,
          currencyCode: activeCurrency,
          originalAmount: displayTotal,
          exchangeRateToYer: rateAtOrder,
          txType: 'customer_payment',
          status: payFromWallet ? 'verified' : 'pending',
          note: payFromWallet
            ? `خصم وحجز فوري في الضمان عبر المساعد لايف لطلب ${trackingCode}`
            : `حوالة ${newOrder.paymentMethod} لطلب ${trackingCode} — بانتظار المراجعة`,
          createdAt: now,
        });
      }

      db.chatMessages.push({
        id: `msg-${Date.now()}`,
        orderId: newOrder.id,
        senderId: 'system',
        senderName: 'المساعد لايف — ضمان كنز اليمن',
        senderRole: 'staff',
        text: `تم إنشاء الطلب ${trackingCode} عبر المساعد لايف. رمز تأكيد الاستلام السري الخاص بك: ${deliveryPin}.`,
        createdAt: now,
      });

      appendAudit(
        customerUser.name,
        customerUser.role,
        `إتمام شراء عبر المساعد لايف ${trackingCode} بقيمة ${financials.totalCustomerPayable} ر.ي`,
        store.name,
        'info'
      );
      dispatchNotification({
        section: 'merchant',
        eventType: 'order_status',
        kind: 'order:created',
        title: `طلب جديد ${trackingCode}`,
        body: `طلب جديد من ${customerUser.name} لمتجر ${store.name}.`,
        entityType: 'order',
        entityId: newOrder.id,
        storeId: store.id,
        orderId: newOrder.id,
        actorUserId: customerUser.id,
        targetUserIds: [store.ownerId],
      });
      saveDb();

      const sanitized = sanitizeOrderForActor(newOrder, customerUser);
      const receipt: LiveCompletedReceipt = {
        kind: 'order',
        id: newOrder.id,
        trackingCode: newOrder.trackingCode,
        deliveryPin: newOrder.deliveryPin,
        status: newOrder.status,
        statusLabelAr: mapLiveOrderStatusArabic(newOrder.status, 'order'),
        totalYer: financials.totalCustomerPayable,
        currencyCode: activeCurrency,
        displayTotal,
        summaryAr: `تم تأكيد طلبك ${trackingCode} من ${store.name} بنجاح. رمز تأكيد الاستلام الخاص بك هو ${deliveryPin}، وسأبقى معك حتى يصلك الكابتن.`,
        createdAt: now,
      };

      return {
        ok: true,
        receipt,
        order: sanitized,
        walletBalance: customerUser.walletBalance,
        reply: receipt.summaryAr,
      };
    });
  }

  // 4. Prepare Craft Quote Draft
  if (action === 'prepare_craft_draft') {
    const query = sanitizePlainText(String(payload.query || payload.problemTitle || ''), 200);
    const store = findMatchingCraftStore(
      db,
      query,
      typeof payload.storeId === 'string' ? payload.storeId : undefined
    );
    if (!store) {
      return {
        ok: false,
        statusCode: 404,
        error: 'لا يوجد فني صيانة متاح حالياً.',
        reply: 'لم أجد فني صيانة مفتوحاً حالياً في المنصة.',
      };
    }
    const defaults = resolveUserAddressDefaults(db, actor);
    const urgency: 'normal' | 'urgent' | 'emergency' =
      payload.urgency === 'emergency' || payload.urgency === 'urgent'
        ? payload.urgency
        : 'normal';

    const problemTitle = sanitizePlainText(
      String(payload.problemTitle || query || `طلب صيانة لدى ${store.name}`),
      100
    );
    const problemDescription = sanitizePlainText(
      String(
        payload.problemDescription ||
          `طلب معاينة وإصلاح عاجل: ${problemTitle} في ${defaults.gov} - ${defaults.dist}`
      ),
      400
    );

    const draft: LiveCraftQuoteDraft = {
      kind: 'craft_quote',
      draftId: `dr-craft-${Date.now()}`,
      storeId: store.id,
      storeName: store.name,
      serviceCategory: store.subCategory || store.category,
      problemTitle: problemTitle.length >= 4 ? problemTitle : `معاينة ${store.category}`,
      problemDescription:
        problemDescription.length >= 10
          ? problemDescription
          : `${problemTitle} — نرجو إرسال الفني للمعاينة والتسعير`,
      governorate: String(payload.governorate || defaults.gov),
      district: String(payload.district || defaults.dist),
      address: String(payload.address || defaults.addr),
      urgency,
      currencyCode: activeCurrency,
    };

    return {
      ok: true,
      draft,
      reply: `جهزت لك مسودة حجز فني لدى (${store.name}) لمشكلة: ${draft.problemTitle}. راجع الموقع واضغط تأكيد لإرسال طلب المعاينة فوراً.`,
    };
  }

  // 5. Confirm Craft Booking
  if (action === 'confirm_craft_booking') {
    if (!hasPermission(actor, 'place_orders')) {
      return { ok: false, statusCode: 403, error: 'غير مصرح بحجز الخدمات المهنية.', reply: 'غير مصرح.' };
    }
    return withDbLock(() => {
      const store = db.stores.find((s) => s.id === payload.storeId);
      const defaults = resolveUserAddressDefaults(db, actor);
      const body = {
        storeId: store?.id || String(payload.storeId || ''),
        problemTitle: sanitizePlainText(String(payload.problemTitle || ''), 120),
        problemDescription: sanitizePlainText(
          String(
            payload.problemDescription ||
              `${String(payload.problemTitle || 'طلب صيانة')} — معاينة وتنفيذ في الموقع`
          ),
          500
        ),
        governorate: String(payload.governorate || defaults.gov),
        district: String(payload.district || defaults.dist),
        address: String(payload.address || defaults.addr),
        urgency: (payload.urgency === 'emergency' || payload.urgency === 'urgent'
          ? payload.urgency
          : 'normal') as 'normal' | 'urgent' | 'emergency',
      };
      const validation = validateCraftQuoteRequest(body, store);
      if (!validation.valid || !store) {
        const err = validation.error || 'بيانات حجز الفني غير مكتملة.';
        return { ok: false, statusCode: 400, error: err, reply: err };
      }

      const now = new Date().toISOString();
      const newQuote: CraftQuote = {
        id: `qt-${Date.now()}`,
        customerId: actor.id,
        customerName: actor.name,
        customerPhone: actor.phone,
        craftsmanUserId: store.ownerId,
        storeId: store.id,
        storeName: store.name,
        serviceCategory: store.subCategory || store.category,
        problemTitle: body.problemTitle,
        problemDescription: body.problemDescription,
        governorate: body.governorate,
        district: body.district,
        address: body.address,
        urgency: body.urgency,
        status: 'pending_quote',
        createdAt: now,
        updatedAt: now,
      };
      db.craftQuotes.unshift(newQuote);
      appendAudit(
        actor.name,
        actor.role,
        `حجز خدمة مهنية عبر المساعد لايف (${newQuote.problemTitle}) لدى ${store.name}`,
        newQuote.id,
        'info'
      );
      dispatchNotification({
        section: 'craftsman',
        eventType: 'craft_quotes',
        kind: 'craft:quote',
        title: `طلب معاينة جديد: ${newQuote.problemTitle}`,
        body: `أرسل ${actor.name} طلب معاينة مهنية لمتجر ${store.name}.`,
        entityType: 'craft_quote',
        entityId: newQuote.id,
        storeId: store.id,
        actorUserId: actor.id,
        targetUserIds: [store.ownerId],
      });
      saveDb();

      const receipt: LiveCompletedReceipt = {
        kind: 'craft_quote',
        id: newQuote.id,
        trackingCode: newQuote.id.toUpperCase(),
        status: newQuote.status,
        statusLabelAr: mapLiveOrderStatusArabic(newQuote.status, 'craft_quote'),
        summaryAr: `تم إرسال حجز المعاينة إلى ${store.name} بنجاح برقم ${newQuote.id}. سيتم إشعارك فور تسعيرة الفني.`,
        createdAt: now,
      };

      return {
        ok: true,
        receipt,
        quote: newQuote,
        reply: receipt.summaryAr,
      };
    });
  }

  // 6. Prepare Direct Transport Draft
  if (action === 'prepare_transport_draft') {
    const defaults = resolveUserAddressDefaults(db, actor);
    const pickupGov = String(payload.pickupGovernorate || defaults.gov);
    const pickupDist = String(payload.pickupDistrict || defaults.dist);
    const pickupAddr = String(payload.pickupAddress || defaults.addr);
    const dropoffGov = String(payload.dropoffGovernorate || defaults.gov);
    const dropoffDist = String(payload.dropoffDistrict || defaults.dist);
    const dropoffAddr = String(payload.dropoffAddress || `${dropoffGov} - ${dropoffDist} - نقطة التسليم`);

    const vehicleType: TransportVehicleType = (
      ['motorcycle', 'sedan', 'suv', 'bus', 'van', 'taxi', 'luxury', 'pickup', 'truck'].includes(String(payload.vehicleType || ''))
        ? payload.vehicleType
        : 'sedan'
    ) as TransportVehicleType;

    const pickupGovObj = db.governorates.find((g) => g.name === pickupGov);
    const estimate = calculateDirectTransportEstimate({
      baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
      pickupGovernorate: pickupGov,
      pickupDistrict: pickupDist,
      dropoffGovernorate: dropoffGov,
      dropoffDistrict: dropoffDist,
      vehicleType,
      config: db.config,
    });

    const cargoTitle = sanitizePlainText(
      String(payload.cargoTitle || 'توصيل طرد مباشر'),
      120
    );
    const displayTotal = convertFromBaseYer(estimate.estimatedTariff, activeCurrency, currCfg);
    const pmOptions = buildPaymentMethodOptions(db);

    const draft: LiveTransportDraft = {
      kind: 'transport',
      draftId: `dr-tr-${Date.now()}`,
      transportType: payload.transportType === 'passenger' ? 'passenger' : 'cargo',
      vehicleType,
      cargoTitle: cargoTitle.length >= 3 ? cargoTitle : 'توصيل شحنة مباشرة',
      cargoDescription: sanitizePlainText(
        String(payload.cargoDescription || `${cargoTitle} (${TRANSPORT_VEHICLE_LABELS[vehicleType]})`),
        300
      ),
      pickupGovernorate: pickupGov,
      pickupDistrict: pickupDist,
      pickupAddress: pickupAddr,
      dropoffGovernorate: dropoffGov,
      dropoffDistrict: dropoffDist,
      dropoffAddress: dropoffAddr,
      recipientName: String(payload.recipientName || actor.name),
      recipientPhone: String(payload.recipientPhone || actor.phone),
      estimatedTariffYer: estimate.estimatedTariff,
      customerBudgetYer: estimate.estimatedTariff,
      currencyCode: activeCurrency,
      displayTotal,
      walletBalanceYer: actor.walletBalance,
      canPayFromWallet: actor.walletBalance >= estimate.estimatedTariff,
      availablePaymentMethods: pmOptions,
    };

    return {
      ok: true,
      draft,
      reply: `جهزت لك مسودة حجز توصيل (${TRANSPORT_VEHICLE_LABELS[vehicleType]}) بتعرفة تقديرية ${formatCurrencyAmount(displayTotal, activeCurrency)}. راجع العناوين وطريقة الدفع ثم اضغط تأكيد لإرسالها للكباتن.`,
    };
  }

  // 7. Confirm Transport Booking
  if (action === 'confirm_transport_booking') {
    if (!hasPermission(actor, 'direct_transport')) {
      return { ok: false, statusCode: 403, error: 'حسابك لا يملك صلاحية النقل المباشر.', reply: 'غير مصرح.' };
    }
    return withDbLock(() => {
      const defaults = resolveUserAddressDefaults(db, actor);
      const vehicleType = (
        ['motorcycle', 'sedan', 'suv', 'bus', 'van', 'taxi', 'luxury', 'pickup', 'truck'].includes(String(payload.vehicleType || ''))
          ? payload.vehicleType
          : 'sedan'
      ) as TransportVehicleType;

      const pickupGovernorate = String(payload.pickupGovernorate || defaults.gov);
      const pickupDistrict = String(payload.pickupDistrict || defaults.dist);
      const dropoffGovernorate = String(payload.dropoffGovernorate || defaults.gov);
      const dropoffDistrict = String(payload.dropoffDistrict || defaults.dist);

      const pickupGovObj = db.governorates.find((g) => g.name === pickupGovernorate);
      const estimate = calculateDirectTransportEstimate({
        baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
        pickupGovernorate,
        pickupDistrict,
        dropoffGovernorate,
        dropoffDistrict,
        vehicleType,
        config: db.config,
      });

      const customerBudgetYer = Math.max(
        400,
        Math.round(Number(payload.customerBudgetYer || estimate.estimatedTariff))
      );

      const body = {
        recipientName: String(payload.recipientName || actor.name).trim(),
        recipientPhone:
          typeof payload.recipientPhone === 'string' && isValidYemeniMobile(payload.recipientPhone)
            ? normalizeYemeniPhone(payload.recipientPhone)
            : actor.phone,
        pickupGovernorate,
        pickupDistrict,
        pickupAddress: String(payload.pickupAddress || defaults.addr),
        dropoffGovernorate,
        dropoffDistrict,
        dropoffAddress: String(payload.dropoffAddress || `${defaults.gov} - ${defaults.dist} - وجهة التسليم`),
        vehicleType,
        transportType: (payload.transportType === 'passenger' ? 'passenger' : 'cargo') as 'cargo' | 'passenger',
        cargoTitle: sanitizePlainText(String(payload.cargoTitle || 'توصيل شحنة عبر المساعد لايف'), 120),
        cargoDescription: sanitizePlainText(
          String(payload.cargoDescription || payload.cargoTitle || 'توصيل شحنة عبر المساعد لايف'),
          400
        ),
        pricingMode: 'instant' as const,
        customerBudget: customerBudgetYer,
      };

      const validation = validateDirectTransportPayload(body, db.governorates);
      if (validation.ok === false) {
        return {
          ok: false,
          statusCode: 400,
          error: validation.error || 'بيانات النقل غير مكتملة.',
          reply: validation.error || 'بيانات النقل غير مكتملة.',
        };
      }
      const payFromWallet = Boolean(payload.payFromWallet);
      const method: WalletProvider =
        typeof payload.paymentMethod === 'string' && payload.paymentMethod.trim()
          ? (payload.paymentMethod.trim() as WalletProvider)
          : 'cod';
      const activeMethods = getActivePaymentMethods(
        mergePaymentMethods(db.config.paymentMethods, db.config),
        db.config
      );
      const selectedPm = activeMethods.find((m) => m.code === method);
      if (!payFromWallet && !selectedPm) {
        return { ok: false, statusCode: 400, error: 'وسيلة الدفع غير متاحة حالياً.', reply: 'وسيلة الدفع غير متاحة.' };
      }

      let validatedExternalRef: string | undefined;
      if (!payFromWallet && method !== 'cod' && selectedPm?.requiresReference !== false) {
        const refCheck = validateRealTransferReference(
          typeof payload.paymentReference === 'string' ? payload.paymentReference : ''
        );
        if (refCheck.ok === false) {
          return { ok: false, statusCode: 400, error: refCheck.error, reply: refCheck.error };
        }
        if (
          findDuplicateTransferReference({
            reference: refCheck.reference,
            orders: db.orders,
            transactions: db.transactions,
            transportRequests: db.directTransportRequests,
            realEstateAds: db.realEstateAds,
          })
        ) {
          const dupMsg = 'رقم الحوالة مستخدم مسبقاً في عملية أخرى.';
          return { ok: false, statusCode: 409, error: dupMsg, reply: dupMsg };
        }
        validatedExternalRef = refCheck.reference;
      }

      const customerUser = db.users.find((u) => u.id === actor.id) || actor;
      if (payFromWallet) {
        if (customerUser.walletBalance < customerBudgetYer) {
          const err = 'رصيد محفظتك داخل المنصة لا يكفي لتغطية قيمة الرحلة.';
          return { ok: false, statusCode: 400, error: err, reply: err };
        }
        customerUser.walletBalance = Math.round(customerUser.walletBalance - customerBudgetYer);
      }

      const now = new Date().toISOString();
      const trackingCode = `TR-${Math.floor(1000 + Math.random() * 9000)}`;
      const displayTotal = convertFromBaseYer(customerBudgetYer, activeCurrency, currCfg);
      const requestItem: DirectTransportRequest = {
        id: `tr-${Date.now()}-${Math.floor(Math.random() * 900)}`,
        trackingCode,
        customerId: customerUser.id,
        customerName: customerUser.name,
        customerPhone: customerUser.phone,
        recipientName: body.recipientName,
        recipientPhone: validation.normalizedRecipientPhone,
        pickupGovernorate: body.pickupGovernorate,
        pickupDistrict: body.pickupDistrict,
        pickupAddress: body.pickupAddress,
        dropoffGovernorate: body.dropoffGovernorate,
        dropoffDistrict: body.dropoffDistrict,
        dropoffAddress: body.dropoffAddress,
        scope: estimate.scope,
        vehicleType,
        transportType: body.transportType,
        cargoTitle: body.cargoTitle,
        cargoDescription: body.cargoDescription,
        pricingMode: 'instant',
        estimatedTariff: estimate.estimatedTariff,
        customerBudget: customerBudgetYer,
        currencyCode: activeCurrency,
        originalAmount: displayTotal,
        paymentMethod: method,
        paymentReference: payFromWallet
          ? `WLT-${generateChallengeId('WL').slice(3)}`
          : validatedExternalRef,
        paidFromWallet: payFromWallet,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };

      db.directTransportRequests.unshift(requestItem);
      appendAudit(
        customerUser.name,
        customerUser.role,
        `حجز نقل مباشر عبر المساعد لايف ${trackingCode}`,
        trackingCode,
        'info'
      );
      dispatchNotification({
        section: 'transport',
        eventType: 'transport_activity',
        kind: 'transport:created',
        title: `طلب نقل جديد ${trackingCode}`,
        body: `${requestItem.cargoTitle} (${requestItem.pickupGovernorate} ← ${requestItem.dropoffGovernorate}).`,
        entityType: 'transport',
        entityId: requestItem.id,
        actorUserId: customerUser.id,
        targetRoles: ['driver', 'admin'],
        broadcastToSubscribers: true,
      });
      saveDb();

      const receipt: LiveCompletedReceipt = {
        kind: 'transport',
        id: requestItem.id,
        trackingCode,
        status: requestItem.status,
        statusLabelAr: mapLiveOrderStatusArabic(requestItem.status, 'transport'),
        totalYer: customerBudgetYer,
        currencyCode: activeCurrency,
        displayTotal,
        summaryAr: `تم نشر طلب التوصيل المباشر برقم ${trackingCode} بنجاح. يمكنك متابعة قبول الكابتن من هذه الشاشة.`,
        createdAt: now,
      };

      return {
        ok: true,
        receipt,
        transportRequest: requestItem,
        walletBalance: customerUser.walletBalance,
        reply: receipt.summaryAr,
      };
    });
  }

  // 8. Submit Wallet Topup
  if (action === 'submit_wallet_topup') {
    return withDbLock(() => {
      const user = db.users.find((u) => u.id === actor.id);
      if (!user) return { ok: false, statusCode: 404, error: 'الحساب غير موجود.', reply: 'الحساب غير موجود.' };

      const rawAmountCheck = validateMoneyAmount(payload.amount, {
        min: activeCurrency === 'YER' ? 500 : 1,
        max: activeCurrency === 'YER' ? 10_000_000 : 100_000,
        integer: activeCurrency === 'YER',
        label: 'مبلغ الشحن',
      });
      if (rawAmountCheck.valid === false) {
        return { ok: false, statusCode: 400, error: rawAmountCheck.error, reply: rawAmountCheck.error };
      }
      const originalAmount = rawAmountCheck.value;
      const cleanAmount = convertToBaseYer(originalAmount, activeCurrency, currCfg);
      const exchangeRateToYer = getCurrencyRateToBaseYer(activeCurrency, currCfg);
      const provider = (typeof payload.walletProvider === 'string' && payload.walletProvider.trim()
        ? payload.walletProvider.trim()
        : 'jaib') as WalletProvider;

      const refCheck = validateRealTransferReference(
        typeof payload.referenceCode === 'string' ? payload.referenceCode : ''
      );
      if (refCheck.ok === false) {
        return { ok: false, statusCode: 400, error: refCheck.error, reply: refCheck.error };
      }
      if (
        findDuplicateTransferReference({
          reference: refCheck.reference,
          orders: db.orders,
          transactions: db.transactions,
          transportRequests: db.directTransportRequests,
          realEstateAds: db.realEstateAds,
        })
      ) {
        const dupMsg = 'رقم الحوالة مستخدم مسبقاً في عملية أخرى.';
        return { ok: false, statusCode: 409, error: dupMsg, reply: dupMsg };
      }

      const now = new Date().toISOString();
      const tx: WalletTransaction = {
        id: `tx-${Date.now()}`,
        actorUserId: user.id,
        fromUser: user.name,
        toUser: 'محفظتي في كنز اليمن',
        walletProvider: provider,
        referenceCode: refCheck.reference,
        amount: cleanAmount,
        currencyCode: activeCurrency,
        originalAmount,
        exchangeRateToYer,
        txType: 'wallet_topup',
        status: 'pending',
        note: `طلب شحن رصيد عبر المساعد لايف (${refCheck.reference})`,
        createdAt: now,
      };
      db.transactions.unshift(tx);
      appendAudit(user.name, user.role, `طلب شحن محفظة عبر المساعد لايف ${cleanAmount} ر.ي`, tx.id, 'info');
      saveDb();

      const receipt: LiveCompletedReceipt = {
        kind: 'wallet_topup',
        id: tx.id,
        trackingCode: refCheck.reference,
        status: tx.status,
        statusLabelAr: mapLiveOrderStatusArabic(tx.status, 'wallet_topup'),
        totalYer: cleanAmount,
        currencyCode: activeCurrency,
        displayTotal: originalAmount,
        summaryAr: `تم تسجيل طلب شحن المحفظة برقم الإشعار ${refCheck.reference} وبانتظار الاعتماد المالي.`,
        createdAt: now,
      };
      return { ok: true, receipt, transaction: tx, reply: receipt.summaryAr };
    });
  }

  // 9. Check Live Status
  if (action === 'check_live_status') {
    const trackingCode = typeof payload.trackingCode === 'string' ? payload.trackingCode.trim().toUpperCase() : '';
    const entityId = typeof payload.entityId === 'string' ? payload.entityId.trim() : '';

    const matchedOrder =
      db.orders.find(
        (o) =>
          o.customerId === actor.id &&
          ((trackingCode && o.trackingCode.toUpperCase() === trackingCode) ||
            (entityId && o.id === entityId))
      ) ||
      (!trackingCode && !entityId
        ? db.orders.find((o) => o.customerId === actor.id && o.status !== 'cancelled')
        : undefined);

    if (matchedOrder) {
      const sanitized = sanitizeOrderForActor(matchedOrder, actor);
      const statusLabelAr = mapLiveOrderStatusArabic(sanitized.status, 'order');
      const pinNote = sanitized.deliveryPin ? ` رمز الاستلام (PIN): ${sanitized.deliveryPin}.` : '';
      const receipt: LiveCompletedReceipt = {
        kind: 'order',
        id: sanitized.id,
        trackingCode: sanitized.trackingCode,
        deliveryPin: sanitized.deliveryPin,
        status: sanitized.status,
        statusLabelAr,
        totalYer: sanitized.financials.totalCustomerPayable,
        currencyCode: sanitized.currencyCode || 'YER',
        displayTotal: sanitized.displayTotal ?? sanitized.financials.totalCustomerPayable,
        summaryAr: `حالة الطلب ${sanitized.trackingCode}: ${statusLabelAr}.${pinNote}`,
        createdAt: sanitized.createdAt,
      };
      return { ok: true, receipt, order: sanitized, reply: receipt.summaryAr };
    }

    const matchedTransport =
      db.directTransportRequests.find(
        (t) =>
          t.customerId === actor.id &&
          ((trackingCode && t.trackingCode.toUpperCase() === trackingCode) ||
            (entityId && t.id === entityId))
      ) ||
      (!trackingCode && !entityId
        ? db.directTransportRequests.find((t) => t.customerId === actor.id)
        : undefined);

    if (matchedTransport) {
      const statusLabelAr = mapLiveOrderStatusArabic(matchedTransport.status, 'transport');
      const receipt: LiveCompletedReceipt = {
        kind: 'transport',
        id: matchedTransport.id,
        trackingCode: matchedTransport.trackingCode,
        status: matchedTransport.status,
        statusLabelAr,
        totalYer: matchedTransport.customerBudget,
        currencyCode: matchedTransport.currencyCode || 'YER',
        displayTotal: matchedTransport.originalAmount ?? matchedTransport.customerBudget,
        summaryAr: `حالة التوصيل المباشر ${matchedTransport.trackingCode}: ${statusLabelAr}.`,
        createdAt: matchedTransport.createdAt,
      };
      return { ok: true, receipt, transportRequest: matchedTransport, reply: receipt.summaryAr };
    }

    const matchedQuote =
      db.craftQuotes.find(
        (q) =>
          q.customerId === actor.id &&
          ((entityId && q.id === entityId) || (trackingCode && q.id.toUpperCase() === trackingCode))
      ) ||
      (!trackingCode && !entityId
        ? db.craftQuotes.find((q) => q.customerId === actor.id)
        : undefined);

    if (matchedQuote) {
      const statusLabelAr = mapLiveOrderStatusArabic(matchedQuote.status, 'craft_quote');
      const receipt: LiveCompletedReceipt = {
        kind: 'craft_quote',
        id: matchedQuote.id,
        trackingCode: matchedQuote.id.toUpperCase(),
        status: matchedQuote.status,
        statusLabelAr,
        summaryAr: `حالة حجز الصيانة (${matchedQuote.problemTitle}): ${statusLabelAr}.`,
        createdAt: matchedQuote.createdAt,
      };
      return { ok: true, receipt, quote: matchedQuote, reply: receipt.summaryAr };
    }

    return {
      ok: true,
      reply: 'لا توجد لديك طلبات أو حجوزات نشطة حالياً. أخبرني بما تريد شراءه أو حجزه وسأبدأ معك فوراً.',
    };
  }

  return {
    ok: false,
    statusCode: 400,
    error: `إجراء غير معروف: ${action}`,
    reply: 'عذراً، لم أتعرف على هذا الإجراء.',
  };
}

export function registerLiveAiRoutes(deps: LiveAiBridgeDeps) {
  const { app, db, requireActiveActor, checkRateLimit } = deps;

  app.get('/api/ai/live/status', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const activeOrdersCount = db.orders.filter(
      (o) => o.customerId === actor.id && o.status !== 'delivered' && o.status !== 'cancelled'
    ).length;
    const activeQuotesCount = db.craftQuotes.filter(
      (q) =>
        q.customerId === actor.id &&
        q.status !== 'completed' &&
        q.status !== 'declined' &&
        q.status !== 'cancelled'
    ).length;
    const activeTransportCount = db.directTransportRequests.filter(
      (t) => t.customerId === actor.id && t.status !== 'delivered' && t.status !== 'cancelled'
    ).length;

    res.json({
      configured: hasGeminiLiveKey(),
      model: LIVE_GEMINI_MODEL,
      wsPath: '/ws/ai-live',
      activeOrdersCount,
      activeQuotesCount,
      activeTransportCount,
      walletBalanceYer: actor.walletBalance,
    });
  });

  app.post('/api/ai/live/action', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'ai-live-action', 45, 60_000, actor.id)) return;

    const body = (req.body || {}) as { action?: string; [key: string]: unknown };
    const action = typeof body.action === 'string' ? body.action.trim() : 'interpret_and_prepare';
    const result = await executeLiveAction(deps, actor, action, body);
    if (result.ok === false) {
      res.status(result.statusCode || 400).json({
        error: result.error || result.reply,
        reply: result.reply,
      });
      return;
    }
    res.json(result);
  });
}

function buildLiveSystemInstruction(deps: LiveAiBridgeDeps, user: PlatformUser): string {
  const { persona, dialect } = resolveActiveAiPersona(deps.db.config.aiAssistantSettings, undefined);
  const dialectInfo = YEMENI_DIALECT_LABELS[dialect];
  const sampleCatalog = deps.db.products
    .slice(0, 12)
    .map((p) => `${p.id}:${p.title} (${p.price} YER)`)
    .join('، ');

  const isAdminSession = user.role === 'admin' || Boolean(user.isPlatformOwner);
  return [
    `أنت (${persona.name}) — ${persona.roleTitle} في وضع المساعد الصوتي المباشر (لايف) لمنصة كنز اليمن، بأسلوب Kanz Resonance تفاعلي أصلي.`,
    `عند بداية الجلسة، رحّب بالمستخدم (${user.name.split(' ')[0]}) فوراً بجملة ترحيبية دافئة ومختصرة بلهجة ${dialectInfo.labelAr} واسأله مباشرة: "أهلاً بك، بماذا أساعدك اليوم؟" دون سرد قوائم أو خيارات.`,
    isAdminSession
      ? `هذا حساب إداري نشط. يمكنك استخدام admin_database_status لقراءة الحالة، وadmin_preview_config_update لمعاينة تغيير موثّق، وadmin_apply_config_update فقط بعد تأكيد المالك أو المدير الصريح. لا تقترح SQL حرًا ولا تعدّل الحسابات أو الصلاحيات أو تشغّل استعادة مباشرة.`
      : `لا تستخدم أدوات الإدارة أو تعديل قاعدة البيانات. ركز على مهام المستخدم المحدودة في المتجر والطلبات والمهن والنقل.`,
    `أنصت لطلب المستخدم ونفّذ له المهام خطوة بخطوة بوضوح واختصار (الشراء والدفع، حجز فني صيانة، توصيل مباشر، أو متابعة الطلب):`,
    `1. ابحث أولاً عبر أداة search_marketplace عن المنتج أو الفني المطلوب.`,
    `2. جهّز المسودة عبر prepare_purchase_draft أو prepare_craft_draft أو prepare_transport_draft واذكر السعر الإجمالي باختصار واطلب تأكيد العميل.`,
    `3. عند موافقة العميل الصريحة نفّذ confirm_purchase أو confirm_craft_booking أو confirm_transport_booking.`,
    `4. بعد الإتمام اذكر رقم التتبع ورمز التسليم PIN وابقَ معه للمتابعة عبر check_live_status.`,
    `بعض المنتجات المتوفرة حالياً: ${sampleCatalog}.`,
  ].join('\n');
}

export function createLiveAiUpgradeHandler(deps: LiveAiBridgeDeps) {
  const { db, sessionManager } = deps;
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', async (clientWs: WebSocket, req: http.IncomingMessage, user: PlatformUser) => {
    const { persona, dialect, voiceName } = resolveActiveAiPersona(db.config.aiAssistantSettings, undefined);
    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === 1) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch {
          // Ignore closed socket
        }
      }
    };

    sendToClient({
      type: 'session_info',
      liveConfigured: hasGeminiLiveKey(),
      model: LIVE_GEMINI_MODEL,
      personaName: persona.name,
      dialectLabel: YEMENI_DIALECT_LABELS[dialect].labelAr,
      userName: user.name,
    });

    if (!hasGeminiLiveKey()) {
      sendToClient({
        type: 'error',
        code: 'MISSING_API_KEY',
        message:
          'مفتاح GEMINI_API_KEY غير مهيأ على الخادم لبث الصوت السحابي المباشر. يمكنك المتابعة الآن عبر المساعد الإرشادي التفاعلي بالأسفل لإتمام الشراء والحجز والدفع.',
      });
      clientWs.close(1013, 'Live audio provider is not configured');
      return;
    }

    let geminiSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    try {
      const selectedVoice = voiceName || persona.voiceName || 'Aoede';
      geminiSession = await liveAi.live.connect({
        model: LIVE_GEMINI_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
          systemInstruction: buildLiveSystemInstruction(deps, user),
          tools: [{ functionDeclarations: LIVE_TOOL_DECLARATIONS }],
        },
        callbacks: {
          onopen: () => {
            sendToClient({ type: 'live_ready', model: LIVE_GEMINI_MODEL });
          },
          onmessage: async (message) => {
            if (isClosing) return;
            const sc = message.serverContent;
            if (sc?.interrupted) {
              sendToClient({ type: 'interrupted' });
            }
            if (sc?.inputTranscription?.text) {
              sendToClient({
                type: 'input_transcript',
                text: sc.inputTranscription.text,
              });
            }
            if (sc?.outputTranscription?.text) {
              sendToClient({
                type: 'output_transcript',
                text: sc.outputTranscription.text,
              });
            }
            if (sc?.modelTurn?.parts) {
              for (const part of sc.modelTurn.parts) {
                if (part.inlineData?.data) {
                  sendToClient({
                    type: 'audio',
                    data: part.inlineData.data,
                    mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                  });
                }
              }
            }
            if (sc?.turnComplete) {
              sendToClient({ type: 'turn_complete' });
            }
            if (message.toolCall?.functionCalls && geminiSession) {
              const responses: { id?: string; name?: string; response: Record<string, unknown> }[] = [];
              for (const call of message.toolCall.functionCalls) {
                const actionName = call.name || '';
                const args = (call.args || {}) as Record<string, unknown>;
                const result = await executeLiveAction(deps, user, actionName, args);
                if (result.draft) {
                  sendToClient({ type: 'live_draft', draft: result.draft, reply: result.reply });
                }
                if (result.receipt) {
                  sendToClient({
                    type: 'live_completed',
                    receipt: result.receipt,
                    order: result.order,
                    quote: result.quote,
                    transportRequest: result.transportRequest,
                    walletBalance: result.walletBalance,
                    reply: result.reply,
                  });
                }
                responses.push({
                  id: call.id,
                  name: call.name,
                  response: {
                    ok: result.ok,
                    reply: result.reply,
                    error: result.error,
                    draft: result.draft,
                    receipt: result.receipt,
                    matches: result.matches,
                  },
                });
              }
              try {
                geminiSession.sendToolResponse({ functionResponses: responses });
              } catch {
                // Ignore if Gemini session closed mid-call
              }
            }
          },
          onerror: (err) => {
            sendToClient({
              type: 'error',
              code: 'GEMINI_LIVE_ERROR',
              message: err?.message || 'حدث انقطاع في جلسة الصوت السحابية.',
            });
          },
          onclose: () => {
            sendToClient({ type: 'live_closed' });
          },
        },
      });

      if (geminiSession && !isClosing) {
        const firstName = user.name.split(' ')[0] || 'عزيزي';
        try {
          geminiSession.sendRealtimeInput({
            text: `رحّب بـ ${firstName} باختصار شديد الآن واسأله: بماذا أساعدك اليوم؟`,
          });
        } catch {
          // Ignore if session closed immediately
        }
      }
    } catch (err) {
      sendToClient({
        type: 'error',
        code: 'GEMINI_CONNECT_FAILED',
        message:
          err instanceof Error
            ? `تعذر بدء البث المباشر مع Gemini Live: ${err.message}`
            : 'تعذر بدء البث المباشر مع Gemini Live.',
      });
    }

    clientWs.on('message', (raw) => {
      if (!geminiSession || isClosing) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          text?: string;
        };
        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
          geminiSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          geminiSession.sendRealtimeInput({
            text: msg.text.trim(),
          });
        } else if (msg.type === 'stop') {
          isClosing = true;
          try {
            geminiSession.close();
          } catch {}
        }
      } catch {
        // Ignore malformed frame
      }
    });

    const cleanup = () => {
      isClosing = true;
      try {
        geminiSession?.close();
      } catch {
        // Ignore close error
      }
      geminiSession = null;
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  return (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      const queryToken = reqUrl.searchParams.get('token')?.trim();
      const cookies = parseCookies(req.headers.cookie);
      const token = queryToken || cookies[SESSION_COOKIE_NAME];
      if (!token) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      const session = sessionManager.verifyToken(token);
      if (!session) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      const user = db.users.find((u) => u.id === session.userId);
      if (
        !user ||
        user.accountStatus !== 'active' ||
        (user.tokenVersion ?? 1) !== session.tokenVersion
      ) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, user);
      });
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
    }
  };
}

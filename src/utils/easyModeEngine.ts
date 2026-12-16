/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  CommissionConfig,
  PlatformOrder,
  ProductItem,
  StoreVendor,
  TransportVehicleType,
  WalletProvider,
  YemenGovernorate,
} from '../types/platform';
import {
  ORDER_STATUS_LABELS,
  calculateDeliveryFee,
  calculateOrderFinancials,
  formatYER,
  isValidYemeniMobile,
  normalizeYemeniPhone,
} from './commissionEngine';
import { validateRealTransferReference } from './paymentMethodsEngine';

export type EasyModeTab =
  | 'hub'
  | 'buy'
  | 'craft'
  | 'transport'
  | 'track'
  | 'haraj'
  | 'realestate'
  | 'wallet';

export interface EasyQuickShortcut {
  id: string;
  label: string;
  subtitle: string;
  keywords: string[];
  targetTab: EasyModeTab;
  accentBg: string;
  accentText: string;
  emoji: string;
}

export interface EasyCraftPreset {
  id: string;
  label: string;
  problemTitle: string;
  problemDescription: string;
  emoji: string;
}

export interface EasyTransportPreset {
  id: string;
  label: string;
  cargoTitle: string;
  cargoDescription: string;
  vehicleType: TransportVehicleType;
  transportType?: 'cargo' | 'passenger';
  passengerCount?: number;
  emoji: string;
}

export const EASY_MODE_STORAGE_KEY = 'kanz_easy_mode';

export const EASY_QUICK_SHORTCUTS: EasyQuickShortcut[] = [
  {
    id: 'honey',
    label: 'عسل وسمن بلدي',
    subtitle: 'عسل سدر وأصناف طبيعية',
    keywords: ['عسل', 'سدر', 'سمن', 'منحل'],
    targetTab: 'buy',
    accentBg: 'bg-amber-50 border-amber-300',
    accentText: 'text-amber-950',
    emoji: '🍯',
  },
  {
    id: 'coffee',
    label: 'بن وقهوة يمنية',
    subtitle: 'بن حرازي ومختص',
    keywords: ['بن', 'قهوة', 'قشر', 'هيل'],
    targetTab: 'buy',
    accentBg: 'bg-stone-100 border-stone-300',
    accentText: 'text-stone-900',
    emoji: '☕',
  },
  {
    id: 'groceries',
    label: 'مقاضي وتموين',
    subtitle: 'مواد غذائية وخضار',
    keywords: ['غذاء', 'مواد', 'بقالة', 'أرز', 'خضار', 'تموين', 'ماء', 'سوبر'],
    targetTab: 'buy',
    accentBg: 'bg-emerald-50 border-emerald-300',
    accentText: 'text-emerald-950',
    emoji: '🧺',
  },
  {
    id: 'plumber_electric',
    label: 'سباك وكهربائي',
    subtitle: 'فني قريب لبيتك',
    keywords: ['سباك', 'كهرباء', 'صيانة', 'فني', 'مكيف'],
    targetTab: 'craft',
    accentBg: 'bg-sky-50 border-sky-300',
    accentText: 'text-sky-950',
    emoji: '🔧',
  },
  {
    id: 'delivery',
    label: 'سيارة توصيل',
    subtitle: 'نقل أغراض ومشاوير',
    keywords: ['توصيل', 'نقل', 'سيارة', 'سائق', 'مشوار'],
    targetTab: 'transport',
    accentBg: 'bg-teal-50 border-teal-300',
    accentText: 'text-teal-950',
    emoji: '🚚',
  },
  {
    id: 'realestate_easy',
    label: 'عقارات وشقق',
    subtitle: 'شقق للإيجار والبيع',
    keywords: ['عقار', 'شقة', 'بيت', 'إيجار', 'أرض', 'عقارات'],
    targetTab: 'realestate',
    accentBg: 'bg-orange-50 border-orange-300',
    accentText: 'text-orange-950',
    emoji: '🏢',
  },
  {
    id: 'wallet_easy',
    label: 'المحفظة والرصيد',
    subtitle: 'شحن رصيد وسحب أرباح',
    keywords: ['رصيد', 'محفظة', 'فلوس', 'شحن', 'سحب'],
    targetTab: 'wallet',
    accentBg: 'bg-purple-50 border-purple-300',
    accentText: 'text-purple-950',
    emoji: '💳',
  },
  {
    id: 'track_help',
    label: 'أين طلبي؟',
    subtitle: 'تابع طلبك خطوة بخطوة',
    keywords: ['طلب', 'تتبع', 'وين', 'وصل'],
    targetTab: 'track',
    accentBg: 'bg-indigo-50 border-indigo-300',
    accentText: 'text-indigo-950',
    emoji: '📦',
  },
];

export const EASY_CRAFT_PRESETS: EasyCraftPreset[] = [
  {
    id: 'plumbing',
    label: 'تسريب مياه أو سباكة',
    problemTitle: 'إصلاح تسريب مياه / سباكة منزلية',
    problemDescription: 'أحتاج فني سباكة لفحص وإصلاح تسريب أو تمديد مياه في المنزل.',
    emoji: '🚰',
  },
  {
    id: 'electrical',
    label: 'مشكلة كهرباء أو أفياش',
    problemTitle: 'صيانة كهرباء وإنارة منزلية',
    problemDescription: 'أحتاج فني كهربائي لفحص القواطع أو الأفياش والإنارة.',
    emoji: '💡',
  },
  {
    id: 'ac',
    label: 'صيانة مكيف أو ثلاجة',
    problemTitle: 'تنظيف وصيانة مكيف / تبريد',
    problemDescription: 'أحتاج فني تبريد لفحص المكيف أو الثلاجة وإعادة التبريد.',
    emoji: '❄️',
  },
  {
    id: 'general',
    label: 'تصليح أبواب أو صيانة عامة',
    problemTitle: 'أعمال صيانة ونجارة منزلية',
    problemDescription: 'أحتاج فني صيانة عامة لإصلاح الأبواب أو التجهيزات المنزلية.',
    emoji: '🛠️',
  },
];

export const EASY_TRANSPORT_PRESETS: EasyTransportPreset[] = [
  {
    id: 'ride_car',
    label: 'مشوار سيارة (شخص / عائلة)',
    cargoTitle: 'مشوار توصيل شخصي بسيارة',
    cargoDescription: 'مشوار انتقال مريح لشخص أو عائلة إلى أي مكان.',
    vehicleType: 'sedan',
    transportType: 'passenger',
    passengerCount: 2,
    emoji: '🚗',
  },
  {
    id: 'ride_moto',
    label: 'مشوار دباب / دراجة نارية',
    cargoTitle: 'مشوار توصيل سريع بدراجة',
    cargoDescription: 'توصيل شخصي مستعجل لشخص واحد بدون زحام.',
    vehicleType: 'motorcycle',
    transportType: 'passenger',
    passengerCount: 1,
    emoji: '🏍️',
  },
  {
    id: 'ride_taxi',
    label: 'تكسي أجرة خاص',
    cargoTitle: 'مشوار تكسي أجرة مباشر',
    cargoDescription: 'مشوار خاص مباشر داخل المدينة أو بين المديريات.',
    vehicleType: 'taxi',
    transportType: 'passenger',
    passengerCount: 2,
    emoji: '🚕',
  },
  {
    id: 'ride_bus',
    label: 'باص نقل ركاب / جماعي',
    cargoTitle: 'باص لنقل مجموعة أو عائلة',
    cargoDescription: 'نقل مجموعة ركاب أو عائلة بحجم كبير أو رحلة جماعية.',
    vehicleType: 'bus',
    transportType: 'passenger',
    passengerCount: 15,
    emoji: '🚌',
  },
  {
    id: 'household',
    label: 'أغراض ومقاضي خفيفة',
    cargoTitle: 'توصيل أغراض منزلية ومقاضي',
    cargoDescription: 'أكياس مقاضي أو أغراض بيتية خفيفة تحتاج توصيل آمن.',
    vehicleType: 'motorcycle',
    transportType: 'cargo',
    emoji: '🛍️',
  },
  {
    id: 'furniture',
    label: 'أثاث أو أجهزة كبيرة',
    cargoTitle: 'نقل أثاث أو أجهزة منزلية',
    cargoDescription: 'نقل غسالة أو ثلاجة أو قطعة أثاث بمركبة نقل بيك أب أو دينا.',
    vehicleType: 'pickup',
    transportType: 'cargo',
    emoji: '🛋️',
  },
];

export interface EasyIntentMatchResult {
  targetTab: EasyModeTab;
  matchedProducts: ProductItem[];
  matchedStoreIds: string[];
  spokenFeedback: string;
}

export function matchEasyVoiceOrTextIntent(params: {
  query: string;
  stores: StoreVendor[];
  products: ProductItem[];
}): EasyIntentMatchResult {
  const clean = (params.query || '').trim().toLowerCase();
  if (!clean) {
    return {
      targetTab: 'buy',
      matchedProducts: params.products,
      matchedStoreIds: params.stores.map((s) => s.id),
      spokenFeedback: 'عرض جميع المنتجات المتاحة لك الآن.',
    };
  }

  if (
    /طلبي|طلباتي|تتبع|وين وصل|فين الطلب|اين الطلب/.test(clean)
  ) {
    return {
      targetTab: 'track',
      matchedProducts: [],
      matchedStoreIds: [],
      spokenFeedback: 'نفتح لك الآن شاشة متابعة طلباتك خطوة بخطوة.',
    };
  }

  if (
    /سباك|كهرب|نجار|مكيف|صيانة|فني|تصليح|ثلاجة/.test(clean)
  ) {
    const craftStores = params.stores.filter((s) => s.vendorType === 'craftsman');
    return {
      targetTab: 'craft',
      matchedProducts: [],
      matchedStoreIds: craftStores.map((s) => s.id),
      spokenFeedback: 'نفتح لك شاشة طلب الفني المختص للصيانة المنزلية.',
    };
  }

  if (
    /سيارة|توصيل|مشوار|شحن|دباب|نقل/.test(clean)
  ) {
    return {
      targetTab: 'transport',
      matchedProducts: [],
      matchedStoreIds: [],
      spokenFeedback: 'نفتح لك شاشة طلب سيارة توصيل بسهولة.',
    };
  }

  if (/حراج|مستعمل|مستخدم|بيع/.test(clean)) {
    return {
      targetTab: 'haraj',
      matchedProducts: [],
      matchedStoreIds: [],
      spokenFeedback: 'نفتح لك سوق الحراج المبسط للمعروضات.',
    };
  }

  if (/عقار|شقة|بيت|إيجار|أرض|عقارات/.test(clean)) {
    return {
      targetTab: 'realestate',
      matchedProducts: [],
      matchedStoreIds: [],
      spokenFeedback: 'نفتح لك سوق العقارات والشقق المبسط.',
    };
  }

  if (/رصيد|محفظة|فلوس|شحن|سحب/.test(clean)) {
    return {
      targetTab: 'wallet',
      matchedProducts: [],
      matchedStoreIds: [],
      spokenFeedback: 'نفتح لك شاشة المحفظة ورصيدك في المنصة.',
    };
  }

  const tokens = clean.split(/\s+/).filter(Boolean);
  const storeById = new Map(params.stores.map((s) => [s.id, s]));

  const matchedProducts = params.products.filter((product) => {
    const store = storeById.get(product.storeId);
    const haystack = [
      product.title,
      product.description,
      product.category,
      store?.name || '',
      store?.category || '',
    ]
      .join(' ')
      .toLowerCase();

    return tokens.some((tok) => haystack.includes(tok));
  });

  const matchedStoreIds = Array.from(
    new Set(matchedProducts.map((p) => p.storeId))
  );

  return {
    targetTab: 'buy',
    matchedProducts,
    matchedStoreIds,
    spokenFeedback:
      matchedProducts.length > 0
        ? `وجدنا لك ${matchedProducts.length} خيارات مطابقة لبحثك.`
        : 'لم نجد منتجاً مطابقاً تماماً، يمكنك مسح البحث لعرض جميع المنتجات.',
  };
}

export interface EasyOrderProgressView {
  step: 1 | 2 | 3;
  headline: string;
  detail: string;
  isCancelled: boolean;
  isDelivered: boolean;
  canConfirmReceipt: boolean;
  voiceSummary: string;
}

export function simplifyOrderProgress(order: PlatformOrder): EasyOrderProgressView {
  const status = order.status;
  const officialLabel = ORDER_STATUS_LABELS[status] || status;

  if (status === 'cancelled') {
    return {
      step: 1,
      headline: 'الطلب ملغي',
      detail: 'تم إلغاء هذا الطلب ولا توجد مبالغ مطلوبة.',
      isCancelled: true,
      isDelivered: false,
      canConfirmReceipt: false,
      voiceSummary: `الطلب رقم ${order.trackingCode} من ${order.storeName} ملغي حالياً.`,
    };
  }

  if (status === 'delivered') {
    return {
      step: 3,
      headline: 'تم تسليم طلبك بنجاح',
      detail: 'شكراً لتسوقك عبر كنز اليمن.',
      isCancelled: false,
      isDelivered: true,
      canConfirmReceipt: false,
      voiceSummary: `الطلب رقم ${order.trackingCode} من ${order.storeName} تم تسليمه بنجاح. نتمنى لك يوماً سعيداً.`,
    };
  }

  if (status === 'picked_up' || status === 'in_transit') {
    const driverPart = order.driverName
      ? `مع السائق ${order.driverName}`
      : 'مع السائق المختص';
    return {
      step: 2,
      headline: 'السائق في الطريق إليك الآن',
      detail: `طلبك ${driverPart}. أعطِ السائق رقم الاستلام عند وصوله.`,
      isCancelled: false,
      isDelivered: false,
      canConfirmReceipt: true,
      voiceSummary: `طلبك رقم ${order.trackingCode} في الطريق إليك الآن ${driverPart}. رقم الاستلام الخاص بك هو ${order.deliveryPin}.`,
    };
  }

  const stageDetail =
    status === 'driver_assigned'
      ? `تم تجهيز السائق ${order.driverName || ''} لاستلام طلبك من المتجر.`
      : `حالة الطلب: ${officialLabel}. سيتم تجهيزه وإرساله قريباً.`;

  return {
    step: 1,
    headline: 'تم استلام طلبك وجارٍ التجهيز',
    detail: stageDetail,
    isCancelled: false,
    isDelivered: false,
    canConfirmReceipt: false,
    voiceSummary: `تم استلام طلبك رقم ${order.trackingCode} من ${order.storeName} وهو قيد التجهيز الآن. رقم الاستلام الخاص بك هو ${order.deliveryPin}.`,
  };
}

export interface BuildEasyOrderInput {
  customerName: string;
  customerPhone: string;
  store: StoreVendor;
  product: ProductItem;
  qty: number;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  dropoffAddress: string;
  dropoffLat?: number;
  dropoffLng?: number;
  paymentMethod: WalletProvider;
  paymentReference?: string;
  payFromWallet?: boolean;
  governorates: YemenGovernorate[];
  config: CommissionConfig;
}

export type BuildEasyOrderResult =
  | {
      ok: true;
      payload: {
        customerName: string;
        customerPhone: string;
        storeId: string;
        dropoffGovernorate: string;
        dropoffDistrict: string;
        dropoffAddress: string;
        dropoffLat?: number;
        dropoffLng?: number;
        items: {
          productId: string;
          title: string;
          qty: number;
          unitPrice: number;
        }[];
        paymentMethod: WalletProvider;
        paymentReference?: string;
        payFromWallet: boolean;
      };
      summary: {
        subtotal: number;
        deliveryFee: number;
        total: number;
      };
    }
  | {
      ok: false;
      error: string;
    };

export function validateAndBuildEasyOrder(
  input: BuildEasyOrderInput
): BuildEasyOrderResult {
  const name = (input.customerName || '').trim();
  const rawPhone = (input.customerPhone || '').trim();
  const normalizedPhone = normalizeYemeniPhone(rawPhone);
  const address = (input.dropoffAddress || '').trim();
  const gov = (input.dropoffGovernorate || '').trim();
  const district = (input.dropoffDistrict || '').trim();
  const safeQty = Math.floor(Number(input.qty));

  if (!input.store || !input.store.isOpen) {
    return {
      ok: false,
      error: 'هذا المتجر مغلق حالياً ولا يستقبل طلبات جديدة.',
    };
  }

  if (!input.product || !input.product.inStock || input.product.price <= 0) {
    return {
      ok: false,
      error: 'هذا المنتج غير متاح للطلب حالياً.',
    };
  }

  if (!Number.isFinite(safeQty) || safeQty < 1 || safeQty > 50) {
    return {
      ok: false,
      error: 'يرجى تحديد كمية صحيحة من 1 إلى 50.',
    };
  }

  if (name.length < 2) {
    return {
      ok: false,
      error: 'يرجى كتابة الاسم للتوصيل.',
    };
  }

  if (!isValidYemeniMobile(normalizedPhone)) {
    return {
      ok: false,
      error: 'يرجى إدخال رقم جوال يمني صحيح مكون من 9 أرقام (يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70).',
    };
  }

  if (!gov || !district) {
    return {
      ok: false,
      error: 'يرجى اختيار المحافظة والمديرية للتوصيل.',
    };
  }

  if (address.length < 4) {
    return {
      ok: false,
      error: 'يرجى كتابة وصف واضح لمكان التوصيل (الشارع أو المعلم القريب).',
    };
  }

  const payFromWallet = Boolean(input.payFromWallet) && input.paymentMethod !== 'cod';
  const requiresExternalRef = input.paymentMethod !== 'cod' && !payFromWallet;
  let validatedRef: string | undefined;
  if (requiresExternalRef) {
    const refCheck = validateRealTransferReference(input.paymentReference);
    if (refCheck.ok === false) {
      return {
        ok: false,
        error: refCheck.error,
      };
    }
    validatedRef = refCheck.reference;
  }

  const subtotal = Math.round(input.product.price * safeQty);
  const pickupGovObj = input.governorates.find(
    (g) => g.name === input.store.governorate
  );
  const baseGovFee = pickupGovObj?.baseDeliveryFee ?? 1200;
  const deliveryFee = calculateDeliveryFee({
    baseGovernorateFee: baseGovFee,
    pickupGovernorate: input.store.governorate,
    pickupDistrict: input.store.district,
    dropoffGovernorate: gov,
    dropoffDistrict: district,
    config: input.config,
  });

  const financials = calculateOrderFinancials({
    orderSubtotal: subtotal,
    deliveryFee,
    vendorType: input.store.vendorType,
    config: input.config,
    commissionOverridePercent: input.store.commissionOverridePercent,
  });

  return {
    ok: true,
    payload: {
      customerName: name,
      customerPhone: normalizedPhone,
      storeId: input.store.id,
      dropoffGovernorate: gov,
      dropoffDistrict: district,
      dropoffAddress: address,
      dropoffLat: input.dropoffLat,
      dropoffLng: input.dropoffLng,
      items: [
        {
          productId: input.product.id,
          title: input.product.title,
          qty: safeQty,
          unitPrice: input.product.price,
        },
      ],
      paymentMethod: input.paymentMethod,
      paymentReference: validatedRef,
      payFromWallet,
    },
    summary: {
      subtotal: financials.orderSubtotal,
      deliveryFee: financials.deliveryFee,
      total: financials.totalCustomerPayable,
    },
  };
}

export function buildEasyWhatsappHelpUrl(
  supportWhatsappNumber: string,
  contextMessage: string
): string {
  const digits = (supportWhatsappNumber || '').replace(/\D/g, '');
  const safeDigits = digits.startsWith('967')
    ? digits
    : digits.length === 9
      ? `967${digits}`
      : digits || '967770338281';
  const text = encodeURIComponent(
    contextMessage.trim() || 'مرحباً، أحتاج مساعدة بسيطة في استخدام تطبيق كنز اليمن.'
  );
  return `https://wa.me/${safeDigits}?text=${text}`;
}

export function buildProductSpeechText(
  product: ProductItem,
  storeName?: string
): string {
  const storePart = storeName ? `من ${storeName}. ` : '';
  return `${product.title}. ${storePart}السعر ${formatYER(product.price)}. ${
    product.description ? product.description : ''
  }`.trim();
}

export function getStoredEasyMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('easy') === '1') return true;
    return window.localStorage.getItem(EASY_MODE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveStoredEasyMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EASY_MODE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

import type {
  RealEstateAd,
  RealEstateCategory,
  RealEstateListingType,
  RealEstateAdStatus,
  WalletProvider,
  YemenGovernorate,
} from '../types/platform';
import { isValidYemeniMobile, normalizeYemeniPhone } from './commissionEngine';

export const REAL_ESTATE_CATEGORY_LABELS: Record<RealEstateCategory, string> = {
  apartment: 'شقة سكنية',
  shop: 'محل تجاري / معرض',
  warehouse: 'مخزن / هنجر',
  farm: 'مزرعة',
  land: 'أرض / موقع',
  villa: 'فيلا / عمارة',
  office: 'مكتب / مقر تجاري',
  general: 'عقار عام',
};

export const REAL_ESTATE_LISTING_TYPE_LABELS: Record<
  RealEstateListingType,
  string
> = {
  rent_monthly: 'إيجار شهري',
  rent_yearly: 'إيجار سنوي',
  rent_daily: 'إيجار يومي',
  sale: 'للبيع',
};

export const REAL_ESTATE_STATUS_LABELS: Record<RealEstateAdStatus, string> = {
  pending_payment_approval: 'بانتظار مراجعة الحوالة وتفعيل الإدارة',
  active: 'نشط ومنشور',
  expired: 'منتهي الصلاحية',
  rejected: 'مرفوض مع ذكر السبب',
  terminated: 'تم إنهاء الإعلان (تم التأجير)',
};

export const REAL_ESTATE_FURNISHING_LABELS = {
  furnished: 'مفروش بالكامل',
  unfurnished: 'غير مفروش (عادي)',
  semi_furnished: 'شبه مفروش',
} as const;

export const POPULAR_REAL_ESTATE_AMENITIES: string[] = [
  'ماء حكومي مستمر',
  'كهرباء عمومي',
  'منظومة طاقة شمسية مستقلة',
  'خزان ماء أرضي / علوي مستقل',
  'موقف سيارات خاص',
  'مدخل شاحنات واسع',
  'مصعد كهربائي',
  'حراسة أمنية / كاميرات مراقبة',
  'شارع تجاري عام',
  'بئر ماء ارتوازية',
  'مكيفات مركبة',
  'بلكونة / إطلالة مميزة',
];

export interface RealEstateValidationResult {
  ok: boolean;
  error?: string;
  cleanImages: string[];
  cleanAmenities: string[];
  normalizedPhone?: string;
}

export function validateRealEstatePayload(
  body: Partial<{
    title?: string;
    description?: string;
    category?: RealEstateCategory;
    listingType?: RealEstateListingType;
    price?: number;
    governorate?: string;
    district?: string;
    address?: string;
    contactPhone?: string;
    feeWalletProvider?: WalletProvider;
    feePaymentReference?: string;
    images?: string[];
    amenities?: string[];
  }>,
  governorates: YemenGovernorate[]
): RealEstateValidationResult {
  if (!body.title || body.title.trim().length < 4) {
    return {
      ok: false,
      error: 'يرجى كتابة عنوان واضح للإعلان (4 أحرف على الأقل).',
      cleanImages: [],
      cleanAmenities: [],
    };
  }

  if (!body.description || body.description.trim().length < 10) {
    return {
      ok: false,
      error: 'يرجى كتابة تفاصيل وافية عن العقار (10 أحرف على الأقل).',
      cleanImages: [],
      cleanAmenities: [],
    };
  }

  const validCategories: RealEstateCategory[] = [
    'apartment',
    'shop',
    'warehouse',
    'farm',
    'land',
    'villa',
    'office',
    'general',
  ];
  if (!body.category || !validCategories.includes(body.category)) {
    return {
      ok: false,
      error: 'يرجى تحديد تصنيف العقار بشكل صحيح (شقة، محل، مخزن، مزرعة، أرض، إلخ).',
      cleanImages: [],
      cleanAmenities: [],
    };
  }

  const validListingTypes: RealEstateListingType[] = [
    'rent_monthly',
    'rent_yearly',
    'rent_daily',
    'sale',
  ];
  if (!body.listingType || !validListingTypes.includes(body.listingType)) {
    return {
      ok: false,
      error: 'يرجى اختيار نوع العرض (إيجار شهري، سنوي، يومي، أو للبيع).',
      cleanImages: [],
      cleanAmenities: [],
    };
  }

  const priceNum = Number(body.price);
  if (!Number.isFinite(priceNum) || priceNum < 500) {
    return {
      ok: false,
      error: 'يرجى إدخال مبلغ إيجار أو سعر بيع صالح (لا يقل عن 500 ر.ي).',
      cleanImages: [],
      cleanAmenities: [],
    };
  }

  const targetGov = governorates.find((g) => g.name === body.governorate);
  if (!targetGov || !targetGov.active) {
    return {
      ok: false,
      error: 'يرجى اختيار محافظة يمنية مفعلة.',
      cleanImages: [],
      cleanAmenities: [],
    };
  }

  if (!body.district || !targetGov.districts.includes(body.district)) {
    return {
      ok: false,
      error: `يرجى اختيار مديرية صحيحة تتبع محافظة ${targetGov.name}.`,
      cleanImages: [],
      cleanAmenities: [],
    };
  }

  if (!body.address || body.address.trim().length < 4) {
    return {
      ok: false,
      error: 'يرجى إدخال موقع أو عنوان تفصيلي للعقار (اسم الشارع أو الحي أو معلم بارز).',
      cleanImages: [],
      cleanAmenities: [],
    };
  }

  let normalizedPhone: string | undefined;
  if (body.contactPhone) {
    if (!isValidYemeniMobile(body.contactPhone)) {
      return {
        ok: false,
        error: 'رقم هاتف التواصل يجب أن يكون رقم جوال يمني صحيح مكون من 9 أرقام تبدأ بـ 7.',
        cleanImages: [],
        cleanAmenities: [],
      };
    }
    normalizedPhone = normalizeYemeniPhone(body.contactPhone);
  }

  const cleanImages = (Array.isArray(body.images) ? body.images : [])
    .filter(
      (img): img is string =>
        typeof img === 'string' &&
        (img.startsWith('data:image/') ||
          img.startsWith('asset://') ||
          img.startsWith('http://') ||
          img.startsWith('https://') ||
          img.startsWith('/'))
    )
    .slice(0, 8);

  const cleanAmenities = (Array.isArray(body.amenities) ? body.amenities : [])
    .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
    .map((a) => a.trim().slice(0, 80))
    .slice(0, 20);

  return {
    ok: true,
    cleanImages,
    cleanAmenities,
    normalizedPhone,
  };
}

export function isRealEstateAdExpired(
  ad: RealEstateAd,
  nowMs: number = Date.now()
): boolean {
  if (ad.status !== 'active') return false;
  if (!ad.expiresAt) return false;
  const expMs = new Date(ad.expiresAt).getTime();
  return Number.isFinite(expMs) && expMs <= nowMs;
}

export function calculateRealEstateExpiration(
  startDateIso: string,
  durationDays: number
): string {
  const startMs = new Date(startDateIso).getTime();
  const safeStart = Number.isFinite(startMs) ? startMs : Date.now();
  const safeDays = Math.max(1, Math.min(365, Math.round(durationDays || 30)));
  const expirationMs = safeStart + safeDays * 24 * 60 * 60 * 1000;
  return new Date(expirationMs).toISOString();
}

export function formatRealEstateSpecsSummary(ad: RealEstateAd): string {
  const parts: string[] = [];
  if (ad.areaSquareMeters && ad.areaSquareMeters > 0) {
    parts.push(`${ad.areaSquareMeters} م²`);
  } else if (ad.areaLocalMeasure) {
    parts.push(ad.areaLocalMeasure);
  }
  if (ad.roomsCount && ad.roomsCount > 0) {
    parts.push(`${ad.roomsCount} غرف`);
  }
  if (ad.bathroomsCount && ad.bathroomsCount > 0) {
    parts.push(`${ad.bathroomsCount} حمام`);
  }
  if (ad.floorsCount && ad.floorsCount > 0) {
    parts.push(`طابق ${ad.floorsCount}`);
  }
  if (ad.furnishingStatus && REAL_ESTATE_FURNISHING_LABELS[ad.furnishingStatus]) {
    parts.push(REAL_ESTATE_FURNISHING_LABELS[ad.furnishingStatus]);
  }
  return parts.join(' · ');
}

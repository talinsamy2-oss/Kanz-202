import type {
  CommissionConfig,
  DirectTransportRequest,
  DirectTransportStatus,
  HarajCategory,
  HarajCondition,
  HarajListing,
  HarajListingStatus,
  OrderFinancials,
  PlatformOrder,
  PlatformUser,
  TransportScope,
  TransportVehicleType,
  YemenGovernorate,
} from '../types/platform';
import {
  calculateDeliveryFee,
  isValidYemeniMobile,
  normalizeYemeniPhone,
} from './commissionEngine';
import { buildOrderRouteCoordinates, generateSecurityPin } from './accountingEngine';
import { isValidImagePayload } from './imageHelpers';

export const DEFAULT_VEHICLE_MULTIPLIERS: Record<TransportVehicleType, number> = {
  motorcycle: 1,
  sedan: 1.5,
  taxi: 1.6,
  suv: 2.2,
  van: 2.5,
  bus: 3.2,
  luxury: 3.8,
  pickup: 2.8,
  truck: 4.5,
};

export const TRANSPORT_VEHICLE_LABELS: Record<TransportVehicleType, string> = {
  motorcycle: 'دراجة نارية (توصيل فوري)',
  sedan: 'سيارة سيدان / شخصية',
  taxi: 'تكسي أجرة خاص',
  suv: 'سيارة دفع رباعي عائلية (جيب)',
  van: 'فان عائلي / باص صغير',
  bus: 'باص نقل ركاب / جماعي',
  luxury: 'سيارة فاخرة VIP',
  pickup: 'بيك أب / نقل متوسط',
  truck: 'دينا / شاحنة نقل ثقيلة',
};

export const TRANSPORT_VEHICLE_DETAILS: Record<
  TransportVehicleType,
  { capacityHint: string; bestFor: string }
> = {
  motorcycle: {
    capacityHint: '1 راكب / حتى 25 كجم',
    bestFor: 'توصيل شخصي سريع أو طرود ومستندات داخل المدينة',
  },
  sedan: {
    capacityHint: '1 إلى 4 ركاب',
    bestFor: 'توصيل شخصي مريح وتنقل داخل المدن وخارجها',
  },
  taxi: {
    capacityHint: '1 إلى 4 ركاب',
    bestFor: 'مشاوير خاصة وسريعة داخل المدينة',
  },
  suv: {
    capacityHint: '1 إلى 6 ركاب مع حقائب',
    bestFor: 'رحلات العائلات وتنقل مريح للمسافات الطويلة',
  },
  van: {
    capacityHint: 'من 7 إلى 14 راكب',
    bestFor: 'نقل المجموعات والعائلات الكبيرة',
  },
  bus: {
    capacityHint: 'من 15 إلى 30 راكب',
    bestFor: 'النقل الجماعي بين المحافظات والرحلات العائلية الكبرى',
  },
  luxury: {
    capacityHint: '1 إلى 4 ركاب (فاخر)',
    bestFor: 'رجال الأعمال والمناسبات الخاصة والضيوف',
  },
  pickup: {
    capacityHint: 'حتى 1,200 كجم / أو 2 ركاب',
    bestFor: 'أثاث منزلي، بضائع ومقاضي كبيرة',
  },
  truck: {
    capacityHint: 'حتى 5,000 كجم',
    bestFor: 'شحن تجاري ونقل عفش كامل بين المحافظات',
  },
};

export const TRANSPORT_SCOPE_LABELS: Record<TransportScope, string> = {
  same_district: 'توصيل داخلي (نفس المديرية)',
  inter_district: 'نقل بين المديريات',
  inter_governorate: 'شحن بين المحافظات',
};

export const DIRECT_TRANSPORT_STATUS_LABELS: Record<
  DirectTransportStatus,
  string
> = {
  open: 'مفتوح للسائقين',
  driver_assigned: 'تم اعتماد السائق',
  picked_up: 'تم الاستلام من المرسل',
  in_transit: 'الشحنة في الطريق',
  delivered: 'تم التسليم بنجاح',
  cancelled: 'ملغي',
};

export const HARAJ_CATEGORY_LABELS: Record<HarajCategory, string> = {
  cars: 'سيارات ومركبات',
  furniture: 'أثاث ومفروشات',
  electronics: 'إلكترونيات وهواتف',
  appliances: 'أجهزة منزلية',
  equipment: 'طاقة ومعدات',
  general: 'منتجات متنوعة',
};

export const HARAJ_CONDITION_LABELS: Record<HarajCondition, string> = {
  new: 'جديد',
  used_like_new: 'مستخدم نظيف جداً',
  used: 'مستخدم',
};

export const HARAJ_STATUS_LABELS: Record<HarajListingStatus, string> = {
  active: 'متاح للبيع',
  reserved: 'محجوز (صفقة ضمان)',
  sold: 'تم البيع',
  suspended: 'معلق إدارياً',
};

export function resolveTransportScope(
  pickupGovernorate: string,
  pickupDistrict: string,
  dropoffGovernorate: string,
  dropoffDistrict: string
): TransportScope {
  if (pickupGovernorate.trim() !== dropoffGovernorate.trim()) {
    return 'inter_governorate';
  }
  if (pickupDistrict.trim() !== dropoffDistrict.trim()) {
    return 'inter_district';
  }
  return 'same_district';
}

export function getTransportCommissionPercent(config: CommissionConfig): number {
  const raw =
    typeof config.directTransportCommissionPercent === 'number'
      ? config.directTransportCommissionPercent
      : config.driverDeliveryCommissionPercent ?? 12;
  return Math.min(40, Math.max(0, raw));
}

export function getHarajCommissionPercent(config: CommissionConfig): number {
  const raw =
    typeof config.harajEscrowCommissionPercent === 'number'
      ? config.harajEscrowCommissionPercent
      : 3;
  return Math.min(25, Math.max(0, raw));
}

export function getVehicleMultiplier(
  vehicleType: TransportVehicleType,
  config?: CommissionConfig
): number {
  const custom = config?.transportVehicleMultipliers?.[vehicleType];
  if (typeof custom === 'number' && Number.isFinite(custom) && custom >= 0.5) {
    return custom;
  }
  return DEFAULT_VEHICLE_MULTIPLIERS[vehicleType] || 1;
}

export function calculateDirectTransportEstimate(params: {
  baseGovernorateFee: number;
  pickupGovernorate: string;
  pickupDistrict: string;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  vehicleType: TransportVehicleType;
  config: CommissionConfig;
}): {
  scope: TransportScope;
  baseRouteFee: number;
  multiplier: number;
  estimatedTariff: number;
  commissionPercent: number;
  platformCommission: number;
  driverNetEarnings: number;
} {
  const scope = resolveTransportScope(
    params.pickupGovernorate,
    params.pickupDistrict,
    params.dropoffGovernorate,
    params.dropoffDistrict
  );

  const baseRouteFee = calculateDeliveryFee({
    baseGovernorateFee: params.baseGovernorateFee,
    pickupGovernorate: params.pickupGovernorate,
    pickupDistrict: params.pickupDistrict,
    dropoffGovernorate: params.dropoffGovernorate,
    dropoffDistrict: params.dropoffDistrict,
    config: params.config,
  });

  const multiplier = getVehicleMultiplier(params.vehicleType, params.config);
  const rawTariff = Math.round((baseRouteFee * multiplier) / 100) * 100;
  const estimatedTariff = Math.max(500, rawTariff);

  const commissionPercent = getTransportCommissionPercent(params.config);
  const platformCommission = Math.round(
    estimatedTariff * (commissionPercent / 100)
  );
  const driverNetEarnings = Math.max(0, estimatedTariff - platformCommission);

  return {
    scope,
    baseRouteFee,
    multiplier,
    estimatedTariff,
    commissionPercent,
    platformCommission,
    driverNetEarnings,
  };
}

export function computeDirectTransportFinancials(params: {
  agreedDeliveryFee: number;
  config: CommissionConfig;
}): OrderFinancials {
  const fee = Math.max(0, Math.round(params.agreedDeliveryFee));
  const deliveryCommissionRate = getTransportCommissionPercent(params.config);
  const platformDeliveryShare = Math.round(
    fee * (deliveryCommissionRate / 100)
  );
  const driverNetEarnings = Math.max(0, fee - platformDeliveryShare);

  return {
    orderSubtotal: 0,
    deliveryFee: fee,
    totalCustomerPayable: fee,
    platformCommissionRate: 0,
    deliveryCommissionRate,
    platformOrderCommission: 0,
    platformDeliveryShare,
    totalPlatformRevenue: platformDeliveryShare,
    merchantNetPayout: 0,
    driverNetEarnings,
  };
}

export function calculateHarajEscrowFinancials(params: {
  itemPrice: number;
  deliveryFee: number;
  config: CommissionConfig;
}): OrderFinancials {
  const subtotal = Math.max(0, Math.round(params.itemPrice));
  const deliveryFee = Math.max(0, Math.round(params.deliveryFee));
  const platformCommissionRate = getHarajCommissionPercent(params.config);
  const deliveryCommissionRate = Math.min(
    50,
    Math.max(0, params.config.driverDeliveryCommissionPercent ?? 10)
  );

  const platformOrderCommission = Math.round(
    subtotal * (platformCommissionRate / 100)
  );
  const platformDeliveryShare = Math.round(
    deliveryFee * (deliveryCommissionRate / 100)
  );

  const merchantNetPayout = Math.max(0, subtotal - platformOrderCommission);
  const driverNetEarnings = Math.max(0, deliveryFee - platformDeliveryShare);
  const totalPlatformRevenue = platformOrderCommission + platformDeliveryShare;
  const totalCustomerPayable = subtotal + deliveryFee;

  return {
    orderSubtotal: subtotal,
    deliveryFee,
    totalCustomerPayable,
    platformCommissionRate,
    deliveryCommissionRate,
    platformOrderCommission,
    platformDeliveryShare,
    totalPlatformRevenue,
    merchantNetPayout,
    driverNetEarnings,
  };
}

export function validateDirectTransportPayload(
  payload: {
    pickupGovernorate?: string;
    pickupDistrict?: string;
    pickupAddress?: string;
    dropoffGovernorate?: string;
    dropoffDistrict?: string;
    dropoffAddress?: string;
    recipientName?: string;
    recipientPhone?: string;
    vehicleType?: string;
    cargoTitle?: string;
    pricingMode?: string;
    customerBudget?: number;
  },
  governorates: YemenGovernorate[]
): { ok: true; normalizedRecipientPhone: string } | { ok: false; error: string } {
  const pGov = governorates.find((g) => g.name === payload.pickupGovernorate);
  const dGov = governorates.find((g) => g.name === payload.dropoffGovernorate);
  if (!pGov || !pGov.active) {
    return { ok: false, error: 'يرجى اختيار محافظة انطلاق صالحة ونشطة.' };
  }
  if (!dGov || !dGov.active) {
    return { ok: false, error: 'يرجى اختيار محافظة وجهة صالحة ونشطة.' };
  }
  if (!payload.pickupDistrict || !pGov.districts.includes(payload.pickupDistrict)) {
    return { ok: false, error: 'يرجى اختيار مديرية الاستلام بشكل صحيح.' };
  }
  if (!payload.dropoffDistrict || !dGov.districts.includes(payload.dropoffDistrict)) {
    return { ok: false, error: 'يرجى اختيار مديرية التسليم بشكل صحيح.' };
  }
  if (!payload.pickupAddress || payload.pickupAddress.trim().length < 4) {
    return { ok: false, error: 'يرجى إدخال عنوان الاستلام التفصيلي.' };
  }
  if (!payload.dropoffAddress || payload.dropoffAddress.trim().length < 4) {
    return { ok: false, error: 'يرجى إدخال عنوان التسليم التفصيلي.' };
  }
  if (!payload.recipientName || payload.recipientName.trim().length < 2) {
    return { ok: false, error: 'يرجى إدخال اسم المستلم في نقطة التسليم.' };
  }
  if (!payload.recipientPhone || !isValidYemeniMobile(payload.recipientPhone)) {
    return {
      ok: false,
      error: 'يرجى إدخال رقم هاتف يمني صحيح للمستلم (يبدأ بـ 77/78/73/71/70).',
    };
  }
  if (
    !payload.vehicleType ||
    !(
      [
        'motorcycle',
        'sedan',
        'suv',
        'bus',
        'van',
        'taxi',
        'luxury',
        'pickup',
        'truck',
      ] as string[]
    ).includes(payload.vehicleType)
  ) {
    return { ok: false, error: 'يرجى اختيار فئة المركبة المناسبة للشحنة.' };
  }
  if (!payload.cargoTitle || payload.cargoTitle.trim().length < 3) {
    return { ok: false, error: 'يرجى كتابة وصف مختصر للشحنة أو الغرض المنقول.' };
  }
  if (payload.pricingMode !== 'instant' && payload.pricingMode !== 'bidding') {
    return { ok: false, error: 'يرجى تحديد آلية التسعير (فوري أو عروض سائقين).' };
  }
  if (
    payload.pricingMode === 'instant' &&
    (!Number.isFinite(Number(payload.customerBudget)) ||
      Number(payload.customerBudget) < 400)
  ) {
    return {
      ok: false,
      error: 'يجب أن يكون السعر الفوري المقترح 400 ر.ي على الأقل.',
    };
  }
  return {
    ok: true,
    normalizedRecipientPhone: normalizeYemeniPhone(payload.recipientPhone),
  };
}

const PROHIBITED_LISTING_TERMS = [
  'سلاح',
  'أسلحة',
  'مخدرات',
  'ذخيرة',
  'متفجرات',
];

export function validateHarajListingPayload(
  payload: {
    title?: string;
    description?: string;
    category?: string;
    condition?: string;
    price?: number;
    governorate?: string;
    district?: string;
    images?: string[];
  },
  governorates: YemenGovernorate[]
): { ok: true; cleanImages: string[] } | { ok: false; error: string } {
  const title = (payload.title || '').trim();
  const desc = (payload.description || '').trim();
  if (title.length < 4) {
    return { ok: false, error: 'عنوان الإعلان قصير جداً (4 أحرف على الأقل).' };
  }
  if (desc.length < 10) {
    return { ok: false, error: 'يرجى كتابة وصف واضح لحالة السلعة ومواصفاتها.' };
  }
  const combined = `${title} ${desc}`;
  if (PROHIBITED_LISTING_TERMS.some((term) => combined.includes(term))) {
    return {
      ok: false,
      error: 'يمنع نشر إعلانات تحتوي على سلع محظورة أو مخالفة لسياسات المنصة.',
    };
  }
  if (
    !payload.category ||
    !(
      [
        'cars',
        'furniture',
        'electronics',
        'appliances',
        'equipment',
        'general',
      ] as string[]
    ).includes(payload.category)
  ) {
    return { ok: false, error: 'يرجى اختيار فئة الإعلان الصحيحة.' };
  }
  if (
    !payload.condition ||
    !(['new', 'used_like_new', 'used'] as string[]).includes(payload.condition)
  ) {
    return { ok: false, error: 'يرجى تحديد حالة السلعة (جديد / مستخدم).' };
  }
  const priceNum = Number(payload.price);
  if (!Number.isFinite(priceNum) || priceNum <= 0) {
    return { ok: false, error: 'يرجى إدخال سعر صحيح أكبر من صفر بالريال اليمني.' };
  }
  const gov = governorates.find((g) => g.name === payload.governorate);
  if (!gov || !gov.active) {
    return { ok: false, error: 'يرجى اختيار المحافظة بشكل صحيح.' };
  }
  if (!payload.district || !gov.districts.includes(payload.district)) {
    return { ok: false, error: 'يرجى اختيار المديرية بشكل صحيح.' };
  }

  const rawImages = Array.isArray(payload.images) ? payload.images.slice(0, 4) : [];
  const cleanImages: string[] = [];
  for (const img of rawImages) {
    if (typeof img === 'string' && img.trim()) {
      if (img.startsWith('asset://haraj_') || isValidImagePayload(img)) {
        cleanImages.push(img.trim());
      } else {
        return {
          ok: false,
          error: 'صيغة إحدى الصور المرفقة غير صالحة.',
        };
      }
    }
  }

  return { ok: true, cleanImages };
}

export function buildLinkedTransportOrder(params: {
  request: DirectTransportRequest;
  driver: PlatformUser;
  agreedPrice: number;
  config: CommissionConfig;
  now?: string;
}): PlatformOrder {
  const { request, driver, config } = params;
  const now = params.now || new Date().toISOString();
  const financials = computeDirectTransportFinancials({
    agreedDeliveryFee: params.agreedPrice,
    config,
  });

  const isCod = request.paymentMethod === 'cod' && !request.paidFromWallet;
  const isExternalTransfer = !isCod && !request.paidFromWallet;

  const coordinates = buildOrderRouteCoordinates({
    pickupGovernorate: request.pickupGovernorate,
    pickupDistrict: request.pickupDistrict,
    dropoffGovernorate: request.dropoffGovernorate,
    dropoffDistrict: request.dropoffDistrict,
    driverProgress: isExternalTransfer ? 12 : 35,
    dropoffLat: request.dropoffLat,
    dropoffLng: request.dropoffLng,
  });

  if (
    typeof request.pickupLat === 'number' &&
    typeof request.pickupLng === 'number'
  ) {
    coordinates.pickupLat = request.pickupLat;
    coordinates.pickupLng = request.pickupLng;
  }

  const orderId = `ord-trn-${Date.now()}-${Math.floor(Math.random() * 900)}`;

  return {
    id: orderId,
    trackingCode: request.trackingCode,
    customerId: request.customerId,
    customerName: request.customerName,
    customerPhone: request.customerPhone,
    storeId: 'direct-transport',
    storeName: `نقل مباشر (${TRANSPORT_VEHICLE_LABELS[request.vehicleType]})`,
    vendorType: 'store',
    sourceKind: 'direct_transport',
    linkedTransportId: request.id,
    linkedHarajId: request.linkedHarajId,
    pickupGovernorate: request.pickupGovernorate,
    pickupDistrict: request.pickupDistrict,
    dropoffGovernorate: request.dropoffGovernorate,
    dropoffDistrict: request.dropoffDistrict,
    dropoffAddress: `${request.dropoffAddress} · المستلم: ${request.recipientName} (${request.recipientPhone})`,
    coordinates,
    items: [
      {
        productId: request.id,
        title: `شحن/نقل: ${request.cargoTitle} (${TRANSPORT_VEHICLE_LABELS[request.vehicleType]})`,
        qty: 1,
        unitPrice: 0,
      },
    ],
    paymentMethod: request.paymentMethod,
    paymentReference: request.paymentReference,
    paidFromWallet: Boolean(request.paidFromWallet),
    status: isExternalTransfer ? 'pending_review' : 'driver_assigned',
    driverId: driver.id,
    driverName: driver.name,
    driverPhone: driver.phone,
    financials,
    settlementStatus: 'pending',
    paymentVerificationStatus: request.paidFromWallet
      ? 'verified_wallet'
      : isCod
        ? 'cod_cash'
        : 'pending_transfer_check',
    escrowStage: request.paidFromWallet
      ? 'held_in_escrow'
      : isCod
        ? 'cod_pending_collection'
        : 'awaiting_payment_verification',
    deliveryPin: generateSecurityPin(),
    pickupPin: generateSecurityPin(),
    disputeStatus: 'none',
    escrowVerifiedAt: request.paidFromWallet ? now : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export interface HarajShippingDraft {
  linkedHarajId: string;
  pickupGovernorate: string;
  pickupDistrict: string;
  pickupAddress: string;
  vehicleType: TransportVehicleType;
  cargoTitle: string;
  cargoDescription: string;
  sellerName: string;
  sellerPhone: string;
}

export function buildHarajShippingDraft(
  listing: HarajListing
): HarajShippingDraft {
  return {
    linkedHarajId: listing.id,
    pickupGovernorate: listing.governorate,
    pickupDistrict: listing.district,
    pickupAddress:
      listing.address?.trim() ||
      `${listing.governorate} - ${listing.district} (موقع البائع: ${listing.sellerName})`,
    vehicleType: listing.suggestedVehicle || 'pickup',
    cargoTitle: listing.title,
    cargoDescription: `نقل سلعة من الحراج (${HARAJ_CONDITION_LABELS[listing.condition]}): ${listing.title} · البائع: ${listing.sellerName} (${listing.sellerPhone})`,
    sellerName: listing.sellerName,
    sellerPhone: listing.sellerPhone,
  };
}

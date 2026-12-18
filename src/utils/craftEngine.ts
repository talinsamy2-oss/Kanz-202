import type {
  CommissionConfig,
  CraftQuote,
  CraftQuoteStatus,
  PlatformOrder,
  StoreVendor,
  WalletProvider,
  YemenGovernorate,
} from '../types/platform';
import {
  calculateDeliveryFee,
  calculateOrderFinancials,
} from './commissionEngine';

export type StoreSortMode =
  | 'default'
  | 'rating'
  | 'fast_delivery'
  | 'fastest'
  | 'verified';

export interface CraftQuoteInput {
  storeId: string;
  problemTitle: string;
  problemDescription: string;
  governorate: string;
  district: string;
  address: string;
  urgency: 'normal' | 'urgent' | 'emergency';
  preferredDate?: string;
  preferredSlot?: string;
}

export function validateCraftQuoteRequest(
  input: Partial<CraftQuoteInput>,
  targetStore?: StoreVendor | null
): { valid: boolean; error?: string } {
  if (!targetStore) {
    return { valid: false, error: 'مقدم الخدمة المهنية غير موجود.' };
  }
  if (targetStore.vendorType !== 'craftsman') {
    return { valid: false, error: 'طلبات المعاينة والتسعير متاحة لأصحاب المهن والفنيين فقط.' };
  }
  if (!input.problemTitle || input.problemTitle.trim().length < 3) {
    return { valid: false, error: 'يرجى كتابة عنوان مختصر للمشكلة أو الخدمة المطلوبة.' };
  }
  if (!input.problemDescription || input.problemDescription.trim().length < 6) {
    return { valid: false, error: 'يرجى وصف المشكلة أو الموقع بوضوح (6 أحرف على الأقل).' };
  }
  if (!input.governorate?.trim() || !input.district?.trim()) {
    return { valid: false, error: 'يرجى تحديد المحافظة والمديرية لموقع الخدمة.' };
  }
  if (!input.address || input.address.trim().length < 4) {
    return { valid: false, error: 'يرجى إدخال العنوان التفصيلي للمعاينة.' };
  }
  return { valid: true };
}

export function canTransitionCraftQuoteStatus(
  from: CraftQuoteStatus,
  to: CraftQuoteStatus,
  actorType: 'craftsman' | 'customer' | 'admin'
): boolean {
  if (from === to) return true;
  if (actorType === 'admin') return true;

  if (actorType === 'craftsman') {
    if (from === 'pending_quote' && (to === 'quoted' || to === 'declined')) return true;
    if (from === 'quoted' && (to === 'quoted' || to === 'declined')) return true;
    if (from === 'accepted' && (to === 'in_progress' || to === 'completed')) return true;
    if (from === 'in_progress' && to === 'completed') return true;
    return false;
  }

  // customer
  if ((from === 'pending_quote' || from === 'quoted') && (to === 'cancelled' || to === 'declined')) {
    return true;
  }
  if (from === 'quoted' && to === 'accepted') {
    return true;
  }
  return false;
}

export function sortStoresByPreference(
  stores: StoreVendor[],
  mode: StoreSortMode,
  favoriteStoreIds?: Set<string>
): StoreVendor[] {
  const list = [...stores];
  return list.sort((a, b) => {
    if (mode === 'rating') {
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.deliveryMinutes - b.deliveryMinutes;
    }
    if (mode === 'fast_delivery' || mode === 'fastest') {
      if (a.deliveryMinutes !== b.deliveryMinutes) {
        return a.deliveryMinutes - b.deliveryMinutes;
      }
      return b.rating - a.rating;
    }
    if (mode === 'verified') {
      if (a.verified !== b.verified) return a.verified ? -1 : 1;
      if (b.rating !== a.rating) return b.rating - a.rating;
      return a.deliveryMinutes - b.deliveryMinutes;
    }
    const aFav = favoriteStoreIds?.has(a.id) ? 1 : 0;
    const bFav = favoriteStoreIds?.has(b.id) ? 1 : 0;
    if (bFav !== aFav) return bFav - aFav;
    if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
    return b.rating - a.rating;
  });
}

export function buildCraftQuoteOrderDraft(params: {
  quote: CraftQuote;
  store: StoreVendor;
  governorates: YemenGovernorate[];
  commissionConfig: CommissionConfig;
  paymentMethod: WalletProvider;
  paymentReference?: string;
  paidFromWallet?: boolean;
  customerPhone: string;
}): Pick<
  PlatformOrder,
  | 'items'
  | 'financials'
  | 'vendorType'
  | 'scheduledDate'
  | 'scheduledSlot'
  | 'craftInspectionNotes'
  | 'paymentVerificationStatus'
  | 'escrowStage'
> {
  const amount = Math.max(500, Math.round(Number(params.quote.quotedAmount || 0)));
  const pickupGovObj = params.governorates.find(
    (g) => g.name === params.store.governorate
  );
  const deliveryFee = calculateDeliveryFee({
    baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
    pickupGovernorate: params.store.governorate,
    pickupDistrict: params.store.district,
    dropoffGovernorate: params.quote.governorate,
    dropoffDistrict: params.quote.district,
    config: params.commissionConfig,
  });
  const financials = calculateOrderFinancials({
    orderSubtotal: amount,
    deliveryFee,
    vendorType: 'craftsman',
    config: params.commissionConfig,
    commissionOverridePercent: params.store.commissionOverridePercent,
  });

  const isCod = params.paymentMethod === 'cod';
  const paymentVerificationStatus = isCod
    ? 'cod_cash'
    : params.paidFromWallet
      ? 'verified_wallet'
      : 'pending_transfer_check';
  const escrowStage = isCod
    ? 'cod_pending_collection'
    : params.paidFromWallet
      ? 'held_in_escrow'
      : 'awaiting_payment_verification';

  return {
    items: [
      {
        productId: `quote-${params.quote.id}`,
        title: `تنفيذ خدمة: ${params.quote.problemTitle}`,
        qty: 1,
        unitPrice: amount,
      },
    ],
    financials,
    vendorType: 'craftsman',
    scheduledDate: params.quote.preferredDate,
    scheduledSlot: params.quote.preferredSlot,
    craftInspectionNotes: params.quote.craftsmanNotes || params.quote.problemDescription,
    paymentVerificationStatus,
    escrowStage,
  };
}

export const CRAFT_QUOTE_STATUS_LABELS: Record<CraftQuoteStatus, string> = {
  pending_quote: 'بانتظار تسعير الفني',
  quoted: 'تم إرسال عرض السعر',
  accepted: 'تم القبول وتحويله لطلب مضمون',
  in_progress: 'جاري التنفيذ الميداني',
  completed: 'مكتمل مع الضمان',
  declined: 'معتذر عنه',
  cancelled: 'ملغي',
};

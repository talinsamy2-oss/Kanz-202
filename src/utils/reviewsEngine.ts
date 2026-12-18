import type {
  PlatformOrder,
  QuickReview,
  ReviewTargetType,
  StoreVendor,
} from '../types/platform';

export interface ReviewStatsSummary {
  averageRating: number;
  totalCount: number;
  verifiedCount: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface ReviewInputValidationResult {
  ok: boolean;
  error?: string;
  targetType?: ReviewTargetType;
  targetId?: string;
  storeId?: string;
  rating?: number;
  comment?: string;
}

export function sanitizeReviewInput(payload: {
  targetType?: unknown;
  targetId?: unknown;
  storeId?: unknown;
  rating?: unknown;
  comment?: unknown;
}): ReviewInputValidationResult {
  const targetType: ReviewTargetType =
    payload.targetType === 'product' ? 'product' : 'store';
  const targetId =
    typeof payload.targetId === 'string' ? payload.targetId.trim() : '';
  const storeId =
    typeof payload.storeId === 'string' ? payload.storeId.trim() : '';
  const rawRating = Number(payload.rating);
  if (!targetId) {
    return { ok: false, error: 'معرف المتجر أو المنتج غير محدد.' };
  }
  if (!Number.isFinite(rawRating) || rawRating < 1 || rawRating > 5) {
    return { ok: false, error: 'التقييم يجب أن يكون بين 1 و 5 نجوم.' };
  }
  const rating = Math.round(rawRating);
  const rawComment =
    typeof payload.comment === 'string' ? payload.comment.trim() : '';
  if (rawComment.length > 400) {
    return {
      ok: false,
      error: 'نص المراجعة السريعة يجب ألا يتجاوز 400 حرف.',
    };
  }
  const cleanComment = rawComment.replace(/[\r\n]+/g, ' ').trim();
  return {
    ok: true,
    targetType,
    targetId,
    storeId: targetType === 'store' ? targetId : storeId,
    rating,
    comment: cleanComment,
  };
}

export function hasCustomerVerifiedPurchase(params: {
  userId: string;
  storeId: string;
  productId?: string;
  orders: PlatformOrder[];
}): boolean {
  return params.orders.some((ord) => {
    if (ord.customerId !== params.userId) return false;
    if (ord.status === 'cancelled') return false;
    if (ord.storeId !== params.storeId) return false;
    if (!params.productId) return true;
    return ord.items.some((item) => item.productId === params.productId);
  });
}

export function computeReviewStats(
  reviews: QuickReview[],
  filter?: { storeId?: string; targetType?: ReviewTargetType; targetId?: string }
): ReviewStatsSummary {
  const filtered = reviews.filter((r) => {
    if (filter?.storeId && r.storeId !== filter.storeId) return false;
    if (filter?.targetType && r.targetType !== filter.targetType) return false;
    if (filter?.targetId && r.targetId !== filter.targetId) return false;
    return true;
  });

  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  if (filtered.length === 0) {
    return {
      averageRating: 0,
      totalCount: 0,
      verifiedCount: 0,
      distribution,
    };
  }

  let sum = 0;
  let verifiedCount = 0;
  for (const rev of filtered) {
    const r = Math.min(5, Math.max(1, Math.round(rev.rating))) as
      | 1
      | 2
      | 3
      | 4
      | 5;
    distribution[r] += 1;
    sum += r;
    if (rev.verifiedPurchase) verifiedCount += 1;
  }

  return {
    averageRating: Math.round((sum / filtered.length) * 10) / 10,
    totalCount: filtered.length,
    verifiedCount,
    distribution,
  };
}

export function recomputeStoreRatingFromReviews(
  store: Pick<StoreVendor, 'id' | 'rating'>,
  reviews: QuickReview[]
): number {
  const storeReviews = reviews.filter((r) => r.storeId === store.id);
  if (storeReviews.length === 0) {
    return store.rating;
  }
  const sum = storeReviews.reduce(
    (acc, r) => acc + Math.min(5, Math.max(1, Math.round(r.rating))),
    0
  );
  return Math.round((sum / storeReviews.length) * 10) / 10;
}

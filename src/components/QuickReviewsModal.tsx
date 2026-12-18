import React, { useEffect } from 'react';
import { BadgeCheck, Star, X } from 'lucide-react';
import type {
  PlatformUser,
  QuickReview,
  ReviewTargetType,
} from '../types/platform';
import { computeReviewStats } from '../utils/reviewsEngine';

interface QuickReviewsModalProps {
  target: {
    targetType: ReviewTargetType;
    targetId: string;
    storeId: string;
    title: string;
  } | null;
  reviews: QuickReview[];
  currentUser: PlatformUser | null;
  rating: number;
  comment: string;
  busy: boolean;
  error: string;
  success: string;
  onChangeRating: (rating: number) => void;
  onChangeComment: (comment: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onOpenAuth: () => void;
  onClose: () => void;
}

export const QuickReviewsModal: React.FC<QuickReviewsModalProps> = ({
  target,
  reviews,
  currentUser,
  rating,
  comment,
  busy,
  error,
  success,
  onChangeRating,
  onChangeComment,
  onSubmit,
  onOpenAuth,
  onClose,
}) => {
  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const stats = computeReviewStats(reviews, {
    targetType: target.targetType,
    targetId: target.targetId,
    storeId: target.targetType === 'store' ? target.storeId : undefined,
  });

  const matchingReviews = reviews
    .filter((r) =>
      target.targetType === 'product'
        ? r.targetType === 'product' && r.targetId === target.targetId
        : r.storeId === target.storeId
    )
    .slice(0, 20);

  return (
    <div
      data-testid="quick-reviews-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`مراجعات ${target.title}`}
      className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-lg rounded-2xl border border-[#E2DFD7] shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#121619] truncate">
              المراجعات السريعة · {target.title}
            </h2>
            <p className="text-xs text-[#4B5563] mt-0.5 font-mono-num">
              {stats.totalCount > 0
                ? `متوسط التقييم: ${stats.averageRating.toFixed(1)} / 5 (${stats.totalCount} مراجعة)`
                : 'لا توجد مراجعات مسجلة بعد — كن أول من يشارك تجربته'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة المراجعات"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2DFD7] bg-white text-[#121619] hover:bg-[#F7F6F2] shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {/* Quick Submit Form */}
          <div className="p-4 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#121619]">
                أضف تقييمك السريع
              </span>
              {!currentUser && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="text-xs font-bold text-[#0E7C5B] underline cursor-pointer"
                >
                  تسجيل الدخول للتقييم
                </button>
              )}
            </div>

            <form onSubmit={onSubmit} className="space-y-3">
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="التقييم بالنجوم">
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const active = starVal <= rating;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      data-testid={`quick-review-star-${starVal}`}
                      onClick={() => onChangeRating(starVal)}
                      aria-label={`${starVal} نجوم`}
                      aria-checked={rating === starVal}
                      role="radio"
                      className="p-1.5 rounded-lg hover:bg-white transition-colors cursor-pointer"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          active
                            ? 'fill-[#F59E0B] text-[#F59E0B]'
                            : 'text-[#D1CEC5]'
                        }`}
                      />
                    </button>
                  );
                })}
                <span className="mr-2 text-xs font-bold font-mono-num text-[#121619]">
                  {rating}/5
                </span>
              </div>

              <div>
                <label htmlFor="quick-review-comment" className="sr-only">
                  تعليقك المختصر
                </label>
                <textarea
                  id="quick-review-comment"
                  data-testid="quick-review-comment"
                  rows={2}
                  maxLength={400}
                  value={comment}
                  onChange={(e) => onChangeComment(e.target.value)}
                  placeholder="اكتب ملاحظة سريعة ومفيدة عن الجودة أو سرعة التوصيل (اختياري)..."
                  className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg focus:outline-none focus:border-[#0E7C5B]"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg"
                >
                  {error}
                </div>
              )}
              {success && (
                <div
                  role="status"
                  className="p-2.5 bg-[#E6F4EF] border border-[#0E7C5B]/30 text-[#0B6449] text-xs font-semibold rounded-lg"
                >
                  {success}
                </div>
              )}

              <button
                type="submit"
                data-testid="quick-review-submit"
                disabled={busy}
                className="w-full py-2.5 px-4 bg-[#0E7C5B] text-white text-xs font-bold rounded-lg hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? 'جاري حفظ المراجعة...'
                  : currentUser
                    ? 'إرسال المراجعة السريعة'
                    : 'تسجيل الدخول وإرسال المراجعة'}
              </button>
            </form>
          </div>

          {/* Reviews List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-[#121619]">
              <span>آراء العملاء ({matchingReviews.length})</span>
              {stats.verifiedCount > 0 && (
                <span className="text-[#0E7C5B] font-mono-num">
                  {stats.verifiedCount} شراء مؤكد
                </span>
              )}
            </div>

            {matchingReviews.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B7280] bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl">
                لا توجد مراجعات منشورة بعد.
              </div>
            ) : (
              <div className="space-y-2.5">
                {matchingReviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="p-3.5 bg-white border border-[#E2DFD7] rounded-xl space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-[#121619]">
                        <span>{rev.authorName}</span>
                        {rev.verifiedPurchase && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0E7C5B]">
                            <BadgeCheck className="w-3.5 h-3.5" />
                            <span>طلب مؤكد</span>
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num text-[#F59E0B] font-bold">
                        ★ {rev.rating.toFixed(1)}
                      </span>
                    </div>
                    {rev.comment && (
                      <p className="text-xs text-[#4B5563] leading-relaxed">
                        {rev.comment}
                      </p>
                    )}
                    <div className="text-[10px] text-[#9CA3AF] font-mono-num">
                      {new Date(rev.createdAt).toLocaleDateString('ar-YE')}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

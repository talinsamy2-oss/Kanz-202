import React, { useCallback, useEffect, useState } from 'react';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  Check,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Loader2,
  Play,
  Search,
  Video,
  X,
} from 'lucide-react';
import type {
  MediaSearchImageResult,
  MediaSearchResponse,
  MediaSearchSourceLink,
  MediaSearchVideoResult,
} from '../../utils/mediaSearchHelpers';
import {
  buildGoogleImagesSearchUrl,
  buildYouTubeSearchUrl,
} from '../../utils/mediaSearchHelpers';

export interface WebMediaSearchModalProps {
  isOpen: boolean;
  initialMode: 'image' | 'video';
  initialQuery?: string;
  category?: string;
  onClose: () => void;
  onSelectImage?: (url: string) => void;
  onSelectVideo?: (url: string) => void;
}

function getAuthHeaders(): Record<string, string> {
  return getAuthBearerHeaders({ 'Content-Type': 'application/json' });
}

export const WebMediaSearchModal: React.FC<WebMediaSearchModalProps> = ({
  isOpen,
  initialMode,
  initialQuery = '',
  category = '',
  onClose,
  onSelectImage,
  onSelectVideo,
}) => {
  const [mode, setMode] = useState<'image' | 'video'>(initialMode);
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [images, setImages] = useState<MediaSearchImageResult[]>([]);
  const [videos, setVideos] = useState<MediaSearchVideoResult[]>([]);
  const [sources, setSources] = useState<MediaSearchSourceLink[]>([]);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [previewVideoId, setPreviewVideoId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<MediaSearchImageResult | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [fallbackGoogleUrl, setFallbackGoogleUrl] = useState('');
  const [fallbackYoutubeUrl, setFallbackYoutubeUrl] = useState('');

  const runSearch = useCallback(
    async (targetMode: 'image' | 'video', targetQuery: string) => {
      const cleanQ = targetQuery.trim();
      if (cleanQ.length < 2) {
        setError('يرجى إدخال اسم المنتج أو القسم (حرفين على الأقل).');
        return;
      }
      setLoading(true);
      setError(null);
      setHasSearched(true);
      setPreviewVideoId(null);
      setPreviewImage(null);
      setFallbackGoogleUrl(buildGoogleImagesSearchUrl(cleanQ));
      setFallbackYoutubeUrl(buildYouTubeSearchUrl(cleanQ));

      try {
        const res = await fetch('/api/media/search', {
          method: 'POST',
          headers: getAuthHeaders(),
          credentials: 'include',
          body: JSON.stringify({
            query: cleanQ,
            type: targetMode,
            category: category || undefined,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Partial<MediaSearchResponse> & {
          error?: string;
        };
        if (!res.ok) {
          if (data.googleImagesSearchUrl) setFallbackGoogleUrl(data.googleImagesSearchUrl);
          if (data.youtubeSearchUrl) setFallbackYoutubeUrl(data.youtubeSearchUrl);
          setError(data.error || 'تعذر تنفيذ البحث حالياً. حاول مرة أخرى أو الصق الرابط مباشرة.');
          return;
        }
        setImages(Array.isArray(data.images) ? data.images : []);
        setVideos(Array.isArray(data.videos) ? data.videos : []);
        setSources(Array.isArray(data.sources) ? data.sources : []);
        setFailedImages({});
        if (data.googleImagesSearchUrl) setFallbackGoogleUrl(data.googleImagesSearchUrl);
        if (data.youtubeSearchUrl) setFallbackYoutubeUrl(data.youtubeSearchUrl);
      } catch {
        setError('تعذر الاتصال بالخادم أثناء البحث. تحقق من الاتصال وأعد المحاولة.');
      } finally {
        setLoading(false);
      }
    },
    [category]
  );

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    const cleanedInitial = initialQuery.trim();
    setQuery(cleanedInitial);
    setError(null);
    setImages([]);
    setVideos([]);
    setSources([]);
    setFailedImages({});
    setPreviewVideoId(null);
    setPreviewImage(null);
    setHasSearched(false);
    setFallbackGoogleUrl(cleanedInitial ? buildGoogleImagesSearchUrl(cleanedInitial) : '');
    setFallbackYoutubeUrl(cleanedInitial ? buildYouTubeSearchUrl(cleanedInitial) : '');
    if (cleanedInitial.length >= 2) {
      void runSearch(initialMode, cleanedInitial);
    }
  }, [isOpen, initialMode, initialQuery, runSearch]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewImage) {
          setPreviewImage(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, previewImage, onClose]);

  if (!isOpen) return null;

  const canSelectImage = Boolean(onSelectImage);
  const canSelectVideo = Boolean(onSelectVideo);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="بحث عن صورة أو فيديو يوتيوب"
      dir="rtl"
      data-testid="web-media-search-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (previewImage) setPreviewImage(null);
          else onClose();
        }
      }}
      className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#161B22] border border-[#E2DFD7] dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden relative"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#0E7C5B] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#121619] dark:text-white truncate">
                بحث عن صورة المنتج أو فيديو من YouTube
              </h3>
              <p className="text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                استعرض النتائج ومعاينتها بحجم كامل ثم اختر لإضافة الرابط تلقائياً
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة البحث"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2DFD7] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#121619] dark:text-slate-200 hover:bg-[#F7F6F2] dark:hover:bg-slate-700 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#E2DFD7] dark:border-slate-700 space-y-3 shrink-0 bg-white dark:bg-[#161B22]">
          <div className="flex flex-wrap items-center gap-2">
            {canSelectImage && (
              <button
                type="button"
                onClick={() => {
                  setMode('image');
                  setError(null);
                  setPreviewImage(null);
                  if (query.trim().length >= 2) void runSearch('image', query);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  mode === 'image'
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-200 border-[#D1CEC5] dark:border-slate-600 hover:bg-[#FAF9F6] dark:hover:bg-slate-700'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>بحث عن صور</span>
              </button>
            )}
            {canSelectVideo && (
              <button
                type="button"
                onClick={() => {
                  setMode('video');
                  setError(null);
                  setPreviewImage(null);
                  if (query.trim().length >= 2) void runSearch('video', query);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  mode === 'video'
                    ? 'bg-[#DC2626] text-white border-[#DC2626]'
                    : 'bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-200 border-[#D1CEC5] dark:border-slate-600 hover:bg-[#FAF9F6] dark:hover:bg-slate-700'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>بحث فيديو YouTube</span>
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(mode, query);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#6B7280] dark:text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  mode === 'image'
                    ? 'مثال: عسل سدر دوعني عبوة زجاجية'
                    : 'مثال: مراجعة عسل سدر يمني أصلي'
                }
                aria-label="عبارة البحث عن صورة أو فيديو"
                className="w-full min-h-[44px] pr-9 pl-3 rounded-xl border border-[#D1CEC5] dark:border-slate-600 text-sm text-[#121619] dark:text-white bg-white dark:bg-slate-900 placeholder:text-[#9CA3AF] dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] px-4 rounded-xl bg-[#121619] dark:bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#272D33] dark:hover:bg-[#0B6449] disabled:opacity-60 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{loading ? 'جاري البحث...' : 'بحث'}</span>
            </button>
          </form>
        </div>

        {/* Results Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {loading && (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#4B5563] dark:text-slate-300">
              <Loader2 className="w-7 h-7 animate-spin text-[#0E7C5B]" />
              <span className="text-sm font-semibold">
                {mode === 'image'
                  ? 'جاري جلب صور مناسبة للمعاينة...'
                  : 'جاري البحث في YouTube وجلب الفيديوهات...'}
              </span>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-2.5">
              <p className="font-semibold">{error}</p>
              <div className="flex flex-wrap gap-2">
                {fallbackGoogleUrl && mode === 'image' && (
                  <a
                    href={fallbackGoogleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>فتح البحث في صور Google</span>
                  </a>
                )}
                {fallbackYoutubeUrl && mode === 'video' && (
                  <a
                    href={fallbackYoutubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>فتح البحث في YouTube</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {!loading && !error && !hasSearched && (
            <div className="py-10 text-center text-sm text-[#4B5563] dark:text-slate-400">
              اكتب اسم المنتج أو القسم أعلاه ثم اضغط <strong className="text-[#121619] dark:text-white">بحث</strong> لاستعراض النتائج ومعاينتها.
            </div>
          )}

          {/* Image Results */}
          {!loading && !error && hasSearched && mode === 'image' && (
            <>
              {images.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-sm text-[#4B5563] dark:text-slate-400">
                    لم نجد صوراً مطابقة. جرّب عبارة أبسط أو افتح صور Google لإيجاد الرابط المباشر.
                  </p>
                  {fallbackGoogleUrl && (
                    <a
                      href={fallbackGoogleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>فتح في صور Google</span>
                    </a>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {images.map((item) => {
                    const imgBroken = Boolean(failedImages[item.imageUrl]);
                    return (
                      <div
                        key={item.imageUrl}
                        className="rounded-xl border border-[#E2DFD7] dark:border-slate-700 bg-white dark:bg-slate-800/80 overflow-hidden flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={() => !imgBroken && setPreviewImage(item)}
                          disabled={imgBroken}
                          aria-label={`معاينة صورة ${item.title}`}
                          className="aspect-[4/3] bg-[#F7F6F2] dark:bg-slate-900 relative overflow-hidden flex items-center justify-center w-full group cursor-pointer disabled:cursor-default"
                        >
                          {imgBroken ? (
                            <div className="p-2 text-center text-[11px] text-[#6B7280] dark:text-slate-400 space-y-1">
                              <ImageIcon className="w-6 h-6 mx-auto opacity-50" />
                              <div className="line-clamp-2">تعذرت المعاينة المباشرة</div>
                            </div>
                          ) : (
                            <>
                              <img
                                src={item.imageUrl}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                onError={() =>
                                  setFailedImages((prev) => ({ ...prev, [item.imageUrl]: true }))
                                }
                                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                              />
                              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                                <span className="px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-bold inline-flex items-center gap-1">
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>معاينة</span>
                                </span>
                              </span>
                            </>
                          )}
                          {!item.isDirectImage && (
                            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px]">
                              رابط صفحة
                            </span>
                          )}
                        </button>
                        <div className="p-2.5 flex-1 flex flex-col gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#121619] dark:text-slate-100 line-clamp-2 leading-snug">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate mt-0.5">
                              {item.domain}
                            </div>
                          </div>
                          <div className="mt-auto flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectImage?.(item.imageUrl);
                                onClose();
                              }}
                              className="flex-1 min-h-[38px] px-2 rounded-lg bg-[#0E7C5B] text-white text-[11px] font-bold hover:bg-[#0B6449] inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>اختيار</span>
                            </button>
                            {!imgBroken && (
                              <button
                                type="button"
                                onClick={() => setPreviewImage(item)}
                                aria-label="معاينة الصورة بحجم أكبر"
                                className="min-w-[36px] min-h-[38px] rounded-lg border border-[#D1CEC5] dark:border-slate-600 flex items-center justify-center text-[#374151] dark:text-slate-200 hover:bg-[#FAF9F6] dark:hover:bg-slate-700 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {item.sourceUrl && (
                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="فتح المصدر"
                                className="min-w-[36px] min-h-[38px] rounded-lg border border-[#D1CEC5] dark:border-slate-600 flex items-center justify-center text-[#4B5563] dark:text-slate-300 hover:bg-[#FAF9F6] dark:hover:bg-slate-700"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Video Results */}
          {!loading && !error && hasSearched && mode === 'video' && (
            <>
              {videos.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-sm text-[#4B5563] dark:text-slate-400">
                    لم نجد فيديوهات YouTube مطابقة. جرّب عبارة أخرى أو افتح بحث YouTube مباشرة.
                  </p>
                  {fallbackYoutubeUrl && (
                    <a
                      href={fallbackYoutubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#DC2626] text-white text-xs font-bold hover:bg-[#B91C1C]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>فتح في YouTube</span>
                    </a>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {videos.map((vid) => {
                    const isPreviewing = previewVideoId === vid.videoId;
                    return (
                      <div
                        key={vid.videoId}
                        className="rounded-xl border border-[#E2DFD7] dark:border-slate-700 bg-white dark:bg-slate-800/80 overflow-hidden flex flex-col"
                      >
                        <div className="aspect-video bg-black relative overflow-hidden">
                          {isPreviewing ? (
                            <iframe
                              src={vid.embedUrl}
                              title={vid.title}
                              className="w-full h-full"
                              allowFullScreen
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            />
                          ) : (
                            <>
                              <img
                                src={vid.thumbnailUrl}
                                alt={vid.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setPreviewVideoId(vid.videoId)}
                                aria-label={`معاينة ${vid.title}`}
                                className="absolute inset-0 bg-black/30 hover:bg-black/45 flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <span className="w-12 h-12 rounded-full bg-[#DC2626] text-white flex items-center justify-center shadow-lg">
                                  <Play className="w-5 h-5 fill-current" />
                                </span>
                              </button>
                              {vid.duration && (
                                <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono-num">
                                  {vid.duration}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                        <div className="p-3 flex-1 flex flex-col gap-2">
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[#121619] dark:text-slate-100 line-clamp-2 leading-snug">
                              {vid.title}
                            </div>
                            <div className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate mt-0.5">
                              {vid.channel || 'YouTube'}
                            </div>
                          </div>
                          <div className="mt-auto flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectVideo?.(vid.watchUrl);
                                onClose();
                              }}
                              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                              <span>اختيار وإضافة الرابط</span>
                            </button>
                            <a
                              href={vid.watchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="فتح الفيديو في يوتيوب"
                              className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D1CEC5] dark:border-slate-600 flex items-center justify-center text-[#4B5563] dark:text-slate-300 hover:bg-[#FAF9F6] dark:hover:bg-slate-700"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Grounded Sources Footer */}
          {!loading && sources.length > 0 && (
            <div className="pt-3 border-t border-[#E2DFD7] dark:border-slate-700 space-y-2">
              <div className="text-[11px] font-bold text-[#4B5563] dark:text-slate-400">مصادر البحث:</div>
              <div className="flex flex-wrap gap-1.5">
                {sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FAF9F6] dark:bg-slate-800 border border-[#E2DFD7] dark:border-slate-700 text-[11px] text-[#374151] dark:text-slate-300 hover:border-[#0E7C5B] max-w-[200px]"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{src.domain}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Safe-Area Footer */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-[#E2DFD7] dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0 kanz-safe-bottom">
          <div className="flex items-center gap-3 flex-wrap">
            {fallbackGoogleUrl && (
              <a
                href={fallbackGoogleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-[#0E7C5B] dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>صور Google</span>
              </a>
            )}
            {fallbackYoutubeUrl && (
              <a
                href={fallbackYoutubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-[#DC2626] dark:text-red-400 hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>فيديو YouTube</span>
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3.5 rounded-xl border border-[#D1CEC5] dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-[#374151] dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            إغلاق
          </button>
        </div>

        {/* Full-size Image Preview Overlay */}
        {previewImage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="معاينة الصورة بحجم كامل"
            data-testid="web-media-image-preview"
            onClick={() => setPreviewImage(null)}
            className="absolute inset-0 z-20 bg-black/85 backdrop-blur-sm flex flex-col p-4 sm:p-6 gap-3"
          >
            <div className="flex items-center justify-between gap-2 text-white shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">{previewImage.title}</div>
                <div className="text-[11px] text-slate-300 truncate">{previewImage.domain}</div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="إغلاق المعاينة"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex-1 min-h-0 flex items-center justify-center overflow-hidden"
            >
              <img
                src={previewImage.imageUrl}
                alt={previewImage.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain rounded-xl shadow-2xl bg-black/30"
              />
            </div>
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex flex-wrap items-center justify-center gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  onSelectImage?.(previewImage.imageUrl);
                  setPreviewImage(null);
                  onClose();
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>اختيار هذه الصورة وإضافة الرابط</span>
              </button>
              {previewImage.sourceUrl && (
                <a
                  href={previewImage.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>فتح المصدر</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

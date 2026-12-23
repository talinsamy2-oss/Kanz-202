import React, { useState } from 'react';
import {
  Camera,
  Eye,
  Film,
  Image as ImageIcon,
  ImagePlus,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import {
  compressImageToDataUrl,
  extractYouTubeEmbedUrl,
  readVideoToDataUrl,
} from '../../utils/imageHelpers';
import type { ProductAiMediaSubjectType } from '../../utils/productAiMedia';
import { CameraCaptureModal } from './CameraCaptureModal';
import { ProductAiMediaStudioModal } from './ProductAiMediaStudioModal';
import { WebMediaSearchModal } from './WebMediaSearchModal';

interface AssortmentMediaControlsProps {
  subjectType?: ProductAiMediaSubjectType;
  itemTitle: string;
  itemDescription?: string;
  itemCategory?: string;
  itemPrice?: number;
  imageValue: string;
  onImageChange: (val: string) => void;
  videoValue?: string;
  onVideoChange?: (val: string) => void;
  includeVideo?: boolean;
  onApplyCopy?: (payload: { description?: string; promoHint?: string }) => void;
  onErrorToast?: (msg: string) => void;
  compact?: boolean;
}

export const AssortmentMediaControls: React.FC<AssortmentMediaControlsProps> = ({
  subjectType = 'product',
  itemTitle,
  itemDescription = '',
  itemCategory = '',
  itemPrice,
  imageValue,
  onImageChange,
  videoValue = '',
  onVideoChange,
  includeVideo = true,
  onApplyCopy,
  onErrorToast,
  compact = false,
}) => {
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [aiStudioMode, setAiStudioMode] = useState<'image' | 'video' | null>(null);
  const [webSearchMode, setWebSearchMode] = useState<'image' | 'video' | null>(null);
  const [videoExpanded, setVideoExpanded] = useState(Boolean(videoValue.trim()));
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);

  const defaultSearchQuery = (itemTitle || itemCategory || '').trim();

  const reportError = (msg: string) => {
    if (onErrorToast) onErrorToast(msg);
  };

  const handleGalleryImagePick = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 0.82);
      onImageChange(dataUrl);
    } catch (err) {
      reportError(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة من المعرض.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleVideoFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!onVideoChange) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingVideo(true);
    try {
      const dataUrl = await readVideoToDataUrl(file);
      onVideoChange(dataUrl);
      setVideoExpanded(true);
    } catch (err) {
      reportError(
        err instanceof Error ? err.message : 'تعذر قراءة ملف الفيديو المحدد.'
      );
    } finally {
      setUploadingVideo(false);
    }
  };

  return (
    <div className="space-y-4 pt-3 border-t border-[#E2DFD7] dark:border-slate-700">
      {/* Image Studio & Gallery + Camera Block */}
      <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#121619] dark:text-slate-100 flex items-center gap-1.5">
            <ImagePlus className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400" />
            <span>
              {subjectType === 'category'
                ? 'صورة القسم (بحث / معرض / كاميرا / ذكاء اصطناعي)'
                : 'صورة الصنف (بحث / معرض / كاميرا / ذكاء اصطناعي)'}
            </span>
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="search-product-image-btn"
              onClick={() => setWebSearchMode('image')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#EEF2FF] dark:bg-indigo-950/60 border border-[#C7D2FE] dark:border-indigo-700 text-[#3730A3] dark:text-indigo-200 text-xs font-bold hover:bg-[#E0E7FF] dark:hover:bg-indigo-900/60 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>بحث صورة</span>
            </button>

            <button
              type="button"
              onClick={() => setAiStudioMode('image')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] cursor-pointer shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>توليد بالذكاء الاصطناعي</span>
            </button>

            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#121619] dark:bg-slate-800 text-white text-xs font-bold hover:bg-[#272D33] dark:hover:bg-slate-700 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#D4A459]" />
              <span>التقاط بالكاميرا</span>
            </button>

            <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-[#0E7C5B] dark:border-emerald-500 text-[#0E7C5B] dark:text-emerald-400 text-xs font-bold hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/40 cursor-pointer">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{uploadingImage ? 'جاري الضغط...' : 'من المعرض'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleGalleryImagePick}
                className="sr-only"
              />
            </label>

            {imageValue && (
              <button
                type="button"
                onClick={() => onImageChange('')}
                aria-label="مسح الصورة"
                className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-800 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>مسح</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <input
            type="text"
            value={imageValue}
            onChange={(e) => onImageChange(e.target.value)}
            placeholder="أو الصق رابط الصورة https://..."
            aria-label="رابط الصورة"
            className="flex-1 min-h-[44px] px-3.5 text-sm bg-white dark:bg-slate-900 text-[#121619] dark:text-white border border-[#D1CEC5] dark:border-slate-600 rounded-xl placeholder:text-[#9CA3AF] dark:placeholder:text-slate-500"
          />
          {imageValue && (
            <button
              type="button"
              onClick={() => setImagePreviewOpen(true)}
              aria-label="معاينة الصورة بحجم كامل"
              className="relative w-12 h-11 rounded-xl overflow-hidden border border-[#D1CEC5] dark:border-slate-600 shrink-0 bg-white dark:bg-slate-900 group cursor-pointer"
            >
              <img
                src={imageValue}
                alt="معاينة الصورة"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <Eye className="w-4 h-4 text-white" />
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Video Studio & Upload + Camera Block (Progressive Disclosure when empty) */}
      {includeVideo && onVideoChange && (
        <div className="pt-3 border-t border-[#E2DFD7] dark:border-slate-700 space-y-3">
          {!videoExpanded && !videoValue ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setVideoExpanded(true)}
                className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-bold text-[#0E7C5B] dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <Video className="w-4 h-4" />
                <span>+ إضافة أو توليد فيديو ترويجي للصنف (اختياري)</span>
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="search-product-video-btn"
                  onClick={() => setWebSearchMode('video')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FEF2F2] dark:bg-red-950/60 border border-[#FECACA] dark:border-red-800 text-[#B91C1C] dark:text-red-200 text-xs font-bold hover:bg-[#FEE2E2] dark:hover:bg-red-900/50 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>بحث فيديو يوتيوب</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAiStudioMode('video')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF9F6] dark:bg-slate-800 border border-[#D4A459] text-[#121619] dark:text-amber-200 text-xs font-bold hover:bg-[#FEF3C7]/40 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#B4741E] dark:text-amber-400" />
                  <span>فيديو إعلاني بالذكاء</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#121619] dark:text-slate-100 flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400" />
                  <span>فيديو ترويجي للصنف (يوتيوب / ذكاء اصطناعي / كاميرا / معرض)</span>
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="search-product-video-btn"
                    onClick={() => setWebSearchMode('video')}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FEF2F2] dark:bg-red-950/60 border border-[#FECACA] dark:border-red-800 text-[#B91C1C] dark:text-red-200 text-xs font-bold hover:bg-[#FEE2E2] dark:hover:bg-red-900/50 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>بحث فيديو يوتيوب</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAiStudioMode('video')}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] cursor-pointer shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>فيديو إعلاني بالذكاء</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#121619] dark:bg-slate-800 text-white text-xs font-bold hover:bg-[#272D33] dark:hover:bg-slate-700 cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-[#D4A459]" />
                    <span>تصوير فيديو</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      capture="environment"
                      onChange={handleVideoFilePick}
                      className="sr-only"
                    />
                  </label>

                  <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-[#121619] dark:border-slate-500 text-[#121619] dark:text-slate-100 text-xs font-bold hover:bg-gray-100 dark:hover:bg-slate-700 cursor-pointer">
                    <Film className="w-3.5 h-3.5" />
                    <span>{uploadingVideo ? 'جاري القراءة...' : 'فيديو من المعرض'}</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/ogg,video/quicktime"
                      onChange={handleVideoFilePick}
                      className="sr-only"
                    />
                  </label>

                  {videoValue ? (
                    <button
                      type="button"
                      onClick={() => onVideoChange('')}
                      aria-label="مسح الفيديو"
                      className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-800 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>مسح</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setVideoExpanded(false)}
                      className="inline-flex items-center min-h-[40px] px-2.5 py-1.5 rounded-xl border border-[#D1CEC5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      إخفاء
                    </button>
                  )}
                </div>
              </div>

              <input
                type="text"
                value={videoValue}
                onChange={(e) => onVideoChange(e.target.value)}
                placeholder="أو الصق رابط فيديو https:// أو يوتيوب..."
                aria-label="رابط الفيديو الترويجي"
                className="w-full min-h-[44px] px-3.5 text-sm bg-white dark:bg-slate-900 text-[#121619] dark:text-white border border-[#D1CEC5] dark:border-slate-600 rounded-xl placeholder:text-[#9CA3AF] dark:placeholder:text-slate-500"
              />

              {videoValue && (
                <div className="rounded-xl overflow-hidden border border-[#E2DFD7] dark:border-slate-700 bg-black">
                  {extractYouTubeEmbedUrl(videoValue) ? (
                    <iframe
                      src={extractYouTubeEmbedUrl(videoValue) || undefined}
                      title="معاينة فيديو الصنف"
                      className="w-full h-44 sm:h-52"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      src={videoValue}
                      controls
                      className="w-full max-h-52 object-contain"
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Selected Image Full-Size Preview Modal */}
      {imagePreviewOpen && imageValue && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="معاينة صورة الصنف"
          onClick={() => setImagePreviewOpen(false)}
          className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full flex flex-col items-center gap-3"
          >
            <button
              type="button"
              onClick={() => setImagePreviewOpen(false)}
              aria-label="إغلاق المعاينة"
              className="self-end min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={imageValue}
              alt={itemTitle || 'معاينة الصورة'}
              referrerPolicy="no-referrer"
              className="max-h-[75dvh] max-w-full object-contain rounded-2xl shadow-2xl"
            />
          </div>
        </div>
      )}

      <CameraCaptureModal
        isOpen={cameraOpen}
        title={
          subjectType === 'category'
            ? 'تصوير صورة للقسم بالكاميرا'
            : 'تصوير الصنف بالكاميرا'
        }
        onClose={() => setCameraOpen(false)}
        onCaptured={(dataUrl) => onImageChange(dataUrl)}
      />

      <ProductAiMediaStudioModal
        isOpen={aiStudioMode !== null}
        initialMode={aiStudioMode || 'image'}
        subjectType={subjectType}
        itemTitle={itemTitle}
        itemDescription={itemDescription}
        itemCategory={itemCategory}
        itemPrice={itemPrice}
        currentImageUrl={imageValue}
        currentVideoUrl={videoValue}
        onClose={() => setAiStudioMode(null)}
        onApplyImage={(url) => onImageChange(url)}
        onApplyVideo={onVideoChange ? (url) => onVideoChange(url) : undefined}
        onApplyCopy={onApplyCopy}
      />

      <WebMediaSearchModal
        isOpen={webSearchMode !== null}
        initialMode={webSearchMode || 'image'}
        initialQuery={defaultSearchQuery}
        category={itemCategory}
        onClose={() => setWebSearchMode(null)}
        onSelectImage={(url) => onImageChange(url)}
        onSelectVideo={
          onVideoChange
            ? (url) => {
                onVideoChange(url);
                setVideoExpanded(true);
              }
            : undefined
        }
      />
    </div>
  );
};

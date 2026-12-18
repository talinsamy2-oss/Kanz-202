import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Loader2,
  Megaphone,
  Package,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { ProductItem } from '../../types/platform';
import {
  PRODUCT_AI_STYLE_PRESETS,
  type ProductAiImageAspectRatio,
  type ProductAiImageQuality,
  type ProductAiMediaSubjectType,
  type ProductAiStylePresetId,
  type ProductAiVideoAspectRatio,
  type ProductAiVideoDuration,
  type ProductAiVideoResolution,
} from '../../utils/productAiMedia';
import { compressImageToDataUrl } from '../../utils/imageHelpers';
import { formatYER } from '../../utils/commissionEngine';
import { CameraCaptureModal } from './CameraCaptureModal';
import { mediaStudioAiLib } from '../../lib/ai';

export interface ProductAiMediaStudioModalProps {
  isOpen: boolean;
  initialMode: 'image' | 'video';
  subjectType?: ProductAiMediaSubjectType;
  itemTitle: string;
  itemDescription?: string;
  itemCategory?: string;
  itemPrice?: number;
  currentImageUrl?: string;
  currentVideoUrl?: string;
  editableContent?: boolean;
  availableProducts?: ProductItem[];
  onClose: () => void;
  onApplyImage?: (imageUrl: string) => void;
  onApplyVideo?: (videoUrl: string) => void;
  onApplyCopy?: (payload: { description?: string; promoHint?: string }) => void;
  onMediaCreated?: (asset: {
    kind: 'image' | 'video';
    url: string;
    title: string;
    subjectType: ProductAiMediaSubjectType;
  }) => void;
}

interface StudioHistoryAsset {
  id: string;
  kind: 'image' | 'video';
  url: string;
  title: string;
  subjectType: ProductAiMediaSubjectType;
  meta: string;
  model: string;
}

const IMAGE_ASPECT_OPTIONS: Array<{
  id: ProductAiImageAspectRatio;
  label: string;
}> = [
  { id: '1:1', label: '1:1 بطاقة متجر / منشور' },
  { id: '4:3', label: '4:3 عرض كلاسيكي' },
  { id: '16:9', label: '16:9 غلاف مقال عريض' },
  { id: '9:16', label: '9:16 ستوري / ريلز' },
];

const SUBJECT_TYPE_OPTIONS: Array<{
  id: ProductAiMediaSubjectType;
  label: string;
  titlePlaceholder: string;
  bodyLabel: string;
  bodyPlaceholder: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'blog_post',
    label: 'منشور مدونة / مقال',
    titlePlaceholder: 'مثال: 5 أسرار لاختيار أجود أنواع البن اليمني المختص',
    bodyLabel: 'نص المقال أو النقاط الرئيسية للتحويل إلى مشاهد مرئية',
    bodyPlaceholder:
      'الصق نص مقالك أو تدوينتك هنا... سيقوم الاستوديو بتحويل الأفكار والمشاهد إلى مقطع فيديو قصير أو صورة احترافية.',
    icon: <FileText className="w-3.5 h-3.5" />,
  },
  {
    id: 'ad_text',
    label: 'نص تسويقي / إعلان',
    titlePlaceholder: 'مثال: عرض نهاية الأسبوع على مجموعة العسل الملكي',
    bodyLabel: 'النص الإعلاني أو رسالة الحملة التسويقية',
    bodyPlaceholder:
      'اكتب أو الصق نص الإعلان الترويجي أو العرض التجاري ليتم تحويله إلى فيديو أو صورة إعلانية جذابة...',
    icon: <Megaphone className="w-3.5 h-3.5" />,
  },
  {
    id: 'product',
    label: 'وصف منتج',
    titlePlaceholder: 'مثال: عسل سدر دوعني درجة أولى',
    bodyLabel: 'وصف المنتج ومكوناته ومميزاته',
    bodyPlaceholder:
      'اكتب مواصفات المنتج، المادة، الحجم، وطريقة الاستخدام لإظهارها بوضوح في الصورة أو الفيديو...',
    icon: <Package className="w-3.5 h-3.5" />,
  },
  {
    id: 'category',
    label: 'قسم / حملة متجر',
    titlePlaceholder: 'مثال: ركن المحامص والبن اليمني الفاخر',
    bodyLabel: 'نبذة عن القسم والأصناف المشمولة',
    bodyPlaceholder:
      'صف أجواء القسم أو المجموعة التسويقية التي تريد إبرازها للعملاء...',
    icon: <Layers className="w-3.5 h-3.5" />,
  },
];

function readAuthHeaders(): Record<string, string> {
  const token =
    typeof window !== 'undefined'
      ? localStorage.getItem('kanz_session_token') ||
        localStorage.getItem('wasla_session_token') ||
        ''
      : '';
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function getDownloadExtension(url: string, fallback: 'png' | 'mp4'): string {
  const cleanUrl = url.split(/[?#]/)[0];
  const extension = cleanUrl.split('.').pop()?.toLowerCase();
  return extension && /^[a-z0-9]{2,5}$/.test(extension) ? extension : fallback;
}

async function prepareRefImagePayload(rawInput: string): Promise<{
  referenceImageDataUrl?: string;
  referenceImageUrl?: string;
}> {
  const raw = rawInput.trim();
  if (!raw) return {};
  if (raw.startsWith('/api/media/generated/')) {
    return { referenceImageUrl: raw };
  }
  if (raw.startsWith('data:image/')) {
    if (raw.length <= 3_800_000) {
      return { referenceImageDataUrl: raw };
    }
    if (typeof document !== 'undefined' && typeof Image !== 'undefined') {
      const compressed = await new Promise<string>((resolve) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          const maxDim = 960;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(raw);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.8) || raw);
        };
        img.onerror = () => resolve(raw);
        img.src = raw;
      });
      return { referenceImageDataUrl: compressed };
    }
    return { referenceImageDataUrl: raw };
  }

  if (
    (raw.startsWith('https://') || raw.startsWith('/')) &&
    typeof document !== 'undefined' &&
    typeof Image !== 'undefined'
  ) {
    const converted = await new Promise<string | undefined>((resolve) => {
      const timer = window.setTimeout(() => resolve(undefined), 3500);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        window.clearTimeout(timer);
        try {
          let { width, height } = img;
          const maxDim = 960;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(undefined);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(undefined);
        }
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        resolve(undefined);
      };
      img.src = raw;
    });
    if (converted) return { referenceImageDataUrl: converted };
  }
  return {};
}

export const ProductAiMediaStudioModal: React.FC<ProductAiMediaStudioModalProps> = ({
  isOpen,
  initialMode,
  subjectType = 'product',
  itemTitle,
  itemDescription = '',
  itemCategory = '',
  itemPrice,
  currentImageUrl = '',
  editableContent,
  availableProducts = [],
  onClose,
  onApplyImage,
  onApplyVideo,
  onApplyCopy,
  onMediaCreated,
}) => {
  const isStandaloneEditable =
    editableContent ?? (!onApplyImage && !onApplyVideo);

  const [mediaMode, setMediaMode] = useState<'image' | 'video'>(initialMode);
  const [activeSubjectType, setActiveSubjectType] =
    useState<ProductAiMediaSubjectType>(subjectType);
  const [draftTitle, setDraftTitle] = useState(itemTitle);
  const [draftDescription, setDraftDescription] = useState(itemDescription);
  const [draftCategory, setDraftCategory] = useState(itemCategory);
  const [draftPrice, setDraftPrice] = useState<number | undefined>(itemPrice);
  const [selectedImportId, setSelectedImportId] = useState('');

  const [stylePreset, setStylePreset] =
    useState<ProductAiStylePresetId>('studio_clean');
  const [aspectRatio, setAspectRatio] =
    useState<ProductAiImageAspectRatio>('1:1');
  const [imageQuality, setImageQuality] =
    useState<ProductAiImageQuality>('standard');
  const [videoAspectRatio, setVideoAspectRatio] =
    useState<ProductAiVideoAspectRatio>('9:16');
  const [videoDuration, setVideoDuration] =
    useState<ProductAiVideoDuration>('5s');
  const [videoResolution, setVideoResolution] =
    useState<ProductAiVideoResolution>('720p');
  const [refinePrompt, setRefinePrompt] = useState('');
  const [useReference, setUseReference] = useState<boolean>(
    Boolean(currentImageUrl.trim())
  );
  const [localRefPreview, setLocalRefPreview] = useState<string>(
    currentImageUrl.trim()
  );
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(
    Boolean(currentImageUrl.trim())
  );

  const [imageBusy, setImageBusy] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);
  const [copyBusy, setCopyBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [generatedImage, setGeneratedImage] = useState<{
    url: string;
    model: string;
    usedReferenceImage: boolean;
    aspectRatio: ProductAiImageAspectRatio;
  } | null>(null);
  const [generatedVideo, setGeneratedVideo] = useState<{
    videoUrl: string;
    model: string;
    usedReferenceImage: boolean;
    videoAspectRatio: ProductAiVideoAspectRatio;
    videoDuration: ProductAiVideoDuration;
    videoResolution: ProductAiVideoResolution;
  } | null>(null);
  const [sessionAssets, setSessionAssets] = useState<StudioHistoryAsset[]>([]);
  const [videoPlayable, setVideoPlayable] = useState(false);
  const [videoPlayError, setVideoPlayError] = useState('');
  const [videoStatusText, setVideoStatusText] = useState(
    'جارٍ توليد الفيديو الإعلاني بالذكاء الاصطناعي...'
  );
  const [videoElapsedSec, setVideoElapsedSec] = useState(0);
  const [fullscreenImg, setFullscreenImg] = useState<string | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const videoPollSessionRef = useRef(0);

  useEffect(() => {
    if (!isOpen) {
      videoPollSessionRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      return;
    }
    setMediaMode(initialMode);
    setActiveSubjectType(subjectType);
    setDraftTitle(itemTitle);
    setDraftDescription(itemDescription);
    setDraftCategory(itemCategory);
    setDraftPrice(itemPrice);
    setSelectedImportId('');
    setGeneratedImage(null);
    setGeneratedVideo(null);
    setSessionAssets([]);
    setImageBusy(false);
    setVideoBusy(false);
    setCopyBusy(false);
    setVideoPlayable(false);
    setVideoPlayError('');
    setVideoElapsedSec(0);
    setFullscreenImg(null);
    setRefinePrompt('');
    setLocalRefPreview(currentImageUrl.trim());
    setUseReference(Boolean(currentImageUrl.trim()));
    setAdvancedOpen(Boolean(currentImageUrl.trim()));
    setErrorMsg('');
  }, [
    isOpen,
    initialMode,
    subjectType,
    itemTitle,
    itemDescription,
    itemCategory,
    itemPrice,
    currentImageUrl,
  ]);

  useEffect(() => {
    return () => {
      videoPollSessionRef.current += 1;
      abortRef.current?.abort();
    };
  }, []);

  if (!isOpen) return null;

  const effectiveTitle = (isStandaloneEditable ? draftTitle : itemTitle).trim();
  const effectiveDescription = (
    isStandaloneEditable ? draftDescription : itemDescription
  ).trim();
  const effectiveCategory = (
    isStandaloneEditable ? draftCategory : itemCategory
  ).trim();
  const effectivePrice = isStandaloneEditable ? draftPrice : itemPrice;
  const maxDescLen =
    activeSubjectType === 'blog_post' || activeSubjectType === 'ad_text'
      ? 2500
      : 800;

  const activeSubjectMeta =
    SUBJECT_TYPE_OPTIONS.find((opt) => opt.id === activeSubjectType) ||
    SUBJECT_TYPE_OPTIONS[0];

  const activeRefSource = useReference ? localRefPreview.trim() : '';
  const showVideoTab = isStandaloneEditable || Boolean(onApplyVideo);

  const handleImportProduct = (productId: string) => {
    setSelectedImportId(productId);
    const chosen = availableProducts.find((p) => p.id === productId);
    if (!chosen) return;
    setDraftTitle(chosen.title);
    setDraftDescription(chosen.description || chosen.title);
    setDraftCategory(chosen.category || '');
    setDraftPrice(chosen.price);
    if (chosen.image) {
      setLocalRefPreview(chosen.image);
      setUseReference(true);
      setAdvancedOpen(true);
    }
    if (activeSubjectType === 'category') {
      setActiveSubjectType('product');
    }
    setErrorMsg('');
  };

  const handleClose = () => {
    videoPollSessionRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setImageBusy(false);
    setVideoBusy(false);
    onClose();
  };

  const recordAsset = (asset: Omit<StudioHistoryAsset, 'id'>) => {
    setSessionAssets((prev) => [
      { ...asset, id: `${asset.kind}-${Date.now()}` },
      ...prev.slice(0, 7),
    ]);
    onMediaCreated?.({
      kind: asset.kind,
      url: asset.url,
      title: asset.title,
      subjectType: asset.subjectType,
    });
  };

  const handleGenerateImage = async () => {
    if (effectiveTitle.length < 2) {
      setErrorMsg(
        'أدخل العنوان أو اسم الصنف أولاً (حرفان على الأقل) ليتمكن الذكاء الاصطناعي من التوليد بدقة.'
      );
      return;
    }
    if (
      (activeSubjectType === 'blog_post' || activeSubjectType === 'ad_text') &&
      effectiveDescription.length < 10
    ) {
      setErrorMsg(
        'أدخل نص المنشور أو المقال أو النص التسويقي (10 أحرف على الأقل) ليتم تحويله إلى صورة إعلانية.'
      );
      return;
    }
    videoPollSessionRef.current += 1;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setImageBusy(true);
    setVideoBusy(false);
    setErrorMsg('');
    setGeneratedImage(null);

    try {
      const refPayload = activeRefSource
        ? await prepareRefImagePayload(activeRefSource)
        : {};
      const data = await mediaStudioAiLib.generateAdImage({
        title: effectiveTitle,
        description: effectiveDescription,
        category: effectiveCategory,
        price:
          typeof effectivePrice === 'number' && effectivePrice > 0
            ? effectivePrice
            : undefined,
        refinePrompt: refinePrompt.trim(),
        stylePreset,
        aspectRatio,
        imageQuality,
        subjectType: activeSubjectType,
        reference: refPayload,
        signal: controller.signal,
      });
      const nextImg = {
        url: data.imageUrl,
        model: data.model,
        usedReferenceImage: data.usedReferenceImage,
        aspectRatio: data.aspectRatio || aspectRatio,
      };
      setGeneratedImage(nextImg);
      recordAsset({
        kind: 'image',
        url: nextImg.url,
        title: effectiveTitle,
        subjectType: activeSubjectType,
        meta: `${nextImg.aspectRatio} · ${imageQuality === 'hd_2k' ? '2K' : 'قياسي'}`,
        model: nextImg.model,
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر توليد الصورة الإعلانية بالذكاء الاصطناعي.'
      );
    } finally {
      if (abortRef.current === controller) {
        setImageBusy(false);
      }
    }
  };

  const handleGenerateVideo = async () => {
    if (!showVideoTab) return;
    if (effectiveTitle.length < 2) {
      setErrorMsg(
        'أدخل العنوان أو اسم الصنف أولاً (حرفان على الأقل) ليتمكن الذكاء الاصطناعي من إنشاء الفيديو.'
      );
      return;
    }
    if (
      (activeSubjectType === 'blog_post' || activeSubjectType === 'ad_text') &&
      effectiveDescription.length < 10
    ) {
      setErrorMsg(
        'أدخل نص المنشور أو المقال أو النص التسويقي (10 أحرف على الأقل) ليتم تحويله إلى فيديو قصير.'
      );
      return;
    }
    const sessionToken = ++videoPollSessionRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setVideoBusy(true);
    setImageBusy(false);
    setErrorMsg('');
    setGeneratedVideo(null);
    setVideoPlayable(false);
    setVideoPlayError('');
    setVideoElapsedSec(0);
    setVideoStatusText(
      `جارٍ إنتاج الفيديو الإعلاني (${videoAspectRatio} · ${videoDuration} · ${videoResolution}) بالذكاء الاصطناعي...`
    );

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (videoPollSessionRef.current === sessionToken) {
        setVideoElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
      }
    }, 1000);

    try {
      const refSource = activeRefSource || generatedImage?.url || '';
      const refPayload = refSource
        ? await prepareRefImagePayload(refSource)
        : {};
      const startData = await mediaStudioAiLib.startAdVideoJob({
        title: effectiveTitle,
        description: effectiveDescription,
        category: effectiveCategory,
        price:
          typeof effectivePrice === 'number' && effectivePrice > 0
            ? effectivePrice
            : undefined,
        refinePrompt: refinePrompt.trim(),
        stylePreset,
        videoAspectRatio,
        videoDuration,
        videoResolution,
        subjectType: activeSubjectType,
        reference: refPayload,
        signal: controller.signal,
      });

      if (startData.status === 'completed' && startData.videoUrl) {
        if (videoPollSessionRef.current !== sessionToken) return;
        const doneVid = {
          videoUrl: startData.videoUrl,
          model: startData.model,
          usedReferenceImage: startData.usedReferenceImage,
          videoAspectRatio,
          videoDuration,
          videoResolution,
        };
        setGeneratedVideo(doneVid);
        recordAsset({
          kind: 'video',
          url: doneVid.videoUrl,
          title: effectiveTitle,
          subjectType: activeSubjectType,
          meta: `${videoAspectRatio} · ${videoDuration} · ${videoResolution}`,
          model: doneVid.model,
        });
        return;
      }

      const jobId = String(startData.jobId || '');
      if (!jobId) {
        throw new Error('لم يُرجع الخادم معرف مهمة التوليد للفيديو.');
      }

      setVideoStatusText(
        'جارٍ معالجة المشهد الإعلاني وتحريك العناصر... قد يستغرق التوليد من بضع ثوانٍ إلى دقيقتين'
      );

      for (let attempt = 0; attempt < 120; attempt += 1) {
        await new Promise<void>((resolve, reject) => {
          const t = window.setTimeout(resolve, 3000);
          controller.signal.addEventListener(
            'abort',
            () => {
              window.clearTimeout(t);
              reject(new DOMException('Aborted', 'AbortError'));
            },
            { once: true }
          );
        });
        if (videoPollSessionRef.current !== sessionToken) return;

        const pollData = await mediaStudioAiLib.pollAdVideoJob(
          jobId,
          controller.signal
        );
        if (pollData.status === 'completed' && pollData.videoUrl) {
          if (videoPollSessionRef.current !== sessionToken) return;
          const doneVid = {
            videoUrl: pollData.videoUrl,
            model: pollData.model,
            usedReferenceImage: startData.usedReferenceImage,
            videoAspectRatio,
            videoDuration,
            videoResolution,
          };
          setGeneratedVideo(doneVid);
          recordAsset({
            kind: 'video',
            url: doneVid.videoUrl,
            title: effectiveTitle,
            subjectType: activeSubjectType,
            meta: `${videoAspectRatio} · ${videoDuration} · ${videoResolution}`,
            model: doneVid.model,
          });
          return;
        }
      }

      throw new Error(
        'انتهت المهلة الزمنية لتوليد الفيديو الإعلاني. يرجى المحاولة مرة أخرى.'
      );
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      if (videoPollSessionRef.current !== sessionToken) return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر توليد الفيديو الإعلاني بالذكاء الاصطناعي.'
      );
    } finally {
      window.clearInterval(timer);
      if (videoPollSessionRef.current === sessionToken) {
        setVideoBusy(false);
      }
    }
  };

  const handlePolishOrSummarizeCopy = async () => {
    if (effectiveTitle.length < 2) {
      setErrorMsg('أدخل العنوان أو اسم الصنف أولاً لصياغة الوصف والسيناريو.');
      return;
    }
    setCopyBusy(true);
    setErrorMsg('');
    try {
      const data = await mediaStudioAiLib.analyzeContentToStoryboard({
        title: effectiveTitle,
        description: effectiveDescription,
        category: effectiveCategory,
        subjectType: activeSubjectType,
      });
      const generatedText = String(
        data.generatedDescription || data.reply || ''
      ).trim();
      const promoText = String(data.promoOfferText || '').trim();

      if (isStandaloneEditable) {
        if (generatedText && !draftDescription.trim()) {
          setDraftDescription(generatedText);
        } else if (generatedText) {
          setRefinePrompt(generatedText.slice(0, 320));
        }
      } else if (onApplyCopy) {
        onApplyCopy({
          description: generatedText || undefined,
          promoHint: promoText || undefined,
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحليل النص بالذكاء الاصطناعي.'
      );
    } finally {
      setCopyBusy(false);
    }
  };

  const handleUploadLocalRef = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 960, 0.82);
      setLocalRefPreview(compressed);
      setUseReference(true);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة المرجعية.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="الاستوديو الإبداعي للفيديو والصور بالذكاء الاصطناعي"
      dir="rtl"
      className="fixed inset-0 z-[75] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white border border-[#E2DFD7] rounded-t-2xl sm:rounded-2xl w-full max-w-4xl max-h-[93dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Studio Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-[#E2DFD7] bg-[#F7F6F2] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0E7C5B] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#121619] truncate">
                الاستوديو الإبداعي لتحويل النصوص والمنتجات إلى فيديو وصور
              </h3>
              <p className="text-[11px] text-[#4B5563] truncate">
                {effectiveTitle || 'حوّل مقالات المدونة أو النصوص الترويجية أو أوصاف المنتجات إلى محتوى إعلاني'}
                {effectiveCategory ? ` · ${effectiveCategory}` : ''}
                {typeof effectivePrice === 'number' && effectivePrice > 0
                  ? ` · ${formatYER(effectivePrice)}`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق استوديو الذكاء الاصطناعي"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#4B5563] hover:bg-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-4 sm:px-6 pt-3 pb-2.5 border-b border-[#E2DFD7] bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F7F6F2] rounded-xl border border-[#E2DFD7]">
            {showVideoTab && (
              <button
                type="button"
                onClick={() => setMediaMode('video')}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  mediaMode === 'video'
                    ? 'bg-[#121619] text-white shadow-xs'
                    : 'text-[#4B5563] hover:text-[#121619]'
                }`}
              >
                <Film className="w-3.5 h-3.5 text-[#D4A459]" />
                <span>إنشاء فيديو قصير (AI Video)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMediaMode('image')}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                mediaMode === 'image'
                  ? 'bg-[#0E7C5B] text-white shadow-xs'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>إنشاء / ترقية صورة إعلانية</span>
            </button>
          </div>

          {(isStandaloneEditable || onApplyCopy) && (
            <button
              type="button"
              disabled={copyBusy || effectiveTitle.length < 2}
              onClick={() => void handlePolishOrSummarizeCopy()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1 bg-[#ECFDF5] border border-[#0E7C5B]/30 text-[#065F46] text-xs font-bold rounded-lg hover:bg-[#D1FAE5] disabled:opacity-50 cursor-pointer"
            >
              {copyBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>
                {copyBusy
                  ? 'جارٍ التحليل والصياغة...'
                  : activeSubjectType === 'blog_post' ||
                      activeSubjectType === 'ad_text'
                    ? 'تحليل المنشور لاقتراح سيناريو بصري'
                    : 'تحسين الوصف الدعائي'}
              </span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-6 overflow-y-auto flex-1 min-h-0 overscroll-contain">
          {/* 1. Content Type & Source Input */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <span className="text-xs font-bold text-[#121619]">
                1. نوع المحتوى ومصدر التحويل الإبداعي
              </span>
              {availableProducts.length > 0 && isStandaloneEditable && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="studio-import-product"
                    className="text-xs font-semibold text-[#4B5563]"
                  >
                    استيراد صنف:
                  </label>
                  <select
                    id="studio-import-product"
                    value={selectedImportId}
                    onChange={(e) => handleImportProduct(e.target.value)}
                    className="min-h-[40px] px-3 text-xs bg-white border border-[#D1CEC5] rounded-xl max-w-[220px]"
                  >
                    <option value="">اختر من أصناف المتجر...</option>
                    {availableProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {SUBJECT_TYPE_OPTIONS.map((opt) => {
                const active = activeSubjectType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setActiveSubjectType(opt.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0E7C5B] text-white border-[#0E7C5B] shadow-xs'
                        : 'bg-[#FAF9F6] text-[#121619] border-[#D1CEC5] hover:border-[#0E7C5B]'
                    }`}
                  >
                    {opt.icon}
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {isStandaloneEditable ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="studio-source-title"
                      className="block text-xs font-bold text-[#121619] mb-1.5"
                    >
                      العنوان الرئيسي للمنشور / الحملة / المنتج
                    </label>
                    <input
                      id="studio-source-title"
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      placeholder={activeSubjectMeta.titlePlaceholder}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="studio-source-category"
                      className="block text-xs font-bold text-[#121619] mb-1.5"
                    >
                      المجال أو القسم (اختياري)
                    </label>
                    <input
                      id="studio-source-category"
                      type="text"
                      value={draftCategory}
                      onChange={(e) => setDraftCategory(e.target.value)}
                      placeholder="مثال: القهوة والعسل"
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="studio-source-body"
                      className="text-xs font-bold text-[#121619]"
                    >
                      {activeSubjectMeta.bodyLabel}
                    </label>
                    <span className="text-[11px] font-mono-num text-[#6B7280]">
                      {draftDescription.length} / {maxDescLen}
                    </span>
                  </div>
                  <textarea
                    id="studio-source-body"
                    rows={4}
                    maxLength={maxDescLen}
                    value={draftDescription}
                    onChange={(e) => setDraftDescription(e.target.value)}
                    placeholder={activeSubjectMeta.bodyPlaceholder}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D1CEC5] rounded-xl leading-relaxed"
                  />
                </div>
              </div>
            ) : (
              <div className="p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl text-xs text-[#4B5563]">
                <div className="font-bold text-[#121619]">{effectiveTitle || 'صنف بدون اسم'}</div>
                {effectiveDescription && (
                  <p className="mt-1 line-clamp-2 leading-relaxed">{effectiveDescription}</p>
                )}
              </div>
            )}
          </div>

          {/* 2. Scene Presets */}
          <div className="pt-5 border-t border-[#E2DFD7] space-y-3">
            <span className="block text-xs font-bold text-[#121619]">
              2. اختر أسلوب التصوير والإضاءة الإعلانية
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {PRODUCT_AI_STYLE_PRESETS.map((preset) => {
                const active = stylePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setStylePreset(preset.id)}
                    className={`p-3 rounded-xl border text-right transition-colors cursor-pointer ${
                      active
                        ? 'border-[#0E7C5B] bg-[#ECFDF5] text-[#065F46]'
                        : 'border-[#E2DFD7] bg-[#FAF9F6] text-[#121619] hover:border-[#0E7C5B]/50'
                    }`}
                  >
                    <div className="text-xs font-bold">{preset.labelAr}</div>
                    <div className="text-[11px] text-[#4B5563] mt-0.5 line-clamp-2">
                      {preset.descriptionAr}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Format Controls (Image vs Video) */}
          <div className="pt-5 border-t border-[#E2DFD7] space-y-4">
            <span className="block text-xs font-bold text-[#121619]">
              3. مواصفات الإخراج ({mediaMode === 'image' ? 'الصورة الإعلانية' : 'الفيديو القصير'})
            </span>

            {mediaMode === 'image' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="studio-img-aspect"
                    className="block text-xs font-semibold text-[#4B5563] mb-1.5"
                  >
                    أبعاد الصورة الإعلانية
                  </label>
                  <select
                    id="studio-img-aspect"
                    value={aspectRatio}
                    onChange={(e) =>
                      setAspectRatio(e.target.value as ProductAiImageAspectRatio)
                    }
                    className="w-full min-h-[44px] px-3.5 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  >
                    {IMAGE_ASPECT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    مستوى الدقة والنموذج
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setImageQuality('standard')}
                      className={`min-h-[44px] px-3 text-xs font-bold rounded-xl border cursor-pointer ${
                        imageQuality === 'standard'
                          ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                          : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                      }`}
                    >
                      قياسي سريع
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageQuality('hd_2k')}
                      className={`min-h-[44px] px-3 text-xs font-bold rounded-xl border cursor-pointer ${
                        imageQuality === 'hd_2k'
                          ? 'bg-[#121619] text-white border-[#121619]'
                          : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                      }`}
                    >
                      فائق الدقة 2K
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <span className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      أبعاد الفيديو الإعلاني
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setVideoAspectRatio('9:16')}
                        className={`min-h-[44px] px-3 text-xs font-bold rounded-xl border cursor-pointer ${
                          videoAspectRatio === '9:16'
                            ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                            : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                        }`}
                      >
                        9:16 ريلز
                      </button>
                      <button
                        type="button"
                        onClick={() => setVideoAspectRatio('16:9')}
                        className={`min-h-[44px] px-3 text-xs font-bold rounded-xl border cursor-pointer ${
                          videoAspectRatio === '16:9'
                            ? 'bg-[#121619] text-white border-[#121619]'
                            : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                        }`}
                      >
                        16:9 عريض
                      </button>
                    </div>
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      جودة التصدير
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setVideoResolution('720p')}
                        className={`min-h-[44px] px-3 text-xs font-bold rounded-xl border cursor-pointer ${
                          videoResolution === '720p'
                            ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                            : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                        }`}
                      >
                        720p HD
                      </button>
                      <button
                        type="button"
                        onClick={() => setVideoResolution('1080p')}
                        className={`min-h-[44px] px-3 text-xs font-bold rounded-xl border cursor-pointer ${
                          videoResolution === '1080p'
                            ? 'bg-[#121619] text-white border-[#121619]'
                            : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                        }`}
                      >
                        1080p FHD
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                    مدة المقطع القصير
                  </span>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        { id: '5s', label: '5 ثوانٍ' },
                        { id: '10s', label: '10 ثوانٍ' },
                        { id: '15s', label: '15 ثانية' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setVideoDuration(opt.id)}
                        className={`min-h-[44px] px-3 text-xs font-bold rounded-xl border cursor-pointer ${
                          videoDuration === opt.id
                            ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                            : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Optional Progressive Disclosure: Reference Image & Extra Director Notes */}
          <div className="pt-4 border-t border-[#E2DFD7] space-y-4">
            <button
              type="button"
              onClick={() => setAdvancedOpen((prev) => !prev)}
              aria-expanded={advancedOpen}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] flex items-center justify-between gap-2 text-xs font-bold text-[#121619] hover:border-[#0E7C5B] cursor-pointer"
            >
              <span>
                خيارات متقدمة: صورة مرجعية وتوجيه إخراجي إضافي (اختياري)
                {localRefPreview && useReference ? ' · مرفقة صورة مرجعية' : ''}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#4B5563] transition-transform ${
                  advancedOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {advancedOpen && (
              <div className="space-y-4 pt-1">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#4B5563]">
                      صورة مرجعية للمنتج أو العلامة
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 bg-white border border-[#0E7C5B] text-[#0E7C5B] text-xs font-bold rounded-xl cursor-pointer hover:bg-[#ECFDF5]">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>من المعرض</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadLocalRef}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setCameraModalOpen(true)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 bg-[#121619] text-white text-xs font-bold rounded-xl hover:bg-[#272D33] cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-[#D4A459]" />
                        <span>التقاط بالكاميرا</span>
                      </button>
                      {localRefPreview && (
                        <button
                          type="button"
                          onClick={() => setUseReference((v) => !v)}
                          className={`min-h-[40px] px-3 py-1.5 text-xs font-bold rounded-xl border cursor-pointer ${
                            useReference
                              ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#065F46]'
                              : 'bg-white border-[#D1CEC5] text-[#6B7280]'
                          }`}
                        >
                          {useReference ? 'مفعّلة كمرجع ✓' : 'تجاهل المرجع'}
                        </button>
                      )}
                    </div>
                  </div>
                  {localRefPreview && useReference && (
                    <div className="flex items-center gap-3 p-2.5 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl">
                      <img
                        src={localRefPreview}
                        alt="صورة مرجعية للمنتج"
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover border border-[#D1CEC5] shrink-0"
                      />
                      <span className="text-xs text-[#4B5563]">
                        سيعتمد النموذج على هذه الصورة في إخراج المشهد وحركة الكاميرا مع الحفاظ على تفاصيل المنتج.
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="studio-refine-notes"
                    className="block text-xs font-semibold text-[#4B5563] mb-1.5"
                  >
                    توجيه إخراجي إضافي للمشهد
                  </label>
                  <input
                    id="studio-refine-notes"
                    type="text"
                    value={refinePrompt}
                    onChange={(e) => setRefinePrompt(e.target.value)}
                    placeholder="مثال: حركة كاميرا بطيئة مع إضاءة صباحية دافئة وبخار قهوة خفيف..."
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-xl"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Primary Generation CTA Row */}
          <div className="pt-2 flex justify-end">
            {mediaMode === 'image' ? (
              <button
                type="button"
                disabled={imageBusy}
                onClick={() => void handleGenerateImage()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-2.5 bg-[#0E7C5B] text-white text-sm font-extrabold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer shadow-sm"
              >
                {imageBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {imageBusy ? 'جارٍ التوليد...' : 'توليد الصورة الإعلانية'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={videoBusy}
                onClick={() => void handleGenerateVideo()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-2.5 bg-[#121619] text-white text-sm font-extrabold rounded-xl hover:bg-[#272D33] disabled:opacity-50 cursor-pointer shadow-sm"
              >
                {videoBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Film className="w-4 h-4 text-[#D4A459]" />
                )}
                <span>
                  {videoBusy ? 'جارٍ الإنتاج...' : 'إنشاء الفيديو القصير'}
                </span>
              </button>
            )}
          </div>

          {/* Loading Feedback */}
          {(imageBusy || videoBusy) && (
            <div className="rounded-2xl border border-[#E2DFD7] bg-[#F7F6F2] p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#0E7C5B]/10 text-[#0E7C5B] flex items-center justify-center mx-auto">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
              <div className="text-sm font-bold text-[#121619]">
                {imageBusy
                  ? 'جارٍ تصميم الصورة الإعلانية بالذكاء الاصطناعي...'
                  : videoStatusText}
              </div>
              {videoBusy && videoElapsedSec > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-[#E2DFD7] text-[11px] font-mono-num text-[#4B5563]">
                  <span>الوقت المنقضي: {videoElapsedSec} ثانية</span>
                </div>
              )}
            </div>
          )}

          {/* Error Banner */}
          {!imageBusy && !videoBusy && errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-2.5 text-red-900 text-xs leading-relaxed"
            >
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-sm">تعذر إتمام التوليد بالذكاء الاصطناعي</div>
                <p>{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Generated Image Preview */}
          {mediaMode === 'image' && !imageBusy && generatedImage && (
            <div className="space-y-3 pt-1">
              <div className="rounded-2xl border border-[#E2DFD7] bg-[#FDFCF9] overflow-hidden shadow-sm max-w-md mx-auto">
                <div className="relative bg-white border-b border-[#E2DFD7] max-h-[340px] flex items-center justify-center overflow-hidden">
                  <img
                    src={generatedImage.url}
                    alt={`صورة إعلانية للموضوع ${effectiveTitle}`}
                    className="w-full max-h-[340px] object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setFullscreenImg(generatedImage.url)}
                    aria-label="معاينة الصورة كاملة"
                    className="absolute bottom-2.5 left-2.5 p-2 rounded-lg bg-black/65 text-white hover:bg-black/85 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#121619] truncate">
                      {effectiveTitle}
                    </div>
                    <div className="text-[11px] text-[#4B5563]">
                      أبعاد {generatedImage.aspectRatio}
                      {generatedImage.usedReferenceImage
                        ? ' · مبنية على صورتك المرجعية'
                        : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={generatedImage.url}
                      download={`${effectiveTitle || 'kanz-ad-image'}.${getDownloadExtension(generatedImage.url, 'png')}`}
                      className="inline-flex items-center gap-1 min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] text-xs font-bold rounded-xl hover:border-[#0E7C5B]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>تنزيل</span>
                    </a>
                    {onApplyImage && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyImage(generatedImage.url);
                          handleClose();
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-[#0E7C5B] text-white text-xs font-extrabold rounded-xl hover:bg-[#0B6449] cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>اعتماد الصورة</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Generated Video Preview */}
          {mediaMode === 'video' && !videoBusy && generatedVideo && (
            <div className="space-y-3 pt-1">
              <div className="rounded-2xl border border-[#E2DFD7] bg-[#FDFCF9] overflow-hidden shadow-sm max-w-md mx-auto">
                <div className="relative bg-black border-b border-[#E2DFD7] flex items-center justify-center max-h-[360px]">
                  <video
                    key={generatedVideo.videoUrl}
                    src={generatedVideo.videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    onLoadedData={() => {
                      setVideoPlayable(true);
                      setVideoPlayError('');
                    }}
                    onCanPlay={() => {
                      setVideoPlayable(true);
                      setVideoPlayError('');
                    }}
                    onError={() => {
                      setVideoPlayable(false);
                      setVideoPlayError(
                        'تعذر تشغيل ملف الفيديو في المتصفح. يمكنك تنزيله أو إعادة التوليد.'
                      );
                    }}
                    className="w-full max-h-[360px] object-contain"
                  />
                </div>
                <div className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[#121619] truncate">
                        {effectiveTitle}
                      </div>
                      <div className="text-[11px] text-[#4B5563]">
                        {generatedVideo.videoAspectRatio} ·{' '}
                        {generatedVideo.videoDuration} ·{' '}
                        {generatedVideo.videoResolution}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={generatedVideo.videoUrl}
                        download={`${effectiveTitle || 'kanz-ad-video'}.mp4`}
                        className="inline-flex items-center gap-1 min-h-[40px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] text-xs font-bold rounded-xl hover:border-[#0E7C5B]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>تنزيل MP4</span>
                      </a>
                      {onApplyVideo && (
                        <button
                          type="button"
                          disabled={!videoPlayable}
                          onClick={() => {
                            onApplyVideo(generatedVideo.videoUrl);
                            handleClose();
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 bg-[#0E7C5B] text-white text-xs font-extrabold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>اعتماد الفيديو</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {videoPlayError ? (
                    <div role="alert" className="text-red-700 font-semibold">
                      {videoPlayError}
                    </div>
                  ) : videoPlayable ? (
                    <div className="text-[#0E7C5B] font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>الفيديو جاهز للتشغيل والتنزيل والمشاركة الإعلانية</span>
                    </div>
                  ) : (
                    <div className="text-[#4B5563] flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>جارٍ فحص تشغيل الفيديو...</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Session Creative Gallery */}
          {sessionAssets.length > 0 && (
            <div className="pt-2 border-t border-[#E2DFD7] space-y-2">
              <div className="text-xs font-bold text-[#121619]">
                مخرجات الجلسة الإبداعية ({sessionAssets.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {sessionAssets.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#121619] truncate">
                        {item.kind === 'video' ? 'فيديو: ' : 'صورة: '}
                        {item.title}
                      </div>
                      <div className="text-[10px] text-[#6B7280]">{item.meta}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (item.kind === 'image') {
                            setMediaMode('image');
                            setGeneratedImage({
                              url: item.url,
                              model: item.model,
                              usedReferenceImage: false,
                              aspectRatio,
                            });
                          } else {
                            setMediaMode('video');
                            setGeneratedVideo({
                              videoUrl: item.url,
                              model: item.model,
                              usedReferenceImage: false,
                              videoAspectRatio,
                              videoDuration,
                              videoResolution,
                            });
                          }
                        }}
                        className="px-2 py-1 bg-white border border-[#D1CEC5] rounded-lg text-[11px] font-bold hover:border-[#0E7C5B] cursor-pointer"
                      >
                        عرض
                      </button>
                      <a
                        href={item.url}
                        download={`${item.title || 'kanz-creative'}.${
                          item.kind === 'video'
                            ? 'mp4'
                            : getDownloadExtension(item.url, 'png')
                        }`}
                        className="p-1.5 bg-white border border-[#D1CEC5] rounded-lg hover:border-[#0E7C5B]"
                        aria-label="تنزيل الملف"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Image Zoom */}
      {fullscreenImg && (
        <div
          dir="rtl"
          onClick={() => setFullscreenImg(null)}
          className="fixed inset-0 z-[90] bg-black/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-2 max-w-3xl max-h-[90dvh] overflow-y-auto space-y-2"
          >
            <img
              src={fullscreenImg}
              alt="معاينة كاملة الدقة"
              className="max-h-[75vh] w-auto mx-auto object-contain rounded-xl"
            />
            <div className="flex items-center justify-between px-2 pb-1 gap-2">
              {onApplyImage ? (
                <button
                  type="button"
                  onClick={() => {
                    onApplyImage(fullscreenImg);
                    setFullscreenImg(null);
                    handleClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0E7C5B] text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>اعتماد هذه الصورة</span>
                </button>
              ) : (
                <a
                  href={fullscreenImg}
                  download={`${effectiveTitle || 'kanz-ad-image'}.png`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0E7C5B] text-white text-xs font-bold rounded-lg"
                >
                  <Download className="w-4 h-4" />
                  <span>تنزيل الصورة</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setFullscreenImg(null)}
                className="px-4 py-2 bg-[#F7F6F2] text-[#121619] text-xs font-semibold rounded-lg cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      <CameraCaptureModal
        isOpen={cameraModalOpen}
        title="تصوير المنتج أو المشهد كمرجع في الذكاء الاصطناعي"
        onClose={() => setCameraModalOpen(false)}
        onCaptured={(dataUrl) => {
          setLocalRefPreview(dataUrl);
          setUseReference(true);
        }}
      />
    </div>
  );
};

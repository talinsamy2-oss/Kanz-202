import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  Eye,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  Loader2,
  Megaphone,
  Package,
  RefreshCw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type { ProductItem } from '../../types/platform';
import {
  PRODUCT_AI_BADGE_PRESETS,
  PRODUCT_AI_MOTION_STYLES,
  PRODUCT_AI_STYLE_PRESETS,
  type ProductAiEnginePreference,
  type ProductAiImageAspectRatio,
  type ProductAiImageQuality,
  type ProductAiMediaSubjectType,
  type ProductAiStylePresetId,
  type ProductAiVideoAspectRatio,
  type ProductAiVideoDuration,
  type ProductAiVideoMotionStyle,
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
  engineUsed?: string;
  aspectRatio?: string;
  persisted?: boolean;
}

const IMAGE_ASPECT_OPTIONS: Array<{
  id: ProductAiImageAspectRatio;
  label: string;
}> = [
  { id: '1:1', label: '1:1 بطاقة متجر / منشور' },
  { id: '4:3', label: '4:3 عرض كلاسيكي' },
  { id: '3:4', label: '3:4 بوستر عمودي' },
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

const ENGINE_OPTIONS: Array<{
  id: ProductAiEnginePreference;
  label: string;
  hint: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'sovereign_local',
    label: 'محلي فوري (مجاني)',
    hint: 'تصميم بوستر PNG وفيديو MP4 فوراً بدون استهلاك رصيد سحابي',
    icon: <Zap className="w-3.5 h-3.5" />,
  },
  {
    id: 'auto',
    label: 'تلقائي ذكي',
    hint: 'يستخدم إعدادات المنصة النشطة (محلي أو خاص أو سحابي)',
    icon: <Sparkles className="w-3.5 h-3.5" />,
  },
  {
    id: 'cloud_gemini',
    label: 'سحابي Gemini / Omni',
    hint: 'توليد فوتوغرافي وفيديو سينمائي (يتطلب مفتاح API مدفوع)',
    icon: <Cloud className="w-3.5 h-3.5" />,
  },
];

const PRESET_TW_CLASSES: Record<
  ProductAiStylePresetId,
  {
    bg: string;
    card: string;
    accentBg: string;
    accentText: string;
    accentSoft: string;
    text: string;
    subtext: string;
    pillText: string;
    badge: string;
    border: string;
    swatch: string;
  }
> = {
  studio_clean: {
    bg: 'bg-gradient-to-br from-[#F8F5EE] to-[#E3DCCD]',
    card: 'bg-white border-[#D6CFC0]',
    accentBg: 'bg-[#0E7C5B]',
    accentText: 'text-[#0E7C5B]',
    accentSoft: 'bg-[#E6F4EE] border-[#0E7C5B]/25',
    text: 'text-[#111827]',
    subtext: 'text-[#4B5563]',
    pillText: 'text-white',
    badge: 'bg-[#111827] text-[#F9FAFB]',
    border: 'border-[#D6CFC0]',
    swatch: 'bg-[#0E7C5B]',
  },
  luxury_gold: {
    bg: 'bg-gradient-to-br from-[#14110E] to-[#2B2216]',
    card: 'bg-[#1E1812] border-[#5E4A2A]',
    accentBg: 'bg-[#D4A853]',
    accentText: 'text-[#D4A853]',
    accentSoft: 'bg-[#33281A] border-[#D4A853]/30',
    text: 'text-[#FCF6E9]',
    subtext: 'text-[#D8C7A6]',
    pillText: 'text-[#1A140E]',
    badge: 'bg-[#D4A853] text-[#1A140E]',
    border: 'border-[#5E4A2A]',
    swatch: 'bg-[#D4A853]',
  },
  yemeni_heritage: {
    bg: 'bg-gradient-to-br from-[#352216] to-[#5A3A24]',
    card: 'bg-[#F7F0E3] border-[#C9AE8A]',
    accentBg: 'bg-[#8B3A2B]',
    accentText: 'text-[#8B3A2B]',
    accentSoft: 'bg-[#EFE2CF] border-[#8B3A2B]/25',
    text: 'text-[#22150D]',
    subtext: 'text-[#5B4534]',
    pillText: 'text-white',
    badge: 'bg-[#8B3A2B] text-[#FFF8F0]',
    border: 'border-[#C9AE8A]',
    swatch: 'bg-[#8B3A2B]',
  },
  natural_lifestyle: {
    bg: 'bg-gradient-to-br from-[#E5F2EA] to-[#C8E1D2]',
    card: 'bg-white border-[#B8D4C4]',
    accentBg: 'bg-[#0B6E4F]',
    accentText: 'text-[#0B6E4F]',
    accentSoft: 'bg-[#E4F3EB] border-[#0B6E4F]/25',
    text: 'text-[#10241A]',
    subtext: 'text-[#3E5B4D]',
    pillText: 'text-white',
    badge: 'bg-[#0B6E4F] text-white',
    border: 'border-[#B8D4C4]',
    swatch: 'bg-[#16A34A]',
  },
  modern_tech: {
    bg: 'bg-gradient-to-br from-[#0B1120] to-[#1B2A44]',
    card: 'bg-[#111B2E] border-[#2A4060]',
    accentBg: 'bg-[#38BDF8]',
    accentText: 'text-[#38BDF8]',
    accentSoft: 'bg-[#162842] border-[#38BDF8]/30',
    text: 'text-[#F8FAFC]',
    subtext: 'text-[#A5B4C7]',
    pillText: 'text-[#08111E]',
    badge: 'bg-[#38BDF8] text-[#08111E]',
    border: 'border-[#2A4060]',
    swatch: 'bg-[#38BDF8]',
  },
  podium_3d: {
    bg: 'bg-gradient-to-br from-[#EFEAFF] to-[#D5C9FC]',
    card: 'bg-white border-[#C4B5FD]',
    accentBg: 'bg-[#5B21B6]',
    accentText: 'text-[#5B21B6]',
    accentSoft: 'bg-[#F1ECFF] border-[#5B21B6]/25',
    text: 'text-[#1E1B4B]',
    subtext: 'text-[#4C1D95]',
    pillText: 'text-white',
    badge: 'bg-[#4C1D95] text-white',
    border: 'border-[#C4B5FD]',
    swatch: 'bg-[#5B21B6]',
  },
};

function aspectRatioBoxClass(ratio: string): string {
  switch (ratio) {
    case '16:9':
      return 'aspect-video max-w-[360px]';
    case '9:16':
      return 'aspect-[9/16] max-w-[210px]';
    case '4:3':
      return 'aspect-[4/3] max-w-[320px]';
    case '3:4':
      return 'aspect-[3/4] max-w-[240px]';
    default:
      return 'aspect-square max-w-[290px]';
  }
}

function getDownloadExtension(url: string, fallback: 'png' | 'mp4'): string {
  const cleanUrl = url.split(/[?#]/)[0];
  const extension = cleanUrl.split('.').pop()?.toLowerCase();
  return extension && /^[a-z0-9]{2,5}$/.test(extension) ? extension : fallback;
}

function engineLabelAr(engineUsed?: string): string {
  if (engineUsed === 'sovereign_local') return 'محلي فوري';
  if (engineUsed === 'private_ai_model') return 'نموذج خاص';
  if (engineUsed === 'gemini_cloud') return 'Gemini سحابي';
  return 'ذكي';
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
  const [enginePreference, setEnginePreference] =
    useState<ProductAiEnginePreference>('auto');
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
  const [motionStyle, setMotionStyle] =
    useState<ProductAiVideoMotionStyle>('zoom_in');
  const [includeAudio, setIncludeAudio] = useState(true);

  const [badgeText, setBadgeText] = useState('');
  const [ctaText, setCtaText] = useState('');
  const [showPrice, setShowPrice] = useState(true);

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
  const [errorCanFallbackLocal, setErrorCanFallbackLocal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [galleryTab, setGalleryTab] = useState<'studio' | 'gallery'>('studio');

  const [generatedImage, setGeneratedImage] = useState<{
    url: string;
    model: string;
    engineUsed?: string;
    usedReferenceImage: boolean;
    aspectRatio: ProductAiImageAspectRatio;
  } | null>(null);
  const [generatedVideo, setGeneratedVideo] = useState<{
    videoUrl: string;
    model: string;
    engineUsed?: string;
    usedReferenceImage: boolean;
    videoAspectRatio: ProductAiVideoAspectRatio;
    videoDuration: ProductAiVideoDuration;
    videoResolution: ProductAiVideoResolution;
  } | null>(null);
  const [studioAssets, setStudioAssets] = useState<StudioHistoryAsset[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [deletingAssetId, setDeletingAssetId] = useState<string | null>(null);

  const [videoPlayable, setVideoPlayable] = useState(false);
  const [videoPlayError, setVideoPlayError] = useState('');
  const [videoStatusText, setVideoStatusText] = useState(
    'جارٍ توليد الفيديو الإعلاني...'
  );
  const [videoElapsedSec, setVideoElapsedSec] = useState(0);
  const [fullscreenImg, setFullscreenImg] = useState<string | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const videoPollSessionRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);

  const loadPersistedAssets = async (signal?: AbortSignal) => {
    setGalleryLoading(true);
    try {
      const items = await mediaStudioAiLib.listStudioAssets(signal);
      if (signal?.aborted) return;
      setStudioAssets(
        items.map((item) => ({
          id: item.id,
          kind: item.kind,
          url: item.url,
          title: item.title,
          subjectType: (item.subjectType || 'product') as ProductAiMediaSubjectType,
          meta: item.meta || item.aspectRatio || '',
          model: item.model,
          engineUsed: item.engineUsed,
          aspectRatio: item.aspectRatio,
          persisted: true,
        }))
      );
    } catch {
      // Silently ignore gallery load errors
    } finally {
      if (!signal?.aborted) {
        setGalleryLoading(false);
      }
    }
  };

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
    setErrorCanFallbackLocal(false);
    setGalleryTab('studio');

    const galleryAbort = new AbortController();
    void loadPersistedAssets(galleryAbort.signal);
    return () => {
      galleryAbort.abort();
    };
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
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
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
  const activeTw = PRESET_TW_CLASSES[stylePreset] || PRESET_TW_CLASSES.studio_clean;
  const previewAspect = mediaMode === 'video' ? videoAspectRatio : aspectRatio;
  const shouldShowPreviewPrice =
    showPrice && typeof effectivePrice === 'number' && effectivePrice > 0;
  const previewPillLabel = shouldShowPreviewPrice
    ? formatYER(effectivePrice!)
    : ctaText.trim() || effectiveCategory || 'متوفر الآن عبر كنز اليمن';
  const previewFooterLabel =
    shouldShowPreviewPrice && ctaText.trim()
      ? ctaText.trim()
      : !shouldShowPreviewPrice && ctaText.trim() && effectiveCategory
        ? effectiveCategory
        : '';

  const handleCopyUrl = async (url: string) => {
    const fullUrl =
      url.startsWith('http') || typeof window === 'undefined'
        ? url
        : `${window.location.origin}${url}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedUrl(url);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      // Clipboard fallback ignored safely
    }
  };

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
    setErrorCanFallbackLocal(false);
  };

  const handleClose = () => {
    videoPollSessionRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setImageBusy(false);
    setVideoBusy(false);
    onClose();
  };

  const recordAsset = (asset: Omit<StudioHistoryAsset, 'id'> & { id?: string }) => {
    const nextItem: StudioHistoryAsset = {
      ...asset,
      id: asset.id || `${asset.kind}-${Date.now()}`,
      persisted: Boolean(asset.id),
    };
    setStudioAssets((prev) => [
      nextItem,
      ...prev.filter((item) => item.url !== nextItem.url).slice(0, 59),
    ]);
    onMediaCreated?.({
      kind: asset.kind,
      url: asset.url,
      title: asset.title,
      subjectType: asset.subjectType,
    });
  };

  const handleDeleteAsset = async (asset: StudioHistoryAsset) => {
    setDeletingAssetId(asset.id);
    try {
      if (asset.persisted) {
        const ok = await mediaStudioAiLib.deleteStudioAsset(asset.id);
        if (!ok) {
          setErrorMsg('تعذر حذف التصميم من الخادم.');
          return;
        }
      }
      setStudioAssets((prev) => prev.filter((item) => item.id !== asset.id));
      if (generatedImage?.url === asset.url) setGeneratedImage(null);
      if (generatedVideo?.videoUrl === asset.url) setGeneratedVideo(null);
    } finally {
      setDeletingAssetId(null);
    }
  };

  const handleGenerateImage = async (overrideEngine?: ProductAiEnginePreference) => {
    if (effectiveTitle.length < 2) {
      setErrorMsg(
        'أدخل العنوان أو اسم الصنف أولاً (حرفان على الأقل) ليتمكن الاستوديو من التوليد بدقة.'
      );
      setErrorCanFallbackLocal(false);
      return;
    }
    if (
      (activeSubjectType === 'blog_post' || activeSubjectType === 'ad_text') &&
      effectiveDescription.length < 10
    ) {
      setErrorMsg(
        'أدخل نص المنشور أو المقال أو النص التسويقي (10 أحرف على الأقل) ليتم تحويله إلى صورة إعلانية.'
      );
      setErrorCanFallbackLocal(false);
      return;
    }
    const chosenEngine = overrideEngine || enginePreference;
    videoPollSessionRef.current += 1;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setImageBusy(true);
    setVideoBusy(false);
    setErrorMsg('');
    setErrorCanFallbackLocal(false);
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
        badgeText: badgeText.trim(),
        ctaText: ctaText.trim(),
        showPrice,
        enginePreference: chosenEngine,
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
        engineUsed: data.engineUsed,
        usedReferenceImage: data.usedReferenceImage,
        aspectRatio: data.aspectRatio || aspectRatio,
      };
      setGeneratedImage(nextImg);
      recordAsset({
        id: data.assetId,
        kind: 'image',
        url: nextImg.url,
        title: effectiveTitle,
        subjectType: activeSubjectType,
        meta: `${nextImg.aspectRatio} · ${engineLabelAr(data.engineUsed)}`,
        model: nextImg.model,
        engineUsed: data.engineUsed,
        aspectRatio: nextImg.aspectRatio,
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر توليد الصورة الإعلانية.'
      );
      setErrorCanFallbackLocal(chosenEngine !== 'sovereign_local');
    } finally {
      if (abortRef.current === controller) {
        setImageBusy(false);
      }
    }
  };

  const handleGenerateVideo = async (
    overrideEngine?: ProductAiEnginePreference,
    explicitRefUrl?: string
  ) => {
    if (!showVideoTab) return;
    if (effectiveTitle.length < 2) {
      setErrorMsg(
        'أدخل العنوان أو اسم الصنف أولاً (حرفان على الأقل) ليتمكن الاستوديو من إنشاء الفيديو.'
      );
      setErrorCanFallbackLocal(false);
      return;
    }
    if (
      (activeSubjectType === 'blog_post' || activeSubjectType === 'ad_text') &&
      effectiveDescription.length < 10
    ) {
      setErrorMsg(
        'أدخل نص المنشور أو المقال أو النص التسويقي (10 أحرف على الأقل) ليتم تحويله إلى فيديو قصير.'
      );
      setErrorCanFallbackLocal(false);
      return;
    }
    const chosenEngine = overrideEngine || enginePreference;
    const sessionToken = ++videoPollSessionRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setVideoBusy(true);
    setImageBusy(false);
    setErrorMsg('');
    setErrorCanFallbackLocal(false);
    setGeneratedVideo(null);
    setVideoPlayable(false);
    setVideoPlayError('');
    setVideoElapsedSec(0);
    setVideoStatusText(
      chosenEngine === 'sovereign_local'
        ? `جارٍ إخراج فيديو MP4 محلياً (${videoAspectRatio} · ${videoDuration} · ${videoResolution})...`
        : `جارٍ إنتاج الفيديو الإعلاني (${videoAspectRatio} · ${videoDuration} · ${videoResolution})...`
    );

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (videoPollSessionRef.current === sessionToken) {
        setVideoElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
      }
    }, 1000);

    try {
      const refSource = explicitRefUrl || activeRefSource || generatedImage?.url || '';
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
        badgeText: badgeText.trim(),
        ctaText: ctaText.trim(),
        showPrice,
        enginePreference: chosenEngine,
        stylePreset,
        videoAspectRatio,
        videoDuration,
        videoResolution,
        motionStyle,
        includeAudio,
        subjectType: activeSubjectType,
        reference: refPayload,
        signal: controller.signal,
      });

      if (startData.status === 'completed' && startData.videoUrl) {
        if (videoPollSessionRef.current !== sessionToken) return;
        const doneVid = {
          videoUrl: startData.videoUrl,
          model: startData.model,
          engineUsed: startData.engineUsed,
          usedReferenceImage: startData.usedReferenceImage,
          videoAspectRatio,
          videoDuration,
          videoResolution,
        };
        setGeneratedVideo(doneVid);
        recordAsset({
          id: startData.assetId,
          kind: 'video',
          url: doneVid.videoUrl,
          title: effectiveTitle,
          subjectType: activeSubjectType,
          meta: `${videoAspectRatio} · ${videoDuration} · ${videoResolution}`,
          model: doneVid.model,
          engineUsed: startData.engineUsed,
          aspectRatio: videoAspectRatio,
        });
        return;
      }

      const jobId = String(startData.jobId || '');
      if (!jobId) {
        throw new Error('لم يُرجع الخادم معرف مهمة التوليد للفيديو.');
      }

      setVideoStatusText(
        'جارٍ معالجة المشهد الإعلاني وتحريك العناصر... قد يستغرق التوليد السحابي من بضع ثوانٍ إلى دقيقتين'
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
            engineUsed: pollData.engineUsed,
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
            engineUsed: pollData.engineUsed,
            aspectRatio: videoAspectRatio,
          });
          void loadPersistedAssets();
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
          : 'تعذر توليد الفيديو الإعلاني.'
      );
      setErrorCanFallbackLocal(chosenEngine !== 'sovereign_local');
    } finally {
      window.clearInterval(timer);
      if (videoPollSessionRef.current === sessionToken) {
        setVideoBusy(false);
      }
    }
  };

  const handleConvertImageToVideo = (imageUrl: string) => {
    setLocalRefPreview(imageUrl);
    setUseReference(true);
    setMediaMode('video');
    setGalleryTab('studio');
    setErrorMsg('');
    setErrorCanFallbackLocal(false);
  };

  const handlePolishOrSummarizeCopy = async () => {
    if (effectiveTitle.length < 2) {
      setErrorMsg('أدخل العنوان أو اسم الصنف أولاً لصياغة الوصف والسيناريو.');
      return;
    }
    setCopyBusy(true);
    setErrorMsg('');
    setErrorCanFallbackLocal(false);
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
        if (promoText && !badgeText.trim()) {
          setBadgeText(promoText.slice(0, 28));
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
      aria-label="الاستوديو الإبداعي للفيديو والصور"
      dir="rtl"
      className="fixed inset-0 z-[75] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white dark:bg-[#11161A] border border-[#E2DFD7] dark:border-slate-700 rounded-t-2xl sm:rounded-2xl w-full max-w-6xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Studio Header */}
        <div className="px-4 sm:px-6 py-3 border-b border-[#E2DFD7] dark:border-slate-700 bg-[#F7F6F2] dark:bg-[#171D22] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0E7C5B] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#121619] dark:text-slate-100 truncate">
                الاستوديو الإبداعي للفيديو والصور
              </h3>
              <p className="text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                {effectiveTitle || 'صمّم بوسترات احترافية وفيديوهات MP4 إعلانية فوراً مع معاينة حية'}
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
            aria-label="إغلاق الاستوديو الإبداعي"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#4B5563] dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode & Workspace Switcher */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-[#E2DFD7] dark:border-slate-700 bg-white dark:bg-[#11161A] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-[#F7F6F2] dark:bg-slate-800/80 rounded-xl border border-[#E2DFD7] dark:border-slate-700">
              {showVideoTab && (
                <button
                  type="button"
                  onClick={() => {
                    setMediaMode('video');
                    setGalleryTab('studio');
                  }}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    galleryTab === 'studio' && mediaMode === 'video'
                      ? 'bg-[#121619] dark:bg-[#D4A459] text-white dark:text-[#121619] shadow-xs'
                      : 'text-[#4B5563] dark:text-slate-300 hover:text-[#121619] dark:hover:text-white'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>فيديو إعلاني</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMediaMode('image');
                  setGalleryTab('studio');
                }}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  galleryTab === 'studio' && mediaMode === 'image'
                    ? 'bg-[#0E7C5B] text-white shadow-xs'
                    : 'text-[#4B5563] dark:text-slate-300 hover:text-[#121619] dark:hover:text-white'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>بوستر / صورة</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGalleryTab('gallery');
                  void loadPersistedAssets();
                }}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  galleryTab === 'gallery'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-[#4B5563] dark:text-slate-300 hover:text-[#121619] dark:hover:text-white'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>المعرض ({studioAssets.length})</span>
              </button>
            </div>
          </div>

          {(isStandaloneEditable || onApplyCopy) && (
            <button
              type="button"
              disabled={copyBusy || effectiveTitle.length < 2}
              onClick={() => void handlePolishOrSummarizeCopy()}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#0E7C5B]/30 dark:border-emerald-700 text-[#065F46] dark:text-emerald-200 text-xs font-bold rounded-lg hover:bg-[#D1FAE5] dark:hover:bg-emerald-900/60 disabled:opacity-50 cursor-pointer"
            >
              {copyBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>
                {copyBusy
                  ? 'جارٍ الصياغة...'
                  : activeSubjectType === 'blog_post' ||
                      activeSubjectType === 'ad_text'
                    ? 'اقتراح سيناريو بصري'
                    : 'تحسين الوصف الدعائي'}
              </span>
            </button>
          )}
        </div>

        {/* Body */}
        {galleryTab === 'gallery' ? (
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0 overscroll-contain space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[#121619] dark:text-slate-100">
                  معرض تصاميمك المحفوظة ({studioAssets.length})
                </h4>
                <p className="text-xs text-[#4B5563] dark:text-slate-400">
                  جميع الصور والفيديوهات التي أنشأتها محفوظة ويمكنك عرضها أو إعادة استخدامها أو تنزيلها في أي وقت.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadPersistedAssets()}
                disabled={galleryLoading}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D1CEC5] dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-[#121619] dark:text-slate-100 hover:border-[#0E7C5B] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${galleryLoading ? 'animate-spin' : ''}`} />
                <span>تحديث</span>
              </button>
            </div>

            {galleryLoading && studioAssets.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#4B5563] dark:text-slate-400 flex flex-col items-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-[#0E7C5B]" />
                <span>جارٍ تحميل معرض الاستوديو...</span>
              </div>
            ) : studioAssets.length === 0 ? (
              <div className="py-12 px-4 rounded-2xl border border-dashed border-[#D1CEC5] dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900/50 text-center space-y-3">
                <FolderOpen className="w-8 h-8 mx-auto text-[#9CA3AF]" />
                <div className="text-sm font-bold text-[#121619] dark:text-slate-100">
                  لا توجد تصاميم محفوظة بعد
                </div>
                <p className="text-xs text-[#4B5563] dark:text-slate-400">
                  ابدأ بإنشاء أول صورة أو فيديو إعلاني ليظهر هنا تلقائياً.
                </p>
                <button
                  type="button"
                  onClick={() => setGalleryTab('studio')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>العودة للاستوديو</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {studioAssets.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[#E2DFD7] dark:border-slate-700 bg-[#FAF9F6] dark:bg-[#171D22] overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-[4/3] bg-black/5 dark:bg-black/40 flex items-center justify-center overflow-hidden">
                      {item.kind === 'image' ? (
                        <img
                          src={item.url}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-[#121619] text-white gap-2">
                          <Film className="w-8 h-8 text-[#D4A459]" />
                          <span className="text-[11px] font-bold">فيديو إعلاني MP4</span>
                        </div>
                      )}
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-bold">
                        {item.kind === 'video' ? 'فيديو' : 'صورة'} · {engineLabelAr(item.engineUsed)}
                      </span>
                    </div>
                    <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="text-xs font-bold text-[#121619] dark:text-slate-100 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5 truncate">
                          {item.meta}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setGalleryTab('studio');
                            if (item.kind === 'image') {
                              setMediaMode('image');
                              setGeneratedImage({
                                url: item.url,
                                model: item.model,
                                engineUsed: item.engineUsed,
                                usedReferenceImage: false,
                                aspectRatio: (item.aspectRatio as ProductAiImageAspectRatio) || aspectRatio,
                              });
                            } else {
                              setMediaMode('video');
                              setGeneratedVideo({
                                videoUrl: item.url,
                                model: item.model,
                                engineUsed: item.engineUsed,
                                usedReferenceImage: false,
                                videoAspectRatio: (item.aspectRatio as ProductAiVideoAspectRatio) || videoAspectRatio,
                                videoDuration,
                                videoResolution,
                              });
                            }
                          }}
                          className="min-h-[34px] px-2.5 bg-white dark:bg-slate-800 border border-[#D1CEC5] dark:border-slate-600 rounded-lg text-[11px] font-bold text-[#121619] dark:text-slate-100 hover:border-[#0E7C5B] cursor-pointer"
                        >
                          عرض
                        </button>
                        {item.kind === 'image' && showVideoTab && (
                          <button
                            type="button"
                            onClick={() => handleConvertImageToVideo(item.url)}
                            className="min-h-[34px] px-2.5 bg-[#121619] dark:bg-amber-500/20 border border-transparent dark:border-amber-500/40 rounded-lg text-[11px] font-bold text-white dark:text-amber-200 cursor-pointer"
                          >
                            لفيديو
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(item.url)}
                          aria-label="نسخ الرابط"
                          className="min-h-[34px] px-2 bg-white dark:bg-slate-800 border border-[#D1CEC5] dark:border-slate-600 rounded-lg text-[#4B5563] dark:text-slate-300 hover:border-[#0E7C5B] cursor-pointer"
                        >
                          {copiedUrl === item.url ? (
                            <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <a
                          href={item.url}
                          download={`${item.title || 'kanz-creative'}.${
                            item.kind === 'video' ? 'mp4' : getDownloadExtension(item.url, 'png')
                          }`}
                          aria-label="تنزيل الملف"
                          className="min-h-[34px] px-2 inline-flex items-center bg-white dark:bg-slate-800 border border-[#D1CEC5] dark:border-slate-600 rounded-lg text-[#4B5563] dark:text-slate-300 hover:border-[#0E7C5B]"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          disabled={deletingAssetId === item.id}
                          onClick={() => void handleDeleteAsset(item)}
                          aria-label="حذف التصميم"
                          className="min-h-[34px] px-2 mr-auto bg-white dark:bg-slate-800 border border-red-200 dark:border-red-900/60 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer disabled:opacity-50"
                        >
                          {deletingAssetId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 sm:p-5 overflow-y-auto flex-1 min-h-0 overscroll-contain">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Right Column (RTL): Configuration Controls */}
              <div className="lg:col-span-7 space-y-5">
                {/* Engine Selection */}
                <div className="space-y-2">
                  <span className="block text-xs font-bold text-[#121619] dark:text-slate-100">
                    محرك التوليد
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {ENGINE_OPTIONS.map((opt) => {
                      const active = enginePreference === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setEnginePreference(opt.id);
                            setErrorCanFallbackLocal(false);
                          }}
                          className={`p-2.5 rounded-xl border text-right transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0E7C5B] bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#065F46] dark:text-emerald-200'
                              : 'border-[#E2DFD7] dark:border-slate-700 bg-[#FAF9F6] dark:bg-[#171D22] text-[#121619] dark:text-slate-200 hover:border-[#0E7C5B]/50'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            {opt.icon}
                            <span className="truncate">{opt.label}</span>
                          </div>
                          <div className="text-[10px] text-[#4B5563] dark:text-slate-400 mt-0.5 line-clamp-2 leading-snug">
                            {opt.hint}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 1. Content Type & Source Input */}
                <div className="pt-4 border-t border-[#E2DFD7] dark:border-slate-700 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#121619] dark:text-slate-100">
                      1. نوع المحتوى والبيانات
                    </span>
                    {availableProducts.length > 0 && isStandaloneEditable && (
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor="studio-import-product"
                          className="text-[11px] font-semibold text-[#4B5563] dark:text-slate-400"
                        >
                          استيراد صنف:
                        </label>
                        <select
                          id="studio-import-product"
                          value={selectedImportId}
                          onChange={(e) => handleImportProduct(e.target.value)}
                          className="min-h-[36px] px-2.5 text-xs bg-white dark:bg-slate-800 dark:text-slate-100 border border-[#D1CEC5] dark:border-slate-600 rounded-xl max-w-[200px]"
                        >
                          <option value="">اختر من الأصناف...</option>
                          {availableProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SUBJECT_TYPE_OPTIONS.map((opt) => {
                      const active = activeSubjectType === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setActiveSubjectType(opt.id)}
                          className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0E7C5B] text-white border-[#0E7C5B] shadow-xs'
                              : 'bg-[#FAF9F6] dark:bg-[#171D22] text-[#121619] dark:text-slate-200 border-[#D1CEC5] dark:border-slate-700 hover:border-[#0E7C5B]'
                          }`}
                        >
                          {opt.icon}
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {isStandaloneEditable ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="studio-source-title"
                            className="block text-[11px] font-bold text-[#121619] dark:text-slate-200 mb-1"
                          >
                            العنوان الرئيسي
                          </label>
                          <input
                            id="studio-source-title"
                            type="text"
                            value={draftTitle}
                            onChange={(e) => setDraftTitle(e.target.value)}
                            placeholder={activeSubjectMeta.titlePlaceholder}
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 border border-[#D1CEC5] dark:border-slate-600 rounded-xl"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="studio-source-price"
                            className="block text-[11px] font-bold text-[#121619] dark:text-slate-200 mb-1"
                          >
                            السعر (ر.ي)
                          </label>
                          <input
                            id="studio-source-price"
                            type="number"
                            min={0}
                            value={draftPrice ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setDraftPrice(raw ? Number(raw) : undefined);
                            }}
                            placeholder="اختياري"
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 border border-[#D1CEC5] dark:border-slate-600 rounded-xl"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="studio-source-category"
                            className="block text-[11px] font-bold text-[#121619] dark:text-slate-200 mb-1"
                          >
                            القسم / المجال (اختياري)
                          </label>
                          <input
                            id="studio-source-category"
                            type="text"
                            value={draftCategory}
                            onChange={(e) => setDraftCategory(e.target.value)}
                            placeholder="مثال: القهوة والعسل"
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 border border-[#D1CEC5] dark:border-slate-600 rounded-xl"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="studio-cta-text"
                            className="block text-[11px] font-bold text-[#121619] dark:text-slate-200 mb-1"
                          >
                            عبارة الدعوة للشراء (CTA)
                          </label>
                          <input
                            id="studio-cta-text"
                            type="text"
                            maxLength={44}
                            value={ctaText}
                            onChange={(e) => setCtaText(e.target.value)}
                            placeholder="مثال: اطلب الآن عبر كنز اليمن"
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 border border-[#D1CEC5] dark:border-slate-600 rounded-xl"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label
                            htmlFor="studio-source-body"
                            className="text-[11px] font-bold text-[#121619] dark:text-slate-200"
                          >
                            {activeSubjectMeta.bodyLabel}
                          </label>
                          <span className="text-[10px] font-mono-num text-[#6B7280] dark:text-slate-400">
                            {draftDescription.length} / {maxDescLen}
                          </span>
                        </div>
                        <textarea
                          id="studio-source-body"
                          rows={3}
                          maxLength={maxDescLen}
                          value={draftDescription}
                          onChange={(e) => setDraftDescription(e.target.value)}
                          placeholder={activeSubjectMeta.bodyPlaceholder}
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 border border-[#D1CEC5] dark:border-slate-600 rounded-xl leading-relaxed"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="p-3 bg-[#FAF9F6] dark:bg-[#171D22] border border-[#E2DFD7] dark:border-slate-700 rounded-xl text-xs text-[#4B5563] dark:text-slate-300">
                        <div className="font-bold text-[#121619] dark:text-slate-100">
                          {effectiveTitle || 'صنف بدون اسم'}
                        </div>
                        {effectiveDescription && (
                          <p className="mt-1 line-clamp-2 leading-relaxed">
                            {effectiveDescription}
                          </p>
                        )}
                      </div>
                      <input
                        type="text"
                        maxLength={44}
                        value={ctaText}
                        onChange={(e) => setCtaText(e.target.value)}
                        placeholder="عبارة أسفل التصميم (اختياري): اطلب الآن عبر كنز اليمن"
                        className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-white dark:bg-slate-800 dark:text-slate-100 border border-[#D1CEC5] dark:border-slate-600 rounded-xl"
                      />
                    </div>
                  )}

                  {/* Promo Badge & Show Price Toggle */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="studio-promo-badge"
                        className="text-[11px] font-bold text-[#121619] dark:text-slate-200"
                      >
                        شارة ترويجية على التصميم (اختياري)
                      </label>
                      {typeof effectivePrice === 'number' && effectivePrice > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowPrice((v) => !v)}
                          aria-pressed={showPrice}
                          className={`inline-flex items-center gap-1.5 min-h-[30px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            showPrice
                              ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#0E7C5B] text-[#065F46] dark:text-emerald-200'
                              : 'bg-white dark:bg-slate-800 border-[#D1CEC5] dark:border-slate-600 text-[#6B7280] dark:text-slate-400'
                          }`}
                        >
                          <span>{showPrice ? 'إظهار السعر ✓' : 'السعر مخفي'}</span>
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        id="studio-promo-badge"
                        type="text"
                        maxLength={32}
                        value={badgeText}
                        onChange={(e) => setBadgeText(e.target.value)}
                        placeholder="مثال: عرض خاص"
                        className="min-h-[36px] px-3 text-xs bg-white dark:bg-slate-800 dark:text-slate-100 border border-[#D1CEC5] dark:border-slate-600 rounded-lg w-36"
                      />
                      {PRODUCT_AI_BADGE_PRESETS.slice(0, 5).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            setBadgeText((prev) => (prev === preset ? '' : preset))
                          }
                          className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            badgeText === preset
                              ? 'bg-[#121619] dark:bg-[#D4A459] text-white dark:text-[#121619] border-transparent'
                              : 'bg-[#FAF9F6] dark:bg-[#171D22] text-[#4B5563] dark:text-slate-300 border-[#E2DFD7] dark:border-slate-700 hover:border-[#0E7C5B]'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 2. Scene Presets */}
                <div className="pt-4 border-t border-[#E2DFD7] dark:border-slate-700 space-y-2.5">
                  <span className="block text-xs font-bold text-[#121619] dark:text-slate-100">
                    2. أسلوب التصميم والإضاءة
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {PRODUCT_AI_STYLE_PRESETS.map((preset) => {
                      const active = stylePreset === preset.id;
                      const tw = PRESET_TW_CLASSES[preset.id];
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setStylePreset(preset.id)}
                          className={`p-2.5 rounded-xl border text-right transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0E7C5B] bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#065F46] dark:text-emerald-200'
                              : 'border-[#E2DFD7] dark:border-slate-700 bg-[#FAF9F6] dark:bg-[#171D22] text-[#121619] dark:text-slate-200 hover:border-[#0E7C5B]/50'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${tw.swatch}`}
                            />
                            <span className="text-xs font-bold truncate">
                              {preset.labelAr}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#4B5563] dark:text-slate-400 mt-0.5 line-clamp-1">
                            {preset.descriptionAr}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Format Controls */}
                <div className="pt-4 border-t border-[#E2DFD7] dark:border-slate-700 space-y-3">
                  <span className="block text-xs font-bold text-[#121619] dark:text-slate-100">
                    3. إعدادات الإخراج ({mediaMode === 'image' ? 'الصورة' : 'الفيديو'})
                  </span>

                  {mediaMode === 'image' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="studio-img-aspect"
                          className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400 mb-1"
                        >
                          الأبعاد
                        </label>
                        <select
                          id="studio-img-aspect"
                          value={aspectRatio}
                          onChange={(e) =>
                            setAspectRatio(e.target.value as ProductAiImageAspectRatio)
                          }
                          className="w-full min-h-[42px] px-3 text-xs bg-white dark:bg-slate-800 dark:text-slate-100 border border-[#D1CEC5] dark:border-slate-600 rounded-xl"
                        >
                          {IMAGE_ASPECT_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <span className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400 mb-1">
                          مستوى الدقة
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setImageQuality('standard')}
                            className={`min-h-[42px] px-2.5 text-xs font-bold rounded-xl border cursor-pointer ${
                              imageQuality === 'standard'
                                ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                                : 'bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 border-[#D1CEC5] dark:border-slate-600'
                            }`}
                          >
                            قياسي سريع
                          </button>
                          <button
                            type="button"
                            onClick={() => setImageQuality('hd_2k')}
                            className={`min-h-[42px] px-2.5 text-xs font-bold rounded-xl border cursor-pointer ${
                              imageQuality === 'hd_2k'
                                ? 'bg-[#121619] dark:bg-[#D4A459] text-white dark:text-[#121619] border-transparent'
                                : 'bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 border-[#D1CEC5] dark:border-slate-600'
                            }`}
                          >
                            فائق 2K
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <span className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400 mb-1">
                            أبعاد الفيديو
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setVideoAspectRatio('9:16')}
                              className={`min-h-[40px] px-2.5 text-xs font-bold rounded-xl border cursor-pointer ${
                                videoAspectRatio === '9:16'
                                  ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                                  : 'bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 border-[#D1CEC5] dark:border-slate-600'
                              }`}
                            >
                              9:16 ريلز
                            </button>
                            <button
                              type="button"
                              onClick={() => setVideoAspectRatio('16:9')}
                              className={`min-h-[40px] px-2.5 text-xs font-bold rounded-xl border cursor-pointer ${
                                videoAspectRatio === '16:9'
                                  ? 'bg-[#121619] dark:bg-[#D4A459] text-white dark:text-[#121619] border-transparent'
                                  : 'bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 border-[#D1CEC5] dark:border-slate-600'
                              }`}
                            >
                              16:9 عريض
                            </button>
                          </div>
                        </div>
                        <div>
                          <span className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400 mb-1">
                            جودة التصدير
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setVideoResolution('720p')}
                              className={`min-h-[40px] px-2.5 text-xs font-bold rounded-xl border cursor-pointer ${
                                videoResolution === '720p'
                                  ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                                  : 'bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 border-[#D1CEC5] dark:border-slate-600'
                              }`}
                            >
                              720p HD
                            </button>
                            <button
                              type="button"
                              onClick={() => setVideoResolution('1080p')}
                              className={`min-h-[40px] px-2.5 text-xs font-bold rounded-xl border cursor-pointer ${
                                videoResolution === '1080p'
                                  ? 'bg-[#121619] dark:bg-[#D4A459] text-white dark:text-[#121619] border-transparent'
                                  : 'bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 border-[#D1CEC5] dark:border-slate-600'
                              }`}
                            >
                              1080p FHD
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                        <div>
                          <span className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400 mb-1">
                            مدة المقطع
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                { id: '5s', label: '5 ث' },
                                { id: '10s', label: '10 ث' },
                                { id: '15s', label: '15 ث' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setVideoDuration(opt.id)}
                                className={`min-h-[40px] px-2 text-xs font-bold rounded-xl border cursor-pointer ${
                                  videoDuration === opt.id
                                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                                    : 'bg-white dark:bg-slate-800 text-[#4B5563] dark:text-slate-300 border-[#D1CEC5] dark:border-slate-600'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIncludeAudio((v) => !v)}
                          aria-pressed={includeAudio}
                          className={`min-h-[40px] px-3 text-xs font-bold rounded-xl border flex items-center justify-center gap-1.5 cursor-pointer ${
                            includeAudio
                              ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#0E7C5B] text-[#065F46] dark:text-emerald-200'
                              : 'bg-white dark:bg-slate-800 border-[#D1CEC5] dark:border-slate-600 text-[#4B5563] dark:text-slate-300'
                          }`}
                        >
                          {includeAudio ? (
                            <Volume2 className="w-4 h-4" />
                          ) : (
                            <VolumeX className="w-4 h-4" />
                          )}
                          <span>
                            {includeAudio ? 'خلفية صوتية هادئة' : 'فيديو صامت'}
                          </span>
                        </button>
                      </div>

                      <div>
                        <span className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400 mb-1">
                          أسلوب حركة الكاميرا
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {PRODUCT_AI_MOTION_STYLES.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setMotionStyle(m.id)}
                              className={`min-h-[38px] px-2 text-[11px] font-bold rounded-xl border cursor-pointer ${
                                motionStyle === m.id
                                  ? 'bg-[#121619] dark:bg-[#D4A459] text-white dark:text-[#121619] border-transparent'
                                  : 'bg-[#FAF9F6] dark:bg-[#171D22] text-[#4B5563] dark:text-slate-300 border-[#E2DFD7] dark:border-slate-700'
                              }`}
                            >
                              {m.labelAr}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. Advanced: Reference Image & Notes */}
                <div className="pt-3 border-t border-[#E2DFD7] dark:border-slate-700 space-y-3">
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((prev) => !prev)}
                    aria-expanded={advancedOpen}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#FAF9F6] dark:bg-[#171D22] border border-[#E2DFD7] dark:border-slate-700 flex items-center justify-between gap-2 text-xs font-bold text-[#121619] dark:text-slate-100 hover:border-[#0E7C5B] cursor-pointer"
                  >
                    <span>
                      صورة مرجعية وتوجيه إخراجي إضافي
                      {localRefPreview && useReference ? ' · مرفقة ✓' : ''}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#4B5563] dark:text-slate-400 transition-transform ${
                        advancedOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {advancedOpen && (
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 bg-white dark:bg-slate-800 border border-[#0E7C5B] text-[#0E7C5B] dark:text-emerald-300 text-xs font-bold rounded-xl cursor-pointer hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/40">
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>رفع صورة</span>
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
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 bg-[#121619] text-white text-xs font-bold rounded-xl hover:bg-[#272D33] cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#D4A459]" />
                          <span>الكاميرا</span>
                        </button>
                        {localRefPreview && (
                          <button
                            type="button"
                            onClick={() => setUseReference((v) => !v)}
                            className={`min-h-[38px] px-3 py-1.5 text-xs font-bold rounded-xl border cursor-pointer ${
                              useReference
                                ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#0E7C5B] text-[#065F46] dark:text-emerald-200'
                                : 'bg-white dark:bg-slate-800 border-[#D1CEC5] dark:border-slate-600 text-[#6B7280]'
                            }`}
                          >
                            {useReference ? 'مفعّلة كمرجع ✓' : 'تجاهل المرجع'}
                          </button>
                        )}
                      </div>
                      {localRefPreview && useReference && (
                        <div className="flex items-center gap-3 p-2 bg-[#FAF9F6] dark:bg-[#171D22] border border-[#E2DFD7] dark:border-slate-700 rounded-xl">
                          <img
                            src={localRefPreview}
                            alt="صورة مرجعية"
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-lg object-cover border border-[#D1CEC5] shrink-0"
                          />
                          <span className="text-[11px] text-[#4B5563] dark:text-slate-300">
                            ستُدمج هذه الصورة داخل التصميم النهائي والفيديو الإعلاني.
                          </span>
                        </div>
                      )}
                      <div>
                        <label
                          htmlFor="studio-refine-notes"
                          className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400 mb-1"
                        >
                          ملاحظات إخراجية إضافية (للنموذج السحابي)
                        </label>
                        <input
                          id="studio-refine-notes"
                          type="text"
                          value={refinePrompt}
                          onChange={(e) => setRefinePrompt(e.target.value)}
                          placeholder="مثال: إضاءة صباحية دافئة وبخار قهوة خفيف..."
                          className="w-full min-h-[40px] px-3 text-xs bg-white dark:bg-slate-800 dark:text-slate-100 border border-[#D1CEC5] dark:border-slate-600 rounded-xl"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Primary Generation Button */}
                <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                  {mediaMode === 'image' ? (
                    <button
                      type="button"
                      disabled={imageBusy}
                      onClick={() => void handleGenerateImage()}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[46px] px-7 py-2.5 bg-[#0E7C5B] text-white text-sm font-extrabold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer shadow-sm"
                    >
                      {imageBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>
                        {imageBusy ? 'جارٍ التصميم...' : 'توليد البوستر / الصورة'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={videoBusy}
                      onClick={() => void handleGenerateVideo()}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[46px] px-7 py-2.5 bg-[#121619] dark:bg-[#D4A459] text-white dark:text-[#121619] text-sm font-extrabold rounded-xl hover:opacity-90 disabled:opacity-50 cursor-pointer shadow-sm"
                    >
                      {videoBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Film className="w-4 h-4" />
                      )}
                      <span>
                        {videoBusy ? 'جارٍ إنتاج الفيديو...' : 'إنشاء الفيديو MP4'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Left Column (RTL): Live Preview + Rendered Output */}
              <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-0">
                {/* Error Alert with 1-Click Local Instant Recovery */}
                {!imageBusy && !videoBusy && errorMsg && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3.5 space-y-2.5 text-red-900 dark:text-red-200 text-xs leading-relaxed"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="font-bold">تعذر إتمام التوليد</div>
                        <p>{errorMsg}</p>
                      </div>
                    </div>
                    {errorCanFallbackLocal && (
                      <button
                        type="button"
                        onClick={() => {
                          setEnginePreference('sovereign_local');
                          if (mediaMode === 'video') {
                            void handleGenerateVideo('sovereign_local');
                          } else {
                            void handleGenerateImage('sovereign_local');
                          }
                        }}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0E7C5B] text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#0B6449] cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>إنشاء التصميم بالمحرك المحلي الفوري (مجاني)</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Busy Indicator */}
                {(imageBusy || videoBusy) && (
                  <div className="rounded-2xl border border-[#E2DFD7] dark:border-slate-700 bg-[#F7F6F2] dark:bg-[#171D22] p-6 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#0E7C5B]/10 text-[#0E7C5B] flex items-center justify-center mx-auto">
                      <Loader2 className="w-6 h-6 animate-spin" />
                    </div>
                    <div className="text-xs font-bold text-[#121619] dark:text-slate-100">
                      {imageBusy
                        ? 'جارٍ تصميم الصورة الإعلانية...'
                        : videoStatusText}
                    </div>
                    {videoBusy && videoElapsedSec > 0 && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white dark:bg-slate-800 border border-[#E2DFD7] dark:border-slate-600 text-[11px] font-mono-num text-[#4B5563] dark:text-slate-300">
                        <span>الوقت المنقضي: {videoElapsedSec} ث</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Generated Image Result */}
                {mediaMode === 'image' && !imageBusy && generatedImage && (
                  <div className="rounded-2xl border border-[#0E7C5B]/40 bg-[#FDFCF9] dark:bg-[#171D22] overflow-hidden shadow-sm">
                    <div className="relative bg-black/5 dark:bg-black/40 border-b border-[#E2DFD7] dark:border-slate-700 max-h-[340px] flex items-center justify-center overflow-hidden">
                      <img
                        src={generatedImage.url}
                        alt={`صورة إعلانية ${effectiveTitle}`}
                        className="w-full max-h-[340px] object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => setFullscreenImg(generatedImage.url)}
                        aria-label="معاينة الصورة كاملة"
                        className="absolute bottom-2.5 left-2.5 p-2 rounded-lg bg-black/70 text-white hover:bg-black cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-bold">
                        {engineLabelAr(generatedImage.engineUsed)} · {generatedImage.aspectRatio}
                      </span>
                    </div>
                    <div className="p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {onApplyImage && (
                          <button
                            type="button"
                            onClick={() => {
                              onApplyImage(generatedImage.url);
                              handleClose();
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 bg-[#0E7C5B] text-white text-xs font-extrabold rounded-xl hover:bg-[#0B6449] cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            <span>اعتماد الصورة</span>
                          </button>
                        )}
                        {showVideoTab && (
                          <button
                            type="button"
                            onClick={() => handleConvertImageToVideo(generatedImage.url)}
                            className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 bg-[#121619] dark:bg-amber-500/20 text-white dark:text-amber-200 text-xs font-bold rounded-xl cursor-pointer"
                          >
                            <Film className="w-3.5 h-3.5" />
                            <span>تحويل لفيديو</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(generatedImage.url)}
                          aria-label="نسخ رابط الصورة"
                          className="inline-flex items-center gap-1 min-h-[38px] px-2.5 bg-white dark:bg-slate-800 border border-[#D1CEC5] dark:border-slate-600 text-[#121619] dark:text-slate-100 text-xs font-bold rounded-xl cursor-pointer"
                        >
                          {copiedUrl === generatedImage.url ? (
                            <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <a
                          href={generatedImage.url}
                          download={`${effectiveTitle || 'kanz-ad-image'}.${getDownloadExtension(generatedImage.url, 'png')}`}
                          className="inline-flex items-center gap-1 min-h-[38px] px-3 bg-white dark:bg-slate-800 border border-[#D1CEC5] dark:border-slate-600 text-[#121619] dark:text-slate-100 text-xs font-bold rounded-xl hover:border-[#0E7C5B]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>تنزيل</span>
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                {/* Generated Video Result */}
                {mediaMode === 'video' && !videoBusy && generatedVideo && (
                  <div className="rounded-2xl border border-[#0E7C5B]/40 bg-[#FDFCF9] dark:bg-[#171D22] overflow-hidden shadow-sm">
                    <div className="relative bg-black border-b border-[#E2DFD7] dark:border-slate-700 flex items-center justify-center max-h-[360px]">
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
                    <div className="p-3 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#4B5563] dark:text-slate-300">
                          {engineLabelAr(generatedVideo.engineUsed)} ·{' '}
                          {generatedVideo.videoAspectRatio} ·{' '}
                          {generatedVideo.videoDuration} ·{' '}
                          {generatedVideo.videoResolution}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {onApplyVideo && (
                          <button
                            type="button"
                            disabled={!videoPlayable}
                            onClick={() => {
                              onApplyVideo(generatedVideo.videoUrl);
                              handleClose();
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 bg-[#0E7C5B] text-white text-xs font-extrabold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            <span>اعتماد الفيديو</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(generatedVideo.videoUrl)}
                          aria-label="نسخ رابط الفيديو"
                          className="inline-flex items-center gap-1 min-h-[38px] px-2.5 bg-white dark:bg-slate-800 border border-[#D1CEC5] dark:border-slate-600 text-[#121619] dark:text-slate-100 text-xs font-bold rounded-xl cursor-pointer"
                        >
                          {copiedUrl === generatedVideo.videoUrl ? (
                            <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <a
                          href={generatedVideo.videoUrl}
                          download={`${effectiveTitle || 'kanz-ad-video'}.mp4`}
                          className="inline-flex items-center gap-1 min-h-[38px] px-3 bg-white dark:bg-slate-800 border border-[#D1CEC5] dark:border-slate-600 text-[#121619] dark:text-slate-100 text-xs font-bold rounded-xl hover:border-[#0E7C5B]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>تنزيل MP4</span>
                        </a>
                      </div>
                      {videoPlayError ? (
                        <div role="alert" className="text-red-700 dark:text-red-400 font-semibold">
                          {videoPlayError}
                        </div>
                      ) : videoPlayable ? (
                        <div className="text-[#0E7C5B] dark:text-emerald-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>جاهز للتشغيل والتنزيل والمشاركة</span>
                        </div>
                      ) : (
                        <div className="text-[#4B5563] dark:text-slate-400 flex items-center gap-1.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>جارٍ التحقق من تشغيل الفيديو...</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Live Interactive Poster Preview Card */}
                {!imageBusy && !videoBusy && (
                  <div className="rounded-2xl border border-[#E2DFD7] dark:border-slate-700 bg-[#F7F6F2] dark:bg-[#171D22] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#121619] dark:text-slate-100">
                        معاينة حية للتصميم ({previewAspect})
                      </span>
                      <span className="text-[#6B7280] dark:text-slate-400">
                        {mediaMode === 'video' ? `${videoDuration} · ${videoResolution}` : 'فوري'}
                      </span>
                    </div>

                    <div
                      className={`mx-auto w-full rounded-xl p-3 shadow-inner flex items-center justify-center ${activeTw.bg} ${aspectRatioBoxClass(previewAspect)}`}
                    >
                      <div
                        className={`w-full h-full rounded-xl border ${activeTw.card} p-3 flex flex-col items-center justify-between text-center relative overflow-hidden`}
                      >
                        {/* Top Accent Bar */}
                        <div className={`w-12 h-1 rounded-full ${activeTw.accentBg}`} />

                        {/* Header */}
                        <div className={`text-[10px] font-bold flex items-center gap-1.5 ${activeTw.accentText}`}>
                          <span>كنز اليمن</span>
                          <span className="w-1 h-1 rounded-full bg-current opacity-70" />
                          <span>ضمان وجودة</span>
                        </div>

                        {/* Promo Badge */}
                        {badgeText.trim() && (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold ${activeTw.badge}`}
                          >
                            {badgeText.trim()}
                          </span>
                        )}

                        {/* Reference Photo or Emblem */}
                        {activeRefSource ? (
                          <div
                            className={`w-full max-w-[140px] flex-1 max-h-[42%] rounded-lg border p-1 flex items-center justify-center overflow-hidden ${activeTw.accentSoft}`}
                          >
                            <img
                              src={activeRefSource}
                              alt="معاينة الصورة"
                              className="w-full h-full object-contain rounded"
                            />
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-2 my-1">
                            <div className={`h-px w-5 opacity-40 ${activeTw.accentBg}`} />
                            <div
                              className={`w-9 h-9 rounded-full border flex items-center justify-center ${activeTw.accentSoft}`}
                            >
                              <div className={`w-2.5 h-2.5 rotate-45 ${activeTw.accentBg}`} />
                            </div>
                            <div className={`h-px w-5 opacity-40 ${activeTw.accentBg}`} />
                          </div>
                        )}

                        {/* Category Chip */}
                        {effectiveCategory && shouldShowPreviewPrice && (
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[8.5px] font-semibold ${activeTw.accentSoft} ${activeTw.accentText}`}
                          >
                            {effectiveCategory}
                          </span>
                        )}

                        {/* Title & Description */}
                        <div className="space-y-0.5 px-1">
                          <div className={`text-xs font-extrabold leading-tight line-clamp-2 ${activeTw.text}`}>
                            {effectiveTitle || 'اسم المنتج أو عنوان العرض'}
                          </div>
                          <div className={`text-[9.5px] leading-snug line-clamp-2 ${activeTw.subtext}`}>
                            {effectiveDescription ||
                              effectiveCategory ||
                              'وصف مختصر يبرز جودة العرض وتفاصيله'}
                          </div>
                        </div>

                        {/* Price / CTA Pill & Footer */}
                        <div className="w-full space-y-1">
                          <div
                            className={`inline-block max-w-full truncate px-4 py-1 rounded-full text-[10px] font-extrabold ${activeTw.accentBg} ${activeTw.pillText}`}
                          >
                            {previewPillLabel}
                          </div>
                          {previewFooterLabel && (
                            <div className={`text-[8.5px] truncate ${activeTw.subtext}`}>
                              {previewFooterLabel}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Quick Access to Gallery */}
                {studioAssets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setGalleryTab('gallery')}
                    className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E2DFD7] dark:border-slate-700 bg-white dark:bg-[#171D22] flex items-center justify-between text-xs font-bold text-[#121619] dark:text-slate-100 hover:border-[#0E7C5B] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <FolderOpen className="w-4 h-4 text-[#0E7C5B]" />
                      <span>معرض التصاميم المحفوظة</span>
                    </span>
                    <span className="text-[11px] font-mono-num text-[#6B7280] dark:text-slate-400">
                      {studioAssets.length} ملف
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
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
            className="bg-white dark:bg-[#171D22] rounded-2xl p-2 max-w-3xl max-h-[90dvh] overflow-y-auto space-y-2"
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
                className="px-4 py-2 bg-[#F7F6F2] dark:bg-slate-800 text-[#121619] dark:text-slate-100 text-xs font-semibold rounded-lg cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      <CameraCaptureModal
        isOpen={cameraModalOpen}
        title="تصوير المنتج أو المشهد كمرجع في الاستوديو"
        onClose={() => setCameraModalOpen(false)}
        onCaptured={(dataUrl) => {
          setLocalRefPreview(dataUrl);
          setUseReference(true);
        }}
      />
    </div>
  );
};

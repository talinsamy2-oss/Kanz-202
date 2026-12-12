import type { BusinessOffer, ProductItem, StoreVendor } from '../types/platform';
import { extractYouTubeEmbedUrl } from './imageHelpers';

export interface WhatsAppCatalogDraft {
  title: string;
  description: string;
  price: number;
  offerPrice?: number;
}

export interface WhatsAppParsedGroupItem {
  id: string;
  title: string;
  description: string;
  price: number;
  offerPrice?: number;
  unitLabel: string;
  barcode?: string;
  itemMode: 'product' | 'product_and_offer';
  adHeadline?: string;
  senderName?: string;
  timestampLabel?: string;
  attachedFilenames: string[];
  imageUrls: string[];
  videoUrls: string[];
  rawBlock: string;
}

export interface WhatsAppExportEntry {
  kind: 'product' | 'offer';
  product: ProductItem;
  offer?: BusinessOffer;
}

const IMAGE_EXT_REGEX = /\.(?:jpe?g|png|webp|gif)(?:[?#].*)?$/i;
const VIDEO_EXT_REGEX = /\.(?:mp4|webm|ogg|mov|m4v|3gp)(?:[?#].*)?$/i;

const UNIT_KEYWORDS = [
  'كيلو',
  'كجم',
  'جرام',
  'جم',
  'كرتون',
  'درزن',
  'علبة',
  'عبوة',
  'قطعة',
  'حبة',
  'طقم',
  'كيس',
  'باكت',
  'لتر',
  'مل',
  'متر',
  'خدمة',
];

function stripBidiMarks(value: string): string {
  return value.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
}

function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

function extractPriceCandidates(line: string): Array<{ value: number; index: number }> {
  const candidates: Array<{ value: number; index: number }> = [];
  const pattern = /(?:^|[^\d])(\d{1,3}(?:[,.٬\s]\d{3})+|\d{3,9})(?!\d)/g;

  for (const match of line.matchAll(pattern)) {
    const rawValue = match[1];
    const value = Number(rawValue.replace(/[,.٬\s]/g, ''));
    if (Number.isSafeInteger(value) && value >= 100) {
      candidates.push({ value, index: match.index + match[0].indexOf(rawValue) });
    }
  }

  return candidates;
}

export function parseWhatsAppCatalogPost(input: string): WhatsAppCatalogDraft {
  const source = stripBidiMarks(input).trim();
  const normalized = normalizeDigits(source);
  const lines = normalized
    .split(/\r?\n/)
    .map((line) => line.replace(/https?:\/\/\S+/gi, '').trim())
    .filter(Boolean);
  const candidates = lines.flatMap((line) =>
    extractPriceCandidates(line).map((candidate) => ({ ...candidate, line }))
  );

  let originalPrice = candidates.find(({ line, index }) =>
    /(?:قبل|سابق|كان|الأصلي|original)/i.test(
      line.slice(Math.max(0, index - 24), index)
    )
  )?.value;
  let offerPrice = candidates.find(({ line, index }) =>
    /(?:بعد|الآن|الان|حاليا|بسعر|السعر|فقط|ريال|ر\.?ي)/i.test(
      line.slice(Math.max(0, index - 24), index)
    )
  )?.value;

  const hasOfferLanguage = /(?:عرض|خصم|تخفيض|بدل|بدلاً)/i.test(normalized);
  if ((!originalPrice || !offerPrice) && hasOfferLanguage && candidates.length > 1) {
    const amounts = candidates.map(({ value }) => value);
    originalPrice = originalPrice || Math.max(...amounts);
    offerPrice = offerPrice || Math.min(...amounts);
  }

  const validOfferPrice =
    originalPrice && offerPrice && offerPrice < originalPrice
      ? offerPrice
      : undefined;
  const price = originalPrice || offerPrice || candidates[0]?.value || 0;
  const titleLine = lines.find((line) => {
    if (!/[A-Za-z\u0600-\u06ff]/.test(line)) return false;
    if (/(?:السعر|قبل|بعد|كان|بسعر|فقط|ريال|ر\.?ي)/i.test(line)) return false;
    if (
      /^(?:عرض|خصم|تخفيض|إعلان|اعلان|حصري|جديد|تصفية|فرصة|محدود|متوفر لدينا|السعر|واتساب|باركود|الباركود)/i.test(
        line
      )
    ) {
      return false;
    }
    return true;
  });

  return {
    title: (titleLine || '').slice(0, 140),
    description: source.slice(0, 3000),
    price,
    offerPrice: validOfferPrice,
  };
}

const IOS_WA_HEADER_RE =
  /^\[(\d{1,4}[\/.-]\d{1,2}[\/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm]|\s*[صم])?)\]\s*([^:]+):\s*(.*)$/;
const ANDROID_WA_HEADER_RE =
  /^(\d{1,4}[\/.-]\d{1,2}[\/.-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm]|\s*[صم])?)\s*[-–]\s*([^:]+):\s*(.*)$/;

const ATTACHMENT_TAG_RE =
  /(?:<(?:\s*(?:attached|المرفق|مرفق)\s*:\s*)([^>]+)>|([^\s<>()]+?\.(?:jpe?g|png|webp|gif|mp4|webm|ogg|mov|m4v|3gp))\s*\(\s*(?:file attached|تم إرفاق الملف|ملف مرفق)\s*\))/gi;

const SYSTEM_LINE_RE =
  /^(?:Messages and calls are end-to-end encrypted|الرسائل والمكالمات محمية|تمت إضافة|أضاف|غادر|أنشأ المجموعة|غير صورة|غيّر موضوع|<Media omitted>|<تم استبعاد الوسائط>|This message was deleted|تم حذف هذه الرسالة)/i;

function extractAttachmentFilenames(text: string): string[] {
  const found: string[] = [];
  const clean = stripBidiMarks(text);
  for (const match of clean.matchAll(ATTACHMENT_TAG_RE)) {
    const rawName = (match[1] || match[2] || '').trim();
    if (!rawName) continue;
    const base = rawName.split('/').pop()?.trim() || rawName;
    if (base && !found.includes(base)) {
      found.push(base);
    }
  }
  return found;
}

function stripAttachmentMarkers(text: string): string {
  return stripBidiMarks(text)
    .replace(ATTACHMENT_TAG_RE, '')
    .replace(/<Media omitted>/gi, '')
    .replace(/<تم استبعاد الوسائط>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractMediaUrlsFromText(text: string): {
  imageUrls: string[];
  videoUrls: string[];
} {
  const imageUrls: string[] = [];
  const videoUrls: string[] = [];
  const matches = stripBidiMarks(text).match(/(?:https?:\/\/|\/api\/media\/)[^\s<>)"']+/gi) || [];

  for (const rawUrl of matches) {
    const url = rawUrl.replace(/[.,!?;:،]+$/, '');
    if (url.startsWith('/api/media/')) {
      if (VIDEO_EXT_REGEX.test(url)) {
        if (!videoUrls.includes(url)) videoUrls.push(url);
      } else if (IMAGE_EXT_REGEX.test(url)) {
        if (!imageUrls.includes(url)) imageUrls.push(url);
      }
      continue;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') continue;
      if (extractYouTubeEmbedUrl(url) || VIDEO_EXT_REGEX.test(parsed.pathname)) {
        if (!videoUrls.includes(url)) videoUrls.push(url);
      } else if (IMAGE_EXT_REGEX.test(parsed.pathname)) {
        if (!imageUrls.includes(url)) imageUrls.push(url);
      }
    } catch {
      // ignore invalid URLs
    }
  }

  return { imageUrls, videoUrls };
}

function extractBarcodeFromText(text: string): string | undefined {
  const normalized = normalizeDigits(text);
  const labeledMatch = normalized.match(
    /(?:باركود|الباركود|رمز\s*الصنف|barcode|sku)\s*[:#-]?\s*([A-Za-z0-9-]{6,20})/i
  );
  if (labeledMatch?.[1]) {
    return labeledMatch[1].trim();
  }
  return undefined;
}

function extractUnitLabel(text: string): string {
  const normalized = normalizeDigits(text);
  const unitRegex = new RegExp(
    `(?:^|[\\s/،.,:])(?:لل?|بال|ال)?(${UNIT_KEYWORDS.join('|')})(?=$|[\\s/،.,:])`,
    'i'
  );
  const match = normalized.match(unitRegex);
  if (match?.[1]) return match[1];
  return 'قطعة';
}

function extractAdHeadline(text: string, offerPrice?: number): string | undefined {
  const lines = stripBidiMarks(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const promoLine = lines.find((line) =>
    /(?:عرض|خصم|تخفيض|إعلان|اعلان|حصري|تصفية|فرصة|محدود)/i.test(line)
  );
  if (promoLine) return promoLine.slice(0, 90);
  if (offerPrice) return 'عرض ترويجي مستورد من واتساب';
  return undefined;
}

interface RawChatEntry {
  senderName?: string;
  timestampLabel?: string;
  body: string;
  attachedFilenames: string[];
}

function splitInputIntoBlocks(input: string): RawChatEntry[] {
  const clean = stripBidiMarks(input).trim();
  if (!clean) return [];

  const lines = clean.split(/\r?\n/);
  const chatEntries: RawChatEntry[] = [];
  let hasChatTimestamps = false;
  let current: RawChatEntry | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const iosMatch = line.match(IOS_WA_HEADER_RE);
    const androidMatch = iosMatch ? null : line.match(ANDROID_WA_HEADER_RE);
    const header = iosMatch || androidMatch;

    if (header) {
      hasChatTimestamps = true;
      if (current) chatEntries.push(current);
      const timestampLabel = header[1].trim();
      const senderName = header[2].replace(/^~\s*/, '').trim();
      const body = header[3] || '';
      current = {
        timestampLabel,
        senderName,
        body,
        attachedFilenames: [],
      };
    } else if (current) {
      current.body = current.body ? `${current.body}\n${line}` : line;
    }
  }
  if (current) chatEntries.push(current);

  if (hasChatTimestamps && chatEntries.length > 0) {
    const filtered = chatEntries
      .map((entry) => ({
        ...entry,
        attachedFilenames: extractAttachmentFilenames(entry.body),
        cleanBody: stripAttachmentMarkers(entry.body),
      }))
      .filter(
        (entry) =>
          (entry.cleanBody || entry.attachedFilenames.length > 0) &&
          !SYSTEM_LINE_RE.test(entry.cleanBody || entry.body.trim())
      );

    // Merge consecutive media-only messages sent by the same sender adjacent to a text message
    const hasMediaKind = (names: string[], kind: 'image' | 'video') =>
      names.some((n) => (kind === 'video' ? VIDEO_EXT_REGEX.test(n) : IMAGE_EXT_REGEX.test(n)));

    const merged: RawChatEntry[] = [];
    for (let i = 0; i < filtered.length; i += 1) {
      const curr = filtered[i];
      const isMediaOnly = !curr.cleanBody && curr.attachedFilenames.length > 0;
      if (isMediaOnly) {
        const prev = merged[merged.length - 1];
        const next = filtered[i + 1];
        const currHasVideo = hasMediaKind(curr.attachedFilenames, 'video');
        const currHasImage = hasMediaKind(curr.attachedFilenames, 'image');
        const prevNeedsVideo =
          Boolean(prev && prev.senderName === curr.senderName && currHasVideo && !hasMediaKind(prev.attachedFilenames, 'video'));
        const prevNeedsImage =
          Boolean(prev && prev.senderName === curr.senderName && currHasImage && !hasMediaKind(prev.attachedFilenames, 'image'));

        if (prev && (prevNeedsVideo || prevNeedsImage) && (!next || next.attachedFilenames.length > 0 || prev.attachedFilenames.length > 0)) {
          prev.attachedFilenames = Array.from(
            new Set([...prev.attachedFilenames, ...curr.attachedFilenames])
          );
          continue;
        }
        if (next && next.senderName === curr.senderName && next.cleanBody) {
          next.attachedFilenames = Array.from(
            new Set([...curr.attachedFilenames, ...next.attachedFilenames])
          );
          continue;
        }
        if (prev && prev.senderName === curr.senderName) {
          prev.attachedFilenames = Array.from(
            new Set([...prev.attachedFilenames, ...curr.attachedFilenames])
          );
          continue;
        }
      }
      merged.push({
        senderName: curr.senderName,
        timestampLabel: curr.timestampLabel,
        body: curr.cleanBody,
        attachedFilenames: curr.attachedFilenames,
      });
    }
    const expanded: RawChatEntry[] = [];
    for (const entry of merged) {
      const subBodies = entry.body
        ? entry.body
            .split(/\n\s*(?:[-=─━*➖]{3,})\s*\n/g)
            .map((b) => b.trim())
            .filter(Boolean)
        : [];
      if (subBodies.length <= 1) {
        expanded.push(entry);
      } else {
        subBodies.forEach((subBody, subIdx) => {
          const subAttachments = extractAttachmentFilenames(subBody);
          expanded.push({
            senderName: entry.senderName,
            timestampLabel: entry.timestampLabel,
            body: stripAttachmentMarkers(subBody),
            attachedFilenames:
              subIdx === 0 && subAttachments.length === 0
                ? entry.attachedFilenames
                : subAttachments,
          });
        });
      }
    }
    return expanded;
  }

  // Fallback: manual divider-separated multi-post paste (---, ===, ***, ➖➖➖)
  const manualBlocks = clean
    .split(/\n\s*(?:[-=─━*➖]{3,})\s*\n/g)
    .map((b) => b.trim())
    .filter(Boolean);

  return manualBlocks.map((block) => ({
    body: stripAttachmentMarkers(block),
    attachedFilenames: extractAttachmentFilenames(block),
  }));
}

export function parseWhatsAppGroupMessages(input: string): WhatsAppParsedGroupItem[] {
  const blocks = splitInputIntoBlocks(input);
  const items: WhatsAppParsedGroupItem[] = [];

  blocks.forEach((block, index) => {
    const body = block.body.trim();
    const hasAttachment = block.attachedFilenames.length > 0;
    const { imageUrls, videoUrls } = extractMediaUrlsFromText(body);
    const hasMediaUrl = imageUrls.length > 0 || videoUrls.length > 0;

    if (!body && !hasAttachment) return;

    const draft = parseWhatsAppCatalogPost(body);
    const hasProductSignal =
      draft.price > 0 ||
      hasAttachment ||
      hasMediaUrl ||
      Boolean(draft.title && body.split(/\r?\n/).length >= 1 && blocks.length === 1);

    if (!hasProductSignal) return;

    const fallbackTitle =
      draft.title ||
      body
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => /[A-Za-z\u0600-\u06ff]/.test(l))
        ?.slice(0, 120) ||
      (block.attachedFilenames[0]
        ? `منتج مرفق (${block.attachedFilenames[0]})`
        : `منتج من واتساب #${index + 1}`);

    const barcode = extractBarcodeFromText(body);
    const unitLabel = extractUnitLabel(body);
    const adHeadline = extractAdHeadline(body, draft.offerPrice);
    const isPromoOffer =
      typeof draft.offerPrice === 'number' &&
      draft.offerPrice > 0 &&
      draft.offerPrice < draft.price;

    items.push({
      id: `wa-item-${index + 1}-${Date.now()}`,
      title: fallbackTitle,
      description: draft.description || fallbackTitle,
      price: draft.price,
      offerPrice: draft.offerPrice,
      unitLabel,
      barcode,
      itemMode: isPromoOffer ? 'product_and_offer' : 'product',
      adHeadline,
      senderName: block.senderName,
      timestampLabel: block.timestampLabel,
      attachedFilenames: block.attachedFilenames,
      imageUrls,
      videoUrls,
      rawBlock: body,
    });
  });

  return items;
}

export interface MediaFileLike {
  name: string;
  type?: string;
}

export function isImageMediaFile(file: MediaFileLike): boolean {
  if (file.type?.startsWith('image/')) return true;
  return IMAGE_EXT_REGEX.test(file.name);
}

export function isVideoMediaFile(file: MediaFileLike): boolean {
  if (file.type?.startsWith('video/')) return true;
  return VIDEO_EXT_REGEX.test(file.name);
}

export interface MatchedMediaResult<TFile extends MediaFileLike> {
  matchedByIndex: Record<
    number,
    {
      imageFile?: TFile;
      videoFile?: TFile;
      extraFiles: TFile[];
    }
  >;
  unmatchedFiles: TFile[];
}

export function matchWhatsAppMediaFiles<TFile extends MediaFileLike>(
  items: WhatsAppParsedGroupItem[],
  files: TFile[]
): MatchedMediaResult<TFile> {
  const matchedByIndex: MatchedMediaResult<TFile>['matchedByIndex'] = {};
  const usedIndexes = new Set<number>();

  const normalizeName = (name: string) =>
    stripBidiMarks(name).split('/').pop()?.trim().toLowerCase() || '';

  items.forEach((item, itemIdx) => {
    const targetNames = new Set(item.attachedFilenames.map(normalizeName));
    if (targetNames.size === 0) return;

    let imageFile: TFile | undefined;
    let videoFile: TFile | undefined;
    const extraFiles: TFile[] = [];

    files.forEach((file, fileIdx) => {
      if (usedIndexes.has(fileIdx)) return;
      const cleanFileName = normalizeName(file.name);
      if (!targetNames.has(cleanFileName)) return;

      usedIndexes.add(fileIdx);
      if (isVideoMediaFile(file) && !videoFile) {
        videoFile = file;
      } else if (isImageMediaFile(file) && !imageFile) {
        imageFile = file;
      } else {
        extraFiles.push(file);
      }
    });

    if (imageFile || videoFile || extraFiles.length > 0) {
      matchedByIndex[itemIdx] = { imageFile, videoFile, extraFiles };
    }
  });

  // If there is only 1 parsed item and it lacks media, automatically pair the first unmatched image/video
  if (items.length === 1) {
    const slot = matchedByIndex[0] || { extraFiles: [] };
    files.forEach((file, fileIdx) => {
      if (usedIndexes.has(fileIdx)) return;
      if (isImageMediaFile(file) && !slot.imageFile) {
        slot.imageFile = file;
        usedIndexes.add(fileIdx);
      } else if (isVideoMediaFile(file) && !slot.videoFile) {
        slot.videoFile = file;
        usedIndexes.add(fileIdx);
      }
    });
    if (slot.imageFile || slot.videoFile || slot.extraFiles.length > 0) {
      matchedByIndex[0] = slot;
    }
  }

  const unmatchedFiles = files.filter((_, idx) => !usedIndexes.has(idx));
  return { matchedByIndex, unmatchedFiles };
}

export function sanitizeWhatsAppGroupUrl(rawUrl: string | undefined | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    const host = parsed.hostname.toLowerCase();
    const isWhatsAppDomain =
      host === 'chat.whatsapp.com' ||
      host === 'wa.me' ||
      host === 'whatsapp.com' ||
      host === 'www.whatsapp.com' ||
      host === 'api.whatsapp.com';
    return isWhatsAppDomain ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function resolveShareableMediaUrl(
  mediaUrl: string | undefined | null,
  originUrl?: string
): string | undefined {
  if (!mediaUrl || typeof mediaUrl !== 'string') return undefined;
  const trimmed = mediaUrl.trim();
  if (!trimmed || trimmed.startsWith('data:')) return undefined;
  if (trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('/')) {
    const cleanOrigin = (originUrl || '').replace(/\/+$/, '');
    return cleanOrigin ? `${cleanOrigin}${trimmed}` : trimmed;
  }
  return undefined;
}

export function buildWhatsAppGroupExportText(params: {
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>;
  entries: WhatsAppExportEntry[];
  originUrl?: string;
  customHeader?: string;
  groupName?: string;
  includeMediaLinks?: boolean;
}): string {
  const {
    store,
    entries,
    originUrl = '',
    customHeader,
    groupName,
    includeMediaLinks = true,
  } = params;

  const cleanOrigin = originUrl.replace(/\/+$/, '');
  const headerLine =
    customHeader?.trim() ||
    `🛍️ *تشكيلة وعروض ${store.name}*${groupName ? ` — (${groupName.trim()})` : ''}`;

  const sections: string[] = [
    headerLine,
    `📍 ${store.governorate} · ${store.district}`,
  ];

  entries.forEach((entry, idx) => {
    const { product, offer, kind } = entry;
    const isOffer = kind === 'offer' && offer && offer.offerPrice < offer.originalPrice;
    const lines: string[] = [];

    if (isOffer && offer) {
      const discountPct = Math.max(
        1,
        Math.round(((offer.originalPrice - offer.offerPrice) / offer.originalPrice) * 100)
      );
      lines.push(
        `🔥 *${offer.title || product.title}* (خصم ${discountPct}%)`
      );
      if (offer.title && offer.title !== product.title) {
        lines.push(`الصنف: ${product.title}`);
      }
      lines.push(
        `السعر الآن: *${offer.offerPrice.toLocaleString('en-US')} ر.ي* (بدلاً من ~${offer.originalPrice.toLocaleString('en-US')} ر.ي~)`
      );
      const remaining = Math.max(0, offer.maxQuantity - offer.soldQuantity);
      lines.push(`الكمية المتبقية بالعرض: ${remaining} ${product.unitLabel || 'قطعة'}`);
    } else {
      lines.push(`${idx + 1}. *${product.title}*`);
      lines.push(
        `السعر: *${product.price.toLocaleString('en-US')} ر.ي* / ${product.unitLabel || 'قطعة'}`
      );
    }

    const desc = (isOffer && offer?.description ? offer.description : product.description || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (desc) {
      lines.push(desc.slice(0, 220));
    }

    if (includeMediaLinks) {
      const shareImg = resolveShareableMediaUrl(product.image, cleanOrigin);
      const shareVid = resolveShareableMediaUrl(product.videoUrl, cleanOrigin);
      if (shareImg) lines.push(`🖼️ صورة المنتج: ${shareImg}`);
      if (shareVid) lines.push(`🎬 فيديو المنتج: ${shareVid}`);
    }

    sections.push(lines.join('\n'));
  });

  if (cleanOrigin) {
    sections.push(
      `🛒 *للطلب المباشر من متجرنا عبر المنصة:*\n${cleanOrigin}/?section=storefront&store=${encodeURIComponent(store.id)}`
    );
  }

  return sections.join('\n\n────────────────\n\n');
}

export function buildWhatsAppGroupShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
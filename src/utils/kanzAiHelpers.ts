import type {
  AiAssistantSettings,
  AiPersonaPreset,
  GeminiPrebuiltVoiceName,
  HarajListing,
  ProductItem,
  RealEstateAd,
  StoreVendor,
  YemeniDialectRegion,
} from '../types/platform';

export type AiAssistantMode =
  | 'semantic_search'
  | 'customer_chat'
  | 'merchant_assist'
  | 'companion_chat'
  | 'voice_chat'
  | 'image_lookup';

export type AiTargetSection =
  | 'storefront'
  | 'transport'
  | 'haraj'
  | 'real_estate'
  | 'tracking'
  | 'driver'
  | 'craftsman'
  | 'merchant'
  | 'business'
  | 'admin';

export interface AiMatchedItem {
  kind: 'product' | 'store' | 'real_estate' | 'haraj';
  id: string;
  title: string;
  subtitle: string;
  price?: number;
  reason: string;
}

export interface AiActionSuggestion {
  type: 'navigate' | 'inspect_order' | 'open_match' | 'apply_merchant_draft';
  label: string;
  section?: AiTargetSection;
  orderId?: string;
}

export interface AiConversationTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AiImageAttachment {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  data: string;
}

export interface AiAssistantPayload {
  reply: string;
  spokenReply?: string;
  matches: AiMatchedItem[];
  suggestedActions?: AiActionSuggestion[];
  followUpChips?: string[];
  suggestedFilters?: {
    governorate?: string;
    maxBudget?: number;
    section?: 'storefront' | 'real_estate' | 'haraj' | 'transport';
  };
  generatedTitle?: string;
  generatedDescription?: string;
  promoOfferText?: string;
  companionMood?: 'HAPPY' | 'THINKING' | 'SPEAKING' | 'ALERT';
}

const VALID_SECTIONS = new Set<AiTargetSection>([
  'storefront',
  'transport',
  'haraj',
  'real_estate',
  'tracking',
  'driver',
  'craftsman',
  'merchant',
  'business',
  'admin',
]);

const VALID_IMAGE_MIMES = new Set<AiImageAttachment['mimeType']>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export function sanitizeAiPromptText(raw: unknown, maxLen = 1200): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/javascript:/gi, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeAiConversationHistory(
  raw: unknown,
  maxTurns = 8
): AiConversationTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns: AiConversationTurn[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as { role?: unknown; text?: unknown };
    const role: 'user' | 'model' =
      obj.role === 'model' || obj.role === 'assistant' ? 'model' : 'user';
    const text = sanitizeAiPromptText(obj.text, 700);
    if (text.length > 0) {
      turns.push({ role, text });
    }
  }
  return turns.slice(-maxTurns);
}

export function validateAiImageAttachment(
  rawMime: unknown,
  rawBase64: unknown
): { valid: true; attachment: AiImageAttachment } | { valid: false; error: string } {
  const mime = typeof rawMime === 'string' ? rawMime.trim().toLowerCase() : '';
  if (!VALID_IMAGE_MIMES.has(mime as AiImageAttachment['mimeType'])) {
    return {
      valid: false,
      error: 'نوع الصورة غير مدعوم — يُسمح فقط بصور JPEG أو PNG أو WebP.',
    };
  }
  if (typeof rawBase64 !== 'string') {
    return { valid: false, error: 'بيانات الصورة غير صالحة.' };
  }
  const stripped = rawBase64
    .replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '')
    .replace(/\s+/g, '');
  if (stripped.length < 32 || !/^[A-Za-z0-9+/=]+$/.test(stripped)) {
    return { valid: false, error: 'تنسيق الصورة المرفقة غير صالح.' };
  }
  const approxBytes = Math.floor((stripped.length * 3) / 4);
  if (approxBytes > 2 * 1024 * 1024) {
    return {
      valid: false,
      error: 'حجم الصورة كبير جداً (الحد الأقصى 2 ميجابايت).',
    };
  }
  return {
    valid: true,
    attachment: {
      mimeType: mime as AiImageAttachment['mimeType'],
      data: stripped,
    },
  };
}

export function buildCatalogSummaryForAi(params: {
  stores: StoreVendor[];
  products: ProductItem[];
  realEstateAds: RealEstateAd[];
  harajListings: HarajListing[];
  maxPerGroup?: number;
}): {
  stores: { id: string; name: string; vendorType: string; category: string; governorate: string; district: string; verified: boolean }[];
  products: { id: string; storeId: string; title: string; price: number; category: string; description: string }[];
  realEstate: { id: string; title: string; category: string; listingType: string; price: number; governorate: string; district: string; description: string }[];
  haraj: { id: string; title: string; category: string; condition: string; price: number; governorate: string; district: string }[];
} {
  const limit = Math.max(5, Math.min(60, params.maxPerGroup ?? 30));
  return {
    stores: params.stores.slice(0, limit).map((s) => ({
      id: s.id,
      name: s.name,
      vendorType: s.vendorType,
      category: s.category,
      governorate: s.governorate,
      district: s.district,
      verified: Boolean(s.verified),
    })),
    products: params.products.slice(0, limit * 2).map((p) => ({
      id: p.id,
      storeId: p.storeId,
      title: p.title,
      price: p.price,
      category: p.category,
      description: (p.description || '').slice(0, 120),
    })),
    realEstate: params.realEstateAds
      .filter((a) => a.status === 'active')
      .slice(0, limit)
      .map((a) => ({
        id: a.id,
        title: a.title,
        category: a.category,
        listingType: a.listingType,
        price: a.price,
        governorate: a.governorate,
        district: a.district,
        description: (a.description || '').slice(0, 120),
      })),
    haraj: params.harajListings
      .filter((h) => h.status === 'active')
      .slice(0, limit)
      .map((h) => ({
        id: h.id,
        title: h.title,
        category: h.category,
        condition: h.condition,
        price: h.price,
        governorate: h.governorate,
        district: h.district,
      })),
  };
}

export function parseAiAssistantJson(rawText: string): AiAssistantPayload {
  const trimmed = String(rawText || '').trim();
  const jsonStart = trimmed.indexOf('{');
  const jsonEnd = trimmed.lastIndexOf('}');
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1)) as Partial<AiAssistantPayload> & {
        answer?: string;
        recommendedItems?: AiMatchedItem[];
        suggestedDescription?: string;
        promoHeadline?: string;
      };
      const rawMatches = Array.isArray(parsed.matches)
        ? parsed.matches
        : Array.isArray(parsed.recommendedItems)
          ? parsed.recommendedItems
          : [];
      const safeMatches: AiMatchedItem[] = rawMatches
        .filter(
          (m): m is AiMatchedItem =>
            Boolean(m && typeof m.id === 'string' && typeof m.title === 'string')
        )
        .slice(0, 8)
        .map((m) => ({
          kind:
            m.kind === 'store' ||
            m.kind === 'real_estate' ||
            m.kind === 'haraj'
              ? m.kind
              : 'product',
          id: sanitizeAiPromptText(m.id, 64),
          title: sanitizeAiPromptText(m.title, 140),
          subtitle: sanitizeAiPromptText(m.subtitle || '', 160),
          price:
            typeof m.price === 'number' && Number.isFinite(m.price)
              ? Math.round(m.price)
              : undefined,
          reason: sanitizeAiPromptText(m.reason || '', 200),
        }));

      const rawActions = Array.isArray(parsed.suggestedActions)
        ? parsed.suggestedActions
        : [];
      const safeActions: AiActionSuggestion[] = rawActions
        .filter(
          (a): a is AiActionSuggestion =>
            Boolean(a && typeof a.label === 'string' && typeof a.type === 'string')
        )
        .slice(0, 4)
        .map((a) => ({
          type:
            a.type === 'inspect_order' ||
            a.type === 'open_match' ||
            a.type === 'apply_merchant_draft'
              ? a.type
              : 'navigate',
          label: sanitizeAiPromptText(a.label, 80),
          section:
            a.section && VALID_SECTIONS.has(a.section) ? a.section : undefined,
          orderId: a.orderId ? sanitizeAiPromptText(a.orderId, 64) : undefined,
        }));

      const safeFollowUps = Array.isArray(parsed.followUpChips)
        ? parsed.followUpChips
            .filter((c): c is string => typeof c === 'string')
            .map((c) => sanitizeAiPromptText(c, 80))
            .filter(Boolean)
            .slice(0, 3)
        : [];

      const replyRaw = parsed.reply || parsed.answer || trimmed;
      const genDescRaw = parsed.generatedDescription || parsed.suggestedDescription;
      const promoRaw = parsed.promoOfferText || parsed.promoHeadline;

      return {
        reply: sanitizeAiPromptText(replyRaw, 1500) || 'تم التحليل بنجاح.',
        matches: safeMatches,
        suggestedActions: safeActions.length > 0 ? safeActions : undefined,
        followUpChips: safeFollowUps.length > 0 ? safeFollowUps : undefined,
        suggestedFilters: parsed.suggestedFilters
          ? {
              governorate: parsed.suggestedFilters.governorate
                ? sanitizeAiPromptText(parsed.suggestedFilters.governorate, 60)
                : undefined,
              maxBudget:
                typeof parsed.suggestedFilters.maxBudget === 'number' &&
                Number.isFinite(parsed.suggestedFilters.maxBudget)
                  ? Math.round(parsed.suggestedFilters.maxBudget)
                  : undefined,
              section: parsed.suggestedFilters.section,
            }
          : undefined,
        generatedTitle: parsed.generatedTitle
          ? sanitizeAiPromptText(parsed.generatedTitle, 140)
          : undefined,
        generatedDescription: genDescRaw
          ? sanitizeAiPromptText(genDescRaw, 800)
          : undefined,
        promoOfferText: promoRaw
          ? sanitizeAiPromptText(promoRaw, 600)
          : undefined,
      };
    } catch {
      // Fallback to plain text reply
    }
  }

  return {
    reply: sanitizeAiPromptText(trimmed, 1500) || 'عذراً، لم يتمكن المساعد من صياغة الرد.',
    matches: [],
  };
}

export const GEMINI_VOICE_OPTIONS: {
  voiceName: GeminiPrebuiltVoiceName;
  labelAr: string;
  toneSummaryAr: string;
  genderHint: 'male' | 'female';
}[] = [
  {
    voiceName: 'Charon',
    labelAr: 'شارون · وقور دافئ',
    toneSummaryAr: 'صوت رجولي عميق وهادئ مثالي للاستشارات التجارية والضيافة',
    genderHint: 'male',
  },
  {
    voiceName: 'Puck',
    labelAr: 'باك · شبابي نشيط',
    toneSummaryAr: 'صوت رجولي حيوي وسريع الإيقاع مناسب للتوصيل والبحث السريع',
    genderHint: 'male',
  },
  {
    voiceName: 'Fenrir',
    labelAr: 'فنرير · متزن حازم',
    toneSummaryAr: 'صوت رجولي واثق ومباشر مثالي للمتابعة المالية والمخزون',
    genderHint: 'male',
  },
  {
    voiceName: 'Kore',
    labelAr: 'كوري · مشرقة ودودة',
    toneSummaryAr: 'صوت نسائي واضح ودافئ مناسب لخدمة العملاء والعقارات',
    genderHint: 'female',
  },
  {
    voiceName: 'Zephyr',
    labelAr: 'زفير · ناعمة رشيقة',
    toneSummaryAr: 'صوت نسائي متأنٍ ولطيف مناسب للشرح وصياغة الأوصاف',
    genderHint: 'female',
  },
];

export const YEMENI_DIALECT_LABELS: Record<
  YemeniDialectRegion,
  { labelAr: string; regionHint: string; speechStyleHint: string; promptRule: string }
> = {
  sanaani: {
    labelAr: 'اللهجة الصنعانية',
    regionHint: 'صنعاء وأمانة العاصمة',
    speechStyleHint:
      'Speak Arabic naturally in an authentic warm Yemeni Sanaani accent (لهجة صنعانية أصيلة), clear pronunciation, friendly hospitable pacing.',
    promptRule:
      'تحدث باللغة العربية بلهجة صنعانية أصيلة مفهومة للجميع وبأسلوب ضيافة يمني دافئ (استخدم عبارات مثل: حياك الله، أبشر بعزك، ما يقصر، الله يبارك لك، خيرات الله).',
  },
  adeni: {
    labelAr: 'اللهجة العدنية',
    regionHint: 'عدن والساحل الجنوبي',
    speechStyleHint:
      'Speak Arabic naturally in a smooth, warm Yemeni Adeni accent (لهجة عدنية لطيفة وعصرية), cheerful and welcoming tone.',
    promptRule:
      'تحدث باللغة العربية بلهجة عدنية لطيفة وسلسة ومفهومة للجميع (استخدم عبارات مثل: يا هلا ومرحبا فيك، عال العال، زين ما اخترت، من عيوني، الله يوفقك).',
  },
  taizi: {
    labelAr: 'اللهجة التعزية',
    regionHint: 'تعز والمرتفعات الوسطى',
    speechStyleHint:
      'Speak Arabic clearly with a friendly Yemeni Taizi accent (لهجة تعزية مهذبة وواضحة), articulate and helpful pacing.',
    promptRule:
      'تحدث باللغة العربية بلهجة تعزية مهذبة وواضحة ومفهومة للجميع (استخدم عبارات مثل: حيا ومرحبا، تسلم يا طيب، على الراس والعين، حاضرين لخدمتك).',
  },
  hadhrami: {
    labelAr: 'اللهجة الحضرمية',
    regionHint: 'حضرموت والمهرة وشبوة',
    speechStyleHint:
      'Speak Arabic calmly in a dignified Yemeni Hadhrami merchant accent (لهجة حضرمية وقورة وموثوقة), measured trustworthy cadence.',
    promptRule:
      'تحدث باللغة العربية بلهجة حضرمية أصيلة متزنة ومفهومة للجميع (استخدم عبارات مثل: حياكم الله يا الحبيب، بارك الله في رزقكم، توكل على الله، ما شي باس).',
  },
  yemeni_balanced: {
    labelAr: 'لهجة يمنية جامعة',
    regionHint: 'عموم محافظات اليمن (22 محافظة)',
    speechStyleHint:
      'Speak Arabic in a clear modern Yemeni accent understandable across all Yemeni governorates, warm and energetic.',
    promptRule:
      'تحدث باللغة العربية بلهجة يمنية بيضاء جامعة واضحة لكل أبناء اليمن وبروح أخوية عملية.',
  },
};

export const DEFAULT_AI_PERSONAS: AiPersonaPreset[] = [
  {
    id: 'yemeni-sanaani-hakim',
    name: 'عمّي صالح الصنعاني',
    roleTitle: 'شيخ السوق ومرشد كنز اليمن',
    dialect: 'sanaani',
    voiceName: 'Charon',
    gender: 'male',
    pitch: 0.76,
    ttsStylePrompt:
      'Warm, trustworthy elder Yemeni merchant from Sanaa speaking Arabic with an authentic gentle Sanaani accent, hospitable, reassuring, and crisp.',
    systemPromptAddon:
      'شخصيتك شيخ سوق يمني حكيم وسمح من صنعاء؛ رحب بالمستخدم بحرارة وقدم له النصيحة الصادقة بأرقام دقيقة بالريال اليمني.',
    greetingText:
      'حياك الله يا غالي في كنز اليمن! أبشر بعزك، قل لي أيش تدور أو ارفع صورة السلعة وعيوني لك.',
    speechRate: 0.96,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-adeni-noor',
    name: 'نور العدنية',
    roleTitle: 'مستشارة التسوق والعقارات',
    dialect: 'adeni',
    voiceName: 'Kore',
    gender: 'female',
    pitch: 1.14,
    ttsStylePrompt:
      'Bright, friendly Yemeni female advisor from Aden speaking Arabic in a gentle, natural Adeni accent, clear, warm, and welcoming.',
    systemPromptAddon:
      'شخصيتك مستشارة ذكية من عدن تتحدث بذوق ولطف عدني، تساعد في مقارنة العروض والعقارات والمتاجر الموثوقة بوضوح.',
    greetingText:
      'يا هلا ومرحبا فيك بكنز اليمن! معك نور، قل لي ميزانيتك أو طلبك وبأرتب لك أفضل الخيارات عال العال.',
    speechRate: 1.02,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-hadhrami-amin',
    name: 'الأمين الحضرمي',
    roleTitle: 'خبير الأمانات والمالية والمخزون',
    dialect: 'hadhrami',
    voiceName: 'Fenrir',
    gender: 'male',
    pitch: 0.82,
    ttsStylePrompt:
      'Calm, authoritative Yemeni Hadhrami trade advisor speaking Arabic in a measured Hadhrami accent, clear, steady, and honest.',
    systemPromptAddon:
      'شخصيتك خبير تجارة وأمانات حضرمي دقيق في الحسابات والضمان المالي والمخزون والتوصيل بين المحافظات.',
    greetingText:
      'حياكم الله في كنز اليمن وبارك الله في رزقكم. أنا الأمين، تحت أمركم في مراجعة الطلبات والمبيعات والضمان المالي.',
    speechRate: 0.95,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-taizi-sara',
    name: 'سارة التعزية',
    roleTitle: 'منسقة المتاجر والحرفيين',
    dialect: 'taizi',
    voiceName: 'Zephyr',
    gender: 'female',
    pitch: 1.10,
    ttsStylePrompt:
      'Articulate, warm Yemeni woman from Taiz speaking Arabic with a polite, clear Taizi accent and upbeat helpful tone.',
    systemPromptAddon:
      'شخصيتك منسقة ذكية من تعز تهتم بالتفاصيل وجودة الخدمات الحرفية وصياغة الأوصاف التسويقية الجذابة للتجار.',
    greetingText:
      'حيا ومرحبا بكم في كنز اليمن! أنا سارة، جاهزة أساعدكم في اختيار أفضل الحرفيين أو كتابة عروضكم التسويقية.',
    speechRate: 1.02,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-shabab-tariq',
    name: 'طارق التوصيل الذكي',
    roleTitle: 'مساعد الكباتن والطلبات السريعة',
    dialect: 'yemeni_balanced',
    voiceName: 'Puck',
    gender: 'male',
    pitch: 0.92,
    ttsStylePrompt:
      'Energetic, friendly young Yemeni coordinator speaking Arabic in a clear modern Yemeni accent, brisk and encouraging.',
    systemPromptAddon:
      'شخصيتك منسق توصيل ذكي نشيط يتابع الشحنات والسقف الائتماني للكباتن ورموز التحقق بسرعة واختصار.',
    greetingText:
      'أهلاً بك يا بطل في كنز اليمن! معك طارق، جاهز نتابع الشحنات والمسارات والسقف النقدي أولاً بأول.',
    speechRate: 1.06,
    isBuiltIn: true,
  },
];

export const DEFAULT_AI_ASSISTANT_SETTINGS: AiAssistantSettings = {
  enabled: true,
  activePersonaId: 'yemeni-sanaani-hakim',
  voiceName: 'Charon',
  dialect: 'sanaani',
  autoSpeakReplies: true,
  useServerGeminiTts: true,
  ttsModel: 'gemini-3.8-flash-tts',
  customGreeting: DEFAULT_AI_PERSONAS[0].greetingText,
  personas: DEFAULT_AI_PERSONAS.map((p) => ({ ...p })),
  speechEngine: 'auto_hybrid',
  defaultPitch: 0.85,
  defaultRate: 1.0,
};

const VALID_VOICES = new Set<GeminiPrebuiltVoiceName>([
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Zephyr',
]);

const VALID_DIALECTS = new Set<YemeniDialectRegion>([
  'sanaani',
  'adeni',
  'taizi',
  'hadhrami',
  'yemeni_balanced',
]);

export function sanitizeAiPersonaPreset(
  raw: unknown,
  fallbackIndex = 0
): AiPersonaPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<AiPersonaPreset>;
  const name = sanitizeAiPromptText(obj.name, 60);
  if (!name) return null;
  const id =
    sanitizeAiPromptText(obj.id, 64).replace(/[^a-zA-Z0-9_-]/g, '') ||
    `custom-persona-${fallbackIndex + 1}`;
  const dialect: YemeniDialectRegion =
    obj.dialect && VALID_DIALECTS.has(obj.dialect)
      ? obj.dialect
      : 'yemeni_balanced';
  const voiceName: GeminiPrebuiltVoiceName =
    obj.voiceName && VALID_VOICES.has(obj.voiceName) ? obj.voiceName : 'Charon';
  const gender: 'male' | 'female' =
    obj.gender === 'female' || obj.gender === 'male'
      ? obj.gender
      : voiceName === 'Kore' || voiceName === 'Zephyr'
        ? 'female'
        : 'male';
  const pitch =
    typeof obj.pitch === 'number' && Number.isFinite(obj.pitch)
      ? Math.min(1.4, Math.max(0.6, Number(obj.pitch.toFixed(2))))
      : gender === 'female'
        ? 1.14
        : 0.78;
  const roleTitle =
    sanitizeAiPromptText(obj.roleTitle, 80) || 'مرشد ذكي في كنز اليمن';
  const ttsStylePrompt =
    sanitizeAiPromptText(obj.ttsStylePrompt, 260) ||
    YEMENI_DIALECT_LABELS[dialect].speechStyleHint;
  const systemPromptAddon =
    sanitizeAiPromptText(obj.systemPromptAddon, 320) ||
    YEMENI_DIALECT_LABELS[dialect].promptRule;
  const greetingText =
    sanitizeAiPromptText(obj.greetingText, 240) ||
    'حياك الله في كنز اليمن! كيف أقدر أساعدك اليوم؟';
  const speechRate =
    typeof obj.speechRate === 'number' && Number.isFinite(obj.speechRate)
      ? Math.min(1.35, Math.max(0.7, Number(obj.speechRate.toFixed(2))))
      : 1.0;

  return {
    id,
    name,
    roleTitle,
    dialect,
    voiceName,
    gender,
    pitch,
    ttsStylePrompt,
    systemPromptAddon,
    greetingText,
    speechRate,
    isBuiltIn: Boolean(obj.isBuiltIn),
  };
}

export function mergeAiAssistantSettings(
  raw?: Partial<AiAssistantSettings> | null
): AiAssistantSettings {
  const base = DEFAULT_AI_ASSISTANT_SETTINGS;
  const incomingPersonas = Array.isArray(raw?.personas)
    ? raw.personas
        .map((p, idx) => sanitizeAiPersonaPreset(p, idx))
        .filter((p): p is AiPersonaPreset => Boolean(p))
        .slice(0, 16)
    : [];
  const personas =
    incomingPersonas.length > 0
      ? incomingPersonas
      : base.personas.map((p) => ({ ...p }));

  const requestedPersonaId =
    typeof raw?.activePersonaId === 'string'
      ? sanitizeAiPromptText(raw.activePersonaId, 64)
      : '';
  const activePersona =
    personas.find((p) => p.id === requestedPersonaId) || personas[0];

  const voiceName: GeminiPrebuiltVoiceName =
    raw?.voiceName && VALID_VOICES.has(raw.voiceName)
      ? raw.voiceName
      : activePersona.voiceName;
  const dialect: YemeniDialectRegion =
    raw?.dialect && VALID_DIALECTS.has(raw.dialect)
      ? raw.dialect
      : activePersona.dialect;

  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : base.enabled,
    activePersonaId: activePersona.id,
    voiceName,
    dialect,
    autoSpeakReplies:
      typeof raw?.autoSpeakReplies === 'boolean'
        ? raw.autoSpeakReplies
        : base.autoSpeakReplies,
    useServerGeminiTts:
      typeof raw?.useServerGeminiTts === 'boolean'
        ? raw.useServerGeminiTts
        : base.useServerGeminiTts,
    ttsModel:
      raw?.ttsModel === 'gemini-3.8-flash-lite-tts'
        ? 'gemini-3.8-flash-lite-tts'
        : 'gemini-3.8-flash-tts',
    customGreeting:
      sanitizeAiPromptText(raw?.customGreeting, 240) ||
      activePersona.greetingText,
    personas,
    speechEngine:
      raw?.speechEngine === 'native_neural' || raw?.speechEngine === 'dsp_acoustic'
        ? raw.speechEngine
        : 'auto_hybrid',
    defaultPitch:
      typeof raw?.defaultPitch === 'number' && Number.isFinite(raw.defaultPitch)
        ? Math.min(1.4, Math.max(0.6, Number(raw.defaultPitch.toFixed(2))))
        : activePersona.pitch ?? 0.85,
    defaultRate:
      typeof raw?.defaultRate === 'number' && Number.isFinite(raw.defaultRate)
        ? Math.min(1.35, Math.max(0.7, Number(raw.defaultRate.toFixed(2))))
        : activePersona.speechRate ?? 1.0,
  };
}

export function sanitizeAiAssistantSettingsInput(
  incoming: Partial<AiAssistantSettings> | undefined,
  existing?: AiAssistantSettings
): AiAssistantSettings {
  const baseline = mergeAiAssistantSettings(existing);
  if (!incoming || typeof incoming !== 'object') return baseline;
  return mergeAiAssistantSettings({
    ...baseline,
    ...incoming,
    personas: Array.isArray(incoming.personas)
      ? incoming.personas
      : baseline.personas,
  });
}

export function resolveActiveAiPersona(
  settings?: AiAssistantSettings | null,
  overridePersonaId?: string
): {
  settings: AiAssistantSettings;
  persona: AiPersonaPreset;
  voiceName: GeminiPrebuiltVoiceName;
  dialect: YemeniDialectRegion;
} {
  const merged = mergeAiAssistantSettings(settings);
  const byOverride = overridePersonaId
    ? merged.personas.find((p) => p.id === overridePersonaId)
    : undefined;
  const persona =
    byOverride ||
    merged.personas.find((p) => p.id === merged.activePersonaId) ||
    merged.personas[0];

  return {
    settings: merged,
    persona,
    voiceName: byOverride ? byOverride.voiceName : merged.voiceName,
    dialect: byOverride ? byOverride.dialect : merged.dialect,
  };
}

export function buildTtsStyleDirective(params: {
  dialect: YemeniDialectRegion;
  personaStylePrompt?: string;
}): string {
  const dialectRule = YEMENI_DIALECT_LABELS[params.dialect];
  const customStyle = sanitizeAiPromptText(params.personaStylePrompt, 260);
  if (customStyle) {
    return `${dialectRule.speechStyleHint} Persona style: ${customStyle}`;
  }
  return dialectRule.speechStyleHint;
}

export function splitArabicTextForTts(
  rawText: unknown,
  maxChunkChars = 180
): string[] {
  const clean = sanitizeAiPromptText(rawText, 650)
    .replace(/[«»""]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length < 2) return [];
  const cap = Math.max(60, Math.min(200, maxChunkChars));
  if (clean.length <= cap) return [clean];

  const clauses = clean
    .split(/(?<=[.!؟،:\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushWordSplit = (segment: string) => {
    const words = segment.split(/\s+/).filter(Boolean);
    let buf = '';
    for (const w of words) {
      if (w.length > cap) {
        if (buf) {
          chunks.push(buf);
          buf = '';
        }
        for (let i = 0; i < w.length && chunks.length < 4; i += cap) {
          chunks.push(w.slice(i, i + cap));
        }
        continue;
      }
      const next = buf ? `${buf} ${w}` : w;
      if (next.length > cap) {
        if (buf) chunks.push(buf);
        buf = w;
      } else {
        buf = next;
      }
    }
    if (buf) chunks.push(buf);
  };

  for (const clause of clauses) {
    if (clause.length > cap) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushWordSplit(clause);
      continue;
    }
    const candidate = current ? `${current} ${clause}` : clause;
    if (candidate.length > cap) {
      if (current) chunks.push(current);
      current = clause;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);

  return chunks.slice(0, 4);
}

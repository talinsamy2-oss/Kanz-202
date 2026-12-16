export type ListingDomain = 'products' | 'stores' | 'real_estate' | 'haraj';

export interface MarketplaceListing {
  id: string;
  domain: ListingDomain;
  title: string;
  cityOrRegion: string;
  price?: number;
  currency?: string;
  priceNote?: string;
  category: string;
  attributes: Record<string, string | number | boolean>;
  summary: string;
  actionLabel: string;
}

export interface ActiveDialogState {
  isLiveSession: boolean;
  currentDomain: ListingDomain | null;
  lastFilters: {
    city?: string;
    maxPrice?: number;
    keyword?: string;
  };
  lastShownIds: string[];
  awaitingStep: 'choose_domain' | 'refine_search' | 'inspect_item' | null;
}

export interface AssistantTurnOutput {
  spokenAndDisplayedText: string;
  nextPromptQuestion: string;
  listings: MarketplaceListing[];
  quickActions: string[];
  state: ActiveDialogState;
}

export const SAMPLE_LISTINGS: MarketplaceListing[] = [
  {
    id: 'prd-mocha-haraz',
    domain: 'products',
    title: 'بن حرازي فاخر — عبوة 1 كجم',
    cityOrRegion: 'صنعاء / حراز',
    price: 14000,
    currency: 'YER',
    priceNote: 'سعر التجزئة',
    category: 'البن والمنتجات الغذائية',
    attributes: { roast: 'متوسط', origin: 'مرتفعات حراز', organic: true },
    summary: 'بن يمني محمص بعناية من مرتفعات حراز بنكهة متوازنة وقوام غني.',
    actionLabel: 'تفاصيل المنتج والطلب',
  },
  {
    id: 'str-sanaa-craft-hub',
    domain: 'stores',
    title: 'متجر إرث اليمن للحرف والفضيات',
    cityOrRegion: 'صنعاء',
    category: 'متاجر معتمدة',
    attributes: { verified: true, delivery: 'توصيل محلي', rating: 4.8 },
    summary: 'متجر متخصص في المشغولات الفضية والعقيق والهدايا التراثية مع خيارات توصيل.',
    actionLabel: 'زيارة المتجر واستعراض منتجاته',
  },
  {
    id: 're-sanaa-villa-01',
    domain: 'real_estate',
    title: 'منزل مستقل بتشطيب حديث وحوش',
    cityOrRegion: 'صنعاء',
    price: 45000000,
    currency: 'YER',
    priceNote: 'قابل للتفاوض',
    category: 'فلل ومنازل للبيع',
    attributes: { areaSqm: 260, rooms: 5, parking: true },
    summary: 'منزل واسع من دورين مع حوش ومدخل سيارة وموقع هادئ قريب من الخدمات.',
    actionLabel: 'عرض مواصفات العقار والتواصل',
  },
  {
    id: 'hrj-pickup-clean',
    domain: 'haraj',
    title: 'سيارة نقل خفيفة بحالة ممتازة — حراج',
    cityOrRegion: 'صنعاء',
    priceNote: 'على السوم',
    category: 'مركبات ومعدات',
    attributes: { condition: 'مستعمل نظيف', negotiable: true },
    summary: 'معروضة في الحراج بحالة ميكانيكية جيدة ومناسبة للأعمال والخدمات اليومية.',
    actionLabel: 'متابعة السوم والتفاصيل',
  },
];

const DOMAIN_LABELS: Record<ListingDomain, string> = {
  products: 'المنتجات',
  stores: 'المتاجر',
  real_estate: 'العقارات',
  haraj: 'الحراج',
};

const DOMAIN_TERMS: Record<ListingDomain, RegExp> = {
  products: /(منتج|منتجات|بن|عسل|شراء|اطلب|سلعه|سلع)/,
  stores: /(متجر|متاجر|محل|محلات|معرض)/,
  real_estate: /(عقار|عقارات|بيت|منزل|فيلا|شقه|ارض|ايجار)/,
  haraj: /(حراج|سوم|مستعمل|سياره|اغراض)/,
};

const CITIES = ['صنعاء', 'عدن', 'تعز', 'حضرموت', 'مأرب', 'الحديدة', 'إب', 'ذمار', 'سقطرى'];
const IGNORED_KEYWORDS = new Set([
  'ابحث', 'ابغى', 'اريد', 'لي', 'عن', 'في', 'من', 'الى', 'مع', 'حسب', 'بسعر',
  'استعراض', 'استعرض', 'اعرض', 'عرض', 'انتقل', 'الانتقال', 'تصفية', 'قسم', 'اقسام', 'قسمنا',
  'سعر', 'اسعار', 'اقل', 'اكثر', 'ميزانيه', 'ريال', 'ريالات', 'حد', 'بحد', 'اقصى',
  'لا', 'توجد', 'المتاح', 'منتج', 'منتجات', 'متجر', 'متاجر', 'عقار', 'عقارات', 'حراج',
  'المنتجات', 'المتاجر', 'العقارات', 'للعقارات', 'للمنتجات', 'للمتاجر', 'للحراج',
  'صنعاء', 'عدن', 'تعز', 'حضرموت', 'مأرب', 'الحديدة', 'اب', 'ذمار', 'سقطرى',
].map(normalizeArabic));

function normalizeArabic(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
}

function normalizeDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

function cloneState(state: ActiveDialogState): ActiveDialogState {
  return {
    ...state,
    lastFilters: { ...state.lastFilters },
    lastShownIds: [...state.lastShownIds],
  };
}

function makeOutput(
  text: string,
  question: string,
  listings: MarketplaceListing[],
  quickActions: string[],
  state: ActiveDialogState
): AssistantTurnOutput {
  return {
    spokenAndDisplayedText: text,
    nextPromptQuestion: question,
    listings,
    quickActions,
    state: cloneState(state),
  };
}

export class KanzLiveConductorEngine {
  private listings: MarketplaceListing[];
  private state: ActiveDialogState = {
    isLiveSession: false,
    currentDomain: null,
    lastFilters: {},
    lastShownIds: [],
    awaitingStep: null,
  };

  constructor(initialListings: MarketplaceListing[] = SAMPLE_LISTINGS) {
    this.listings = [...initialListings];
  }

  public setListings(nextListings: MarketplaceListing[]): void {
    this.listings = [...nextListings];
  }

  public startLiveSession(): AssistantTurnOutput {
    this.state = {
      isLiveSession: true,
      currentDomain: null,
      lastFilters: {},
      lastShownIds: [],
      awaitingStep: 'choose_domain',
    };
    const question = 'بأي قسم تحب أن نبدأ: المنتجات، المتاجر، العقارات، أم الحراج؟';
    return makeOutput(
      `بدأت الجلسة الحية. أستطيع مساعدتك في استعراض الأقسام وتصفية النتائج حسب المنطقة والسعر. ${question}`,
      question,
      [],
      ['استعراض المنتجات', 'استعراض المتاجر', 'استعراض العقارات', 'استعراض الحراج'],
      this.state
    );
  }

  public stopLiveSession(): AssistantTurnOutput {
    this.state.isLiveSession = false;
    this.state.awaitingStep = null;
    const message = 'تم إنهاء الجلسة الحية. يمكنك بدء جلسة جديدة أو إرسال أي استفسار في أي وقت.';
    return makeOutput(message, message, [], ['بدء جلسة حية'], this.state);
  }

  private detectDomain(text: string): ListingDomain | null {
    const normalized = normalizeArabic(text);
    for (const domain of ['stores', 'real_estate', 'haraj', 'products'] as const) {
      if (DOMAIN_TERMS[domain].test(normalized)) return domain;
    }
    if (/(سعر|اسعار|ميزانيه|شراء|اطلب)/.test(normalized)) return 'products';
    return null;
  }

  private extractMaxPrice(text: string): number | undefined {
    const normalized = normalizeDigits(text).replace(/[,،]/g, '');
    const match = normalized.match(/\d{3,12}/);
    if (!match) return undefined;
    const value = Number(match[0]);
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }

  private extractCity(text: string): string | undefined {
    const normalized = normalizeArabic(text);
    return CITIES.find((city) => normalized.includes(normalizeArabic(city)));
  }

  private extractKeyword(text: string): string | undefined {
    const normalized = normalizeArabic(normalizeDigits(text));
    const terms = normalized
      .replace(/\d+/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((term) => term.length > 1 && !IGNORED_KEYWORDS.has(term));
    return terms.length ? [...new Set(terms)].join(' ') : undefined;
  }

  private findInspectedListing(input: string): MarketplaceListing | undefined {
    const visibleListings = this.state.lastShownIds
      .map((id) => this.listings.find((listing) => listing.id === id))
      .filter((listing): listing is MarketplaceListing => Boolean(listing));
    if (visibleListings.length === 0) return undefined;

    const normalized = normalizeArabic(input);
    const ordinal = normalized.match(/(?:الخيار|رقم|النتيجه|النتيجة)?\s*(الاول|اول|1|الثاني|ثاني|2|الثالث|ثالث|3|الرابع|رابع|4)/);
    if (ordinal) {
      const position = /^(?:الاول|اول|1)$/.test(ordinal[1]) ? 0
        : /^(?:الثاني|ثاني|2)$/.test(ordinal[1]) ? 1
          : /^(?:الثالث|ثالث|3)$/.test(ordinal[1]) ? 2 : 3;
      return visibleListings[position];
    }

    const terms = this.extractKeyword(input)?.split(' ') || [];
    return visibleListings.find((listing) => {
      const title = normalizeArabic(listing.title);
      return terms.length > 0 && terms.some((term) => title.includes(term));
    });
  }

  public handleUserTurn(rawInput: string): AssistantTurnOutput {
    const input = rawInput.trim();
    const actions = ['تصفية حسب صنعاء', 'الانتقال للعقارات', 'الانتقال للمنتجات', 'الانتقال للحراج'];

    if (!input) {
      const question = 'لم ألتقط طلبك بوضوح؛ اختر قسماً أو اكتب ما تبحث عنه.';
      return makeOutput(question, question, [], ['استعراض المنتجات', 'استعراض العقارات', 'استعراض المتاجر', 'استعراض الحراج'], this.state);
    }

    if (/(انهاء الجلسه|انهي الجلسه|اوقف الجلسه|توقف الان)/.test(normalizeArabic(input))) {
      return this.stopLiveSession();
    }

    if (/(تفاصيل|مواصفات|افتح|الخيار|النتيجه)/.test(normalizeArabic(input))) {
      const selected = this.findInspectedListing(input);
      if (selected) {
        this.state.awaitingStep = 'inspect_item';
        const detail = `${selected.title}. ${selected.summary} ${selected.actionLabel}.`;
        return makeOutput(detail, selected.actionLabel, [selected], ['عرض خيارات أخرى', 'تصفية النتائج'], this.state);
      }
    }

    const detectedDomain = this.detectDomain(input);
    if (detectedDomain && detectedDomain !== this.state.currentDomain) {
      this.state.currentDomain = detectedDomain;
      this.state.lastFilters = {};
    } else if (!this.state.currentDomain && detectedDomain) {
      this.state.currentDomain = detectedDomain;
    }
    const detectedCity = this.extractCity(input);
    const detectedMaxPrice = this.extractMaxPrice(input);
    const detectedKeyword = this.extractKeyword(input);

    if (detectedCity) this.state.lastFilters.city = detectedCity;
    if (detectedMaxPrice !== undefined) this.state.lastFilters.maxPrice = detectedMaxPrice;
    if (detectedKeyword) this.state.lastFilters.keyword = detectedKeyword;

    if (!this.state.currentDomain) {
      this.state.awaitingStep = 'choose_domain';
      const question = 'حدد القسم الذي تبحث فيه: المنتجات، المتاجر، العقارات، أم الحراج؟';
      return makeOutput(question, question, [], ['استعراض المنتجات', 'استعراض المتاجر', 'استعراض العقارات', 'استعراض الحراج'], this.state);
    }

    const keywordTerms = this.state.lastFilters.keyword?.split(' ') || [];
    const results = this.listings.filter((item) => {
      if (item.domain !== this.state.currentDomain) return false;
      if (this.state.lastFilters.city && !normalizeArabic(item.cityOrRegion).includes(normalizeArabic(this.state.lastFilters.city))) {
        return false;
      }
      if (this.state.lastFilters.maxPrice !== undefined &&
        (typeof item.price !== 'number' || item.price > this.state.lastFilters.maxPrice)) {
        return false;
      }
      if (keywordTerms.length) {
        const searchable = normalizeArabic([
          item.title,
          item.category,
          item.summary,
          ...Object.values(item.attributes).map(String),
        ].join(' '));
        if (!keywordTerms.every((term) => searchable.includes(term))) return false;
      }
      return true;
    });

    this.state.lastShownIds = results.map((item) => item.id);
    this.state.awaitingStep = 'refine_search';
    const domainLabel = DOMAIN_LABELS[this.state.currentDomain];
    const filterDescription = [
      this.state.lastFilters.city ? `في ${this.state.lastFilters.city}` : '',
      this.state.lastFilters.maxPrice !== undefined ? `بحد أقصى ${this.state.lastFilters.maxPrice}` : '',
    ].filter(Boolean).join(' و');
    const summary = results.length
      ? `وجدت ${results.length} نتيجة في ${domainLabel}${filterDescription ? ` ${filterDescription}` : ''}.`
      : `لا توجد نتائج مطابقة في ${domainLabel}${filterDescription ? ` ${filterDescription}` : ''}.`;
    const question = results.length
      ? 'هل تريد تضييق البحث أو فتح تفاصيل أحد الخيارات؟'
      : 'جرّب تغيير المنطقة أو السعر أو كلمات البحث.';
    return makeOutput(summary + ' ' + question, question, results, actions, this.state);
  }
}
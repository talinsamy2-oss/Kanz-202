import type { AiInterfaceDomain } from './privateModelCore';

export interface SovereignTrainingEntry {
  id: string;
  domain: AiInterfaceDomain | 'all';
  triggerKeywords: string[];
  questionOrPrompt: string;
  answerTemplate: string;
  suggestedTitle?: string;
  promoHint?: string;
  active: boolean;
  priority: number;
  createdAt: string;
  updatedAt?: string;
}

export interface SovereignTrainingInput {
  domain?: AiInterfaceDomain | 'all';
  triggerKeywords?: string[] | string;
  questionOrPrompt?: string;
  answerTemplate?: string;
  suggestedTitle?: string;
  promoHint?: string;
  active?: boolean;
  priority?: number;
}

const VALID_DOMAINS = new Set<AiInterfaceDomain | 'all'>([
  'all',
  'storefront',
  'merchant_catalog',
  'craftsman_services',
  'business_erp',
  'media_studio',
  'admin_ops',
]);

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u0640]/g;
const ARABIC_STOPWORDS = new Set([
  'في',
  'من',
  'على',
  'الى',
  'إلى',
  'عن',
  'مع',
  'هذا',
  'هذه',
  'ذلك',
  'تلك',
  'التي',
  'الذي',
  'الذين',
  'ما',
  'ماذا',
  'كيف',
  'هل',
  'او',
  'أو',
  'ثم',
  'لا',
  'نعم',
  'ان',
  'إن',
  'أن',
  'كان',
  'يكون',
  'لي',
  'لك',
  'لنا',
  'عند',
  'عندي',
  'اريد',
  'أريد',
  'ابغى',
  'أبغى',
  'ممكن',
  'لو',
  'سمحت',
  'كم',
  'the',
  'a',
  'an',
  'and',
  'or',
  'for',
  'to',
  'of',
  'in',
  'is',
  'are',
]);

export function normalizeArabicDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function normalizeArabicText(raw: string): string {
  const clean = normalizeArabicDigits(String(raw || ''))
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s.+-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean;
}

function lightStemArabicToken(token: string): string {
  if (token.length <= 3) return token;
  let stem = token;
  for (const prefix of ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ب', 'ل', 'ف']) {
    if (stem.startsWith(prefix) && stem.length - prefix.length >= 3) {
      stem = stem.slice(prefix.length);
      break;
    }
  }
  for (const suffix of ['ات', 'ون', 'ين', 'ان', 'ها', 'هم', 'هن', 'كم', 'يه', 'ه']) {
    if (stem.endsWith(suffix) && stem.length - suffix.length >= 3) {
      stem = stem.slice(0, stem.length - suffix.length);
      break;
    }
  }
  return stem;
}

const ARABIC_SYNONYM_GROUPS: string[][] = [
  ['عمله', 'عملات', 'صرف', 'مصارفه', 'تصريف', 'تحويل', 'سعودي', 'سعوديه', 'دولار', 'درهم', 'يمني', 'sar', 'usd', 'aed', 'yer'],
  ['لايف', 'مباشر', 'live', 'تفاعلي', 'حوار', 'جيمناي', 'جمني', 'جيمني', 'gemini'],
  ['ميسر', 'سهل', 'بسيط', 'قراءه', 'اميه', 'كبار'],
  ['تخزين', 'مخزون', 'مستودع', 'رفوف', 'جرد'],
  ['مراجعه', 'مراجعات', 'تقييم', 'تقييمات', 'نجوم', 'اراء'],
  ['تقرير', 'تقارير', 'احصائيات', 'ارباح', 'مبيعات'],
  ['جيتهب', 'github', 'vscodroid', 'مستودع', 'تحديثات', 'مزامنه', 'رفع'],
  ['صوت', 'نطق', 'لهجه', 'لهجات', 'نبره', 'lahgtna', 'omnivoice', 'معايره', 'شخصيه', 'شخصيات', 'رجل', 'فتاه', 'نسائي', 'رجالي'],
  ['سيادي', 'تدريب', 'قاعده', 'قواعد', 'معلومات', 'بيانات', 'تعليم', 'مختبر', 'تطوير'],
  ['محافظات', 'محافظه', 'صنعاء', 'عدن', 'تعز', 'حضرموت', 'المكلا', 'اب', 'الحديده', 'ذمار', 'مارب', 'شحن', 'توصيل', 'نقل'],
  ['ضمان', 'وسيط', 'اسكرو', 'escrow', 'فحص', 'صندوق', 'استرجاع', 'نزاع', 'حمايه'],
  ['محفظه', 'جيب', 'جوالي', 'فلوسك', 'ون كاش', 'كريمي', 'دفع', 'سداد', 'شحن رصيد'],
  ['فاتوره', 'فواتير', 'باركود', 'كاشير', 'pos', 'ذمم', 'اجل', 'مصروفات', 'مشتريات'],
  ['عموله', 'عمولات', 'ضريبه', 'رسوم', 'اعدادات'],
  ['حرفي', 'مهني', 'فني', 'صيانه', 'طاقه', 'شمسيه', 'كهرباء', 'سباكه', 'تكييف', 'عرض سعر', 'معاينه'],
  ['حراج', 'مستعمل', 'عقار', 'عقارات', 'شقه', 'ارض', 'فيلا', 'جمله', 'b2b'],
];

const TOKEN_SYNONYM_INDEX = new Map<string, string[]>();
ARABIC_SYNONYM_GROUPS.forEach((group, idx) => {
  const synTag = `@syn${idx}`;
  for (const raw of group) {
    const norm = raw
      .toLowerCase()
      .replace(ARABIC_DIACRITICS_REGEX, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه');
    const existing = TOKEN_SYNONYM_INDEX.get(norm) || [];
    if (!existing.includes(synTag)) {
      existing.push(synTag);
      TOKEN_SYNONYM_INDEX.set(norm, existing);
    }
  }
});

export function tokenizeArabicCorpus(text: string): string[] {
  const norm = normalizeArabicText(text);
  if (!norm) return [];
  const rawTokens = norm.split(' ').filter((w) => w.length >= 2);
  const terms: string[] = [];
  for (const tok of rawTokens) {
    if (ARABIC_STOPWORDS.has(tok)) continue;
    terms.push(tok);
    const stemmed = lightStemArabicToken(tok);
    if (stemmed !== tok && stemmed.length >= 2) {
      terms.push(stemmed);
    }
    const synTags =
      TOKEN_SYNONYM_INDEX.get(tok) || TOKEN_SYNONYM_INDEX.get(stemmed);
    if (synTags) {
      for (const st of synTags) {
        terms.push(st);
      }
    }
    if (tok.length >= 4) {
      for (let i = 0; i <= tok.length - 3 && i < 8; i += 1) {
        terms.push(`#${tok.slice(i, i + 3)}`);
      }
    }
  }
  return terms;
}

export function scoreTextRelevance(
  query: string,
  candidateDoc: string,
  extraKeywords: string[] = []
): number {
  const queryNorm = normalizeArabicText(query);
  const docNorm = normalizeArabicText(
    `${candidateDoc} ${extraKeywords.join(' ')}`
  );
  if (!queryNorm || !docNorm) return 0;

  let score = 0;
  if (docNorm.includes(queryNorm) && queryNorm.length >= 4) {
    score += 3.5;
  }

  const qTerms = new Set(tokenizeArabicCorpus(query));
  const dTerms = tokenizeArabicCorpus(`${candidateDoc} ${extraKeywords.join(' ')}`);
  if (qTerms.size === 0 || dTerms.length === 0) return score;

  const dFreq = new Map<string, number>();
  for (const t of dTerms) {
    dFreq.set(t, (dFreq.get(t) || 0) + 1);
  }

  let matchedFullWords = 0;
  let weightedOverlap = 0;
  for (const qt of qTerms) {
    const freq = dFreq.get(qt) || 0;
    if (freq > 0) {
      const isTrigram = qt.startsWith('#');
      const isSynonym = qt.startsWith('@');
      if (!isTrigram && !isSynonym) matchedFullWords += 1;
      const weight = isTrigram ? 0.35 : isSynonym ? 0.65 : 1.4;
      weightedOverlap += weight * (1 + Math.log1p(Math.min(freq, 4)));
    }
  }

  for (const kw of extraKeywords) {
    const kwNorm = normalizeArabicText(kw);
    if (kwNorm && kwNorm.length >= 2 && queryNorm.includes(kwNorm)) {
      score += 2.2;
    }
  }

  const coverageRatio = matchedFullWords / Math.max(1, qTerms.size * 0.45);
  return Number((score + weightedOverlap + coverageRatio * 1.5).toFixed(4));
}

export interface CurrencyRateHints {
  SAR?: number;
  USD?: number;
  AED?: number;
}

export function extractBudgetAmountYer(
  text: string,
  rates: CurrencyRateHints = {}
): number | undefined {
  const norm = normalizeArabicDigits(text).toLowerCase();
  const sarRate = rates.SAR && rates.SAR > 0 ? rates.SAR : 142;
  const usdRate = rates.USD && rates.USD > 0 ? rates.USD : 535;
  const aedRate = rates.AED && rates.AED > 0 ? rates.AED : 145;

  const usdMatch =
    /(\d{1,6}(?:[.,]\d+)?)\s*(?:دولار(?:\s*أمريكي|\s*امريكي)?|usd|\$)/i.exec(
      norm
    );
  if (usdMatch) {
    const usdVal = Number(usdMatch[1].replace(',', '.'));
    if (Number.isFinite(usdVal) && usdVal >= 1 && usdVal <= 1_000_000) {
      return Math.round(usdVal * usdRate);
    }
  }

  const sarMatch =
    /(\d{1,7}(?:[.,]\d+)?)\s*(?:ريال\s*سعودي|سعودي|ر\.س|sar)/i.exec(norm);
  if (sarMatch) {
    const sarVal = Number(sarMatch[1].replace(',', '.'));
    if (Number.isFinite(sarVal) && sarVal >= 1 && sarVal <= 3_000_000) {
      return Math.round(sarVal * sarRate);
    }
  }

  const aedMatch =
    /(\d{1,7}(?:[.,]\d+)?)\s*(?:درهم(?:\s*إماراتي|\s*اماراتي)?|د\.إ|aed)/i.exec(
      norm
    );
  if (aedMatch) {
    const aedVal = Number(aedMatch[1].replace(',', '.'));
    if (Number.isFinite(aedVal) && aedVal >= 1 && aedVal <= 3_000_000) {
      return Math.round(aedVal * aedRate);
    }
  }

  const thousandMatch =
    /(\d{1,5}(?:[.,]\d+)?)\s*(?:الف|ألف|الاف|آلاف|k)\b/i.exec(norm);
  if (thousandMatch) {
    const val = Math.round(Number(thousandMatch[1].replace(',', '.')) * 1000);
    if (Number.isFinite(val) && val >= 100 && val <= 500_000_000) return val;
  }

  const currencyMatch =
    /(?:بميزانيه|ميزانيه|بحدود|اقل من|تحت|بسعر|حوالي|تقريبا)?\s*(\d{3,9})\s*(?:ريال|ر\.ي|yer)?/i.exec(
      norm
    );
  if (currencyMatch) {
    const val = Number(currencyMatch[1]);
    if (Number.isFinite(val) && val >= 200 && val <= 500_000_000) return val;
  }
  return undefined;
}

export function evaluateSafeArithmetic(text: string): {
  matched: boolean;
  expression?: string;
  result?: number;
} {
  const norm = normalizeArabicDigits(text)
    .replace(/×/g, '*')
    .replace(/÷/g, '/');
  const match =
    /(?:^|[^\d.])(\d+(?:\.\d+)?)\s*([+\-*/])\s*(\d+(?:\.\d+)?)(?:\s*([+\-*/])\s*(\d+(?:\.\d+)?))?(?:[^\d.]|$)/.exec(
      norm
    );
  if (!match) return { matched: false };

  const a = Number(match[1]);
  const op1 = match[2];
  const b = Number(match[3]);
  const applyOp = (x: number, op: string, y: number): number | null => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (op === '+') return x + y;
    if (op === '-') return x - y;
    if (op === '*') return x * y;
    if (op === '/') return y === 0 ? null : x / y;
    return null;
  };

  let acc = applyOp(a, op1, b);
  let expr = `${a} ${op1} ${b}`;
  if (acc !== null && match[4] && match[5]) {
    const op2 = match[4];
    const c = Number(match[5]);
    acc = applyOp(acc, op2, c);
    expr = `${expr} ${op2} ${c}`;
  }
  if (acc === null || !Number.isFinite(acc)) return { matched: false };
  return {
    matched: true,
    expression: expr,
    result: Number(acc.toFixed(2)),
  };
}

export function sanitizeSovereignTrainingInput(
  raw: SovereignTrainingInput
): {
  valid: boolean;
  entry?: Omit<SovereignTrainingEntry, 'id' | 'createdAt'>;
  error?: string;
} {
  const domain: AiInterfaceDomain | 'all' =
    raw.domain && VALID_DOMAINS.has(raw.domain) ? raw.domain : 'all';

  const questionOrPrompt =
    typeof raw.questionOrPrompt === 'string'
      ? raw.questionOrPrompt.trim().slice(0, 600)
      : '';
  const answerTemplate =
    typeof raw.answerTemplate === 'string'
      ? raw.answerTemplate.trim().slice(0, 3000)
      : '';

  if (questionOrPrompt.length < 3) {
    return {
      valid: false,
      error: 'أدخل صيغة السؤال أو نية المستخدم (3 أحرف على الأقل).',
    };
  }
  if (answerTemplate.length < 5) {
    return {
      valid: false,
      error: 'أدخل نص الإجابة المعتمد لتدريب النموذج المستقل (5 أحرف على الأقل).',
    };
  }

  let keywords: string[] = [];
  if (Array.isArray(raw.triggerKeywords)) {
    keywords = raw.triggerKeywords
      .map((k) => String(k || '').trim())
      .filter(Boolean);
  } else if (typeof raw.triggerKeywords === 'string') {
    keywords = raw.triggerKeywords
      .split(/[,،\n]+/)
      .map((k) => k.trim())
      .filter(Boolean);
  }
  keywords = Array.from(new Set(keywords.map((k) => k.slice(0, 60)))).slice(0, 20);

  const priority =
    typeof raw.priority === 'number' && Number.isFinite(raw.priority)
      ? Math.max(1, Math.min(100, Math.round(raw.priority)))
      : 10;

  return {
    valid: true,
    entry: {
      domain,
      triggerKeywords: keywords,
      questionOrPrompt,
      answerTemplate,
      suggestedTitle:
        typeof raw.suggestedTitle === 'string' && raw.suggestedTitle.trim()
          ? raw.suggestedTitle.trim().slice(0, 140)
          : undefined,
      promoHint:
        typeof raw.promoHint === 'string' && raw.promoHint.trim()
          ? raw.promoHint.trim().slice(0, 300)
          : undefined,
      active: typeof raw.active === 'boolean' ? raw.active : true,
      priority,
    },
  };
}

export function mergeTrainedRulesBatch(params: {
  existing: SovereignTrainingEntry[];
  incoming: Array<SovereignTrainingInput & { id?: string }>;
  idPrefix?: string;
  overwriteMatchedQuestions?: boolean;
  now?: string;
}): {
  entries: SovereignTrainingEntry[];
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
} {
  const timestamp = params.now || new Date().toISOString();
  const prefix = params.idPrefix || 'sov-gem';
  const result = [...(Array.isArray(params.existing) ? params.existing : [])];
  const byId = new Map<string, number>();
  const byQuestionNorm = new Map<string, number>();

  result.forEach((entry, idx) => {
    byId.set(entry.id, idx);
    byQuestionNorm.set(normalizeArabicText(entry.questionOrPrompt), idx);
  });

  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < (params.incoming || []).length; i += 1) {
    const raw = params.incoming[i];
    const checked = sanitizeSovereignTrainingInput(raw);
    if (!checked.valid || !checked.entry) {
      skippedCount += 1;
      continue;
    }

    const qNorm = normalizeArabicText(checked.entry.questionOrPrompt);
    const cleanId =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
        : `${prefix}-${Date.now().toString(36)}-${i + 1}`;

    const existingIdIdx = byId.get(cleanId);
    if (existingIdIdx !== undefined) {
      if (params.overwriteMatchedQuestions) {
        result[existingIdIdx] = {
          ...result[existingIdIdx],
          ...checked.entry,
          updatedAt: timestamp,
        };
        updatedCount += 1;
      } else {
        skippedCount += 1;
      }
      continue;
    }

    const existingQIdx = byQuestionNorm.get(qNorm);
    if (existingQIdx !== undefined) {
      if (params.overwriteMatchedQuestions && !result[existingQIdx].id.startsWith('sov-pack-')) {
        result[existingQIdx] = {
          ...result[existingQIdx],
          ...checked.entry,
          updatedAt: timestamp,
        };
        updatedCount += 1;
      } else {
        skippedCount += 1;
      }
      continue;
    }

    const created: SovereignTrainingEntry = {
      id: cleanId,
      ...checked.entry,
      createdAt: timestamp,
    };
    result.unshift(created);
    // Rebuild map indices because unshift shifted indices
    byId.clear();
    byQuestionNorm.clear();
    result.forEach((entry, idx) => {
      byId.set(entry.id, idx);
      byQuestionNorm.set(normalizeArabicText(entry.questionOrPrompt), idx);
    });
    addedCount += 1;
  }

  return {
    entries: result,
    addedCount,
    updatedCount,
    skippedCount,
  };
}

// ---------------------------------------------------------------------------
// Pure TypeScript Arabic Presentation Forms-B Reshaper + Visual Order Helper
// Used by the local ImageMagick poster rasterizer so Arabic letters connect
// properly even without libraqm/harfbuzz compiled into ImageMagick.
// Forms tuple: [isolated, final, initial, medial]
// ---------------------------------------------------------------------------
type GlyphForms = [string, string, string | null, string | null];

const ARABIC_FORMS_MAP: Record<string, GlyphForms> = {
  '\u0621': ['\uFE80', '\uFE80', null, null], // ء
  '\u0622': ['\uFE81', '\uFE82', null, null], // آ
  '\u0623': ['\uFE83', '\uFE84', null, null], // أ
  '\u0624': ['\uFE85', '\uFE86', null, null], // ؤ
  '\u0625': ['\uFE87', '\uFE88', null, null], // إ
  '\u0626': ['\uFE89', '\uFE8A', '\uFE8B', '\uFE8C'], // ئ
  '\u0627': ['\uFE8D', '\uFE8E', null, null], // ا
  '\u0628': ['\uFE8F', '\uFE90', '\uFE91', '\uFE92'], // ب
  '\u0629': ['\uFE93', '\uFE94', null, null], // ة
  '\u062A': ['\uFE95', '\uFE96', '\uFE97', '\uFE98'], // ت
  '\u062B': ['\uFE99', '\uFE9A', '\uFE9B', '\uFE9C'], // ث
  '\u062C': ['\uFE9D', '\uFE9E', '\uFE9F', '\uFEA0'], // ج
  '\u062D': ['\uFEA1', '\uFEA2', '\uFEA3', '\uFEA4'], // ح
  '\u062E': ['\uFEA5', '\uFEA6', '\uFEA7', '\uFEA8'], // خ
  '\u062F': ['\uFEA9', '\uFEAA', null, null], // د
  '\u0630': ['\uFEAB', '\uFEAC', null, null], // ذ
  '\u0631': ['\uFEAD', '\uFEAE', null, null], // ر
  '\u0632': ['\uFEAF', '\uFEB0', null, null], // ز
  '\u0633': ['\uFEB1', '\uFEB2', '\uFEB3', '\uFEB4'], // س
  '\u0634': ['\uFEB5', '\uFEB6', '\uFEB7', '\uFEB8'], // ش
  '\u0635': ['\uFEB9', '\uFEBA', '\uFEBB', '\uFEBC'], // ص
  '\u0636': ['\uFEBD', '\uFEBE', '\uFEBF', '\uFEC0'], // ض
  '\u0637': ['\uFEC1', '\uFEC2', '\uFEC3', '\uFEC4'], // ط
  '\u0638': ['\uFEC5', '\uFEC6', '\uFEC7', '\uFEC8'], // ظ
  '\u0639': ['\uFEC9', '\uFECA', '\uFECB', '\uFECC'], // ع
  '\u063A': ['\uFECD', '\uFECE', '\uFECF', '\uFED0'], // غ
  '\u0641': ['\uFED1', '\uFED2', '\uFED3', '\uFED4'], // ف
  '\u0642': ['\uFED5', '\uFED6', '\uFED7', '\uFED8'], // ق
  '\u0643': ['\uFED9', '\uFEDA', '\uFEDB', '\uFEDC'], // ك
  '\u0644': ['\uFEDD', '\uFEDE', '\uFEDF', '\uFEE0'], // ل
  '\u0645': ['\uFEE1', '\uFEE2', '\uFEE3', '\uFEE4'], // م
  '\u0646': ['\uFEE5', '\uFEE6', '\uFEE7', '\uFEE8'], // ن
  '\u0647': ['\uFEE9', '\uFEEA', '\uFEEB', '\uFEEC'], // ه
  '\u0648': ['\uFEED', '\uFEEE', null, null], // و
  '\u0649': ['\uFEEF', '\uFEF0', null, null], // ى
  '\u064A': ['\uFEF1', '\uFEF2', '\uFEF3', '\uFEF4'], // ي
};

const LAM_ALEF_LIGATURES: Record<string, [string, string]> = {
  '\u0622': ['\uFEF5', '\uFEF6'], // لآ
  '\u0623': ['\uFEF7', '\uFEF8'], // لأ
  '\u0625': ['\uFEF9', '\uFEFA'], // لإ
  '\u0627': ['\uFEFB', '\uFEFC'], // لا
};

function isArabicLetter(ch: string): boolean {
  return Boolean(ARABIC_FORMS_MAP[ch]);
}

function connectsLeft(ch: string): boolean {
  const entry = ARABIC_FORMS_MAP[ch];
  return Boolean(entry && entry[2] !== null);
}

function shapeArabicWord(word: string): string {
  const clean = word.replace(ARABIC_DIACRITICS_REGEX, '');
  const chars = Array.from(clean);
  const out: string[] = [];

  for (let i = 0; i < chars.length; i += 1) {
    const cur = chars[i];
    if (!isArabicLetter(cur)) {
      out.push(cur);
      continue;
    }

    const prev = i > 0 ? chars[i - 1] : '';
    const next = i + 1 < chars.length ? chars[i + 1] : '';
    const prevConnects = isArabicLetter(prev) && connectsLeft(prev);

    if (cur === '\u0644' && LAM_ALEF_LIGATURES[next]) {
      const [isoLig, finLig] = LAM_ALEF_LIGATURES[next];
      out.push(prevConnects ? finLig : isoLig);
      i += 1;
      continue;
    }

    const forms = ARABIC_FORMS_MAP[cur];
    const nextIsArabic = isArabicLetter(next);
    const canJoinLeft = forms[2] !== null && nextIsArabic;

    if (prevConnects && canJoinLeft && forms[3]) {
      out.push(forms[3]);
    } else if (prevConnects && !canJoinLeft) {
      out.push(forms[1]);
    } else if (!prevConnects && canJoinLeft && forms[2]) {
      out.push(forms[2]);
    } else {
      out.push(forms[0]);
    }
  }

  return out.reverse().join('');
}

export function shapeArabicTextForRaster(rawLine: string): string {
  const safe = String(rawLine || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  if (!safe) return '';

  // Split into Arabic vs LTR/numeric runs and reverse run order for LTR raster draw
  const tokens = safe.split(/\s+/).filter(Boolean);
  const visualRuns: string[] = [];

  for (const tok of tokens) {
    const hasArabic = /[\u0600-\u06FF]/.test(tok);
    if (hasArabic) {
      visualRuns.push(shapeArabicWord(tok));
    } else {
      visualRuns.push(tok);
    }
  }

  return visualRuns.reverse().join(' ');
}

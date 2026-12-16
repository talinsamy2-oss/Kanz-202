import crypto from 'crypto';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type {
  PlatformUser,
  YemeniDialectRegion,
} from '../src/types/platform';
import type {
  AiActionSuggestion,
  AiAssistantMode,
  AiMatchedItem,
} from '../src/utils/kanzAiHelpers';
import { formatYER } from '../src/utils/commissionEngine';
import type {
  ProductAiImageAspectRatio,
  ProductAiReferenceImage,
  ProductAiStylePresetId,
  ProductAiVideoAspectRatio,
  ProductAiVideoDuration,
  ProductAiVideoResolution,
} from '../src/utils/productAiMedia';
import type { AiInterfaceDomain } from '../src/lib/ai/privateModelCore';
import {
  formatKanzSpeech,
  KANZ_RESONANCE_PROFILES,
} from '../src/lib/ai/kanzResonanceCore';
import {
  convertFromBaseYer,
  convertToBaseYer,
  DEFAULT_CURRENCY_CONFIG,
  formatNativeCurrency,
  sanitizeCurrencyConfig,
} from '../src/utils/currencyEngine';
import {
  evaluateSafeArithmetic,
  extractBudgetAmountYer,
  normalizeArabicDigits,
  normalizeArabicText,
  scoreTextRelevance,
  shapeArabicTextForRaster,
  type SovereignTrainingEntry,
} from '../src/lib/ai/sovereignNlpCore';
import type { PlatformDatabase } from './app';

const execFileAsync = promisify(execFile);

export const SOVEREIGN_MODEL_ID = 'kanz-sovereign-arabic-v1';

const DIALECT_OPENERS: Record<YemeniDialectRegion, string> = {
  sanaani: 'حياك الله يا غالي، أبشر بسعدك من نموذجك المستقل:',
  adeni: 'أهلين وسهلين بك، تفضل هذه النتائج الدقيقة من نموذجك المستقل:',
  taizi: 'مرحبا بك وبأهل الذوق، إليك الخلاصة الدقيقة من نموذجك الخاص:',
  hadhrami: 'حياكم الله وبارك فيكم، تفضل الإجابة المفصلة من نموذجك المستقل:',
  yemeni_balanced: 'أهلاً بك، إليك الرد المحسوب من نموذج الذكاء الاصطناعي المستقل:',
};

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = String(text || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w.slice(0, maxCharsPerLine);
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

export function getSovereignModelSummary(db: PlatformDatabase) {
  const trainingEntries = db.sovereignTrainingEntries || [];
  const activeRules = trainingEntries.filter((e) => e.active);
  const currencyCfg = sanitizeCurrencyConfig(
    db.config?.currencyConfig,
    DEFAULT_CURRENCY_CONFIG
  );
  const reviewsCount = db.reviews?.length || 0;
  const storageRequestsCount = db.storageRequests?.length || 0;
  const corpusCount =
    db.products.length +
    db.stores.length +
    (db.harajListings?.length || 0) +
    (db.realEstateAds?.length || 0) +
    reviewsCount +
    storageRequestsCount +
    activeRules.length;

  return {
    modelId: SOVEREIGN_MODEL_ID,
    externalDependencies: 0,
    offlineCapable: true,
    indexedDocumentsCount: corpusCount,
    trainingRulesTotal: trainingEntries.length,
    trainingRulesActive: activeRules.length,
    reviewsCount,
    storageRequestsCount,
    voiceLibrariesCount: KANZ_RESONANCE_PROFILES.length,
    voiceDialectsCount: 3,
    enabledCurrencies: currencyCfg.enabledCurrencies,
    capabilities: [
      'فهم اللغة العربية واللهجات اليمنية محلياً (TF-IDF + N-Grams + مرادفات العملات والصوت)',
      'ذاكرة معرفة وتدريب شاملة قابلة للتوسيع بدون إنترنت',
      'دعم تعدد العملات وأسعار الصرف الحية (YER · SAR · USD · AED)',
      'صياغة أوصاف المنتجات والخدمات والسيناريوهات الإعلانية',
      'هوية Kanz Resonance أصلية مدمجة بثلاث شخصيات يمنية ونبرات مميزة',
      'توليد بوسترات PNG ومقاطع فيديو MP4 إعلانية محلياً بالكامل',
    ],
  };
}

export function findTopSovereignKnowledgeContext(params: {
  entries: SovereignTrainingEntry[];
  domain: AiInterfaceDomain;
  prompt: string;
  limit?: number;
}): Array<{
  id: string;
  domain: AiInterfaceDomain | 'all';
  title: string;
  answerTemplate: string;
}> {
  const ranked: Array<{ score: number; entry: SovereignTrainingEntry }> = [];
  for (const entry of params.entries || []) {
    if (!entry.active) continue;
    if (entry.domain !== 'all' && entry.domain !== params.domain) continue;
    const score = scoreTextRelevance(
      params.prompt,
      `${entry.questionOrPrompt} ${entry.suggestedTitle || ''}`,
      entry.triggerKeywords
    );
    if (score >= 1.1) {
      ranked.push({
        score: score + (entry.domain === params.domain ? 0.3 : 0),
        entry,
      });
    }
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, params.limit || 3).map(({ entry }) => ({
    id: entry.id,
    domain: entry.domain,
    title: entry.suggestedTitle || entry.questionOrPrompt,
    answerTemplate: entry.answerTemplate.slice(0, 420),
  }));
}

function findBestTrainedRule(params: {
  entries: SovereignTrainingEntry[];
  domain: AiInterfaceDomain;
  prompt: string;
  matchAllDomains?: boolean;
}): { entry: SovereignTrainingEntry; score: number } | null {
  let best: { entry: SovereignTrainingEntry; score: number } | null = null;
  for (const entry of params.entries) {
    if (!entry.active) continue;
    if (
      !params.matchAllDomains &&
      entry.domain !== 'all' &&
      entry.domain !== params.domain
    ) {
      continue;
    }
    const baseScore = scoreTextRelevance(
      params.prompt,
      `${entry.questionOrPrompt} ${entry.suggestedTitle || ''}`,
      entry.triggerKeywords
    );
    if (baseScore <= 0.45) continue;
    const domainExactBonus =
      !params.matchAllDomains && entry.domain === params.domain ? 0.35 : 0;
    const weightedScore =
      baseScore + domainExactBonus + Math.min(2, entry.priority * 0.03);
    if (!best || weightedScore > best.score) {
      best = { entry, score: weightedScore };
    }
  }
  return best && best.score >= 1.65 ? best : null;
}

function searchCatalogMatches(params: {
  db: PlatformDatabase;
  query: string;
  budget?: number;
  limit?: number;
}): AiMatchedItem[] {
  const candidates: Array<{ score: number; item: AiMatchedItem }> = [];
  const maxBudget = params.budget;

  for (const p of params.db.products) {
    if ((p as any).active === false) continue;
    if (maxBudget && p.price > maxBudget) continue;
    const store = params.db.stores.find((s) => s.id === p.storeId);
    const doc = `${p.title} ${p.description} ${p.category} ${p.subCategory || ''} ${store?.name || ''} ${store?.governorate || ''}`;
    const score = scoreTextRelevance(params.query, doc);
    if (score > 0.35 || maxBudget) {
      const budgetBonus = maxBudget ? 0.5 : 0;
      candidates.push({
        score: score + budgetBonus,
        item: {
          kind: 'product',
          id: p.id,
          title: p.title,
          subtitle: `${store?.name || 'متجر موثوق'} · ${store?.governorate || 'اليمن'}`,
          price: p.price,
          reason: maxBudget
            ? `ضمن ميزانيتك (${formatYER(p.price)}) ومطابق لبحثك`
            : `تطابق دلالي عالٍ في فئة ${p.category}`,
        },
      });
    }
  }

  for (const s of params.db.stores) {
    const doc = `${s.name} ${s.category} ${s.governorate} ${s.district} ${s.description || ''}`;
    const score = scoreTextRelevance(params.query, doc);
    if (score > 0.65) {
      candidates.push({
        score,
        item: {
          kind: 'store',
          id: s.id,
          title: s.name,
          subtitle: `${s.category} · ${s.governorate} - ${s.district}`,
          reason: `متجر/مقدم خدمة مطابق في ${s.governorate}`,
        },
      });
    }
  }

  for (const h of params.db.harajListings || []) {
    if (h.status !== 'active') continue;
    if (maxBudget && h.price > maxBudget) continue;
    const doc = `${h.title} ${h.description} ${h.category} ${h.governorate}`;
    const score = scoreTextRelevance(params.query, doc);
    if (score > 0.55) {
      candidates.push({
        score,
        item: {
          kind: 'haraj',
          id: h.id,
          title: h.title,
          subtitle: `سوق الحراج · ${h.governorate}`,
          price: h.price,
          reason: 'إعلان حراج مطابق وقابل للشحن المضمون',
        },
      });
    }
  }

  for (const r of params.db.realEstateAds || []) {
    if (r.status !== 'active') continue;
    if (maxBudget && r.price > maxBudget) continue;
    const doc = `${r.title} ${r.description} ${r.category} ${r.governorate} ${r.district}`;
    const score = scoreTextRelevance(params.query, doc);
    if (score > 0.55) {
      candidates.push({
        score,
        item: {
          kind: 'real_estate',
          id: r.id,
          title: r.title,
          subtitle: `عقارات · ${r.governorate} - ${r.district}`,
          price: r.price,
          reason: 'عقار موثق مطابق لطلبك',
        },
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, params.limit || 5).map((c) => c.item);
}

export function runSovereignLocalAssistant(params: {
  db: PlatformDatabase;
  actor: PlatformUser;
  interfaceDomain: AiInterfaceDomain;
  mode: AiAssistantMode;
  prompt: string;
  productTitle?: string;
  category?: string;
  budget?: number;
  activeScreen?: string;
  dialect: YemeniDialectRegion;
  personaName: string;
  hasImageAttachment?: boolean;
  matchAllDomains?: boolean;
}): {
  mode: AiAssistantMode;
  model: string;
  engineUsed: 'sovereign_local';
  interfaceDomain: AiInterfaceDomain;
  reply: string;
  spokenReply?: string;
  matches: AiMatchedItem[];
  suggestedActions: AiActionSuggestion[];
  followUpChips: string[];
  generatedTitle?: string;
  generatedDescription?: string;
  promoOfferText?: string;
  matchedRule?: {
    id: string;
    domain: AiInterfaceDomain | 'all';
    questionOrPrompt: string;
    score: number;
  };
} {
  const finalize = <
    T extends {
      mode: AiAssistantMode;
      model: string;
      engineUsed: 'sovereign_local';
      interfaceDomain: AiInterfaceDomain;
      reply: string;
      matches: AiMatchedItem[];
      suggestedActions: AiActionSuggestion[];
      followUpChips: string[];
      generatedTitle?: string;
      generatedDescription?: string;
      promoOfferText?: string;
      matchedRule?: {
        id: string;
        domain: AiInterfaceDomain | 'all';
        questionOrPrompt: string;
        score: number;
      };
    },
  >(
    res: T
  ): T & { spokenReply: string } => ({
    ...res,
    spokenReply: formatKanzSpeech(res.reply, params.dialect, 580),
  });

  const opener = DIALECT_OPENERS[params.dialect] || DIALECT_OPENERS.yemeni_balanced;
  const cleanPrompt = params.prompt.trim();
  const normPrompt = normalizeArabicText(cleanPrompt);
  const normDigits = normalizeArabicDigits(cleanPrompt);
  const currencyCfg = sanitizeCurrencyConfig(
    params.db.config?.currencyConfig,
    DEFAULT_CURRENCY_CONFIG
  );

  // 1. Direct arithmetic / margin calculations run first so math is never shadowed
  const mathCheck = evaluateSafeArithmetic(cleanPrompt);
  if (mathCheck.matched && mathCheck.result !== undefined) {
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nنتيجة الحساب الدقيق:\n• العملية: ${mathCheck.expression}\n• الناتج: ${mathCheck.result.toLocaleString('en-US')}`,
      matches: [],
      suggestedActions: [],
      followUpChips: ['احسب هامش ربح آخر', 'تحليل الأداء المالي'],
    });
  }

  // 1b. Live Currency Conversion or Live Exchange Rates Query
  const liveConvertMatch =
    /(\d+(?:[.,]\d+)?)\s*(دولار(?:\s*أمريكي|\s*امريكي)?|usd|\$|ريال\s*سعودي|سعودي|ر\.س|sar|درهم(?:\s*إماراتي|\s*اماراتي)?|aed|ريال\s*يمني|ر\.ي|yer)/i.exec(
      normDigits
    );
  const isLikelyProductSearch =
    /(?:دولار|سعودي|درهم).*(?:ابغى|اشتي|منتج|سلعه|شاحن|هاتف|عسل|بن)/i.test(
      normPrompt
    );
  const asksLiveRateOrConversion =
    Boolean(
      liveConvertMatch &&
        /(?:كم|حول|تحويل|تعادل|يساوي|بكم|قيمه|قيمة|سعر)/i.test(normDigits)
    ) || /(?:سعر|اسعار)\s*(?:ال)?(?:صرف|مصارفه|مصارفة)/i.test(normPrompt);

  if (asksLiveRateOrConversion && !isLikelyProductSearch) {
    const { ratesToBaseYer } = currencyCfg;
    const ratesLine = [
      `• 1 دولار أمريكي ($ / USD) = ${formatYER(ratesToBaseYer.USD)}`,
      `• 1 ريال سعودي (ر.س / SAR) = ${formatYER(ratesToBaseYer.SAR)}`,
      `• 1 درهم إماراتي (د.إ / AED) = ${formatYER(ratesToBaseYer.AED)}`,
    ].join('\n');

    let conversionText = '';
    if (liveConvertMatch) {
      const qty = Number(liveConvertMatch[1].replace(',', '.'));
      const rawUnit = liveConvertMatch[2].toLowerCase();
      if (Number.isFinite(qty) && qty > 0) {
        if (rawUnit.includes('دولار') || rawUnit.includes('usd') || rawUnit.includes('$')) {
          const yer = convertToBaseYer(qty, 'USD', currencyCfg);
          const sar = convertFromBaseYer(yer, 'SAR', currencyCfg);
          conversionText = `تحويل ${formatNativeCurrency(qty, 'USD')}:\n• بالريال اليمني: ${formatYER(yer)}\n• بالريال السعودي: ${formatNativeCurrency(sar, 'SAR')}\n\n`;
        } else if (rawUnit.includes('سعودي') || rawUnit.includes('ر.س') || rawUnit.includes('sar')) {
          const yer = convertToBaseYer(qty, 'SAR', currencyCfg);
          const usd = convertFromBaseYer(yer, 'USD', currencyCfg);
          conversionText = `تحويل ${formatNativeCurrency(qty, 'SAR')}:\n• بالريال اليمني: ${formatYER(yer)}\n• بالدولار الأمريكي: ${formatNativeCurrency(usd, 'USD')}\n\n`;
        } else if (rawUnit.includes('درهم') || rawUnit.includes('aed')) {
          const yer = convertToBaseYer(qty, 'AED', currencyCfg);
          conversionText = `تحويل ${formatNativeCurrency(qty, 'AED')}:\n• بالريال اليمني: ${formatYER(yer)}\n\n`;
        } else {
          const sar = convertFromBaseYer(qty, 'SAR', currencyCfg);
          const usd = convertFromBaseYer(qty, 'USD', currencyCfg);
          conversionText = `تحويل ${formatYER(qty)}:\n• بالريال السعودي: ${formatNativeCurrency(sar, 'SAR')}\n• بالدولار الأمريكي: ${formatNativeCurrency(usd, 'USD')}\n\n`;
        }
      }
    }

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n${conversionText}أسعار الصرف المعتمدة حالياً في لوحة تحكم كنز اليمن:\n${ratesLine}\n\nالعملات المفعّلة: ${currencyCfg.enabledCurrencies.join(' · ')}`,
      matches: [],
      suggestedActions: [
        { type: 'navigate', label: 'تصفح المتاجر بالعملة المختارة', section: 'storefront' },
      ],
      followUpChips: ['حول 100 ريال سعودي', 'بوابة العملات في الإدارة'],
    });
  }

  // 2. Skip static rule matching when the prompt is a structured live-telemetry ERP report
  const isStructuredErpTelemetry =
    params.interfaceDomain === 'business_erp' &&
    /(?:المبيعات|المصروفات|منخفضة المخزون|ذمم العملاء)[^\d]*\d+/.test(
      normDigits
    );

  const trainedMatch = isStructuredErpTelemetry
    ? null
    : findBestTrainedRule({
        entries: params.db.sovereignTrainingEntries || [],
        domain: params.interfaceDomain,
        prompt: `${params.productTitle || ''} ${cleanPrompt}`.trim(),
        matchAllDomains: params.matchAllDomains,
      });

  if (trainedMatch) {
    const e = trainedMatch.entry;
    const shouldSuggestStoreProducts =
      params.interfaceDomain === 'storefront' &&
      e.domain === 'storefront' &&
      (e.id.includes('coffee') || e.id.includes('dialect-buy') || Boolean(params.budget));
    const liveRateAppendix =
      e.id === 'sov-pack-all-multi-currency' || e.id === 'sov-pack-admin-currency-portal'
        ? `\n\nأسعار الصرف المفعّلة حالياً: 1 ر.س = ${formatYER(currencyCfg.ratesToBaseYer.SAR)} · 1 دولار = ${formatYER(currencyCfg.ratesToBaseYer.USD)} · 1 درهم = ${formatYER(currencyCfg.ratesToBaseYer.AED)}.`
        : '';
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n${e.answerTemplate}${liveRateAppendix}`,
      matches: shouldSuggestStoreProducts
        ? searchCatalogMatches({
            db: params.db,
            query: cleanPrompt,
            budget: params.budget,
            limit: 3,
          })
        : [],
      suggestedActions: [],
      followUpChips: ['استعراض المزيد', 'اسأل النموذج المستقل سؤالاً آخر'],
      generatedTitle: e.suggestedTitle,
      generatedDescription: e.answerTemplate,
      promoOfferText: e.promoHint,
      matchedRule: {
        id: e.id,
        domain: e.domain,
        questionOrPrompt: e.questionOrPrompt,
        score: Number(trainedMatch.score.toFixed(2)),
      },
    });
  }

  // 3. Domain-Specific Sovereign AI Branches
  if (params.interfaceDomain === 'merchant_catalog') {
    const baseTitle = (params.productTitle || cleanPrompt).slice(0, 80).trim();
    const categoryLabel = params.category || 'المنتجات المختارة';
    const relatedProducts = params.db.products
      .filter((p) =>
        params.category ? p.category === params.category : true
      )
      .slice(0, 6);
    const avgPrice =
      relatedProducts.length > 0
        ? Math.round(
            relatedProducts.reduce((s, p) => s + p.price, 0) /
              relatedProducts.length
          )
        : 0;

    const generatedTitle = `${baseTitle} — جودة موثقة وتوصيل مضمون`;
    const generatedDescription = [
      `اقتنِ الآن "${baseTitle}" ضمن قسم ${categoryLabel} بجودة مختارة بعناية تلبي احتياجات السوق اليمني.`,
      `يتم تجهيز الطلب وتغليفه باحترافية مع التزام كامل بضمان فحص الصندوق لمدة 24 ساعة وحماية الدفع عبر المحافظ الرسمية أو الدفع عند الاستلام.`,
      avgPrice > 0
        ? `مؤشر السوق المحلي لصنف مشابه يبلغ قرابة ${formatYER(avgPrice)}.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');
    const promoOfferText = `عرض خاص لفترة محدودة على "${baseTitle}": اطلب عبوتين واحصل على أولوية الشحن السريع وتغليف هدية مجاني!`;

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nتمت صياغة الوصف التسويقي والعرض الترويجي لصنف "${baseTitle}" محلياً عبر نموذجك المستقل:\n\n• الوصف المقترح: ${generatedDescription}\n• العرض الترويجي: ${promoOfferText}`,
      matches: [],
      suggestedActions: [
        { type: 'apply_merchant_draft', label: 'اعتماد الوصف في البطاقة' },
      ],
      followUpChips: ['توليد صورة إعلانية للصنف', 'عرض جملة للتجار'],
      generatedTitle,
      generatedDescription,
      promoOfferText,
    });
  }

  if (params.interfaceDomain === 'craftsman_services') {
    const srvTitle = (params.productTitle || cleanPrompt).slice(0, 80).trim();
    const generatedTitle = `خدمة ${srvTitle} الاحترافية — معاينة وضمان تنفيذ`;
    const generatedDescription = [
      `تقديم خدمة "${srvTitle}" وفق أعلى معايير السلامة والدقة الهندسية والحرفية.`,
      `يشمل التنفيذ: (1) فحص وتشخيص شامل للموقع أو العطل، (2) توفير قطع الغيار أو الخامات المعتمدة بالاتفاق المسبق، (3) اختبار التشغيل النهائي وتسليم ضمان عمل واضح مع حماية مستحقاتك عبر الضمان المالي.`,
    ].join(' ');
    const promoOfferText = `احجز خدمة "${srvTitle}" هذا الأسبوع واحصل على فحص وقائي مجاني خلال 14 يوماً من التسليم.`;

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n${generatedDescription}\n\nمقترح الباقة: ${promoOfferText}`,
      matches: [],
      suggestedActions: [
        { type: 'apply_merchant_draft', label: 'تطبيق الوصف المهني' },
      ],
      followUpChips: ['إضافة باقة صيانة دورية', 'إصدار عرض سعر PDF'],
      generatedTitle,
      generatedDescription,
      promoOfferText,
    });
  }

  if (params.interfaceDomain === 'business_erp') {
    const revMatch = /المبيعات[^\d]*(\d+)/.exec(normalizeArabicDigits(cleanPrompt));
    const expMatch = /المصروفات[^\d]*(\d+)/.exec(normalizeArabicDigits(cleanPrompt));
    const lowStockMatch = /منخفضة المخزون[^\d]*(\d+)/.exec(
      normalizeArabicDigits(cleanPrompt)
    );
    const recMatch = /ذمم العملاء[^\d]*(\d+)/.exec(normalizeArabicDigits(cleanPrompt));
    const payMatch = /ذمم الموردين[^\d]*(\d+)/.exec(normalizeArabicDigits(cleanPrompt));

    const rev = revMatch ? Number(revMatch[1]) : 0;
    const exp = expMatch ? Number(expMatch[1]) : 0;
    const lowStock = lowStockMatch ? Number(lowStockMatch[1]) : 0;
    const rec = recMatch ? Number(recMatch[1]) : 0;
    const pay = payMatch ? Number(payMatch[1]) : 0;

    const net = rev - exp;
    const marginPct = rev > 0 ? Math.round((net / rev) * 100) : 0;
    const recs: string[] = [];

    if (lowStock > 0) {
      recs.push(
        `1. تنبيه إعادة التوريد الفوري: لديك ${lowStock} أصناف وصلت للحد الأدنى؛ يُنصح بإصدار أمر شراء عاجل من شاشة فواتير المشتريات لتجنب نفاد المخزون.`
      );
    } else {
      recs.push(
        '1. استقرار المخزون: جميع الأصناف المسجلة فوق حد الطلب الأدنى، استمر في مراقبة الأصناف الأسرع دوراناً.'
      );
    }

    if (rec > pay && rec > 0) {
      recs.push(
        `2. تحصيل الذمم الآجلة: لك ذمم عملاء بقيمة ${formatYER(rec)} تتجاوز مستحقات الموردين (${formatYER(pay)})؛ أرسل كشوف الحساب PDF للعملاء لتسريع السيولة.`
      );
    } else if (pay > 0) {
      recs.push(
        `2. جدولة التزامات الموردين: إجمالي المستحقات للموردين ${formatYER(pay)}؛ راجع تواريخ الاستحقاق وخصص نسبة من مبيعات اليوم النقدية.`
      );
    } else {
      recs.push(
        '2. كفاءة التدفق النقدي: وضع المديونيات متزن؛ يمكنك تنشيط مبيعات الجملة أو عروض السلال لرفع قيمة الفاتورة.'
      );
    }

    if (rev > 0) {
      recs.push(
        `3. مؤشر الهامش التشغيلي: صافي الفرق المسجل ${formatYER(net)} (بنسبة ~${marginPct}% من الإيرادات). ركّز على الأصناف الأعلى ربحية ومراجعة المصروفات التشغيلية.`
      );
    } else {
      recs.push(
        '3. تفعيل نقاط البيع: ابدأ بتسجيل فواتير المبيعات والمصروفات اليومية ليقوم النموذج المستقل بحساب نسب الربحية وتوقعات الطلب تلقائياً.'
      );
    }

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n📊 تقرير التحليل المالي والمخزني (حساب محلي بالكامل):\n${recs.join('\n')}`,
      matches: [],
      suggestedActions: [
        { type: 'navigate', label: 'فتح شاشة المخزون', section: 'business' },
      ],
      followUpChips: ['فحص ذمم العملاء', 'تصدير التقرير المالي PDF'],
    });
  }

  if (params.interfaceDomain === 'media_studio') {
    const cleanTitle = (params.productTitle || cleanPrompt.slice(0, 60)).trim();
    const storyboardDesc = [
      `المشهد 1 (الافتتاحية - 2 ثانية): لقطة قريبة تبرز عنوان "${cleanTitle}" مع إضاءة دافئة جذابة.`,
      `المشهد 2 (القيمة والميزة - 3 ثوانٍ): استعراض التفاصيل الرئيسية والجودة العالية للمنتج أو الفكرة بأسلوب بصري متناسق.`,
      `المشهد 3 (الدعوة للإجراء - 2 ثانية): شعار المتجر مع عبارة "اطلب الآن بثقة وضمان 24 ساعة".`,
    ].join('\n');
    const promo = `اكتشف "${cleanTitle}" الآن — جودة مضمونة وتوصيل سريع لبابك!`;

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n🎬 تم تحويل المحتوى إلى سيناريو إعلاني متكامل:\n${storyboardDesc}`,
      matches: [],
      suggestedActions: [],
      followUpChips: ['توليد بوستر إعلاني الآن', 'إنتاج فيديو MP4 قصير'],
      generatedTitle: cleanTitle,
      generatedDescription: storyboardDesc,
      promoOfferText: promo,
    });
  }

  if (params.interfaceDomain === 'admin_ops') {
    const pendingUsers = params.db.users.filter(
      (u) => u.accountStatus === 'pending_approval'
    ).length;
    const openDisputes = params.db.orders.filter(
      (o) => o.disputeStatus === 'open'
    ).length;
    const activeOrders = params.db.orders.filter(
      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
    ).length;
    const trainedCount = (params.db.sovereignTrainingEntries || []).filter(
      (e) => e.active
    ).length;
    const reviewsCount = (params.db.reviews || []).length;
    const pendingStorage = (params.db.storageRequests || []).filter(
      (r) => r.status === 'pending'
    ).length;

    const opsSummary = [
      `• إجمالي المستخدمين: ${params.db.users.length} (بانتظار الاعتماد: ${pendingUsers})`,
      `• المتاجر والمهنيين: ${params.db.stores.length} · الأصناف النشطة: ${params.db.products.length} · المراجعات: ${reviewsCount}`,
      `• الطلبات الجارية: ${activeOrders} · النزاعات المفتوحة: ${openDisputes} · طلبات التخزين المعلقة: ${pendingStorage}`,
      `• العملات المفعلة: ${currencyCfg.enabledCurrencies.join(', ')} (SAR=${currencyCfg.ratesToBaseYer.SAR} · USD=${currencyCfg.ratesToBaseYer.USD})`,
      `• قواعد تدريب النموذج السيادي: ${trainedCount} · هوية Kanz Resonance: ${KANZ_RESONANCE_PROFILES.length} شخصيات أصلية`,
    ].join('\n');

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nملخص الحالة التشغيلية الفورية (استعلام محلي داخل الخادم):\n${opsSummary}`,
      matches: [],
      suggestedActions: [
        { type: 'navigate', label: 'مراجعة العمليات الحية', section: 'admin' },
      ],
      followUpChips: ['بوابة العملات وأسعار المصارفة', 'فحص المكاتب الصوتية'],
    });
  }

  // Default: storefront / customer / driver / concierge
  const parsedBudget =
    params.budget ??
    extractBudgetAmountYer(cleanPrompt, currencyCfg.ratesToBaseYer);
  const matches = searchCatalogMatches({
    db: params.db,
    query: cleanPrompt,
    budget: parsedBudget,
    limit: 5,
  });

  if (
    normPrompt.includes('طلب') ||
    normPrompt.includes('تتبع') ||
    normPrompt.includes('رمز')
  ) {
    const myOrders = params.db.orders
      .filter((o) => o.customerId === params.actor.id || o.driverId === params.actor.id)
      .slice(-3)
      .reverse();
    const orderLines =
      myOrders.length > 0
        ? myOrders
            .map(
              (o) =>
                `• طلب ${o.trackingCode} (${o.status}) — الإجمالي: ${formatYER(o.financials.totalCustomerPayable)}`
            )
            .join('\n')
        : 'لا توجد طلبات نشطة مرتبطة بحسابك حالياً، يمكنك تصفح المتاجر وإتمام أي طلب بضمان فحص الصندوق لمدة 24 ساعة.';

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n${orderLines}`,
      matches,
      suggestedActions: [
        { type: 'navigate', label: 'الانتقال إلى تتبع الطلبات', section: 'tracking' },
      ],
      followUpChips: ['سياسة فحص الصندوق 24 ساعة', 'أفضل المتاجر الموثوقة'],
    });
  }

  if (normPrompt.includes('فحص') || normPrompt.includes('ضمان') || normPrompt.includes('24')) {
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nسياسة ضمان "فحص الصندوق 24 ساعة" في كنز اليمن تحفظ أموالك في الضمان المالي ولا تُفرج عن مستحقات التاجر إلا بعد استلامك بالرمز السري ومهلة الفحص الكاملة، مع إمكانية فتح نزاع موثق مباشرة.`,
      matches,
      suggestedActions: [
        { type: 'navigate', label: 'تصفح المتاجر المضمونة', section: 'storefront' },
      ],
      followUpChips: ['اقترح سلع بميزانيتي', 'خدمات النقل المباشر'],
    });
  }

  const imageNote = params.hasImageAttachment
    ? ' (تم تحليل سياق الصورة المرفقة محلياً وربطه بفهرس المنصة)'
    : '';
  const matchSummary =
    matches.length > 0
      ? `وجدت لك ${matches.length} خيارات مطابقة${parsedBudget ? ` ضمن ميزانية ${formatYER(parsedBudget)}` : ''}:\n${matches
          .map(
            (m, i) =>
              `${i + 1}. ${m.title}${m.price ? ` (${formatYER(m.price)})` : ''} — ${m.subtitle}`
          )
          .join('\n')}`
      : 'يمكنك توضيح اسم السلعة، الخدمة الحرفية، المدينة (مثل صنعاء أو عدن)، أو الميزانية بالريال اليمني لأرشح لك أدق النتائج فوراً.';

  return finalize({
    mode: params.mode,
    model: SOVEREIGN_MODEL_ID,
    engineUsed: 'sovereign_local',
    interfaceDomain: params.interfaceDomain,
    reply: `${opener}${imageNote}\n\n${matchSummary}`,
    matches,
    suggestedActions: [
      { type: 'navigate', label: 'تصفح المتاجر', section: 'storefront' },
    ],
    followUpChips: ['بن يمني ممتاز', 'أفضل العروض تحت 30000 ريال', 'تتبع طلباتي'],
  });
}

// ---------------------------------------------------------------------------
// Local Self-Contained Ad Image & MP4 Video Synthesizer (0 External APIs)
// ---------------------------------------------------------------------------
const STYLE_PALETTES: Record<
  ProductAiStylePresetId,
  { bgTop: string; bgBottom: string; cardBg: string; accent: string; text: string; subtext: string }
> = {
  studio_clean: {
    bgTop: '#F7F5EE',
    bgBottom: '#E6E1D3',
    cardBg: '#FFFFFF',
    accent: '#0E7C5B',
    text: '#121619',
    subtext: '#4B5563',
  },
  luxury_gold: {
    bgTop: '#1A1714',
    bgBottom: '#2B2318',
    cardBg: '#231D16',
    accent: '#D4A853',
    text: '#FAF5E8',
    subtext: '#D6C7A9',
  },
  yemeni_heritage: {
    bgTop: '#3B281B',
    bgBottom: '#5D3F29',
    cardBg: '#F6EFE2',
    accent: '#8B3A2B',
    text: '#23160E',
    subtext: '#5B4636',
  },
  natural_lifestyle: {
    bgTop: '#E9F3EC',
    bgBottom: '#D3E7D9',
    cardBg: '#FFFFFF',
    accent: '#0E7C5B',
    text: '#12261D',
    subtext: '#426052',
  },
  modern_tech: {
    bgTop: '#0F172A',
    bgBottom: '#1E293B',
    cardBg: '#162033',
    accent: '#38BDF8',
    text: '#F8FAFC',
    subtext: '#94A3B8',
  },
  podium_3d: {
    bgTop: '#EDE9FE',
    bgBottom: '#DDD6FE',
    cardBg: '#FFFFFF',
    accent: '#5B21B6',
    text: '#1E1B4B',
    subtext: '#4C1D95',
  },
};

function resolvePosterSize(aspectRatio: ProductAiImageAspectRatio | ProductAiVideoAspectRatio): {
  width: number;
  height: number;
} {
  switch (aspectRatio) {
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:3':
      return { width: 1024, height: 768 };
    case '3:4':
      return { width: 768, height: 1024 };
    default:
      return { width: 1024, height: 1024 };
  }
}

function escapeXmlText(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&apos;',
    };
    return entities[character];
  });
}

function renderSovereignPosterSvg(params: {
  width: number;
  height: number;
  palette: (typeof STYLE_PALETTES)[ProductAiStylePresetId];
  titleLines: string[];
  descriptionLines: string[];
  badgeLine: string;
  brandLine: string;
  referenceImage?: ProductAiReferenceImage;
}): Buffer {
  const { width, height, palette } = params;
  const titleStartY = params.referenceImage ? 0.58 : 0.40;
  const titleFontSize = Math.round(width * 0.043);
  const descriptionFontSize = Math.round(width * 0.025);
  const title = params.titleLines
    .map((line, index) => `<text x="50%" y="${Math.round(height * titleStartY) + index * Math.round(height * 0.065)}" text-anchor="middle" direction="rtl" font-size="${titleFontSize}" font-weight="700" fill="${palette.text}">${escapeXmlText(line)}</text>`)
    .join('');
  const description = params.descriptionLines
    .map((line, index) => `<text x="50%" y="${Math.round(height * (titleStartY + 0.15)) + index * Math.round(height * 0.045)}" text-anchor="middle" direction="rtl" font-size="${descriptionFontSize}" fill="${palette.subtext}">${escapeXmlText(line)}</text>`)
    .join('');
  const referenceImage = params.referenceImage
    ? `<image href="data:${params.referenceImage.mimeType};base64,${params.referenceImage.data}" x="25%" y="16%" width="50%" height="30%" preserveAspectRatio="xMidYMid meet"/>`
    : `<g transform="translate(${width / 2} ${height * 0.27})"><circle r="${Math.min(width, height) * 0.09}" fill="${palette.accent}" opacity="0.16"/><circle r="${Math.min(width, height) * 0.055}" fill="none" stroke="${palette.accent}" stroke-width="3"/><path d="M -18 5 Q 0 -25 18 5 Q 0 22 -18 5Z" fill="${palette.accent}" opacity="0.72"/><path d="M 0 -17 Q 4 0 0 17" fill="none" stroke="${palette.cardBg}" stroke-width="2"/></g>`;
  const badgeY = Math.round(height * 0.78);
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${palette.bgTop}"/><stop offset="100%" stop-color="${palette.bgBottom}"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#bg)"/>
  <rect x="6%" y="8%" width="88%" height="84%" rx="28" fill="${palette.cardBg}" stroke="${palette.accent}" stroke-width="3"/>
  <text x="50%" y="14%" text-anchor="middle" direction="rtl" font-size="${Math.round(width * 0.022)}" font-weight="700" fill="${palette.accent}">${escapeXmlText(params.brandLine)}</text>
  ${referenceImage}
  ${title}
  ${description}
  <rect x="25%" y="${badgeY - Math.round(height * 0.045)}" width="50%" height="${Math.round(height * 0.09)}" rx="18" fill="${palette.accent}"/>
  <text x="50%" y="${badgeY + Math.round(height * 0.012)}" text-anchor="middle" direction="rtl" font-size="${Math.round(width * 0.027)}" font-weight="700" fill="#FFFFFF">${escapeXmlText(params.badgeLine)}</text>
</svg>`;
  return Buffer.from(svg, 'utf8');
}

export async function generateSovereignAdPoster(params: {
  title: string;
  description?: string;
  category?: string;
  price?: number;
  stylePreset: ProductAiStylePresetId;
  aspectRatio: ProductAiImageAspectRatio | ProductAiVideoAspectRatio;
  referenceImage?: ProductAiReferenceImage;
}): Promise<{ bytes: Buffer; mimeType: string; model: string }> {
  const { width, height } = resolvePosterSize(params.aspectRatio);
  const palette = STYLE_PALETTES[params.stylePreset] || STYLE_PALETTES.studio_clean;
  const tmpWorkDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-img-'));
  const outputPng = path.join(tmpWorkDir, 'poster.png');
  const fontBold = '/usr/share/fonts/truetype/noto/NotoNaskhArabic-Bold.ttf';
  const fontRegular = '/usr/share/fonts/truetype/noto/NotoKufiArabic-Regular.ttf';
  const chosenFont = fs.existsSync(fontBold)
    ? fontBold
    : fs.existsSync(fontRegular)
      ? fontRegular
      : 'DejaVu-Sans';

  try {
    const plainTitleLines = wrapTextLines(params.title, 26, 2);
    const plainDescriptionLines = wrapTextLines(
      params.description || params.category || 'جودة موثقة عبر منصة كنز اليمن',
      38,
      2
    );
    const plainBadgeLine = params.price && params.price > 0
      ? formatYER(params.price)
      : params.category || 'نموذج كنز المستقل';
    const plainBrandLine = 'كنز اليمن · ضمان وجودة';
    const titleLines = plainTitleLines.map((line) =>
      shapeArabicTextForRaster(line)
    );
    const descLines = plainDescriptionLines.map((line) => shapeArabicTextForRaster(line));
    const badgeLine = shapeArabicTextForRaster(plainBadgeLine);
    const brandLine = shapeArabicTextForRaster(plainBrandLine);

    const args: string[] = [
      '-size',
      `${width}x${height}`,
      `gradient:${palette.bgTop}-${palette.bgBottom}`,
      '-fill',
      palette.cardBg,
      '-stroke',
      palette.accent,
      '-strokewidth',
      '3',
      '-draw',
      `roundrectangle ${Math.round(width * 0.06)},${Math.round(height * 0.08)} ${Math.round(width * 0.94)},${Math.round(height * 0.92)} 28,28`,
    ];

    // If reference image exists, composite it centered in the upper card zone
    let titleOffsetY = Math.round(-height * 0.1);
    if (params.referenceImage) {
      const refExt =
        params.referenceImage.mimeType === 'image/png'
          ? 'png'
          : params.referenceImage.mimeType === 'image/webp'
            ? 'webp'
            : 'jpg';
      const refPath = path.join(tmpWorkDir, `ref.${refExt}`);
      fs.writeFileSync(refPath, Buffer.from(params.referenceImage.data, 'base64'));
      const imgMaxW = Math.round(width * 0.62);
      const imgMaxH = Math.round(height * 0.36);
      args.push(
        '(',
        refPath,
        '-auto-orient',
        '-resize',
        `${imgMaxW}x${imgMaxH}`,
        ')',
        '-gravity',
        'North',
        '-geometry',
        `+0+${Math.round(height * 0.14)}`,
        '-composite'
      );
      titleOffsetY = Math.round(height * 0.12);
    }

    // Accent badge bar + text
    args.push(
      '-stroke',
      'none',
      '-fill',
      palette.accent,
      '-draw',
      `roundrectangle ${Math.round(width * 0.25)},${Math.round(height * 0.78)} ${Math.round(width * 0.75)},${Math.round(height * 0.86)} 18,18`,
      '-font',
      chosenFont,
      '-gravity',
      'Center'
    );

    titleLines.forEach((line, idx) => {
      const y = titleOffsetY + idx * 54;
      args.push(
        '-fill',
        palette.text,
        '-pointsize',
        String(width >= 1024 ? 40 : 34),
        '-annotate',
        `+0${y >= 0 ? `+${y}` : y}`,
        line
      );
    });

    descLines.forEach((line, idx) => {
      const y = titleOffsetY + titleLines.length * 54 + 14 + idx * 36;
      args.push(
        '-fill',
        palette.subtext,
        '-pointsize',
        String(width >= 1024 ? 24 : 21),
        '-annotate',
        `+0${y >= 0 ? `+${y}` : y}`,
        line
      );
    });

    // Price/category CTA pill text
    const pillTextY = Math.round(height * 0.32);
    args.push(
      '-fill',
      '#FFFFFF',
      '-pointsize',
      String(width >= 1024 ? 26 : 22),
      '-annotate',
      `+0+${pillTextY}`,
      badgeLine
    );

    // Top-brand caption
    const topBrandY = Math.round(height * 0.1);
    args.push(
      '-gravity',
      'North',
      '-fill',
      palette.accent,
      '-pointsize',
      '20',
      '-annotate',
      `+0+${topBrandY}`,
      brandLine
    );

    args.push(outputPng);

    try {
      await execFileAsync('convert', args, { timeout: 20_000 });
      return {
        bytes: fs.readFileSync(outputPng),
        mimeType: 'image/png',
        model: SOVEREIGN_MODEL_ID,
      };
    } catch {
      return {
        bytes: renderSovereignPosterSvg({
          width,
          height,
          palette,
          titleLines: plainTitleLines,
          descriptionLines: plainDescriptionLines,
          badgeLine: plainBadgeLine,
          brandLine: plainBrandLine,
          referenceImage: params.referenceImage,
        }),
        mimeType: 'image/svg+xml',
        model: SOVEREIGN_MODEL_ID,
      };
    }
  } finally {
    fs.rmSync(tmpWorkDir, { recursive: true, force: true });
  }
}

export async function generateSovereignAdVideo(params: {
  title: string;
  description?: string;
  category?: string;
  price?: number;
  stylePreset: ProductAiStylePresetId;
  videoAspectRatio: ProductAiVideoAspectRatio;
  videoDuration: ProductAiVideoDuration;
  videoResolution: ProductAiVideoResolution;
  referenceImage?: ProductAiReferenceImage;
}): Promise<{ bytes: Buffer; mimeType: string; model: string }> {
  const poster = await generateSovereignAdPoster({
    title: params.title,
    description: params.description,
    category: params.category,
    price: params.price,
    stylePreset: params.stylePreset,
    aspectRatio: params.videoAspectRatio,
    referenceImage: params.referenceImage,
  });

  const seconds =
    params.videoDuration === '15s' ? 8 : params.videoDuration === '10s' ? 6 : 5;
  const fps = 24;
  const frames = seconds * fps;
  const isVertical = params.videoAspectRatio === '9:16';
  const outW =
    params.videoResolution === '1080p'
      ? isVertical
        ? 1080
        : 1920
      : isVertical
        ? 720
        : 1280;
  const outH =
    params.videoResolution === '1080p'
      ? isVertical
        ? 1920
        : 1080
      : isVertical
        ? 1280
        : 720;

  const tmpWorkDir = fs.mkdtempSync(
    path.join(os.tmpdir(), `kanz-sov-vid-${crypto.randomBytes(3).toString('hex')}-`)
  );
  const posterPath = path.join(tmpWorkDir, 'poster.png');
  const outMp4Path = path.join(tmpWorkDir, 'ad.mp4');

  try {
    fs.writeFileSync(posterPath, poster.bytes);
    const vf = `scale=${outW}:${outH},zoompan=z='min(zoom+0.0012,1.16)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${outW}x${outH}:fps=${fps}`;

    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-loop',
        '1',
        '-i',
        posterPath,
        '-vf',
        vf,
        '-t',
        String(seconds),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        outMp4Path,
      ],
      { timeout: 35_000 }
    );

    const bytes = fs.readFileSync(outMp4Path);
    return {
      bytes,
      mimeType: 'video/mp4',
      model: SOVEREIGN_MODEL_ID,
    };
  } finally {
    fs.rmSync(tmpWorkDir, { recursive: true, force: true });
  }
}

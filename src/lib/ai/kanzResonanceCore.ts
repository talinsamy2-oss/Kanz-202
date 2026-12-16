import type { VoiceGender, YemeniDialectRegion } from '../../types/platform';

export interface KanzResonanceProfile {
  id: 'kanz-athar' | 'kanz-masar' | 'kanz-saja';
  nameAr: string;
  gender: VoiceGender;
  dialect: YemeniDialectRegion;
  pitch: number;
  detuneCents: number;
  speechRate: number;
  warmthDb: number;
  presenceDb: number;
  bassWarmthGainDb?: number;
  lowShelfFreqHz?: number;
  highDampingGainDb?: number;
  presenceGainDb?: number;
  descriptionAr: string;
}

export const KANZ_RESONANCE_PROFILES: KanzResonanceProfile[] = [
  {
    id: 'kanz-athar',
    nameAr: 'أثر — ثقة وقرار',
    gender: 'male',
    dialect: 'yemeni_balanced',
    pitch: 0.82,
    detuneCents: -210,
    speechRate: 0.98,
    warmthDb: 3.8,
    presenceDb: 2.1,
    descriptionAr: 'عمق محسوب وإيقاع هادئ يصنع الثقة في الشراء والمال والتجارة.',
  },
  {
    id: 'kanz-masar',
    nameAr: 'مسار — حركة ودقة',
    gender: 'male',
    dialect: 'hadhrami',
    pitch: 0.76,
    detuneCents: -290,
    speechRate: 1.02,
    warmthDb: 4.2,
    presenceDb: 2.4,
    descriptionAr: 'نبرة حضرمية متزنة للأرقام والعناوين والعمليات الميدانية.',
  },
  {
    id: 'kanz-saja',
    nameAr: 'سَجى — إيحاء وسهولة',
    gender: 'female',
    dialect: 'adeni',
    pitch: 1.12,
    detuneCents: 180,
    speechRate: 1.06,
    warmthDb: 2.2,
    presenceDb: 2.6,
    descriptionAr: 'وضوح عدني مشرّق للتسوق والمقارنات والاقتراحات الإبداعية.',
  },
];

export function normalizeKanzSpeech(
  text: string,
  dialect: YemeniDialectRegion = 'yemeni_balanced'
): string {
  if (!text) return '';
  let output = text
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+/gi, 'الرابط المتاح')
    .replace(/[*_`~#•▪◦]/g, ' ') 
    .replace(/\bOTP\b/gi, 'رمز التحقق')
    .replace(/\bPIN\b/gi, 'الرمز السري')
    .replace(/\bQR\b/gi, 'كيو آر')
    .replace(/\bYER\b|ر\.ي/gi, 'ريال يمني')
    .replace(/\bSAR\b|ر\.س/gi, 'ريال سعودي')
    .replace(/\bAED\b|د\.إ/gi, 'درهم إماراتي')
    .replace(/\bUSD\b|\$/gi, 'دولار أمريكي')
    .replace(/(\d(?:[\d,.]*\d)?)\s*%/g, '$1 بالمئة')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (dialect === 'sanaani') {
    output = output
      .replace(/أهلاً?\s+وسهلاً?/g, 'حياك الله')
      .replace(/الآن/g, 'ذلحين')
      .replace(/ماذا تريد/g, 'أيش تدور');
  } else if (dialect === 'adeni') {
    output = output
      .replace(/أهلاً?\s+وسهلاً?/g, 'يا هلا ومرحبا فيك')
      .replace(/الآن/g, 'دحين')
      .replace(/ممتاز/g, 'عال العال');
  } else if (dialect === 'hadhrami') {
    output = output
      .replace(/أهلاً?\s+وسهلاً?/g, 'حياكم الله')
      .replace(/لا مشكلة/g, 'ما شي باس')
      .replace(/بالتوفيق/g, 'بارك الله في رزقكم');
  } else if (dialect === 'taizi') {
    output = output
      .replace(/شكراً لك|شكرا لك/g, 'تسلم يا طيب')
      .replace(/تحت أمرك/g, 'على الراس والعين');
  }

  return output
    .replace(/(\d[\d,]*)\s*(ريال يمني|ريال سعودي|درهم إماراتي|دولار أمريكي)/g, '$1 $2،')
    .replace(/\s*،\s*،+/g, '،')
    .replace(/\s+([.!?؟])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatKanzSpeech(
  rawReply: string,
  dialect: YemeniDialectRegion = 'yemeni_balanced',
  maxChars = 620
): string {
  const normalized = normalizeKanzSpeech(rawReply, dialect);
  if (normalized.length <= maxChars) return normalized;
  const sliced = normalized.slice(0, maxChars);
  const lastStop = Math.max(
    sliced.lastIndexOf('.'),
    sliced.lastIndexOf('!'),
    sliced.lastIndexOf('؟'),
    sliced.lastIndexOf('،')
  );
  return (lastStop > maxChars * 0.45 ? sliced.slice(0, lastStop + 1) : sliced).trim();
}

export function resolveKanzResonance(
  profileId: KanzResonanceProfile['id'],
  pitch?: number,
  speechRate?: number
): Pick<KanzResonanceProfile, 'pitch' | 'detuneCents' | 'speechRate' | 'warmthDb' | 'presenceDb' | 'bassWarmthGainDb' | 'lowShelfFreqHz' | 'highDampingGainDb' | 'presenceGainDb'> {
  const profile = KANZ_RESONANCE_PROFILES.find((item) => item.id === profileId)
    || KANZ_RESONANCE_PROFILES[0];
  return {
    pitch: typeof pitch === 'number' ? Math.min(1.4, Math.max(0.6, pitch)) : profile.pitch,
    detuneCents: profile.detuneCents,
    speechRate: typeof speechRate === 'number' ? Math.min(1.35, Math.max(0.7, speechRate)) : profile.speechRate,
    warmthDb: profile.warmthDb,
    presenceDb: profile.presenceDb,
    bassWarmthGainDb: profile.bassWarmthGainDb,
    lowShelfFreqHz: profile.lowShelfFreqHz,
    highDampingGainDb: profile.highDampingGainDb,
    presenceGainDb: profile.presenceGainDb,
  };
}

export interface KanzVoiceAudit {
  ok: boolean;
  presetCount: number;
  dialectCoverage: YemeniDialectRegion[];
  malePresetCount: number;
  femalePresetCount: number;
  summaryAr: string;
}

export function auditKanzResonance(): KanzVoiceAudit {
  const dialectCoverage = Array.from(new Set(KANZ_RESONANCE_PROFILES.map((profile) => profile.dialect)));
  const malePresetCount = KANZ_RESONANCE_PROFILES.filter((profile) => profile.gender === 'male').length;
  const femalePresetCount = KANZ_RESONANCE_PROFILES.length - malePresetCount;
  return {
    ok: KANZ_RESONANCE_PROFILES.length === 3 && dialectCoverage.length >= 3,
    presetCount: KANZ_RESONANCE_PROFILES.length,
    dialectCoverage,
    malePresetCount,
    femalePresetCount,
    summaryAr: `صوت Kanz Resonance جاهز مع ${KANZ_RESONANCE_PROFILES.length} شخصيات أصلية تغطي ${dialectCoverage.length} أنماط يمنية.`,
  };
}

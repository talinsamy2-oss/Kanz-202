import type {
  VoiceGender,
  YemeniDialectRegion,
} from '../../types/platform';

/**
 * Lahgtna-OmniVoice Core Engine:
 * Inspired by the open-source Lahgtna-OmniVoice (Oddadmix/Lahgtna-OmniVoice)
 * dialect TTS and zero-shot voice cloning framework.
 *
 * Implements:
 * 1. Phonetic dialect normalization & prosody mapping for Yemeni regional accents
 * 2. Natural rhythm & micro-pause contouring to eliminate mechanical monotony
 * 3. Timbre acoustic conditioning (formant resonance, pitch detuning, vocal tract warmth)
 */

export interface LahgtnaTimbreProfile {
  id: string;
  nameAr: string;
  gender: VoiceGender;
  dialect: YemeniDialectRegion;
  pitch: number; // 0.60 to 1.35
  detuneCents: number; // -600 to +350 cents
  speechRate: number; // 0.75 to 1.30
  bassWarmthGainDb: number; // +1.5 to +6.5 dB
  lowShelfFreqHz: number; // 140 to 220 Hz
  highDampingGainDb: number; // -4.5 to -2.0 dB
  descriptionAr: string;
}

export const LAHGTNA_OMNIVOICE_PRESETS: LahgtnaTimbreProfile[] = [
  {
    id: 'lahgtna-sanaani-elder-male',
    nameAr: 'صوت شيخ صنعاني وقور (رجالي رخيم)',
    gender: 'male',
    dialect: 'sanaani',
    pitch: 0.75,
    detuneCents: -500,
    speechRate: 0.94,
    bassWarmthGainDb: 6.0,
    lowShelfFreqHz: 160,
    highDampingGainDb: -4.0,
    descriptionAr:
      'نبرة رجالية عميقة هادئة بنغمات وقورة دافئة وصدى صدري يلغي الرتابة والتكلف، مع مخارج حروف صنعانية أصيلة.',
  },
  {
    id: 'lahgtna-hadhrami-trader-male',
    nameAr: 'صوت تاجر حضرمي رزين (رجالي متزن)',
    gender: 'male',
    dialect: 'hadhrami',
    pitch: 0.80,
    detuneCents: -385,
    speechRate: 0.95,
    bassWarmthGainDb: 5.0,
    lowShelfFreqHz: 175,
    highDampingGainDb: -3.5,
    descriptionAr:
      'نبرة رجالية موثوقة ومحسوبة الإيقاع، مثالية للمتابعة المالية والمخزون والصفقات.',
  },
  {
    id: 'lahgtna-yemeni-youth-male',
    nameAr: 'صوت كابتن يمني نشيط (رجالي شبابي)',
    gender: 'male',
    dialect: 'yemeni_balanced',
    pitch: 0.92,
    detuneCents: -144,
    speechRate: 1.06,
    bassWarmthGainDb: 3.5,
    lowShelfFreqHz: 210,
    highDampingGainDb: -3.0,
    descriptionAr:
      'نبرة رجالية حيوية وسريعة الانطلاق تناسب التوصيل والبحث الذكي والردود المباشرة.',
  },
  {
    id: 'lahgtna-adeni-noor-female',
    nameAr: 'صوت نور العدنية (نسائي مشرق ولطيف)',
    gender: 'female',
    dialect: 'adeni',
    pitch: 1.15,
    detuneCents: +240,
    speechRate: 1.02,
    bassWarmthGainDb: 1.5,
    lowShelfFreqHz: 220,
    highDampingGainDb: -2.5,
    descriptionAr:
      'نبرة أنثوية مشرقة وعفوية بلكنة عدنية لطيفة وعذبة، واضحة ومرحبة في خدمة العملاء والتسوق.',
  },
  {
    id: 'lahgtna-taizi-sara-female',
    nameAr: 'صوت سارة التعزية (نسائي ودود ومهذب)',
    gender: 'female',
    dialect: 'taizi',
    pitch: 1.10,
    detuneCents: +165,
    speechRate: 1.00,
    bassWarmthGainDb: 2.0,
    lowShelfFreqHz: 215,
    highDampingGainDb: -2.8,
    descriptionAr:
      'نبرة نسائية مهذبة ومتأنية بنطق تعزي فصيح وودود، ممتازة لتنسيق المهن والخدمات.',
  },
];

/**
 * Phonetic prosody rules:
 * Replaces stiff classical phraseology with natural Yemeni conversational rhythms,
 * inserting breath micro-pauses (،) so the speech sounds like a live human speaking
 * rather than a rapid, mechanical robot.
 */
export function normalizeLahgtnaPhonetics(
  text: string,
  dialect: YemeniDialectRegion = 'yemeni_balanced'
): string {
  if (!text || typeof text !== 'string') return '';

  let out = text
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip redundant diacritics
    .replace(/\s+/g, ' ')
    .trim();

  // Dialect-specific phonetic naturalizations
  if (dialect === 'sanaani') {
    out = out
      .replace(/\bماذا تريد\b/g, 'أيش تدور،')
      .replace(/\bماذا تحتاج\b/g, 'أيش تشتي يا غالي،')
      .replace(/\bالآن\b/g, 'ذلحين')
      .replace(/\bكثيراً\b/g, 'خيرات')
      .replace(/\bجميل جداً\b/g, 'حالي قوي')
      .replace(/\bأهلاً وسهلاً\b/g, 'حياك الله يا غالي،');
  } else if (dialect === 'adeni') {
    out = out
      .replace(/\bماذا تريد\b/g, 'إيش تحب،')
      .replace(/\bالآن\b/g, 'دحين')
      .replace(/\bممتاز\b/g, 'عال العال')
      .replace(/\bأهلاً وسهلاً\b/g, 'يا هلا ومرحبا فيك،')
      .replace(/\bبكل سرور\b/g, 'من عيوني يا طيب،');
  } else if (dialect === 'hadhrami') {
    out = out
      .replace(/\bأهلاً وسهلاً\b/g, 'حياكم الله يا الحبيب،')
      .replace(/\bلا مشكلة\b/g, 'ما شي باس،')
      .replace(/\bحسناً\b/g, 'توكل على الله،')
      .replace(/\bبالتوفيق\b/g, 'بارك الله في رزقكم،');
  } else if (dialect === 'taizi') {
    out = out
      .replace(/\bأهلاً وسهلاً\b/g, 'حيا ومرحبا بكم،')
      .replace(/\bشكراً لك\b/g, 'تسلم يا طيب،')
      .replace(/\bتحت أمرك\b/g, 'على الراس والعين،');
  }

  // Insert natural breath pauses at major conjunctions and numbers
  out = out
    .replace(/(?<=[^\s])\s+(و|أو|ثم|لكن|علماً بأن|حيث أن)\s+/g, '، $1 ')
    .replace(/(\d+)\s*(ريال|ر\.ي|دينار)/g, ' $1 $2، ')
    .replace(/([.!?])\s*/g, '$1\n')
    .replace(/\s*،\s*،+/g, '، ')
    .replace(/\s+/g, ' ')
    .trim();

  return out;
}

/**
 * Calculates timbre acoustic parameters for a given gender, pitch, and rate
 */
export function resolveLahgtnaTimbre(
  gender: VoiceGender,
  targetPitch?: number,
  targetRate?: number
): {
  pitch: number;
  detuneCents: number;
  speechRate: number;
  bassWarmthGainDb: number;
  lowShelfFreqHz: number;
  highDampingGainDb: number;
} {
  const isMale = gender === 'male';
  const pitch =
    typeof targetPitch === 'number' && Number.isFinite(targetPitch)
      ? Math.min(1.45, Math.max(0.55, targetPitch))
      : isMale
        ? 0.76
        : 1.14;

  const detuneCents = Math.round(1200 * Math.log2(pitch));
  const speechRate =
    typeof targetRate === 'number' && Number.isFinite(targetRate)
      ? Math.min(1.35, Math.max(0.7, targetRate))
      : isMale
        ? 0.96
        : 1.02;

  return {
    pitch,
    detuneCents,
    speechRate,
    bassWarmthGainDb: isMale ? 5.8 : 1.8,
    lowShelfFreqHz: isMale ? 165 : 220,
    highDampingGainDb: -3.5,
  };
}

import type { YemeniDialectRegion } from '../types/platform';

export type KanzReplyTone = 'warm' | 'reassuring' | 'celebratory' | 'neutral';
export type KanzVoiceProfileId = 'yemeni_warm' | 'formal_arabic' | 'empathetic_support';

export interface KanzVoiceProfile {
  id: KanzVoiceProfileId;
  label: string;
  dialect: YemeniDialectRegion;
  language: string;
  speechRate: number;
  pitch: number;
  speechEngine: 'native_neural' | 'kanz_resonance';
  stylePrompt: string;
}

export const KANZ_VOICE_PROFILES: Record<KanzVoiceProfileId, KanzVoiceProfile> = {
  yemeni_warm: {
    id: 'yemeni_warm',
    label: 'يمنية ترحيبية دافئة',
    dialect: 'yemeni_balanced',
    language: 'ar-YE',
    speechRate: 0.96,
    pitch: 1.02,
    speechEngine: 'kanz_resonance',
    stylePrompt: 'تحدث بلهجة يمنية متوازنة ودافئة، واضحة ومختصرة، دون مبالغة في المفردات المحلية.',
  },
  formal_arabic: {
    id: 'formal_arabic',
    label: 'عربية فصحى احترافية',
    dialect: 'yemeni_balanced',
    language: 'ar-SA',
    speechRate: 1,
    pitch: 0.98,
    speechEngine: 'native_neural',
    stylePrompt: 'تحدث بالعربية الفصحى المهنية، بوضوح وهدوء وبجمل موجزة.',
  },
  empathetic_support: {
    id: 'empathetic_support',
    label: 'دعم عملاء متعاطف',
    dialect: 'yemeni_balanced',
    language: 'ar-YE',
    speechRate: 0.92,
    pitch: 1.04,
    speechEngine: 'kanz_resonance',
    stylePrompt: 'تحدث بتعاطف وصبر وبلهجة يمنية متوازنة، اعترف بمشاعر العميل وقدم خطوة عملية واضحة.',
  },
};

export const DEFAULT_KANZ_VOICE_PROFILE: KanzVoiceProfileId = 'yemeni_warm';
export const KANZ_VOICE_CONFIG = KANZ_VOICE_PROFILES[DEFAULT_KANZ_VOICE_PROFILE];

export function getKanzVoiceProfile(id?: KanzVoiceProfileId): KanzVoiceProfile {
  return KANZ_VOICE_PROFILES[id || DEFAULT_KANZ_VOICE_PROFILE];
}

export const KANZ_TONE_STYLE: Record<KanzReplyTone, string> = {
  warm: 'ودودة وقريبة من المستمع، بلهجة يمنية متوازنة.',
  reassuring: 'هادئة ومطمئنة، وتشرح الخطوة التالية بوضوح.',
  celebratory: 'مبتهجة باعتدال عند إتمام طلب أو نجاح خطوة.',
  neutral: 'واضحة ومباشرة دون مبالغة.',
};

export function resolveKanzReplyTone(text: string): KanzReplyTone {
  if (/مبروك|تم بنجاح|أحسنت|رائع|وصل طلبك/.test(text)) return 'celebratory';
  if (/مشكلة|تعذر|خطأ|تأخير|قلق|آسف|نعتذر/.test(text)) return 'reassuring';
  if (/كيف|ممكن|أحتاج|أريد|مرحبا|السلام عليكم/.test(text)) return 'warm';
  return 'neutral';
}
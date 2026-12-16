import type { YemeniDialectRegion } from '../types/platform';
import type {
  AiActionSuggestion,
  AiConversationTurn,
  AiMatchedItem,
} from '../utils/kanzAiHelpers';
import {
  getKanzVoiceProfile,
  KANZ_TONE_STYLE,
  resolveKanzReplyTone,
  type KanzVoiceProfileId,
  type KanzReplyTone,
} from '../config/voiceConfig';
import { invokeInterfaceAiAssistant } from '../lib/ai/privateModelCore';
import { auth, db } from '../firebase';
import { signInAnonymously } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';

export interface KanzVoiceConversationOptions {
  personaId?: string;
  dialect?: YemeniDialectRegion;
  profileId?: KanzVoiceProfileId;
  history?: AiConversationTurn[];
  signal?: AbortSignal;
}

export interface KanzVoiceConversationReply {
  reply: string;
  spokenReply: string;
  tone: KanzReplyTone;
  stylePrompt: string;
  suggestions: string[];
  matches: AiMatchedItem[];
  suggestedActions: AiActionSuggestion[];
}

export async function converseWithKanzVoice(
  prompt: string,
  options: KanzVoiceConversationOptions = {}
): Promise<KanzVoiceConversationReply> {
  const cleanPrompt = prompt.trim().slice(0, 1200);
  if (cleanPrompt.length < 2) {
    throw new Error('قل أو اكتب سؤالك أولاً.');
  }
  const profile = getKanzVoiceProfile(options.profileId);
  const mode = /ابحث|دور لي|أبحث|وين ألقى|اقترح|منتج|متجر|سعر/.test(cleanPrompt)
    ? 'semantic_search'
    : 'voice_chat';
  const directedPrompt = [
    'أنت مساعد كنز اليمن لخدمة العملاء والتسوق داخل التطبيق.',
    `أسلوب الرد الصوتي: ${profile.stylePrompt}`,
    'أجب بالعربية المناسبة للعميل وباختصار يصلح للنطق، عادة جملتان كحد أقصى. لا تخترع حالة طلب أو توفر منتج. إذا لم تتوفر المعلومة فقل ذلك بوضوح.',
    `طلب العميل: ${cleanPrompt}`,
  ].join('\n');

  const response = await invokeInterfaceAiAssistant({
    interfaceDomain: 'storefront',
    mode,
    prompt: directedPrompt,
    personaId: options.personaId,
    history: options.history?.slice(-8).map((turn) => ({
      role: turn.role,
      text: turn.text,
    })),
    signal: options.signal,
  });
  const reply = response.reply.trim();
  const spokenReply = (response.spokenReply || reply).trim().slice(0, 480);
  const tone = resolveKanzReplyTone(spokenReply);
  const dialect = options.dialect || profile.dialect;

  return {
    reply,
    spokenReply,
    tone,
    stylePrompt: `${profile.stylePrompt} ${KANZ_TONE_STYLE[tone]} اللهجة: ${dialect}.`,
    suggestions: response.followUpChips || [],
    matches: response.matches || [],
    suggestedActions: response.suggestedActions || [],
  };
}

export async function saveKanzVoiceSession(
  sessionId: string,
  turns: AiConversationTurn[]
): Promise<boolean> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(sessionId)) return false;
  const safeTurns = turns.slice(-16).map((turn) => ({
    role: turn.role === 'model' ? 'model' : 'user',
    text: turn.text.trim().slice(0, 1200),
  }));
  try {
    const firebaseUser = auth.currentUser || (await signInAnonymously(auth)).user;
    await setDoc(
      doc(db, 'users', firebaseUser.uid, 'voiceSessions', sessionId),
      { turns: safeTurns, updatedAt: serverTimestamp() },
      { merge: true }
    );
    return true;
  } catch {
    try {
      window.localStorage.setItem(
        'kanz_voice_session_v1',
        JSON.stringify({ sessionId, turns: safeTurns, updatedAt: new Date().toISOString() })
      );
      return true;
    } catch {
      return false;
    }
  }
}
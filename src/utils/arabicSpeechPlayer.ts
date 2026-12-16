import type {
  GeminiPrebuiltVoiceName,
  VoiceGender,
  VoiceSpeechEngine,
  YemeniDialectRegion,
} from '../types/platform';
import {
  normalizeLahgtnaPhonetics,
  resolveLahgtnaTimbre,
} from '../lib/ai/lahgtnaOmniVoiceCore';

export interface AiTtsCapabilities {
  aiConfigured: boolean;
  ttsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  arabicFallbackAvailable: boolean;
  checkedAt: number;
}

export interface ArabicSpeechRequest {
  text: string;
  personaId?: string;
  voiceName?: GeminiPrebuiltVoiceName;
  dialect?: YemeniDialectRegion;
  stylePrompt?: string;
  ttsModel?: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  speechRate?: number;
  pitch?: number; // 0.60 (deep male) to 1.35 (bright female)
  gender?: VoiceGender; // 'male' | 'female'
  speechEngine?: VoiceSpeechEngine; // 'lahgtna_omnivoice' | 'auto_hybrid' | 'native_neural' | 'dsp_acoustic'
  preferGeminiNeural?: boolean;
  signal?: AbortSignal;
  onStart?: (
    engine:
      | 'lahgtna_omnivoice'
      | 'gemini_neural'
      | 'arabic_cloud_tts'
      | 'browser_speech'
      | 'dsp_acoustic'
  ) => void;
  onEnded?: () => void;
  onAudioElement?: (audio: HTMLAudioElement | null) => void;
}

export interface ArabicSpeechResult {
  engine:
    | 'lahgtna_omnivoice'
    | 'gemini_neural'
    | 'arabic_cloud_tts'
    | 'browser_speech'
    | 'dsp_acoustic';
  clipsCount: number;
  durationSeconds: number;
}

export function getStoredVoiceSpeed(): number {
  if (typeof window === 'undefined') return 1.0;
  try {
    const raw = window.localStorage.getItem('kanz_voice_speed_pref');
    if (raw) {
      const val = parseFloat(raw);
      if (Number.isFinite(val) && val >= 0.65 && val <= 1.4) {
        return Number(val.toFixed(2));
      }
    }
  } catch {
    // ignore
  }
  return 1.0;
}

export function setStoredVoiceSpeed(speed: number): void {
  if (typeof window === 'undefined') return;
  try {
    const safe = Math.min(1.4, Math.max(0.65, Number(speed.toFixed(2))));
    window.localStorage.setItem('kanz_voice_speed_pref', safe.toString());
  } catch {
    // ignore
  }
}

let cachedCapabilities: AiTtsCapabilities | null = null;
let capabilitiesInFlight: Promise<AiTtsCapabilities> | null = null;
let sharedAudioCtx: AudioContext | null = null;

function getSessionToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (
      window.localStorage.getItem('kanz_session_token') ||
      window.localStorage.getItem('wasla_session_token') ||
      ''
    ).trim();
  } catch {
    return '';
  }
}

export function resetAiCapabilitiesCache(): void {
  cachedCapabilities = null;
  capabilitiesInFlight = null;
}

export async function checkAiTtsCapabilities(
  forceRefresh = false
): Promise<AiTtsCapabilities> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedCapabilities &&
    now - cachedCapabilities.checkedAt < 60_000
  ) {
    return cachedCapabilities;
  }
  if (!forceRefresh && capabilitiesInFlight) {
    return capabilitiesInFlight;
  }

  capabilitiesInFlight = (async () => {
    try {
      const headers: Record<string, string> = {};
      const token = getSessionToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/ai/status', {
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        return {
          aiConfigured: false,
          ttsModel: 'gemini-3.8-flash-tts',
          arabicFallbackAvailable: true,
          checkedAt: Date.now(),
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        aiConfigured?: boolean;
        ttsModel?: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
        arabicFallbackAvailable?: boolean;
      };
      const caps: AiTtsCapabilities = {
        aiConfigured: Boolean(data.aiConfigured),
        ttsModel:
          data.ttsModel === 'gemini-3.8-flash-lite-tts'
            ? 'gemini-3.8-flash-lite-tts'
            : 'gemini-3.8-flash-tts',
        arabicFallbackAvailable: data.arabicFallbackAvailable !== false,
        checkedAt: Date.now(),
      };
      cachedCapabilities = caps;
      return caps;
    } catch {
      return {
        aiConfigured: false,
        ttsModel: 'gemini-3.8-flash-tts',
        arabicFallbackAvailable: true,
        checkedAt: Date.now(),
      };
    } finally {
      capabilitiesInFlight = null;
    }
  })();

  return capabilitiesInFlight;
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const binary = window.atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function base64ToBlobUrl(base64: string, mimeType: string): {
  url: string;
  revoke: () => void;
} {
  try {
    const bytesBuffer = base64ToArrayBuffer(base64);
    const blob = new Blob([bytesBuffer], { type: mimeType || 'audio/mpeg' });
    const objectUrl = URL.createObjectURL(blob);
    return {
      url: objectUrl,
      revoke: () => URL.revokeObjectURL(objectUrl),
    };
  } catch {
    return {
      url: `data:${mimeType || 'audio/mpeg'};base64,${base64}`,
      revoke: () => {},
    };
  }
}

/**
 * Advanced Web Audio DSP Engine:
 * Applies pitch-shifting (via source.detune in cents) and dual-shelf equalization
 * to give male voices rich, warm chest resonance and smooth out high-frequency digital screech.
 */
async function playAudioClipsWithDsp(params: {
  clips: string[];
  playbackRate: number;
  pitch: number;
  gender: VoiceGender;
  detuneCents?: number;
  bassWarmthGainDb?: number;
  lowShelfFreqHz?: number;
  highDampingGainDb?: number;
  signal?: AbortSignal;
  onStart?: () => void;
  onEnded?: () => void;
}): Promise<number> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }

  let totalDuration = 0;
  const effectivePitch = Math.min(1.45, Math.max(0.55, params.pitch));
  const detuneCents =
    typeof params.detuneCents === 'number'
      ? params.detuneCents
      : Math.round(1200 * Math.log2(effectivePitch));
  const isMale = params.gender === 'male' || effectivePitch < 0.95;

  const lowShelfFreq = params.lowShelfFreqHz ?? (isMale ? 165 : 220);
  const lowShelfGain = params.bassWarmthGainDb ?? (isMale ? 5.8 : 1.8);
  const highShelfDamping = params.highDampingGainDb ?? -3.5;

  for (let i = 0; i < params.clips.length; i += 1) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const rawBuf = base64ToArrayBuffer(params.clips[i]);
    const audioBuffer = await ctx.decodeAudioData(rawBuf.slice(0));

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;

      // Apply Pitch Detuning
      if (typeof source.detune !== 'undefined') {
        source.detune.value = detuneCents;
      }
      source.playbackRate.value = Math.min(1.35, Math.max(0.7, params.playbackRate || 1.0));

      // Warmth & Equalization Filter (Removes robotic / screechy tone)
      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = lowShelfFreq;
      lowShelf.gain.value = lowShelfGain;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = 'highshelf';
      highShelf.frequency.value = 3600; // Hz
      highShelf.gain.value = highShelfDamping;

      // Connect DSP chain: source -> lowShelf -> highShelf -> destination
      source.connect(lowShelf);
      lowShelf.connect(highShelf);
      highShelf.connect(ctx.destination);
      highShelf.connect(ctx.destination);

      const cleanup = () => {
        try {
          source.stop();
          source.disconnect();
          lowShelf.disconnect();
          highShelf.disconnect();
        } catch {
          // ignore
        }
      };

      const finishOk = () => {
        if (settled) return;
        settled = true;
        totalDuration += audioBuffer.duration / (params.playbackRate || 1.0);
        resolve();
      };

      const finishErr = (err: unknown) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const onAbort = () => {
        cleanup();
        finishErr(new DOMException('Aborted', 'AbortError'));
      };

      source.onended = () => {
        cleanup();
        finishOk();
      };

      params.signal?.addEventListener('abort', onAbort, { once: true });

      try {
        source.start(0);
        if (i === 0) params.onStart?.();
      } catch (err) {
        finishErr(err);
      }
    });
  }

  params.onEnded?.();
  return totalDuration;
}

/**
 * Fallback audio element player when Web Audio DSP cannot decode the buffer
 */
async function playAudioClipsFallback(params: {
  clips: string[];
  mimeType: string;
  playbackRate: number;
  signal?: AbortSignal;
  onStart?: () => void;
  onAudioElement?: (audio: HTMLAudioElement | null) => void;
}): Promise<number> {
  let totalDuration = 0;

  for (let i = 0; i < params.clips.length; i += 1) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const { url, revoke } = base64ToBlobUrl(params.clips[i], params.mimeType);
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.preservesPitch = true;
    audio.playbackRate = Math.min(1.25, Math.max(0.8, params.playbackRate || 1.0));
    params.onAudioElement?.(audio);

    try {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const finishOk = () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve();
        };
        const finishErr = (err: unknown) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(err);
        };
        const onAbort = () => {
          try {
            audio.pause();
            audio.src = '';
          } catch {
            // ignore
          }
          finishErr(new DOMException('Aborted', 'AbortError'));
        };
        const onEnded = () => {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            totalDuration += audio.duration;
          }
          finishOk();
        };
        const onError = () => {
          finishErr(new Error('تعذر تشغيل مقطع الصوت في المتصفح.'));
        };
        const onPlay = () => {
          if (i === 0) params.onStart?.();
        };
        const cleanup = () => {
          audio.removeEventListener('ended', onEnded);
          audio.removeEventListener('error', onError);
          audio.removeEventListener('play', onPlay);
          params.signal?.removeEventListener('abort', onAbort);
        };

        audio.addEventListener('ended', onEnded);
        audio.addEventListener('error', onError);
        audio.addEventListener('play', onPlay);
        params.signal?.addEventListener('abort', onAbort);

        audio.play().catch(finishErr);
      });
    } finally {
      if (params.onAudioElement) {
        params.onAudioElement(null);
      }
      revoke();
    }
  }

  return totalDuration;
}

/**
 * Rich Browser Arabic Speech Synthesis with Gender Selection & Pitch/Rate modulation
 */
function tryBrowserArabicSpeech(params: {
  text: string;
  rate: number;
  pitch: number;
  gender: VoiceGender;
  signal?: AbortSignal;
  onStart?: () => void;
  onEnded?: () => void;
}): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const voices = window.speechSynthesis.getVoices();
  const arVoices = voices.filter(
    (v) =>
      v.lang.toLowerCase().startsWith('ar') ||
      v.name.toLowerCase().includes('arabic') ||
      v.name.includes('عربي')
  );
  if (arVoices.length === 0) {
    return false;
  }

  // Filter voices according to desired gender (Male vs Female)
  const isMale = params.gender === 'male';
  const maleKeywords = ['naayf', 'shakir', 'maged', 'tarik', 'hamed', 'male', 'ar-ye', 'ar-sa'];
  const femaleKeywords = ['hoda', 'laila', 'mariam', 'zariyah', 'female', 'ar-xa'];

  let matchedVoice = arVoices.find((v) => {
    const nameLower = v.name.toLowerCase();
    if (isMale) {
      return maleKeywords.some((kw) => nameLower.includes(kw));
    }
    return femaleKeywords.some((kw) => nameLower.includes(kw));
  });

  if (!matchedVoice) {
    matchedVoice = arVoices[0];
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(params.text.slice(0, 480));
    utterance.lang = matchedVoice.lang || 'ar-SA';
    utterance.voice = matchedVoice;
    
    // Explicit Pitch & Rate modulation
    // Setting pitch to 0.70-0.80 lowers the formant to a rich masculine tone!
    utterance.pitch = Math.min(1.4, Math.max(0.55, params.pitch));
    utterance.rate = Math.min(1.3, Math.max(0.7, params.rate || 1.0));

    utterance.onstart = () => params.onStart?.();
    utterance.onend = () => params.onEnded?.();
    utterance.onerror = () => params.onEnded?.();
    params.signal?.addEventListener(
      'abort',
      () => {
        window.speechSynthesis.cancel();
      },
      { once: true }
    );
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export async function playArabicSpeech(
  req: ArabicSpeechRequest
): Promise<ArabicSpeechResult> {
  const rawText = req.text.trim().slice(0, 650);
  if (rawText.length < 2) {
    throw new Error('النص قصير جداً للنطق الصوتي.');
  }

  const cleanText = normalizeLahgtnaPhonetics(rawText, req.dialect);

  const resolvedGender: VoiceGender =
    req.gender ||
    (req.voiceName === 'Kore' || req.voiceName === 'Zephyr' ? 'female' : 'male');

  const resolvedPitch =
    typeof req.pitch === 'number' && Number.isFinite(req.pitch)
      ? req.pitch
      : resolvedGender === 'female'
        ? 1.14
        : 0.76;

  const resolvedRate =
    typeof req.speechRate === 'number' && Number.isFinite(req.speechRate)
      ? req.speechRate
      : getStoredVoiceSpeed();

  const timbre = resolveLahgtnaTimbre(resolvedGender, resolvedPitch, resolvedRate);

  // If the user selected Native Neural Speech Synthesis explicitly
  if (req.speechEngine === 'native_neural') {
    const browserSpoke = tryBrowserArabicSpeech({
      text: cleanText,
      rate: timbre.speechRate,
      pitch: timbre.pitch,
      gender: resolvedGender,
      signal: req.signal,
      onStart: () => req.onStart?.('browser_speech'),
      onEnded: req.onEnded,
    });
    if (browserSpoke) {
      return {
        engine: 'browser_speech',
        clipsCount: 1,
        durationSeconds: 0,
      };
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getSessionToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  // Fetch synthesized Arabic audio clips from server
  try {
    const res = await fetch('/api/ai/tts/arabic', {
      method: 'POST',
      credentials: 'include',
      headers,
      signal: req.signal,
      body: JSON.stringify({
        text: cleanText,
        personaId: req.personaId,
        dialect: req.dialect,
        speechRate: timbre.speechRate,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      audioBase64?: string;
      clips?: string[];
      mimeType?: string;
      error?: string;
    };

    if (res.ok && (Array.isArray(data.clips) || data.audioBase64)) {
      const clips =
        Array.isArray(data.clips) && data.clips.length > 0
          ? data.clips
          : data.audioBase64
            ? [data.audioBase64]
            : [];

      if (clips.length > 0) {
        // Attempt Lahgtna-OmniVoice DSP pitch & warmth processing first
        try {
          const durationSeconds = await playAudioClipsWithDsp({
            clips,
            playbackRate: timbre.speechRate,
            pitch: timbre.pitch,
            gender: resolvedGender,
            detuneCents: timbre.detuneCents,
            bassWarmthGainDb: timbre.bassWarmthGainDb,
            lowShelfFreqHz: timbre.lowShelfFreqHz,
            highDampingGainDb: timbre.highDampingGainDb,
            signal: req.signal,
            onStart: () => req.onStart?.('lahgtna_omnivoice'),
            onEnded: req.onEnded,
          });
          return {
            engine: 'lahgtna_omnivoice',
            clipsCount: clips.length,
            durationSeconds,
          };
        } catch {
          // If Web Audio AudioContext decode fails in some restrictive environment, fall back to Audio Element
          const durationSeconds = await playAudioClipsFallback({
            clips,
            mimeType: data.mimeType || 'audio/mpeg',
            playbackRate: timbre.speechRate,
            signal: req.signal,
            onStart: () => req.onStart?.('arabic_cloud_tts'),
            onAudioElement: req.onAudioElement,
          });
          req.onEnded?.();
          return {
            engine: 'arabic_cloud_tts',
            clipsCount: clips.length,
            durationSeconds,
          };
        }
      }
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
  }

  // Fallback to rich browser speech synthesis with Lahgtna timbre modulation
  const browserSpoke = tryBrowserArabicSpeech({
    text: cleanText,
    rate: timbre.speechRate,
    pitch: timbre.pitch,
    gender: resolvedGender,
    signal: req.signal,
    onStart: () => req.onStart?.('browser_speech'),
    onEnded: req.onEnded,
  });
  if (browserSpoke) {
    return {
      engine: 'browser_speech',
      clipsCount: 1,
      durationSeconds: 0,
    };
  }

  req.onEnded?.();
  throw new Error('تعذر تشغيل الصوت العربي على هذا المتصفح.');
}

export const speakArabicText = playArabicSpeech;

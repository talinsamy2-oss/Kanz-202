// Local Audio Cache for Gemini Voices & Gemini Live Audio Sessions
// Stores generated neural WAV and MP3 audio buffers locally in-memory and sessionStorage

export interface CachedAudioEntry {
  base64: string;
  engine?: string;
  mimeType?: string;
}

const LOCAL_AUDIO_CACHE_MAP = new Map<string, string>();
const MAX_CACHE_ENTRIES = 50;

function decodeCacheEntry(raw: string): CachedAudioEntry | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<CachedAudioEntry>;
      if (typeof parsed.base64 === 'string' && parsed.base64.trim().length > 0) {
        return {
          base64: parsed.base64.trim(),
          engine: typeof parsed.engine === 'string' ? parsed.engine : undefined,
          mimeType: typeof parsed.mimeType === 'string' ? parsed.mimeType : undefined,
        };
      }
    } catch {
      return null;
    }
  }
  return { base64: trimmed };
}

export function getLocalCachedAudioEntry(cacheKey: string): CachedAudioEntry | null {
  const normKey = String(cacheKey || '').trim();
  if (!normKey) return null;
  if (LOCAL_AUDIO_CACHE_MAP.has(normKey)) {
    return decodeCacheEntry(LOCAL_AUDIO_CACHE_MAP.get(normKey)!);
  }
  if (typeof window !== 'undefined') {
    try {
      const stored = window.sessionStorage.getItem(`kanz_audio_cache_${normKey}`);
      if (stored) {
        LOCAL_AUDIO_CACHE_MAP.set(normKey, stored);
        return decodeCacheEntry(stored);
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export function getLocalCachedAudio(cacheKey: string): string | null {
  return getLocalCachedAudioEntry(cacheKey)?.base64 || null;
}

export function setLocalCachedAudio(
  cacheKey: string,
  audioBase64: string,
  meta?: { engine?: string; mimeType?: string }
): void {
  const normKey = String(cacheKey || '').trim();
  const val = String(audioBase64 || '').trim();
  if (!normKey || !val) return;

  const serialized = meta?.engine || meta?.mimeType
    ? JSON.stringify({
        base64: val,
        engine: meta.engine,
        mimeType: meta.mimeType,
      })
    : val;

  if (LOCAL_AUDIO_CACHE_MAP.size >= MAX_CACHE_ENTRIES) {
    const firstKey = LOCAL_AUDIO_CACHE_MAP.keys().next().value;
    if (firstKey) LOCAL_AUDIO_CACHE_MAP.delete(firstKey);
  }
  LOCAL_AUDIO_CACHE_MAP.set(normKey, serialized);

  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(`kanz_audio_cache_${normKey}`, serialized);
    } catch {
      // ignore storage limits
    }
  }
}

export function clearLocalAudioCache(): void {
  LOCAL_AUDIO_CACHE_MAP.clear();
  if (typeof window !== 'undefined') {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith('kanz_audio_cache_')) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      // ignore
    }
  }
}


/**
 * Azure Neural TTS for Yemeni Arabic (ar-YE).
 * Uses the official REST Speech Synthesis endpoint (no heavy SDK dependency).
 * Voices: ar-YE-MaryamNeural (female), ar-YE-SalehNeural (male).
 *
 * Environment:
 *   AZURE_SPEECH_KEY     – Cognitive Services / Speech subscription key
 *   AZURE_SPEECH_REGION  – e.g. "eastus", "westeurope", "uaenorth"
 *   AZURE_SPEECH_VOICE   – optional override, default "ar-YE-MaryamNeural"
 */

import crypto from 'node:crypto';

export const AZURE_YE_VOICES = {
  female: 'ar-YE-MaryamNeural',
  male: 'ar-YE-SalehNeural',
} as const;

export type AzureYeVoice = (typeof AZURE_YE_VOICES)[keyof typeof AZURE_YE_VOICES];

export function isAzureSpeechConfigured(): boolean {
  const key = process.env.AZURE_SPEECH_KEY?.trim();
  const region = process.env.AZURE_SPEECH_REGION?.trim();
  return Boolean(key && region);
}

export function getAzureSpeechStatus(): {
  available: boolean;
  region: string | null;
  defaultVoice: string;
  engineLabelAr: string;
} {
  const available = isAzureSpeechConfigured();
  const region = process.env.AZURE_SPEECH_REGION?.trim() || null;
  const defaultVoice =
    process.env.AZURE_SPEECH_VOICE?.trim() || AZURE_YE_VOICES.female;
  return {
    available,
    region,
    defaultVoice,
    engineLabelAr: available
      ? `محرك Azure العصبي اليمني (ar-YE – ${defaultVoice})`
      : 'محرك Azure غير مُعدّ؛ أضف AZURE_SPEECH_KEY و AZURE_SPEECH_REGION',
  };
}

function resolveVoice(preferred?: string | null): AzureYeVoice {
  const raw =
    preferred?.trim() ||
    process.env.AZURE_SPEECH_VOICE?.trim() ||
    AZURE_YE_VOICES.female;
  if (raw === AZURE_YE_VOICES.male || raw.toLowerCase().includes('saleh')) {
    return AZURE_YE_VOICES.male;
  }
  return AZURE_YE_VOICES.female;
}

/**
 * Synthesize Arabic text with Azure ar-YE neural voice.
 * Returns base64-encoded WAV (or null on failure).
 * Uses SSML for natural rate / prosody control.
 */
export async function synthesizeAzureYeWav(params: {
  text: string;
  speechRate?: number;
  voice?: string | null;
  timeoutMs?: number;
}): Promise<{
  wavBase64: string;
  voiceUsed: AzureYeVoice;
  mimeType: 'audio/wav';
} | null> {
  if (!isAzureSpeechConfigured()) return null;

  const key = process.env.AZURE_SPEECH_KEY!.trim();
  const region = process.env.AZURE_SPEECH_REGION!.trim();
  const voice = resolveVoice(params.voice);

  const cleanText = params.text
    .replace(/[\r\n]+/g, ' ')
    .replace(/[•▪◦*_`~#|<>{}[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 800);

  if (cleanText.length < 2) return null;

  const rate =
    typeof params.speechRate === 'number' && Number.isFinite(params.speechRate)
      ? Math.min(1.35, Math.max(0.7, params.speechRate))
      : 1.0;

  // Azure prosody rate is percentage relative to default (e.g. +10% or -5%)
  const ratePercent = Math.round((rate - 1) * 100);
  const rateAttr =
    ratePercent === 0
      ? '1.0'
      : ratePercent > 0
        ? `+${ratePercent}%`
        : `${ratePercent}%`;

  // Escape XML special chars for SSML
  const escaped = cleanText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

  const ssml = `<?xml version="1.0" encoding="UTF-8"?>
<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ar-YE">
  <voice name="${voice}">
    <prosody rate="${rateAttr}">
      ${escaped}
    </prosody>
  </voice>
</speak>`;

  const endpoint = `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`;
  const timeoutMs = params.timeoutMs ?? 12_000;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm',
        'User-Agent': 'KanzAlYemen-TTS/1.0',
      },
      body: ssml,
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!res.ok) {
      // Soft-fail; caller will fall back
      return null;
    }

    const arrayBuf = await res.arrayBuffer();
    if (!arrayBuf || arrayBuf.byteLength < 256) return null;

    const wavBase64 = Buffer.from(arrayBuf).toString('base64');
    return {
      wavBase64,
      voiceUsed: voice,
      mimeType: 'audio/wav',
    };
  } catch {
    return null;
  }
}

/** Lightweight health probe (does not count against quota heavily). */
export async function probeAzureSpeech(): Promise<boolean> {
  if (!isAzureSpeechConfigured()) return false;
  try {
    const result = await synthesizeAzureYeWav({
      text: 'مرحبا',
      speechRate: 1.0,
      timeoutMs: 6000,
    });
    return Boolean(result?.wavBase64);
  } catch {
    return false;
  }
}

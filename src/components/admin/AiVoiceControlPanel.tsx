import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  AiAssistantSettings,
  GeminiPrebuiltVoiceName,
  YemeniDialectRegion,
} from '../../types/platform';
import {
  DEFAULT_AI_ASSISTANT_SETTINGS,
  GEMINI_VOICE_OPTIONS,
  YEMENI_DIALECT_LABELS,
  mergeAiAssistantSettings,
} from '../../utils/kanzAiHelpers';
import {
  DEFAULT_HELPER_CHARACTERS_CONFIG,
  sanitizeHelperCharactersConfig,
  type HelperCharactersAdminConfig,
} from '../../utils/helperCharactersConfig';
import {
  checkAiTtsCapabilities,
  clearVoicePreferencesAndCache,
  playArabicSpeech,
  resetAiCapabilitiesCache,
  setStoredVoiceSpeed,
  type AiTtsCapabilities,
  type ArabicSpeechResult,
} from '../../utils/arabicSpeechPlayer';
import { getAuthSessionToken } from '../../services/localAppStorage';
import { syncHelperCharacterConfigToSql } from '../../services/helperCharacterApi';
import { clearLocalAudioCache } from '../../utils/localAudioCache';
import { HelperCharactersAdminTab } from './HelperCharactersAdminTab';

interface AiVoiceControlPanelProps {
  settings?: AiAssistantSettings;
  onSaveSettings: (next: AiAssistantSettings) => Promise<void>;
}

const SPEED_PRESETS = [
  { rate: 0.95, label: 'هادئ', sub: '0.95x' },
  { rate: 1.0, label: 'طبيعي', sub: '1.00x' },
  { rate: 1.08, label: 'حيوي (موصى به)', sub: '1.08x' },
  { rate: 1.18, label: 'سريع', sub: '1.18x' },
] as const;

const ENGINE_LABELS_AR: Record<ArabicSpeechResult['engine'], string> = {
  gemini_neural: 'Gemini Neural (عربي عام)',
  azure_ye_neural: 'Azure يمني رسمي (ar-YE)',
  piper_neural_local: 'Piper محلي (ar_JO-kareem-medium)',
  arabic_cloud_tts: 'الاحتياطي السحابي العربي',
  browser_speech: 'نطق المتصفح',
  dsp_acoustic: 'معالج صوتي بديل',
  lahgtna_omnivoice: 'مسار لهجتنا / بديل',
};

const FALLBACK_REASON_AR: Record<string, string> = {
  gemini_quota_cooldown: 'نفدت حصة Gemini اليومية حالياً أو النموذج في فترة انتظار.',
  gemini_disabled: 'تم إيقاف خيار Gemini يدوياً من الإعدادات.',
  gemini_unconfigured: 'مفتاح Gemini غير متوفر على الخادم.',
  gemini_unavailable: 'تعذر الوصول إلى نموذج Gemini في هذه المحاولة.',
};

function formatCooldown(sec?: number): string {
  if (!sec || sec <= 0) return 'متاح';
  if (sec < 60) return `انتظار ${sec} ث`;
  return `انتظار ${Math.ceil(sec / 60)} د`;
}

function serializeVoiceSettings(s: AiAssistantSettings): string {
  const m = mergeAiAssistantSettings(s);
  return JSON.stringify({
    enabled: Boolean(m.enabled),
    autoSpeakReplies: Boolean(m.autoSpeakReplies),
    useServerGeminiTts: m.useServerGeminiTts !== false,
    voiceName: m.voiceName,
    dialect: m.dialect,
    ttsModel: m.ttsModel || 'gemini-3.8-flash-tts',
    defaultRate: Number((m.defaultRate ?? 1.08).toFixed(2)),
    defaultPitch: Number((m.defaultPitch ?? 1.0).toFixed(2)),
    helperCharactersConfig: sanitizeHelperCharactersConfig(m.helperCharactersConfig),
  });
}

export const AiVoiceControlPanel: React.FC<AiVoiceControlPanelProps> = ({
  settings,
  onSaveSettings,
}) => {
  const [draft, setDraft] = useState<AiAssistantSettings>(() =>
    mergeAiAssistantSettings(settings)
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    serializeVoiceSettings(mergeAiAssistantSettings(settings))
  );
  const [tab, setTab] = useState<'essentials' | 'behavior'>('essentials');
  const [showAdvancedBehavior, setShowAdvancedBehavior] = useState(false);
  const [health, setHealth] = useState<AiTtsCapabilities | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [sampleText, setSampleText] = useState(
    'أهلاً بك في كنز اليمن، قل لي طلبك وسأساعدك فوراً.'
  );
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [testing, setTesting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [lastPreview, setLastPreview] = useState<ArabicSpeechResult | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const helperCfg: HelperCharactersAdminConfig = sanitizeHelperCharactersConfig(
    draft.helperCharactersConfig
  );

  const refreshHealth = useCallback(async (force = false) => {
    setLoadingHealth(true);
    try {
      if (force) resetAiCapabilitiesCache();
      const caps = await checkAiTtsCapabilities(force);
      setHealth(caps);
    } finally {
      setLoadingHealth(false);
    }
  }, []);

  const savedMerged = mergeAiAssistantSettings(settings);
  const incomingSnapshot = serializeVoiceSettings(savedMerged);
  const draftSnapshot = serializeVoiceSettings(draft);
  const isDirty = draftSnapshot !== savedSnapshot;
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  useEffect(() => {
    // Only sync background refreshes when the admin does not have unsaved local edits
    if (!isDirtyRef.current) {
      setDraft(mergeAiAssistantSettings(settings));
      setSavedSnapshot(serializeVoiceSettings(mergeAiAssistantSettings(settings)));
    }
  }, [incomingSnapshot, settings]);

  useEffect(() => {
    void refreshHealth(true);
  }, [refreshHealth]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const stopPreview = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
    setTesting(false);
  };

  const patchHelper = (patch: Partial<HelperCharactersAdminConfig>) => {
    setDraft((prev) => ({
      ...prev,
      helperCharactersConfig: sanitizeHelperCharactersConfig({
        ...sanitizeHelperCharactersConfig(prev.helperCharactersConfig),
        ...patch,
      }),
    }));
  };

  const handleVoiceChange = (voiceName: GeminiPrebuiltVoiceName) => {
    const isFemale = voiceName === 'Kore' || voiceName === 'Zephyr';
    setDraft((prev) => ({
      ...prev,
      voiceName,
      defaultPitch: 1.0,
      personas: prev.personas.map((p) =>
        p.id === prev.activePersonaId && !p.isBuiltIn
          ? { ...p, voiceName, gender: isFemale ? 'female' : 'male', pitch: 1.0 }
          : p
      ),
    }));
  };

  const handleDialectChange = (dialect: YemeniDialectRegion) => {
    setDraft((prev) => ({
      ...prev,
      dialect,
      personas: prev.personas.map((p) =>
        p.id === prev.activePersonaId && !p.isBuiltIn
          ? {
              ...p,
              dialect,
              ttsStylePrompt: YEMENI_DIALECT_LABELS[dialect].speechStyleHint,
              systemPromptAddon: YEMENI_DIALECT_LABELS[dialect].promptRule,
            }
          : p
      ),
    }));
  };

  const handleSpeedChange = (rate: number) => {
    setStoredVoiceSpeed(rate);
    setDraft((prev) => ({
      ...prev,
      defaultRate: rate,
      helperCharactersConfig: sanitizeHelperCharactersConfig({
        ...sanitizeHelperCharactersConfig(prev.helperCharactersConfig),
        speechSpeed: rate,
      }),
      personas: prev.personas.map((p) =>
        p.id === prev.activePersonaId ? { ...p, speechRate: rate } : p
      ),
    }));
  };

  const handleSave = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setSaving(true);
    try {
      const normalizedHelper = sanitizeHelperCharactersConfig(draft.helperCharactersConfig);
      const normalized: AiAssistantSettings = {
        ...draft,
        defaultPitch: 1.0,
        speechEngine: 'auto_hybrid',
        helperCharactersConfig: normalizedHelper,
      };
      await onSaveSettings(normalized);
      const sqlRes = await syncHelperCharacterConfigToSql(normalizedHelper);
      setStoredVoiceSpeed(normalized.defaultRate ?? 1.08);
      clearLocalAudioCache();
      setDraft(normalized);
      setSavedSnapshot(serializeVoiceSettings(normalized));
      isDirtyRef.current = false;
      setStatusMsg(
        sqlRes.ok
          ? 'تم حفظ الإعدادات الصوتية ومزامنتها مع الخادم وقاعدة البيانات.'
          : 'تم حفظ الإعدادات في المنصة (ملاحظة: تعذرت مزامنة جدول الشخصيات الفرعي الآن).'
      );
      void refreshHealth(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.');
    } finally {
      setSaving(false);
    }
  };

  const handleFullReset = async () => {
    stopPreview();
    setErrorMsg('');
    setStatusMsg('');
    setResetting(true);
    try {
      const token = (getAuthSessionToken() || '').trim();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/ai/tts/reset', {
        method: 'POST',
        credentials: 'include',
        headers,
      });

      clearVoicePreferencesAndCache();

      const cleanSettings: AiAssistantSettings = {
        ...DEFAULT_AI_ASSISTANT_SETTINGS,
        personas: DEFAULT_AI_ASSISTANT_SETTINGS.personas.map((p) => ({ ...p })),
        helperCharactersConfig: {
          ...DEFAULT_HELPER_CHARACTERS_CONFIG,
          sectionOverrides: {},
        },
      };

      let next = cleanSettings;
      if (res.ok) {
        const payload = (await res.json().catch(() => ({}))) as {
          aiAssistantSettings?: AiAssistantSettings;
        };
        next = mergeAiAssistantSettings(payload.aiAssistantSettings || cleanSettings);
      }

      const cleanHelper = sanitizeHelperCharactersConfig(next.helperCharactersConfig);
      await onSaveSettings(next);
      const sqlRes = await syncHelperCharacterConfigToSql(cleanHelper);
      setDraft(next);
      setSavedSnapshot(serializeVoiceSettings(next));
      isDirtyRef.current = false;
      setStatusMsg(
        res.ok && sqlRes.ok
          ? 'تم مسح الإعدادات السابقة والذاكرة المؤقتة ومزامنة الإعدادات العملية المجانية.'
          : 'تمت استعادة الإعدادات العملية الافتراضية ومسح ذاكرة المتصفح.'
      );
      setLastPreview(null);
      await refreshHealth(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذرت إعادة الضبط.');
    } finally {
      setResetting(false);
    }
  };

  const handlePreview = async (overrideText?: string) => {
    stopPreview();
    setErrorMsg('');
    setStatusMsg('');
    setLastPreview(null);
    setTesting(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const text = (overrideText ?? sampleText).trim() || 'أهلاً بك في كنز اليمن.';
    const isFemale = draft.voiceName === 'Kore' || draft.voiceName === 'Zephyr';

    try {
      const result = await playArabicSpeech({
        text,
        voiceName: draft.voiceName,
        dialect: draft.dialect,
        gender: isFemale ? 'female' : 'male',
        ttsModel: draft.ttsModel || 'gemini-3.8-flash-tts',
        speechRate: draft.defaultRate ?? 1.08,
        pitch: 1.0,
        speechEngine: 'auto_hybrid',
        preferGeminiNeural: draft.useServerGeminiTts !== false,
        signal: controller.signal,
        onAudioElement: (el) => {
          audioRef.current = el;
        },
        onStart: () => {
          setTesting(false);
          setPlaying(true);
        },
        onEnded: () => {
          setPlaying(false);
        },
      });
      if (!controller.signal.aborted) {
        setLastPreview(result);
        void refreshHealth(true);
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setErrorMsg(err instanceof Error ? err.message : 'تعذر تشغيل العينة الصوتية.');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setTesting(false);
      setPlaying(false);
    }
  };

  const currentRate = draft.defaultRate ?? 1.08;
  const geminiStatus = health?.geminiTtsStatus || 'unconfigured';

  return (
    <div className="space-y-4" dir="rtl" data-testid="voice-control-panel">
      {/* Compact Header + Real-Time Honest Status */}
      <div className="kanz-panel-elevated p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#0E7C5B] flex items-center justify-center shrink-0 shadow-sm">
              <Volume2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                <span className="kanz-chip kanz-chip-ai">صوت سيادي</span>
                <span className="kanz-chip kanz-chip-live">محركات حية</span>
              </div>
              <h2 className="text-base font-extrabold text-[#121619] font-display">
                إعدادات الصوت والمساعد
              </h2>
              <p className="text-xs text-[#4B5563]">
                تحكم مختصر وعملي بالصوت الحيوي، الهدوء التلقائي، وحالة المحركات الفعلية (Piper / Azure / Gemini).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="voice-sync-badge"
              className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                isDirty
                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                  : 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
              }`}
            >
              {isDirty ? 'تغييرات غير محفوظة' : 'محفوظ ومزامَن'}
            </span>
            <button
              type="button"
              disabled={resetting || saving}
              onClick={() => void handleFullReset()}
              data-testid="voice-full-reset-btn"
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold rounded-xl border border-amber-300 cursor-pointer disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{resetting ? 'جارٍ التصفير...' : 'مسح القديم وإعادة الضبط'}</span>
            </button>
            <button
              type="button"
              disabled={saving || resetting}
              onClick={() => void handleSave()}
              data-testid="voice-save-btn"
              className="inline-flex items-center gap-1.5 px-4 min-h-[40px] bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'جارٍ الحفظ...' : 'حفظ'}</span>
            </button>
          </div>
        </div>

        {/* Saved Active Settings Summary */}
        <div
          data-testid="voice-saved-summary"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-xl bg-white border border-[#E2DFD7] text-[11px] text-[#4B5563]"
        >
          <span className="font-extrabold text-[#121619]">المطبّق حالياً للمستخدمين:</span>
          <span>الصوت: {savedMerged.enabled ? 'مفعّل' : 'معطّل'}</span>
          <span>· النطق التلقائي: {savedMerged.autoSpeakReplies ? 'نعم' : 'لا'}</span>
          <span>· Gemini: {savedMerged.useServerGeminiTts !== false ? 'مفعّل' : 'معطّل'}</span>
          <span>
            · الشخصية: {savedMerged.voiceName} ({YEMENI_DIALECT_LABELS[savedMerged.dialect]?.labelAr || savedMerged.dialect})
          </span>
          <span>· السرعة: {(savedMerged.defaultRate ?? 1.08).toFixed(2)}x</span>
        </div>

        {/* Engine status cards — honest about what actually runs */}
        <div data-testid="voice-live-status" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-[#121619]">
              محركات النطق الفعلية على الخادم
            </div>
            <button
              type="button"
              disabled={loadingHealth}
              onClick={() => void refreshHealth(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[11px] font-bold text-[#121619] cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loadingHealth ? 'animate-spin' : ''}`} />
              <span>تحديث الحالة</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* Piper — primary free local engine */}
            <div
              className={`rounded-xl border p-3 ${
                health?.localNeuralTtsAvailable
                  ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                  : 'bg-amber-50 border-amber-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-extrabold text-[#121619]">Piper محلي</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                    health?.localNeuralTtsAvailable
                      ? 'bg-[#0E7C5B] text-white'
                      : 'bg-amber-600 text-white'
                  }`}
                >
                  {health?.localNeuralTtsAvailable ? 'نشط' : 'غير مثبت'}
                </span>
              </div>
              <p className="text-[11px] text-[#374151] leading-snug">
                {health?.localNeuralTtsLabel ||
                  'نموذج ar_JO-kareem-medium (عربي عام — ليس لهجة يمنية رسمية)'}
              </p>
              <p className="text-[10px] text-[#6B7280] mt-1 font-mono-num">
                {health?.localNeuralTtsModel || 'piper-ar-kareem-medium'}
              </p>
              <p className="text-[10px] text-[#4B5563] mt-1.5">
                مجاني بلا حصة · يعمل على الخادم · الاحتياطي العملي الافتراضي عند غياب Azure
              </p>
            </div>

            {/* Azure YE */}
            <div
              className={`rounded-xl border p-3 ${
                health?.azureSpeechAvailable
                  ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                  : 'bg-[#F7F6F2] border-[#E2DFD7]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-extrabold text-[#121619]">Azure يمني (ar-YE)</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                    health?.azureSpeechAvailable
                      ? 'bg-[#0E7C5B] text-white'
                      : 'bg-stone-400 text-white'
                  }`}
                >
                  {health?.azureSpeechAvailable ? 'جاهز' : 'غير مُعدّ'}
                </span>
              </div>
              <p className="text-[11px] text-[#374151] leading-snug">
                {health?.azureSpeechLabel ||
                  'مريم / صالح — أصوات يمنية رسمية عند ضبط المفتاح والمنطقة'}
              </p>
              <p className="text-[10px] text-[#6B7280] mt-1 font-mono-num">
                {health?.azureSpeechVoice || 'ar-YE-MaryamNeural'}
              </p>
              <p className="text-[10px] text-[#4B5563] mt-1.5">
                أعلى أولوية عند التوفر · لا يُستبدل بوصف «يمني» لمحركات أخرى
              </p>
            </div>

            {/* Gemini */}
            <div
              className={`rounded-xl border p-3 ${
                geminiStatus === 'ready' && !health?.flashRemainingSec && !health?.liteRemainingSec
                  ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                  : geminiStatus === 'cooldown'
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-[#F7F6F2] border-[#E2DFD7]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-extrabold text-[#121619]">Gemini Neural</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                    geminiStatus === 'ready' && !(health?.flashRemainingSec || health?.liteRemainingSec)
                      ? 'bg-[#0E7C5B] text-white'
                      : geminiStatus === 'cooldown'
                        ? 'bg-amber-600 text-white'
                        : 'bg-stone-400 text-white'
                  }`}
                >
                  {geminiStatus === 'unconfigured'
                    ? 'غير مفعّل'
                    : geminiStatus === 'disabled'
                      ? 'معطّل'
                      : geminiStatus === 'cooldown'
                        ? 'انتظار حصة'
                        : 'جاهز'}
                </span>
              </div>
              <p className="text-[11px] text-[#374151] leading-snug">
                عربي عام عالي الجودة — ليس لهجة يمنية. Flash:{' '}
                {geminiStatus === 'unconfigured' || geminiStatus === 'disabled'
                  ? '—'
                  : formatCooldown(health?.flashRemainingSec)}{' '}
                · Lite:{' '}
                {geminiStatus === 'unconfigured' || geminiStatus === 'disabled'
                  ? '—'
                  : formatCooldown(health?.liteRemainingSec)}
              </p>
              <p className="text-[10px] text-[#4B5563] mt-1.5">
                ذاكرة خادم: {health?.serverCacheCount ?? 0} · بنك WAV: {health?.diskVoiceBankClipsCount ?? 0}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-[#4B5563] leading-relaxed px-0.5">
            <strong className="text-[#121619]">سلسلة الأولوية:</strong> Azure يمني → Gemini → Piper
            المحلي → سحابة عربية → متصفح. المحرك الذي يظهر في «آخر تجربة» هو ما اشتغل فعلاً.
            {!health?.azureSpeechAvailable && health?.localNeuralTtsAvailable
              ? ' حالياً الغالب أن يعمل Piper المحلي لأن Azure غير مُعدّ.'
              : ''}
          </p>
        </div>

        {geminiStatus === 'cooldown' && (
          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              نموذجا Gemini في فترة انتظار (غالباً نفاد الحصة). يُستخدم Piper المحلي أو الاحتياطي
              العربي تلقائياً حتى تتجدد الحصة.
            </span>
          </div>
        )}

        {statusMsg && (
          <div className="p-2.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl text-xs text-[#065F46] font-bold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-bold">
            {errorMsg}
          </div>
        )}

        {/* Simple 2-tab Switcher */}
        <div
          className="inline-flex w-full sm:w-auto p-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl gap-1"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'essentials'}
            data-testid="voice-tab-essentials"
            onClick={() => setTab('essentials')}
            className={`flex-1 sm:flex-none px-4 min-h-[38px] rounded-lg text-xs font-extrabold cursor-pointer ${
              tab === 'essentials'
                ? 'bg-[#0E7C5B] text-white'
                : 'text-[#121619] hover:bg-white'
            }`}
          >
            الأساسيات والتجربة
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'behavior'}
            data-testid="voice-tab-behavior"
            onClick={() => setTab('behavior')}
            className={`flex-1 sm:flex-none px-4 min-h-[38px] rounded-lg text-xs font-extrabold cursor-pointer ${
              tab === 'behavior'
                ? 'bg-[#0E7C5B] text-white'
                : 'text-[#121619] hover:bg-white'
            }`}
          >
            سلوك المساعد العائم
          </button>
        </div>
      </div>

      {tab === 'essentials' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Card 1: Core Switches + Pace */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#0E7C5B]" />
              <span>التشغيل وسرعة الإلقاء</span>
            </h3>

            <label className="flex items-center justify-between gap-3 p-3 bg-[#F7F6F2] rounded-xl cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#121619]">تفعيل الصوت في التطبيق</div>
                <div className="text-[11px] text-[#4B5563]">إتاحة أزرار النطق والمساعد الصوتي</div>
              </div>
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft((p) => ({ ...p, enabled: e.target.checked }))}
                className="w-4 h-4 accent-[#0E7C5B]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 bg-[#F7F6F2] rounded-xl cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#121619]">نطق الردود تلقائياً</div>
                <div className="text-[11px] text-[#4B5563]">
                  مغلق افتراضياً ليبقى الاستخدام عملياً ويوفر الحصة اليومية
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.autoSpeakReplies}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, autoSpeakReplies: e.target.checked }))
                }
                className="w-4 h-4 accent-[#0E7C5B]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 bg-[#F7F6F2] rounded-xl cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#121619]">
                  محرك Gemini 3.8 (مع تحويل تلقائي عند الضغط)
                </div>
                <div className="text-[11px] text-[#4B5563]">
                  يجرّب Flash ثم Flash Lite ثم الصوت الاحتياطي بدون فلاتر تشويه
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.useServerGeminiTts !== false}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, useServerGeminiTts: e.target.checked }))
                }
                className="w-4 h-4 accent-[#0E7C5B]"
              />
            </label>

            <div className="space-y-1 p-3 bg-[#F7F6F2] rounded-xl">
              <span className="text-xs font-bold text-[#121619]">أولوية محركات الصوت (Priority Chain)</span>
              <select
                value={draft.speechEngine || 'auto_hybrid'}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, speechEngine: e.target.value as any }))
                }
                className="w-full px-3 min-h-[40px] bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold text-[#121619]"
              >
                <option value="auto_hybrid">تلقائي متوازن (Azure يمني ⬅️ Gemini ⬅️ Piper محلي)</option>
                <option value="azure_preferred">تفضيل Azure يمني أولاً (Azure ⬅️ Piper محلي ⬅️ Gemini)</option>
                <option value="gemini_preferred">تفضيل Gemini Neural أولاً (Gemini ⬅️ Azure ⬅️ Piper)</option>
                <option value="piper_preferred">تفضيل Piper المحلي أولاً (Piper محلي ⬅️ Azure ⬅️ Gemini)</option>
              </select>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs font-bold text-[#121619]">
                <span>إيقاع الكلام</span>
                <span className="font-mono-num text-[#0E7C5B]">{currentRate.toFixed(2)}x</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SPEED_PRESETS.map((preset) => {
                  const active = Math.abs(currentRate - preset.rate) < 0.03;
                  return (
                    <button
                      key={preset.sub}
                      type="button"
                      onClick={() => handleSpeedChange(preset.rate)}
                      className={`px-2 py-2 rounded-xl border text-center cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#0E7C5B] border-[#0E7C5B] text-white'
                          : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#121619] hover:border-[#0E7C5B]'
                      }`}
                    >
                      <div className="text-[11px] font-bold">{preset.label}</div>
                      <div className="text-[10px] opacity-85 font-mono-num">{preset.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Card 2: Voice + Dialect + Honest Live Test */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-[#121619]">
              الصوت واللهجة والتجربة الحية
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-bold text-[#121619]">الصوت الأساسي</span>
                <select
                  value={draft.voiceName}
                  onChange={(e) =>
                    handleVoiceChange(e.target.value as GeminiPrebuiltVoiceName)
                  }
                  className="w-full px-3 min-h-[40px] bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-bold text-[#121619]"
                >
                  {GEMINI_VOICE_OPTIONS.map((opt) => (
                    <option key={opt.voiceName} value={opt.voiceName}>
                      {opt.labelAr} ({opt.genderHint === 'female' ? 'أنثى' : 'ذكر'})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-bold text-[#121619]">الأسلوب واللهجة</span>
                <select
                  value={draft.dialect}
                  onChange={(e) =>
                    handleDialectChange(e.target.value as YemeniDialectRegion)
                  }
                  className="w-full px-3 min-h-[40px] bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-bold text-[#121619]"
                >
                  {(Object.keys(YEMENI_DIALECT_LABELS) as YemeniDialectRegion[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {YEMENI_DIALECT_LABELS[key].labelAr}
                      </option>
                    )
                  )}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#121619]">جملة الاختبار</span>
              <input
                type="text"
                value={sampleText}
                onChange={(e) => setSampleText(e.target.value)}
                maxLength={200}
                className="w-full px-3 min-h-[40px] bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-semibold text-[#121619]"
                placeholder="اكتب جملة قصيرة لاختبار الصوت الفعلي..."
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={testing}
                onClick={() => void handlePreview()}
                data-testid="voice-preview-btn"
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] bg-[#121619] hover:bg-[#1E252A] text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-60"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{testing ? 'جارٍ التوليد...' : 'تشغيل العينة'}</span>
              </button>

              {playing && (
                <button
                  type="button"
                  onClick={stopPreview}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[40px] bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>إيقاف</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  clearVoicePreferencesAndCache();
                  setStatusMsg('تم مسح ذاكرة الصوت المحلية في المتصفح.');
                }}
                className="inline-flex items-center gap-1.5 px-3 min-h-[40px] bg-white hover:bg-[#F7F6F2] text-[#4B5563] border border-[#D1CEC5] text-xs font-bold rounded-xl cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>مسح كاش المتصفح</span>
              </button>
            </div>

            {!draft.enabled && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 font-semibold">
                الصوت العام معطّل حالياً في المسودة — زر التشغيل أعلاه يتيح لك معاينة الصوت للإدارة فقط قبل تفعيله.
              </div>
            )}

            {lastPreview && (
              <div
                data-testid="voice-preview-result"
                className={`p-3 rounded-xl border text-[11px] space-y-1.5 text-[#121619] ${
                  lastPreview.engine === 'piper_neural_local'
                    ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                    : lastPreview.engine === 'azure_ye_neural'
                      ? 'bg-[#ECFDF5] border-[#6EE7B7]'
                      : lastPreview.engine === 'gemini_neural'
                        ? 'bg-[#F0F9FF] border-[#BAE6FD]'
                        : 'bg-[#F8FAFC] border-[#CBD5E1]'
                }`}
              >
                <div className="font-extrabold text-sm">
                  المحرك الفعلي المستخدم:{' '}
                  <span
                    className={
                      lastPreview.engine === 'piper_neural_local' ||
                      lastPreview.engine === 'azure_ye_neural' ||
                      lastPreview.engine === 'gemini_neural'
                        ? 'text-[#0E7C5B]'
                        : 'text-amber-700'
                    }
                  >
                    {ENGINE_LABELS_AR[lastPreview.engine] || lastPreview.engine}
                    {lastPreview.ttsModel ? ` · ${lastPreview.ttsModel}` : ''}
                  </span>
                </div>
                {lastPreview.engine === 'piper_neural_local' && (
                  <p className="text-[11px] text-[#065F46] leading-snug">
                    يعمل محرك Piper المحلي (ar_JO-kareem-medium): عربي عام مجاني بلا حصة.
                    ليس صوتاً يمنياً رسمياً — للّهجة اليمنية الرسمية يلزم Azure ar-YE.
                  </p>
                )}
                {lastPreview.engine === 'azure_ye_neural' && (
                  <p className="text-[11px] text-[#065F46] leading-snug">
                    صوت يمني رسمي من Azure (مريم أو صالح).
                  </p>
                )}
                <div className="text-[#4B5563]">
                  الزمن: {lastPreview.latencyMs ?? 0} مللي ثانية · المصدر:{' '}
                  {lastPreview.cached ? 'ذاكرة مؤقتة (صفر استهلاك)' : 'توليد مباشر'}
                </div>
                {lastPreview.fallbackReason && (
                  <div className="text-amber-800 font-semibold">
                    سبب التحويل:{' '}
                    {FALLBACK_REASON_AR[lastPreview.fallbackReason] ||
                      lastPreview.fallbackReason}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Concise Practical Floating Assistant Behavior Card */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#121619]">
                السلوك العملي للشخصية العائمة
              </h3>
              <p className="text-xs text-[#4B5563]">
                جميع خيارات الإزعاج التلقائي مغلقة افتراضياً؛ فعّل فقط ما يفيد مستخدميك فعلاً.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    key: 'enabled',
                    title: 'إظهار الشخصية العائمة',
                    desc: 'إظهار زر المساعد العائم على الشاشات',
                  },
                  {
                    key: 'allowVoiceCommands',
                    title: 'الأوامر الصوتية بالضغط',
                    desc: 'التحدث عند الضغط على الشخصية فقط',
                  },
                  {
                    key: 'reactToOrderDeltas',
                    title: 'تنبيهات الطلبات الحية',
                    desc: 'ينطق عند وصول طلب جديد أو تحديث مهم',
                  },
                  {
                    key: 'autoStartVoice',
                    title: 'تشغيل الصوت تلقائياً عند فتح الموقع',
                    desc: 'يُفضل إبقاؤه مغلقاً لعدم الإزعاج',
                  },
                  {
                    key: 'greetOnSectionChange',
                    title: 'ترحيب صوتي مع كل تنقل بين الأقسام',
                    desc: 'يستهلك الحصة اليومية سريعاً عند التفعيل',
                  },
                  {
                    key: 'continuousListening',
                    title: 'الاستماع المستمر للميكروفون',
                    desc: 'يُفضل إغلاقه لتوفير البطارية والخصوصية',
                  },
                  {
                    key: 'reactToClicks',
                    title: 'التعليق الصوتي على النقرات',
                    desc: 'ينصح بإبقائه مغلقاً لتجربة هادئة وعملية',
                  },
                  {
                    key: 'reactToSearch',
                    title: 'التعليق على البحث والتمرير والخمول',
                    desc: 'تشغيل أو إيقاف المبادرات المتكررة',
                  },
                ] as const
              ).map((item) => {
                const checked =
                  item.key === 'reactToSearch'
                    ? Boolean(
                        helperCfg.reactToSearch ||
                          helperCfg.reactToScroll ||
                          helperCfg.reactToIdle
                      )
                    : Boolean(helperCfg[item.key]);
                return (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-3 p-3 bg-[#F7F6F2] rounded-xl cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#121619]">{item.title}</div>
                      <div className="text-[11px] text-[#4B5563]">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (item.key === 'reactToSearch') {
                          patchHelper({
                            reactToSearch: e.target.checked,
                            reactToScroll: e.target.checked,
                            reactToIdle: e.target.checked,
                          });
                        } else {
                          patchHelper({ [item.key]: e.target.checked });
                        }
                      }}
                      className="w-4 h-4 accent-[#0E7C5B]"
                    />
                  </label>
                );
              })}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowAdvancedBehavior((v) => !v)}
                className="text-xs font-bold text-[#0E7C5B] hover:underline cursor-pointer"
              >
                {showAdvancedBehavior
                  ? 'إخفاء تخصيص الأقسام والقواعد المتقدمة'
                  : 'تخصيص الأقسام والقواعد المتقدمة (اختياري)'}
              </button>
            </div>
          </div>

          {showAdvancedBehavior && (
            <HelperCharactersAdminTab
              config={helperCfg}
              onChange={(nextHelperCfg) =>
                setDraft((prev) => ({
                  ...prev,
                  helperCharactersConfig: sanitizeHelperCharactersConfig(nextHelperCfg),
                }))
              }
              onPreviewVoice={(text) => void handlePreview(text)}
            />
          )}
        </div>
      )}
    </div>
  );
};

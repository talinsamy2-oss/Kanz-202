import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  MapPin,
  Mic,
  MicOff,
  PackageCheck,
  PhoneOff,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Volume2,
  VolumeX,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AiAssistantSettings,
  CommissionConfig,
  PlatformUser,
  SupportedCurrencyCode,
  TransportVehicleType,
  WalletProvider,
  YemenGovernorate,
} from '../types/platform';
import {
  DEFAULT_CURRENCY_CONFIG,
  convertFromBaseYer,
  formatCurrencyAmount,
} from '../utils/currencyEngine';
import { getStoredVoiceSpeed, playArabicSpeech } from '../utils/arabicSpeechPlayer';
import { formatKanzSpeech } from '../lib/ai/kanzResonanceCore';
import { resolveActiveAiPersona } from '../utils/kanzAiHelpers';
import { customerInteractionSettings } from '../config/customerInteractionSettings';
import {
  base64ToPcm16Float32,
  pcm16FloatToBase64,
  type LiveActionDraft,
  type LiveCompletedReceipt,
  type LiveConnectionState,
} from '../utils/liveAssistantEngine';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface LiveAssistantPanelProps {
  currentUser: PlatformUser;
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  activeCurrency: SupportedCurrencyCode;
  aiSettings?: AiAssistantSettings;
  onStateMutated?: () => Promise<void> | void;
  onInspectOrder?: (orderId: string) => void;
  onNavigateSection?: (section: 'storefront' | 'transport' | 'tracking' | 'craftsman') => void;
  onCloseDrawer?: () => void;
}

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

function resampleTo16kHz(input: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === 16000 || sourceRate <= 0) return input;
  const ratio = sourceRate / 16000;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const srcIdx = Math.min(input.length - 1, Math.floor(i * ratio));
    out[i] = input[srcIdx];
  }
  return out;
}

export const LiveAssistantPanel: React.FC<LiveAssistantPanelProps> = ({
  currentUser,
  governorates,
  config,
  activeCurrency,
  aiSettings,
  onStateMutated,
  onInspectOrder,
  onNavigateSection,
  onCloseDrawer,
}) => {
  const currencyConfig = config.currencyConfig || DEFAULT_CURRENCY_CONFIG;
  const welcomeMessage = customerInteractionSettings.customerInteractions.greetingMessage;

  const { persona: activePersona, dialect: activeDialect, settings: activeAiSettings } = useMemo(
    () => resolveActiveAiPersona(aiSettings, undefined),
    [aiSettings]
  );

  // Live audio connection state
  const [connState, setConnState] = useState<LiveConnectionState>('connecting');
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [cloudLiveReady, setCloudLiveReady] = useState(false);
  const [isSpeechRecActive, setIsSpeechRecActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceHint, setVoiceHint] = useState('جاري فتح الصوت المباشر...');

  // Refs to avoid stale closures inside audio/WS callbacks
  const micMutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const cloudLiveReadyRef = useRef(false);
  const mountedRef = useRef(true);
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const draftRef = useRef<LiveActionDraft | null>(null);

  // Live caption & command state (no verbose chat history or option walls)
  const [assistantCaption, setAssistantCaption] = useState<string>(welcomeMessage);
  const [lastUserUtterance, setLastUserUtterance] = useState('');
  const [commandInput, setCommandInput] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // Editable Draft state (only revealed when assistant prepares a draft)
  const [draft, setDraft] = useState<LiveActionDraft | null>(null);
  const [orderQty, setOrderQty] = useState(1);
  const [draftGov, setDraftGov] = useState(
    currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [draftDist, setDraftDist] = useState(
    currentUser.district || governorates[0]?.districts[0] || 'السبعين'
  );
  const [draftAddress, setDraftAddress] = useState(currentUser.savedAddress || '');
  const [payFromWallet, setPayFromWallet] = useState(false);
  const [selectedPayMethod, setSelectedPayMethod] = useState<WalletProvider>('cod');
  const [paymentRef, setPaymentRef] = useState('');

  // Craft & Transport editable fields
  const [craftTitle, setCraftTitle] = useState('');
  const [craftDesc, setCraftDesc] = useState('');
  const [craftUrgency, setCraftUrgency] = useState<'normal' | 'urgent' | 'emergency'>('normal');
  const [trVehicle, setTrVehicle] = useState<TransportVehicleType>('sedan');
  const [trCargoTitle, setTrCargoTitle] = useState('');
  const [trDropoffGov, setTrDropoffGov] = useState(
    currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [trDropoffDist, setTrDropoffDist] = useState(
    currentUser.district || governorates[0]?.districts[0] || 'السبعين'
  );
  const [trDropoffAddr, setTrDropoffAddr] = useState('');

  // Completion & tracking receipt
  const [receipt, setReceipt] = useState<LiveCompletedReceipt | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [walletBalanceYer, setWalletBalanceYer] = useState(currentUser.walletBalance);

  useEffect(() => {
    setWalletBalanceYer(currentUser.walletBalance);
  }, [currentUser.walletBalance]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  const stopFallbackSpeech = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.pause();
        ttsAudioRef.current.src = '';
      } catch {}
      ttsAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setIsSpeaking(false);
  }, []);

  const clearQueuedPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {}
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    if (speakerMuted) {
      clearQueuedPlayback();
      stopFallbackSpeech();
    }
  }, [speakerMuted, clearQueuedPlayback, stopFallbackSpeech]);

  const speakFallbackArabic = useCallback(
    async (text: string) => {
      const clean =
        formatKanzSpeech(text, activeDialect, 480) ||
        text.trim().slice(0, 480);
      if (!clean || speakerMutedRef.current || cloudLiveReadyRef.current || !mountedRef.current) {
        return;
      }
      stopFallbackSpeech();
      const controller = new AbortController();
      ttsAbortRef.current = controller;
      setIsSpeaking(true);

      try {
        await playArabicSpeech({
          text: clean,
          personaId: activePersona.id,
          voiceName: activePersona.voiceName,
          dialect: activeDialect,
          stylePrompt: activePersona.ttsStylePrompt,
          ttsModel: activeAiSettings.ttsModel,
          speechRate: getStoredVoiceSpeed(),
          pitch: activePersona.pitch ?? (activePersona.gender === 'female' ? 1.14 : 0.76),
          gender: activePersona.gender,
          speechEngine: 'native_neural',
          preferGeminiNeural: false,
          signal: controller.signal,
          onAudioElement: (el) => {
            ttsAudioRef.current = el;
          },
          onStart: () => {
            if (mountedRef.current) setIsSpeaking(true);
          },
          onEnded: () => {
            if (mountedRef.current) setIsSpeaking(false);
          },
        });
      } catch {
        // Silently ignore browser autoplay/no-audio restrictions
      } finally {
        if (ttsAbortRef.current === controller) {
          ttsAbortRef.current = null;
        }
        ttsAudioRef.current = null;
        if (mountedRef.current) setIsSpeaking(false);
      }
    },
    [activeAiSettings, activeDialect, activePersona, stopFallbackSpeech]
  );

  const hydrateDraftIntoForm = useCallback((nextDraft: LiveActionDraft) => {
    setDraft(nextDraft);
    setReceipt(null);
    setActionError('');
    setPaymentRef('');
    if (nextDraft.kind === 'order') {
      setOrderQty(nextDraft.items[0]?.qty || 1);
      setDraftGov(nextDraft.dropoffGovernorate);
      setDraftDist(nextDraft.dropoffDistrict);
      setDraftAddress(nextDraft.dropoffAddress);
      if (nextDraft.canPayFromWallet && !nextDraft.codEligible) {
        setPayFromWallet(true);
      } else {
        setPayFromWallet(false);
        setSelectedPayMethod(
          nextDraft.codEligible ? 'cod' : nextDraft.availablePaymentMethods[0]?.code || 'jaib'
        );
      }
    } else if (nextDraft.kind === 'craft_quote') {
      setCraftTitle(nextDraft.problemTitle);
      setCraftDesc(nextDraft.problemDescription);
      setCraftUrgency(nextDraft.urgency);
      setDraftGov(nextDraft.governorate);
      setDraftDist(nextDraft.district);
      setDraftAddress(nextDraft.address);
    } else if (nextDraft.kind === 'transport') {
      setTrVehicle(nextDraft.vehicleType);
      setTrCargoTitle(nextDraft.cargoTitle);
      setDraftGov(nextDraft.pickupGovernorate);
      setDraftDist(nextDraft.pickupDistrict);
      setDraftAddress(nextDraft.pickupAddress);
      setTrDropoffGov(nextDraft.dropoffGovernorate);
      setTrDropoffDist(nextDraft.dropoffDistrict);
      setTrDropoffAddr(nextDraft.dropoffAddress);
      setPayFromWallet(false);
      setSelectedPayMethod('cod');
    } else if (nextDraft.kind === 'wallet_topup') {
      setSelectedPayMethod(nextDraft.walletProvider);
      setPaymentRef(nextDraft.referenceCode || '');
    }
  }, []);

  const play24kPcmChunk = useCallback(async (base64Pcm: string) => {
    if (speakerMutedRef.current || !base64Pcm || !mountedRef.current) return;
    const samples = base64ToPcm16Float32(base64Pcm);
    if (samples.length === 0) return;

    if (!playbackCtxRef.current || playbackCtxRef.current.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      playbackCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      nextStartTimeRef.current = 0;
    }
    const ctx = playbackCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => undefined);
    }
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime + 0.015, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.add(source);
    setIsSpeaking(true);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && mountedRef.current) {
        setIsSpeaking(false);
      }
    };
    source.start(startAt);
  }, []);

  const stopLiveVoiceSession = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    setIsSpeechRecActive(false);

    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'stop' }));
      }
    } catch {}
    try {
      wsRef.current?.close();
    } catch {}
    wsRef.current = null;

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {}
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (captureCtxRef.current) {
      try {
        void captureCtxRef.current.close();
      } catch {}
      captureCtxRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      micStreamRef.current = null;
    }
    clearQueuedPlayback();
    stopFallbackSpeech();
    if (playbackCtxRef.current) {
      try {
        void playbackCtxRef.current.close();
      } catch {}
      playbackCtxRef.current = null;
    }
    cloudLiveReadyRef.current = false;
    setCloudLiveReady(false);
    setConnState('idle');
  }, [clearQueuedPlayback, stopFallbackSpeech]);

  const startLiveVoiceSession = useCallback(async () => {
    setConnState('connecting');
    setVoiceHint('جاري الاتصال بالصوت المباشر...');

    try {
      const headers: Record<string, string> = {};
      const token = getSessionToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      const statusRes = await fetch('/api/ai/status', {
        credentials: 'include',
        headers,
      });
      if (statusRes.ok) {
        const status = (await statusRes.json()) as { aiConfigured?: boolean };
        if (status.aiConfigured === false) {
          setConnState('idle');
          setVoiceHint('البث الصوتي المباشر غير مهيأ؛ استخدم زر الميكروفون للإملاء أو اكتب طلبك.');
          return;
        }
      }
    } catch {
      // Continue with the live connection if the status endpoint is unavailable.
    }

    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('NO_MEDIA_DEVICES');
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      micStreamRef.current = stream;
    } catch {
      if (!mountedRef.current) return;
      setConnState('idle');
      setVoiceHint('تحدث عبر الميكروفون أو اكتب طلبك');
      return;
    }

    try {
      const token = getSessionToken();
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/ai-live${token ? `?token=${encodeURIComponent(token)}` : ''}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        if (!mountedRef.current) return;
        try {
          const msg = JSON.parse(String(evt.data || '{}')) as {
            type?: string;
            code?: string;
            data?: string;
            text?: string;
            message?: string;
            liveConfigured?: boolean;
            draft?: LiveActionDraft;
            receipt?: LiveCompletedReceipt;
            walletBalance?: number;
            reply?: string;
          };
          if (msg.type === 'session_info' && msg.liveConfigured === false) {
            setVoiceHint('البث الصوتي المباشر غير مهيأ؛ استخدم زر الميكروفون للإملاء أو اكتب طلبك.');
          } else if (msg.type === 'live_ready') {
            cloudLiveReadyRef.current = true;
            setCloudLiveReady(true);
            setConnState('live');
            setVoiceHint('متصل صوتياً الآن — تكلّم مباشرة');
            stopFallbackSpeech();
          } else if (msg.type === 'audio' && msg.data) {
            void play24kPcmChunk(msg.data);
          } else if (msg.type === 'interrupted') {
            clearQueuedPlayback();
            setIsSpeaking(false);
          } else if (msg.type === 'input_transcript' && msg.text) {
            setLastUserUtterance(msg.text.trim());
          } else if (msg.type === 'output_transcript' && msg.text) {
            setAssistantCaption((prev) =>
              prev && prev !== welcomeMessage && msg.text!.length < 40
                ? `${prev} ${msg.text}`.trim()
                : msg.text!.trim()
            );
          } else if (msg.type === 'live_draft' && msg.draft) {
            hydrateDraftIntoForm(msg.draft);
            if (msg.reply) setAssistantCaption(msg.reply);
          } else if (msg.type === 'live_completed' && msg.receipt) {
            setDraft(null);
            setReceipt(msg.receipt);
            if (typeof msg.walletBalance === 'number') {
              setWalletBalanceYer(msg.walletBalance);
            }
            if (msg.reply) setAssistantCaption(msg.reply);
            void onStateMutated?.();
          } else if (msg.type === 'error') {
            cloudLiveReadyRef.current = false;
            setCloudLiveReady(false);
            stopLiveVoiceSession();
            setVoiceHint(
              msg.code === 'MISSING_API_KEY'
                ? 'البث الصوتي المباشر غير مهيأ؛ استخدم زر الميكروفون للإملاء أو اكتب طلبك.'
                : 'تعذر الاتصال بالصوت المباشر؛ يمكنك الإملاء أو كتابة طلبك.'
            );
          } else if (msg.type === 'live_closed') {
            cloudLiveReadyRef.current = false;
            setCloudLiveReady(false);
            setConnState('idle');
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        if (!mountedRef.current) return;
        cloudLiveReadyRef.current = false;
        setCloudLiveReady(false);
        setConnState('idle');
        setVoiceHint('تحدث عبر الميكروفون أو اكتب طلبك');
      };

      ws.onopen = async () => {
        if (!mountedRef.current) return;
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const captureCtx = new AudioCtx({ sampleRate: 16000 });
          captureCtxRef.current = captureCtx;
          if (captureCtx.state === 'suspended') {
            await captureCtx.resume().catch(() => undefined);
          }
          const source = captureCtx.createMediaStreamSource(stream);
          const processor = captureCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (audioEvent) => {
            if (micMutedRef.current) return;
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
            const rawPcm = audioEvent.inputBuffer.getChannelData(0);
            const pcm16k = resampleTo16kHz(rawPcm, captureCtx.sampleRate);
            const b64 = pcm16FloatToBase64(pcm16k);
            if (b64) {
              wsRef.current.send(JSON.stringify({ type: 'audio', data: b64 }));
            }
          };

          source.connect(processor);
          processor.connect(captureCtx.destination);
        } catch {
          // Audio capture failed gracefully
        }
      };
    } catch {
      if (!mountedRef.current) return;
      setConnState('idle');
      setVoiceHint('تحدث عبر الميكروفون أو اكتب طلبك');
    }
  }, [
    clearQueuedPlayback,
    hydrateDraftIntoForm,
    onStateMutated,
    play24kPcmChunk,
    stopLiveVoiceSession,
    stopFallbackSpeech,
    welcomeMessage,
  ]);

  // Auto-open live voice and greet immediately on mount
  useEffect(() => {
    mountedRef.current = true;
    void startLiveVoiceSession();
    if (!customerInteractionSettings.customerInteractions.enableAutoGreeting) {
      return () => {
        mountedRef.current = false;
        stopLiveVoiceSession();
      };
    }
    const greetTimer = window.setTimeout(() => {
      if (mountedRef.current && !cloudLiveReadyRef.current) {
        void speakFallbackArabic(welcomeMessage);
      }
    }, 650);

    return () => {
      mountedRef.current = false;
      window.clearTimeout(greetTimer);
      stopLiveVoiceSession();
    };
  }, [startLiveVoiceSession, stopLiveVoiceSession, speakFallbackArabic, welcomeMessage]);

  const callLiveActionApi = useCallback(
    async (payload: Record<string, unknown>) => {
      const token = getSessionToken();
      const res = await fetch('/api/ai/live/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          currencyCode: activeCurrency,
          ...payload,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        reply?: string;
        draft?: LiveActionDraft;
        receipt?: LiveCompletedReceipt;
        walletBalance?: number;
      };
      if (res.ok === false) {
        throw new Error(json.error || json.reply || 'تعذر تنفيذ الإجراء المطلوب.');
      }
      return json;
    },
    [activeCurrency]
  );

  const handleSubmitCommand = useCallback(
    async (rawCommand: string) => {
      const clean = rawCommand.trim();
      if (!clean || actionBusy) return;
      setCommandInput('');
      setActionError('');
      setLastUserUtterance(clean);

      if (cloudLiveReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
      }

      const currentDraft = draftRef.current;
      setActionBusy(true);
      try {
        const draftConfirmPayload =
          currentDraft?.kind === 'order'
            ? {
                activeDraft: {
                  ...currentDraft,
                  items: currentDraft.items.map((item, idx) => ({
                    productId: item.productId,
                    qty: idx === 0 ? orderQty : item.qty,
                  })),
                  dropoffGovernorate: draftGov,
                  dropoffDistrict: draftDist,
                  dropoffAddress: draftAddress,
                  paymentMethod: payFromWallet ? 'cod' : selectedPayMethod,
                  paymentReference: paymentRef.trim() || undefined,
                  payFromWallet,
                },
              }
            : currentDraft?.kind === 'craft_quote'
              ? {
                  activeDraft: {
                    ...currentDraft,
                    problemTitle: craftTitle.trim() || currentDraft.problemTitle,
                    problemDescription: craftDesc.trim() || currentDraft.problemDescription,
                    governorate: draftGov,
                    district: draftDist,
                    address: draftAddress,
                    urgency: craftUrgency,
                  },
                }
              : currentDraft?.kind === 'transport'
                ? {
                    activeDraft: {
                      ...currentDraft,
                      cargoTitle: trCargoTitle.trim() || currentDraft.cargoTitle,
                      vehicleType: trVehicle,
                      pickupGovernorate: draftGov,
                      pickupDistrict: draftDist,
                      pickupAddress: draftAddress,
                      dropoffGovernorate: trDropoffGov,
                      dropoffDistrict: trDropoffDist,
                      dropoffAddress: trDropoffAddr || currentDraft.dropoffAddress,
                      paymentMethod: payFromWallet ? 'cod' : selectedPayMethod,
                      paymentReference: paymentRef.trim() || undefined,
                      payFromWallet,
                    },
                  }
                : {};

        const data = await callLiveActionApi({
          action: 'interpret_and_prepare',
          command: clean,
          activeDraftKind: currentDraft?.kind || '',
          ...draftConfirmPayload,
        });

        if (data.draft) {
          hydrateDraftIntoForm(data.draft);
        }
        if (data.receipt) {
          setDraft(null);
          setReceipt(data.receipt);
          if (typeof data.walletBalance === 'number') {
            setWalletBalanceYer(data.walletBalance);
          }
          await onStateMutated?.();
        }
        if (data.reply) {
          setAssistantCaption(data.reply);
          if (!cloudLiveReadyRef.current) {
            void speakFallbackArabic(data.reply);
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة طلبك.';
        setActionError(msg);
        setAssistantCaption(msg);
        if (!cloudLiveReadyRef.current) {
          void speakFallbackArabic(msg);
        }
      } finally {
        setActionBusy(false);
      }
    },
    [
      actionBusy,
      callLiveActionApi,
      craftDesc,
      craftTitle,
      craftUrgency,
      draftAddress,
      draftDist,
      draftGov,
      hydrateDraftIntoForm,
      onStateMutated,
      orderQty,
      payFromWallet,
      paymentRef,
      selectedPayMethod,
      speakFallbackArabic,
      trCargoTitle,
      trDropoffAddr,
      trDropoffDist,
      trDropoffGov,
      trVehicle,
    ]
  );

  const handleConfirmActiveDraft = async () => {
    if (!draft || actionBusy) return;
    setActionError('');
    setActionBusy(true);

    try {
      let result: Awaited<ReturnType<typeof callLiveActionApi>>;

      if (draft.kind === 'order') {
        result = await callLiveActionApi({
          action: 'confirm_purchase',
          storeId: draft.storeId,
          items: draft.items.map((item, idx) => ({
            productId: item.productId,
            qty: idx === 0 ? orderQty : item.qty,
          })),
          dropoffGovernorate: draftGov,
          dropoffDistrict: draftDist,
          dropoffAddress: draftAddress,
          paymentMethod: payFromWallet ? 'cod' : selectedPayMethod,
          paymentReference: paymentRef.trim() || undefined,
          payFromWallet,
        });
      } else if (draft.kind === 'craft_quote') {
        result = await callLiveActionApi({
          action: 'confirm_craft_booking',
          storeId: draft.storeId,
          problemTitle: craftTitle.trim() || draft.problemTitle,
          problemDescription: craftDesc.trim() || draft.problemDescription,
          governorate: draftGov,
          district: draftDist,
          address: draftAddress,
          urgency: craftUrgency,
        });
      } else if (draft.kind === 'transport') {
        result = await callLiveActionApi({
          action: 'confirm_transport_booking',
          cargoTitle: trCargoTitle.trim() || draft.cargoTitle,
          cargoDescription: draft.cargoDescription,
          vehicleType: trVehicle,
          transportType: draft.transportType,
          pickupGovernorate: draftGov,
          pickupDistrict: draftDist,
          pickupAddress: draftAddress,
          dropoffGovernorate: trDropoffGov,
          dropoffDistrict: trDropoffDist,
          dropoffAddress: trDropoffAddr || draft.dropoffAddress,
          recipientName: draft.recipientName,
          recipientPhone: draft.recipientPhone,
          customerBudgetYer: draft.customerBudgetYer,
          paymentMethod: payFromWallet ? 'cod' : selectedPayMethod,
          paymentReference: paymentRef.trim() || undefined,
          payFromWallet,
        });
      } else {
        result = await callLiveActionApi({
          action: 'submit_wallet_topup',
          amount: draft.amountYer,
          walletProvider: selectedPayMethod === 'cod' ? 'jaib' : selectedPayMethod,
          referenceCode: paymentRef.trim(),
        });
      }

      if (result.receipt) {
        setDraft(null);
        setReceipt(result.receipt);
      }
      if (typeof result.walletBalance === 'number') {
        setWalletBalanceYer(result.walletBalance);
      }
      if (result.reply) {
        setAssistantCaption(result.reply);
        if (!cloudLiveReadyRef.current) {
          void speakFallbackArabic(result.reply);
        }
      }
      await onStateMutated?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر إتمام التأكيد، يرجى مراجعة البيانات.';
      setActionError(msg);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRefreshReceiptStatus = async () => {
    if (!receipt || actionBusy) return;
    setActionBusy(true);
    setActionError('');
    try {
      const data = await callLiveActionApi({
        action: 'check_live_status',
        trackingCode: receipt.trackingCode,
        entityId: receipt.id,
      });
      if (data.receipt) {
        setReceipt(data.receipt);
      }
      if (data.reply) {
        setAssistantCaption(data.reply);
        if (!cloudLiveReadyRef.current) {
          void speakFallbackArabic(data.reply);
        }
      }
      await onStateMutated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر تحديث الحالة الآن.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleMicToggle = () => {
    if (cloudLiveReady) {
      const next = !micMuted;
      setMicMuted(next);
      setVoiceHint(next ? 'الميكروفون مكتوم' : 'متصل صوتياً الآن — تكلّم مباشرة');
      return;
    }

    if (isSpeechRecActive && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setIsSpeechRecActive(false);
      setVoiceHint('تحدث عبر الميكروفون أو اكتب طلبك');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceHint('الإملاء الصوتي غير مدعوم في هذا المتصفح؛ اكتب طلبك.');
      return;
    }

    try {
      stopFallbackSpeech();
      const rec = new SpeechRec();
      rec.lang = customerInteractionSettings.voiceTone.language;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (evt) => {
        const spoken = evt.results?.[0]?.[0]?.transcript?.trim() || '';
        setIsSpeechRecActive(false);
        if (spoken) {
          setVoiceHint('أستمع إليك...');
          void handleSubmitCommand(spoken);
        }
      };
      rec.onerror = () => {
        setIsSpeechRecActive(false);
        setVoiceHint('تحدث عبر الميكروفون أو اكتب طلبك');
      };
      rec.onend = () => {
        setIsSpeechRecActive(false);
        setVoiceHint('تحدث عبر الميكروفون أو اكتب طلبك');
      };
      recognitionRef.current = rec;
      setIsSpeechRecActive(true);
      setVoiceHint('أستمع إليك الآن... تكلّم');
      rec.start();
    } catch {
      setIsSpeechRecActive(false);
      setVoiceHint('تحدث عبر الميكروفون أو اكتب طلبك');
    }
  };

  const handleCloseLive = () => {
    stopLiveVoiceSession();
    onCloseDrawer?.();
  };

  const activeGovObj = useMemo(
    () => governorates.find((g) => g.name === draftGov) || governorates[0],
    [governorates, draftGov]
  );
  const activeDropoffGovObj = useMemo(
    () => governorates.find((g) => g.name === trDropoffGov) || governorates[0],
    [governorates, trDropoffGov]
  );

  const liveOrderSubtotalYer = useMemo(() => {
    if (!draft || draft.kind !== 'order') return 0;
    return (draft.items[0]?.unitPriceYer || 0) * orderQty;
  }, [draft, orderQty]);

  const liveOrderTotalYer = useMemo(() => {
    if (!draft || draft.kind !== 'order') return 0;
    return liveOrderSubtotalYer + draft.deliveryFeeYer;
  }, [draft, liveOrderSubtotalYer]);

  const fmtMoney = (yerAmount: number) => {
    const converted = convertFromBaseYer(yerAmount, activeCurrency, currencyConfig);
    return formatCurrencyAmount(converted, activeCurrency);
  };

  const isListeningVisual = (cloudLiveReady && !micMuted) || isSpeechRecActive;
  const hasOverlayCard = Boolean(draft || receipt);

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="المساعد الصوتي المباشر لايف"
      data-testid="live-voice-overlay"
      className="fixed inset-0 z-50 bg-gradient-to-b from-[#07110E] via-[#0B1914] to-[#060C0A] text-white flex flex-col justify-between overflow-hidden"
    >
      {/* Subtle Ambient Aura Behind Voice Orb */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(14,124,91,0.26)_0%,rgba(212,164,89,0.06)_36%,transparent_68%)]"
      />

      {/* Minimal Top Bar */}
      <header className="relative z-10 px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              connState === 'live'
                ? 'bg-[#34D399] animate-pulse'
                : isSpeechRecActive
                  ? 'bg-rose-400 animate-ping'
                  : 'bg-[#D4A459]'
            }`}
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">
              {activePersona.name} · لايف
            </div>
            <div className="text-[11px] text-emerald-200/80 truncate">{voiceHint}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSpeakerMuted((s) => !s)}
            aria-label={speakerMuted ? 'تشغيل صوت المساعد' : 'كتم صوت المساعد'}
            className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center text-white cursor-pointer transition-colors"
          >
            {speakerMuted ? (
              <VolumeX className="w-5 h-5 text-amber-300" />
            ) : (
              <Volume2 className="w-5 h-5 text-emerald-300" />
            )}
          </button>
          <button
            type="button"
            data-testid="live-close-btn"
            onClick={handleCloseLive}
            aria-label="إغلاق وضع المساعد لايف"
            className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Center Voice Stage & Progressive Contextual Card */}
      <main
        data-testid="live-assistant-panel"
        className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-3 flex flex-col items-center"
      >
        <div
          className={`w-full max-w-xl mx-auto my-auto flex flex-col items-center ${
            hasOverlayCard ? 'gap-3 py-1' : 'gap-6 py-4'
          }`}
        >
        {/* Gemini-Live Voice Orb + Spoken Caption */}
        <div
          className={`flex flex-col items-center text-center transition-all duration-300 w-full ${
            hasOverlayCard ? 'gap-2' : 'gap-6'
          }`}
        >
          <div
            data-testid="live-voice-orb"
            className={`relative flex items-center justify-center transition-all duration-300 ${
              hasOverlayCard ? 'w-14 h-14' : 'w-36 h-36 sm:w-44 sm:h-44'
            }`}
          >
            <span
              className={`absolute inset-0 rounded-full transition-all duration-500 ${
                isSpeaking
                  ? 'bg-[#D4A459]/30 scale-125 animate-ping'
                  : isListeningVisual
                    ? 'bg-[#10B981]/25 scale-115 animate-pulse'
                    : 'bg-[#0E7C5B]/20 scale-105'
              }`}
            />
            <span
              className={`absolute inset-2 rounded-full border transition-all duration-300 ${
                isSpeaking
                  ? 'border-[#FCD34D]/60 scale-110'
                  : isListeningVisual
                    ? 'border-[#34D399]/60 scale-105'
                    : 'border-white/15'
              }`}
            />
            <div
              className={`relative rounded-full shadow-2xl flex items-center justify-center border border-white/25 bg-gradient-to-br ${
                isSpeaking
                  ? 'from-[#10B981] via-[#0E7C5B] to-[#D4A459]'
                  : isSpeechRecActive
                    ? 'from-rose-500 via-[#0E7C5B] to-[#083D2D]'
                    : 'from-[#149A72] via-[#0E7C5B] to-[#063628]'
              } ${hasOverlayCard ? 'w-12 h-12' : 'w-28 h-28 sm:w-32 sm:h-32'}`}
            >
              {/* Dynamic Audio Wave Bars */}
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className={`w-1.5 rounded-full bg-white/95 transition-all duration-300 ${
                      isSpeaking || actionBusy
                        ? bar % 2 === 0
                          ? hasOverlayCard
                            ? 'h-4 animate-bounce'
                            : 'h-10 animate-bounce'
                          : hasOverlayCard
                            ? 'h-2.5 animate-pulse'
                            : 'h-6 animate-pulse'
                        : isListeningVisual
                          ? bar === 1 || bar === 2
                            ? hasOverlayCard
                              ? 'h-3.5 animate-pulse'
                              : 'h-8 animate-pulse'
                            : hasOverlayCard
                              ? 'h-2'
                              : 'h-4'
                          : hasOverlayCard
                            ? 'h-2'
                            : 'h-3'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {lastUserUtterance && (
            <p className="text-xs sm:text-sm text-emerald-200/80 max-w-md truncate">
              «{lastUserUtterance}»
            </p>
          )}

          <p
            aria-live="polite"
            data-testid="live-caption-text"
            className={`font-bold text-white leading-relaxed ${
              hasOverlayCard ? 'text-xs sm:text-sm max-w-lg' : 'text-xl sm:text-2xl max-w-xl'
            }`}
          >
            {actionBusy ? 'لحظة واحدة، أجهّز طلبك الآن...' : assistantCaption}
          </p>
        </div>

        {/* Contextual Draft Card (Hidden until user initiates an action) */}
        {draft && (
          <div
            data-testid="live-draft-card"
            className="w-full max-w-lg text-right bg-white text-[#121619] border border-emerald-200 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#ECE9E1] pb-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#121619]">
                {draft.kind === 'order' ? (
                  <ShoppingBag className="w-4 h-4 text-[#0E7C5B]" />
                ) : draft.kind === 'craft_quote' ? (
                  <Wrench className="w-4 h-4 text-[#0E7C5B]" />
                ) : draft.kind === 'transport' ? (
                  <Truck className="w-4 h-4 text-[#0E7C5B]" />
                ) : (
                  <Wallet className="w-4 h-4 text-[#0E7C5B]" />
                )}
                <span>
                  {draft.kind === 'order'
                    ? 'تأكيد طلب الشراء'
                    : draft.kind === 'craft_quote'
                      ? 'تأكيد حجز الفني'
                      : draft.kind === 'transport'
                        ? 'تأكيد طلب النقل المباشر'
                        : 'تأكيد شحن المحفظة'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setActionError('');
                  setAssistantCaption(welcomeMessage);
                }}
                className="text-xs font-bold text-[#4B5563] hover:text-rose-700 cursor-pointer"
              >
                إلغاء
              </button>
            </div>

            {draft.kind === 'order' && (
              <div className="space-y-2.5 text-xs">
                <div className="bg-[#F7F6F2] rounded-xl p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#121619] truncate">
                      {draft.items[0]?.title}
                    </div>
                    <div className="text-[11px] text-[#4B5563] truncate">
                      {draft.storeName} · سعر الوحدة {fmtMoney(draft.items[0]?.unitPriceYer || 0)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="إنقاص الكمية"
                      onClick={() => setOrderQty((q) => Math.max(1, q - 1))}
                      className="w-8 h-8 rounded-lg border border-[#D1CEC5] bg-white font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-6 text-center font-mono-num font-bold">{orderQty}</span>
                    <button
                      type="button"
                      aria-label="زيادة الكمية"
                      onClick={() => setOrderQty((q) => Math.min(20, q + 1))}
                      className="w-8 h-8 rounded-lg border border-[#D1CEC5] bg-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">المحافظة</span>
                    <select
                      value={draftGov}
                      onChange={(e) => {
                        const nextGov = e.target.value;
                        setDraftGov(nextGov);
                        const found = governorates.find((g) => g.name === nextGov);
                        if (found?.districts[0]) setDraftDist(found.districts[0]);
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      {governorates.map((g) => (
                        <option key={g.name} value={g.name}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">المديرية</span>
                    <select
                      value={draftDist}
                      onChange={(e) => setDraftDist(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      {(activeGovObj?.districts || [draftDist]).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1 text-[11px]">
                  <span className="font-bold text-[#4B5563] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    <span>العنوان التفصيلي</span>
                  </span>
                  <input
                    type="text"
                    value={draftAddress}
                    onChange={(e) => setDraftAddress(e.target.value)}
                    placeholder="الحي، الشارع، أقرب معلم بارز"
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                  />
                </label>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#4B5563]">
                    طريقة الدفع (المحفظة: <span className="font-mono-num text-[#0E7C5B]">{fmtMoney(walletBalanceYer)}</span>)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={walletBalanceYer < liveOrderTotalYer}
                      onClick={() => setPayFromWallet(true)}
                      className={`px-2.5 min-h-[38px] rounded-xl border text-[11px] font-bold cursor-pointer ${
                        payFromWallet
                          ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                          : 'bg-[#F7F6F2] text-[#121619] border-[#D1CEC5] disabled:opacity-50'
                      }`}
                    >
                      من محفظة المنصة
                    </button>
                    <button
                      type="button"
                      disabled={!draft.codEligible}
                      onClick={() => {
                        setPayFromWallet(false);
                        setSelectedPayMethod('cod');
                      }}
                      className={`px-2.5 min-h-[38px] rounded-xl border text-[11px] font-bold cursor-pointer ${
                        !payFromWallet && selectedPayMethod === 'cod'
                          ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                          : 'bg-[#F7F6F2] text-[#121619] border-[#D1CEC5] disabled:opacity-50'
                      }`}
                    >
                      الدفع عند الاستلام
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {draft.availablePaymentMethods
                      .filter((m) => m.code !== 'cod')
                      .slice(0, 4)
                      .map((m) => (
                        <button
                          key={m.code}
                          type="button"
                          onClick={() => {
                            setPayFromWallet(false);
                            setSelectedPayMethod(m.code);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            !payFromWallet && selectedPayMethod === m.code
                              ? 'bg-[#121619] text-white border-[#121619]'
                              : 'bg-white text-[#121619] border-[#D1CEC5]'
                          }`}
                        >
                          {m.nameAr}
                        </button>
                      ))}
                  </div>
                  {!payFromWallet && selectedPayMethod !== 'cod' && (
                    <label className="block space-y-1 text-[11px] pt-1">
                      <span className="font-bold text-[#4B5563]">رقم الحوالة / الإشعار المرجعي</span>
                      <input
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder="أدخل رقم إشعار التحويل الحقيقي"
                        className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs font-mono-num"
                      />
                    </label>
                  )}
                </div>

                <div className="bg-[#F2FBF8] border border-[#0E7C5B]/25 rounded-xl p-2.5 flex items-center justify-between text-xs font-bold">
                  <span className="text-[#065F46]">
                    الإجمالي شامل التوصيل ({fmtMoney(draft.deliveryFeeYer)}):
                  </span>
                  <span className="font-mono-num text-sm text-[#0E7C5B]">
                    {fmtMoney(liveOrderTotalYer)}
                  </span>
                </div>
              </div>
            )}

            {draft.kind === 'craft_quote' && (
              <div className="space-y-2 text-xs">
                <div className="font-bold text-[#121619]">
                  الجهة المهنية: <span className="text-[#0E7C5B]">{draft.storeName}</span>
                </div>
                <label className="block space-y-1 text-[11px]">
                  <span className="font-bold text-[#4B5563]">عنوان المشكلة / الخدمة</span>
                  <input
                    type="text"
                    value={craftTitle}
                    onChange={(e) => setCraftTitle(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                  />
                </label>
                <label className="block space-y-1 text-[11px]">
                  <span className="font-bold text-[#4B5563]">وصف العمل المطلوب</span>
                  <textarea
                    rows={2}
                    value={craftDesc}
                    onChange={(e) => setCraftDesc(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">الأولوية</span>
                    <select
                      value={craftUrgency}
                      onChange={(e) =>
                        setCraftUrgency(e.target.value as 'normal' | 'urgent' | 'emergency')
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      <option value="normal">عادي</option>
                      <option value="urgent">عاجل</option>
                      <option value="emergency">طوارئ</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">العنوان</span>
                    <input
                      type="text"
                      value={draftAddress}
                      onChange={(e) => setDraftAddress(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    />
                  </label>
                </div>
              </div>
            )}

            {draft.kind === 'transport' && (
              <div className="space-y-2 text-xs">
                <label className="block space-y-1 text-[11px]">
                  <span className="font-bold text-[#4B5563]">وصف الشحنة أو المشوار</span>
                  <input
                    type="text"
                    value={trCargoTitle}
                    onChange={(e) => setTrCargoTitle(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">فئة المركبة</span>
                    <select
                      value={trVehicle}
                      onChange={(e) => setTrVehicle(e.target.value as TransportVehicleType)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      <option value="motorcycle">دباب / توصيل سريع</option>
                      <option value="sedan">سيارة خاصة (سيدان)</option>
                      <option value="pickup">بيك أب / هايلوكس</option>
                      <option value="van">فان / باص متوسط</option>
                      <option value="truck">دينا / نقل ثقيل</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">محافظة الوجهة</span>
                    <select
                      value={trDropoffGov}
                      onChange={(e) => {
                        const ng = e.target.value;
                        setTrDropoffGov(ng);
                        const found = governorates.find((g) => g.name === ng);
                        if (found?.districts[0]) setTrDropoffDist(found.districts[0]);
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      {governorates.map((g) => (
                        <option key={g.name} value={g.name}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">مديرية الوجهة</span>
                    <select
                      value={trDropoffDist}
                      onChange={(e) => setTrDropoffDist(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      {(activeDropoffGovObj?.districts || [trDropoffDist]).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">عنوان التسليم</span>
                    <input
                      type="text"
                      value={trDropoffAddr}
                      onChange={(e) => setTrDropoffAddr(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    />
                  </label>
                </div>
                <div className="bg-[#F2FBF8] border border-[#0E7C5B]/25 rounded-xl p-2 flex items-center justify-between text-xs font-bold">
                  <span className="text-[#065F46]">التعرفة التقديرية:</span>
                  <span className="font-mono-num text-[#0E7C5B]">
                    {fmtMoney(draft.customerBudgetYer)}
                  </span>
                </div>
              </div>
            )}

            {draft.kind === 'wallet_topup' && (
              <div className="space-y-2 text-xs">
                <div className="font-bold text-[#121619]">
                  مبلغ الشحن:{' '}
                  <span className="font-mono-num text-[#0E7C5B]">
                    {fmtMoney(draft.amountYer)}
                  </span>
                </div>
                <label className="block space-y-1 text-[11px]">
                  <span className="font-bold text-[#4B5563]">رقم الحوالة / الإشعار المرجعي</span>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="أدخل رقم الحوالة الحقيقي"
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs font-mono-num"
                  />
                </label>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px]"
              >
                {actionError}
              </div>
            )}

            <button
              type="button"
              data-testid="live-confirm-action-btn"
              disabled={actionBusy}
              onClick={() => void handleConfirmActiveDraft()}
              className="w-full min-h-[46px] bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-60 text-white font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {actionBusy
                  ? 'جاري التأكيد...'
                  : draft.kind === 'order'
                    ? 'تأكيد وإتمام الشراء الآن'
                    : draft.kind === 'craft_quote'
                      ? 'تأكيد حجز الصيانة'
                      : draft.kind === 'transport'
                        ? 'تأكيد طلب النقل'
                        : 'إرسال طلب الشحن'}
              </span>
            </button>
          </div>
        )}

        {/* Contextual Receipt & Live Tracking Card (Shown after completion) */}
        {receipt && (
          <div
            data-testid="live-receipt-card"
            className="w-full max-w-lg text-right bg-white text-[#121619] border border-emerald-200 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#0E7C5B]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>تمت العملية بنجاح</span>
              </div>
              {receipt.trackingCode && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(receipt.trackingCode || '');
                    setCopiedCode(true);
                    window.setTimeout(() => setCopiedCode(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F2FBF8] border border-[#0E7C5B]/30 text-xs font-mono-num font-bold text-[#0E7C5B] cursor-pointer"
                >
                  <span>{receipt.trackingCode}</span>
                  {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>
              )}
            </div>

            <div className="bg-[#F7F6F2] rounded-xl p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#4B5563]">الحالة الحالية:</span>
                <span className="font-bold text-[#0E7C5B]">{receipt.statusLabelAr}</span>
              </div>
              {receipt.deliveryPin && (
                <div className="flex items-center justify-between gap-2 border-t border-[#E2DFD7] pt-2">
                  <span className="font-bold text-[#78350F]">رمز استلام الطلب (PIN):</span>
                  <span
                    data-testid="live-receipt-pin"
                    className="px-2.5 py-0.5 rounded-lg bg-[#FEF3C7] border border-[#D4A459] text-[#78350F] font-mono-num font-extrabold text-sm"
                  >
                    {receipt.deliveryPin}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="live-refresh-status-btn"
                disabled={actionBusy}
                onClick={() => void handleRefreshReceiptStatus()}
                className="min-h-[42px] px-3 rounded-xl border border-[#0E7C5B] bg-[#F2FBF8] hover:bg-[#E4F6EF] text-[#0E7C5B] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${actionBusy ? 'animate-spin' : ''}`} />
                <span>تحديث الحالة</span>
              </button>

              {receipt.kind === 'order' && onInspectOrder ? (
                <button
                  type="button"
                  onClick={() => {
                    onInspectOrder(receipt.id);
                    handleCloseLive();
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-[#121619] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>فتح التتبع</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onNavigateSection?.(receipt.kind === 'transport' ? 'transport' : 'storefront');
                    handleCloseLive();
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-[#121619] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>عرض الطلب</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setReceipt(null);
                setDraft(null);
                setAssistantCaption(welcomeMessage);
              }}
              className="w-full py-1.5 text-xs font-bold text-[#4B5563] hover:text-[#121619] cursor-pointer"
            >
              طلب جديد
            </button>
          </div>
        )}
        </div>
      </main>

      {/* Bottom Gemini-Live Dock: Subtle Spoken/Text Pill + Mic & End Call Buttons */}
      <footer className="relative z-10 px-4 sm:px-6 pb-5 pt-2 flex flex-col items-center gap-3.5 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmitCommand(commandInput);
          }}
          className="w-full max-w-md flex items-center gap-2 bg-white/10 border border-white/15 rounded-full p-1.5 backdrop-blur-md"
        >
          <input
            type="text"
            data-testid="live-command-input"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            disabled={actionBusy}
            placeholder="تحدث أو اكتب ما تريده مباشرة..."
            aria-label="أمر المساعد لايف"
            className="flex-1 min-w-0 bg-transparent px-3.5 py-2 text-xs sm:text-sm text-white placeholder:text-white/55 focus:outline-none"
          />
          <button
            type="submit"
            data-testid="live-command-submit-btn"
            disabled={actionBusy || !commandInput.trim()}
            aria-label="إرسال للمساعد لايف"
            className="w-10 h-10 rounded-full bg-[#0E7C5B] hover:bg-[#10906A] disabled:opacity-40 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <div className="flex items-center justify-center gap-6">
          <button
            type="button"
            data-testid="live-voice-toggle-btn"
            onClick={handleMicToggle}
            aria-label={
              cloudLiveReady
                ? micMuted
                  ? 'إلغاء كتم الميكروفون'
                  : 'كتم الميكروفون'
                : isSpeechRecActive
                  ? 'إيقاف الاستماع'
                  : 'تحدث بالصوت'
            }
            className={`w-14 h-14 rounded-full flex items-center justify-center border shadow-xl cursor-pointer transition-all ${
              isSpeechRecActive
                ? 'bg-rose-500 border-rose-300 text-white scale-105'
                : cloudLiveReady && micMuted
                  ? 'bg-white/15 border-white/25 text-rose-300'
                  : 'bg-[#0E7C5B] hover:bg-[#10906A] border-emerald-300/40 text-white'
            }`}
          >
            {cloudLiveReady && micMuted ? (
              <MicOff className="w-6 h-6" />
            ) : (
              <Mic className="w-6 h-6" />
            )}
          </button>

          <button
            type="button"
            data-testid="live-end-call-btn"
            onClick={handleCloseLive}
            aria-label="إنهاء المساعد لايف"
            className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 border border-rose-400/40 text-white flex items-center justify-center shadow-xl cursor-pointer transition-colors"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      </footer>
    </div>
  );
};

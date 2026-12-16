import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Check,
  MapPin,
  Mic,
  MicOff,
  PackageCheck,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Truck,
  Volume2,
  VolumeX,
  Wallet,
  Wrench,
  ShoppingBag,
  AlertCircle,
} from 'lucide-react';
import type {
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
import { playArabicSpeech } from '../utils/arabicSpeechPlayer';
import {
  LIVE_WORKFLOW_STEPS,
  base64ToPcm16Float32,
  computeLiveWorkflowStage,
  pcm16FloatToBase64,
  type LiveActionDraft,
  type LiveCompletedReceipt,
  type LiveConnectionState,
  type LiveTranscriptEntry,
} from '../utils/liveAssistantEngine';

interface LiveAssistantPanelProps {
  currentUser: PlatformUser;
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  activeCurrency: SupportedCurrencyCode;
  autoConnectVoice?: boolean;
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
  onStateMutated,
  onInspectOrder,
  onNavigateSection,
  onCloseDrawer,
}) => {
  const currencyConfig = config.currencyConfig || DEFAULT_CURRENCY_CONFIG;

  // Live audio connection state
  const [connState, setConnState] = useState<LiveConnectionState>('idle');
  const [liveError, setLiveError] = useState('');
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [cloudLiveReady, setCloudLiveReady] = useState(false);

  // Refs to avoid stale closures inside audio callbacks
  const micMutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Guided Live workflow state
  const [transcript, setTranscript] = useState<LiveTranscriptEntry[]>(() => [
    {
      id: 'live-welcome',
      role: 'assistant',
      text: `أهلاً بك يا ${currentUser.name.split(' ')[0]} في وضع المساعد لايف! قل أو اكتب ما تريد شراءه أو حجزه (منتج، فني صيانة، توصيل، أو متابعة طلبك) وسأكمله معك خطوة بخطوة حتى التسليم.`,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [commandInput, setCommandInput] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // Editable Draft state
  const [draft, setDraft] = useState<LiveActionDraft | null>(null);
  const [orderQty, setOrderQty] = useState(1);
  const [draftGov, setDraftGov] = useState(currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة');
  const [draftDist, setDraftDist] = useState(currentUser.district || governorates[0]?.districts[0] || 'السبعين');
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
  const [trDropoffGov, setTrDropoffGov] = useState(currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة');
  const [trDropoffDist, setTrDropoffDist] = useState(currentUser.district || governorates[0]?.districts[0] || 'السبعين');
  const [trDropoffAddr, setTrDropoffAddr] = useState('');

  // Completion & persistent tracking state
  const [receipt, setReceipt] = useState<LiveCompletedReceipt | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [walletBalanceYer, setWalletBalanceYer] = useState(currentUser.walletBalance);

  useEffect(() => {
    setWalletBalanceYer(currentUser.walletBalance);
  }, [currentUser.walletBalance]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    if (speakerMuted) {
      for (const src of activeSourcesRef.current) {
        try {
          src.stop();
        } catch {}
      }
      activeSourcesRef.current.clear();
      nextStartTimeRef.current = 0;
    }
  }, [speakerMuted]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [transcript, draft, receipt]);

  const appendTranscript = useCallback(
    (role: LiveTranscriptEntry['role'], text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setTranscript((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.role === role && role !== 'system' && Date.now() - Date.parse(last.timestamp) < 2500 && last.text.length < 220 && clean.length < 80) {
          return [
            ...prev.slice(0, -1),
            { ...last, text: `${last.text} ${clean}`.trim(), timestamp: new Date().toISOString() },
          ];
        }
        return [
          ...prev,
          {
            id: `lt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            role,
            text: clean,
            timestamp: new Date().toISOString(),
          },
        ];
      });
    },
    []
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
        setSelectedPayMethod(nextDraft.codEligible ? 'cod' : nextDraft.availablePaymentMethods[0]?.code || 'jaib');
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

  const clearQueuedPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {}
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const play24kPcmChunk = useCallback(
    async (base64Pcm: string) => {
      if (speakerMutedRef.current || !base64Pcm) return;
      const samples = base64ToPcm16Float32(base64Pcm);
      if (samples.length === 0) return;

      if (!playbackCtxRef.current || playbackCtxRef.current.state === 'closed') {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        playbackCtxRef.current = new AudioCtx({ sampleRate: 24000 });
        nextStartTimeRef.current = 0;
      }
      const ctx = playbackCtxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const buffer = ctx.createBuffer(1, samples.length, 24000);
      buffer.getChannelData(0).set(samples);

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      const startAt = Math.max(ctx.currentTime + 0.015, nextStartTimeRef.current);
      nextStartTimeRef.current = startAt + buffer.duration;
      activeSourcesRef.current.add(source);
      source.onended = () => {
        activeSourcesRef.current.delete(source);
      };
      source.start(startAt);
    },
    []
  );

  const stopLiveVoiceSession = useCallback(() => {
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
    if (playbackCtxRef.current) {
      try {
        void playbackCtxRef.current.close();
      } catch {}
      playbackCtxRef.current = null;
    }
    setCloudLiveReady(false);
    setConnState('idle');
  }, [clearQueuedPlayback]);

  useEffect(() => {
    return () => {
      stopLiveVoiceSession();
    };
  }, [stopLiveVoiceSession]);

  const startLiveVoiceSession = useCallback(async () => {
    if (connState === 'connecting' || connState === 'live') {
      stopLiveVoiceSession();
      return;
    }

    setLiveError('');
    setConnState('connecting');

    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('المتصفح الحالي لا يدعم الوصول للميكروفون؛ يمكنك استخدام الأوامر الكتابية بالأسفل.');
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
      micStreamRef.current = stream;
    } catch (err) {
      setConnState('error');
      setLiveError(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'تم رفض إذن الميكروفون. فعّل إذن الصوت أو تابع بالكتابة والأزرار التفاعلية بالأسفل.'
          : err instanceof Error
            ? err.message
            : 'تعذر فتح الميكروفون؛ يمكنك المتابعة بالأزرار والكتابة بالأسفل.'
      );
      return;
    }

    try {
      const token = getSessionToken();
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/ai-live${token ? `?token=${encodeURIComponent(token)}` : ''}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data || '{}')) as {
            type?: string;
            data?: string;
            text?: string;
            message?: string;
            code?: string;
            draft?: LiveActionDraft;
            receipt?: LiveCompletedReceipt;
            walletBalance?: number;
            reply?: string;
          };
          if (msg.type === 'live_ready') {
            setCloudLiveReady(true);
            setConnState('live');
            appendTranscript('system', 'تم الاتصال الصوتي المباشر (لايف) — تحدث الآن بحرية.');
          } else if (msg.type === 'audio' && msg.data) {
            void play24kPcmChunk(msg.data);
          } else if (msg.type === 'interrupted') {
            clearQueuedPlayback();
          } else if (msg.type === 'input_transcript' && msg.text) {
            appendTranscript('user', msg.text);
          } else if (msg.type === 'output_transcript' && msg.text) {
            appendTranscript('assistant', msg.text);
          } else if (msg.type === 'live_draft' && msg.draft) {
            hydrateDraftIntoForm(msg.draft);
            if (msg.reply) appendTranscript('assistant', msg.reply);
          } else if (msg.type === 'live_completed' && msg.receipt) {
            setDraft(null);
            setReceipt(msg.receipt);
            if (typeof msg.walletBalance === 'number') {
              setWalletBalanceYer(msg.walletBalance);
            }
            if (msg.reply) appendTranscript('assistant', msg.reply);
            void onStateMutated?.();
          } else if (msg.type === 'error') {
            setLiveError(msg.message || 'تعذر تشغيل بث الصوت السحابي.');
            setCloudLiveReady(false);
            setConnState('error');
          } else if (msg.type === 'live_closed') {
            setCloudLiveReady(false);
            setConnState('idle');
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onerror = () => {
        setLiveError('تعذر الاتصال بخدمة البث الصوتي المباشر؛ يمكنك المتابعة عبر الأوامر التفاعلية بالأسفل.');
        setConnState('error');
      };

      ws.onopen = async () => {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const captureCtx = new AudioCtx({ sampleRate: 16000 });
        captureCtxRef.current = captureCtx;
        if (captureCtx.state === 'suspended') {
          await captureCtx.resume();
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
      };
    } catch (err) {
      stopLiveVoiceSession();
      setConnState('error');
      setLiveError(err instanceof Error ? err.message : 'تعذر بدء جلسة الصوت المباشر.');
    }
  }, [
    appendTranscript,
    clearQueuedPlayback,
    connState,
    hydrateDraftIntoForm,
    onStateMutated,
    play24kPcmChunk,
    stopLiveVoiceSession,
  ]);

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
      if (!res.ok) {
        throw new Error(json.error || json.reply || 'تعذر تنفيذ الإجراء المطلوب.');
      }
      return json;
    },
    [activeCurrency]
  );

  const handleSubmitCommand = async (rawCommand: string) => {
    const clean = rawCommand.trim();
    if (!clean || actionBusy) return;
    setCommandInput('');
    setActionError('');
    appendTranscript('user', clean);

    if (cloudLiveReady && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
    }

    setActionBusy(true);
    try {
      const data = await callLiveActionApi({
        action: 'interpret_and_prepare',
        command: clean,
        activeDraftKind: draft?.kind || '',
      });
      if (data.draft) {
        hydrateDraftIntoForm(data.draft);
      }
      if (data.receipt) {
        setDraft(null);
        setReceipt(data.receipt);
      }
      if (data.reply) {
        appendTranscript('assistant', data.reply);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة طلبك.';
      setActionError(msg);
      appendTranscript('assistant', msg);
    } finally {
      setActionBusy(false);
    }
  };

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
        appendTranscript('assistant', result.reply);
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
        appendTranscript('assistant', data.reply);
      }
      await onStateMutated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر تحديث الحالة الآن.');
    } finally {
      setActionBusy(false);
    }
  };

  const stage = computeLiveWorkflowStage({
    hasDraft: Boolean(draft),
    isSubmitting: actionBusy && Boolean(draft),
    hasReceipt: Boolean(receipt),
  });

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

  return (
    <div
      dir="rtl"
      data-testid="live-assistant-panel"
      className="flex flex-col flex-1 min-h-0 bg-[#F7F6F2]"
    >
      {/* Top Voice Connection & Audio Controls */}
      <div className="px-3 py-2.5 bg-white border-b border-[#E2DFD7] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                connState === 'live'
                  ? 'bg-[#E4F6EF] text-[#0E7C5B]'
                  : connState === 'connecting'
                    ? 'bg-amber-50 text-amber-800'
                    : connState === 'error'
                      ? 'bg-rose-50 text-rose-800'
                      : 'bg-[#F3F1EB] text-[#4B5563]'
              }`}
            >
              <Radio
                className={`w-3.5 h-3.5 ${
                  connState === 'live' ? 'animate-pulse text-[#0E7C5B]' : ''
                }`}
              />
              <span>
                {connState === 'live'
                  ? 'بث صوتي مباشر نشط'
                  : connState === 'connecting'
                    ? 'جاري ربط الصوت...'
                    : connState === 'error'
                      ? 'البث الصوتي غير متاح'
                      : 'وضع المساعد لايف التفاعلي'}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="live-voice-toggle-btn"
              onClick={() => void startLiveVoiceSession()}
              className={`px-3 min-h-[38px] rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                connState === 'live' || connState === 'connecting'
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'bg-[#0E7C5B] text-white hover:bg-[#0B6449]'
              }`}
            >
              {connState === 'live' || connState === 'connecting' ? (
                <>
                  <MicOff className="w-3.5 h-3.5 shrink-0" />
                  <span>إيقاف الصوت</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 shrink-0" />
                  <span>تحدث لايف</span>
                </>
              )}
            </button>

            {connState === 'live' && (
              <button
                type="button"
                onClick={() => setMicMuted((m) => !m)}
                aria-label={micMuted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
                className="min-w-[38px] min-h-[38px] rounded-xl border border-[#D1CEC5] bg-white flex items-center justify-center text-[#121619] cursor-pointer"
              >
                {micMuted ? <MicOff className="w-4 h-4 text-rose-600" /> : <Mic className="w-4 h-4 text-[#0E7C5B]" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSpeakerMuted((s) => !s)}
              aria-label={speakerMuted ? 'تشغيل السماعة' : 'كتم السماعة'}
              className="min-w-[38px] min-h-[38px] rounded-xl border border-[#D1CEC5] bg-white flex items-center justify-center text-[#121619] cursor-pointer"
            >
              {speakerMuted ? <VolumeX className="w-4 h-4 text-amber-600" /> : <Volume2 className="w-4 h-4 text-[#0E7C5B]" />}
            </button>
          </div>
        </div>

        {/* Sticky 4-Step Live Task Progress Bar */}
        <div
          data-testid="live-progress-steps"
          className="grid grid-cols-4 gap-1 pt-0.5"
        >
          {LIVE_WORKFLOW_STEPS.map((s) => {
            const activeIndex = LIVE_WORKFLOW_STEPS.findIndex((x) => x.stage === stage);
            const myIndex = LIVE_WORKFLOW_STEPS.findIndex((x) => x.stage === s.stage);
            const isCurrent = s.stage === stage;
            const isCompleted = myIndex < activeIndex || (stage === 'tracking' && s.stage === 'tracking');
            return (
              <div
                key={s.stage}
                className={`rounded-lg px-1.5 py-1.5 text-center border text-[10px] font-bold transition-colors ${
                  isCurrent
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : isCompleted
                      ? 'bg-[#E4F6EF] text-[#0B6449] border-[#0E7C5B]/30'
                      : 'bg-[#F7F6F2] text-[#6B7280] border-[#E2DFD7]'
                }`}
              >
                <div className="truncate">
                  {s.stepNumber}. {s.labelAr}
                </div>
              </div>
            );
          })}
        </div>

        {liveError && (
          <div
            role="alert"
            className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>{liveError}</span>
          </div>
        )}
      </div>

      {/* Main Scrollable Area: Transcript + Interactive Draft + Live Tracking Receipt */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-3">
        {/* Quick Live Task Chips when starting */}
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'شراء عسل سدر', cmd: 'أريد شراء عسل سدر دوعني' },
            { label: 'شراء بن حرازي', cmd: 'أريد شراء بن حرازي' },
            { label: 'حجز فني صيانة', cmd: 'احجز لي فني صيانة طاقة شمسية عاجل' },
            { label: 'توصيل مباشر', cmd: 'أبغى توصيل طرد مباشر بسيارة بيك اب' },
            { label: 'متابعة طلبي', cmd: 'تتبع آخر طلب لي' },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={actionBusy}
              onClick={() => void handleSubmitCommand(chip.cmd)}
              className="px-2.5 min-h-[34px] bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#121619] rounded-xl text-[11px] font-bold cursor-pointer"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Live Transcript Feed */}
        <div aria-live="polite" className="space-y-2">
          {transcript.slice(-8).map((entry) => (
            <div
              key={entry.id}
              className={`rounded-xl p-2.5 text-xs leading-relaxed ${
                entry.role === 'user'
                  ? 'bg-[#0E7C5B] text-white mr-6'
                  : entry.role === 'system'
                    ? 'bg-[#EEF6F3] border border-[#0E7C5B]/25 text-[#065F46] text-[11px]'
                    : 'bg-white border border-[#E2DFD7] text-[#121619] ml-3'
              }`}
            >
              <p className="whitespace-pre-line">{entry.text}</p>
              {entry.role === 'assistant' && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => void playArabicSpeech({ text: entry.text }).catch(() => undefined)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-[#0E7C5B] bg-[#F2FBF8] border border-[#0E7C5B]/25 rounded-lg cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>استماع</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Interactive Draft Confirmation Card (Stage 2 & 3) */}
        {draft && (
          <div
            data-testid="live-draft-card"
            className="bg-white border-2 border-[#0E7C5B] rounded-2xl p-3 space-y-2 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#ECE9E1] pb-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#121619]">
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
                    ? 'مسودة شراء جاهزة للتأكيد'
                    : draft.kind === 'craft_quote'
                      ? 'مسودة حجز فني صيانة'
                      : draft.kind === 'transport'
                        ? 'مسودة حجز نقل مباشر'
                        : 'مسودة شحن محفظة'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setActionError('');
                }}
                className="text-[11px] font-bold text-[#4B5563] hover:text-rose-700 cursor-pointer"
              >
                إلغاء المسودة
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

                {/* Delivery Address Fields */}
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
                    <span>العنوان التفصيلي للتسليم</span>
                  </span>
                  <input
                    type="text"
                    value={draftAddress}
                    onChange={(e) => setDraftAddress(e.target.value)}
                    placeholder="الحي، الشارع، أقرب معلم بارز"
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                  />
                </label>

                {/* Payment Method Choice */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#4B5563]">
                    طريقة الدفع (رصيد محفظتك: <span className="font-mono-num text-[#0E7C5B]">{fmtMoney(walletBalanceYer)}</span>)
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

                {/* Totals Bar */}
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
                  <span className="font-bold text-[#4B5563]">وصف العطل أو العمل المطلوب</span>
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
                      onChange={(e) => setCraftUrgency(e.target.value as 'normal' | 'urgent' | 'emergency')}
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
                  <span className="font-mono-num text-[#0E7C5B]">{fmtMoney(draft.customerBudgetYer)}</span>
                </div>
              </div>
            )}

            {draft.kind === 'wallet_topup' && (
              <div className="space-y-2 text-xs">
                <div className="font-bold text-[#121619]">
                  مبلغ الشحن: <span className="font-mono-num text-[#0E7C5B]">{fmtMoney(draft.amountYer)}</span>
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
              <div role="alert" className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px]">
                {actionError}
              </div>
            )}

            <button
              type="button"
              data-testid="live-confirm-action-btn"
              disabled={actionBusy}
              onClick={() => void handleConfirmActiveDraft()}
              className="w-full min-h-[44px] bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-60 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {actionBusy
                  ? 'جاري التنفيذ وتوثيق العملية...'
                  : draft.kind === 'order'
                    ? 'تأكيد وإتمام الشراء الآن'
                    : draft.kind === 'craft_quote'
                      ? 'تأكيد وإرسال حجز الصيانة'
                      : draft.kind === 'transport'
                        ? 'تأكيد وإرسال طلب النقل'
                        : 'إرسال طلب الشحن الآن'}
              </span>
            </button>
          </div>
        )}

        {/* Stage 4 Persistent Tracking & Completion Receipt */}
        {receipt && (
          <div
            data-testid="live-receipt-card"
            className="bg-white border-2 border-[#0E7C5B] rounded-2xl p-3.5 space-y-2.5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#0E7C5B]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>تمت العملية بنجاح — متابعة مباشرة</span>
              </div>
              {receipt.trackingCode && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(receipt.trackingCode || '');
                    setCopiedCode(true);
                    window.setTimeout(() => setCopiedCode(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F2FBF8] border border-[#0E7C5B]/30 text-[11px] font-mono-num font-bold text-[#0E7C5B] cursor-pointer"
                >
                  <span>{receipt.trackingCode}</span>
                  {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>
              )}
            </div>

            <div className="text-xs text-[#121619] leading-relaxed">
              {receipt.summaryAr}
            </div>

            <div className="bg-[#F7F6F2] rounded-xl p-2.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#4B5563]">الحالة الحالية:</span>
                <span className="font-bold text-[#0E7C5B]">{receipt.statusLabelAr}</span>
              </div>
              {receipt.deliveryPin && (
                <div className="flex items-center justify-between gap-2 border-t border-[#E2DFD7] pt-1.5">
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
                className="min-h-[40px] px-2.5 rounded-xl border border-[#0E7C5B] bg-[#F2FBF8] hover:bg-[#E4F6EF] text-[#0E7C5B] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${actionBusy ? 'animate-spin' : ''}`} />
                <span>تحديث الحالة الآن</span>
              </button>

              {receipt.kind === 'order' && onInspectOrder ? (
                <button
                  type="button"
                  onClick={() => {
                    onInspectOrder(receipt.id);
                    onCloseDrawer?.();
                  }}
                  className="min-h-[40px] px-2.5 rounded-xl bg-[#121619] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>فتح خريطة التتبع</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onNavigateSection?.(
                      receipt.kind === 'transport' ? 'transport' : 'storefront'
                    );
                    onCloseDrawer?.();
                  }}
                  className="min-h-[40px] px-2.5 rounded-xl bg-[#121619] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>الانتقال للقسم</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setReceipt(null);
                setDraft(null);
              }}
              className="w-full py-1.5 text-[11px] font-bold text-[#4B5563] hover:text-[#121619] cursor-pointer"
            >
              بدء طلب أو حجز جديد
            </button>
          </div>
        )}

        <div ref={transcriptEndRef} />
      </div>

      {/* Bottom Live Guided Command Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmitCommand(commandInput);
        }}
        className="p-2.5 border-t border-[#E2DFD7] bg-white flex items-center gap-1.5 shrink-0"
      >
        <input
          type="text"
          data-testid="live-command-input"
          value={commandInput}
          onChange={(e) => setCommandInput(e.target.value)}
          disabled={actionBusy}
          placeholder="اطلب شراء، حجز فني، توصيل، أو تتبع..."
          aria-label="أمر المساعد لايف"
          className="flex-1 min-w-0 min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs focus:outline-2 focus:outline-[#0E7C5B]"
        />
        <button
          type="submit"
          data-testid="live-command-submit-btn"
          disabled={actionBusy || !commandInput.trim()}
          aria-label="إرسال للمساعد لايف"
          className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-[#0E7C5B] text-white hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

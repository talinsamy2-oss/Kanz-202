import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  Camera,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  Focus,
  ImagePlus,
  Layers,
  ScanBarcode,
  Search,
  SwitchCamera,
  X,
  ZoomIn,
} from 'lucide-react';
import type { BarcodeCatalogItem } from '../types/platform';
import {
  normalizeBarcode,
  shouldAcceptRapidScan,
} from '../utils/catalogBarcode';

interface BarcodeCameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  barcodeCatalog?: BarcodeCatalogItem[];
  onBarcodeDetected: (code: string) => void;
  mode?: 'barcode' | 'pin';
  continuous?: boolean;
  modalTitle?: string;
  modalSubtitle?: string;
}

const ALL_BARCODE_DETECTOR_FORMATS = [
  'qr_code',
  'ean_13',
  'ean_8',
  'code_128',
  'code_39',
  'code_93',
  'upc_a',
  'upc_e',
  'itf',
  'codabar',
  'data_matrix',
  'aztec',
  'pdf417',
];

function createConfiguredZxingReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.CODE_93,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.ITF,
    BarcodeFormat.CODABAR,
    BarcodeFormat.QR_CODE,
    BarcodeFormat.DATA_MATRIX,
    BarcodeFormat.AZTEC,
    BarcodeFormat.PDF_417,
  ]);
  return new BrowserMultiFormatReader(hints, {
    delayBetweenScanAttempts: 75,
    delayBetweenScanSuccess: 450,
  });
}

function createEnhancedCanvas(
  source: HTMLImageElement,
  rotateDeg = 0,
  cropCenterRatio = 1
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const w = source.naturalWidth || source.width;
  const h = source.naturalHeight || source.height;
  if (!w || !h) return null;

  const cropW = Math.max(64, Math.round(w * cropCenterRatio));
  const cropH = Math.max(64, Math.round(h * cropCenterRatio));
  const sx = Math.round((w - cropW) / 2);
  const sy = Math.round((h - cropH) / 2);

  const scale = Math.min(1.5, 1400 / Math.max(cropW, cropH));
  const targetW = Math.max(120, Math.round(cropW * scale));
  const targetH = Math.max(120, Math.round(cropH * scale));

  const canvas = document.createElement('canvas');
  const swapped = rotateDeg === 90 || rotateDeg === 270;
  canvas.width = swapped ? targetH : targetW;
  canvas.height = swapped ? targetW : targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.save();
  ctx.filter = 'grayscale(100%) contrast(155%) brightness(105%)';
  if (rotateDeg !== 0) {
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotateDeg * Math.PI) / 180);
    ctx.drawImage(
      source,
      sx,
      sy,
      cropW,
      cropH,
      -targetW / 2,
      -targetH / 2,
      targetW,
      targetH
    );
  } else {
    ctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, targetW, targetH);
  }
  ctx.restore();
  return canvas;
}

type NativeBarcodeDetectorCtor = new (opts?: { formats: string[] }) => {
  detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue: string }>>;
};

export const BarcodeCameraModal: React.FC<BarcodeCameraModalProps> = ({
  isOpen,
  onClose,
  barcodeCatalog = [],
  onBarcodeDetected,
  mode = 'barcode',
  continuous = false,
  modalTitle,
  modalSubtitle,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const nativeTimerRef = useRef<number | null>(null);

  const onDetectedRef = useRef(onBarcodeDetected);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onDetectedRef.current = onBarcodeDetected;
    onCloseRef.current = onClose;
  }, [onBarcodeDetected, onClose]);

  const [continuousMode, setContinuousMode] = useState(continuous);
  const continuousModeRef = useRef(continuousMode);
  useEffect(() => {
    continuousModeRef.current = continuousMode;
  }, [continuousMode]);

  useEffect(() => {
    if (isOpen) {
      setContinuousMode(continuous);
      setScannedHistory([]);
      setLastDetectedFlash('');
      lastScanMetaRef.current = { code: '', time: 0 };
    }
  }, [isOpen, continuous]);

  const [cameraStatus, setCameraStatus] = useState<
    'starting' | 'scanning' | 'unavailable'
  >('starting');
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [zoomRange, setZoomRange] = useState<{
    min: number;
    max: number;
    step: number;
    current: number;
  } | null>(null);
  const [scannedHistory, setScannedHistory] = useState<string[]>([]);
  const [lastDetectedFlash, setLastDetectedFlash] = useState('');
  const lastScanMetaRef = useRef<{ code: string; time: number }>({
    code: '',
    time: 0,
  });

  const triggerScanFeedback = useCallback(() => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([70]);
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1040, ctx.currentTime);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.1);
      }
    } catch {
      // Audio or vibration unavailable
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (nativeTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearInterval(nativeTimerRef.current);
      nativeTimerRef.current = null;
    }
    try {
      controlsRef.current?.stop();
    } catch {
      // ignore stop errors
    }
    controlsRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
    setZoomRange(null);
  }, []);

  const emitCode = useCallback(
    (rawCode: string, forceImmediateClose = false) => {
      const clean = normalizeBarcode(rawCode);
      const now = Date.now();
      const accepted = shouldAcceptRapidScan({
        code: clean,
        lastCode: lastScanMetaRef.current.code,
        lastScannedAt: lastScanMetaRef.current.time,
        now,
        cooldownMs: 1400,
      });
      if (!accepted) return;

      lastScanMetaRef.current = { code: clean, time: now };
      triggerScanFeedback();
      setLastDetectedFlash(clean);
      setScannedHistory((prev) => [clean, ...prev].slice(0, 8));

      onDetectedRef.current(clean);

      if (forceImmediateClose || !continuousModeRef.current || mode === 'pin') {
        stopCamera();
        onCloseRef.current();
      } else {
        window.setTimeout(() => {
          setLastDetectedFlash((cur) => (cur === clean ? '' : cur));
        }, 1200);
      }
    },
    [mode, stopCamera, triggerScanFeedback]
  );

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await (
        track as unknown as { applyConstraints: (c: unknown) => Promise<void> }
      ).applyConstraints({
        advanced: [{ torch: next }],
      });
      setTorchOn(next);
    } catch {
      // Torch not supported on device
    }
  };

  const applyZoom = async (nextZoom: number) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !zoomRange) return;
    const clamped = Math.min(zoomRange.max, Math.max(zoomRange.min, nextZoom));
    setZoomRange((prev) => (prev ? { ...prev, current: clamped } : null));
    try {
      await (
        track as unknown as { applyConstraints: (c: unknown) => Promise<void> }
      ).applyConstraints({
        advanced: [{ zoom: clamped }],
      });
    } catch {
      // Ignore unsupported zoom updates
    }
  };

  const triggerRefocus = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await (
        track as unknown as { applyConstraints: (c: unknown) => Promise<void> }
      ).applyConstraints({
        advanced: [{ focusMode: 'single-shot' }],
      });
      window.setTimeout(() => {
        void (
          track as unknown as {
            applyConstraints: (c: unknown) => Promise<void>;
          }
        )
          .applyConstraints({
            advanced: [{ focusMode: 'continuous' }],
          })
          .catch(() => undefined);
      }, 450);
    } catch {
      // Focus constraint unsupported
    }
  };

  const cycleCameraDevice = () => {
    if (videoDevices.length <= 1) return;
    const idx = videoDevices.findIndex((d) => d.deviceId === selectedDeviceId);
    const nextIdx = idx >= 0 ? (idx + 1) % videoDevices.length : 0;
    setSelectedDeviceId(videoDevices[nextIdx].deviceId);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraStatus('starting');
    setCameraError('');

    const startScanner = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (!cancelled) {
          setCameraStatus('unavailable');
          setCameraError(
            'الكاميرا المباشرة غير مدعومة في هذا المتصفح، يمكنك التقاط صورة واضحة للباركود أو إدخال الرقم أدناه.'
          );
        }
        return;
      }

      try {
        // Discover available cameras first if permitted
        let chosenDeviceId = selectedDeviceId;
        if (navigator.mediaDevices.enumerateDevices) {
          try {
            const allDevices = await navigator.mediaDevices.enumerateDevices();
            const cams = allDevices.filter((d) => d.kind === 'videoinput');
            if (!cancelled && cams.length > 0) {
              setVideoDevices(cams);
              if (!chosenDeviceId) {
                const rearCam = cams.find((d) =>
                  /back|rear|environment|خلف/i.test(d.label)
                );
                if (rearCam?.deviceId) {
                  chosenDeviceId = rearCam.deviceId;
                  setSelectedDeviceId(rearCam.deviceId);
                }
              }
            }
          } catch {
            // Enumerate may fail before permission grant; proceed with facingMode
          }
        }

        const videoConstraints: MediaTrackConstraints = chosenDeviceId
          ? {
              deviceId: { exact: chosenDeviceId },
              width: { ideal: 1920, min: 1280 },
              height: { ideal: 1080, min: 720 },
              frameRate: { ideal: 30, max: 60 },
            }
          : {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1920, min: 1280 },
              height: { ideal: 1080, min: 720 },
              frameRate: { ideal: 30, max: 60 },
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        // Refresh device labels after permission is granted
        if (navigator.mediaDevices.enumerateDevices) {
          navigator.mediaDevices
            .enumerateDevices()
            .then((devs) => {
              if (!cancelled) {
                const cams = devs.filter((d) => d.kind === 'videoinput');
                setVideoDevices(cams);
              }
            })
            .catch(() => undefined);
        }

        const track = stream.getVideoTracks()[0];
        if (
          track &&
          typeof (
            track as unknown as { applyConstraints?: (c: unknown) => Promise<void> }
          ).applyConstraints === 'function'
        ) {
          try {
            await (
              track as unknown as { applyConstraints: (c: unknown) => Promise<void> }
            ).applyConstraints({
              advanced: [
                { focusMode: 'continuous' },
                { exposureMode: 'continuous' },
                { whiteBalanceMode: 'continuous' },
              ],
            });
          } catch {
            // Advanced focus/exposure constraints optional
          }
        }

        if (
          track &&
          typeof (
            track as unknown as {
              getCapabilities?: () => {
                torch?: boolean;
                zoom?: { min: number; max: number; step?: number };
              };
            }
          ).getCapabilities === 'function'
        ) {
          const caps = (
            track as unknown as {
              getCapabilities: () => {
                torch?: boolean;
                zoom?: { min: number; max: number; step?: number };
              };
            }
          ).getCapabilities();
          if (caps?.torch) {
            setTorchSupported(true);
          }
          if (caps?.zoom && caps.zoom.max > caps.zoom.min) {
            const defaultZoom = Math.min(caps.zoom.max, Math.max(caps.zoom.min, 1.4));
            setZoomRange({
              min: caps.zoom.min,
              max: caps.zoom.max,
              step: caps.zoom.step || 0.1,
              current: defaultZoom,
            });
            try {
              await (
                track as unknown as { applyConstraints: (c: unknown) => Promise<void> }
              ).applyConstraints({
                advanced: [{ zoom: defaultZoom }],
              });
            } catch {
              // ignore initial zoom failure
            }
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        setCameraStatus('scanning');

        // Engine 1: Hardware-accelerated native BarcodeDetector loop for instant mobile detection
        if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
          try {
            const Ctor = (
              window as unknown as { BarcodeDetector: NativeBarcodeDetectorCtor }
            ).BarcodeDetector;
            let formatsToUse = ALL_BARCODE_DETECTOR_FORMATS;
            if (
              typeof (
                Ctor as unknown as { getSupportedFormats?: () => Promise<string[]> }
              ).getSupportedFormats === 'function'
            ) {
              const supported = await (
                Ctor as unknown as { getSupportedFormats: () => Promise<string[]> }
              ).getSupportedFormats();
              const filtered = ALL_BARCODE_DETECTOR_FORMATS.filter((f) =>
                supported.includes(f)
              );
              if (filtered.length > 0) formatsToUse = filtered;
            }

            const nativeDetector = new Ctor({ formats: formatsToUse });
            let busyFrame = false;
            nativeTimerRef.current = window.setInterval(() => {
              if (
                cancelled ||
                busyFrame ||
                !videoRef.current ||
                videoRef.current.readyState < 2
              ) {
                return;
              }
              busyFrame = true;
              nativeDetector
                .detect(videoRef.current)
                .then((found) => {
                  if (!cancelled && found && found.length > 0 && found[0].rawValue) {
                    emitCode(found[0].rawValue);
                  }
                })
                .catch(() => undefined)
                .finally(() => {
                  busyFrame = false;
                });
            }, 90);
          } catch {
            // Native BarcodeDetector init unavailable; ZXing handles live decode
          }
        }

        // Engine 2: ZXing Multi-Format Reader (TRY_HARDER + all 1D/2D formats)
        const reader = createConfiguredZxingReader();
        const controls = await reader.decodeFromStream(
          stream,
          videoRef.current!,
          (result) => {
            if (result && !cancelled) {
              emitCode(result.getText());
            }
          }
        );
        if (cancelled) {
          controls.stop();
        } else {
          controlsRef.current = controls;
        }
      } catch {
        if (!cancelled) {
          setCameraStatus('unavailable');
          setCameraError(
            'تعذر فتح كاميرا الجهاز مباشرة (تأكد من منح إذن الكاميرا)، يمكنك التقاط/رفع صورة الباركود أو إدخاله يدوياً.'
          );
        }
      }
    };

    void startScanner();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, selectedDeviceId, emitCode, stopCamera]);

  if (!isOpen) return null;

  const tryDetectWithNativeDetector = async (
    src: ImageBitmapSource
  ): Promise<string | null> => {
    if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
      return null;
    }
    try {
      const Ctor = (
        window as unknown as { BarcodeDetector: NativeBarcodeDetectorCtor }
      ).BarcodeDetector;
      const detector = new Ctor({ formats: ALL_BARCODE_DETECTOR_FORMATS });
      const found = await detector.detect(src);
      if (found && found.length > 0 && found[0].rawValue) {
        return normalizeBarcode(found[0].rawValue) || null;
      }
    } catch {
      // Ignore native failure
    }
    return null;
  };

  const handleDecodePhotoFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    setCameraError('');
    try {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();

        // Pass 1: Native BarcodeDetector on full image
        const nativeFull = await tryDetectWithNativeDetector(img);
        if (nativeFull) {
          emitCode(nativeFull, !continuousMode);
          return;
        }

        const reader = createConfiguredZxingReader();

        // Pass 2: ZXing TRY_HARDER on full image
        try {
          const fullRes = await reader.decodeFromImageUrl(url);
          const clean = normalizeBarcode(fullRes.getText());
          if (clean) {
            emitCode(clean, !continuousMode);
            return;
          }
        } catch {
          // Proceed to contrast-enhanced & center-crop passes
        }

        // Pass 3: Contrast-boosted + center-ROI + rotated 90° passes for blurry/vertical mobile photos
        const passes: Array<{ rotate: number; crop: number }> = [
          { rotate: 0, crop: 1 },
          { rotate: 0, crop: 0.72 },
          { rotate: 90, crop: 0.85 },
        ];
        for (const p of passes) {
          const enhanced = createEnhancedCanvas(img, p.rotate, p.crop);
          if (!enhanced) continue;

          const nativeCanvas = await tryDetectWithNativeDetector(enhanced);
          if (nativeCanvas) {
            emitCode(nativeCanvas, !continuousMode);
            return;
          }
          try {
            const zxingCanvas = reader.decodeFromCanvas(enhanced);
            const clean = normalizeBarcode(zxingCanvas.getText());
            if (clean) {
              emitCode(clean, !continuousMode);
              return;
            }
          } catch {
            // Try next pass
          }
        }
      } finally {
        URL.revokeObjectURL(url);
      }
      setCameraError(
        'لم يتم التعرف على باركود واضح في الصورة، يرجى تقريب الكاميرا مع إضاءة جيدة أو إدخال الرقم يدوياً.'
      );
    } catch {
      setCameraError(
        'لم يتم اكتشاف باركود داخل الصورة المختارة — أدخل الرقم يدوياً أو جرب صورة أوضح.'
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleManualApply = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeBarcode(manualCode);
    if (!clean) return;
    setManualCode('');
    emitCode(clean, !continuousMode);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ماسح الباركود بالكاميرا"
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg bg-[#F7F6F2] border border-[#E2DFD7] rounded-2xl overflow-hidden max-h-[92dvh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#121619] text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ScanBarcode className="w-5 h-5 text-[#10B981] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                {modalTitle ||
                  (mode === 'pin'
                    ? 'مسح رمز التحقق QR بالسرعة القصوى'
                    : 'الماسح فائق السرعة بكاميرا الهاتف')}
              </h2>
              <p className="text-[11px] text-gray-300 truncate">
                {modalSubtitle ||
                  (mode === 'pin'
                    ? 'وجّه الكاميرا نحو رمز QR لتعبئة رمز الأمان تلقائياً'
                    : 'يدعم EAN-13 وCode-128 وUPC وQR وDataMatrix فوراً')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {videoDevices.length > 1 && cameraStatus !== 'unavailable' && (
              <button
                type="button"
                onClick={cycleCameraDevice}
                title="تبديل الكاميرا (أمامية / خلفية / ماكرو)"
                aria-label="تبديل الكاميرا"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <SwitchCamera className="w-4 h-4" />
              </button>
            )}
            {torchSupported && cameraStatus === 'scanning' && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                aria-label={torchOn ? 'إطفاء الفلاش' : 'تشغيل الفلاش'}
                className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl cursor-pointer transition-colors ${
                  torchOn
                    ? 'bg-[#D69E2E] text-[#121619]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {torchOn ? (
                  <Flashlight className="w-4 h-4" />
                ) : (
                  <FlashlightOff className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              aria-label="إغلاق ماسح الباركود"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1 min-h-0 overscroll-contain space-y-4 bg-white">
          {/* Continuous Multi-Scan & Fast Mode Bar */}
          {mode === 'barcode' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2DFD7]">
              <div className="flex items-center gap-2 text-xs text-[#121619]">
                <Layers className="w-4 h-4 text-[#0E7C5B]" />
                <span className="font-bold">المسح المتتالي السريع</span>
                {scannedHistory.length > 0 && (
                  <span className="text-[11px] font-bold font-mono-num text-[#0E7C5B]">
                    · تم مسح {scannedHistory.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={continuousMode}
                aria-label="تبديل وضع المسح المتتالي"
                onClick={() => setContinuousMode((v) => !v)}
                className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  continuousMode
                    ? 'bg-[#0E7C5B] text-white'
                    : 'bg-[#FAF9F6] text-[#4B5563] border border-[#D1CEC5]'
                }`}
              >
                {continuousMode ? 'متتالي مفعّل ✓' : 'لقطة واحدة'}
              </button>
            </div>
          )}

          {/* Live Camera Preview Frame */}
          <div className="relative w-full h-64 rounded-xl overflow-hidden bg-[#0F1419] border border-[#121619] flex items-center justify-center shadow-inner">
            <video
              ref={videoRef}
              muted
              playsInline
              onClick={() => void triggerRefocus()}
              className={`w-full h-full object-cover ${
                cameraStatus === 'unavailable' ? 'hidden' : 'block'
              }`}
            />
            {cameraStatus === 'scanning' && (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-6 border border-[#0E7C5B]/45 rounded-xl flex items-center justify-center overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-[#10B981]" />
                  <div className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-[#10B981]" />
                  <div className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-[#10B981]" />
                  <div className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-[#10B981]" />
                  <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-[#10B981] to-transparent shadow-[0_0_12px_#10B981] animate-pulse" />
                </div>

                <button
                  type="button"
                  onClick={() => void triggerRefocus()}
                  aria-label="إعادة ضبط التركيز التلقائي"
                  className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Focus className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>تركيز</span>
                </button>
              </>
            )}

            {lastDetectedFlash && (
              <div
                role="status"
                className="absolute top-2.5 inset-x-4 px-3 py-1.5 rounded-lg bg-[#0E7C5B] text-white text-xs font-bold font-mono-num flex items-center justify-center gap-1.5 shadow-md"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>تم الالتقاط: {lastDetectedFlash}</span>
              </div>
            )}

            {cameraStatus === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-xs gap-2 bg-[#0F1419]/80">
                <Camera className="w-6 h-6 text-[#10B981] animate-spin" />
                <span>جاري تشغيل الكاميرا عالية الوضوح...</span>
              </div>
            )}
            {cameraStatus === 'unavailable' && (
              <div className="p-4 text-center text-xs text-gray-200 space-y-2">
                <Camera className="w-7 h-7 text-[#D69E2E] mx-auto" />
                <p>{cameraError}</p>
              </div>
            )}
          </div>

          {/* Hardware Zoom Slider when supported by phone camera */}
          {zoomRange && cameraStatus === 'scanning' && (
            <div className="flex items-center gap-3 pt-1">
              <ZoomIn className="w-4 h-4 text-[#0E7C5B] shrink-0" />
              <label
                htmlFor="barcode-cam-zoom"
                className="text-xs font-semibold text-[#121619] whitespace-nowrap"
              >
                تقريب ({zoomRange.current.toFixed(1)}x)
              </label>
              <input
                id="barcode-cam-zoom"
                type="range"
                min={zoomRange.min}
                max={zoomRange.max}
                step={zoomRange.step}
                value={zoomRange.current}
                onChange={(e) => void applyZoom(Number(e.target.value))}
                className="flex-1 accent-[#0E7C5B] cursor-pointer"
              />
            </div>
          )}

          {cameraError && cameraStatus !== 'unavailable' && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl">
              {cameraError}
            </div>
          )}

          {/* Photo Capture + Manual Entry (Unified clean section) */}
          <div className="border-t border-[#E2DFD7] pt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] bg-[#0E7C5B] text-white text-xs font-bold rounded-xl cursor-pointer hover:bg-[#0B6449]">
                <Camera className="w-4 h-4" />
                <span>{photoBusy ? 'جاري التحليل...' : 'التقاط بكاميرا الهاتف'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleDecodePhotoFile}
                  className="hidden"
                />
              </label>
              <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] bg-[#121619] text-white text-xs font-semibold rounded-xl cursor-pointer hover:bg-[#272D33]">
                <ImagePlus className="w-4 h-4" />
                <span>من المعرض</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleDecodePhotoFile}
                  className="hidden"
                />
              </label>
            </div>

            <form onSubmit={handleManualApply} className="space-y-1.5">
              <label
                htmlFor="modal-manual-barcode"
                className="block text-xs font-semibold text-[#121619]"
              >
                {mode === 'pin'
                  ? 'أو أدخل رمز التحقق (4–6 أرقام) يدوياً'
                  : 'إدخال / استدعاء رقم الباركود يدوياً'}
              </label>
              <div className="flex gap-2">
                <input
                  id="modal-manual-barcode"
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder={
                    mode === 'pin' ? 'مثال: 4321' : 'مثال: 6291001001015'
                  }
                  className="flex-1 px-3.5 py-2 min-h-[44px] text-sm bg-[#FAF9F6] border border-[#D1CEC5] rounded-xl font-mono-num"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] bg-[#0E7C5B] text-white text-xs font-semibold rounded-xl hover:bg-[#0B6449] cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>اعتماد</span>
                </button>
              </div>
            </form>
          </div>

          {/* Recently Scanned Chips in Continuous Mode */}
          {continuousMode && scannedHistory.length > 0 && (
            <div className="border-t border-[#E2DFD7] pt-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#065F46]">
                <span>الأكواد المضافة في هذه الجلسة ({scannedHistory.length})</span>
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    onClose();
                  }}
                  className="px-3.5 py-1.5 min-h-[36px] bg-[#0E7C5B] text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  إنهاء وإغلاق
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {scannedHistory.map((code, i) => (
                  <span
                    key={`${code}-${i}`}
                    className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-mono-num text-[#121619]"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Stored Barcode Catalog Quick Recall */}
          {mode === 'barcode' && barcodeCatalog.length > 0 && (
            <div className="space-y-2.5 pt-4 border-t border-[#E2DFD7]">
              <div className="text-xs font-bold text-[#121619]">
                منتجات مسجلة بالباركود ({barcodeCatalog.length})
              </div>
              <div className="max-h-40 overflow-y-auto divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl">
                {barcodeCatalog.slice(0, 6).map((item) => (
                  <button
                    key={item.barcode}
                    type="button"
                    onClick={() => emitCode(item.barcode, !continuousMode)}
                    className="w-full p-2.5 min-h-[48px] bg-white hover:bg-[#FAF9F6] flex items-center justify-between gap-2.5 text-right cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={item.image}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-lg object-cover shrink-0 border border-[#E2DFD7]"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#121619] truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[#4B5563] font-mono-num">
                          {item.barcode}
                        </div>
                      </div>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

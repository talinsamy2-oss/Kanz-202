import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import {
  triggerAppUpdateCheck,
  useOnlineStatus,
  usePWAInstall,
} from '../hooks/usePWAInstall';
import {
  KANZ_APK_PACKAGE_ID,
  KANZ_APK_VERSION,
  resolveApkDownloadState,
  type ApkPackageInfo,
} from '../utils/apkHelper';

interface ApkDownloadButtonProps {
  variant?: 'light' | 'dark';
  apkUrl?: string;
  compactMobile?: boolean;
}

export const ApkDownloadButton: React.FC<ApkDownloadButtonProps> = ({
  variant = 'light',
  apkUrl,
  compactMobile = false,
}) => {
  const { canInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [installingPwa, setInstallingPwa] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installFeedback, setInstallFeedback] = useState<string>('');
  const [syncBadgeText, setSyncBadgeText] = useState<string>('');
  const [serverApkInfo, setServerApkInfo] = useState<ApkPackageInfo | null>(
    null
  );

  useEffect(() => {
    let active = true;
    fetch('/api/app/apk-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ApkPackageInfo | null) => {
        if (active && data) {
          setServerApkInfo(data);
        }
      })
      .catch(() => {
        // Fallback silently to props/env resolution
      });
    return () => {
      active = false;
    };
  }, [apkUrl]);

  useEffect(() => {
    if (!modalOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const localResolved = resolveApkDownloadState({
    adminConfigUrl: apkUrl,
    envUrl: import.meta.env.VITE_APK_DOWNLOAD_URL || null,
    localStaticPath: serverApkInfo?.downloadUrl || null,
  });

  const effectiveInfo: ApkPackageInfo = localResolved.available
    ? localResolved
    : serverApkInfo || localResolved;

  const hasDirectApk = Boolean(
    effectiveInfo.available && effectiveInfo.downloadUrl
  );

  const btnStyle =
    variant === 'dark'
      ? 'bg-[#0E7C5B] text-white border-[#0E7C5B] hover:bg-[#0B6449]'
      : 'bg-white text-[#121619] border-[#D1CEC5] hover:bg-[#EEECE6]';

  const iconColor = variant === 'dark' ? 'text-white' : 'text-[#0E7C5B]';

  const labelContent = compactMobile ? (
    <>
      <span className="hidden xs:inline sm:hidden">APK</span>
      <span className="hidden sm:inline">تحميل تطبيق APK</span>
    </>
  ) : (
    <span>تحميل تطبيق APK</span>
  );

  const handleDirectButtonClick = async () => {
    setInstallFeedback('');
    // If Android/Chromium native WebAPK install prompt is ready, trigger direct install immediately on tap!
    if (canInstall && !isInstalled) {
      setInstallingPwa(true);
      try {
        const accepted = await install();
        if (accepted) {
          setInstallFeedback('تم بدء تنزيل وتثبيت التطبيق مباشرة على هاتفك بنجاح.');
          setModalOpen(true);
          return;
        }
      } catch {
        // Fall back to guided install modal below
      } finally {
        setInstallingPwa(false);
      }
    }
    setModalOpen(true);
  };

  const handleTriggerPwaInstall = async () => {
    setInstallFeedback('');
    setInstallingPwa(true);
    try {
      const accepted = await install();
      if (accepted) {
        setInstallFeedback('تم بدء تثبيت التطبيق على جهازك بنجاح.');
      } else {
        setInstallFeedback(
          'تم إلغاء نافذة التثبيت، يمكنك المحاولة مجدداً أو اتباع خطوات المتصفح أدناه.'
        );
      }
    } catch {
      setInstallFeedback(
        'استخدم خيار «تثبيت التطبيق» من قائمة المتصفح لإضافة التطبيق مباشرة.'
      );
    } finally {
      setInstallingPwa(false);
    }
  };

  const handleSyncUpdatesNow = async () => {
    setCheckingUpdate(true);
    setSyncBadgeText('');
    try {
      const result = await triggerAppUpdateCheck();
      const apkRes = await fetch('/api/app/apk-info').catch(() => null);
      if (apkRes && apkRes.ok) {
        const freshInfo = (await apkRes.json()) as ApkPackageInfo;
        setServerApkInfo(freshInfo);
      }
      setSyncBadgeText(
        `التطبيق متزامن على آخر نسخة (v${result.appVersion || KANZ_APK_VERSION}${
          typeof result.revision === 'number' ? ` · #${result.revision}` : ''
        }).`
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <>
      {hasDirectApk && effectiveInfo.downloadUrl ? (
        <a
          href={effectiveInfo.downloadUrl}
          download="kanz-al-yemen.apk"
          target={
            effectiveInfo.downloadUrl.startsWith('http') ? '_blank' : undefined
          }
          rel="noopener noreferrer"
          aria-label="تحميل تطبيق APK"
          className={`inline-flex items-center justify-center gap-1.5 ${
            compactMobile ? 'px-2.5 sm:px-3.5 min-h-[40px]' : 'px-3 sm:px-3.5 min-h-[44px]'
          } py-2 text-xs sm:text-sm font-semibold border rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${btnStyle}`}
        >
          <Download className={`w-4 h-4 shrink-0 ${iconColor}`} />
          {labelContent}
        </a>
      ) : (
        <button
          type="button"
          disabled={installingPwa}
          onClick={handleDirectButtonClick}
          aria-label="تحميل تطبيق APK"
          className={`inline-flex items-center justify-center gap-1.5 ${
            compactMobile ? 'px-2.5 sm:px-3.5 min-h-[40px]' : 'px-3 sm:px-3.5 min-h-[44px]'
          } py-2 text-xs sm:text-sm font-semibold border rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${btnStyle}`}
        >
          <Download className={`w-4 h-4 shrink-0 ${iconColor}`} />
          {labelContent}
        </button>
      )}

      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تحميل تطبيق كنز اليمن APK"
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setModalOpen(false);
            }}
          >
            <div
              dir="rtl"
              className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl text-right max-h-[90dvh] overflow-y-auto overscroll-contain"
            >
              <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/icon.svg"
                    alt=""
                    className="w-9 h-9 rounded-xl border border-[#D1CEC5] shrink-0"
                  />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-[#121619]">
                      تحميل وتثبيت تطبيق كنز اليمن
                    </h2>
                    <p className="text-[11px] text-[#4B5563] font-mono-num">
                      {effectiveInfo.packageId || KANZ_APK_PACKAGE_ID} · v
                      {effectiveInfo.versionName || KANZ_APK_VERSION}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="إغلاق نافذة التحميل"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#4B5563] hover:bg-[#E2DFD7]/50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {hasDirectApk && effectiveInfo.downloadUrl ? (
                <div className="bg-white border border-[#0E7C5B]/30 rounded-xl p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0E7C5B]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>ملف تطبيق الأندرويد (APK) جاهز للتحميل المباشر</span>
                  </div>
                  <p className="text-xs text-[#4B5563] leading-relaxed">
                    اضغط على الزر أدناه لتنزيل حزمة التطبيق وتثبيتها مباشرة على
                    هاتفك الأندرويد مع مزامنة التحديثات تلقائياً.
                  </p>
                  <a
                    href={effectiveInfo.downloadUrl}
                    download="kanz-al-yemen.apk"
                    target={
                      effectiveInfo.downloadUrl.startsWith('http')
                        ? '_blank'
                        : undefined
                    }
                    rel="noopener noreferrer"
                    className="w-full py-3 px-4 min-h-[46px] bg-[#0E7C5B] text-white text-xs sm:text-sm font-semibold rounded-xl hover:bg-[#0B6449] transition-colors flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>تنزيل ملف كنز اليمن (.apk) الآن</span>
                    {effectiveInfo.downloadUrl.startsWith('http') && (
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    )}
                  </a>
                </div>
              ) : (
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#121619]">
                    <Smartphone className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                    <span>التثبيت المباشر على الهاتف مع مزامنة التحديثات</span>
                  </div>
                  <p className="text-xs text-[#4B5563] leading-relaxed">
                    يعمل التطبيق كتطبيق جوال مستقل على هاتفك (WebAPK) مع مزامنة
                    فورية ومستمرة للطلبات والتحديثات؛ وعند ربط ملف{' '}
                    <span className="font-mono-num">.apk</span> من لوحة الإدارة
                    يبدأ التحميل المباشر تلقائياً من الزر العلوي.
                  </p>
                </div>
              )}

              {canInstall && !isInstalled && (
                <button
                  type="button"
                  disabled={installingPwa}
                  onClick={handleTriggerPwaInstall}
                  className="w-full py-3 px-4 min-h-[46px] bg-[#0E7C5B] text-white text-xs sm:text-sm font-semibold rounded-xl hover:bg-[#0B6449] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>
                    {installingPwa
                      ? 'جاري تثبيت التطبيق...'
                      : 'تنزيل وتثبيت التطبيق مباشرة على الهاتف'}
                  </span>
                </button>
              )}

              {isInstalled && (
                <div className="p-3 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 rounded-xl text-xs font-semibold text-[#0B6449] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    التطبيق مثبت ويعمل بوضع التطبيق المستقل مع مزامنة التحديثات.
                  </span>
                </div>
              )}

              {installFeedback && (
                <p className="text-xs font-medium text-[#121619] bg-white border border-[#E2DFD7] rounded-xl p-3">
                  {installFeedback}
                </p>
              )}

              <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-bold text-[#121619]">
                  {isIOS
                    ? 'خطوات التثبيت على الآيفون (Safari):'
                    : 'خطوات تثبيت تطبيق أندرويد مباشرة على الهاتف:'}
                </h3>
                {isIOS ? (
                  <ol className="text-xs text-[#4B5563] space-y-1.5 list-decimal pr-4 leading-relaxed">
                    <li>افتح الصفحة في متصفح Safari واضغط زر المشاركة في الأسفل.</li>
                    <li>اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).</li>
                    <li>اضغط «إضافة» ليظهر التطبيق كأيقونة مستقلة متزامنة تلقائياً.</li>
                  </ol>
                ) : (
                  <ol className="text-xs text-[#4B5563] space-y-1.5 list-decimal pr-4 leading-relaxed">
                    <li>افتح القائمة (⋮) أعلى متصفح Chrome على هاتفك الأندرويد.</li>
                    <li>اختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية» لتنزيله كتطبيق جوال.</li>
                    <li>
                      أو للإدارة: إرفاق رابط <span className="font-mono-num">.apk</span> في{' '}
                      «لوحة التحكم ← العمولات والإعدادات» يجعل الزر العلوي يحمّل الملف مباشرة.
                    </li>
                  </ol>
                )}
              </div>

              <button
                type="button"
                disabled={checkingUpdate}
                onClick={handleSyncUpdatesNow}
                className="w-full py-2.5 px-4 min-h-[44px] bg-white border border-[#D1CEC5] text-[#121619] text-xs font-semibold rounded-xl hover:bg-[#EEECE6] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw
                  className={`w-4 h-4 text-[#0E7C5B] ${
                    checkingUpdate ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {checkingUpdate
                    ? 'جاري فحص ومزامنة التحديثات...'
                    : 'فحص ومزامنة تحديثات التطبيق الآن'}
                </span>
              </button>

              {syncBadgeText && (
                <p className="text-xs font-semibold text-[#0B6449] bg-[#0E7C5B]/10 border border-[#0E7C5B]/25 rounded-xl p-3">
                  {syncBadgeText}
                </p>
              )}

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-full py-2.5 min-h-[44px] bg-[#E2DFD7] text-[#121619] text-xs font-semibold rounded-xl hover:bg-[#D1CEC5] transition-colors cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export const PWAInstallButton: React.FC<ApkDownloadButtonProps> = (props) => (
  <ApkDownloadButton {...props} />
);

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 right-4 md:left-auto md:right-6 z-40 bg-[#121619] text-white border border-[#B4741E]/50 px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-xs font-medium"
    >
      <WifiOff className="w-4 h-4 text-[#D69E2E] shrink-0" />
      <span>
        أنت حالياً دون اتصال بالإنترنت — ستتم مزامنة التغييرات عند عودة الشبكة.
      </span>
    </div>
  );
};

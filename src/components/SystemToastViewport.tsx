import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import {
  SYSTEM_NOTIFICATION_EVENT,
  type SystemNotificationDetail,
  type SystemNotificationLevel,
} from '../utils/systemNotifications';

interface SystemToast extends SystemNotificationDetail {
  id: number;
}

const LEVEL_STYLES: Record<
  SystemNotificationLevel,
  { icon: React.ReactNode; className: string; label: string; duration: number }
> = {
  success: {
    icon: <CheckCircle2 className="w-5 h-5" />,
    className: 'border-emerald-400 bg-emerald-50 text-emerald-950',
    label: 'نجاح',
    duration: 4500,
  },
  error: {
    icon: <AlertTriangle className="w-5 h-5" />,
    className: 'border-rose-400 bg-rose-50 text-rose-950',
    label: 'خطأ',
    duration: 7000,
  },
  warning: {
    icon: <AlertTriangle className="w-5 h-5" />,
    className: 'border-amber-400 bg-amber-50 text-amber-950',
    label: 'تنبيه',
    duration: 6000,
  },
  info: {
    icon: <Info className="w-5 h-5" />,
    className: 'border-sky-400 bg-sky-50 text-slate-900',
    label: 'معلومة',
    duration: 5000,
  },
};

export const SystemToastViewport: React.FC = () => {
  const [toasts, setToasts] = useState<SystemToast[]>([]);

  useEffect(() => {
    let nextId = 0;
    const handleNotification = (event: Event) => {
      const detail = (event as CustomEvent<SystemNotificationDetail>).detail;
      if (!detail?.message) return;
      const toast: SystemToast = { ...detail, id: ++nextId };
      setToasts((current) => [...current, toast].slice(-4));
    };
    const handleRuntimeError = (event: ErrorEvent) => {
      if (!event.message) return;
      window.dispatchEvent(
        new CustomEvent<SystemNotificationDetail>(SYSTEM_NOTIFICATION_EVENT, {
          detail: {
            message: 'حدث خطأ غير متوقع أثناء تشغيل المنصة. حاول متابعة العمل أو إعادة تحميل الصفحة.',
            level: 'error',
          },
        })
      );
    };
    const handleUnhandledRejection = () => {
      window.dispatchEvent(
        new CustomEvent<SystemNotificationDetail>(SYSTEM_NOTIFICATION_EVENT, {
          detail: {
            message: 'تعذر إكمال إحدى العمليات. تحقق من الاتصال وحاول مرة أخرى.',
            level: 'error',
          },
        })
      );
    };
    window.addEventListener(SYSTEM_NOTIFICATION_EVENT, handleNotification);
    window.addEventListener('error', handleRuntimeError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener(SYSTEM_NOTIFICATION_EVENT, handleNotification);
      window.removeEventListener('error', handleRuntimeError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      dir="rtl"
      className="fixed top-3 inset-x-0 z-[200] mx-auto flex w-[calc(100%-24px)] max-w-md flex-col gap-2 pointer-events-none"
      aria-label="رسائل النظام"
    >
      {toasts.map((toast) => {
        const style = LEVEL_STYLES[toast.level];
        return (
          <ToastItem
            key={toast.id}
            toast={toast}
            style={style}
            onDismiss={dismiss}
          />
        );
      })}
    </div>
  );
};

const ToastItem: React.FC<{
  toast: SystemToast;
  style: (typeof LEVEL_STYLES)[SystemNotificationLevel];
  onDismiss: (id: number) => void;
}> = ({ toast, style, onDismiss }) => {
  useEffect(() => {
    const timeoutId = window.setTimeout(
      () => onDismiss(toast.id),
      Math.max(1500, toast.duration ?? style.duration)
    );
    return () => window.clearTimeout(timeoutId);
  }, [onDismiss, style.duration, toast.duration, toast.id]);

  return (
    <div
      role={toast.level === 'error' ? 'alert' : 'status'}
      aria-live={toast.level === 'error' ? 'assertive' : 'polite'}
      className={`pointer-events-auto overflow-hidden rounded-xl border shadow-[0_12px_36px_rgba(16,24,20,0.24)] ${style.className}`}
    >
      <div className="flex items-center gap-3 px-3.5 py-3 sm:px-4">
        <span className="shrink-0" aria-hidden="true">{style.icon}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-extrabold">{style.label}</div>
          <p className="mt-1 text-sm sm:text-base font-semibold leading-relaxed wrap-break-word">
            {toast.message}
          </p>
        </div>
        <button
          type="button"
          aria-label="إغلاق الرسالة"
          onClick={() => onDismiss(toast.id)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
export interface StoreNotificationPref {
  storeId: string;
  notifyNewOffers: boolean;
  notifyOrderStatus: boolean;
  notifyNewProducts: boolean;
}

export interface StoreNotificationLog {
  id: string;
  storeId: string;
  storeName: string;
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
}

export function getStoredStoreNotificationPrefs(
  userId?: string
): Record<string, StoreNotificationPref> {
  if (typeof window === 'undefined') return {};
  try {
    const key = `kanz_store_notification_prefs_${userId || 'guest'}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return {};
}

export function saveStoredStoreNotificationPrefs(
  prefs: Record<string, StoreNotificationPref>,
  userId?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `kanz_store_notification_prefs_${userId || 'guest'}`;
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {}
}

export function getStoredStoreNotificationLogs(
  userId?: string
): StoreNotificationLog[] {
  if (typeof window === 'undefined') return [];
  try {
    const key = `kanz_store_notification_logs_${userId || 'guest'}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function saveStoredStoreNotificationLogs(
  logs: StoreNotificationLog[],
  userId?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `kanz_store_notification_logs_${userId || 'guest'}`;
    localStorage.setItem(key, JSON.stringify(logs.slice(-30)));
  } catch {}
}

export function getNotificationPermissionState():
  | NotificationPermission
  | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  try {
    if (Notification.permission === 'granted') return true;
    if (Notification.permission !== 'denied') {
      const res = await Notification.requestPermission();
      return res === 'granted';
    }
  } catch {}
  return false;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getActiveSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (window.__waslaSwRegistration) {
    return window.__waslaSwRegistration;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
    ]);
  } catch {
    return null;
  }
}

export async function showMobileServiceWorkerNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const icon = params.icon || '/pwa-192x192.png';
  const targetUrl = params.url || '/';

  try {
    const reg = await getActiveSwRegistration();
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(params.title, {
        body: params.body,
        icon,
        badge: '/pwa-192x192.png',
        dir: 'rtl',
        lang: 'ar',
        tag: params.tag || `kanz-${Date.now()}`,
        data: { url: targetUrl },
      });
      return true;
    }
  } catch {
    // Fall back to standard Notification constructor on desktop browsers without SW
  }

  try {
    new Notification(params.title, {
      body: params.body,
      icon,
      dir: 'rtl',
      lang: 'ar',
      tag: params.tag,
    });
    return true;
  } catch {
    return false;
  }
}

export async function sendBrowserPushNotification(
  title: string,
  body: string,
  icon?: string,
  url?: string,
  tag?: string
): Promise<boolean> {
  return showMobileServiceWorkerNotification({ title, body, icon, url, tag });
}

export async function subscribeBrowserToWebPush(params: {
  authHeaders: () => Headers;
}): Promise<{ ok: boolean; error?: string; subscribed?: boolean }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, error: 'متصفحك أو جهازك لا يدعم إشعارات التنبيه.' };
  }
  const granted = await requestBrowserNotificationPermission();
  if (!granted) {
    return {
      ok: false,
      error: 'يرجى السماح بإذن الإشعارات من إعدادات المتصفح أو التطبيق على الجوال.',
    };
  }

  try {
    const reg = await getActiveSwRegistration();
    if (!reg || !('pushManager' in reg)) {
      return { ok: true, subscribed: false };
    }

    const keyRes = await fetch('/api/push/vapid-public-key', {
      credentials: 'include',
      headers: params.authHeaders(),
    });
    if (keyRes.ok === false) {
      return { ok: true, subscribed: false };
    }
    const keyData = (await keyRes.json()) as {
      enabled?: boolean;
      publicKey?: string | null;
    };
    if (!keyData.enabled || !keyData.publicKey) {
      return { ok: true, subscribed: false };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey) as unknown as BufferSource,
      });
    }

    const subJson = sub.toJSON();
    if (subJson?.endpoint && subJson?.keys?.p256dh && subJson?.keys?.auth) {
      const saveRes = await fetch('/api/push/subscribe', {
        method: 'POST',
        credentials: 'include',
        headers: (() => {
          const h = params.authHeaders();
          h.set('Content-Type', 'application/json');
          return h;
        })(),
        body: JSON.stringify({ subscription: subJson }),
      });
      if (saveRes.ok === false) {
        return { ok: false, error: 'تعذر تسجيل اشتراك الجهاز على الخادم.' };
      }
      return { ok: true, subscribed: true };
    }
    return { ok: true, subscribed: false };
  } catch {
    return { ok: true, subscribed: false };
  }
}

export async function unsubscribeBrowserWebPush(params: {
  authHeaders: () => Headers;
}): Promise<void> {
  try {
    const reg = await getActiveSwRegistration();
    const sub = reg && 'pushManager' in reg ? await reg.pushManager.getSubscription() : null;
    const endpoint = sub?.endpoint;
    if (sub) {
      await sub.unsubscribe().catch(() => {});
    }
    if (endpoint) {
      const h = params.authHeaders();
      h.set('Content-Type', 'application/json');
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        credentials: 'include',
        headers: h,
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
  } catch {
    // ignore cleanup failure
  }
}

export function playNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

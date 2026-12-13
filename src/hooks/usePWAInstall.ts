import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export async function triggerAppUpdateCheck(): Promise<{
  revision?: number;
  appVersion?: string;
  swChecked: boolean;
}> {
  let swChecked = false;
  if (typeof window !== 'undefined') {
    const reg =
      window.__waslaSwRegistration ||
      ('serviceWorker' in navigator
        ? await navigator.serviceWorker.getRegistration().catch(() => undefined)
        : undefined);
    if (reg) {
      await reg.update().catch(() => {
        // Ignore transient update error
      });
      swChecked = true;
    }
  }

  try {
    const res = await fetch('/api/sync/version', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as {
        revision?: number;
        appVersion?: string;
      };
      return {
        revision: data.revision,
        appVersion: data.appVersion,
        swChecked,
      };
    }
  } catch {
    // Offline or transient failure
  }
  return { swChecked };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() =>
      typeof window !== 'undefined'
        ? (window.__waslaDeferredInstallPrompt as BeforeInstallPromptEvent | null) ||
          null
        : null
    );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    setIsInstalled(isStandalone);

    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) &&
      !(window as unknown as { MSStream?: unknown }).MSStream;
    setIsIOS(ios);

    if (window.__waslaDeferredInstallPrompt) {
      setDeferredPrompt(
        window.__waslaDeferredInstallPrompt as BeforeInstallPromptEvent
      );
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      window.__waslaDeferredInstallPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      window.__waslaDeferredInstallPrompt = null;
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const promptEvent =
      deferredPrompt ||
      (typeof window !== 'undefined'
        ? (window.__waslaDeferredInstallPrompt as BeforeInstallPromptEvent | null)
        : null);
    if (!promptEvent) return false;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    window.__waslaDeferredInstallPrompt = null;
    setDeferredPrompt(null);
    if (outcome === 'accepted') {
      setIsInstalled(true);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    canInstall: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    showIOSPrompt: isIOS && !isInstalled,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { SystemToastViewport } from './components/SystemToastViewport.tsx';
import './index.css';

interface EarlyInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __waslaDeferredInstallPrompt?: EarlyInstallPromptEvent | null;
    __waslaSwRegistration?: ServiceWorkerRegistration | null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    window.__waslaDeferredInstallPrompt = e as EarlyInstallPromptEvent;
  });

  window.addEventListener('appinstalled', () => {
    window.__waslaDeferredInstallPrompt = null;
  });
}

if (typeof window !== 'undefined') {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
          if (!registration || typeof window === 'undefined') return;
          window.__waslaSwRegistration = registration;

          const checkForUpdates = () => {
            if (navigator.onLine) {
              registration.update().catch(() => {
                // Ignore transient offline update check error
              });
            }
          };
          window.setInterval(checkForUpdates, 60_000);
          window.addEventListener('online', checkForUpdates);
          window.addEventListener('pageshow', checkForUpdates);
          document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
              checkForUpdates();
            }
          });
        },
      });
    });
  } else if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        for (const reg of registrations) {
          void reg.unregister();
        }
      })
      .catch(() => {
        // Ignore cleanup failure in restricted browser contexts
      });
  }
}

function isUserActivelyEditing(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.querySelector('[role="dialog"]')) return true;
  const active = document.activeElement;
  if (!active) return false;
  const tag = active.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

if (typeof window !== 'undefined' && import.meta.env.PROD && 'serviceWorker' in navigator) {
  const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);
  let refreshingForSwUpdate = false;
  let pendingSwReload = false;

  const tryDeferredSwReload = () => {
    if (!pendingSwReload || refreshingForSwUpdate || isUserActivelyEditing()) {
      return;
    }
    refreshingForSwUpdate = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerAtBoot || refreshingForSwUpdate) return;
    if (isUserActivelyEditing()) {
      pendingSwReload = true;
      return;
    }
    refreshingForSwUpdate = true;
    window.location.reload();
  });

  window.addEventListener('focusout', () => {
    window.setTimeout(tryDeferredSwReload, 400);
  });
}

if (typeof window !== 'undefined') {
  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    origConsoleError.apply(console, args);
    const msg = args.map((a) => String(a)).join(' ');
    if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  };
}

createRoot(document.getElementById('root')!).render(
  <>
    <SystemToastViewport />
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </>
);

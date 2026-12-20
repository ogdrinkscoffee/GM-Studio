import { useState, useEffect, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'gm_pwa_prompt_dismissed_until';

export interface InstalledAppEnvInput {
  displayModeStandalone?: boolean;
  navigatorStandalone?: boolean;
  referrer?: string;
  userAgent?: string;
  protocol?: string;
  hostname?: string;
  search?: string;
  hasNativeBridge?: boolean;
  buildIsApk?: boolean;
}

/**
 * Pure detector for whether the app is running inside an installed APK, TWA, WebAPK,
 * Android WebView, Capacitor/Cordova shell, iOS home-screen app, or Tauri wrapper.
 */
export function detectInstalledAppRuntime(env: InstalledAppEnvInput): boolean {
  if (env.buildIsApk) return true;
  if (env.displayModeStandalone || env.navigatorStandalone) return true;
  if (env.hasNativeBridge) return true;
  if (env.referrer && env.referrer.startsWith('android-app://')) return true;
  if (env.userAgent && /;\s*wv\)/i.test(env.userAgent)) return true;
  if (env.protocol === 'file:' || env.protocol === 'capacitor:') return true;
  if (env.hostname === 'appassets.androidplatform.net') return true;
  if (env.search) {
    try {
      const params = new URLSearchParams(env.search);
      const source = (params.get('source') || params.get('mode') || params.get('app') || '').toLowerCase();
      if (source === 'apk' || source === 'twa' || source === 'webapk') return true;
    } catch {
      /* ignore malformed query string */
    }
  }
  return false;
}

export function isRunningInsideInstalledApp(): boolean {
  const buildIsApk =
    (import.meta as { env?: { VITE_IS_APK?: string } }).env?.VITE_IS_APK === 'true';
  if (typeof window === 'undefined') return buildIsApk;

  const nav = window.navigator as Navigator & { standalone?: boolean };
  const win = window as Window & {
    Capacitor?: unknown;
    cordova?: unknown;
    Android?: unknown;
    ReactNativeWebView?: unknown;
    __TAURI__?: unknown;
    __TAURI_INTERNALS__?: unknown;
  };
  const displayModeStandalone =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches);

  return detectInstalledAppRuntime({
    buildIsApk,
    displayModeStandalone,
    navigatorStandalone: nav.standalone === true,
    referrer: typeof document !== 'undefined' ? document.referrer : '',
    userAgent: nav.userAgent || '',
    protocol: window.location?.protocol || '',
    hostname: window.location?.hostname || '',
    search: window.location?.search || '',
    hasNativeBridge: Boolean(
      win.Capacitor ||
        win.cordova ||
        win.Android ||
        win.ReactNativeWebView ||
        win.__TAURI__ ||
        win.__TAURI_INTERNALS__
    )
  });
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isRunningInsideInstalledApp());
  const [isIOS, setIsIOS] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      const until = Number(localStorage.getItem(DISMISS_KEY) || 0);
      return until > Date.now();
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const refreshInstalled = () => {
      setIsInstalled(isRunningInsideInstalledApp());
    };
    refreshInstalled();

    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) &&
      !(window as Window & { MSStream?: unknown }).MSStream;
    setIsIOS(ios);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const mediaQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('(display-mode: standalone)') : null;
    mediaQuery?.addEventListener?.('change', refreshInstalled);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      mediaQuery?.removeEventListener?.('change', refreshInstalled);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
    return outcome;
  }, [deferredPrompt]);

  const dismissPrompt = useCallback((days = 7) => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + days * 86_400_000));
    } catch {
      /* ignore */
    }
  }, []);

  const canInstall = !isInstalled && (Boolean(deferredPrompt) || isIOS);

  return {
    canInstall,
    hasNativePrompt: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    dismissed,
    promptInstall,
    dismissPrompt
  };
}

import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { isOfflineAndroidApkRuntime } from './utils/androidBridge';
import '@fontsource-variable/outfit';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './index.css';

const isApkShell = isOfflineAndroidApkRuntime();

if (import.meta.env.PROD && !isApkShell) {
  registerSW({
    immediate: true,
    onNeedRefresh() {
      window.location.reload();
    }
  });
} else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker
    .getRegistrations()
    .then(async regs => {
      if (regs.length === 0) return;
      await Promise.all(regs.map(r => r.unregister()));
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map(k => window.caches.delete(k)));
      }
      if (hadController) {
        window.location.reload();
      }
    })
    .catch(() => {
      /* ignore dev/APK SW cleanup errors */
    });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

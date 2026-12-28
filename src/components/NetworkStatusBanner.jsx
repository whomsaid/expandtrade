import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, RefreshCw, WifiOff } from 'lucide-react';

export default function NetworkStatusBanner() {
  const { t } = useTranslation();
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  const [showBackOnline, setShowBackOnline] = useState(false);
  const [checking, setChecking] = useState(false);
  const backOnlineTimerRef = useRef(null);

  const notifyRestored = useCallback(() => {
    setIsOffline(false);
    setShowBackOnline(true);
    if (backOnlineTimerRef.current) clearTimeout(backOnlineTimerRef.current);
    backOnlineTimerRef.current = setTimeout(() => {
      setShowBackOnline(false);
    }, 3000);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('biztrade:network-restored'));
    }
  }, []);

  const checkConnectivity = useCallback(async () => {
    if (checking) return;
    setChecking(true);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const res = await fetch('/api/health/live', {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        notifyRestored();
      }
    } catch {
      setIsOffline(true);
    } finally {
      setChecking(false);
    }
  }, [checking, notifyRestored]);

  useEffect(() => {
    const handleOffline = () => {
      if (backOnlineTimerRef.current) clearTimeout(backOnlineTimerRef.current);
      setShowBackOnline(false);
      setIsOffline(true);
    };
    const handleOnline = () => {
      void checkConnectivity();
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (backOnlineTimerRef.current) clearTimeout(backOnlineTimerRef.current);
    };
  }, [checkConnectivity]);

  if (!isOffline && !showBackOnline) return null;

  if (isOffline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="sticky top-0 z-[70] bg-amber-600 dark:bg-amber-700 text-white px-4 py-2 text-xs font-medium flex flex-wrap items-center justify-center gap-3 shadow-sm no-print"
      >
        <span className="inline-flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('network.offlineMessage')}</span>
        </span>
        <button
          type="button"
          onClick={checkConnectivity}
          disabled={checking}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950/25 hover:bg-slate-950/40 text-white font-semibold transition-colors disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{checking ? t('network.checking') : t('network.retryBtn')}</span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-[70] bg-emerald-600 dark:bg-emerald-700 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 shadow-sm animate-slide-down no-print"
    >
      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{t('network.backOnline')}</span>
    </div>
  );
}

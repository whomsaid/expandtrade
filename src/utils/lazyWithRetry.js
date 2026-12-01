import { lazy } from 'react';

const RELOAD_STORAGE_KEY = 'bta_lazy_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

export function isDynamicImportError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('loading chunk') ||
    msg.includes('loading css chunk') ||
    err?.name === 'ChunkLoadError'
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function clearLazyReloadFlag() {
  try {
    sessionStorage.removeItem(RELOAD_STORAGE_KEY);
  } catch {
    // ignore storage errors in restricted browsing modes
  }
}

export function lazyWithRetry(importer) {
  return lazy(async () => {
    const delays = [250, 700];
    let lastError = null;

    for (let attempt = 0; attempt <= delays.length; attempt += 1) {
      try {
        const mod = await importer();
        clearLazyReloadFlag();
        return mod;
      } catch (err) {
        lastError = err;
        if (attempt < delays.length && isDynamicImportError(err)) {
          await sleep(delays[attempt]);
          continue;
        }
        break;
      }
    }

    if (typeof window !== 'undefined' && isDynamicImportError(lastError)) {
      try {
        const prev = Number(sessionStorage.getItem(RELOAD_STORAGE_KEY) || 0);
        const now = Date.now();
        if (!prev || now - prev > RELOAD_COOLDOWN_MS) {
          sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
          window.location.reload();
          return new Promise(() => {});
        }
      } catch {
        // fall through and let AppErrorBoundary handle gracefully
      }
    }

    throw lastError;
  });
}

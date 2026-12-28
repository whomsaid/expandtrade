import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';

export const SUPPORTED_LANGUAGES = ['en', 'rw', 'fr'];

const LOCALE_LOADERS = {
  fr: () => import('./locales/fr.json').then((m) => m.default || m),
  rw: () => import('./locales/rw.json').then((m) => m.default || m),
};

export function normalizeLanguage(lang) {
  const code = String(lang || '').trim().toLowerCase();
  if (code === 'rw' || code.startsWith('rw-') || code === 'kin') return 'rw';
  if (code === 'fr' || code.startsWith('fr-')) return 'fr';
  return 'en';
}

export function getInitialLanguage() {
  if (typeof window === 'undefined') return 'en';
  const saved = localStorage.getItem('biztrade_lang') || localStorage.getItem('bizflow_lang');
  return normalizeLanguage(saved || 'en');
}

export async function loadLanguageResources(lang) {
  const normalized = normalizeLanguage(lang);
  if (normalized === 'en' || i18n.hasResourceBundle(normalized, 'translation')) {
    return normalized;
  }
  const loader = LOCALE_LOADERS[normalized];
  if (loader) {
    const data = await loader();
    i18n.addResourceBundle(normalized, 'translation', data, true, true);
  }
  return normalized;
}

const initialLanguage = getInitialLanguage();

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
  },
  lng: initialLanguage,
  fallbackLng: 'en',
  supportedLngs: SUPPORTED_LANGUAGES,
  interpolation: {
    escapeValue: false,
  },
  returnObjects: true,
});

export async function setAppLanguage(lang) {
  const normalized = await loadLanguageResources(lang);
  if (i18n.language !== normalized) {
    await i18n.changeLanguage(normalized);
  }
  return normalized;
}

export const needsAsyncLocalePreload = initialLanguage !== 'en';
export const i18nReady = needsAsyncLocalePreload
  ? loadLanguageResources(initialLanguage)
  : Promise.resolve('en');

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLanguage;
}

i18n.on('languageChanged', (lng) => {
  const normalized = normalizeLanguage(lng);
  void loadLanguageResources(normalized);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalized;
  }
});

export default i18n;

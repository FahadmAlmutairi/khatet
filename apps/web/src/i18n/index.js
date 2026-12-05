import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import enCommon from '../locales/en/common.json'
import arCommon from '../locales/ar/common.json'
import enShell from '../locales/en/shell.json'
import arShell from '../locales/ar/shell.json'
import enAuth from '../locales/en/auth.json'
import arAuth from '../locales/ar/auth.json'
import enWorkspace from '../locales/en/workspace.json'
import arWorkspace from '../locales/ar/workspace.json'
import enFeatures from '../locales/en/features.json'
import arFeatures from '../locales/ar/features.json'
import enPublic from '../locales/en/public.json'
import arPublic from '../locales/ar/public.json'

export const LOCALE_STORAGE_KEY = 'khatet.locale'
export const SUPPORTED_LOCALES = ['en', 'ar']

export function normalizeLocale(value) {
  if (!value || typeof value !== 'string') return null
  const lower = value.toLowerCase()
  if (lower.startsWith('ar')) return 'ar'
  if (lower.startsWith('en')) return 'en'
  return null
}

export function getInitialLocale() {
  if (typeof window === 'undefined') return 'en'
  try {
    const saved = normalizeLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY))
    if (saved) return saved
  } catch {
    // localStorage may be blocked
  }
  // Keep English as the default in automated tests unless a test explicitly picks Arabic.
  if (import.meta.env.MODE === 'test') return 'en'
  return normalizeLocale(window.navigator?.language) ?? 'en'
}

export function applyDocumentLocale(locale) {
  if (typeof document === 'undefined') return
  const resolved = locale === 'ar' ? 'ar' : 'en'
  document.documentElement.lang = resolved
  document.documentElement.dir = resolved === 'ar' ? 'rtl' : 'ltr'
}

const initialLocale = getInitialLocale()

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources: {
      en: {
        common: enCommon,
        shell: enShell,
        auth: enAuth,
        workspace: enWorkspace,
        features: enFeatures,
        public: enPublic,
      },
      ar: {
        common: arCommon,
        shell: arShell,
        auth: arAuth,
        workspace: arWorkspace,
        features: arFeatures,
        public: arPublic,
      },
    },
    lng: initialLocale,
    fallbackLng: 'en',
    defaultNS: 'common',
    ns: ['common', 'shell', 'auth', 'workspace', 'features', 'public'],
    interpolation: {
      escapeValue: false,
    },
    initImmediate: false,
  })
}

applyDocumentLocale(initialLocale)

export function getLocale() {
  return i18n.resolvedLanguage === 'ar' ? 'ar' : 'en'
}

export function isRtl() {
  return getLocale() === 'ar'
}

export function setLocale(locale) {
  const next = locale === 'ar' ? 'ar' : 'en'
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, next)
  } catch {
    // Ignore storage errors
  }
  applyDocumentLocale(next)
  return i18n.changeLanguage(next)
}

export default i18n

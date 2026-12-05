import { useTranslation } from 'react-i18next'
import { setLocale } from '../i18n/index.js'

// Compact switch between English and Arabic, written in the target language so anyone can spot it.
export default function LanguageToggle({ className = '' }) {
  const { i18n, t } = useTranslation('common')
  const isArabic = i18n.resolvedLanguage === 'ar'
  const next = isArabic ? 'en' : 'ar'

  return (
    <button
      type="button"
      onClick={() => setLocale(next)}
      lang={next}
      aria-label={isArabic ? 'Switch language to English' : 'التبديل إلى العربية'}
      className={`inline-flex min-h-11 items-center justify-center rounded-[10px] border border-line bg-white px-3 text-sm font-medium text-heading transition-colors hover:bg-surface lg:min-h-10 ${className}`}
    >
      {isArabic ? t('language.switchToEn') : t('language.switchToAr')}
    </button>
  )
}

import i18n, { getLocale } from '../i18n/index.js'

// Use Gregorian calendar and Western digits (1 2 3) in Arabic, per D-031 and section 4.5.
export const AR_DATE_LOCALE = 'ar-u-ca-gregory-nu-latn'
export const EN_DATE_LOCALE = 'en-GB'

export function dateLocale(locale = getLocale()) {
  return locale === 'ar' ? AR_DATE_LOCALE : EN_DATE_LOCALE
}

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatMonthDay(date, locale = getLocale()) {
  if (locale === 'ar') {
    return new Intl.DateTimeFormat(AR_DATE_LOCALE, { day: 'numeric', month: 'short' }).format(date)
  }
  // Keep "Sep" instead of en-GB's "Sept" to match Figma and existing English tests.
  return `${date.getDate()} ${EN_MONTHS[date.getMonth()]}`
}

export function formatCalendarDate(value, { short = false, locale = getLocale() } = {}) {
  if (!value) return ''
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const dayMonth = formatMonthDay(date, locale)
  return short ? dayMonth : `${dayMonth} ${year}`
}

export function formatWeekdayCalendarDate(value, locale = getLocale()) {
  if (!value) return ''
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const weekday = new Intl.DateTimeFormat(dateLocale(locale), { weekday: 'short' }).format(date)
  const dayMonth = formatMonthDay(date, locale)
  return `${weekday} ${dayMonth}`
}

export function formatShortDateValue(value, locale = getLocale()) {
  if (!value) return ''
  const date = new Date(value)
  return formatMonthDay(date, locale)
}

export function formatLongDate(value, locale = getLocale()) {
  if (!value) return ''
  const date = new Date(value)
  return new Intl.DateTimeFormat(dateLocale(locale), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

export function formatFullDayHeading(value, locale = getLocale()) {
  if (!value) return ''
  const date = new Date(value)
  return new Intl.DateTimeFormat(dateLocale(locale), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

export function formatClock(value, locale = getLocale()) {
  if (!value) return ''
  const date = new Date(value)
  return new Intl.DateTimeFormat(dateLocale(locale), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function formatDayAndTime(value, locale = getLocale()) {
  if (!value) return ''
  const date = new Date(value)
  const dayMonth = formatMonthDay(date, locale)
  const clock = formatClock(date, locale)
  return `${dayMonth}, ${clock}`
}

export function formatFullDateTime(value, locale = getLocale()) {
  if (!value) return ''
  const date = new Date(value)
  return new Intl.DateTimeFormat(dateLocale(locale), {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(date)
}

export function formatMonthYear(date, locale = getLocale()) {
  return new Intl.DateTimeFormat(dateLocale(locale), {
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatMonthShort(date, locale = getLocale()) {
  if (locale === 'ar') {
    return new Intl.DateTimeFormat(AR_DATE_LOCALE, { month: 'short' }).format(date)
  }
  return EN_MONTHS[date.getMonth()]
}

export function formatRelativeNotification(value, now = new Date(), locale = getLocale()) {
  const date = new Date(value)
  const minutes = Math.max(0, Math.floor((now - date) / 60_000))
  const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((dayStart(now) - dayStart(date)) / 86_400_000)
  const clock = formatClock(date, locale)
  const dayLabel =
    days === 0
      ? clock
      : days === 1
        ? i18n.t('common:time.yesterday', { lng: locale })
        : formatMonthDay(date, locale)

  let short
  if (minutes < 1) short = i18n.t('common:time.now', { lng: locale })
  else if (minutes < 60) short = i18n.t('common:time.minutesShort', { count: minutes, lng: locale })
  else if (minutes < 24 * 60) short = i18n.t('common:time.hoursShort', { count: Math.floor(minutes / 60), lng: locale })
  else short = days === 1 ? i18n.t('common:time.oneDayShort', { lng: locale }) : formatMonthDay(date, locale)

  return { short, long: dayLabel }
}

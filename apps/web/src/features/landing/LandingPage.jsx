import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { hasStaticLanding, removeStaticLanding } from '../../app/staticLanding.js'
import LanguageToggle from '../../components/LanguageToggle.jsx'
import Logo from '../../components/Logo.jsx'
import StatusIcon from '../../components/StatusIcon.jsx'
import { statusLabel } from '../../lib/domain.js'
import HeroPreview from './HeroPreview.jsx'
import { useReducedMotion, useReveal } from './hooks.js'
import './landing.css'

// The public page for visitors who are not signed in (and for anyone opening khatet.vercel.app
// for the first time). Signed-in people go straight to their projects instead (HomePage.jsx).

const primaryCta =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] bg-action px-6 text-[15px] font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.15)_inset,0_8px_20px_-8px_rgba(38,54,41,0.6)] transition-[background-color,transform] duration-150 hover:bg-heading active:scale-[0.98]'
const secondaryCta =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] border border-[#d5ddd3] bg-white px-6 text-[15px] font-semibold text-heading transition-[background-color,transform] duration-150 hover:bg-surface active:scale-[0.98]'

function ArrowRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="rtl:-scale-x-100">
      <path d="M3 8h10m0 0L9 4m4 4-4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.4" />
      <path d="M6.6 5.4v5.2L10.8 8 6.6 5.4Z" fill="currentColor" />
    </svg>
  )
}

// The خ mark at any size, drawn as a stroke so it can draw itself.
function Header() {
  const { t } = useTranslation(['public', 'common'])
  const sentinelRef = useRef(null)
  const [scrolled, setScrolled] = useState(false)
  const nav = [
    ['#preview', t('public:landing.preview')],
    ['#tour', t('public:landing.guidedTour')],
  ]

  // A 1px marker at the top of the page tells the header when the page has scrolled, without a scroll listener.
  useEffect(() => {
    const node = sentinelRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div ref={sentinelRef} aria-hidden="true" className="absolute top-0 h-px w-px" />
      <header
        data-scrolled={scrolled ? 'true' : 'false'}
        className="landing-header sticky top-0 z-40 border-b border-transparent"
      >
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-4 sm:h-[72px] sm:px-6">
          <a href="#top" className="flex min-h-11 items-center gap-2.5 rounded-md">
            <Logo label="" size={30} />
            <span className="text-lg font-semibold tracking-[-0.01em] text-heading">{t('common:appName')}</span>
            <span className="sr-only">{t('public:landing.backToTopSr')}</span>
          </a>
          <nav aria-label={t('public:landing.sectionsNav')} className="hidden md:block">
            <ul className="flex items-center gap-1">
              {nav.map(([href, label]) => (
                <li key={href}>
                  <a href={href} className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-white hover:text-heading">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <LanguageToggle />
            <Link to="/sign-in" className="inline-flex h-11 items-center rounded-[10px] px-3 text-sm font-semibold text-heading hover:bg-white sm:h-10">
              {t('public:landing.signIn')}
            </Link>
            <Link
              to="/sign-in"
              className="inline-flex h-11 items-center rounded-[10px] bg-action px-4 text-sm font-semibold text-white hover:bg-heading sm:h-10"
            >
              {t('public:landing.getStarted')}
            </Link>
          </div>
        </div>
      </header>
    </>
  )
}

function Hero() {
  const { t } = useTranslation('public')
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden pt-10 pb-16 sm:pt-12 sm:pb-24">
      <div aria-hidden="true" className="landing-paper absolute inset-0 -z-10" />
      <div className="mx-auto flex max-w-[1200px] flex-col items-center px-4 text-center sm:px-6">
        <h1
          id="hero-title"
          data-reveal
          style={{ '--reveal-delay': '60ms' }}
          className="landing-display mt-4 max-w-[860px] text-[40px] leading-[1.04] font-semibold text-heading sm:text-[60px] lg:text-[64px]"
        >
          {t('landing.heroTitle')}
        </h1>
        <p
          data-reveal
          style={{ '--reveal-delay': '120ms' }}
          className="landing-pretty mt-5 max-w-[620px] text-[17px] leading-relaxed text-muted sm:text-xl"
        >
          {t('landing.heroSubtitle')}
        </p>
        <div data-reveal style={{ '--reveal-delay': '180ms' }} className="mt-8 flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center">
          <Link to="/sign-in" className={primaryCta}>
            {t('landing.getStarted')}
            <ArrowRight />
          </Link>
          <Link to="/demo" className={secondaryCta}>
            <PlayIcon />
            {t('landing.tryDemo')}
          </Link>
        </div>
        <div id="preview" data-reveal style={{ '--reveal-delay': '280ms' }} className="mt-12 w-full sm:mt-10">
          <HeroPreview />
        </div>
      </div>
    </section>
  )
}

function TourSection() {
  const { t } = useTranslation(['public', 'common'])
  return (
    <section id="tour" aria-labelledby="tour-title" className="px-4 py-16 sm:px-6 sm:py-24">
      <div
        data-reveal
        className="relative mx-auto grid max-w-[1200px] items-center gap-10 overflow-hidden rounded-[28px] border border-line bg-white p-6 shadow-[0_30px_60px_-30px_rgba(20,40,25,0.25)] sm:p-10 lg:grid-cols-2 lg:p-14"
      >
        <div className="flex flex-col gap-5">
          <p className="text-sm font-semibold text-action">{t('public:landing.guidedTour')}</p>
          <h2 id="tour-title" className="landing-display text-[30px] leading-[1.1] font-semibold text-heading sm:text-[40px]">
            {t('public:landing.tourHeading')}
          </h2>
          <p className="landing-pretty text-[17px] leading-relaxed text-muted">
            {t('public:landing.tourSubtitle')}
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link to="/demo" className={primaryCta}>
              <PlayIcon />
              {t('public:landing.startTour')}
            </Link>
            <Link to="/sign-in" className={secondaryCta}>
              {t('public:demo.createAccount')}
            </Link>
          </div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-5 text-sm font-medium text-heading">
            <span aria-hidden="true" className="flex items-center gap-1.5">
              {['BACKLOG', 'TODO', 'IN_PROGRESS', 'READY_FOR_REVIEW', 'DONE'].map((status) => (
                <StatusIcon key={status} status={status} />
              ))}
            </span>
            {t('public:landing.fiveStages')}
          </p>
        </div>

        {/* A picture of the tour: a highlighted card and the step card beside it. */}
        <div aria-hidden="true" className="relative mx-auto w-full max-w-[460px]">
          <div className="rounded-[18px] border border-line bg-surface p-3">
            <div className="flex gap-2.5">
              {['TODO', 'IN_PROGRESS'].map((status) => (
                <div key={status} className="flex flex-1 flex-col gap-2 rounded-[12px] border border-line bg-white/70 p-2">
                  <p className="flex items-center gap-1.5 text-xs text-body">
                    <StatusIcon status={status} />
                    {statusLabel(status)}
                  </p>
                  {[false, status === 'IN_PROGRESS'].map((lit, card) => (
                    <div
                      key={card}
                      className={`flex h-14 flex-col justify-center gap-1.5 rounded-[10px] border bg-white px-2.5 ${lit ? 'border-action shadow-[0_0_0_4px_rgba(64,83,63,0.18)]' : 'border-line'}`}
                    >
                      <span className={`h-2 rounded-full ${lit ? 'w-4/5 bg-heading/70' : 'w-3/4 bg-surface-subtle'}`} />
                      <span className="h-2 w-1/2 rounded-full bg-surface-subtle" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="relative -mt-6 ms-auto w-[88%] rounded-[16px] border border-line bg-white p-4 shadow-[0_24px_48px_-16px_rgba(20,40,25,0.35)]">
            <p className="text-xs font-semibold text-action">{t('public:landing.previewStepLabel')}</p>
            <p className="mt-1 text-base font-semibold text-heading">{t('public:landing.previewStepTitle')}</p>
            <p className="mt-1 text-sm text-muted">{t('public:landing.previewStepBody')}</p>
            <div className="mt-3 flex items-center justify-between">
              <span className="flex gap-1">
                {Array.from({ length: 7 }, (_, index) => (
                  <span key={index} className={`h-1.5 rounded-full ${index === 1 ? 'w-4 bg-action' : 'w-1.5 bg-surface-subtle'}`} />
                ))}
              </span>
              <span className="flex gap-2">
                <span className="inline-flex h-9 items-center rounded-[9px] border border-line px-3 text-label font-medium text-heading">{t('common:actions.back')}</span>
                <span className="inline-flex h-9 items-center rounded-[9px] bg-action px-3 text-label font-medium text-white">{t('common:actions.next')}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Footer() {
  const { t } = useTranslation(['public', 'common'])
  const nav = [
    ['#preview', t('public:landing.preview')],
    ['#tour', t('public:landing.guidedTour')],
  ]
  return (
    <footer className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-8 border-t border-line pt-8 md:flex-row md:items-start md:justify-between">
        <div className="flex max-w-[360px] flex-col gap-3">
          <p className="flex items-center gap-2.5">
            <Logo label="" size={26} />
            <span className="text-base font-semibold text-heading">{t('common:appName')}</span>
          </p>
          <p className="text-sm text-muted">
            {t('public:landing.footerTagline')}
          </p>
        </div>
        <nav aria-label={t('public:landing.footerNav')}>
          <ul className="flex flex-wrap gap-x-8 gap-y-1 text-sm">
            {nav.map(([href, label]) => (
              <li key={href}>
                <a href={href} className="inline-flex min-h-11 items-center text-muted hover:text-heading sm:min-h-9">
                  {label}
                </a>
              </li>
            ))}
            <li>
              <Link to="/demo" className="inline-flex min-h-11 items-center text-muted hover:text-heading sm:min-h-9">
                {t('public:demo.bannerLabel')}
              </Link>
            </li>
            <li>
              <Link to="/sign-in" className="inline-flex min-h-11 items-center text-muted hover:text-heading sm:min-h-9">
                {t('public:landing.signIn')}
              </Link>
            </li>
            <li>
              <a
                href="https://github.com/FahadmAlmutairi/khatet"
                className="inline-flex min-h-11 items-center text-muted hover:text-heading sm:min-h-9"
                target="_blank"
                rel="noreferrer"
              >
                {t('public:landing.sourceCode')}<span className="sr-only">{t('public:landing.sourceCodeSr')}</span>
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <p className="mt-8 text-xs text-muted">{t('public:landing.copyright')}</p>
    </footer>
  )
}

export default function LandingPage() {
  const { t } = useTranslation(['common', 'shell'])
  const homeTitle = t('common:homeTitle')
  useEffect(() => {
    document.title = homeTitle
  }, [homeTitle])
  const reduce = useReducedMotion()
  // When the page opened on the prerendered copy (app/staticLanding.js), this takes its place
  // before the next paint and keeps everything where it is, without playing the entrance again.
  const [tookOver] = useState(hasStaticLanding)
  useLayoutEffect(removeStaticLanding, [])
  const motion = !reduce && !tookOver
  const rootRef = useRef(null)
  useReveal(rootRef, motion)

  return (
    <div ref={rootRef} id="top" className={`landing relative min-h-dvh bg-surface ${motion ? 'landing-motion' : ''}`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2"
      >
        {t('shell:nav.skipToMain')}
      </a>
      <Header />
      <main id="main" tabIndex={-1}>
        <Hero />
        <TourSection />
      </main>
      <Footer />
    </div>
  )
}

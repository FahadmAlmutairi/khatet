import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useOutletContext } from 'react-router'
import { reportAvailable, reportScheduleAvailable } from '../../api/config.js'
import { errorMessage } from '../../api/errors.js'
import { useGenerateReport, useReportSchedule, useReports, useTasks, useUpdateReportSchedule } from '../../api/hooks.js'
import { InfoIcon, SparkleIcon } from '../../components/icons.jsx'
import { projectStats } from '../../lib/projectStats.js'
import { useDocumentTitle } from '../../app/pageMeta.js'
import Button, { Spinner } from '../../components/ui/Button.jsx'
import SegmentedControl from '../../components/ui/SegmentedControl.jsx'
import { useToast } from '../../components/ui/toastContext.js'
import { EmptyState, ErrorState, LoadingState, Notice } from '../../components/ui/States.jsx'
import { useTakingLong } from '../../components/ui/useTakingLong.js'
import { formatTimestamp, statusLabel } from '../../lib/domain.js'
import ReportContent from './ReportContent.jsx'

// US-31: the owner generates an AI report and every member reads it, newest first, with the
// earlier reports one click away (Figma: AI Reports / Saved reports, 268:436).
// The report only reads the project; nothing on this page changes tasks, dates or people.
export default function ReportPage() {
  const { t } = useTranslation('features')
  const { project } = useOutletContext()
  const isOwner = project.role === 'OWNER'
  const reports = useReports(project.id, { enabled: reportAvailable })
  const generate = useGenerateReport(project.id)
  const [selectedId, setSelectedId] = useState(null)
  const historyId = useId()
  useDocumentTitle(t('report.title'), project.name)

  if (!reportAvailable) {
    return (
      <section className="flex flex-col gap-3">
        <h1 className="text-title font-bold text-body">{t('report.title')}</h1>
        <p className="text-muted">{t('report.unavailable')}</p>
      </section>
    )
  }

  const list = reports.data ?? []
  const shown = list.find((item) => item.id === selectedId) ?? list[0]
  const hasHistory = list.length > 1
  const generateButton = (
    <Button
      onClick={() => generate.mutate(undefined, { onSuccess: () => setSelectedId(null) })}
      loading={generate.isPending}
      fullOnPhone
      data-tour="generate-report"
    >
      <SparkleIcon />
      {shown ? t('report.generateNew') : t('report.generate')}
    </Button>
  )

  return (
    <section className={`flex w-full flex-col gap-6 ${hasHistory ? 'max-w-6xl' : 'max-w-3xl'}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-title font-bold text-body">{t('report.title')}</h1>
          {shown && (
            <p id="report-meta" className="flex flex-wrap items-center gap-2 text-sm text-muted">
              {reportByline(shown, t)}
              {isAutomatic(shown) && <AutomaticTag />}
            </p>
          )}
        </div>
        {isOwner && shown && !generate.isPending && generateButton}
      </div>

      {reportScheduleAvailable && <AutomaticReports projectId={project.id} isOwner={isOwner} wide={hasHistory} />}

      {generate.isPending && <Generating />}
      {generate.isError && <GenerateError error={generate.error} onRetry={() => generate.mutate()} />}

      {!generate.isPending && (
        <>
          {reports.isPending && <LoadingState label={t('report.loading')} />}
          {reports.isError && (
            <ErrorState title={t('report.loadError')} message={errorMessage(reports.error)} onRetry={() => reports.refetch()} />
          )}
          {reports.isSuccess && !shown && (
            <EmptyState title={t('report.emptyTitle')} action={isOwner ? generateButton : undefined}>
              {isOwner ? null : t('report.emptyMember')}
            </EmptyState>
          )}
          {shown && (
            <div className={hasHistory ? 'grid gap-6 lg:grid-cols-[15rem_minmax(0,48rem)] lg:items-start' : ''}>
              {hasHistory && (
                <ReportHistory id={historyId} reports={list} selected={shown} onSelect={setSelectedId} />
              )}
              <article aria-labelledby="report-meta" className="flex min-w-0 flex-col gap-4">
                <ReportContent
                  content={shown.content}
                  snapshot={shown.id === list[0].id ? <Snapshot projectId={project.id} /> : null}
                />
                <p className="flex items-center gap-2 text-xs text-muted">
                  <InfoIcon />
                  {t('report.disclaimer')}
                </p>
              </article>
            </div>
          )}
        </>
      )}
    </section>
  )
}

// US-32: reports made by the schedule have no author.
function isAutomatic(report) {
  return report.trigger === 'AUTOMATIC'
}

function reportByline(report, t) {
  return isAutomatic(report)
    ? t('report.generatedAuto', { time: formatTimestamp(report.createdAt) })
    : t('report.generatedBy', { time: formatTimestamp(report.createdAt), username: report.createdBy?.username ?? 'unknown' })
}

function AutomaticTag() {
  const { t } = useTranslation('features')
  return <span className="rounded-full bg-nav-active px-2 py-0.5 text-xs font-medium text-heading">{t('report.automatic')}</span>
}

function reportLabel(report, index, t) {
  return `${formatTimestamp(report.createdAt)}${isAutomatic(report) ? ` · ${t('report.automatic')}` : ''}${index === 0 ? ` · ${t('report.latest')}` : ''}`
}

// US-32: the owner has a report written every week or month; it lands in the same list as the
// ones made by hand and the owner gets a notification. Members see the setting as text.
function AutomaticReports({ projectId, isOwner, wide }) {
  const { t } = useTranslation(['features', 'common'])
  const schedule = useReportSchedule(projectId)
  const update = useUpdateReportSchedule(projectId)
  const toast = useToast()
  const frequency = schedule.data?.frequency ?? 'DISABLED'
  const nextRunAt = update.isPending ? null : schedule.data?.nextRunAt

  const frequencies = [
    ['DISABLED', t('features:report.freqOff')],
    ['WEEKLY', t('features:report.freqWeekly')],
    ['MONTHLY', t('features:report.freqMonthly')],
  ]
  const frequencyText = {
    DISABLED: t('features:report.freqOff'),
    WEEKLY: t('features:report.freqWeekly'),
    MONTHLY: t('features:report.freqMonthly'),
  }

  function choose(next) {
    if (next === frequency) return
    update.mutate(next, { onError: (error) => toast(errorMessage(error), 'error') })
  }

  let detail
  if (schedule.isError) detail = errorMessage(schedule.error)
  else if (frequency === 'DISABLED') {
    detail = isOwner ? t('features:report.autoOffOwner') : t('features:report.autoOffMember')
  } else if (!nextRunAt) detail = t('features:report.autoSettingNext')
  else if (isOwner) detail = t('features:report.autoNextOwner', { time: formatTimestamp(nextRunAt) })
  else detail = t('features:report.autoNextMember', { time: formatTimestamp(nextRunAt) })

  return (
    <section aria-labelledby="automatic-reports-title" className={`flex flex-col gap-3 rounded-xl border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${wide ? 'lg:max-w-[64.5rem]' : ''}`}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 id="automatic-reports-title" className="text-base font-semibold text-heading">
          {!isOwner && schedule.isSuccess
            ? t('features:report.autoTitleMember', { frequency: frequencyText[frequency] })
            : t('features:report.autoTitle')}
        </h2>
        <p className={`text-sm ${schedule.isError ? 'text-blocked' : 'text-muted'}`}>{schedule.isPending ? t('common:states.loading') : detail}</p>
      </div>
      {isOwner && schedule.isSuccess && (
        <SegmentedControl label={t('features:report.autoTitle')} options={frequencies} value={frequency} onChange={choose} />
      )}
    </section>
  )
}

// Earlier reports: a list beside the report on wide screens, a select above it on phones.
function ReportHistory({ id, reports, selected, onSelect }) {
  const { t } = useTranslation('features')
  return (
    <nav aria-labelledby={`${id}-title`} className="flex flex-col gap-2">
      <h2 id={`${id}-title`} className="text-sm font-semibold text-heading">
        {t('report.historyCount', { count: reports.length })}
      </h2>
      <label htmlFor={`${id}-select`} className="sr-only">
        {t('report.chooseReport')}
      </label>
      <select
        id={`${id}-select`}
        value={selected.id}
        onChange={(event) => onSelect(event.target.value)}
        className="min-h-11 rounded-control border border-input bg-white px-3 text-base text-body lg:hidden"
      >
        {reports.map((report, index) => (
          <option key={report.id} value={report.id}>
            {reportLabel(report, index, t)}
          </option>
        ))}
      </select>
      <ul className="list-enter hidden flex-col gap-1.5 lg:flex">
        {reports.map((report, index) => {
          const current = report.id === selected.id
          return (
            <li key={report.id}>
              <button
                type="button"
                aria-current={current ? 'true' : undefined}
                onClick={() => onSelect(report.id)}
                className={`card-lift flex w-full flex-col gap-0.5 rounded-[10px] border px-3 py-2.5 text-start transition-colors ${
                  current ? 'border-[#668a66] bg-nav-active' : 'border-line bg-white hover:bg-surface'
                }`}
              >
                <span className="text-sm font-medium text-body">
                  {formatTimestamp(report.createdAt)}
                  {index === 0 && <span className="font-normal text-muted"> · {t('report.latest')}</span>}
                </span>
                <span className="text-xs text-muted">
                  {isAutomatic(report) ? t('report.automatic') : t('report.byUser', { username: report.createdBy?.username ?? 'unknown' })}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

// Figma: AI report / Project snapshot. Counted from the board now, so it is always current.
function Snapshot({ projectId }) {
  const { t } = useTranslation(['features', 'common'])
  const tasks = useTasks(projectId)
  if (!tasks.data) return null
  const stats = projectStats(tasks.data)
  const tiles = [
    { label: statusLabel('DONE'), value: stats.done },
    { label: statusLabel('IN_PROGRESS'), value: stats.byStatus.IN_PROGRESS },
    { label: statusLabel('READY_FOR_REVIEW'), value: stats.byStatus.READY_FOR_REVIEW },
    { label: t('common:status.blocked'), value: stats.blocked.length, alert: true },
    { label: t('common:status.overdue'), value: stats.overdue.length, alert: true },
  ]
  return (
    <section aria-labelledby="snapshot-title" className="flex flex-col gap-2">
      <h2 id="snapshot-title" className="text-sm font-semibold text-heading">
        {t('features:report.snapshotTitle')}
      </h2>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {tiles.map((tile) => (
          <div key={tile.label} className="flex flex-col-reverse gap-1 rounded-xl border border-line bg-white px-3.5 py-2.5 max-sm:last:col-span-2 sm:px-4 sm:py-3">
            <dt className="text-xs text-muted">{tile.label}</dt>
            <dd className={`text-lg font-semibold sm:text-xl ${tile.alert && tile.value > 0 ? 'text-blocked' : 'text-heading'}`}>{tile.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

// NFR-17: the report comes back within 30 seconds, so the wait says so from the start.
function Generating() {
  const { t } = useTranslation('features')
  const slow = useTakingLong(true, 15_000)
  return (
    <div role="status" className="flex flex-col gap-2 rounded-xl border border-line bg-white p-6">
      <div className="flex items-center gap-3 font-medium text-heading">
        <Spinner className="size-5" />
        {t('report.writing')}
      </div>
      {slow && <p className="ps-8 text-sm text-muted">{t('report.stillWorking')}</p>}
    </div>
  )
}

function GenerateError({ error, onRetry }) {
  const { t } = useTranslation('features')
  if (error?.code === 'REPORT_TOO_SOON') {
    const next = error.nextAllowedAt ? formatTimestamp(error.nextAllowedAt) : null
    return (
      <div role="alert">
        <Notice tone="warning">
          {t('report.tooSoon')}{' '}
          {next ? t('report.tooSoonNext', { time: next }) : t('report.tooSoonRetry')}
        </Notice>
      </div>
    )
  }
  // AI_TIMEOUT, AI_BUSY, AI_QUOTA, AI_FAILED and the rest come with a message that is safe to show.
  return <ErrorState title={t('report.generateError')} message={errorMessage(error)} onRetry={onRetry} />
}

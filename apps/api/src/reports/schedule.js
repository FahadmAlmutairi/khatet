// US-32 Automatic AI reports (docs/api-contract.md, Automatic reports).
// GET   /api/projects/:projectId/report-schedule   every member: { frequency, nextRunAt }
// PATCH /api/projects/:projectId/report-schedule   owner only, body { frequency }: the same shape
// POST  /api/internal/scheduled-reports            the hourly GitHub Actions run (header X-Cron-Secret):
//                                                   one report for each project that is due
// Render's free plan sleeps, so the API cannot keep its own timer: the workflow
// .github/workflows/scheduled-reports.yml calls the internal route every hour instead.
import { Router } from 'express'
import { createHash, timingSafeEqual } from 'node:crypto'
import { prisma } from '../db.js'
import { requireAuth, requireUsername } from '../auth/requireAuth.js'
import { ApiError, invalid } from '../lib/errors.js'
import { findMembership, findOwnerMembership } from '../projects/access.js'
import { writeReport } from './writeReport.js'

export const scheduleRouter = Router()

const signedIn = [requireAuth, requireUsername]

export const REPORT_FREQUENCIES = ['DISABLED', 'WEEKLY', 'MONTHLY']

// Each AI call can take up to 30 seconds, so one run writes at most this many reports.
// Any others are still due and go in the next hourly run.
export const SCHEDULED_BATCH_LIMIT = 20

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

// The run after `from`: 7 days later for WEEKLY, the same day next month for MONTHLY
// (the last day of the month when that day does not exist, so 31 Jan is followed by 28 Feb).
// Null for DISABLED.
export function nextReportRun(frequency, from = new Date()) {
  if (frequency === 'WEEKLY') return new Date(from.getTime() + WEEK_MS)
  if (frequency === 'MONTHLY') {
    const next = new Date(from)
    const day = next.getUTCDate()
    next.setUTCDate(1)
    next.setUTCMonth(next.getUTCMonth() + 1)
    const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate()
    next.setUTCDate(Math.min(day, lastDay))
    return next
  }
  return null
}

// After a scheduled report: the next run keeps the same weekday or day of the month and time
// of day. If the server missed several runs (the workflow was off), it skips to the first
// one still ahead instead of writing a report for each missed one.
export function followingRun(frequency, due, now = new Date()) {
  let next = nextReportRun(frequency, due)
  while (next && next <= now) next = nextReportRun(frequency, next)
  return next
}

const serializeSchedule = (project) => ({
  frequency: project.reportFrequency,
  nextRunAt: project.nextReportAt,
})

scheduleRouter.get('/projects/:projectId/report-schedule', signedIn, async (req, res) => {
  const { project } = await findMembership(req.params.projectId, req.user.id)
  res.json(serializeSchedule(project))
})

scheduleRouter.patch('/projects/:projectId/report-schedule', signedIn, async (req, res) => {
  const { projectId } = await findOwnerMembership(
    req.params.projectId,
    req.user.id,
    'Only the project owner can change automatic reports.',
  )
  const frequency = req.body?.frequency
  if (!REPORT_FREQUENCIES.includes(frequency)) {
    throw invalid([{ field: 'frequency', message: 'Choose Weekly, Monthly or Off.' }])
  }
  const project = await prisma.project.update({
    where: { id: projectId },
    data: { reportFrequency: frequency, nextReportAt: nextReportRun(frequency) },
  })
  res.json(serializeSchedule(project))
})

// Compares hashes so the check takes the same time whatever the header holds.
function hasCronSecret(req) {
  const expected = process.env.CRON_SECRET
  const given = req.get('X-Cron-Secret')
  if (!expected || !given) return false
  const digest = (value) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(given), digest(expected))
}

scheduleRouter.post('/internal/scheduled-reports', async (req, res) => {
  if (!hasCronSecret(req)) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'This address is only for the scheduled report run.')
  }
  const result = await runScheduledReports({ logId: req.id })
  console.log(`[${req.id}] Scheduled reports: ${JSON.stringify(result)}`)
  res.json(result)
})

// Writes one automatic report for each project whose next run has passed (archived projects
// are skipped), tells the owner, and moves the next run on. Projects run one after another so
// the AI service is not asked for many reports at once.
// - generated: reports saved.
// - failed: the AI call failed. Nothing is saved and the next run date stays, so the next
//   hourly run tries again.
// - skipped: the 10-minute guard (the owner made a report just now) or a report already being
//   written. The next run date stays, so the next hourly run writes it.
export async function runScheduledReports({ now = new Date(), logId = 'schedule' } = {}) {
  const due = await prisma.project.findMany({
    where: { reportFrequency: { not: 'DISABLED' }, nextReportAt: { lte: now }, archivedAt: null },
    orderBy: { nextReportAt: 'asc' },
    take: SCHEDULED_BATCH_LIMIT,
    select: {
      id: true,
      reportFrequency: true,
      nextReportAt: true,
      members: { where: { role: 'OWNER' }, select: { userId: true } },
    },
  })

  const result = { generated: 0, failed: 0, skipped: 0 }
  for (const project of due) {
    try {
      await writeReport(project.id, {
        trigger: 'AUTOMATIC',
        logId,
        afterSave: async (tx, report) => {
          // Moves the next run on only if the owner did not change the schedule during the AI
          // call; a change made then (for example turning it off) is kept.
          await tx.project.updateMany({
            where: { id: project.id, reportFrequency: project.reportFrequency, nextReportAt: project.nextReportAt },
            data: { nextReportAt: followingRun(project.reportFrequency, project.nextReportAt, new Date()) },
          })
          if (project.members.length) {
            await tx.notification.createMany({
              data: project.members.map(({ userId }) => ({
                userId,
                type: 'REPORT_READY',
                projectId: project.id,
                reportId: report.id,
                actorId: null,
              })),
            })
          }
        },
      })
      result.generated += 1
    } catch (error) {
      if (error instanceof ApiError && ['REPORT_TOO_SOON', 'REPORT_IN_PROGRESS'].includes(error.code)) {
        result.skipped += 1
      } else {
        result.failed += 1
        console.error(`[${logId}] Automatic report for project ${project.id} failed: ${error.code ?? error.message}`)
      }
    }
  }
  return result
}

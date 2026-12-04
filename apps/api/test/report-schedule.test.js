// US-32 Automatic AI reports: the schedule setting and the hourly run. The AI call is faked,
// so these tests never need OPENAI_API_KEY and never spend credit.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { ApiError } from '../src/lib/errors.js'

vi.mock('../src/ai/reportClient.js', async (importOriginal) => ({
  ...(await importOriginal()),
  generateReport: vi.fn(),
}))

const { default: app } = await import('../src/app.js')
const { prisma } = await import('../src/db.js')
const { generateReport } = await import('../src/ai/reportClient.js')
const { PROMPT_VERSION } = await import('../src/ai/reportPrompt.js')
const { REPORT_INTERVAL_MS } = await import('../src/reports/writeReport.js')
const { followingRun, nextReportRun } = await import('../src/reports/schedule.js')
const { authHeader, createProject, createUser, hasTestDatabase, resetDatabase } = await import('./helpers.js')

const REPORT_TEXT = '## Progress summary\nHalf done.\n\n## Warnings\nNo warnings.\n\n## Suggestions\n- **Finish login**: Ali.'
const CRON_SECRET = 'test-cron-secret'
const DAY_MS = 24 * 60 * 60 * 1000

describe('nextReportRun', () => {
  it('is 7 days later for WEEKLY and null for DISABLED', () => {
    const from = new Date('2026-12-04T12:00:00Z')
    expect(nextReportRun('WEEKLY', from).toISOString()).toBe('2026-12-11T12:00:00.000Z')
    expect(nextReportRun('DISABLED', from)).toBeNull()
  })

  it('is the same day next month for MONTHLY, or the last day of a shorter month', () => {
    expect(nextReportRun('MONTHLY', new Date('2026-12-04T12:00:00Z')).toISOString()).toBe('2027-01-04T12:00:00.000Z')
    expect(nextReportRun('MONTHLY', new Date('2027-01-31T05:00:00Z')).toISOString()).toBe('2027-02-28T05:00:00.000Z')
  })

  it('skips missed runs instead of catching up on each one', () => {
    const due = new Date('2026-11-01T05:00:00Z')
    const now = new Date('2026-11-20T10:00:00Z')
    expect(followingRun('WEEKLY', due, now).toISOString()).toBe('2026-11-22T05:00:00.000Z')
  })
})

describe.skipIf(!hasTestDatabase)('Automatic reports', () => {
  let owner, sara, outsider, project

  beforeAll(() => {
    process.env.CRON_SECRET = CRON_SECRET
  })

  beforeEach(async () => {
    await resetDatabase()
    owner = await createUser('owner_user')
    sara = await createUser('sara')
    outsider = await createUser('outsider')
    project = await createProject(owner, [{ user: sara, taskAccess: 'EDIT_ALL' }])
    generateReport.mockReset()
    generateReport.mockResolvedValue({
      text: REPORT_TEXT,
      model: 'test-model',
      durationMs: 1200,
      usage: { inputTokens: 600, outputTokens: 250 },
    })
  })
  afterAll(() => prisma.$disconnect())

  const getSchedule = (as) => request(app).get(`/api/projects/${project.id}/report-schedule`).set(authHeader(as))
  const setSchedule = (as, frequency) =>
    request(app).patch(`/api/projects/${project.id}/report-schedule`).set(authHeader(as)).send({ frequency })
  const runSchedule = (secret = CRON_SECRET) => {
    const call = request(app).post('/api/internal/scheduled-reports')
    return secret === null ? call : call.set('X-Cron-Secret', secret)
  }
  // Makes the project due: its next run was an hour ago.
  const makeDue = (id = project.id, frequency = 'WEEKLY') =>
    prisma.project.update({ where: { id }, data: { reportFrequency: frequency, nextReportAt: new Date(Date.now() - 60 * 60 * 1000) } })

  describe('the schedule setting', () => {
    it('is off by default and readable by every member, not by others', async () => {
      const res = await getSchedule(sara)
      expect(res.status).toBe(200)
      expect(res.body).toEqual({ frequency: 'DISABLED', nextRunAt: null })

      const asOutsider = await getSchedule(outsider)
      expect(asOutsider.status).toBe(404)
      expect(asOutsider.body.error.code).toBe('NOT_FOUND')
    })

    it('lets the owner choose Weekly (7 days ahead), Monthly (next month) or Off', async () => {
      const before = Date.now()
      const weekly = await setSchedule(owner, 'WEEKLY')
      expect(weekly.status).toBe(200)
      expect(weekly.body.frequency).toBe('WEEKLY')
      const weeklyAt = new Date(weekly.body.nextRunAt).getTime()
      expect(weeklyAt).toBeGreaterThanOrEqual(before + 7 * DAY_MS)
      expect(weeklyAt).toBeLessThanOrEqual(Date.now() + 7 * DAY_MS)

      const monthly = await setSchedule(owner, 'MONTHLY')
      expect(monthly.status).toBe(200)
      const monthlyAt = new Date(monthly.body.nextRunAt).getTime()
      expect(monthlyAt).toBeGreaterThanOrEqual(before + 28 * DAY_MS)
      expect(monthlyAt).toBeLessThanOrEqual(Date.now() + 31 * DAY_MS)

      // Members see the owner's choice.
      expect((await getSchedule(sara)).body).toEqual(monthly.body)

      const off = await setSchedule(owner, 'DISABLED')
      expect(off.status).toBe(200)
      expect(off.body).toEqual({ frequency: 'DISABLED', nextRunAt: null })
    })

    it('refuses members (403) and non-members (404)', async () => {
      const asMember = await setSchedule(sara, 'WEEKLY')
      expect(asMember.status).toBe(403)
      expect(asMember.body.error.code).toBe('FORBIDDEN')
      expect((await setSchedule(outsider, 'WEEKLY')).status).toBe(404)

      const stored = await prisma.project.findUnique({ where: { id: project.id } })
      expect(stored).toMatchObject({ reportFrequency: 'DISABLED', nextReportAt: null })
    })

    it('rejects any other frequency with 422 on the frequency field', async () => {
      for (const frequency of ['DAILY', 'weekly', undefined, 7]) {
        const res = await setSchedule(owner, frequency)
        expect(res.status).toBe(422)
        expect(res.body.error.code).toBe('VALIDATION_FAILED')
        expect(res.body.error.fieldErrors[0].field).toBe('frequency')
      }
    })

    it('answers 410 for an archived project', async () => {
      await prisma.project.update({ where: { id: project.id }, data: { archivedAt: new Date(), archivedById: owner.id } })
      expect((await setSchedule(owner, 'WEEKLY')).status).toBe(410)
      expect((await getSchedule(sara)).status).toBe(410)
    })
  })

  describe('the hourly run', () => {
    it('answers 401 without the right secret and does nothing', async () => {
      await makeDue()
      for (const res of [await runSchedule(null), await runSchedule('wrong-secret')]) {
        expect(res.status).toBe(401)
        expect(res.body.error.code).toBe('UNAUTHENTICATED')
      }
      expect(generateReport).not.toHaveBeenCalled()
      expect(await prisma.aiReport.count()).toBe(0)
    })

    it('answers 401 when CRON_SECRET is not set on the server, even to an empty header', async () => {
      delete process.env.CRON_SECRET
      try {
        await makeDue()
        expect((await runSchedule('')).status).toBe(401)
        expect((await runSchedule('anything')).status).toBe(401)
        expect(generateReport).not.toHaveBeenCalled()
      } finally {
        process.env.CRON_SECRET = CRON_SECRET
      }
    })

    it('writes one automatic report for a due project, tells the owner and moves the next run on', async () => {
      const { nextReportAt: due } = await makeDue()

      const res = await runSchedule()
      expect(res.status).toBe(200)
      expect(res.body).toEqual({ generated: 1, failed: 0, skipped: 0 })

      const reports = await prisma.aiReport.findMany({ where: { projectId: project.id } })
      expect(reports).toHaveLength(1)
      expect(reports[0]).toMatchObject({ trigger: 'AUTOMATIC', createdById: null, content: REPORT_TEXT, promptVersion: PROMPT_VERSION })

      // Only the owner is notified, and the notification opens that report.
      const notifications = await prisma.notification.findMany()
      expect(notifications).toHaveLength(1)
      expect(notifications[0]).toMatchObject({
        userId: owner.id,
        type: 'REPORT_READY',
        projectId: project.id,
        reportId: reports[0].id,
        actorId: null,
        read: false,
      })

      // A week after the run that was due, at the same time of day.
      const stored = await prisma.project.findUnique({ where: { id: project.id } })
      expect(stored.nextReportAt.toISOString()).toBe(new Date(due.getTime() + 7 * DAY_MS).toISOString())
      expect((await getSchedule(sara)).body.nextRunAt).toBe(stored.nextReportAt.toISOString())

      // A second run straight after finds nothing due.
      expect((await runSchedule()).body).toEqual({ generated: 0, failed: 0, skipped: 0 })
      expect(generateReport).toHaveBeenCalledTimes(1)
    })

    it('shows the automatic report to members and the notification to the owner', async () => {
      await makeDue()
      await runSchedule().expect(200)

      const list = await request(app).get(`/api/projects/${project.id}/reports`).set(authHeader(sara))
      expect(list.body.reports).toHaveLength(1)
      expect(list.body.reports[0]).toMatchObject({ trigger: 'AUTOMATIC', createdBy: null })
      const latest = await request(app).get(`/api/projects/${project.id}/reports/latest`).set(authHeader(sara))
      expect(latest.body).toEqual(list.body.reports[0])

      const feed = await request(app).get('/api/notifications').set(authHeader(owner))
      expect(feed.body.unreadCount).toBe(1)
      expect(feed.body.items[0]).toMatchObject({
        type: 'REPORT_READY',
        projectId: project.id,
        projectName: 'Graduation project',
        reportId: list.body.reports[0].id,
        actorId: null,
      })
      expect((await request(app).get('/api/notifications').set(authHeader(sara))).body.items).toEqual([])
    })

    it('writes nothing for projects that are not due, are off, or are archived', async () => {
      const later = await createProject(owner)
      await prisma.project.update({
        where: { id: later.id },
        data: { reportFrequency: 'WEEKLY', nextReportAt: new Date(Date.now() + DAY_MS) },
      })
      const archivedProject = await createProject(owner)
      await makeDue(archivedProject.id)
      await prisma.project.update({ where: { id: archivedProject.id }, data: { archivedAt: new Date(), archivedById: owner.id } })
      // `project` stays DISABLED.

      const res = await runSchedule()
      expect(res.body).toEqual({ generated: 0, failed: 0, skipped: 0 })
      expect(generateReport).not.toHaveBeenCalled()
      expect(await prisma.aiReport.count()).toBe(0)
      expect(await prisma.notification.count()).toBe(0)
    })

    it('stops writing reports once the owner turns them off', async () => {
      await makeDue()
      await setSchedule(owner, 'DISABLED').expect(200)

      expect((await runSchedule()).body).toEqual({ generated: 0, failed: 0, skipped: 0 })
      expect(generateReport).not.toHaveBeenCalled()
    })

    it('saves nothing when the AI call fails and tries again on the next run', async () => {
      const { nextReportAt: due } = await makeDue()
      generateReport.mockRejectedValueOnce(new ApiError(504, 'AI_TIMEOUT', 'The AI report took too long. Try again.'))

      const failed = await runSchedule()
      expect(failed.status).toBe(200)
      expect(failed.body).toEqual({ generated: 0, failed: 1, skipped: 0 })
      expect(await prisma.aiReport.count()).toBe(0)
      expect(await prisma.notification.count()).toBe(0)
      const stored = await prisma.project.findUnique({ where: { id: project.id } })
      expect(stored.nextReportAt).toEqual(due)

      expect((await runSchedule()).body).toEqual({ generated: 1, failed: 0, skipped: 0 })
    })

    it('keeps the 10-minute guard: a report made just before waits for the next run', async () => {
      const { nextReportAt: due } = await makeDue()
      await prisma.aiReport.create({
        data: { projectId: project.id, createdById: owner.id, content: 'Manual', model: 'test-model', promptVersion: PROMPT_VERSION },
      })

      expect((await runSchedule()).body).toEqual({ generated: 0, failed: 0, skipped: 1 })
      expect(generateReport).not.toHaveBeenCalled()
      expect((await prisma.project.findUnique({ where: { id: project.id } })).nextReportAt).toEqual(due)

      // Once the guard has passed, the next run writes it.
      await prisma.aiReport.updateMany({ data: { createdAt: new Date(Date.now() - REPORT_INTERVAL_MS - 1000) } })
      expect((await runSchedule()).body).toEqual({ generated: 1, failed: 0, skipped: 0 })
    })

    it('does not change any project data', async () => {
      const task = await prisma.task.create({
        data: { projectId: project.id, title: 'Draft', status: 'TODO', position: 1, createdById: owner.id },
      })
      await makeDue()
      await runSchedule().expect(200)

      expect((await prisma.task.findUnique({ where: { id: task.id } })).updatedAt).toEqual(task.updatedAt)
      expect(await prisma.activityEvent.count({ where: { projectId: project.id } })).toBe(0)
    })

    it('marks reports from the owner’s button as MANUAL', async () => {
      const res = await request(app).post(`/api/projects/${project.id}/reports`).set(authHeader(owner))
      expect(res.status).toBe(201)
      expect(res.body).toMatchObject({ trigger: 'MANUAL', createdBy: { id: owner.id } })
    })
  })
})

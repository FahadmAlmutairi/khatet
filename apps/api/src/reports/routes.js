// US-31 AI project report (docs/api-contract.md, AI report contract, Sprint 3 shape).
// GET  /api/projects/:projectId/reports          every member: { reports }, newest first, at most 20
// GET  /api/projects/:projectId/reports/latest   every member: the newest report, or 404 NO_REPORT
// POST /api/projects/:projectId/reports          owner only: generates a report and answers 201 with it
// Sprint 3 answers in one request; the AI call times out after 30 seconds (src/ai/reportClient.js).
// A report only reads project data. Nothing here changes tasks, members or settings.
// Each report has `trigger`: MANUAL from this button, AUTOMATIC from the schedule (US-32, schedule.js).
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireAuth, requireUsername } from '../auth/requireAuth.js'
import { ApiError } from '../lib/errors.js'
import { findMembership, findOwnerMembership } from '../projects/access.js'
import { REPORT_INTERVAL_MS, serializeReport, withAuthor, writeReport } from './writeReport.js'

export const reportsRouter = Router()

const signedIn = [requireAuth, requireUsername]

// The guard and the AI call live in writeReport.js, shared with automatic reports (US-32).
export { REPORT_INTERVAL_MS }

// The Reports page lists earlier reports so members can open one (docs/api-contract.md).
export const REPORT_HISTORY_LIMIT = 20

const latestFor = (projectId) =>
  prisma.aiReport.findFirst({
    where: { projectId },
    include: withAuthor,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  })

reportsRouter.get('/projects/:projectId/reports', signedIn, async (req, res) => {
  const { projectId } = await findMembership(req.params.projectId, req.user.id)
  const reports = await prisma.aiReport.findMany({
    where: { projectId },
    include: withAuthor,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: REPORT_HISTORY_LIMIT,
  })
  res.json({ reports: reports.map(serializeReport) })
})

reportsRouter.get('/projects/:projectId/reports/latest', signedIn, async (req, res) => {
  const { projectId } = await findMembership(req.params.projectId, req.user.id)
  const report = await latestFor(projectId)
  if (!report) throw new ApiError(404, 'NO_REPORT', 'No report has been generated for this project yet.')
  res.json(serializeReport(report))
})

reportsRouter.post('/projects/:projectId/reports', signedIn, async (req, res) => {
  const { projectId } = await findOwnerMembership(
    req.params.projectId,
    req.user.id,
    'Only the project owner can generate a report.',
  )
  const report = await writeReport(projectId, { createdById: req.user.id, trigger: 'MANUAL', logId: req.id })
  res.status(201).json(serializeReport(report))
})

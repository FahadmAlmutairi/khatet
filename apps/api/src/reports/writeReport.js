// Writes one AI report for a project. Shared by the owner's button (POST /reports, US-31) and
// the hourly schedule (US-32), so both use the same prompt, timeout, cost guard and
// double-click check. A report only reads project data: nothing here changes tasks, members
// or settings.
import { prisma } from '../db.js'
import { ApiError } from '../lib/errors.js'
import { TRANSACTION_OPTIONS } from '../lib/transactions.js'
import { loadProjectData } from '../ai/loadProjectData.js'
import { summarizeProject } from '../ai/projectSummary.js'
import { generateReport } from '../ai/reportClient.js'
import { PROMPT_VERSION } from '../ai/reportPrompt.js'

// Cost guard: one report per project every 10 minutes, manual or automatic. Failed attempts
// are not saved, so they do not count and the owner can press Try again at once.
export const REPORT_INTERVAL_MS = 10 * 60 * 1000

// Projects with a report being written right now, so a double click (or a click during the
// scheduled run) does not pay for two. In memory is enough: the API runs as one Render instance.
const running = new Set()

export const withAuthor = { createdBy: { select: { id: true, username: true } } }

// Throws 429 REPORT_TOO_SOON (with nextAllowedAt) or 409 REPORT_IN_PROGRESS before any AI call.
async function checkGuard(projectId) {
  const previous = await prisma.aiReport.findFirst({
    where: { projectId },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  })
  if (previous) {
    const nextAllowedAt = new Date(previous.createdAt.getTime() + REPORT_INTERVAL_MS)
    if (nextAllowedAt > new Date()) {
      throw new ApiError(
        429,
        'REPORT_TOO_SOON',
        'A report was generated less than 10 minutes ago. Try again later.',
        [],
        { nextAllowedAt: nextAllowedAt.toISOString() },
      )
    }
  }
  if (running.has(projectId)) {
    throw new ApiError(409, 'REPORT_IN_PROGRESS', 'A report for this project is already being written. Wait a moment.')
  }
}

// createdById: the owner for a manual report, null for an automatic one.
// afterSave(tx, report): optional extra writes in the same transaction as the report
// (the schedule uses it for the owner's notification and the next run date).
// logId: the request ID, for the Render logs.
export async function writeReport(projectId, { createdById = null, trigger = 'MANUAL', afterSave, logId } = {}) {
  await checkGuard(projectId)
  running.add(projectId)
  try {
    const data = await loadProjectData(projectId)
    const summary = summarizeProject(data)
    const result = await generateReport(summary)

    const report = await prisma.$transaction(async (tx) => {
      const saved = await tx.aiReport.create({
        data: {
          projectId,
          createdById,
          trigger,
          content: result.text,
          model: result.model,
          promptVersion: PROMPT_VERSION,
        },
        include: withAuthor,
      })
      if (afterSave) await afterSave(tx, saved)
      return saved
    }, TRANSACTION_OPTIONS)

    // Duration and tokens go to the Render logs for NFR-17 and the cost record (TR-04).
    console.log(
      `[${logId}] ${trigger === 'AUTOMATIC' ? 'Automatic' : 'AI'} report ${report.id}: ${result.durationMs} ms, ` +
        `${result.usage.inputTokens ?? '?'} tokens in, ${result.usage.outputTokens ?? '?'} out`,
    )
    return report
  } catch (error) {
    // AI errors already have a safe message and code; log the original cause for debugging.
    if (error instanceof ApiError && error.cause) console.error(`[${logId}] ${error.code}`, error.cause)
    throw error
  } finally {
    running.delete(projectId)
  }
}

export function serializeReport(report) {
  return {
    id: report.id,
    projectId: report.projectId,
    trigger: report.trigger,
    content: report.content,
    model: report.model,
    promptVersion: report.promptVersion,
    createdAt: report.createdAt,
    createdBy: report.createdBy ? { id: report.createdBy.id, username: report.createdBy.username } : null,
  }
}

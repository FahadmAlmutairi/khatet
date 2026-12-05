// Board columns (US-20). Every member reads them; only the project owner changes them.
// GET    /api/projects/:projectId/columns   the columns, left to right
// POST   /api/projects/:projectId/columns   body { name, afterColumnId?, icon?, colour? }: add a column
// PATCH  /api/columns/:columnId              body with any of { name, icon, colour, position }
// DELETE /api/columns/:columnId              only an empty column that is not To Do or Done
// Every change answers all the columns, left to right, because positions shift.
// Backlog's name is a project setting: PATCH /api/projects/:projectId { backlogName }.
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireAuth, requireUsername } from '../auth/requireAuth.js'
import { ApiError, forbidden, invalid } from '../lib/errors.js'
import { TRANSACTION_OPTIONS } from '../lib/transactions.js'
import { recordActivity } from '../activity/record.js'
import { archived, findMembership, findOwnerMembership, isUuid } from '../projects/access.js'
import { checkLook, checkName, isFixed, loadColumns, MAX_COLUMNS, serializeColumn } from './board.js'

export const columnsRouter = Router()

const signedIn = [requireAuth, requireUsername]
const OWNER_ONLY = 'Only the project owner can change the board columns.'

const gone = () => new ApiError(404, 'NOT_FOUND', 'This column no longer exists. It may have been deleted.')

// Runs one change to a project's columns. The project row is locked, so column changes, task
// moves and imports in one project wait for each other: a column cannot be deleted while a
// task is being moved into it. Answers the columns after the change.
async function changeColumns(projectId, work) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "projects" WHERE "id" = ${projectId}::uuid FOR UPDATE`
    const project = await tx.project.findUnique({ where: { id: projectId }, select: { archivedAt: true, backlogName: true } })
    if (project.archivedAt) throw archived()
    const columns = await loadColumns(tx, projectId)
    await work(tx, { columns, backlogName: project.backlogName })
    return tx.boardColumn.findMany({ where: { projectId }, orderBy: { position: 'asc' } })
  }, TRANSACTION_OPTIONS)
}

// Gives the columns the positions 1, 2, 3, ... in the order given.
async function renumber(tx, columns) {
  for (const [index, column] of columns.entries()) {
    if (column.position !== index + 1) await tx.boardColumn.update({ where: { id: column.id }, data: { position: index + 1 } })
  }
}

// A column can be reached only by members of its project. A column that does not exist and one
// in another project get the same answer, so IDs cannot be probed (NFR-11). Only the owner
// gets past this check.
async function findOwnColumn(columnId, userId) {
  const column = isUuid(columnId) ? await prisma.boardColumn.findUnique({ where: { id: columnId } }) : null
  const membership = column
    ? await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: column.projectId, userId } },
        include: { project: { select: { archivedAt: true } } },
      })
    : null
  if (!membership || membership.archiveRemovedAt) throw gone()
  if (membership.project.archivedAt) throw archived()
  if (membership.role !== 'OWNER') throw forbidden(OWNER_ONLY)
  return column
}

// Every member sees the same columns.
columnsRouter.get('/projects/:projectId/columns', signedIn, async (req, res) => {
  const { projectId } = await findMembership(req.params.projectId, req.user.id)
  const columns = await loadColumns(prisma, projectId)
  res.json(columns.map(serializeColumn))
})

// Adds a column after the one given, or just before Done when none is given. A new column
// takes an icon and colour not yet used on the board unless the owner chose them.
columnsRouter.post('/projects/:projectId/columns', signedIn, async (req, res) => {
  const { projectId } = await findOwnerMembership(req.params.projectId, req.user.id, OWNER_ONLY)
  const body = req.body ?? {}

  const columns = await changeColumns(projectId, async (tx, { columns, backlogName }) => {
    if (columns.length >= MAX_COLUMNS) {
      throw new ApiError(409, 'COLUMN_LIMIT', `This board has ${MAX_COLUMNS} columns. Delete an empty column first, then add the new one.`)
    }
    const done = columns.find((column) => column.kind === 'DONE')
    let after = columns[columns.indexOf(done) - 1]
    if (body.afterColumnId !== undefined && body.afterColumnId !== null) {
      after = columns.find((column) => column.id === body.afterColumnId)
      if (!after) throw invalid([{ field: 'afterColumnId', message: 'This column is no longer on the board.' }])
      if (after === done) throw invalid([{ field: 'afterColumnId', message: `New columns go before ${done.name}.` }])
    }
    const name = checkName(body.name, { columns, backlogName })
    const look = checkLook(body, columns)

    await tx.boardColumn.updateMany({ where: { projectId, position: { gt: after.position } }, data: { position: { increment: 1 } } })
    await tx.boardColumn.create({ data: { projectId, name, kind: 'CUSTOM', ...look, position: after.position + 1 } })
    await recordActivity(tx, { projectId, actor: req.user, type: 'COLUMN_ADDED', details: { name } })
  })

  res.status(201).json(columns.map(serializeColumn))
})

// Renames a column, changes an added column's icon or colour, or moves a column. Columns move
// only between To Do and Done (position 2 to one before last), and To Do and Done stay put.
columnsRouter.patch('/columns/:columnId', signedIn, async (req, res) => {
  const found = await findOwnColumn(req.params.columnId, req.user.id)
  const body = req.body && typeof req.body === 'object' ? req.body : {}
  if (!['name', 'icon', 'colour', 'position'].some((key) => key in body)) {
    throw invalid([{ field: 'name', message: 'Send a name, icon, colour or position to change.' }])
  }

  const columns = await changeColumns(found.projectId, async (tx, { columns, backlogName }) => {
    const column = columns.find((item) => item.id === found.id)
    if (!column) throw gone()
    const data = {}
    if ('name' in body) data.name = checkName(body.name, { columns, backlogName, exceptId: column.id })
    if ('icon' in body || 'colour' in body) {
      if (column.kind !== 'CUSTOM') {
        throw invalid([{ field: 'icon' in body ? 'icon' : 'colour', message: `${column.name} keeps its own icon and colour.` }])
      }
      const look = checkLook({ icon: body.icon ?? column.icon, colour: body.colour ?? column.colour }, columns)
      Object.assign(data, look)
    }

    let moveTo = null
    if ('position' in body) {
      const first = 2
      const last = columns.length - 1
      if (isFixed(column)) {
        const [todo, done] = [columns[0], columns.at(-1)]
        throw invalid([{ field: 'position', message: `${todo.name} is always first and ${done.name} always last.` }])
      }
      if (!Number.isInteger(body.position) || body.position < first || body.position > last) {
        throw invalid([{ field: 'position', message: `Choose a place between ${columns[0].name} and ${columns.at(-1).name}.` }])
      }
      if (body.position !== column.position) moveTo = body.position
    }

    const changes = []
    for (const field of ['name', 'icon', 'colour']) {
      if (field in data && data[field] !== column[field]) changes.push({ field, from: column[field], to: data[field] })
    }
    if (changes.length) {
      await tx.boardColumn.update({ where: { id: column.id }, data })
      await recordActivity(tx, { projectId: column.projectId, actor: req.user, type: 'COLUMN_UPDATED', details: { name: data.name ?? column.name, changes } })
    }
    if (moveTo) {
      const order = columns.filter((item) => item.id !== column.id)
      order.splice(moveTo - 1, 0, column)
      await renumber(tx, order)
      await recordActivity(tx, {
        projectId: column.projectId,
        actor: req.user,
        type: 'COLUMN_MOVED',
        details: { name: data.name ?? column.name, from: column.position, to: moveTo },
      })
    }
  })

  res.json(columns.map(serializeColumn))
})

// Deletes an empty column. Tasks are never moved or lost by a column change, so a column that
// still has tasks is refused with 409 COLUMN_NOT_EMPTY and the number of tasks.
columnsRouter.delete('/columns/:columnId', signedIn, async (req, res) => {
  const found = await findOwnColumn(req.params.columnId, req.user.id)

  const columns = await changeColumns(found.projectId, async (tx, { columns }) => {
    const column = columns.find((item) => item.id === found.id)
    if (!column) throw gone()
    if (isFixed(column)) throw forbidden(`${columns[0].name} and ${columns.at(-1).name} cannot be deleted.`)

    const taskCount = await tx.task.count({
      where: column.kind === 'CUSTOM' ? { columnId: column.id } : { projectId: column.projectId, status: column.kind, columnId: null },
    })
    if (taskCount) {
      const tasks = taskCount === 1 ? 'task' : 'tasks'
      throw new ApiError(
        409,
        'COLUMN_NOT_EMPTY',
        `${column.name} still has ${taskCount} ${tasks}. Move ${taskCount === 1 ? 'it' : 'them'} to another column first, then delete ${column.name}.`,
        [],
        { taskCount },
      )
    }

    await tx.boardColumn.delete({ where: { id: column.id } })
    await renumber(tx, columns.filter((item) => item.id !== column.id))
    await recordActivity(tx, { projectId: column.projectId, actor: req.user, type: 'COLUMN_DELETED', details: { name: column.name } })
  })

  res.json(columns.map(serializeColumn))
})

// US-20: board columns. The owner renames, reorders, adds and deletes the board's columns.
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { randomUUID } from 'node:crypto'
import app from '../src/app.js'
import { prisma } from '../src/db.js'
import { authHeader, createProject, createUser, hasTestDatabase, resetDatabase } from './helpers.js'

describe.skipIf(!hasTestDatabase)('US-20: board columns', () => {
  let owner, member, outsider, project

  beforeEach(async () => {
    await resetDatabase()
    owner = await createUser('owner_user')
    member = await createUser('member_user')
    outsider = await createUser('outsider')
    project = await createProject(owner, [{ user: member, taskAccess: 'EDIT_ALL' }])
  })
  afterAll(() => prisma.$disconnect())

  const getColumns = (as = owner, projectId = project.id) =>
    request(app).get(`/api/projects/${projectId}/columns`).set(authHeader(as))
  const addColumn = (body, as = owner) =>
    request(app).post(`/api/projects/${project.id}/columns`).set(authHeader(as)).send(body)
  const patchColumn = (id, body, as = owner) => request(app).patch(`/api/columns/${id}`).set(authHeader(as)).send(body)
  const deleteColumn = (id, as = owner) => request(app).delete(`/api/columns/${id}`).set(authHeader(as))
  const names = (res) => res.body.map((column) => column.name)
  const byName = (res, name) => res.body.find((column) => column.name === name)

  function createTask(title, status, extra = {}) {
    return prisma.task.create({
      data: {
        projectId: project.id,
        title,
        status,
        position: extra.position ?? 1,
        createdById: owner.id,
        assignees: { create: [{ userId: owner.id }] },
        ...extra,
      },
    })
  }

  describe('GET /api/projects/:projectId/columns', () => {
    it('starts every project with the four built-in columns', async () => {
      const res = await getColumns()
      expect(res.status).toBe(200)
      expect(res.body.map(({ name, kind, position, icon, colour }) => ({ name, kind, position, icon, colour }))).toEqual([
        { name: 'To Do', kind: 'TODO', position: 1, icon: null, colour: null },
        { name: 'In Progress', kind: 'IN_PROGRESS', position: 2, icon: null, colour: null },
        { name: 'Ready for Review', kind: 'READY_FOR_REVIEW', position: 3, icon: null, colour: null },
        { name: 'Done', kind: 'DONE', position: 4, icon: null, colour: null },
      ])
    })

    it('creates the built-in columns only once, even when read at the same moment', async () => {
      await Promise.all([getColumns(), getColumns(member), getColumns()])
      expect(await prisma.boardColumn.count({ where: { projectId: project.id } })).toBe(4)
    })

    it('shows members the same columns, and answers 404 to someone outside the project', async () => {
      await addColumn({ name: 'Testing' })
      const res = await getColumns(member)
      expect(names(res)).toEqual(['To Do', 'In Progress', 'Ready for Review', 'Testing', 'Done'])
      expect((await getColumns(outsider)).status).toBe(404)
    })
  })

  describe('POST /api/projects/:projectId/columns', () => {
    it('adds a column just before Done, with the first unused icon and colour', async () => {
      const res = await addColumn({ name: '  Testing  ' })
      expect(res.status).toBe(201)
      expect(names(res)).toEqual(['To Do', 'In Progress', 'Ready for Review', 'Testing', 'Done'])
      expect(byName(res, 'Testing')).toMatchObject({ kind: 'CUSTOM', icon: 'beaker', colour: 'blue', position: 4 })
      expect(res.body.map((column) => column.position)).toEqual([1, 2, 3, 4, 5])
    })

    it('adds a column after the chosen one, with the icon and colour the owner chose', async () => {
      const todo = byName(await getColumns(), 'To Do')
      const res = await addColumn({ name: 'Design', afterColumnId: todo.id, icon: 'pen', colour: 'violet' })
      expect(names(res)).toEqual(['To Do', 'Design', 'In Progress', 'Ready for Review', 'Done'])
      expect(byName(res, 'Design')).toMatchObject({ icon: 'pen', colour: 'violet' })
    })

    it('records the new column in the project log', async () => {
      await addColumn({ name: 'Testing' })
      const event = await prisma.activityEvent.findFirst({ where: { projectId: project.id, type: 'COLUMN_ADDED' } })
      expect(event).toMatchObject({ actorId: owner.id, details: { name: 'Testing' } })
      const log = await request(app).get(`/api/projects/${project.id}/activity?kind=project`).set(authHeader(member))
      expect(log.body.events.map((item) => item.type)).toContain('COLUMN_ADDED')
    })

    it('refuses a sixth column with 409 COLUMN_LIMIT', async () => {
      expect((await addColumn({ name: 'Testing' })).status).toBe(201)
      const res = await addColumn({ name: 'Design' })
      expect(res.status).toBe(409)
      expect(res.body.error.code).toBe('COLUMN_LIMIT')
      expect(res.body.error.message).toBe('This board has 5 columns. Delete an empty column first, then add the new one.')
    })

    it('checks the name: not empty, at most 20 characters, and not taken by a column or Backlog', async () => {
      for (const [name, message] of [
        ['   ', 'Enter a name.'],
        ['x'.repeat(21), 'Use 20 characters or fewer.'],
        ['done', 'A column already has this name.'],
        ['BACKLOG', 'A column already has this name.'],
      ]) {
        const res = await addColumn({ name })
        expect(res.status).toBe(422)
        expect(res.body.error.fieldErrors).toEqual([{ field: 'name', message }])
      }
    })

    it('refuses an icon or colour that is not in the lists, and a place after Done', async () => {
      const bad = await addColumn({ name: 'Testing', icon: 'skull', colour: 'black' })
      expect(bad.status).toBe(422)
      expect(bad.body.error.fieldErrors.map((error) => error.field)).toEqual(['icon', 'colour'])

      const done = byName(await getColumns(), 'Done')
      const afterDone = await addColumn({ name: 'Testing', afterColumnId: done.id })
      expect(afterDone.body.error.fieldErrors).toEqual([{ field: 'afterColumnId', message: 'New columns go before Done.' }])
    })

    it('lets only the owner add columns', async () => {
      const res = await addColumn({ name: 'Testing' }, member)
      expect(res.status).toBe(403)
      expect(res.body.error.code).toBe('FORBIDDEN')
      expect((await addColumn({ name: 'Testing' }, outsider)).status).toBe(404)
    })

    it('answers 410 for an archived project', async () => {
      await prisma.project.update({ where: { id: project.id }, data: { archivedAt: new Date() } })
      expect((await addColumn({ name: 'Testing' })).status).toBe(410)
    })
  })

  describe('PATCH /api/columns/:columnId', () => {
    it('renames any column, including To Do and Done, and logs the change', async () => {
      const todo = byName(await getColumns(), 'To Do')
      const res = await patchColumn(todo.id, { name: 'Planned' })
      expect(res.status).toBe(200)
      expect(names(res)[0]).toBe('Planned')
      const event = await prisma.activityEvent.findFirst({ where: { type: 'COLUMN_UPDATED' } })
      expect(event.details).toEqual({ name: 'Planned', changes: [{ field: 'name', from: 'To Do', to: 'Planned' }] })
    })

    it('keeps a column’s own name, in another case, allowed', async () => {
      const review = byName(await getColumns(), 'Ready for Review')
      const res = await patchColumn(review.id, { name: 'ready for review' })
      expect(res.status).toBe(200)
      expect(names(res)[2]).toBe('ready for review')
    })

    it('changes an added column’s icon and colour, but not a built-in column’s', async () => {
      const added = byName(await addColumn({ name: 'Testing' }), 'Testing')
      const res = await patchColumn(added.id, { icon: 'bug', colour: 'rose' })
      expect(byName(res, 'Testing')).toMatchObject({ icon: 'bug', colour: 'rose' })

      const progress = byName(res, 'In Progress')
      const refused = await patchColumn(progress.id, { icon: 'bug' })
      expect(refused.status).toBe(422)
      expect(refused.body.error.fieldErrors).toEqual([{ field: 'icon', message: 'In Progress keeps its own icon and colour.' }])
    })

    it('moves a column between To Do and Done and logs it', async () => {
      const added = byName(await addColumn({ name: 'Testing' }), 'Testing')
      const res = await patchColumn(added.id, { position: 2 })
      expect(names(res)).toEqual(['To Do', 'Testing', 'In Progress', 'Ready for Review', 'Done'])
      expect(res.body.map((column) => column.position)).toEqual([1, 2, 3, 4, 5])
      const event = await prisma.activityEvent.findFirst({ where: { type: 'COLUMN_MOVED' } })
      expect(event.details).toEqual({ name: 'Testing', from: 4, to: 2 })
    })

    it('keeps To Do first and Done last', async () => {
      const columns = await getColumns()
      const progress = byName(columns, 'In Progress')
      for (const position of [1, 4, 0, 'two']) {
        const res = await patchColumn(progress.id, { position })
        expect(res.status).toBe(422)
        expect(res.body.error.fieldErrors).toEqual([{ field: 'position', message: 'Choose a place between To Do and Done.' }])
      }
      const todo = await patchColumn(byName(columns, 'To Do').id, { position: 2 })
      expect(todo.body.error.fieldErrors).toEqual([{ field: 'position', message: 'To Do is always first and Done always last.' }])
    })

    it('refuses a name another column or Backlog has, and an empty request', async () => {
      const progress = byName(await getColumns(), 'In Progress')
      expect((await patchColumn(progress.id, { name: 'Done' })).body.error.fieldErrors[0].message).toBe('A column already has this name.')
      expect((await patchColumn(progress.id, { name: 'backlog' })).status).toBe(422)
      expect((await patchColumn(progress.id, {})).status).toBe(422)
    })

    it('lets only the owner change columns, and hides other projects’ columns', async () => {
      const progress = byName(await getColumns(), 'In Progress')
      expect((await patchColumn(progress.id, { name: 'Doing' }, member)).status).toBe(403)
      expect((await patchColumn(progress.id, { name: 'Doing' }, outsider)).status).toBe(404)
      expect((await patchColumn(randomUUID(), { name: 'Doing' })).status).toBe(404)
      expect((await patchColumn('not-an-id', { name: 'Doing' })).status).toBe(404)
    })
  })

  describe('DELETE /api/columns/:columnId', () => {
    it('deletes an empty column, renumbers the rest and logs it', async () => {
      const added = byName(await addColumn({ name: 'Testing', afterColumnId: byName(await getColumns(), 'To Do').id }), 'Testing')
      const res = await deleteColumn(added.id)
      expect(res.status).toBe(200)
      expect(names(res)).toEqual(['To Do', 'In Progress', 'Ready for Review', 'Done'])
      expect(res.body.map((column) => column.position)).toEqual([1, 2, 3, 4])
      const event = await prisma.activityEvent.findFirst({ where: { type: 'COLUMN_DELETED' } })
      expect(event.details).toEqual({ name: 'Testing' })
    })

    it('refuses a column that still has tasks with 409 COLUMN_NOT_EMPTY', async () => {
      const added = byName(await addColumn({ name: 'Testing' }), 'Testing')
      await createTask('Write tests', 'IN_PROGRESS', { columnId: added.id })
      await createTask('Check tests', 'IN_PROGRESS', { columnId: added.id, position: 2 })
      const res = await deleteColumn(added.id)
      expect(res.status).toBe(409)
      expect(res.body.error).toMatchObject({
        code: 'COLUMN_NOT_EMPTY',
        taskCount: 2,
        message: 'Testing still has 2 tasks. Move them to another column first, then delete Testing.',
      })
      expect(await prisma.task.count({ where: { columnId: added.id } })).toBe(2)
    })

    it('counts a built-in column’s own tasks, not those in added columns', async () => {
      const added = byName(await addColumn({ name: 'Testing' }), 'Testing')
      await createTask('In Testing', 'IN_PROGRESS', { columnId: added.id })
      const progress = byName(await getColumns(), 'In Progress')
      expect((await deleteColumn(progress.id)).status).toBe(200)

      const review = byName(await getColumns(), 'Ready for Review')
      await createTask('Waiting for review', 'READY_FOR_REVIEW')
      const res = await deleteColumn(review.id)
      expect(res.body.error.message).toBe('Ready for Review still has 1 task. Move it to another column first, then delete Ready for Review.')
    })

    it('never deletes To Do or Done', async () => {
      const columns = await getColumns()
      for (const name of ['To Do', 'Done']) {
        const res = await deleteColumn(byName(columns, name).id)
        expect(res.status).toBe(403)
        expect(res.body.error.message).toBe('To Do and Done cannot be deleted.')
      }
    })

    it('lets only the owner delete columns', async () => {
      const added = byName(await addColumn({ name: 'Testing' }), 'Testing')
      expect((await deleteColumn(added.id, member)).status).toBe(403)
      expect((await deleteColumn(added.id, outsider)).status).toBe(404)
    })

    it('deletes the columns with the project', async () => {
      await addColumn({ name: 'Testing' })
      await prisma.project.delete({ where: { id: project.id } })
      expect(await prisma.boardColumn.count()).toBe(0)
    })
  })

  describe('tasks in columns', () => {
    const move = (taskId, body, as = owner) => request(app).post(`/api/tasks/${taskId}/move`).set(authHeader(as)).send(body)

    it('moves a task into an added column as In Progress, and back out', async () => {
      const added = byName(await addColumn({ name: 'Testing' }), 'Testing')
      const task = await createTask('Write tests', 'TODO')

      const res = await move(task.id, { columnId: added.id, position: 1 })
      expect(res.status).toBe(200)
      expect(res.body.find((item) => item.id === task.id)).toMatchObject({ status: 'IN_PROGRESS', columnId: added.id, position: 1 })

      const back = await move(task.id, { status: 'DONE' })
      expect(back.body.find((item) => item.id === task.id)).toMatchObject({ status: 'DONE', columnId: null })
    })

    it('accepts a built-in column’s ID as the target too', async () => {
      const done = byName(await getColumns(), 'Done')
      const task = await createTask('Write tests', 'TODO')
      const res = await move(task.id, { columnId: done.id })
      expect(res.body.find((item) => item.id === task.id)).toMatchObject({ status: 'DONE', columnId: null })
    })

    it('keeps positions separate for In Progress and an added column', async () => {
      const added = byName(await addColumn({ name: 'Testing' }), 'Testing')
      const doing = await createTask('Doing', 'IN_PROGRESS')
      const first = await createTask('First', 'TODO')
      const second = await createTask('Second', 'TODO', { position: 2 })

      await move(first.id, { columnId: added.id })
      const res = await move(second.id, { columnId: added.id, position: 1 })
      const positions = Object.fromEntries(res.body.map((item) => [item.title, [item.columnId, item.position]]))
      expect(positions).toEqual({ Doing: [null, 1], Second: [added.id, 1], First: [added.id, 2] })
      expect(doing.position).toBe(1)
    })

    it('logs a move between columns with both column names', async () => {
      const added = byName(await addColumn({ name: 'Testing' }), 'Testing')
      const task = await createTask('Write tests', 'IN_PROGRESS')
      await move(task.id, { columnId: added.id })
      const event = await prisma.activityEvent.findFirst({ where: { type: 'TASK_MOVED' } })
      expect(event.details).toEqual({ from: 'IN_PROGRESS', to: 'IN_PROGRESS', fromColumn: 'In Progress', toColumn: 'Testing' })
    })

    it('clears the Blocked flag in an added column, and does not allow setting it there', async () => {
      const added = byName(await addColumn({ name: 'Testing' }), 'Testing')
      const task = await createTask('Blocked work', 'IN_PROGRESS', { isBlocked: true, blockedReason: 'Waiting' })
      const res = await move(task.id, { columnId: added.id })
      expect(res.body.find((item) => item.id === task.id)).toMatchObject({ isBlocked: false, blockedReason: null })

      const flag = await request(app).patch(`/api/tasks/${task.id}`).set(authHeader(owner)).send({ isBlocked: true })
      expect(flag.status).toBe(422)
    })

    it('refuses a column that is no longer on the board', async () => {
      const task = await createTask('Write tests', 'TODO')
      const review = byName(await getColumns(), 'Ready for Review')
      await deleteColumn(review.id)

      const byStatus = await move(task.id, { status: 'READY_FOR_REVIEW' })
      expect(byStatus.status).toBe(422)
      expect(byStatus.body.error.fieldErrors).toEqual([{ field: 'status', message: 'This board has no Ready for Review column.' }])
      const byId = await move(task.id, { columnId: review.id })
      expect(byId.body.error.fieldErrors).toEqual([{ field: 'columnId', message: 'This column is no longer on the board.' }])
    })

    it('renumbers an added column when one of its tasks is deleted', async () => {
      const added = byName(await addColumn({ name: 'Testing' }), 'Testing')
      const first = await createTask('First', 'IN_PROGRESS', { columnId: added.id })
      const second = await createTask('Second', 'IN_PROGRESS', { columnId: added.id, position: 2 })
      await request(app).delete(`/api/tasks/${first.id}`).set(authHeader(owner))
      expect((await prisma.task.findUnique({ where: { id: second.id } })).position).toBe(1)
    })
  })

  describe('Backlog name (PATCH /api/projects/:projectId)', () => {
    const rename = (backlogName, as = owner) =>
      request(app).patch(`/api/projects/${project.id}`).set(authHeader(as)).send({ backlogName })

    it('renames Backlog, shows it on the project and logs it', async () => {
      const res = await rename('  Ideas ')
      expect(res.status).toBe(200)
      expect(res.body.backlogName).toBe('Ideas')
      const event = await prisma.activityEvent.findFirst({ where: { type: 'PROJECT_UPDATED' } })
      expect(event.details).toEqual({ changes: [{ field: 'backlogName', from: 'Backlog', to: 'Ideas' }] })
    })

    it('starts as Backlog and refuses a column’s name or an empty name', async () => {
      expect((await request(app).get(`/api/projects/${project.id}`).set(authHeader(member))).body.backlogName).toBe('Backlog')
      expect((await rename('in progress')).body.error.fieldErrors).toEqual([{ field: 'backlogName', message: 'A column already has this name.' }])
      expect((await rename('')).body.error.fieldErrors).toEqual([{ field: 'backlogName', message: 'Enter a name.' }])
    })

    it('lets only the owner rename Backlog', async () => {
      expect((await rename('Ideas', member)).status).toBe(403)
    })
  })
})

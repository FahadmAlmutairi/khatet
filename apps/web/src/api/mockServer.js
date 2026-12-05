// In-memory stand-in for the Express API so the Sprint 1 screens can be built and
// reviewed before the backend routes exist. It applies the same permission rules as
// docs/api-contract.md so the screens show the right states, but the real checks
// belong to the backend. Data resets when the page reloads.
import { formatDueDate, laneFields, laneOf } from '../lib/domain.js'
import { isDemoSession, shiftSampleDates } from './demoSession.js'
import { ApiError } from './errors.js'
import { createSampleData, SAMPLE_USER_ID } from './sampleData.js'
import { checkMapping, parseCsv, readRow, readTable, suggestMapping } from './sampleImport.js'

const SESSION_KEY = 'khatet.sampleSession'
const STATUS_ORDER = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'READY_FOR_REVIEW', 'DONE']
const PRIORITY_VALUES = ['LOW', 'MEDIUM', 'HIGH']
const ACCESS_VALUES = ['VIEW_ONLY', 'EDIT_ASSIGNED', 'EDIT_ALL']

// The live demo (demoSession.js) uses the same data with its dates moved to around today.
let db = isDemoSession() ? shiftSampleDates(createSampleData()) : createSampleData()
let currentUserId = readSession()
let pendingEmail = null
let delayMs = 250
let idCounter = 0

const USERNAME_CHANGE_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000

export function resetMockServer({ signedInAs = null, delay = 0 } = {}) {
  db = createSampleData()
  currentUserId = signedInAs
  pendingEmail = null
  delayMs = delay
  writeSession(signedInAs)
}

// The live demo starts from fresh sample data, signed in as the owner of the Khatet project.
export function startDemoServer() {
  db = shiftSampleDates(createSampleData())
  currentUserId = SAMPLE_USER_ID
  pendingEmail = null
  writeSession(SAMPLE_USER_ID)
}

// Lets tests and reviewers make the next call to `name` fail once.
const failures = new Map()
export function failNextCall(name, error) {
  failures.set(name, error)
}

function readSession() {
  try {
    return globalThis.sessionStorage?.getItem(SESSION_KEY) ?? null
  } catch {
    return null
  }
}

function writeSession(userId) {
  try {
    if (userId) globalThis.sessionStorage?.setItem(SESSION_KEY, userId)
    else globalThis.sessionStorage?.removeItem(SESSION_KEY)
  } catch {
    // Storage can be unavailable (private mode); the session then lasts until reload.
  }
}

function respond(name, work) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      const failure = failures.get(name)
      if (failure) {
        failures.delete(name)
        reject(failure)
        return
      }
      try {
        resolve(structuredClone(work()))
      } catch (error) {
        reject(error)
      }
    }, delayMs)
  })
}

function newId(prefix) {
  idCounter += 1
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`
}

function now() {
  return new Date().toISOString()
}

function invalid(fieldErrors, message = 'Check the highlighted fields.') {
  return new ApiError({ code: 'VALIDATION_FAILED', status: 422, message, fieldErrors })
}

function forbidden(message) {
  return new ApiError({ code: 'FORBIDDEN', status: 403, message })
}

function notFound(message) {
  return new ApiError({ code: 'NOT_FOUND', status: 404, message })
}

function requireUser() {
  const user = db.users.find((item) => item.id === currentUserId)
  if (!user) {
    throw new ApiError({ code: 'UNAUTHENTICATED', status: 401, message: 'Your session has ended. Sign in again.' })
  }
  return user
}

// A user can open only the projects they belong to (NFR-11).
// An archived project answers 410 PROJECT_ARCHIVED except for its log ({ allowArchived: true }).
function requireMembership(projectId, { allowArchived = false } = {}) {
  const user = requireUser()
  const membership = db.members.find((item) => item.projectId === projectId && item.userId === user.id)
  if (!membership || membership.archiveRemovedAt) throw notFound('This project does not exist or you are not a member of it.')
  if (db.projects.find((p) => p.id === projectId)?.archivedAt && !allowArchived) throw archivedError()
  return membership
}

function archivedError() {
  return new ApiError({
    code: 'PROJECT_ARCHIVED',
    status: 410,
    message: 'This project is archived. Its project log is in Settings, under Archived projects.',
  })
}

function usernameOf(userId) {
  return db.users.find((user) => user.id === userId)?.username ?? 'unknown'
}

// The project log: one entry per change, kept after the task is deleted or the member leaves.
function logActivity(projectId, type, { task = null, details = {} } = {}) {
  db.activity.push({
    id: newId('a'),
    projectId,
    actorId: currentUserId,
    actorUsername: usernameOf(currentUserId),
    type,
    taskId: task?.id ?? null,
    taskTitle: task?.title ?? null,
    details,
    createdAt: now(),
  })
}

function canEditAll(membership) {
  return membership.role === 'OWNER' || membership.taskAccess === 'EDIT_ALL'
}

function taskPermissions(task, membership) {
  const assigned = task.assigneeIds.includes(membership.userId)
  const canEdit = canEditAll(membership) || (membership.taskAccess === 'EDIT_ASSIGNED' && assigned)
  return { canEdit, canMove: canEdit, canDelete: canEditAll(membership) }
}

function withPermissions(task, membership) {
  return { ...task, permissions: taskPermissions(task, membership) }
}

function projectTasks(projectId) {
  return db.tasks
    .filter((task) => task.projectId === projectId)
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.position - b.position)
}

// The tasks in one board lane: a status, or an added column's ID (US-20).
function columnTasks(projectId, lane, exceptId) {
  return projectTasks(projectId).filter((task) => laneOf(task) === lane && task.id !== exceptId)
}

function renumber(tasks) {
  tasks.forEach((task, index) => {
    task.position = index + 1
  })
}

function notifyAssignees(task, userIds) {
  for (const userId of userIds) {
    if (userId === currentUserId) continue
    db.notifications.push({
      id: newId('n'),
      userId,
      type: 'TASK_ASSIGNED',
      taskId: task.id,
      projectId: task.projectId,
      actorId: currentUserId,
      read: false,
      createdAt: now(),
    })
  }
}

function validateTaskFields(input, projectId, { partial }) {
  const errors = []
  const clean = {}

  if (!partial || 'title' in input) {
    const title = (input.title ?? '').trim()
    if (!title) errors.push({ field: 'title', message: 'Enter a task title.' })
    else if (title.length > 200) errors.push({ field: 'title', message: 'Keep the title under 200 characters.' })
    clean.title = title
  }
  if (!partial || 'assigneeIds' in input) {
    const ids = [...new Set(input.assigneeIds ?? [])]
    const memberIds = db.members.filter((item) => item.projectId === projectId).map((item) => item.userId)
    if (ids.length === 0) errors.push({ field: 'assigneeIds', message: 'Choose at least one assignee.' })
    else if (ids.some((id) => !memberIds.includes(id))) {
      errors.push({ field: 'assigneeIds', message: 'Assignees must be members of this project.' })
    }
    clean.assigneeIds = ids
  }
  if ('description' in input) clean.description = (input.description ?? '').trim()
  if ('priority' in input) {
    const priority = input.priority || null
    if (priority && !PRIORITY_VALUES.includes(priority)) errors.push({ field: 'priority', message: 'Choose a priority.' })
    clean.priority = priority
  }
  if ('dueDate' in input) {
    const dueDate = input.dueDate || null
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) errors.push({ field: 'dueDate', message: 'Enter a valid date.' })
    clean.dueDate = dueDate
  }
  // US-20: a task links to at most one phase of its own project; null clears the link.
  if ('phaseId' in input) {
    const phaseId = input.phaseId || null
    if (phaseId && !db.phases.some((phase) => phase.id === phaseId && phase.projectId === projectId)) {
      errors.push({ field: 'phaseId', message: 'Choose a phase of this project.' })
    }
    clean.phaseId = phaseId
  }

  if (errors.length) throw invalid(errors)
  return clean
}

// ---------- Authentication (US-01, US-02) ----------

export function requestCode(email) {
  return respond('requestCode', () => {
    const value = (email ?? '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      throw invalid([{ field: 'email', message: 'Enter an email address, for example name@example.com.' }])
    }
    pendingEmail = value
    return { email: value }
  })
}

// Sample codes: 000000 is wrong and 111111 has expired; any other 6 digits work.
export function verifyCode(code) {
  return respond('verifyCode', () => {
    if (!pendingEmail) {
      throw new ApiError({ code: 'CODE_NOT_REQUESTED', message: 'Request a code first.' })
    }
    if (!/^\d{6}$/.test(code ?? '')) throw invalid([{ field: 'code', message: 'Enter the 6-digit code.' }])
    if (code === '000000') {
      throw invalid([{ field: 'code', message: 'That code is not right. Check the email and try again.' }])
    }
    if (code === '111111') {
      throw invalid([{ field: 'code', message: 'This code has expired. Request a new code.' }])
    }
    let user = db.users.find((item) => item.email === pendingEmail)
    if (!user) {
      user = { id: newId('u'), email: pendingEmail, username: null }
      db.users.push(user)
    }
    currentUserId = user.id
    pendingEmail = null
    writeSession(user.id)
    return user
  })
}

export function getMe() {
  return respond('getMe', () => db.users.find((user) => user.id === currentUserId) ?? null)
}

export function setUsername(username) {
  return respond('setUsername', () => {
    const user = requireUser()
    const value = (username ?? '').trim().replace(/^@/, '').toLowerCase()
    if (!/^[a-z0-9_]{3,20}$/.test(value)) {
      throw invalid([{ field: 'username', message: 'Use 3 to 20 letters, numbers or underscores.' }])
    }
    // A username can change once every 30 days (US-03); choosing the first one starts the clock too (SEC-03).
    if (user.username && user.usernameChangeableAt && Date.now() < new Date(user.usernameChangeableAt).getTime()) {
      throw invalid([{ field: 'username', message: 'You can change your username once every 30 days.' }])
    }
    if (db.users.some((item) => item.username === value && item.id !== user.id)) {
      throw invalid([{ field: 'username', message: `${value} is taken. Try another username.` }])
    }
    user.usernameChangeableAt = new Date(Date.now() + USERNAME_CHANGE_INTERVAL_MS).toISOString()
    user.username = value
    return user
  })
}

// Real sign-in (realAuth.js) shares its user with the sample data, so the screens
// that still run on sample data (projects, tasks, members) work for that user.
export function adoptUser(user) {
  if (!user) {
    currentUserId = null
    writeSession(null)
    return
  }
  const existing = db.users.find((item) => item.id === user.id)
  if (existing) Object.assign(existing, user)
  else db.users.push({ id: user.id, email: user.email, username: user.username })
  currentUserId = user.id
  writeSession(user.id)
}

export function signOut() {
  return respond('signOut', () => {
    currentUserId = null
    writeSession(null)
    return null
  })
}

// ---------- Projects (US-04, US-05, US-06) ----------

function serializeProject(project, membership) {
  return {
    ...project,
    backlogName: project.backlogName ?? 'Backlog',
    role: membership.role,
    taskAccess: membership.taskAccess,
    permissions: {
      canCreateTask: canEditAll(membership),
      canManageMembers: membership.role === 'OWNER',
    },
  }
}

export function getProjects() {
  return respond('getProjects', () => {
    const user = requireUser()
    return db.members
      .filter((item) => item.userId === user.id && !db.projects.find((p) => p.id === item.projectId)?.archivedAt)
      .map((membership) => serializeProject(db.projects.find((p) => p.id === membership.projectId), membership))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  })
}

export function createProject({ name, description }) {
  return respond('createProject', () => {
    const user = requireUser()
    const cleanName = (name ?? '').trim()
    if (!cleanName) throw invalid([{ field: 'name', message: 'Enter a project name.' }])
    const project = { id: newId('p'), name: cleanName, description: (description ?? '').trim(), createdAt: now() }
    const membership = { projectId: project.id, userId: user.id, role: 'OWNER', taskAccess: 'EDIT_ALL' }
    db.projects.push(project)
    db.members.push(membership)
    logActivity(project.id, 'PROJECT_CREATED', { details: { name: cleanName } })
    return serializeProject(project, membership)
  })
}

export function getProject(projectId) {
  return respond('getProject', () => {
    const membership = requireMembership(projectId)
    return serializeProject(
      db.projects.find((p) => p.id === projectId),
      membership,
    )
  })
}

export function updateProject(projectId, patch) {
  return respond('updateProject', () => {
    const membership = requireMembership(projectId)
    if (membership.role !== 'OWNER') {
      throw forbidden('Only the project owner can update project settings.')
    }

    const errors = []
    const updates = {}
    if ('name' in patch) {
      if (typeof patch.name !== 'string' || !patch.name.trim()) {
        errors.push({ field: 'name', message: 'Enter a project name.' })
      } else if (patch.name.trim().length > 200) {
        errors.push({ field: 'name', message: 'Keep the project name under 200 characters.' })
      } else {
        updates.name = patch.name.trim()
      }
    }
    if ('description' in patch) {
      if (typeof patch.description !== 'string') {
        errors.push({ field: 'description', message: 'Enter a project description.' })
      } else {
        updates.description = patch.description.trim()
      }
    }
    if (errors.length) throw invalid(errors)

    const project = db.projects.find((item) => item.id === projectId)
    // US-20: Backlog's name follows the column name rules.
    if ('backlogName' in patch) {
      updates.backlogName = checkColumnName(patch.backlogName, projectColumns(projectId), '', 'BACKLOG', 'backlogName')
    }
    const changes = []
    if (updates.name !== undefined && updates.name !== project.name) changes.push({ field: 'name', from: project.name, to: updates.name })
    const backlogBefore = project.backlogName ?? 'Backlog'
    if (updates.backlogName !== undefined && updates.backlogName !== backlogBefore) {
      changes.push({ field: 'backlogName', from: backlogBefore, to: updates.backlogName })
    }
    if (updates.description !== undefined && updates.description !== project.description) changes.push({ field: 'description' })
    Object.assign(project, updates, { updatedAt: now() })
    if (changes.length) logActivity(projectId, 'PROJECT_UPDATED', { details: { changes } })
    return serializeProject(project, membership)
  })
}

// ---------- Archived projects ----------

const TASK_STATUSES = ['BACKLOG', 'TODO', 'IN_PROGRESS', 'READY_FOR_REVIEW', 'DONE']

function serializeArchived(project, membership) {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    createdAt: project.createdAt,
    archivedAt: project.archivedAt,
    archivedByUsername: usernameOf(project.archivedById),
    role: membership.role,
    summary: project.archiveSummary,
  }
}

export function archiveProject(projectId) {
  return respond('archiveProject', () => {
    const membership = requireMembership(projectId)
    if (membership.role !== 'OWNER') throw forbidden('Only the project owner can archive the project.')
    const project = db.projects.find((item) => item.id === projectId)
    const byStatus = Object.fromEntries(TASK_STATUSES.map((status) => [status, 0]))
    const tasks = db.tasks.filter((task) => task.projectId === projectId)
    for (const task of tasks) byStatus[task.status] += 1
    logActivity(projectId, 'PROJECT_ARCHIVED', { details: { name: project.name } })
    Object.assign(project, {
      archivedAt: now(),
      archivedById: membership.userId,
      archiveSummary: {
        name: project.name,
        description: project.description,
        createdAt: project.createdAt,
        members: db.members
          .filter((item) => item.projectId === projectId)
          .map((item) => ({ userId: item.userId, username: usernameOf(item.userId), role: item.role })),
        tasks: { total: tasks.length, byStatus },
      },
    })
    db.invitations = db.invitations.filter((item) => !(item.projectId === projectId && item.status === 'PENDING'))
    db.notifications = db.notifications.filter((item) => item.projectId !== projectId)
    return serializeArchived(project, membership)
  })
}

// US-27: the owner deletes the project and everything in it, for every member.
export function deleteProject(projectId) {
  return respond('deleteProject', () => {
    const membership = requireMembership(projectId)
    if (membership.role !== 'OWNER') throw forbidden('Only the project owner can delete the project.')
    db.projects = db.projects.filter((item) => item.id !== projectId)
    for (const key of ['members', 'invitations', 'tasks', 'activity', 'messages', 'reports', 'notifications']) {
      db[key] = db[key].filter((item) => item.projectId !== projectId)
    }
    return null
  })
}

function requireArchived(projectId) {
  const user = requireUser()
  const membership = db.members.find((item) => item.projectId === projectId && item.userId === user.id)
  const project = db.projects.find((item) => item.id === projectId)
  if (!membership || membership.archiveRemovedAt || !project?.archivedAt) {
    throw notFound('This archived project does not exist or you deleted it.')
  }
  return { membership, project }
}

export function getArchivedProjects() {
  return respond('getArchivedProjects', () => {
    const user = requireUser()
    return db.members
      .filter((item) => item.userId === user.id && !item.archiveRemovedAt)
      .map((membership) => [db.projects.find((p) => p.id === membership.projectId), membership])
      .filter(([project]) => project?.archivedAt)
      .map(([project, membership]) => serializeArchived(project, membership))
      .sort((a, b) => b.archivedAt.localeCompare(a.archivedAt))
  })
}

export function getArchivedProject(projectId) {
  return respond('getArchivedProject', () => {
    const { project, membership } = requireArchived(projectId)
    return serializeArchived(project, membership)
  })
}

export function deleteArchivedProject(projectId) {
  return respond('deleteArchivedProject', () => {
    const { membership } = requireArchived(projectId)
    membership.archiveRemovedAt = now()
    const keeping = db.members.some((item) => item.projectId === projectId && !item.archiveRemovedAt)
    if (!keeping) {
      db.projects = db.projects.filter((item) => item.id !== projectId)
      db.members = db.members.filter((item) => item.projectId !== projectId)
      db.activity = db.activity.filter((item) => item.projectId !== projectId)
      db.tasks = db.tasks.filter((item) => item.projectId !== projectId)
    }
    return null
  })
}

export function restoreProject(projectId) {
  return respond('restoreProject', () => {
    const { project, membership } = requireArchived(projectId)
    if (membership.role !== 'OWNER') throw forbidden('Only the project owner can restore the project.')
    for (const item of db.members) if (item.projectId === projectId) delete item.archiveRemovedAt
    logActivity(projectId, 'PROJECT_RESTORED', { details: { name: project.name } })
    Object.assign(project, { archivedAt: null, archivedById: null, archiveSummary: null })
    return { id: project.id, name: project.name }
  })
}

// ---------- Members and invitations (US-07, US-08, US-09, US-10) ----------

export function getMembers(projectId) {
  return respond('getMembers', () => {
    const membership = requireMembership(projectId)
    const members = db.members
      .filter((item) => item.projectId === projectId)
      .map((item) => ({ ...item, username: usernameOf(item.userId) }))
      .sort((a, b) => (a.role === 'OWNER' ? -1 : b.role === 'OWNER' ? 1 : a.username.localeCompare(b.username)))
    const invitations =
      membership.role === 'OWNER'
        ? db.invitations
            .filter((item) => item.projectId === projectId && item.status === 'PENDING')
            .map((item) => ({ id: item.id, username: usernameOf(item.invitedUserId), createdAt: item.createdAt }))
        : []
    return { members, invitations }
  })
}

export function updateMemberAccess(projectId, userId, taskAccess) {
  return respond('updateMemberAccess', () => {
    const membership = requireMembership(projectId)
    if (membership.role !== 'OWNER') throw forbidden('Only the project owner can change task access.')
    if (!ACCESS_VALUES.includes(taskAccess)) throw invalid([{ field: 'taskAccess', message: 'Choose an access level.' }])
    const target = db.members.find((item) => item.projectId === projectId && item.userId === userId)
    if (!target || target.role === 'OWNER') throw notFound('This member is no longer in the project.')
    if (target.taskAccess !== taskAccess) {
      logActivity(projectId, 'MEMBER_ACCESS_CHANGED', {
        details: { userId, username: usernameOf(userId), from: target.taskAccess, to: taskAccess },
      })
    }
    target.taskAccess = taskAccess
    return { ...target, username: usernameOf(userId) }
  })
}

export function removeMember(projectId, userId) {
  return respond('removeMember', () => {
    const membership = requireMembership(projectId)
    if (membership.role !== 'OWNER') throw forbidden('Only the project owner can remove members.')
    const target = db.members.find((item) => item.projectId === projectId && item.userId === userId)
    if (!target || target.role === 'OWNER') throw notFound('This member is no longer in the project.')
    db.members = db.members.filter((item) => item !== target)
    logActivity(projectId, 'MEMBER_REMOVED', { details: { userId, username: usernameOf(userId) } })
    return { projectId, userId }
  })
}

export function leaveProject(projectId) {
  return respond('leaveProject', () => {
    const membership = requireMembership(projectId)
    if (membership.role === 'OWNER') throw forbidden('The project owner cannot leave their own project.')
    db.members = db.members.filter((item) => item !== membership)
    logActivity(projectId, 'MEMBER_LEFT')
    return { projectId, userId: membership.userId }
  })
}

export function cancelInvitation(projectId, invitationId) {
  return respond('cancelInvitation', () => {
    const membership = requireMembership(projectId)
    if (membership.role !== 'OWNER') throw forbidden('Only the project owner can cancel invitations.')
    const index = db.invitations.findIndex((item) => item.id === invitationId && item.projectId === projectId && item.status === 'PENDING')
    if (index < 0) throw notFound('This invitation is no longer pending.')
    const [cancelled] = db.invitations.splice(index, 1)
    logActivity(projectId, 'INVITATION_CANCELLED', {
      details: { userId: cancelled.invitedUserId, username: usernameOf(cancelled.invitedUserId) },
    })
    db.notifications = db.notifications.filter((item) => item.invitationId !== invitationId)
    return null
  })
}

export function inviteMember(projectId, username) {
  return respond('inviteMember', () => {
    const membership = requireMembership(projectId)
    if (membership.role !== 'OWNER') throw forbidden('Only the project owner can invite members.')
    const value = (username ?? '').trim().replace(/^@/, '').toLowerCase()
    if (!value) throw invalid([{ field: 'username', message: 'Enter a username.' }])
    // SEC-02: the same answer for every refused case, as on the API.
    const cannotInvite = () =>
      invalid([
        {
          field: 'username',
          message: `${value} cannot be invited. Check the spelling. Members and people already invited are not invited again.`,
        },
      ])
    const user = db.users.find((item) => item.username === value)
    if (!user) throw cannotInvite()
    if (db.members.some((item) => item.projectId === projectId && item.userId === user.id)) throw cannotInvite()
    if (db.invitations.some((item) => item.projectId === projectId && item.invitedUserId === user.id && item.status === 'PENDING')) {
      throw cannotInvite()
    }
    const invitation = {
      id: newId('inv'),
      projectId,
      invitedUserId: user.id,
      invitedById: currentUserId,
      status: 'PENDING',
      createdAt: now(),
    }
    db.invitations.push(invitation)
    db.notifications.push({
      id: newId('n'),
      userId: user.id,
      type: 'INVITATION',
      invitationId: invitation.id,
      projectId,
      actorId: currentUserId,
      read: false,
      createdAt: invitation.createdAt,
    })
    logActivity(projectId, 'MEMBER_INVITED', { details: { userId: user.id, username: value } })
    return { id: invitation.id, username: value, createdAt: invitation.createdAt }
  })
}

function respondToInvitation(name, invitationId, accept) {
  return respond(name, () => {
    const user = requireUser()
    const invitation = db.invitations.find((item) => item.id === invitationId && item.invitedUserId === user.id)
    if (!invitation || invitation.status !== 'PENDING') throw notFound('This invitation is no longer available.')
    invitation.status = accept ? 'ACCEPTED' : 'DECLINED'
    if (accept) {
      db.members.push({ projectId: invitation.projectId, userId: user.id, role: 'MEMBER', taskAccess: 'EDIT_ASSIGNED' })
    }
    for (const notification of db.notifications) {
      if (notification.invitationId === invitationId) notification.read = true
    }
    logActivity(invitation.projectId, accept ? 'MEMBER_JOINED' : 'INVITATION_DECLINED')
    return { id: invitation.id, status: invitation.status, projectId: invitation.projectId }
  })
}

export function acceptInvitation(invitationId) {
  return respondToInvitation('acceptInvitation', invitationId, true)
}

export function declineInvitation(invitationId) {
  return respondToInvitation('declineInvitation', invitationId, false)
}

// ---------- Tasks (US-13 to US-18, US-21) ----------

export function getTasks(projectId) {
  return respond('getTasks', () => {
    const membership = requireMembership(projectId)
    return projectTasks(projectId).map((task) => withPermissions(task, membership))
  })
}

function findTask(taskId) {
  const task = db.tasks.find((item) => item.id === taskId)
  if (!task) throw notFound('This task no longer exists. It may have been deleted.')
  return { task, membership: requireMembership(task.projectId) }
}

export function getTask(taskId) {
  return respond('getTask', () => {
    const { task, membership } = findTask(taskId)
    return withPermissions(task, membership)
  })
}

export function createTask(projectId, input) {
  return respond('createTask', () => {
    const membership = requireMembership(projectId)
    if (!canEditAll(membership)) throw forbidden('You need Edit all tasks access to create tasks.')
    const fields = validateTaskFields(input, projectId, { partial: false })
    const task = {
      id: newId('t'),
      projectId,
      description: '',
      priority: null,
      dueDate: null,
      phaseId: null,
      ...fields,
      status: 'TODO',
      position: columnTasks(projectId, 'TODO').length + 1,
      isBlocked: false,
      blockedReason: null,
      createdById: membership.userId,
      createdAt: now(),
      updatedAt: now(),
    }
    db.tasks.push(task)
    notifyAssignees(task, task.assigneeIds)
    logActivity(projectId, 'TASK_CREATED', { task, details: { status: 'TODO', assignees: task.assigneeIds.map(usernameOf) } })
    return withPermissions(task, membership)
  })
}

export function updateTask(taskId, patch) {
  return respond('updateTask', () => {
    const { task, membership } = findTask(taskId)
    if (!taskPermissions(task, membership).canEdit) throw forbidden('You do not have access to edit this task.')
    const fields = validateTaskFields(patch, task.projectId, { partial: true })
    if ('isBlocked' in patch) {
      if (patch.isBlocked && (task.status !== 'IN_PROGRESS' || task.columnId)) {
        throw invalid([{ field: 'isBlocked', message: 'Only tasks in progress can be flagged as blocked.' }])
      }
      fields.isBlocked = Boolean(patch.isBlocked)
      fields.blockedReason = patch.isBlocked ? (patch.blockedReason ?? '').trim() || null : null
    }
    const added = (fields.assigneeIds ?? []).filter((id) => !task.assigneeIds.includes(id))
    const before = { ...task }
    Object.assign(task, fields, { updatedAt: now() })
    notifyAssignees(task, added)
    const changes = describeChanges(before, task)
    if (changes.length) logActivity(task.projectId, 'TASK_UPDATED', { task, details: { changes } })
    return withPermissions(task, membership)
  })
}

// Same shape as the API's project log (apps/api/src/tasks/routes.js, describeChanges).
function describeChanges(before, after) {
  const changes = []
  for (const field of ['title', 'priority', 'dueDate', 'isBlocked']) {
    if (before[field] !== after[field]) changes.push({ field, from: before[field], to: after[field] })
  }
  if (after.isBlocked && before.blockedReason !== after.blockedReason) {
    changes.push({ field: 'blockedReason', from: before.blockedReason, to: after.blockedReason })
  }
  if (before.description !== after.description) changes.push({ field: 'description' })
  if ((before.phaseId ?? null) !== (after.phaseId ?? null)) {
    changes.push({ field: 'phase', from: phaseName(before.phaseId), to: phaseName(after.phaseId) })
  }
  const added = after.assigneeIds.filter((id) => !before.assigneeIds.includes(id))
  const removed = before.assigneeIds.filter((id) => !after.assigneeIds.includes(id))
  if (added.length || removed.length) {
    changes.push({ field: 'assignees', added: added.map(usernameOf), removed: removed.map(usernameOf) })
  }
  return changes
}

// Whole-number positions per column: the server shifts the other cards (decided 5 Oct 2026).
// US-20: { status } for Backlog and the built-in columns, or { columnId } for any column.
export function moveTask(taskId, { status, columnId, position }) {
  return respond('moveTask', () => {
    const { task, membership } = findTask(taskId)
    if (!taskPermissions(task, membership).canMove) throw forbidden('You do not have access to move this task.')
    const columns = projectColumns(task.projectId)
    let lane
    if (columnId) {
      const column = columns.find((item) => item.id === columnId)
      if (!column) throw invalid([{ field: 'columnId', message: 'This column is no longer on the board.' }])
      lane = column.kind === 'CUSTOM' ? column.id : column.kind
    } else {
      if (!STATUS_ORDER.includes(status)) throw invalid([{ field: 'status', message: 'Choose a status.' }])
      if (status !== 'BACKLOG' && !columns.some((column) => column.kind === status)) {
        throw invalid([{ field: 'status', message: `This board has no ${BUILT_IN_COLUMNS.find((item) => item.kind === status).name} column.` }])
      }
      lane = status
    }
    const from = laneOf(task)

    const source = columnTasks(task.projectId, from, task.id)
    const target = lane === from ? source : columnTasks(task.projectId, lane, task.id)
    const index = Math.min(Math.max((position ?? target.length + 1) - 1, 0), target.length)
    target.splice(index, 0, task)

    const fields = laneFields(lane)
    if (lane !== from) {
      const backlogName = db.projects.find((p) => p.id === task.projectId)?.backlogName ?? 'Backlog'
      const nameOf = (value) => (value === 'BACKLOG' ? backlogName : columns.find((column) => (column.kind === 'CUSTOM' ? column.id : column.kind) === value)?.name ?? value)
      logActivity(task.projectId, 'TASK_MOVED', {
        task,
        details: { from: task.status, to: fields.status, fromColumn: nameOf(from), toColumn: nameOf(lane) },
      })
    }
    task.status = fields.status
    task.columnId = fields.columnId
    if (fields.status !== 'IN_PROGRESS' || fields.columnId) {
      task.isBlocked = false
      task.blockedReason = null
    }
    task.updatedAt = now()
    renumber(source)
    renumber(target)
    return projectTasks(task.projectId).map((item) => withPermissions(item, membership))
  })
}

export function deleteTask(taskId) {
  return respond('deleteTask', () => {
    const { task, membership } = findTask(taskId)
    if (!taskPermissions(task, membership).canDelete) throw forbidden('You need Edit all tasks access to delete tasks.')
    db.tasks = db.tasks.filter((item) => item.id !== taskId)
    logActivity(task.projectId, 'TASK_DELETED', { task, details: { status: task.status } })
    renumber(columnTasks(task.projectId, laneOf(task)))
    return { id: taskId }
  })
}

// ---------- Notifications (US-30) ----------

export function getNotifications() {
  return respond('getNotifications', () => {
    const user = requireUser()
    const items = db.notifications
      .filter((item) => item.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((item) => ({
        ...item,
        actorUsername: usernameOf(item.actorId),
        projectName: db.projects.find((p) => p.id === item.projectId)?.name ?? 'a project',
        taskTitle: item.taskId ? (db.tasks.find((t) => t.id === item.taskId)?.title ?? null) : null,
        invitationStatus: item.invitationId
          ? (db.invitations.find((inv) => inv.id === item.invitationId)?.status ?? 'DECLINED')
          : null,
      }))
    return { items, unreadCount: items.filter((item) => !item.read).length }
  })
}

export function markNotificationRead(notificationId) {
  return respond('markNotificationRead', () => {
    const user = requireUser()
    const notification = db.notifications.find((item) => item.id === notificationId && item.userId === user.id)
    if (!notification) throw notFound('This notification no longer exists.')
    notification.read = true
    return notification
  })
}

// ---------- Project chat (US-24) ----------

export const MAX_MESSAGE_LENGTH = 2000
const MESSAGE_LIST_LIMIT = 100

// US-25: a task is mentioned as #[task:<taskId>]. Each message lists the tasks it mentions with
// their current title, or a null title once the task is deleted.
const TASK_TOKEN = /#\[task:([^\]\s]+)\]/g

function referencedTaskIds(text) {
  return [...new Set([...text.matchAll(TASK_TOKEN)].map((match) => match[1]))]
}

function serializeMessage(message) {
  return {
    ...message,
    authorUsername: usernameOf(message.authorId),
    references: referencedTaskIds(message.text).map((taskId) => ({
      taskId,
      title: db.tasks.find((task) => task.id === taskId && task.projectId === message.projectId)?.title ?? null,
    })),
  }
}

// Same shape as GET /api/projects/:projectId/messages: oldest first, the latest 100,
// or only the messages after `after`.
export function getMessages(projectId, { after } = {}) {
  return respond('getMessages', () => {
    requireMembership(projectId)
    const messages = db.messages.filter((item) => item.projectId === projectId)
    if (after === undefined) return messages.slice(-MESSAGE_LIST_LIMIT).map(serializeMessage)
    const index = messages.findIndex((item) => item.id === after)
    if (index === -1) throw invalid([{ field: 'after', message: 'This message is not in the project chat.' }])
    return messages.slice(index + 1, index + 1 + MESSAGE_LIST_LIMIT).map(serializeMessage)
  })
}

export function sendMessage(projectId, text) {
  return respond('sendMessage', () => {
    const membership = requireMembership(projectId)
    const value = typeof text === 'string' ? text.trim() : ''
    if (!value) throw invalid([{ field: 'text', message: 'Write a message first.' }])
    if (value.length > MAX_MESSAGE_LENGTH) {
      throw invalid([{ field: 'text', message: `Keep the message under ${MAX_MESSAGE_LENGTH} characters.` }])
    }
    const outside = referencedTaskIds(value).filter(
      (taskId) => !db.tasks.some((task) => task.id === taskId && task.projectId === projectId),
    )
    if (outside.length) throw invalid([{ field: 'text', message: 'A mentioned task is not in this project.' }])
    const message = { id: newId('m'), projectId, authorId: membership.userId, text: value, createdAt: now() }
    db.messages.push(message)
    const mentioned = [...new Set([...value.matchAll(/(^|[^\w@])@([a-z0-9_]{3,20})(?!\w)/gi)].map((m) => m[2].toLowerCase()))]
    for (const username of mentioned) {
      const user = db.users.find((item) => item.username === username)
      if (!user || user.id === membership.userId) continue
      const isMember = db.members.some((item) => item.projectId === projectId && item.userId === user.id)
      if (!isMember) continue
      db.notifications.unshift({
        id: newId('n'),
        userId: user.id,
        type: 'CHAT_MENTION',
        projectId,
        actorId: membership.userId,
        read: false,
        createdAt: message.createdAt,
      })
    }
    return serializeMessage(message)
  })
}

// Lets tests and reviewers see a teammate's message arrive on the next refresh.
export function addSampleMessage(projectId, authorId, text) {
  db.messages.push({ id: newId('m'), projectId, authorId, text, createdAt: now() })
}

// ---------- AI report (US-31) ----------

// Same rule as the API: one report per project every 10 minutes (429 REPORT_TOO_SOON).
export const REPORT_INTERVAL_MS = 10 * 60 * 1000

function serializeReport(report) {
  return {
    id: report.id,
    projectId: report.projectId,
    content: report.content,
    model: report.model,
    promptVersion: report.promptVersion,
    createdAt: report.createdAt,
    // US-32: automatic reports have no author.
    trigger: report.trigger ?? 'MANUAL',
    createdBy: report.createdById ? { id: report.createdById, username: usernameOf(report.createdById) } : null,
  }
}

function latestReport(projectId) {
  return db.reports
    .filter((item) => item.projectId === projectId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
}

export function getLatestReport(projectId) {
  return respond('getLatestReport', () => {
    requireMembership(projectId)
    const report = latestReport(projectId)
    if (!report) throw new ApiError({ code: 'NO_REPORT', status: 404, message: 'No report has been generated for this project yet.' })
    return serializeReport(report)
  })
}

export const REPORT_HISTORY_LIMIT = 20

// Every report of the project, newest first (up to 20), each with its full text.
export function getReports(projectId) {
  return respond('getReports', () => {
    requireMembership(projectId)
    const reports = db.reports
      .filter((item) => item.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, REPORT_HISTORY_LIMIT)
    return { reports: reports.map(serializeReport) }
  })
}

// Writes the report from the board's numbers, in the same three sections as the real prompt.
export function generateReport(projectId) {
  return respond('generateReport', () => {
    const membership = requireMembership(projectId)
    if (membership.role !== 'OWNER') throw forbidden('Only the project owner can generate a report.')
    const previous = latestReport(projectId)
    if (previous) {
      const nextAllowedAt = new Date(new Date(previous.createdAt).getTime() + REPORT_INTERVAL_MS)
      if (nextAllowedAt > new Date()) {
        throw new ApiError({
          code: 'REPORT_TOO_SOON',
          status: 429,
          message: 'A report was generated less than 10 minutes ago. Try again later.',
          nextAllowedAt: nextAllowedAt.toISOString(),
        })
      }
    }
    const tasks = projectTasks(projectId)
    const done = tasks.filter((task) => task.status === 'DONE').length
    const today = new Date().toISOString().slice(0, 10)
    const overdue = tasks.filter((task) => task.dueDate && task.dueDate < today && task.status !== 'DONE')
    const blocked = tasks.filter((task) => task.isBlocked)
    const warnings = [
      ...overdue.map((task) => `- **"${task.title}" is overdue**: It was due on ${formatDueDate(task.dueDate, { short: true })}.`),
      ...blocked.map((task) => `- **"${task.title}" is blocked**: ${task.blockedReason || 'no reason given'}.`),
    ]
    const report = {
      id: newId('r'),
      projectId,
      createdById: membership.userId,
      model: 'sample',
      promptVersion: 2,
      createdAt: now(),
      content: [
        '## Progress summary',
        `${done} of ${tasks.length} tasks are done.`,
        '',
        '## Warnings',
        ...(warnings.length ? warnings : ['No warnings.']),
        '',
        '## Suggestions',
        overdue[0]
          ? `- **Agree a new due date for "${overdue[0].title}"**: It is the oldest overdue task.`
          : '- **Keep the board up to date**: Move cards after each meeting.',
      ].join('\n'),
    }
    db.reports.push(report)
    return serializeReport(report)
  })
}

// ---------- Automatic AI reports (US-32) ----------

const REPORT_FREQUENCIES = ['DISABLED', 'WEEKLY', 'MONTHLY']

// The next run after `from`: 7 days later for Weekly, the same day next month for Monthly.
export function nextReportRun(frequency, from = new Date()) {
  if (frequency === 'WEEKLY') return new Date(from.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
  if (frequency === 'MONTHLY') {
    const next = new Date(from)
    next.setMonth(next.getMonth() + 1)
    return next.toISOString()
  }
  return null
}

function scheduleOf(projectId) {
  return db.reportSchedules[projectId] ?? { frequency: 'DISABLED', nextRunAt: null }
}

// Any member reads the setting; only the owner changes it (docs/api-contract.md, Automatic reports).
export function getReportSchedule(projectId) {
  return respond('getReportSchedule', () => {
    requireMembership(projectId)
    return scheduleOf(projectId)
  })
}

export function updateReportSchedule(projectId, frequency) {
  return respond('updateReportSchedule', () => {
    const membership = requireMembership(projectId)
    if (membership.role !== 'OWNER') throw forbidden('Only the project owner can change automatic reports.')
    if (!REPORT_FREQUENCIES.includes(frequency)) throw invalid([{ field: 'frequency', message: 'Choose Weekly, Monthly or Off.' }])
    db.reportSchedules[projectId] = { frequency, nextRunAt: nextReportRun(frequency) }
    return scheduleOf(projectId)
  })
}

// Stands in for the hourly scheduled run on the server: writes an automatic report for a
// project and tells its owner. Used by tests and by reviewers in the browser console.
export function runAutomaticReport(projectId) {
  const owner = db.members.find((item) => item.projectId === projectId && item.role === 'OWNER')
  const report = {
    id: newId('r'),
    projectId,
    createdById: null,
    trigger: 'AUTOMATIC',
    model: 'sample',
    promptVersion: 2,
    createdAt: now(),
    content: ['## Progress summary', `${projectTasks(projectId).filter((task) => task.status === 'DONE').length} tasks are done.`, '', '## Warnings', 'No warnings.'].join('\n'),
  }
  db.reports.push(report)
  const schedule = scheduleOf(projectId)
  if (schedule.frequency !== 'DISABLED') db.reportSchedules[projectId] = { ...schedule, nextRunAt: nextReportRun(schedule.frequency) }
  if (owner) {
    db.notifications.push({ id: newId('n'), userId: owner.userId, type: 'REPORT_READY', projectId, reportId: report.id, actorId: null, read: false, createdAt: now() })
  }
  return serializeReport(report)
}

// ---------- Phases (US-20) ----------

function phaseName(phaseId) {
  return phaseId ? (db.phases.find((phase) => phase.id === phaseId)?.name ?? null) : null
}

function projectPhases(projectId) {
  return db.phases
    .filter((phase) => phase.projectId === projectId)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name))
}

// Every member reads the phases, ordered by start date (docs/api-contract.md, Phases and timeline).
export function getPhases(projectId) {
  return respond('getPhases', () => {
    requireMembership(projectId)
    return { phases: projectPhases(projectId) }
  })
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function validatePhase(input, current = {}) {
  const errors = []
  const merged = { ...current, ...input }
  const name = (merged.name ?? '').trim()
  if (!name) errors.push({ field: 'name', message: 'Enter a phase name.' })
  else if (name.length > 80) errors.push({ field: 'name', message: 'Keep the name under 80 characters.' })
  if (!DATE_PATTERN.test(merged.startDate ?? '')) errors.push({ field: 'startDate', message: 'Enter a start date.' })
  if (!DATE_PATTERN.test(merged.endDate ?? '')) errors.push({ field: 'endDate', message: 'Enter an end date.' })
  else if (DATE_PATTERN.test(merged.startDate ?? '') && merged.endDate < merged.startDate) {
    errors.push({ field: 'endDate', message: 'The end date must be on or after the start date.' })
  }
  if (errors.length) throw invalid(errors)
  return { name, startDate: merged.startDate, endDate: merged.endDate }
}

function requireOwner(projectId, message) {
  const membership = requireMembership(projectId)
  if (membership.role !== 'OWNER') throw forbidden(message)
  return membership
}

export function createPhase(projectId, input) {
  return respond('createPhase', () => {
    requireOwner(projectId, 'Only the project owner can add phases.')
    const fields = validatePhase(input)
    const phase = { id: newId('ph'), projectId, ...fields, createdAt: now(), updatedAt: now() }
    db.phases.push(phase)
    logActivity(projectId, 'PHASE_CREATED', { details: { ...fields } })
    return phase
  })
}

function findPhase(phaseId) {
  const phase = db.phases.find((item) => item.id === phaseId)
  if (!phase) throw notFound('This phase no longer exists.')
  return phase
}

export function updatePhase(phaseId, patch) {
  return respond('updatePhase', () => {
    const phase = findPhase(phaseId)
    requireOwner(phase.projectId, 'Only the project owner can edit phases.')
    const fields = validatePhase(patch, phase)
    const changes = ['name', 'startDate', 'endDate']
      .filter((field) => phase[field] !== fields[field])
      .map((field) => ({ field, from: phase[field], to: fields[field] }))
    Object.assign(phase, fields, { updatedAt: now() })
    if (changes.length) logActivity(phase.projectId, 'PHASE_UPDATED', { details: { name: phase.name, changes } })
    return phase
  })
}

// Tasks keep everything except the link to the deleted phase.
export function deletePhase(phaseId) {
  return respond('deletePhase', () => {
    const phase = findPhase(phaseId)
    requireOwner(phase.projectId, 'Only the project owner can delete phases.')
    db.phases = db.phases.filter((item) => item.id !== phaseId)
    for (const task of db.tasks) if (task.phaseId === phaseId) task.phaseId = null
    logActivity(phase.projectId, 'PHASE_DELETED', { details: { name: phase.name } })
    return { id: phaseId }
  })
}

// ---------- Board columns (US-20) ----------
// The same rules as apps/api/src/columns (docs/api-contract.md, Board columns contract).

const MAX_COLUMNS = 5
const COLUMN_NAME_LIMIT = 20
const COLUMN_ICON_VALUES = ['beaker', 'eye', 'code', 'bug', 'chat', 'bulb', 'pen', 'flag', 'clock', 'shield', 'rocket', 'star']
const COLUMN_COLOUR_VALUES = ['blue', 'violet', 'teal', 'coral', 'rose', 'slate']
const BUILT_IN_COLUMNS = [
  { kind: 'TODO', name: 'To Do' },
  { kind: 'IN_PROGRESS', name: 'In Progress' },
  { kind: 'READY_FOR_REVIEW', name: 'Ready for Review' },
  { kind: 'DONE', name: 'Done' },
]
const isFixedColumn = (column) => column.kind === 'TODO' || column.kind === 'DONE'

// A project's columns, left to right; the built-in ones are made the first time they are read.
function projectColumns(projectId) {
  db.boardColumns ??= []
  if (!db.boardColumns.some((column) => column.projectId === projectId)) {
    BUILT_IN_COLUMNS.forEach((column, index) => {
      db.boardColumns.push({ id: newId('col'), projectId, name: column.name, kind: column.kind, icon: null, colour: null, position: index + 1 })
    })
  }
  return db.boardColumns.filter((column) => column.projectId === projectId).sort((a, b) => a.position - b.position)
}

function renumberColumns(columns) {
  columns.forEach((column, index) => {
    column.position = index + 1
  })
}

function checkColumnName(value, columns, backlogName, exceptId, field = 'name') {
  const name = typeof value === 'string' ? value.trim() : ''
  let message = ''
  if (!name) message = 'Enter a name.'
  else if (name.length > COLUMN_NAME_LIMIT) message = `Use ${COLUMN_NAME_LIMIT} characters or fewer.`
  else if (
    columns.some((column) => column.id !== exceptId && column.name.toLowerCase() === name.toLowerCase()) ||
    (exceptId !== 'BACKLOG' && backlogName.toLowerCase() === name.toLowerCase())
  ) {
    message = 'A column already has this name.'
  }
  if (message) throw invalid([{ field, message }])
  return name
}

function checkColumnLook(input, columns) {
  const errors = []
  const pick = (key, list, label) => {
    if (input?.[key] === undefined || input[key] === null) {
      const used = new Set(columns.map((column) => column[key]))
      return list.find((value) => !used.has(value)) ?? list.at(-1)
    }
    if (!list.includes(input[key])) errors.push({ field: key, message: `Choose one of the ${label}.` })
    return input[key]
  }
  const look = { icon: pick('icon', COLUMN_ICON_VALUES, 'icons'), colour: pick('colour', COLUMN_COLOUR_VALUES, 'colours') }
  if (errors.length) throw invalid(errors)
  return look
}

function backlogNameOf(projectId) {
  return db.projects.find((project) => project.id === projectId)?.backlogName ?? 'Backlog'
}

function findColumn(columnId) {
  const column = (db.boardColumns ?? []).find((item) => item.id === columnId)
  if (!column) throw notFound('This column no longer exists. It may have been deleted.')
  requireOwner(column.projectId, 'Only the project owner can change the board columns.')
  return column
}

export function getColumns(projectId) {
  return respond('getColumns', () => {
    requireMembership(projectId)
    return projectColumns(projectId)
  })
}

export function addColumn(projectId, input = {}) {
  return respond('addColumn', () => {
    requireOwner(projectId, 'Only the project owner can change the board columns.')
    const columns = projectColumns(projectId)
    if (columns.length >= MAX_COLUMNS) {
      throw new ApiError({
        code: 'COLUMN_LIMIT',
        status: 409,
        message: `This board has ${MAX_COLUMNS} columns. Delete an empty column first, then add the new one.`,
      })
    }
    const done = columns.at(-1)
    let after = columns.at(-2)
    if (input.afterColumnId) {
      after = columns.find((column) => column.id === input.afterColumnId)
      if (!after) throw invalid([{ field: 'afterColumnId', message: 'This column is no longer on the board.' }])
      if (after === done) throw invalid([{ field: 'afterColumnId', message: `New columns go before ${done.name}.` }])
    }
    const name = checkColumnName(input.name, columns, backlogNameOf(projectId))
    const look = checkColumnLook(input, columns)
    const column = { id: newId('col'), projectId, name, kind: 'CUSTOM', ...look, position: 0 }
    const order = [...columns]
    order.splice(order.indexOf(after) + 1, 0, column)
    db.boardColumns.push(column)
    renumberColumns(order)
    logActivity(projectId, 'COLUMN_ADDED', { details: { name } })
    return projectColumns(projectId)
  })
}

export function updateColumn(columnId, patch = {}) {
  return respond('updateColumn', () => {
    const column = findColumn(columnId)
    const columns = projectColumns(column.projectId)
    if (!['name', 'icon', 'colour', 'position'].some((key) => key in patch)) {
      throw invalid([{ field: 'name', message: 'Send a name, icon, colour or position to change.' }])
    }
    const updates = {}
    if ('name' in patch) updates.name = checkColumnName(patch.name, columns, backlogNameOf(column.projectId), column.id)
    if ('icon' in patch || 'colour' in patch) {
      if (column.kind !== 'CUSTOM') {
        throw invalid([{ field: 'icon' in patch ? 'icon' : 'colour', message: `${column.name} keeps its own icon and colour.` }])
      }
      Object.assign(updates, checkColumnLook({ icon: patch.icon ?? column.icon, colour: patch.colour ?? column.colour }, columns))
    }
    let moveTo = null
    if ('position' in patch) {
      const [first, last] = [columns[0], columns.at(-1)]
      if (isFixedColumn(column)) {
        throw invalid([{ field: 'position', message: `${first.name} is always first and ${last.name} always last.` }])
      }
      if (!Number.isInteger(patch.position) || patch.position < 2 || patch.position > columns.length - 1) {
        throw invalid([{ field: 'position', message: `Choose a place between ${first.name} and ${last.name}.` }])
      }
      if (patch.position !== column.position) moveTo = patch.position
    }
    const changes = ['name', 'icon', 'colour']
      .filter((field) => field in updates && updates[field] !== column[field])
      .map((field) => ({ field, from: column[field], to: updates[field] }))
    const from = column.position
    Object.assign(column, updates)
    if (changes.length) logActivity(column.projectId, 'COLUMN_UPDATED', { details: { name: column.name, changes } })
    if (moveTo) {
      const order = columns.filter((item) => item !== column)
      order.splice(moveTo - 1, 0, column)
      renumberColumns(order)
      logActivity(column.projectId, 'COLUMN_MOVED', { details: { name: column.name, from, to: moveTo } })
    }
    return projectColumns(column.projectId)
  })
}

export function deleteColumn(columnId) {
  return respond('deleteColumn', () => {
    const column = findColumn(columnId)
    const columns = projectColumns(column.projectId)
    if (isFixedColumn(column)) throw forbidden(`${columns[0].name} and ${columns.at(-1).name} cannot be deleted.`)
    const lane = column.kind === 'CUSTOM' ? column.id : column.kind
    const taskCount = columnTasks(column.projectId, lane).length
    if (taskCount) {
      throw new ApiError({
        code: 'COLUMN_NOT_EMPTY',
        status: 409,
        message: `${column.name} still has ${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}. Move ${taskCount === 1 ? 'it' : 'them'} to another column first, then delete ${column.name}.`,
        taskCount,
      })
    }
    db.boardColumns = db.boardColumns.filter((item) => item !== column)
    renumberColumns(columns.filter((item) => item !== column))
    logActivity(column.projectId, 'COLUMN_DELETED', { details: { name: column.name } })
    return projectColumns(column.projectId)
  })
}

// ---------- Project log ----------

const ACTIVITY_PAGE = 50

// The same kinds as ?kind= on the API (apps/api/src/activity/routes.js).
const ACTIVITY_KINDS = {
  task: (type) => type.startsWith('TASK_'),
  member: (type) => type.startsWith('MEMBER_') || type.startsWith('INVITATION_'),
  project: (type) => type.startsWith('PROJECT_') || type.startsWith('PHASE_') || type.startsWith('COLUMN_'),
}

export function getActivity(projectId, { actorId, taskId, kind, before, limit = ACTIVITY_PAGE } = {}) {
  return respond('getActivity', () => {
    requireMembership(projectId, { allowArchived: true })
    const all = db.activity
      .filter((event) => event.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
    const matching = all.filter(
      (event) =>
        (!actorId || event.actorId === actorId) &&
        (!taskId || event.taskId === taskId) &&
        (!kind || ACTIVITY_KINDS[kind](event.type)),
    )
    const start = before ? matching.findIndex((event) => event.id === before) + 1 : 0
    const events = matching.slice(start, start + limit)
    const actors = new Map()
    for (const event of all) if (event.actorId && !actors.has(event.actorId)) actors.set(event.actorId, event.actorUsername)
    return {
      events,
      nextCursor: start + limit < matching.length ? events.at(-1).id : null,
      actors: [...actors].map(([id, username]) => ({ id, username })).sort((a, b) => a.username.localeCompare(b.username)),
    }
  })
}

// ---------- CSV import (US-33) ----------
// The same two routes as the API (docs/api-contract.md, Import contract), with the same rules
// (sampleImport.js). Nothing is kept between the steps: confirm reads the file again.

function loadImport(projectId, csv) {
  const membership = requireMembership(projectId)
  if (membership.role !== 'OWNER') throw forbidden('Only the project owner can import tasks.')
  const table = readTable(parseCsv(typeof csv === 'string' ? csv : ''), csv)
  if (table.errors.length) throw invalid(table.errors.map((message) => ({ field: 'csv', message })))
  const members = new Map()
  for (const item of db.members.filter((member) => member.projectId === projectId && !member.archiveRemovedAt)) {
    const user = db.users.find((candidate) => candidate.id === item.userId)
    if (user?.username) members.set(user.username.toLowerCase(), { id: user.id, username: user.username })
  }
  const owner = db.users.find((user) => user.id === membership.userId)
  return { table, members, importer: { id: owner.id, username: owner.username } }
}

function checkedImportRows({ table, members, importer }, mapping) {
  const problem = checkMapping(mapping, table.columns)
  if (problem) throw invalid([{ field: 'mapping', message: problem }])
  return table.rows.map((row) => readRow(row, mapping, { members, importer }))
}

export function previewImport(projectId, { csv, mapping } = {}) {
  return respond('previewImport', () => {
    const loaded = loadImport(projectId, csv)
    const { table } = loaded
    const answer = {
      columns: table.columns,
      suggestedMapping: suggestMapping(table.columns),
      rowCount: table.rows.length,
      sample: table.rows.slice(0, 3).map((row) => table.columns.map((_, index) => (row.cells[index] ?? '').trim())),
    }
    if (mapping === undefined) return answer
    const rows = checkedImportRows(loaded, mapping)
    const validCount = rows.filter((row) => row.errors.length === 0).length
    return {
      ...answer,
      mapping,
      rows: rows.map(({ line, values: { assigneeIds: _ids, ...values }, errors }) => ({ line, values, errors })),
      validCount,
      skippedCount: rows.length - validCount,
    }
  })
}

export function confirmImport(projectId, { csv, mapping } = {}) {
  return respond('confirmImport', () => {
    const rows = checkedImportRows(loadImport(projectId, csv), mapping)
    const valid = rows.filter((row) => row.errors.length === 0)
    if (valid.length === 0) {
      throw invalid([{ field: 'csv', message: 'No row is ready to import. Fix the problems in the file and upload it again.' }])
    }
    const taskIds = valid.map(({ values }) => {
      const task = {
        id: newId('t'),
        projectId,
        title: values.title,
        description: values.description,
        status: values.status,
        position: columnTasks(projectId, values.status).length + 1,
        priority: values.priority,
        dueDate: values.dueDate,
        assigneeIds: values.assigneeIds,
        isBlocked: false,
        blockedReason: null,
        createdById: currentUserId,
        createdAt: now(),
        updatedAt: now(),
      }
      db.tasks.push(task)
      notifyAssignees(task, task.assigneeIds)
      logActivity(projectId, 'TASK_CREATED', { task, details: { status: task.status, assignees: values.assignees, imported: true } })
      return task.id
    })
    return { createdCount: taskIds.length, skippedCount: rows.length - taskIds.length, taskIds }
  })
}

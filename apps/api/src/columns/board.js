// Board columns (US-20): the rules and helpers that the column, task and import routes share.
// docs/design/board-columns/README.md has the agreed rules; docs/api-contract.md has the routes.
import { invalid } from '../lib/errors.js'

// At most 5 columns on the board. Backlog is kept under the board and is not counted.
export const MAX_COLUMNS = 5
export const NAME_LIMIT = 20

// The same values as apps/web/src/features/board/BoardColumnsEditor.jsx.
export const COLUMN_ICONS = ['beaker', 'eye', 'code', 'bug', 'chat', 'bulb', 'pen', 'flag', 'clock', 'shield', 'rocket', 'star']
export const COLUMN_COLOURS = ['blue', 'violet', 'teal', 'coral', 'rose', 'slate']

// The columns every project starts with, left to right.
const BUILT_IN = [
  { kind: 'TODO', name: 'To Do' },
  { kind: 'IN_PROGRESS', name: 'In Progress' },
  { kind: 'READY_FOR_REVIEW', name: 'Ready for Review' },
  { kind: 'DONE', name: 'Done' },
]
const BUILT_IN_NAMES = Object.fromEntries(BUILT_IN.map((column) => [column.kind, column.name]))

// To Do is always first and Done always last: they cannot be moved or deleted.
export const isFixed = (column) => column.kind === 'TODO' || column.kind === 'DONE'

export function serializeColumn(column) {
  return {
    id: column.id,
    projectId: column.projectId,
    name: column.name,
    kind: column.kind,
    icon: column.icon,
    colour: column.colour,
    position: column.position,
  }
}

// A project's columns, left to right. The built-in ones are created the first time they are
// read. To Do and Done can never be deleted, so a project with no rows has never had them.
// Two requests at the same moment cannot both add them: the migration allows one row of each
// built-in kind per project, and skipDuplicates leaves the second request's rows out.
export async function loadColumns(client, projectId) {
  const columns = await client.boardColumn.findMany({ where: { projectId }, orderBy: { position: 'asc' } })
  if (columns.length) return columns
  await client.boardColumn.createMany({
    data: BUILT_IN.map((column, index) => ({ projectId, kind: column.kind, name: column.name, position: index + 1 })),
    skipDuplicates: true,
  })
  return client.boardColumn.findMany({ where: { projectId }, orderBy: { position: 'asc' } })
}

// The column a task sits in: its added column, the built-in column of its status, or null for Backlog.
export function columnOf(task, columns) {
  if (task.columnId) return columns.find((column) => column.id === task.columnId) ?? null
  return columns.find((column) => column.kind === task.status) ?? null
}

// The name to show for a task's place, for the project log: the column's name, or Backlog's.
export function placeName(task, columns, backlogName) {
  if (task.status === 'BACKLOG') return backlogName
  return columnOf(task, columns)?.name ?? BUILT_IN_NAMES[task.status] ?? task.status
}

// Where a move sends a task, from { columnId } or { status }. A task in an added column has
// status IN_PROGRESS and that column's ID; in every other place columnId is null.
// A status whose built-in column was deleted is refused, so no task lands in a hidden column.
export function moveTarget(body, columns) {
  if (body?.columnId !== undefined && body.columnId !== null) {
    const column = columns.find((item) => item.id === body.columnId)
    if (!column) throw invalid([{ field: 'columnId', message: 'This column is no longer on the board.' }])
    return column.kind === 'CUSTOM'
      ? { status: 'IN_PROGRESS', columnId: column.id }
      : { status: column.kind, columnId: null }
  }
  const status = body?.status
  if (status === 'BACKLOG') return { status, columnId: null }
  if (!BUILT_IN_NAMES[status]) throw invalid([{ field: 'status', message: 'Choose a status.' }])
  if (!columns.some((column) => column.kind === status)) {
    throw invalid([{ field: 'status', message: `This board has no ${BUILT_IN_NAMES[status]} column.` }])
  }
  return { status, columnId: null }
}

// Statuses that have no column on this board (their built-in column was deleted), with
// the name they had, for the import check.
export function missingStatuses(columns) {
  return BUILT_IN.filter((item) => !columns.some((column) => column.kind === item.kind))
}

// Checks a new name for a column (or Backlog, with exceptId 'BACKLOG'): 1 to 20 characters
// after trimming, and not the name of another column or of Backlog, ignoring case.
// Answers the trimmed name, or throws 422 on `field`.
export function checkName(value, { columns, backlogName, exceptId, field = 'name' }) {
  const name = typeof value === 'string' ? value.trim() : ''
  let message = ''
  if (!name) message = 'Enter a name.'
  else if (name.length > NAME_LIMIT) message = `Use ${NAME_LIMIT} characters or fewer.`
  else {
    const lower = name.toLowerCase()
    const taken =
      columns.some((column) => column.id !== exceptId && column.name.toLowerCase() === lower) ||
      (exceptId !== 'BACKLOG' && backlogName.toLowerCase() === lower)
    if (taken) message = 'A column already has this name.'
  }
  if (message) throw invalid([{ field, message }])
  return name
}

// An icon and colour for an added column. Values the owner chose are checked; anything not
// chosen is the first icon and colour not yet used on the board.
export function checkLook(body, columns) {
  const errors = []
  const used = (key) => new Set(columns.map((column) => column[key]))
  const pick = (key, list, label) => {
    if (body?.[key] === undefined || body[key] === null) return list.find((value) => !used(key).has(value)) ?? list.at(-1)
    if (!list.includes(body[key])) errors.push({ field: key, message: `Choose one of the ${label}.` })
    return body[key]
  }
  const look = { icon: pick('icon', COLUMN_ICONS, 'icons'), colour: pick('colour', COLUMN_COLOURS, 'colours') }
  if (errors.length) throw invalid(errors)
  return look
}

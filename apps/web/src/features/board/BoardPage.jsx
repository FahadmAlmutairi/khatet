import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useOutletContext, useSearchParams } from 'react-router'
import { errorMessage } from '../../api/errors.js'
import { useDocumentTitle } from '../../app/pageMeta.js'
import { useChangeColumns, useColumns, useMe, useMembers, useMoveTask, useTasks, useUpdateProject, useUpdateTask } from '../../api/hooks.js'
import { ChatIcon, PlusIcon } from '../../components/icons.jsx'
import Button from '../../components/ui/Button.jsx'
import Dialog from '../../components/ui/Dialog.jsx'
import { BoardSkeleton } from '../../components/ui/Skeleton.jsx'
import { ErrorState, Notice, StateBadge } from '../../components/ui/States.jsx'
import { useToast } from '../../components/ui/toastContext.js'
import { ACTIVE_STATUSES, laneFields, laneOf, statusLabel } from '../../lib/domain.js'
import { rememberCardPositions } from '../../lib/motion.js'
import ChatPanel from '../chat/ChatPanel.jsx'
import InviteDialog from '../members/InviteDialog.jsx'
import BoardColumns from './BoardColumns.jsx'
import { ChevronIcon } from '../../components/icons.jsx'
import {
  autoLook,
  ColumnsIcon,
  DeleteColumnDialog,
  EditColumnsDialog,
  MAX_COLUMNS,
  PencilIcon,
  PhoneRenameDialog,
  tc,
  TrashIcon,
} from './BoardColumnsEditor.jsx'
import { BoardLanesContext, boardLanes } from './lanes.js'
import { boardColumnsAvailable } from '../../api/config.js'

// US-20: the built-in columns, used on a server without the column routes (apiReady.boardColumns off).
const BUILT_IN_COLUMNS = ACTIVE_STATUSES.map((status) => ({ ...status, kind: status.value, builtIn: true }))

// An API column as the board draws it: a built-in column's value is its status, an added
// column's value is its ID, the same as the lane of the tasks in it (laneOf).
// A built-in column that still has its English default name shows it in the reader's language.
const DEFAULT_NAMES = { TODO: 'To Do', IN_PROGRESS: 'In Progress', READY_FOR_REVIEW: 'Ready for Review', DONE: 'Done', BACKLOG: 'Backlog' }
const shownName = (kind, name) => (name === DEFAULT_NAMES[kind] ? statusLabel(kind) : name)

function viewColumn(column) {
  const builtIn = column.kind !== 'CUSTOM'
  const label = builtIn ? shownName(column.kind, column.name) : column.name
  return { id: column.id, value: builtIn ? column.kind : column.id, kind: column.kind, label, builtIn, icon: column.icon, colour: column.colour }
}

// The board groups cards by `status`, so each card carries its lane there (laneOf): a task in
// an added column sits in that column.
const viewTask = (task) => ({ ...task, status: laneOf(task) })

function notEmptyError(column, taskCount) {
  return {
    title: tc('notEmptyTitle', { name: column.label, count: taskCount }),
    body: tc('notEmptyBody', { name: column.label, count: taskCount }),
  }
}
const limitError = () => ({ title: tc('limitTitle', { max: MAX_COLUMNS }), body: tc('limitBody') })
import CreateTaskDialog from './CreateTaskDialog.jsx'
import FilterBar from './FilterBar.jsx'
import TaskDetails from './TaskDetails.jsx'
import ImportDialog from './import/ImportDialog.jsx'
import { importAvailable } from '../../api/config.js'
import { COVERS_PAGE_QUERY } from '../../lib/inertOthers.js'

function accessNote(project, t) {
  if (project.role === 'OWNER' || project.taskAccess === 'EDIT_ALL') return null
  if (project.taskAccess === 'EDIT_ASSIGNED') {
    return { label: t('board.yourTasksOnly'), text: t('board.yourTasksOnlyHelp') }
  }
  return { label: t('board.viewOnly'), text: t('board.viewOnlyHelp') }
}

// US-21: tasks grouped by status, with Backlog kept apart under the lanes (Figma 324:778).
export default function BoardPage() {
  const { t } = useTranslation('workspace')
  const { project } = useOutletContext()
  const tasks = useTasks(project.id)
  const members = useMembers(project.id)
  const me = useMe()
  const moveTask = useMoveTask(project.id)
  const updateTask = useUpdateTask()
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [importing, setImporting] = useState(false)
  // US-33: only the owner imports tasks from a CSV file.
  const canImport = importAvailable && project.role === 'OWNER'
  const [chatOpen, setChatOpen] = useState(() => searchParams.get('chat') === '1')
  const [handledChatParam, setHandledChatParam] = useState(false)
  if (searchParams.get('chat') === '1' && !handledChatParam) {
    setHandledChatParam(true)
    if (!chatOpen) setChatOpen(true)
  } else if (searchParams.get('chat') !== '1' && handledChatParam) {
    setHandledChatParam(false)
  }
  useEffect(() => {
    if (searchParams.get('chat') !== '1') return
    const next = new URLSearchParams(searchParams)
    next.delete('chat')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])
  const chatButtonRef = useRef(null)
  // A card moved from its menu lands in another lane as a new element, so focus goes back to it there (NFR-04).
  const focusAfterMove = useRef(null)
  const openTaskId = searchParams.get('task')
  useDocumentTitle(t('board.title'), project.name)
  // US-20: the board's columns. Only the owner changes them; the API enforces it (403 otherwise).
  const columnsQuery = useColumns(project.id, { enabled: boardColumnsAvailable })
  const changeColumns = useChangeColumns(project.id)
  const updateProject = useUpdateProject(project.id)
  const backlogLabel = shownName('BACKLOG', project.backlogName ?? 'Backlog')
  const savedColumns = useMemo(
    () => (boardColumnsAvailable ? (columnsQuery.data ?? []).map(viewColumn) : BUILT_IN_COLUMNS),
    [columnsQuery.data],
  )
  // A column added from a column menu is named in place before it is saved: { afterValue, column }.
  const [draft, setDraft] = useState(null)
  const columns = useMemo(() => {
    if (!draft) return savedColumns
    const list = [...savedColumns]
    list.splice(list.findIndex((column) => column.value === draft.afterValue) + 1, 0, draft.column)
    return list
  }, [savedColumns, draft])
  const [editingColumns, setEditingColumns] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const viewTasks = useMemo(() => tasks.data?.map(viewTask), [tasks.data])
  const counts = useMemo(() => {
    const result = {}
    for (const task of viewTasks ?? []) result[task.status] = (result[task.status] ?? 0) + 1
    return result
  }, [viewTasks])
  const lanes = useMemo(() => boardLanes(savedColumns, backlogLabel), [savedColumns, backlogLabel])
  const columnsReady = !boardColumnsAvailable || Boolean(columnsQuery.data)
  const canEditColumns = project.role === 'OWNER' && boardColumnsAvailable && Boolean(columnsQuery.data)
  const [renamingColumn, setRenamingColumn] = useState(null)
  const [phoneRename, setPhoneRename] = useState(null)
  const [columnError, setColumnError] = useState(null)

  // The API's rule errors get the same dialog as the checks made here; anything else is a toast.
  function showColumnError(error, column) {
    if (error?.code === 'COLUMN_LIMIT') setColumnError(limitError())
    else if (error?.code === 'COLUMN_NOT_EMPTY' && column) setColumnError(notEmptyError(column, error.taskCount ?? 1))
    else toast(errorMessage(error, tc('changeFailed')), 'error')
  }
  function changeColumn(run, column) {
    changeColumns.mutate(run, { onError: (error) => showColumnError(error, column) })
  }
  const isPhone = () => Boolean(window.matchMedia?.('(max-width: 1023px)').matches)

  const columnEdit = canEditColumns
    ? {
        renaming: renamingColumn,
        setRenaming: (value) => {
          setRenamingColumn(value)
          if (value && isPhone()) setPhoneRename(columns.find((column) => column.value === value))
        },
        onCancelNew: () => {
          setDraft(null)
          setRenamingColumn(null)
        },
        taken: (name, value) =>
          [...columns, { value: 'BACKLOG', label: backlogLabel }].some(
            (column) => column.value !== value && column.label.toLowerCase() === name.toLowerCase(),
          ),
        onRename: (value, label, look) => {
          setRenamingColumn(null)
          const column = columns.find((item) => item.value === value)
          if (!column) return
          if (column.fresh) {
            // Shown with its name at once; the saved column replaces it when the API answers.
            const after = savedColumns.find((item) => item.value === draft?.afterValue)
            setDraft((current) => current && { ...current, column: { ...current.column, ...look, label, fresh: false } })
            changeColumns.mutate((api) => api.addColumn(project.id, { name: label, afterColumnId: after?.id, ...look }), {
              onSettled: () => setDraft(null),
              onError: (error) => showColumnError(error, column),
            })
            return
          }
          const patch = {}
          if (label !== column.label) patch.name = label
          if (!column.builtIn && look?.icon && look.icon !== column.icon) patch.icon = look.icon
          if (!column.builtIn && look?.colour && look.colour !== column.colour) patch.colour = look.colour
          if (Object.keys(patch).length) changeColumn((api) => api.updateColumn(column.id, patch), column)
        },
        menuFor: (column, rename, taskCount) => {
          const index = columns.findIndex((item) => item.value === column.value)
          const fixed = column.value === 'TODO' || column.value === 'DONE'
          const middleEnd = columns.length - 2
          const moveTo = (step) => changeColumn((api) => api.updateColumn(column.id, { position: index + 1 + step }), column)
          const items = [{ key: 'rename', label: tc('renameItem'), icon: <PencilIcon />, onSelect: rename }]
          if (!fixed && index > 1) items.push({ key: 'left', label: t('board.moveLeft'), icon: <ChevronIcon direction="left" />, onSelect: () => moveTo(-1) })
          if (!fixed && index < middleEnd) items.push({ key: 'right', label: t('board.moveRight'), icon: <ChevronIcon direction="right" />, onSelect: () => moveTo(1) })
          if (column.value !== 'DONE') {
            items.push({
              key: 'add',
              label: tc('addAfter'),
              icon: <PlusIcon />,
              onSelect: () => {
                if (savedColumns.length >= MAX_COLUMNS) {
                  setColumnError(limitError())
                  return
                }
                const fresh = { value: `new-${Date.now()}`, label: tc('newColumn'), builtIn: false, fresh: true, ...autoLook(savedColumns) }
                setDraft({ afterValue: column.value, column: fresh })
                setRenamingColumn(fresh.value)
                if (isPhone()) setPhoneRename(fresh)
              },
            })
          }
          // Every change in one list, also on a phone, where the toolbar button is not shown.
          items.push({ key: 'all', label: tc('editAll'), icon: <ColumnsIcon />, onSelect: () => setEditingColumns(true) })
          if (!fixed) {
            items.push({
              key: 'delete',
              label: tc('delete'),
              danger: true,
              icon: <TrashIcon />,
              onSelect: () => (taskCount > 0 ? setColumnError(notEmptyError(column, taskCount)) : setDeleting(column)),
            })
          }
          return items
        },
      }
    : undefined

  // Saves the Edit columns window: deletions first (to make room), then names and colours, new
  // columns, the order, and Backlog's name. Each step is one documented API call; if one fails,
  // the board shows what was saved and the error says why.
  async function saveColumns(next, backlogName) {
    const run = (step) => changeColumns.mutateAsync(step).then((list) => list.map(viewColumn))
    let current = savedColumns
    let failedOn = null
    try {
      const keep = new Set(next.filter((column) => !column.fresh).map((column) => column.value))
      for (const column of savedColumns.filter((item) => !keep.has(item.value))) {
        failedOn = column
        current = await run((api) => api.deleteColumn(column.id))
      }
      for (const column of next.filter((item) => !item.fresh)) {
        const before = savedColumns.find((item) => item.value === column.value)
        const patch = {}
        if (column.label !== before.label) patch.name = column.label
        if (!column.builtIn && column.colour !== before.colour) patch.colour = column.colour
        failedOn = column
        if (Object.keys(patch).length) current = await run((api) => api.updateColumn(column.id, patch))
      }
      // New columns are added in list order, each after the column before it.
      const idOf = new Map(current.map((column) => [column.value, column.id]))
      for (const [index, column] of next.entries()) {
        if (!column.fresh) continue
        failedOn = column
        const afterColumnId = idOf.get(next[index - 1].value)
        current = await run((api) => api.addColumn(project.id, { name: column.label, afterColumnId, icon: column.icon, colour: column.colour }))
        idOf.set(column.value, current.find((item) => item.label.toLowerCase() === column.label.toLowerCase())?.id)
      }
      // Then each column between To Do and Done goes to its place, from left to right.
      for (let index = 1; index < next.length - 1; index += 1) {
        const id = idOf.get(next[index].value)
        failedOn = next[index]
        if (id && current.findIndex((column) => column.id === id) !== index) {
          current = await run((api) => api.updateColumn(id, { position: index + 1 }))
        }
      }
      failedOn = null
      if (backlogName !== backlogLabel) await updateProject.mutateAsync({ backlogName })
      setEditingColumns(false)
      toast(tc('saved'))
    } catch (error) {
      setEditingColumns(false)
      columnsQuery.refetch()
      showColumnError(error, failedOn)
    }
  }

  const usernames = useMemo(
    () => new Map((members.data?.members ?? []).map((member) => [member.userId, member.username])),
    [members.data],
  )

  useEffect(() => {
    const pending = focusAfterMove.current
    const moved = tasks.data?.find((task) => task.id === pending?.taskId)
    if (!pending || !moved || laneOf(moved) !== pending.status) return
    focusAfterMove.current = null
    document.querySelector(`[data-task-id="${pending.taskId}"] h3 button`)?.focus()
  }, [tasks.data])

  const filters = useMemo(
    () => ({
      assignee: new Set(searchParams.getAll('assignee')),
      priority: new Set(searchParams.getAll('priority')),
    }),
    [searchParams],
  )
  // The board's columns already show the status, so there is no status filter (removed 17 Nov 2026).
  const hasFilters = filters.assignee.size > 0 || filters.priority.size > 0
  // US-23: the search text lives in the address (?q=) like the filters, so a reload keeps it.
  const search = searchParams.get('q') ?? ''
  const searchText = search.trim().toLocaleLowerCase()
  const filteredTasks = useMemo(() => {
    if (!tasks.data) return []
    return tasks.data.filter(
      (task) =>
        (!searchText || task.title.toLocaleLowerCase().includes(searchText)) &&
        (!filters.assignee.size || task.assigneeIds.some((id) => filters.assignee.has(id))) &&
        (!filters.priority.size || (task.priority && filters.priority.has(task.priority))),
    )
  }, [filters, searchText, tasks.data])

  function updateFilters(nextFilters) {
    const next = new URLSearchParams(searchParams)
    for (const key of ['assignee', 'priority']) {
      next.delete(key)
      for (const value of nextFilters[key]) next.append(key, value)
    }
    setSearchParams(next)
  }

  function toggleFilter(type, value) {
    const next = {
      assignee: new Set(filters.assignee),
      priority: new Set(filters.priority),
    }
    if (next[type].has(value)) next[type].delete(value)
    else next[type].add(value)
    updateFilters(next)
  }

  function clearFilters() {
    updateFilters({ assignee: new Set(), priority: new Set() })
  }

  function changeSearch(value) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set('q', value)
    else next.delete('q')
    // Each key press replaces the address, so Back leaves the board instead of undoing letters.
    setSearchParams(next, { replace: true })
  }

  function clearSearch() {
    changeSearch('')
    document.getElementById('task-search')?.focus()
  }

  function openTask(taskId) {
    const next = new URLSearchParams(searchParams)
    next.set('task', taskId)
    setSearchParams(next)
  }

  function closeTask() {
    const taskId = openTaskId
    const next = new URLSearchParams(searchParams)
    next.delete('task')
    setSearchParams(next, { replace: true })
    // G11: if the control that opened the task is gone (a menu item), focus returns to its card.
    setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return
      document.querySelector(`[data-task-id="${taskId}"] h3 button`)?.focus()
    }, 0)
  }

  // A drag already shows where the card goes, so only other moves get the glide.
  function move(task, status, position, { dragged = false, quiet = false, restoreBlocked = null } = {}) {
    if (!dragged) rememberCardPositions()
    // In task details the status button keeps focus, so only moves from the board need this.
    if (!dragged && !openTaskId) focusAfterMove.current = { taskId: task.id, status }
    // US-20: `status` is a lane (a status, or an added column's ID); so is the task's own place.
    const from = laneOf(task)
    const target = (tasks.data ?? []).filter((item) => laneOf(item) === status && item.id !== task.id)
    moveTask.mutate(
      { taskId: task.id, status, position: position ?? target.length + 1 },
      {
        onSuccess: () => {
          // Leaving In Progress clears the Blocked flag, so Undo sets it and its reason again.
          if (restoreBlocked) {
            updateTask.mutate(
              { taskId: task.id, patch: restoreBlocked },
              {
                onError: (error) =>
                  toast(t('board.blockedRestoreFailedToast', { title: task.title, error: errorMessage(error) }), 'error'),
              },
            )
          }
          if (quiet || status === from) return
          // Undo puts the card back in its old column and place.
          toast(t('board.movedToast', { title: task.title, status: laneLabel(status) }), 'info', {
            onUndo: () =>
              move({ ...task, ...laneFields(status) }, from, task.position, {
                quiet: true,
                restoreBlocked: task.isBlocked ? { isBlocked: true, blockedReason: task.blockedReason } : null,
              }),
          })
        },
        onError: (error) => {
          // The card goes back to its old lane, and focus follows it there.
          if (focusAfterMove.current?.taskId === task.id) focusAfterMove.current = { taskId: task.id, status: from }
          toast(t('board.moveFailedToast', { title: task.title, error: errorMessage(error) }), 'error')
        },
      },
    )
  }

  function laneLabel(lane) {
    return lanes.find((item) => item.value === lane)?.label ?? statusLabel(lane)
  }

  // Closing the chat returns focus to the button that opened it.
  function closeChat() {
    setChatOpen(false)
    setTimeout(() => chatButtonRef.current?.focus(), 0)
  }

  // US-25: a task link in chat opens the task. On a phone the chat covers the board, so it closes
  // first, without moving focus back to the chat button behind the task.
  function openTaskFromChat(taskId) {
    if (window.matchMedia?.(COVERS_PAGE_QUERY).matches) setChatOpen(false)
    openTask(taskId)
  }

  // US-25: "Reference in chat" in task details closes the task and opens the chat with the
  // task already in the message box.
  const [chatDraft, setChatDraft] = useState(null)
  function referenceInChat(task) {
    const next = new URLSearchParams(searchParams)
    next.delete('task')
    setSearchParams(next, { replace: true })
    setChatDraft({ taskId: task.id, title: task.title })
    setChatOpen(true)
  }

  const note = accessNote(project, t)

  return (
    // On desktop the open chat sits on the end edge, so the board makes room for it.
    <BoardLanesContext.Provider value={lanes}>
    <section className={`flex flex-col gap-6 ${chatOpen ? 'lg:me-[356px]' : ''}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-title font-bold break-words text-body"><bdi>{project.name}</bdi></h1>
            {note && <StateBadge label={note.label}>{note.text}</StateBadge>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Every member can open the chat at every access level (US-24); it is one tap from the board (NFR-01). */}
          <Button
            ref={chatButtonRef}
            variant="secondary"
            onClick={() => (chatOpen ? closeChat() : setChatOpen(true))}
            aria-expanded={chatOpen}
            className="gap-1.5"
            data-tour="chat"
          >
            <ChatIcon />
            {t('board.projectChat')}
          </Button>
          {/* Inviting from the board takes 3 taps on any screen, without opening the menu for Members (NFR-01). */}
          {project.permissions.canManageMembers && (
            <Button variant="secondary" onClick={() => setInviting(true)}>
              {t('board.inviteMember')}
            </Button>
          )}
          {canImport && (
            <Button variant="secondary" onClick={() => setImporting(true)}>
              {t('board.importTasks')}
            </Button>
          )}
          {project.permissions.canCreateTask && (
            <Button onClick={() => setCreating(true)} disabled={!members.data} className="gap-1.5">
              <PlusIcon />
              {t('board.addTask')}
            </Button>
          )}
        </div>
      </div>

      <div>
        {(tasks.isPending || members.isPending || (!columnsReady && !columnsQuery.isError)) && <BoardSkeleton />}
        {columnsQuery.isError && !tasks.isError && (
          <ErrorState title={tc('loadError')} message={errorMessage(columnsQuery.error)} onRetry={() => columnsQuery.refetch()} />
        )}
        {tasks.isError && (
          <ErrorState title={t('board.loadError')} message={errorMessage(tasks.error)} onRetry={() => tasks.refetch()} />
        )}
        {/* The project exists and you are in it, but nobody has added a task yet. The empty lanes stay below. */}
        {tasks.data?.length === 0 && members.data && (
          <div className="mb-4">
            <Notice>
              <p className="font-semibold">{t('board.emptyTitle')}</p>
              <p className="mt-1">
                {project.permissions.canCreateTask ? t('board.emptyCanCreate') : t('board.emptyCannotCreate')}
              </p>
            </Notice>
          </div>
        )}
        {tasks.data && members.data && (
          <div className="flex flex-col gap-5">
            <FilterBar
              trailing={
                canEditColumns && (
                  <Button variant="secondary" onClick={() => setEditingColumns(true)} className="gap-1.5">
                    <ColumnsIcon />
                    {tc('edit')}
                  </Button>
                )
              }
              members={members.data.members}
              currentUserId={me.data?.id}
              filters={filters}
              onToggle={toggleFilter}
              onClear={clearFilters}
              search={search}
              onSearchChange={changeSearch}
            />
            <p role="status" className="sr-only">
              {searchText || hasFilters ? t('board.tasksShown', { shown: filteredTasks.length, total: tasks.data.length }) : ''}
            </p>
            {searchText && filteredTasks.length === 0 && tasks.data.length > 0 ? (
              <div className="rounded-[var(--radius-card)] border border-dashed border-line bg-surface p-8 text-center">
                <p className="text-body">{t('board.noSearchMatch')}</p>
                <Button variant="secondary" onClick={clearSearch} className="mt-4">
                  {t('board.clearSearch')}
                </Button>
              </div>
            ) : hasFilters && filteredTasks.length === 0 && tasks.data.length > 0 ? (
              <div className="rounded-[var(--radius-card)] border border-dashed border-line bg-surface p-8 text-center">
                <p className="text-body">{t('board.noFilterMatch')}</p>
                <Button variant="secondary" onClick={clearFilters} className="mt-4">
                  {t('board.clearFilters')}
                </Button>
              </div>
            ) : (
              <BoardColumns
                columns={columns}
                backlogLabel={backlogLabel}
                edit={columnEdit}
                tasks={filteredTasks.map(viewTask)}
                allTasks={viewTasks}
                usernames={usernames}
                onOpen={openTask}
                onMove={move}
                onCreate={project.permissions.canCreateTask ? () => setCreating(true) : undefined}
              />
            )}
          </div>
        )}
      </div>

      {/* US-20: the owner renames, reorders, adds and deletes columns in one list, then saves them together. */}
      {canEditColumns && (
        <EditColumnsDialog
          open={editingColumns}
          onClose={() => setEditingColumns(false)}
          columns={savedColumns}
          backlog={{ label: backlogLabel }}
          counts={counts}
          onRequestDelete={(column) => setColumnError(notEmptyError(column, counts[column.value] ?? 0))}
          onSave={saveColumns}
          saving={changeColumns.isPending || updateProject.isPending}
        />
      )}
      <Dialog
        open={Boolean(columnError)}
        onClose={() => setColumnError(null)}
        title={columnError?.title}
        footer={
          <Button onClick={() => setColumnError(null)} className="max-sm:basis-full">
            {tc('ok')}
          </Button>
        }
      >
        <p className="text-base text-body">{columnError?.body}</p>
      </Dialog>
      <DeleteColumnDialog
        column={deleting}
        onClose={() => setDeleting(null)}
        onConfirm={(column) => {
          setDeleting(null)
          changeColumns.mutate((api) => api.deleteColumn(column.id), {
            onSuccess: () => toast(tc('deleted', { name: column.label })),
            onError: (error) => showColumnError(error, column),
          })
        }}
      />
      {phoneRename && (
        <PhoneRenameDialog
          column={phoneRename}
          taken={columnEdit.taken}
          onClose={() => {
            setPhoneRename(null)
            if (phoneRename.fresh) columnEdit.onCancelNew(phoneRename.value)
            else setRenamingColumn(null)
          }}
          onSave={(label, look) => {
            columnEdit.onRename(phoneRename.value, label, look)
            setPhoneRename(null)
          }}
        />
      )}

      <ChatPanel
        project={project}
        open={chatOpen}
        onClose={closeChat}
        onOpenTask={openTaskFromChat}
        draftTask={chatDraft}
        onDraftUsed={() => setChatDraft(null)}
      />

      {canImport && <ImportDialog open={importing} onClose={() => setImporting(false)} projectId={project.id} />}

      {project.permissions.canManageMembers && (
        <InviteDialog open={inviting} onClose={() => setInviting(false)} projectId={project.id} backLabel={t('board.title')} />
      )}

      {members.data && (
        <>
          <CreateTaskDialog
            open={creating}
            onClose={() => setCreating(false)}
            projectId={project.id}
            members={members.data.members}
            onCreated={(task) => toast(t('board.addedToTodoToast', { title: task.title }))}
          />
          <TaskDetails
            projectName={project.name}
            taskId={openTaskId}
            projectId={project.id}
            members={members.data.members}
            usernames={usernames}
            onClose={closeTask}
            onMove={move}
            onReferenceInChat={referenceInChat}
          />
        </>
      )}
    </section>
    </BoardLanesContext.Provider>
  )
}

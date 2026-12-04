import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage, fieldError } from '../../api/errors.js'
import { useMe, useMembers, useMessages, useSendMessage, useTasks } from '../../api/hooks.js'
import Avatar from '../../components/Avatar.jsx'
import { ChatIcon, ChevronIcon, CloseIcon, SendIcon } from '../../components/icons.jsx'
import StatusIcon from '../../components/StatusIcon.jsx'
import StatusPill from '../../components/StatusPill.jsx'
import Button from '../../components/ui/Button.jsx'
import { FieldError } from '../../components/ui/Field.jsx'
import { ErrorState, LoadingState, Notice } from '../../components/ui/States.jsx'
import { dueLine, statusLabel } from '../../lib/domain.js'
import { formatClock, formatDayAndTime, formatFullDateTime } from '../../lib/format.js'
import { COVERS_PAGE_QUERY, inertOthers } from '../../lib/inertOthers.js'
import { BlockedPill } from '../board/TaskCard.jsx'
import { memberMentionAt, mentionAt, splitMentions, splitMessage, taskToken } from './taskRefs.js'

const MAX_MESSAGE_LENGTH = 2000

// Today's messages show only the time; older ones add the day.
function messageTime(value, now = new Date()) {
  const date = new Date(value)
  return date.toDateString() === now.toDateString() ? formatClock(date) : formatDayAndTime(date)
}

const MAX_SUGGESTIONS = 6

const taskCardClass =
  'group block w-full rounded-[14px] border border-line px-3.5 py-3 text-start'

function taskMetadata(task, memberNamesById) {
  if (!task) return { assigneeText: '', due: null }
  const names = (task.assigneeIds ?? [])
    .map((id) => memberNamesById?.get(id))
    .filter(Boolean)
  return {
    assigneeText: names.join(', '),
    due: dueLine(task.dueDate, task.status),
  }
}

// US-25: a referenced task card showing its label, status pill, title, assignees and due date.
// Used both in the composer preview and inside sent messages (where clicking opens the task).
function TaskReferenceCard({ taskId, message, fallbackTitle, task, memberNamesById, onOpenTask, surface = 'white' }) {
  const { t } = useTranslation('features')
  const reference = message?.references?.find((item) => item.taskId === taskId)
  const title = reference ? reference.title : (task?.title ?? fallbackTitle)
  const deleted = message ? (reference ? reference.title === null : !task) : false
  const { assigneeText, due } = taskMetadata(task, memberNamesById)
  const interactive = Boolean(onOpenTask) && !deleted
  const surfaceClass =
    surface === 'inset'
      ? `bg-surface ${interactive ? 'hover:border-surface-supporting hover:bg-nav-active/60' : ''}`
      : `bg-white shadow-[0_1px_2px_rgba(38,54,41,0.04)] ${interactive ? 'hover:border-surface-supporting' : ''}`

  if (deleted) {
    return (
      <div className={`${taskCardClass} ${surfaceClass}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium tracking-[0.04em] text-muted uppercase">{t('chat.taskTag')}</span>
        </div>
        <p className="mt-2 text-sm font-medium text-muted italic">{t('chat.deletedTask')}</p>
      </div>
    )
  }

  const content = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium tracking-[0.04em] text-muted uppercase">{t('chat.taskTag')}</span>
        <span className="flex flex-wrap items-center gap-1.5">
          {task?.isBlocked && <BlockedPill />}
          {task?.status && <StatusPill status={task.status} />}
        </span>
      </div>
      <div className="mt-2 flex items-start justify-between gap-2">
        <p className="min-w-0 text-[15px] leading-snug font-semibold text-heading [overflow-wrap:anywhere]"><bdi>{title ?? t('chat.taskTag')}</bdi></p>
        {interactive && !(assigneeText || due) && (
          <span className="mt-0.5 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 group-hover:text-heading">
            <ChevronIcon size={14} />
          </span>
        )}
      </div>
      {(assigneeText || due) && (
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
            {assigneeText && <span>{t('chat.assignedTo', { names: assigneeText })}</span>}
            {assigneeText && due && <span aria-hidden="true">•</span>}
            {due && <span className={due.overdue ? 'font-medium text-blocked' : undefined}>{due.text}</span>}
          </p>
          {interactive && (
            <span className="shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 group-hover:text-heading">
              <ChevronIcon size={14} />
            </span>
          )}
        </div>
      )}
    </>
  )

  if (!onOpenTask) {
    return <div className={`${taskCardClass} ${surfaceClass}`}>{content}</div>
  }

  return (
    <button
      type="button"
      onClick={() => onOpenTask(taskId)}
      aria-label={(task?.isBlocked ? t('chat.openTaskBlockedAria', { title: title ?? '' }) : t('chat.openTaskAria', { title: title ?? '' })).trim()}
      className={`${taskCardClass} ${surfaceClass} cursor-pointer transition-colors duration-150`}
    >
      {content}
    </button>
  )
}

// A project member named with @. A mention of the reader stands out more.
function MemberMention({ username, isMe, inverted = false }) {
  const { t } = useTranslation('features')
  const tone = inverted
    ? 'bg-white/20 text-white'
    : isMe
      ? 'bg-priority-medium-bg text-action'
      : 'bg-nav-active text-action'
  return (
    <span
      dir="ltr"
      className={`inline-block rounded px-0.5 font-semibold ${tone}`}
      title={isMe ? t('chat.mentionsYou') : undefined}
    >
      @{username}
    </span>
  )
}

// Extracts referenced task IDs for the card block above the message, and trims leading task tokens
// so attached messages read cleanly underneath the task card.
function parseMessage(text) {
  const parts = splitMessage(text)
  const taskIds = []
  const seen = new Set()
  for (const part of parts) {
    if (part.type === 'task' && !seen.has(part.taskId)) {
      seen.add(part.taskId)
      taskIds.push(part.taskId)
    }
  }
  let start = 0
  while (start < parts.length) {
    const part = parts[start]
    if (part.type === 'task') {
      start += 1
    } else if (part.type === 'text' && !part.text.trim()) {
      start += 1
    } else {
      break
    }
  }
  const bodyParts = parts.slice(start).map((part, index) =>
    index === 0 && part.type === 'text' ? { ...part, text: part.text.replace(/^\s+/, '') } : part,
  )
  const hasBody = bodyParts.some((part) => part.type !== 'text' || part.text.trim().length > 0)
  return { taskIds, bodyParts: hasBody ? bodyParts : [] }
}

function MessageBody({ parts, message, tasksById, usernames, myUsername, inverted = false }) {
  const { t } = useTranslation('features')
  return splitMentions(parts, usernames).map((part, index) => {
    if (part.type === 'text') return part.text
    if (part.type === 'member') {
      return <MemberMention key={index} username={part.username} isMe={part.username === myUsername} inverted={inverted} />
    }
    const reference = message.references?.find((item) => item.taskId === part.taskId)
    const task = tasksById?.get(part.taskId)
    const title = reference ? reference.title : task?.title
    const deleted = reference ? reference.title === null : tasksById ? !task : false
    return (
      <span key={index} className={deleted ? 'italic text-muted' : inverted ? 'font-semibold text-white' : 'font-medium text-heading'}>
        {deleted ? t('chat.deletedTask') : (title ?? t('chat.taskTag'))}
      </span>
    )
  })
}

function ChatMessage({ message, mine, tasksById, memberNamesById, usernames, myUsername, onOpenTask }) {
  const { t } = useTranslation('features')
  const { taskIds, bodyParts } = parseMessage(message.text)

  return (
    <li className={`flex flex-col gap-1.5 ${mine ? 'items-end' : 'items-start'}`}>
      <p className={`flex flex-wrap items-baseline gap-x-2 px-1 text-xs ${mine ? 'justify-end' : ''}`}>
        <span className="font-semibold text-heading">
          <bdi>{message.authorUsername}</bdi>
          {mine && <span className="font-normal text-muted">{t('chat.youSuffix')}</span>}
        </span>
        <time dateTime={message.createdAt} title={formatFullDateTime(message.createdAt)} className="text-muted">
          {messageTime(message.createdAt)}
        </time>
      </p>
      {taskIds.length > 0 ? (
        <div
          className={`flex w-full flex-col gap-2.5 rounded-[18px] border p-2.5 shadow-[0_1px_2px_rgba(38,54,41,0.04)] ${
            mine ? 'border-action/20 bg-nav-active' : 'border-line bg-white'
          }`}
        >
          {taskIds.map((taskId) => (
            <TaskReferenceCard
              key={taskId}
              taskId={taskId}
              message={message}
              task={tasksById?.get(taskId)}
              memberNamesById={memberNamesById}
              onOpenTask={onOpenTask}
              surface={mine ? 'white' : 'inset'}
            />
          ))}
          {bodyParts.length > 0 && (
            <p dir="auto" className="px-1 text-sm leading-relaxed whitespace-pre-wrap text-body [overflow-wrap:anywhere]">
              <MessageBody
                parts={bodyParts}
                message={message}
                tasksById={tasksById}
                usernames={usernames}
                myUsername={myUsername}
              />
            </p>
          )}
        </div>
      ) : (
        <div
          className={`max-w-[90%] rounded-[18px] px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] ${
            mine
              ? 'bg-action text-white'
              : 'border border-line bg-white text-body shadow-[0_1px_2px_rgba(38,54,41,0.04)]'
          }`}
        >
          <p dir="auto">
            <MessageBody
              parts={bodyParts}
              message={message}
              tasksById={tasksById}
              usernames={usernames}
              myUsername={myUsername}
              inverted={mine}
            />
          </p>
        </div>
      )}
    </li>
  )
}

// Enter sends, Shift+Enter starts a new line (US-24). Typing # lists the project's tasks by
// title; picking one attaches it above the input, and it is sent as a task link (US-25).
// Typing @ lists the other members; picking one puts "@username" in the box.
function Composer({ projectId, tasks, tasksById, members, memberNamesById, myUsername, inputRef, onSent, draftTask, onDraftUsed }) {
  const { t } = useTranslation(['features', 'common'])
  const send = useSendMessage(projectId)
  const [text, setText] = useState('')
  const [emptyError, setEmptyError] = useState(false)
  const [referencedTask, setReferencedTask] = useState(null)
  const [mention, setMention] = useState(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const caretAfterPick = useRef(null)
  const errorId = useId()
  const inputId = useId()
  const listId = useId()

  const suggestions = useMemo(() => {
    if (!mention) return []
    const query = mention.query.trim().toLocaleLowerCase()
    if (mention.kind === 'member') {
      if (!members) return []
      return members
        .filter((member) => member.username !== myUsername && member.username.includes(query))
        .sort((a, b) => Number(!b.username.startsWith(query)) - Number(!a.username.startsWith(query)))
        .slice(0, MAX_SUGGESTIONS)
        .map((member) => ({ id: member.userId, label: member.username, member }))
    }
    if (!tasks) return []
    return tasks
      .filter((task) => task.title.toLocaleLowerCase().includes(query))
      .slice(0, MAX_SUGGESTIONS)
      .map((task) => ({ id: task.id, label: task.title, task }))
  }, [mention, tasks, members, myUsername])
  const listOpen = Boolean(mention) && suggestions.length > 0

  useLayoutEffect(() => {
    if (caretAfterPick.current === null || !inputRef.current) return
    inputRef.current.setSelectionRange(caretAfterPick.current, caretAfterPick.current)
    caretAfterPick.current = null
  }, [text, inputRef])

  // A task sent from task details ("Reference in chat") is attached above the message box.
  const handledDraft = useRef(null)
  useEffect(() => {
    // Each draft is added once, also when React runs the effect twice in development.
    if (!draftTask || handledDraft.current === draftTask) return
    handledDraft.current = draftTask
    setReferencedTask({ taskId: draftTask.taskId, title: draftTask.title })
    setEmptyError(false)
    setMention(null)
    inputRef.current?.focus()
    onDraftUsed?.()
  }, [draftTask, onDraftUsed, inputRef])

  function updateMention(value, caret) {
    let next = mentionAt(value, caret)
    if (next) next = { ...next, kind: 'task' }
    else {
      const member = memberMentionAt(value, caret)
      next = member && { ...member, kind: 'member' }
    }
    setMention(next)
    if (next?.query !== mention?.query) setActiveIndex(0)
  }

  function pick(suggestion) {
    const label = suggestion.label
    const before = text.slice(0, mention.start)
    const after = text.slice(inputRef.current?.selectionStart ?? text.length)
    if (mention.kind === 'member') {
      const inserted = `@${label} `
      setText(before + inserted + after)
      caretAfterPick.current = before.length + inserted.length
    } else {
      const nextText = before.endsWith(' ') && after.startsWith(' ') ? before + after.slice(1) : before + after
      setText(nextText)
      setReferencedTask({ taskId: suggestion.id, title: label })
      setEmptyError(false)
      caretAfterPick.current = before.length
    }
    setMention(null)
    inputRef.current?.focus()
  }

  const serverError = send.isError ? (fieldError(send.error, 'text') ?? errorMessage(send.error)) : null
  const error = emptyError ? t('features:chat.emptyError') : serverError
  const tokenPrefix = referencedTask ? `${taskToken(referencedTask.taskId)} ` : ''
  const maxLength = MAX_MESSAGE_LENGTH - tokenPrefix.length

  function submit(event) {
    event?.preventDefault()
    if (send.isPending) return
    const trimmed = text.trim()
    if (!trimmed && !referencedTask) {
      setEmptyError(true)
      inputRef.current?.focus()
      return
    }
    const payload = referencedTask
      ? trimmed
        ? `${taskToken(referencedTask.taskId)} ${trimmed}`
        : taskToken(referencedTask.taskId)
      : trimmed
    send.mutate(payload, {
      onSuccess: () => {
        setText('')
        setReferencedTask(null)
        setMention(null)
        onSent()
      },
    })
  }

  return (
    <form onSubmit={submit} noValidate className="border-t border-line bg-white">
      {referencedTask && (
        <div className="border-b border-line bg-surface px-3 pt-2.5 pb-3 sm:px-4" aria-label={t('features:chat.referencedTaskLabel')}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-[0.04em] text-muted uppercase">{t('features:chat.referencingTask')}</span>
            <button
              type="button"
              onClick={() => {
                setReferencedTask(null)
                inputRef.current?.focus()
              }}
              className="inline-flex min-h-11 items-center rounded px-1.5 text-xs font-medium text-blocked hover:underline sm:min-h-0 sm:py-0.5"
            >
              {t('common:actions.remove')}
            </button>
          </div>
          <TaskReferenceCard
            taskId={referencedTask.taskId}
            fallbackTitle={referencedTask.title}
            task={tasksById?.get(referencedTask.taskId)}
            memberNamesById={memberNamesById}
          />
        </div>
      )}
      <div className="p-3 sm:p-4">
        <label htmlFor={inputId} className="sr-only">
          {t('features:chat.messageLabel')}
        </label>
        <div
          className={`relative flex items-end gap-2 rounded-2xl border bg-white py-1.5 pe-1.5 ps-3 transition-shadow ${
            error
              ? 'border-2 border-blocked focus-within:ring-2 focus-within:ring-blocked/20'
              : 'border-input focus-within:border-action focus-within:ring-2 focus-within:ring-action/25'
          }`}
        >
          {listOpen && (
            <ul
              id={listId}
              role="listbox"
              aria-label={mention.kind === 'member' ? t('features:chat.membersToMention') : t('features:chat.tasksToMention')}
              className="absolute inset-x-0 bottom-full z-10 mb-2 max-h-64 overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-[0_12px_24px_rgba(38,54,41,0.16)]"
            >
              {suggestions.map((suggestion, index) => (
                <li
                  key={suggestion.id}
                  id={`${listId}-${suggestion.id}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  // mousedown, not click, so the message box keeps focus and its caret.
                  onMouseDown={(event) => {
                    event.preventDefault()
                    pick(suggestion)
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm text-body ${index === activeIndex ? 'bg-nav-active' : ''}`}
                >
                  {suggestion.member && <Avatar username={suggestion.label} size="sm" />}
                  {suggestion.task && <StatusIcon status={suggestion.task.status} />}
                  <span className="min-w-0 flex-1 truncate"><bdi>{suggestion.label}</bdi></span>
                  {suggestion.task && (
                    <span className="shrink-0 text-xs text-muted">{statusLabel(suggestion.task.status)}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <textarea
            ref={inputRef}
            id={inputId}
            dir="auto"
            rows={1}
            value={text}
            maxLength={maxLength}
            placeholder={referencedTask ? t('features:chat.placeholderWithTask') : t('features:chat.placeholder')}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            aria-controls={listOpen ? listId : undefined}
            aria-activedescendant={listOpen ? `${listId}-${suggestions[activeIndex]?.id}` : undefined}
            onChange={(event) => {
              setText(event.target.value)
              updateMention(event.target.value, event.target.selectionStart)
              if (emptyError) setEmptyError(false)
              if (send.isError) send.reset()
            }}
            onSelect={(event) => updateMention(event.currentTarget.value, event.currentTarget.selectionStart)}
            onBlur={() => setMention(null)}
            onKeyDown={(event) => {
              if (listOpen) {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault()
                  const step = event.key === 'ArrowDown' ? 1 : -1
                  setActiveIndex((index) => (index + step + suggestions.length) % suggestions.length)
                  return
                }
                if ((event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  pick(suggestions[activeIndex])
                  return
                }
                if (event.key === 'Escape') {
                  // Closes the list only; a second Esc closes the chat.
                  event.stopPropagation()
                  setMention(null)
                  return
                }
              }
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event)
            }}
            className="max-h-32 min-h-9 w-full resize-none bg-transparent py-2 text-base text-body placeholder:text-muted focus-visible:outline-none sm:text-sm"
          />
          <Button type="submit" size="icon" loading={send.isPending} aria-label={t('features:chat.sendMessage')} className="rounded-xl sm:size-9">
            {!send.isPending && <SendIcon />}
          </Button>
        </div>
        {error && (
          <div className="mt-2">
            <FieldError id={errorId} role="alert">
              {error}
            </FieldError>
          </div>
        )}
      </div>
    </form>
  )
}

// US-24: the project chat. An end-side panel on desktop and the full screen on phones
// (docs/ui-ux-guidelines.md, Project chat). Every member can read and send at every access level.
export default function ChatPanel({ project, open, onClose, onOpenTask, draftTask, onDraftUsed }) {
  const { t } = useTranslation('features')
  const messages = useMessages(project.id, { enabled: open })
  const me = useMe()
  // The board already loads every task of the project; the chat reuses that list (US-25).
  const tasks = useTasks(project.id)
  const tasksById = useMemo(() => (tasks.data ? new Map(tasks.data.map((task) => [task.id, task])) : null), [tasks.data])
  // @mentions are shown only for the project's members.
  const members = useMembers(project.id)
  const usernames = useMemo(
    () => (members.data ? new Set(members.data.members.map((member) => member.username.toLowerCase())) : null),
    [members.data],
  )
  const memberNamesById = useMemo(
    () => (members.data ? new Map(members.data.members.map((member) => [member.userId, member.username])) : null),
    [members.data],
  )
  const myUsername = me.data?.username
  const titleId = useId()
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const stickToBottom = useRef(true)
  const panelRef = useRef(null)
  // On a phone the chat covers the whole page, so it acts as a modal dialog there: the page behind
  // is inert until it closes (review M10). On a desktop it sits beside the board, which stays usable.
  const [coversPage, setCoversPage] = useState(() => window.matchMedia?.(COVERS_PAGE_QUERY).matches ?? false)
  useEffect(() => {
    const query = window.matchMedia?.(COVERS_PAGE_QUERY)
    if (!query) return undefined
    const onChange = () => setCoversPage(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  useEffect(() => {
    if (!open || !coversPage || !panelRef.current) return undefined
    return inertOthers(panelRef.current)
  }, [open, coversPage])

  // Opening the chat puts the cursor in the message box.
  useEffect(() => {
    if (open) {
      stickToBottom.current = true
      inputRef.current?.focus()
    }
  }, [open])

  // New messages scroll into view, unless the reader has scrolled up to older ones.
  const count = messages.data?.length ?? 0
  useLayoutEffect(() => {
    const list = listRef.current
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight
  }, [count, open])

  if (!open) return null

  function onScroll() {
    const list = listRef.current
    stickToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 48
  }

  return (
    <aside
      ref={panelRef}
      role={coversPage ? 'dialog' : undefined}
      aria-modal={coversPage ? 'true' : undefined}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose()
        }
      }}
      className="fixed inset-0 z-50 flex flex-col bg-surface lg:inset-y-0 lg:end-0 lg:start-auto lg:z-40 lg:w-[380px] lg:border-s lg:border-line lg:shadow-[-8px_0_24px_rgba(20,31,23,0.08)] rtl:lg:shadow-[8px_0_24px_rgba(20,31,23,0.08)]"
    >
      <header className="flex items-center gap-3 border-b border-line bg-white px-4 py-3">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-nav-active text-heading">
          <ChatIcon />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-base font-semibold text-heading">
            {t('chat.title')}
          </h2>
          <p className="truncate text-xs text-muted"><bdi>{project.name}</bdi></p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('chat.closeChat')}
          className="-me-1 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-heading hover:bg-surface lg:size-9"
        >
          <CloseIcon />
        </button>
      </header>

      <div ref={listRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {messages.isPending && <LoadingState label={t('chat.loading')} />}
        {messages.isError && !messages.data && (
          <ErrorState title={t('chat.loadError')} message={errorMessage(messages.error)} onRetry={() => messages.refetch()} />
        )}
        {messages.data?.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
            <p className="text-base font-semibold text-heading">{t('chat.empty')}</p>
          </div>
        )}
        {messages.data?.length > 0 && (
          <div role="log" aria-label={t('chat.messagesLabel')}>
            <ol className="flex flex-col gap-4">
              {messages.data.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  mine={message.authorId === me.data?.id}
                  tasksById={tasksById}
                  memberNamesById={memberNamesById}
                  usernames={usernames}
                  myUsername={myUsername}
                  onOpenTask={onOpenTask}
                />
              ))}
            </ol>
          </div>
        )}
      </div>

      {/* A refresh failed after messages were shown: keep them and say new ones may be late. */}
      {messages.isRefetchError && messages.data && (
        <div className="px-4 pb-2">
          <Notice tone="warning">{t('chat.refreshFailed')}</Notice>
        </div>
      )}

      <Composer
        projectId={project.id}
        tasks={tasks.data}
        tasksById={tasksById}
        members={members.data?.members}
        memberNamesById={memberNamesById}
        myUsername={myUsername}
        inputRef={inputRef}
        draftTask={draftTask}
        onDraftUsed={onDraftUsed}
        onSent={() => {
          stickToBottom.current = true
        }}
      />
    </aside>
  )
}

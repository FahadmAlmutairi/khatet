import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { errorMessage } from '../../api/errors.js'
import { useMarkAllNotificationsRead, useMarkNotificationRead, useRespondToInvitation } from '../../api/hooks.js'
import { Spinner } from '../../components/ui/Button.jsx'
import Dialog from '../../components/ui/Dialog.jsx'
import { useToast } from '../../components/ui/toastContext.js'
import { ArrowLeftIcon, ChatIcon, MembersIcon, ReportIcon, TaskCheckIcon } from '../../components/icons.jsx'
import { notificationTime } from '../../lib/domain.js'

// Figma: desktop "Notifications / Panel / Populated" (1035:1912) drops down under the bell;
// mobile "Notifications / Mobile / Populated" (741:2) fills the screen.
// States from "Notifications / Desktop / Supporting States" (305:673).

const smallButton = 'inline-flex h-11 items-center justify-center rounded-lg px-4 text-sm font-medium lg:h-9 lg:px-[14px] lg:text-label'
// On Home the buttons keep the full 44px height and 14px labels (Figma: Home, pending invitation).
const largeButton = 'inline-flex h-11 items-center justify-center rounded-control px-4 text-sm font-medium'

// Decline comes first and Accept last, so the main action sits at the end of the row.
export function InvitationActions({ notification, size = 'small', className = 'flex gap-2' }) {
  const { t } = useTranslation('shell')
  const respond = useRespondToInvitation()
  const toast = useToast()

  if (notification.invitationStatus !== 'PENDING') {
    return (
      <p data-motion="enter" className="text-sm text-muted lg:text-nav">
        {notification.invitationStatus === 'ACCEPTED' ? t('notifications.joined') : t('notifications.declined')}
      </p>
    )
  }

  function answer(accept) {
    respond.mutate(
      { invitationId: notification.invitationId, accept },
      {
        onSuccess: () =>
          toast(
            accept
              ? t('notifications.joinedToast', { project: notification.projectName })
              : t('notifications.declinedToast', { project: notification.projectName }),
          ),
        onError: (error) => toast(errorMessage(error), 'error'),
      },
    )
  }

  const busy = respond.isPending
  const button = size === 'large' ? largeButton : smallButton
  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => answer(false)}
        disabled={busy}
        className={`${button} border border-line bg-white text-heading hover:bg-surface disabled:cursor-not-allowed disabled:text-muted`}
      >
        {t('notifications.decline')}
      </button>
      <button
        type="button"
        onClick={() => answer(true)}
        disabled={busy}
        aria-busy={(busy && respond.variables?.accept) || undefined}
        className={`${button} gap-2 bg-action text-white hover:bg-heading disabled:cursor-not-allowed`}
      >
        {busy && respond.variables?.accept && <Spinner />}
        {t('notifications.accept')}
      </button>
    </div>
  )
}

function UnreadDot({ className }) {
  return <span aria-hidden="true" className={`shrink-0 rounded-full bg-attention ${className}`} />
}

function NotificationItem({ notification, onOpenTask, onOpenReport, onOpenChat }) {
  const { t } = useTranslation('shell')
  const isInvitation = notification.type === 'INVITATION'
  // US-32: an automatic AI report is ready for the owner.
  const isReport = notification.type === 'REPORT_READY'
  const isMention = notification.type === 'CHAT_MENTION'
  const opensTask = !isInvitation && !isReport && !isMention && notification.taskTitle
  const title = isInvitation
    ? t('notifications.invitationTitle')
    : isReport
      ? t('notifications.reportTitle')
      : isMention
        ? t('notifications.mentionTitle')
        : t('notifications.taskAssignedTitle')
  const body = isInvitation
    ? t('notifications.invitationBody', { actor: notification.actorUsername, project: notification.projectName })
    : isReport
      ? t('notifications.reportBody', { project: notification.projectName })
      : isMention
        ? t('notifications.mentionBody', { actor: notification.actorUsername, project: notification.projectName })
        : notification.taskTitle
          ? t('notifications.taskAssignedBody', { actor: notification.actorUsername, task: notification.taskTitle, project: notification.projectName })
          : t('notifications.taskDeletedBody', { actor: notification.actorUsername, project: notification.projectName })
  const time = notificationTime(notification.createdAt)

  const copy = (
    <>
      <span className="flex items-start justify-between gap-3">
        <span className="flex items-center gap-1.5">
          {!notification.read && <UnreadDot className="hidden size-[7px] lg:block" />}
          {/* A read item drops to a regular grey title, so unread ones stand out. */}
          <span className={`text-[15px] leading-[18px] lg:text-sm lg:leading-[17px] ${notification.read ? 'font-normal text-muted' : 'font-semibold text-body'}`}>
            {title}
          </span>
          {!notification.read && <span className="sr-only">{t('notifications.unreadItemSr')}</span>}
        </span>
        <span className="hidden shrink-0 text-xs leading-[15px] text-nav lg:block">{time.short}</span>
      </span>
      <span className="block text-[15px] leading-[1.4] text-muted lg:text-label lg:text-nav">{body}</span>
      <span className="block text-label whitespace-pre-wrap text-action lg:hidden">
        {time.long}
        {'  ·  '}
        {notification.projectName}
      </span>
    </>
  )

  return (
    <li
      className={`row-hover flex items-start gap-3 rounded-card border border-line p-[14px] lg:gap-[11px] lg:rounded-none lg:border-0 lg:border-b lg:px-[15px] lg:py-[14px] ${
        notification.read ? 'lg:bg-white' : 'bg-white lg:bg-[#f9fbf8]'
      }`}
    >
      {notification.read ? <span aria-hidden="true" className="size-2 shrink-0 lg:hidden" /> : <UnreadDot className="mt-1 size-2 lg:hidden" />}
      <span aria-hidden="true" className={`hidden size-9 shrink-0 items-center justify-center rounded-control bg-nav-active lg:flex ${isInvitation ? 'text-nav' : 'text-action'}`}>
        {isInvitation ? <MembersIcon /> : isReport ? <ReportIcon /> : isMention ? <ChatIcon /> : <TaskCheckIcon />}
      </span>
      <div className={`flex min-w-0 flex-1 flex-col ${isInvitation ? 'gap-[5px] lg:gap-1.5' : 'gap-[5px] lg:gap-1'}`}>
        {opensTask || isReport || isMention ? (
          <button
            type="button"
            onClick={() => (isReport ? onOpenReport(notification) : isMention ? onOpenChat(notification) : onOpenTask(notification))}
            className="flex w-full flex-col gap-[5px] text-start lg:gap-1"
          >
            {copy}
          </button>
        ) : (
          <div className="flex flex-col gap-[5px] lg:gap-1.5">{copy}</div>
        )}
        {isInvitation && <InvitationActions notification={notification} />}
      </div>
    </li>
  )
}

function PanelState({ role, title, children, action }) {
  return (
    <div role={role} className="flex min-h-[218px] flex-col items-center justify-center gap-2.5 px-7 py-6 text-center">
      {children}
      <p className="text-base font-semibold text-body">{title}</p>
      {action}
    </div>
  )
}

const stateText = 'max-w-[340px] text-sm text-muted lg:text-nav'
const stateButton = 'inline-flex h-11 items-center rounded-control px-[18px] text-label font-medium'

function CaughtUpBadge() {
  return (
    <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-nav-active text-xl font-semibold text-action">
      ✓
    </span>
  )
}

// N1: newest first, split into Today and Earlier by the viewer's local date.
function groupByDay(items, t) {
  const today = new Date().toDateString()
  const groups = [
    { key: 'today', label: t('shell:notifications.today'), items: items.filter((item) => new Date(item.createdAt).toDateString() === today) },
    { key: 'earlier', label: t('shell:notifications.earlier'), items: items.filter((item) => new Date(item.createdAt).toDateString() !== today) },
  ]
  return groups.filter((group) => group.items.length > 0)
}

export default function NotificationsPanel({ open, onClose, query }) {
  const { t } = useTranslation(['shell', 'common'])
  const navigate = useNavigate()
  const markRead = useMarkNotificationRead()
  const markAll = useMarkAllNotificationsRead()
  const toast = useToast()
  const titleId = useId()
  const [filter, setFilter] = useState('ALL')

  function openTask(notification) {
    if (!notification.read) markRead.mutate(notification.id)
    onClose()
    navigate(`/projects/${notification.projectId}/board?task=${notification.taskId}`)
  }

  function openReport(notification) {
    if (!notification.read) markRead.mutate(notification.id)
    onClose()
    navigate(`/projects/${notification.projectId}/report`)
  }

  function openChat(notification) {
    if (!notification.read) markRead.mutate(notification.id)
    onClose()
    navigate(`/projects/${notification.projectId}/board?chat=1`)
  }

  const items = query.data?.items ?? []
  const unread = query.data?.unreadCount ?? 0
  const shown = filter === 'UNREAD' ? items.filter((item) => !item.read) : items

  function markAllRead() {
    const ids = items.filter((item) => !item.read).map((item) => item.id)
    markAll.mutate(ids, { onError: (error) => toast(errorMessage(error), 'error') })
  }

  function tabClass(active) {
    return `inline-flex h-11 items-center justify-center rounded-[10px] border text-[15px] lg:h-7 lg:text-label lg:w-auto lg:rounded-lg lg:border-0 lg:px-[14px] ${
      active
        ? 'border-action bg-action text-white lg:bg-white lg:font-semibold lg:text-body'
        : 'border-line bg-white text-body lg:bg-transparent lg:text-muted'
    }`
  }

  return (
    <Dialog open={open} onClose={onClose} variant="popover" labelledBy={titleId}>
      <div className="flex min-h-full flex-col lg:min-h-0">
        <div className="flex h-16 shrink-0 items-center bg-white px-5 lg:hidden">
          <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-action">
            <ArrowLeftIcon />
            {t('common:actions.back')}
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-3 px-5 py-[18px] lg:gap-0 lg:p-0">
          <div className="grid grid-cols-[1fr_auto] items-center gap-3 lg:border-b lg:border-line lg:bg-white lg:px-[18px] lg:pt-[18px] lg:pb-[14px]">
            <h2 id={titleId} className="col-span-2 flex items-center gap-[7px] text-[26px] font-bold text-body lg:col-span-1 lg:col-start-1 lg:row-start-1 lg:text-[17px] lg:font-semibold">
              {t('shell:notifications.title')}
              {unread > 0 && (
                <span className="hidden rounded-full bg-priority-high-bg px-[7px] py-0.5 text-xs font-semibold text-priority-high-text lg:inline-block">
                  {unread}
                  <span className="sr-only">{t('shell:notifications.unreadSr')}</span>
                </span>
              )}
            </h2>
            <div role="group" aria-label={t('shell:notifications.showLabel')} className="flex gap-2 lg:col-span-2 lg:row-start-2 lg:w-fit lg:gap-1 lg:rounded-[10px] lg:bg-[#f2f5f1] lg:p-1">
              <button type="button" aria-pressed={filter === 'ALL'} onClick={() => setFilter('ALL')} className={`min-w-[76px] px-3 ${tabClass(filter === 'ALL')}`}>
                {t('shell:notifications.all')}
              </button>
              <button type="button" aria-pressed={filter === 'UNREAD'} onClick={() => setFilter('UNREAD')} className={`min-w-[122px] px-3 ${tabClass(filter === 'UNREAD')}`}>
                <span aria-hidden="true">{t('shell:notifications.unreadCount', { count: unread })}</span>
                <span className="sr-only">{t('shell:notifications.unreadCountSr', { count: unread })}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unread === 0 || markAll.isPending}
              className="inline-flex h-11 items-center justify-center rounded-lg px-2 text-sm font-medium text-action underline underline-offset-2 hover:text-heading disabled:cursor-not-allowed disabled:text-muted disabled:no-underline lg:col-start-2 lg:row-start-1 lg:h-10 lg:px-1 lg:text-label"
            >
              {t('shell:notifications.markAllRead')}
            </button>
          </div>

          {query.isPending && (
            <PanelState
              role="status"
              title={t('shell:notifications.loadingTitle')}
              action={
                <>
                  <p className={stateText}>{t('shell:notifications.loadingBody')}</p>
                  <span aria-hidden="true" className="h-[7px] w-[230px] rounded-full bg-line" />
                  <span aria-hidden="true" className="h-[7px] w-[190px] rounded-full bg-line" />
                  <span aria-hidden="true" className="h-[7px] w-[250px] rounded-full bg-line" />
                </>
              }
            />
          )}
          {query.isError && (
            <PanelState
              role="alert"
              title={t('shell:notifications.errorTitle')}
              action={
                <>
                  <p className={stateText}>{t('shell:notifications.errorBody')}</p>
                  <button type="button" onClick={() => query.refetch()} className={`${stateButton} bg-action text-white hover:bg-heading`}>
                    {t('common:actions.tryAgain')}
                  </button>
                </>
              }
            />
          )}
          {query.isSuccess && items.length === 0 && (
            <PanelState title={t('shell:notifications.emptyTitle')} action={<p className={stateText}>{t('shell:notifications.emptyBody')}</p>}>
              <CaughtUpBadge />
            </PanelState>
          )}
          {query.isSuccess && items.length > 0 && shown.length === 0 && (
            <PanelState
              title={t('shell:notifications.noUnreadTitle')}
              action={
                <>
                  <p className={stateText}>{t('shell:notifications.noUnreadBody')}</p>
                  <button type="button" onClick={() => setFilter('ALL')} className={`${stateButton} border border-line bg-[#e8eee5] text-body hover:bg-nav-active`}>
                    {t('common:actions.viewAll')}
                  </button>
                </>
              }
            >
              <CaughtUpBadge />
            </PanelState>
          )}
          {groupByDay(shown, t).map((group) => (
            <section key={group.key} aria-labelledby={`${titleId}-${group.key}`} className="flex flex-col gap-3 lg:gap-0">
              <h3
                id={`${titleId}-${group.key}`}
                className="text-label leading-4 font-semibold text-muted lg:border-b lg:border-line lg:bg-surface lg:px-[15px] lg:py-2.5 lg:font-medium"
              >
                {group.label}
              </h3>
              <ul className="list-enter flex flex-col gap-3 lg:gap-0">
                {group.items.map((notification) => (
                  <NotificationItem key={notification.id} notification={notification} onOpenTask={openTask} onOpenReport={openReport} onOpenChat={openChat} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </Dialog>
  )
}

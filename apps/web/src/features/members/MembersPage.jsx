import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useOutletContext } from 'react-router'
import { apiReady } from '../../api/config.js'
import { errorMessage } from '../../api/errors.js'
import { useDocumentTitle } from '../../app/pageMeta.js'
import {
  useCancelInvitation,
  useLeaveProject,
  useMe,
  useMembers,
  useRemoveMember,
  useUpdateMemberAccess,
} from '../../api/hooks.js'
import Avatar from '../../components/Avatar.jsx'
import { ChevronIcon } from '../../components/icons.jsx'
import Button from '../../components/ui/Button.jsx'
import Dialog, { MobileBackBar } from '../../components/ui/Dialog.jsx'
import { MemberRowsSkeleton } from '../../components/ui/Skeleton.jsx'
import { ErrorState } from '../../components/ui/States.jsx'
import { useToast } from '../../components/ui/toastContext.js'
import { formatShortDate, taskAccessHelp, taskAccessLabel } from '../../lib/domain.js'
import InviteDialog from './InviteDialog.jsx'

// Figma: owner 211:198, member 216:199, access window 219:327, invite window 220:344;
// mobile list 737:2, manage access 900:691.

const ACCESS_VALUES = ['VIEW_ONLY', 'EDIT_ASSIGNED', 'EDIT_ALL']

// US-10: the owner picks one of three access levels; saving applies it at once.
function AccessDialog({ member, projectId, onClose, onRemove }) {
  const { t } = useTranslation(['features', 'common'])
  const update = useUpdateMemberAccess(projectId)
  const toast = useToast()
  const [picked, setPicked] = useState(null)
  const id = useId()
  const value = picked ?? member?.taskAccess

  function close() {
    setPicked(null)
    onClose()
  }

  function save(event) {
    event.preventDefault()
    const { userId, taskAccess: previous } = member
    update.mutate(
      { userId, taskAccess: value },
      {
        onSuccess: (updated) => {
          close()
          if (updated.taskAccess === previous) return
          toast(
            t('features:members.accessUpdatedToast', {
              username: updated.username,
              access: taskAccessLabel(updated.taskAccess),
            }),
            'info',
            {
              onUndo: () =>
                update.mutate({ userId, taskAccess: previous }, { onError: (error) => toast(errorMessage(error), 'error') }),
            },
          )
        },
        onError: (error) => toast(errorMessage(error), 'error'),
      },
    )
  }

  return (
    <Dialog open={Boolean(member)} onClose={close} variant="page" width={500} labelledBy={`${id}-title`}>
      {member && (
        <>
          <MobileBackBar label={t('features:members.title')} onBack={close} />
          <form onSubmit={save} className="flex flex-col px-5 pt-3 pb-6 sm:px-6 sm:pt-6">
            <p className="hidden text-xs font-semibold text-muted uppercase sm:block">{t('features:members.taskAccessEyebrow')}</p>
            <h2 id={`${id}-title`} className="text-[26px] font-bold text-body sm:mt-2 sm:text-[22px] sm:font-semibold">
              <span className="sm:hidden">{t('features:members.manageAccess')}</span>
              <span className="sr-only sm:not-sr-only">
                <span className="sm:hidden"> </span><bdi>{member.username}</bdi>
              </span>
            </h2>
            <p className="mt-3 text-[15px] font-semibold text-body sm:hidden">
              <bdi>{member.username}</bdi> · {t('common:role.teamMember')}
            </p>
            <fieldset className="mt-4 flex flex-col gap-3 sm:mt-6">
              <legend className="sr-only">{t('features:members.taskAccessLegend', { username: member.username })}</legend>
              {ACCESS_VALUES.map((optionValue) => {
                const checked = value === optionValue
                return (
                  <label
                    key={optionValue}
                    className={`flex cursor-pointer gap-3 rounded-[10px] border px-4 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
                      checked ? 'border-[#668a66] bg-nav-active' : 'border-line bg-white hover:bg-surface'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`${id}-access`}
                      value={optionValue}
                      checked={checked}
                      onChange={() => setPicked(optionValue)}
                      aria-describedby={`${id}-${optionValue}-help`}
                      className="mt-px size-[18px] shrink-0 accent-action"
                    />
                    <span className="flex flex-col gap-0.5">
                      <span className="text-[15px] leading-[19px] font-semibold text-body">
                        {taskAccessLabel(optionValue)}
                        {optionValue === 'EDIT_ASSIGNED' && ` · ${t('features:members.defaultTag')}`}
                      </span>
                      <span id={`${id}-${optionValue}-help`} className="text-label leading-4 text-muted">
                        {taskAccessHelp(optionValue)}
                      </span>
                    </span>
                  </label>
                )
              })}
            </fieldset>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {/* Removing sits here, away from the list, so it is never one stray tap away. */}
              {onRemove && (
                <button
                  type="button"
                  onClick={() => {
                    close()
                    onRemove(member)
                  }}
                  className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-blocked hover:bg-priority-high-bg max-sm:order-last max-sm:w-full max-sm:justify-center sm:me-auto sm:min-h-10"
                >
                  {t('features:members.removeFromProject')}
                </button>
              )}
              <Button variant="secondary" onClick={close} className="max-sm:hidden">
                {t('common:actions.cancel')}
              </Button>
              <Button type="submit" loading={update.isPending} fullOnPhone>
                {t('features:members.saveAccess')}
              </Button>
            </div>
          </form>
        </>
      )}
    </Dialog>
  )
}

const columns = 'lg:grid lg:grid-cols-[minmax(0,400fr)_170px_minmax(0,370fr)_150px] lg:items-center'

function MemberRow({ member, isOwner, isYou, onManage, onLeave }) {
  const { t } = useTranslation(['features', 'common'])
  const owner = member.role === 'OWNER'
  const access = owner ? t('features:members.fullAccess') : taskAccessLabel(member.taskAccess)
  return (
    <li
      className={`row-hover flex min-h-16 items-center gap-3 rounded-card border border-line bg-white px-[14px] py-3 lg:h-[78px] lg:gap-0 lg:rounded-none lg:border-0 lg:border-b lg:px-5 lg:py-0 ${columns}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar username={member.username} size="lg" />
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[15px] leading-5 font-semibold text-body lg:text-sm"><bdi>{member.username}</bdi></span>
            {isYou && <span className="shrink-0 rounded-full bg-[#f1f3f0] px-2 py-0.5 text-xs font-medium text-body">{t('features:members.you')}</span>}
          </p>
          <p className="text-xs text-muted lg:hidden">
            {owner ? t('features:members.ownerMobileMeta') : t('features:members.memberMobileMeta', { access })}
          </p>
        </div>
      </div>
      <div className="hidden lg:block">
        <span
          className={`inline-flex rounded-full px-2.5 text-xs leading-4 font-medium text-body ${
            owner ? 'bg-[#e8f0e5] py-2' : 'border border-line py-[7px]'
          }`}
        >
          {owner ? t('common:role.projectOwner') : t('common:role.teamMember')}
        </span>
      </div>
      <p className="hidden text-sm text-muted lg:block">{access}</p>
      <div className="flex justify-end gap-1">
        {isOwner && !owner && (
          <button
            type="button"
            onClick={() => onManage(member)}
            aria-label={t('features:members.manageAccessFor', { username: member.username })}
            className="inline-flex size-11 items-center justify-center rounded-full text-body hover:bg-surface lg:h-10 lg:w-auto lg:border lg:border-line lg:px-3.5 lg:text-xs lg:font-medium lg:whitespace-nowrap"
          >
            <span className="lg:hidden">
              <ChevronIcon />
            </span>
            <span aria-hidden="true" className="hidden lg:inline">
              {t('features:members.manageAccess')}
            </span>
          </button>
        )}
        {!isOwner && isYou && onLeave && (
          <button
            type="button"
            onClick={() => onLeave(member)}
            aria-label={t('features:members.leaveProject')}
            className="inline-flex min-h-11 items-center justify-center rounded-full px-2 text-xs font-medium text-blocked hover:bg-priority-high-bg lg:px-2.5"
          >
            {t('features:members.leaveProject')}
          </button>
        )}
      </div>
    </li>
  )
}

// A 409 ONLY_ASSIGNEE answer lists the tasks that have nobody else assigned, as links to them (review M8).
function MemberActionError({ error, projectId }) {
  const tasks = (error?.fieldErrors ?? []).filter((item) => item.field === 'tasks')
  return (
    <div role="alert" className="flex flex-col gap-1.5 text-sm text-blocked">
      <p>{errorMessage(error)}</p>
      {tasks.length > 0 && (
        <ul className="list-disc ps-5 text-body">
          {tasks.map((task) => (
            <li key={task.taskId ?? task.message}>
              {task.taskId ? (
                <Link to={`/projects/${projectId}/board?task=${task.taskId}`} className="underline underline-offset-2 hover:text-heading">
                  {task.message}
                </Link>
              ) : (
                task.message
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Invitations not yet answered, with a way to withdraw each one. Only the owner sees them (review M7).
function PendingInvitations({ invitations, projectId }) {
  const { t } = useTranslation('features')
  const cancel = useCancelInvitation(projectId)
  const toast = useToast()
  if (!invitations.length) return null

  function withdraw(invitation) {
    cancel.mutate(invitation.id, {
      onSuccess: () => toast(t('members.invitationCancelledToast', { username: invitation.username })),
      onError: (error) => toast(errorMessage(error), 'error'),
    })
  }

  return (
    <section aria-labelledby="pending-invitations" className="mt-8 flex flex-col gap-3">
      <h2 id="pending-invitations" className="text-base font-semibold text-body">
        {t('members.pendingTitle', { count: invitations.length })}
      </h2>
      <ul className="list-enter flex flex-col gap-2.5">
        {invitations.map((invitation) => (
          <li
            key={invitation.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-white px-4 py-3"
          >
            <span className="flex min-w-0 items-center gap-3">
              <Avatar username={invitation.username} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-semibold text-body"><bdi>{invitation.username}</bdi></span>
                <span className="text-xs text-muted">
                  {t('members.invitedDate', { date: formatShortDate(invitation.createdAt) })}
                </span>
              </span>
            </span>
            <Button
              variant="secondary"
              loading={cancel.isPending && cancel.variables === invitation.id}
              onClick={() => withdraw(invitation)}
              aria-label={t('members.cancelInvitationFor', { username: invitation.username })}
            >
              {t('members.cancelInvitation')}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function RemoveMemberDialog({ member, projectId, onClose }) {
  const { t } = useTranslation(['features', 'common'])
  const remove = useRemoveMember(projectId)
  const toast = useToast()

  function confirm() {
    remove.mutate(member.userId, {
      onSuccess: () => {
        onClose()
        toast(t('features:members.removedToast', { username: member.username }))
      },
    })
  }

  return (
    <Dialog
      open={Boolean(member)}
      onClose={onClose}
      title={member ? t('features:members.removeTitle', { username: member.username }) : undefined}
      description={t('features:members.removeDescription')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={confirm}>
            {t('features:members.removeConfirm')}
          </Button>
        </>
      }
    >
      {remove.isError && <MemberActionError error={remove.error} projectId={projectId} />}
    </Dialog>
  )
}

function LeaveProjectDialog({ project, open, onClose }) {
  const { t } = useTranslation(['features', 'common'])
  const leave = useLeaveProject(project.id)
  const navigate = useNavigate()
  const toast = useToast()

  function confirm() {
    leave.mutate(undefined, {
      onSuccess: () => {
        onClose()
        navigate('/projects')
        toast(t('features:members.leftToast', { name: project.name }))
      },
    })
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('features:members.leaveTitle', { name: project.name })}
      description={t('features:members.leaveDescription')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="danger" loading={leave.isPending} onClick={confirm}>
            {t('features:members.leaveProject')}
          </Button>
        </>
      }
    >
      {leave.isError && <MemberActionError error={leave.error} projectId={project.id} />}
    </Dialog>
  )
}

// US-09: everyone sees the owner and members; only the owner sees the controls.
export default function MembersPage() {
  const { t } = useTranslation('features')
  const { project } = useOutletContext()
  const members = useMembers(project.id)
  const [inviting, setInviting] = useState(false)
  const [managing, setManaging] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [leaving, setLeaving] = useState(false)
  const isOwner = project.permissions.canManageMembers
  const me = useMe()
  const list = members.data?.members ?? []
  useDocumentTitle(t('members.title'), project.name)

  return (
    <section>
      {/* The main action sits beside the page title, as on Home and the board. */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-title font-bold text-body">{t('members.title')}</h1>
          {members.data && (
            <p className="text-sm text-muted">
              {t('members.memberCount', { count: list.length })}
            </p>
          )}
        </div>
        {members.data && isOwner && (
          <Button onClick={() => setInviting(true)} fullOnPhone>
            {t('members.inviteMember')}
          </Button>
        )}
      </div>

      {members.isPending && <MemberRowsSkeleton />}
      {members.isError && (
        <div className="mt-6">
          <ErrorState title={t('members.loadError')} message={errorMessage(members.error)} onRetry={() => members.refetch()} />
        </div>
      )}
      {members.data && (
        <>
          <div className="mt-6 lg:overflow-hidden lg:rounded-card lg:border lg:border-line lg:bg-white">
            <div
              aria-hidden="true"
              className={`hidden h-12 border-b border-line bg-[#f6f8f6] px-5 text-xs leading-4 font-semibold text-muted ${columns}`}
            >
              <span>{t('members.colMember')}</span>
              <span>{t('members.colRole')}</span>
              <span>{t('members.colAccess')}</span>
              <span />
            </div>
            <ul aria-label={t('members.listLabel')} data-tour="members" className="list-enter flex flex-col gap-2.5 lg:gap-0">
              {list.map((member) => (
                <MemberRow
                  key={member.userId}
                  member={member}
                  isOwner={isOwner}
                  isYou={!isOwner && member.userId === me.data?.id}
                  onManage={setManaging}
                  onLeave={apiReady.memberRemoval ? () => setLeaving(true) : undefined}
                />
              ))}
            </ul>
          </div>
          {isOwner && <PendingInvitations invitations={members.data.invitations ?? []} projectId={project.id} />}
        </>
      )}

      {isOwner && <InviteDialog open={inviting} onClose={() => setInviting(false)} projectId={project.id} />}
      {isOwner && (
        <AccessDialog
          member={managing}
          projectId={project.id}
          onClose={() => setManaging(null)}
          onRemove={apiReady.memberRemoval ? setRemoving : undefined}
        />
      )}
      {isOwner && <RemoveMemberDialog member={removing} projectId={project.id} onClose={() => setRemoving(null)} />}
      {!isOwner && <LeaveProjectDialog project={project} open={leaving} onClose={() => setLeaving(false)} />}
    </section>
  )
}

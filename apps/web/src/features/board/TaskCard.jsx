import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { defaultAnimateLayoutChanges, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AvatarStack } from '../../components/Avatar.jsx'
import { MoreIcon, OverdueIcon } from '../../components/icons.jsx'
import PriorityBadge from '../../components/PriorityBadge.jsx'
import StatusIcon from '../../components/StatusIcon.jsx'
import Menu from '../../components/ui/Menu.jsx'
import { dueLine } from '../../lib/domain.js'
import { EASE, reducedMotion } from '../../lib/motion.js'
import { moveMenuItems } from './moveMenu.jsx'
import { useBoardLanes } from './lanes.js'

export function BlockedPill() {
  const { t } = useTranslation('common')
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-priority-high-bg px-2 py-0.5 text-xs font-medium text-priority-high-text">
      <StatusIcon status="BLOCKED" />
      {t('status.blocked')}
    </span>
  )
}

// Card layout from Figma page 08, Board (324:778): title, due line, blocked pill,
// then priority on the start and assignees on the end (with the actions button on touch screens).
// Done cards sit flatter so the work still open stands out (B3).
export function TaskCardBody({
  task,
  usernames,
  onOpen,
  onMove,
  onReorder,
  canMoveUp = false,
  canMoveDown = false,
  upLabel,
  downLabel,
  isOverlay = false,
  quiet = false,
}) {
  const { t } = useTranslation('workspace')
  const lanes = useBoardLanes()
  const resolvedUpLabel = upLabel ?? t('board.moveUp')
  const resolvedDownLabel = downLabel ?? t('board.moveDown')
  // A card that has just been flagged gives one soft pulse on its red edge (not on page load).
  const wasBlocked = useRef(task.isBlocked)
  const [pulse, setPulse] = useState(false)
  useEffect(() => {
    if (task.isBlocked && !wasBlocked.current) setPulse(true)
    wasBlocked.current = task.isBlocked
  }, [task.isBlocked])
  const assignees = task.assigneeIds.map((id) => ({ id, username: usernames.get(id) ?? 'unknown' }))
  const due = dueLine(task.dueDate, task.status)

  return (
    <div
      onAnimationEnd={() => setPulse(false)}
      className={`group relative flex flex-col items-start gap-2 rounded-[var(--radius-card)] border border-line p-3 ${quiet ? 'bg-surface' : 'bg-white'} ${
        pulse ? 'blocked-pulse' : ''
      } ${
        task.isBlocked ? 'border-s-4 border-s-blocked' : ''
      } ${
        isOverlay
          ? 'shadow-[0_12px_24px_rgba(48,65,54,0.16)]'
          : `${quiet ? '' : 'shadow-[0_2px_4px_rgba(48,65,54,0.05)]'} card-lift hover:border-surface-supporting`
      }`}
    >
      {/* B2: the title and its due date read as one group. On a phone the whole card is the tap target. */}
      <div className="flex w-full flex-col gap-1">
        <h3 className="w-full">
          <button
            type="button"
            onClick={() => onOpen(task.id)}
            className="-my-0.5 line-clamp-2 w-full py-0.5 text-start text-sm leading-[21px] text-body"
          >
            <bdi>{task.title}</bdi>
          </button>
        </h3>
        {due && (
          <p className={`inline-flex items-center gap-1 text-xs font-medium leading-4 ${due.overdue ? 'text-blocked' : 'text-muted'}`}>
            {due.overdue && <OverdueIcon />}
            {due.text}
          </p>
        )}
      </div>
      {task.isBlocked && <BlockedPill />}
      <div className="flex w-full items-center justify-between">
        {task.priority ? <PriorityBadge priority={task.priority} /> : <span />}
        <div className="flex items-center gap-1.5">
          <AvatarStack users={assignees} />
          {isOverlay ? (
            <span aria-hidden="true" className="inline-flex size-11 items-center lg:size-8 justify-center rounded-lg border border-line bg-white text-heading [@media(hover:hover)_and_(pointer:fine)]:absolute [@media(hover:hover)_and_(pointer:fine)]:top-2 [@media(hover:hover)_and_(pointer:fine)]:end-2">
              <MoreIcon />
            </span>
          ) : (
            // B1: with a mouse the menu button appears on hover or focus, in the card's top-end corner,
            // so the avatars keep the end edge; touch screens always show it next to the avatars.
            <span className="[@media(hover:hover)_and_(pointer:fine)]:absolute [@media(hover:hover)_and_(pointer:fine)]:top-2 [@media(hover:hover)_and_(pointer:fine)]:end-2 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-100">
              <Menu
                label={t('board.moreActionsFor', { title: task.title })}
                buttonContent={<MoreIcon />}
                buttonClassName="inline-flex size-11 shrink-0 lg:size-8 items-center justify-center rounded-lg border border-line bg-white text-heading hover:bg-surface"
                items={[
                  ...(task.permissions.canMove && onReorder && canMoveUp
                    ? [{ key: 'up', label: resolvedUpLabel, onSelect: () => onReorder(task, -1) }]
                    : []),
                  ...(task.permissions.canMove && onReorder && canMoveDown
                    ? [{ key: 'down', label: resolvedDownLabel, onSelect: () => onReorder(task, 1) }]
                    : []),
                  ...(task.permissions.canMove ? moveMenuItems(task, onMove, { lanes }) : []),
                  { key: 'open', label: t('board.openTaskDetails'), onSelect: () => onOpen(task.id) },
                ]}
              />
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

// The whole card is draggable with a mouse or a long press. "Move to…" in the
// card menu, with Move up and Move down, is the keyboard and single-tap alternative (WCAG 2.1.1, 2.5.7).
export default function TaskCard({ task, usernames, onOpen, onMove, className = '', quiet = false, ...reorderProps }) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', status: task.status },
    disabled: !task.permissions.canMove,
    // R-1: while a card is dragged and as it lands, BoardColumns glides the cards itself (FLIP), so
    // dnd-kit only animates order changes that arrive outside a drag, such as another member's move.
    animateLayoutChanges: (args) =>
      args.isSorting || args.wasDragging ? false : defaultAnimateLayoutChanges({ ...args, wasDragging: true }),
    transition: reducedMotion() ? null : { duration: 260, easing: EASE },
  })

  function openFromCard(event) {
    if (event.target.closest('button, [role="menu"]')) return
    onOpen(task.id)
  }

  return (
    <li
      ref={setNodeRef}
      data-task-id={task.id}
      {...listeners}
      onClick={openFromCard}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`list-none ${className} ${task.permissions.canMove ? 'cursor-grab touch-manipulation' : 'cursor-pointer'} ${
        isDragging ? 'rounded-[var(--radius-card)] bg-nav-active outline-2 -outline-offset-2 outline-dashed outline-surface-supporting' : ''
      }`}
    >
      {/* B7: while dragged, the card leaves a dashed slot where it will land. The dashes are an outline,
          so the slot keeps the card's exact height and the cards below do not shift by the border. */}
      <div className={isDragging ? 'invisible' : undefined}>
        <TaskCardBody task={task} usernames={usernames} onOpen={onOpen} onMove={onMove} quiet={quiet} {...reorderProps} />
      </div>
    </li>
  )
}

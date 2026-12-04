import i18n from '../../i18n/index.js'
import StatusIcon from '../../components/StatusIcon.jsx'
import { STATUSES, statusLabel } from '../../lib/domain.js'

// The status list used by the card menu and the status button in task details (US-16).
// Choosing the current status does nothing.
export function moveMenuItems(task, onMove, { heading, note = false } = {}) {
  const resolvedHeading = heading ?? i18n.t('workspace:board.moveTo')
  return [
    { key: 'heading', heading: resolvedHeading },
    ...STATUSES.map((status) => ({
      key: status.value,
      label: statusLabel(status.value),
      icon: <StatusIcon status={status.value} />,
      current: task.status === status.value,
      onSelect: () => {
        if (task.status !== status.value) onMove(task, status.value)
      },
    })),
    ...(note
      ? [
          task.isBlocked
            ? {
                key: 'note',
                tone: 'warning',
                note: i18n.t('workspace:board.moveOutOfInProgressNote'),
              }
            : { key: 'note', note: i18n.t('workspace:board.backlogKeepsNote') },
        ]
      : []),
  ]
}

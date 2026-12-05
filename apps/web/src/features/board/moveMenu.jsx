import i18n from '../../i18n/index.js'
import { laneOf, STATUSES, statusLabel } from '../../lib/domain.js'
import { ColumnIcon } from './BoardColumnsEditor.jsx'

// The list of places used by the card menu and the status button in task details (US-16).
// US-20: `lanes` are this board's columns (see lanes.js), so added and renamed columns are
// listed too. Without them, the five statuses. Choosing the current place does nothing.
export function moveMenuItems(task, onMove, { heading, note = false, lanes } = {}) {
  const resolvedHeading = heading ?? i18n.t('workspace:board.moveTo')
  const places = lanes ?? STATUSES.map((status) => ({ ...status, label: statusLabel(status.value), builtIn: true }))
  const current = laneOf(task)
  return [
    { key: 'heading', heading: resolvedHeading },
    ...places.map((lane) => ({
      key: lane.value,
      label: lane.label,
      icon: <ColumnIcon column={lane} />,
      current: current === lane.value,
      onSelect: () => {
        if (current !== lane.value) onMove(task, lane.value)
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

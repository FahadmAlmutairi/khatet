import { laneOf, STATUSES } from '../../lib/domain.js'
import { ColumnIcon } from './BoardColumnsEditor.jsx'

const DEFAULT_LANES = STATUSES.map((status) => ({ ...status, builtIn: true }))

// The list of places used by the card menu and the status button in task details (US-16).
// US-20: `lanes` are this board's columns (see lanes.js), so added and renamed columns are
// listed too. Choosing the current place does nothing.
export function moveMenuItems(task, onMove, { heading = 'Move to', note = false, lanes = DEFAULT_LANES } = {}) {
  const current = laneOf(task)
  return [
    { key: 'heading', heading },
    ...lanes.map((lane) => ({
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
                note: 'Moving this task out of In Progress removes its Blocked flag and reason. Undo brings them back.',
              }
            : { key: 'note', note: 'Backlog keeps the task’s details and assignees.' },
        ]
      : []),
  ]
}

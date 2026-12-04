import { useTranslation } from 'react-i18next'
import { priorityLabel } from '../lib/domain.js'

const STYLES = {
  HIGH: 'bg-priority-high-bg text-priority-high-text',
  MEDIUM: 'bg-priority-medium-bg text-priority-medium-text',
  LOW: 'bg-priority-low-bg text-priority-low-text',
}

export default function PriorityBadge({ priority }) {
  const { t } = useTranslation('workspace')
  const className = STYLES[priority]
  if (!className) return null

  return (
    <span className={`inline-flex h-6 items-center rounded-full px-2 text-xs font-medium ${className}`}>
      <span className="sr-only">{t('task.priorityLabel')}: </span>
      {priorityLabel(priority)}
    </span>
  )
}

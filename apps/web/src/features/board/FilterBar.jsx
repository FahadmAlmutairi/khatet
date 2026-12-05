import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronIcon, SearchIcon } from '../../components/icons.jsx'
import { PRIORITIES, priorityLabel } from '../../lib/domain.js'

// Only one menu is open at a time, and it closes on Escape or a click outside it (review M5).
function FilterMenu({ label, options, selected, onToggle, open, onOpenChange }) {
  const { t } = useTranslation('workspace')
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    function onPointerDown(event) {
      if (!ref.current?.contains(event.target)) onOpenChange(false)
    }
    function onKeyDown(event) {
      if (event.key !== 'Escape') return
      onOpenChange(false)
      ref.current?.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onOpenChange])

  return (
    <details ref={ref} open={open} onToggle={(event) => onOpenChange(event.currentTarget.open)} className="group relative">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control border border-line bg-white px-3 text-label font-medium text-heading hover:bg-surface [&::-webkit-details-marker]:hidden">
        {label}
        {selected.size > 0 && (
          <span className="inline-flex min-w-5 justify-center rounded-full bg-nav-active px-1 text-xs">
            {selected.size}
            <span className="sr-only">{t('board.filters.selectedSr')}</span>
          </span>
        )}
        <span className="-me-0.5 inline-flex text-muted transition-transform duration-200 group-open:rotate-180">
          <ChevronIcon direction="down" size={14} />
        </span>
      </summary>
      <fieldset className="absolute start-0 z-30 mt-1.5 min-w-52 rounded-xl border border-line bg-white p-2 shadow-[0_12px_24px_rgba(38,54,41,0.16)]">
        <legend className="sr-only">{t('board.filters.filterBy', { label: label.toLowerCase() })}</legend>
        <ul className="flex flex-col gap-1">
          {options.map((option) => {
            const checked = selected.has(option.value)
            return (
              <li key={option.value}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm text-body hover:bg-surface">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(option.value)}
                    className="size-4 accent-action"
                  />
                  {option.label}
                </label>
              </li>
            )
          })}
        </ul>
      </fieldset>
    </details>
  )
}

// US-23: search by title. Esc empties the box (NFR-04); on a phone it stays in view above the
// Filter tasks button and is 44 px high (NFR-05).
function SearchBox({ value, onChange }) {
  const { t } = useTranslation('workspace')
  return (
    <div className="relative w-full sm:w-64">
      <label htmlFor="task-search" className="sr-only">
        {t('board.filters.searchLabel')}
      </label>
      <span className="pointer-events-none absolute top-1/2 start-3 -translate-y-1/2 text-muted">
        <SearchIcon />
      </span>
      <input
        id="task-search"
        type="search"
        dir="auto"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !value) return
          event.preventDefault()
          event.stopPropagation()
          onChange('')
        }}
        placeholder={t('board.filters.searchPlaceholder')}
        autoComplete="off"
        enterKeyHint="search"
        className="min-h-11 w-full rounded-control border border-line bg-white py-2 pe-3 ps-9 text-sm text-body placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
      />
    </div>
  )
}

function FilterChip({ label, onRemove }) {
  const { t } = useTranslation('workspace')
  return (
    <span className="inline-flex min-h-8 items-center gap-1 rounded-full bg-nav-active py-1 pe-1 ps-3 text-sm text-heading">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('board.filters.removeFilter', { label })}
        className="inline-flex size-7 items-center justify-center rounded-full hover:bg-white focus:bg-white"
      >
        <span aria-hidden="true">×</span>
      </button>
    </span>
  )
}

export default function FilterBar({ trailing, members, currentUserId, filters, onToggle, onClear, search = '', onSearchChange }) {
  const { t } = useTranslation('workspace')
  const assigneeOptions = members
    .map((member) => ({ value: member.userId, label: member.userId === currentUserId ? t('board.filters.me') : member.username }))
    .sort((a, b) => {
      if (a.value === currentUserId) return -1
      if (b.value === currentUserId) return 1
      return a.label.localeCompare(b.label)
    })
  const priorityOptions = PRIORITIES.map((priority) => ({ value: priority.value, label: priorityLabel(priority.value) }))
  const assigneeNames = new Map(assigneeOptions.map((option) => [option.value, option.label]))
  const activeCount = filters.assignee.size + filters.priority.size
  const hasFilters = activeCount > 0
  const [openMenu, setOpenMenu] = useState(null)
  // On a phone the menus sit behind one Filter button, so the first lane starts higher up (review M6).
  const [shownOnPhone, setShownOnPhone] = useState(false)
  const menuProps = (key) => ({
    open: openMenu === key,
    onOpenChange: (next) => setOpenMenu((current) => (next ? key : current === key ? null : current)),
  })

  return (
    <section aria-label={t('board.filters.sectionLabel')} className="flex flex-col gap-3 max-sm:gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-3 max-sm:border-0 max-sm:bg-transparent max-sm:p-0 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        {onSearchChange && <SearchBox value={search} onChange={onSearchChange} />}
        <button
          type="button"
          onClick={() => setShownOnPhone((value) => !value)}
          aria-expanded={shownOnPhone}
          aria-controls="filter-menus"
          className="flex min-h-11 items-center justify-between gap-2 rounded-control border border-line bg-white px-3 text-label font-medium text-heading sm:hidden"
        >
          <span>
            {t('board.filters.filterTasks')}
            {hasFilters && ` (${activeCount})`}
          </span>
          <span className={`inline-flex text-muted transition-transform duration-200 ${shownOnPhone ? 'rotate-180' : ''}`}>
            <ChevronIcon direction="down" size={14} />
          </span>
        </button>
        <div id="filter-menus" className={`${shownOnPhone ? 'flex' : 'hidden'} flex-wrap items-center gap-2 sm:flex`}>
          <span className="me-1 text-sm font-medium text-heading max-sm:sr-only">{t('board.filters.filterTasks')}</span>
          <FilterMenu label={t('board.filters.assignee')} options={assigneeOptions} selected={filters.assignee} onToggle={(value) => onToggle('assignee', value)} {...menuProps('assignee')} />
          <FilterMenu label={t('board.filters.priority')} options={priorityOptions} selected={filters.priority} onToggle={(value) => onToggle('priority', value)} {...menuProps('priority')} />
          {hasFilters && (
            <button type="button" onClick={onClear} className="min-h-11 rounded-control px-3 text-label font-medium text-heading underline hover:bg-surface-subtle">
              {t('board.clearFilters')}
            </button>
          )}
        </div>
        {trailing && <div className="ml-auto max-sm:hidden">{trailing}</div>}
      </div>

      {hasFilters && (
        <div className="flex flex-wrap items-center gap-2" aria-label={t('board.filters.activeFilters')}>
          {[...filters.assignee].map((value) => (
            <FilterChip key={`assignee-${value}`} label={t('board.filters.assigneeChip', { name: assigneeNames.get(value) ?? value })} onRemove={() => onToggle('assignee', value)} />
          ))}
          {[...filters.priority].map((value) => (
            <FilterChip key={`priority-${value}`} label={t('board.filters.priorityChip', { name: priorityLabel(value) })} onRemove={() => onToggle('priority', value)} />
          ))}
        </div>
      )}
    </section>
  )
}

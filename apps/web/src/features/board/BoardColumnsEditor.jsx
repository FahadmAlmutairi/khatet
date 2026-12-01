import { useEffect, useId, useRef, useState } from 'react'
import { ChevronIcon, CloseIcon, PlusIcon } from '../../components/icons.jsx'
import StatusIcon from '../../components/StatusIcon.jsx'
import Button from '../../components/ui/Button.jsx'
import Dialog, { MobileBackBar } from '../../components/ui/Dialog.jsx'
import Menu from '../../components/ui/Menu.jsx'

// Design prototype for the new US-20: editable board columns.
// Built-in columns keep their shape-coded icon; added columns get a coloured ring and a colour the owner picks.
export const COLUMN_COLOURS = [
  { value: 'blue', label: 'Blue', bar: '#6a95d6', ink: '#2a5596' },
  { value: 'violet', label: 'Violet', bar: '#9a82d4', ink: '#5b4496' },
  { value: 'coral', label: 'Coral', bar: '#e08f6d', ink: '#94452a' },
  { value: 'rose', label: 'Rose', bar: '#d77c9f', ink: '#8e3459' },
  { value: 'slate', label: 'Slate', bar: '#8a97a6', ink: '#46525f' },
]
export const colourOf = (value) => COLUMN_COLOURS.find((colour) => colour.value === value) ?? COLUMN_COLOURS[0]

export const MAX_COLUMNS = 8
export const NAME_LIMIT = 24

export function ColumnIcon({ column }) {
  if (column.builtIn) return <StatusIcon status={column.value} />
  const ink = colourOf(column.colour).ink
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="6" cy="6" r="5.25" stroke={ink} strokeWidth="1.5" />
      <path d="M6 0a6 6 0 0 1 6 6H6V0Z" fill={ink} />
    </svg>
  )
}

export function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2.5 4h11M6.5 4V2.75h3V4M4 4l.6 9.25h6.8L12 4M6.75 6.75v4M9.25 6.75v4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function PencilIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M10.5 2.75 13.25 5.5 5.5 13.25H2.75V10.5L10.5 2.75Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  )
}

export function GripIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      {[4, 8, 12].map((y) => (
        <g key={y}>
          <circle cx="6" cy={y} r="1.1" />
          <circle cx="10" cy={y} r="1.1" />
        </g>
      ))}
    </svg>
  )
}

export function ColumnsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="2.5" width="3.2" height="11" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <rect x="6.4" y="2.5" width="3.2" height="7.5" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <path d="M12.4 4.5v5M9.9 7h5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

// The inline rename field: it takes the heading's place at the same height, so the cards never move.
// Enter or the tick saves, Esc or the cross cancels. An error floats below without pushing the cards.
export function RenameField({ column, onSave, onCancel, taken }) {
  const [name, setName] = useState(column.label)
  const ref = useRef(null)
  const id = useId()
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  const trimmed = name.trim()
  const error = !trimmed ? 'Enter a name.' : taken(trimmed, column.value) ? 'A column already has this name.' : ''
  return (
    <form
      className="relative"
      onSubmit={(event) => {
        event.preventDefault()
        if (!error) onSave(trimmed)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel()
      }}
    >
      <div
        className={`-mx-1.5 -my-1 flex h-8 items-center gap-1.5 rounded-lg bg-white pr-0.5 pl-1.5 shadow-[0_1px_3px_rgba(38,54,41,0.08)] ring-1 focus-within:ring-2 ${
          error ? 'ring-blocked' : 'ring-line focus-within:ring-action'
        }`}
      >
        <ColumnIcon column={column} />
        <label htmlFor={id} className="sr-only">
          Column name
        </label>
        <input
          ref={ref}
          id={id}
          value={name}
          maxLength={NAME_LIMIT}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={`${id}-hint`}
          className="h-full min-w-0 flex-1 bg-transparent text-sm leading-[21px] text-body outline-none focus:outline-none"
        />
        <span aria-hidden="true" className="text-[11px] text-muted tabular-nums">
          {trimmed.length}/{NAME_LIMIT}
        </span>
        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-line" />
        <button type="submit" aria-label="Save name" className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-action hover:bg-nav-active">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="m3 7.2 2.6 2.6L11 4.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button type="button" onClick={onCancel} aria-label="Cancel renaming" className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-heading">
          <CloseIcon size={13} />
        </button>
      </div>
      <p id={`${id}-hint`} className="sr-only">
        Enter saves, Escape cancels.
      </p>
      {error && (
        <p role="alert" className="absolute top-full left-0 z-10 mt-2.5 -ml-1.5 whitespace-nowrap rounded-md bg-blocked px-2 py-1 text-xs font-medium text-white shadow-md">
          {error}
        </p>
      )}
    </form>
  )
}

// Confirm before a column with tasks is deleted, and say where its tasks go.
export function DeleteColumnDialog({ column, columns, count, onClose, onConfirm }) {
  const others = columns.filter((item) => item.value !== column?.value)
  const index = columns.findIndex((item) => item.value === column?.value)
  const fallback = columns[index - 1]?.value ?? others[0]?.value
  const [target, setTarget] = useState(fallback)
  const selectId = useId()
  useEffect(() => setTarget(fallback), [fallback])
  if (!column) return null
  const targetLabel = others.find((item) => item.value === target)?.label
  return (
    <Dialog
      open={Boolean(column)}
      onClose={onClose}
      title={`Delete the ${column.label} column?`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className="max-sm:basis-full">
            Keep column
          </Button>
          <Button variant="danger" onClick={() => onConfirm(column, target)} className="max-sm:basis-full">
            {count ? `Delete and move ${count} ${count === 1 ? 'task' : 'tasks'}` : 'Delete column'}
          </Button>
        </>
      }
    >
      {count ? (
        <div className="flex flex-col gap-4">
          <p className="text-base text-body">
            {column.label} has {count} {count === 1 ? 'task' : 'tasks'}. Choose the column {count === 1 ? 'it moves' : 'they move'} to before the column is deleted.
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={selectId} className="text-sm font-medium text-body">
              Move the {count} {count === 1 ? 'task' : 'tasks'} to
            </label>
            <div className="relative">
              <select
                id={selectId}
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                className="min-h-11 w-full appearance-none rounded-lg border border-input bg-white pr-10 pl-3 text-base text-body sm:text-sm"
              >
                {others.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                <ChevronIcon direction="down" size={14} />
              </span>
            </div>
          </div>
          <ul className="flex flex-col gap-1.5 rounded-[10px] bg-surface p-3 text-sm leading-5 text-muted">
            <li>The tasks keep their details, assignees, dates and chat references.</li>
            <li>They go to the end of {targetLabel}, in the order they had here.</li>
            <li>The project log records the change, and Undo brings the column back.</li>
          </ul>
        </div>
      ) : (
        <p className="text-base text-body">{column.label} has no tasks, so nothing else changes.</p>
      )}
    </Dialog>
  )
}

function RowButton({ label, onClick, disabled, children, tone = 'default', className = '' }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-lg sm:size-9 disabled:cursor-default disabled:opacity-35 ${
        tone === 'danger' ? 'text-blocked hover:bg-priority-high-bg' : 'text-heading hover:bg-surface'
      } ${className}`}
    >
      {children}
    </button>
  )
}

function LockedNote({ children }) {
  return <p className="text-xs leading-4 text-muted">{children}</p>
}

// The full column list: rename, colour, reorder with buttons or drag, add and delete.
export function EditColumnsDialog({ open, onClose, columns: savedColumns, backlog, counts, onSave, onRequestDelete }) {
  const [columns, setColumns] = useState(savedColumns)
  const [backlogName, setBacklogName] = useState(backlog.label)
  const [announce, setAnnounce] = useState('')
  useEffect(() => {
    if (open) {
      setColumns(savedColumns)
      setBacklogName(backlog.label)
    }
  }, [open, savedColumns, backlog.label])
  const movable = columns.filter((column) => column.value !== 'DONE')
  const done = columns.find((column) => column.value === 'DONE')

  function update(value, patch) {
    setColumns((list) => list.map((column) => (column.value === value ? { ...column, ...patch } : column)))
  }
  function move(value, step) {
    setColumns((list) => {
      const index = list.findIndex((column) => column.value === value)
      const to = index + step
      if (to < 0 || to >= list.length - 1) return list
      const next = [...list]
      const [item] = next.splice(index, 1)
      next.splice(to, 0, item)
      setAnnounce(`${item.label} moved to position ${to + 1} of ${list.length}.`)
      return next
    })
  }
  function add() {
    setColumns((list) => {
      const used = new Set(list.map((column) => column.colour))
      const colour = COLUMN_COLOURS.find((item) => !used.has(item.value))?.value ?? 'slate'
      const column = { value: `c-${Date.now()}`, label: 'New column', colour, builtIn: false, fresh: true }
      return [...list.slice(0, -1), column, list.at(-1)]
    })
  }

  const full = columns.length + 1 >= MAX_COLUMNS
  return (
    <Dialog open={open} onClose={onClose} variant="page" width={620} labelledBy="edit-columns-title">
      <MobileBackBar label="Board" onBack={onClose} title="Columns" />
      <div className="flex flex-col gap-5 px-4 pt-4 pb-6 sm:px-6 sm:pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="edit-columns-title" className="text-xl font-semibold text-heading max-sm:sr-only">
              Edit board columns
            </h2>
            <p className="text-sm leading-5 text-muted">
              Every member sees these columns. Renaming or moving a column keeps its tasks where they are.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-heading hover:bg-surface max-sm:hidden">
            <CloseIcon />
          </button>
        </div>

        <ol aria-label="Board columns, in order" className="flex flex-col gap-2">
          {movable.map((column, index) => {
            const count = counts[column.value] ?? 0
            return (
              <li
                key={column.value}
                className={`flex items-center gap-1 rounded-[12px] border bg-white py-1.5 pr-1.5 pl-1 sm:gap-2 ${column.fresh ? 'border-action shadow-[0_0_0_3px_var(--color-nav-active)]' : 'border-line'}`}
              >
                <span aria-hidden="true" className="hidden w-6 cursor-grab justify-center text-muted sm:inline-flex" title="Drag to reorder">
                  <GripIcon />
                </span>
                {column.builtIn ? (
                  <span className="inline-flex size-11 shrink-0 items-center justify-center sm:size-9">
                    <ColumnIcon column={column} />
                  </span>
                ) : (
                  <Menu
                    label={`Colour for ${column.label}: ${colourOf(column.colour).label}`}
                    align="left"
                    listClassName="min-w-44"
                    buttonClassName="inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface sm:size-9"
                    buttonContent={<span className="size-4 rounded-full ring-2 ring-white ring-offset-0 outline outline-1 outline-line" style={{ background: colourOf(column.colour).bar }} />}
                    items={[
                      { key: 'h', heading: 'Column colour' },
                      ...COLUMN_COLOURS.map((colour) => ({
                        key: colour.value,
                        label: colour.label,
                        current: colour.value === column.colour,
                        icon: <span aria-hidden="true" className="size-3.5 rounded-full" style={{ background: colour.bar }} />,
                        onSelect: () => update(column.value, { colour: colour.value }),
                      })),
                    ]}
                  />
                )}
                <div className="flex min-w-0 flex-1 flex-col">
                  <label htmlFor={`col-${column.value}`} className="sr-only">
                    Name of column {index + 1}
                  </label>
                  <input
                    id={`col-${column.value}`}
                    value={column.label}
                    maxLength={NAME_LIMIT}
                    onChange={(event) => update(column.value, { label: event.target.value })}
                    className="h-10 w-full min-w-0 rounded-lg border border-transparent bg-transparent px-2 text-base text-body hover:border-line focus:border-input focus:bg-white sm:h-9 sm:text-sm"
                  />
                  <span className="px-2 text-xs leading-4 text-muted sm:hidden">
                    {count} {count === 1 ? 'task' : 'tasks'}
                  </span>
                </div>
                <span className="hidden w-14 shrink-0 text-right text-xs text-muted sm:inline">
                  {count} {count === 1 ? 'task' : 'tasks'}
                </span>
                <RowButton label={`Move ${column.label} up`} onClick={() => move(column.value, -1)} disabled={index === 0}>
                  <ChevronIcon direction="up" />
                </RowButton>
                <RowButton label={`Move ${column.label} down`} onClick={() => move(column.value, 1)} disabled={index === movable.length - 1}>
                  <ChevronIcon direction="down" />
                </RowButton>
                <RowButton
                  label={`Delete ${column.label}`}
                  tone="danger"
                  disabled={movable.length === 1}
                  onClick={() => (count ? onRequestDelete(column) : setColumns((list) => list.filter((item) => item.value !== column.value)))}
                >
                  <TrashIcon />
                </RowButton>
              </li>
            )
          })}
          {done && (
            <li className="flex items-center gap-1 rounded-[12px] border border-line bg-surface py-1.5 pr-3 pl-1 sm:gap-2">
              <span aria-hidden="true" className="hidden w-6 sm:inline-flex" />
              <span className="inline-flex size-11 shrink-0 items-center justify-center sm:size-9">
                <ColumnIcon column={done} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <label htmlFor="col-DONE" className="sr-only">
                  Name of the finished column
                </label>
                <input
                  id="col-DONE"
                  value={done.label}
                  maxLength={NAME_LIMIT}
                  onChange={(event) => update('DONE', { label: event.target.value })}
                  className="h-10 w-full rounded-lg border border-transparent bg-transparent px-2 text-base text-body hover:border-line focus:border-input focus:bg-white sm:h-9 sm:text-sm"
                />
                <span className="px-2">
                  <LockedNote>Always last. Tasks here count as finished in progress and reports.</LockedNote>
                </span>
              </div>
              <span className="hidden w-14 shrink-0 text-right text-xs text-muted sm:inline">
                {counts.DONE ?? 0} tasks
              </span>
            </li>
          )}
        </ol>

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={add}
            disabled={full}
            className="flex min-h-11 items-center justify-center gap-2 rounded-[12px] border border-dashed border-surface-supporting bg-white text-label font-medium text-heading hover:border-action hover:bg-nav-active disabled:cursor-not-allowed disabled:text-muted"
          >
            <PlusIcon />
            Add column
          </button>
          <p className="text-center text-xs text-muted">
            New columns go before {done?.label ?? 'Done'}. A board holds up to {MAX_COLUMNS} columns, Backlog included.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-[12px] border border-line bg-surface p-3">
          <StatusIcon status="BACKLOG" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <label htmlFor="col-BACKLOG" className="text-xs font-medium text-muted">
              Backlog, kept under the board
            </label>
            <input
              id="col-BACKLOG"
              value={backlogName}
              maxLength={NAME_LIMIT}
              onChange={(event) => setBacklogName(event.target.value)}
              className="h-10 w-full rounded-lg border border-line bg-white px-2 text-base text-body sm:h-9 sm:text-sm"
            />
          </div>
        </div>

        <p role="status" className="sr-only">
          {announce}
        </p>

        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4 max-sm:flex-col-reverse">
          <Button variant="secondary" onClick={onClose} fullOnPhone>
            Cancel
          </Button>
          <Button onClick={() => onSave(columns, backlogName)} fullOnPhone>
            Save columns
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

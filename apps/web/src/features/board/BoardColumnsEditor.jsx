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
  { value: 'teal', label: 'Teal', bar: '#4fae9f', ink: '#1f6158' },
  { value: 'coral', label: 'Coral', bar: '#e08f6d', ink: '#94452a' },
  { value: 'rose', label: 'Rose', bar: '#d77c9f', ink: '#8e3459' },
  { value: 'slate', label: 'Slate', bar: '#8a97a6', ink: '#46525f' },
]
export const colourOf = (value) => COLUMN_COLOURS.find((colour) => colour.value === value) ?? COLUMN_COLOURS[5]

// 12 icons for added columns, drawn on a 16px grid with the app's 1.3px stroke.
const P = { stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }
export const COLUMN_ICONS = [
  { value: 'beaker', label: 'Beaker', draw: <path {...P} d="M6 2.5h4M6.5 2.5v4L3 12.6a.9.9 0 0 0 .8 1.4h8.4a.9.9 0 0 0 .8-1.4L9.5 6.5v-4M4.6 10h6.8" /> },
  { value: 'eye', label: 'Eye', draw: <><path {...P} d="M1.8 8S4 3.8 8 3.8 14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8Z" /><circle {...P} cx="8" cy="8" r="1.9" /></> },
  { value: 'code', label: 'Code', draw: <path {...P} d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5" /> },
  { value: 'bug', label: 'Bug', draw: <><rect {...P} x="5" y="5" width="6" height="8" rx="3" /><path {...P} d="M6 5a2 2 0 0 1 4 0M2.5 9H5M11 9h2.5M3 5.5l2 1.3M13 5.5l-2 1.3M3 12.5l2-1M13 12.5l-2-1" /></> },
  { value: 'chat', label: 'Speech bubble', draw: <path {...P} d="M2.5 4.2c0-.9.7-1.7 1.7-1.7h7.6c.9 0 1.7.8 1.7 1.7v5.1c0 .9-.8 1.7-1.7 1.7H7l-3 2.5V11h.2c-1 0-1.7-.8-1.7-1.7V4.2Z" /> },
  { value: 'bulb', label: 'Light bulb', draw: <path {...P} d="M6 13.5h4M6.3 11.2h3.4M8 2.2a4 4 0 0 0-2.4 7.2c.4.3.7.8.7 1.3v.5h3.4v-.5c0-.5.3-1 .7-1.3A4 4 0 0 0 8 2.2Z" /> },
  { value: 'pen', label: 'Pen', draw: <path {...P} d="M10.5 2.75 13.25 5.5 5.5 13.25H2.75V10.5L10.5 2.75ZM9 4.25 11.75 7" /> },
  { value: 'flag', label: 'Flag', draw: <path {...P} d="M3.5 14V2.5M3.5 3h8l-1.6 2.9 1.6 2.9h-8" /> },
  { value: 'clock', label: 'Clock', draw: <><circle {...P} cx="8" cy="8" r="5.8" /><path {...P} d="M8 4.8V8l2.2 1.4" /></> },
  { value: 'shield', label: 'Shield', draw: <path {...P} d="M8 2 3 3.8v4c0 3 2.2 5.2 5 6.2 2.8-1 5-3.2 5-6.2v-4L8 2ZM5.8 8l1.5 1.5 3-3" /> },
  { value: 'rocket', label: 'Rocket', draw: <path {...P} d="M9.5 10.5 5.5 6.5C6.8 3.5 9.5 2 13.5 2.5 14 6.5 12.5 9.2 9.5 10.5ZM5.5 6.5 3 6.8 2 9l2.3.2M9.5 10.5 9.2 13 7 14l-.2-2.3M10.3 5.7h.01M4.4 11.6 2.5 13.5" /> },
  { value: 'star', label: 'Star', draw: <path {...P} d="m8 2.2 1.8 3.7 4 .6-2.9 2.8.7 4L8 11.4l-3.6 1.9.7-4L2.2 6.5l4-.6L8 2.2Z" /> },
]
const iconOf = (value) => COLUMN_ICONS.find((icon) => icon.value === value) ?? COLUMN_ICONS[7]

// When the owner does not choose, a new column takes the first icon and colour not used on the board yet.
export function autoLook(columns) {
  const icons = new Set(columns.map((column) => column.icon))
  const colours = new Set(columns.map((column) => column.colour))
  return {
    icon: COLUMN_ICONS.find((icon) => !icons.has(icon.value))?.value ?? 'flag',
    colour: COLUMN_COLOURS.find((colour) => !colours.has(colour.value))?.value ?? 'slate',
  }
}

export function ColumnGlyph({ icon, colour, size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className="shrink-0" style={{ color: colourOf(colour).ink }}>
      {iconOf(icon).draw}
    </svg>
  )
}

// The icon and colour choice: a grid of 12 icons and a row of 6 colours. Arrow keys move inside the grid.
export function LookPicker({ icon, colour, onChange, onDone }) {
  const gridRef = useRef(null)
  function onGridKey(event) {
    const buttons = [...gridRef.current.querySelectorAll('button')]
    const index = buttons.indexOf(document.activeElement)
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 6, ArrowUp: -6 }[event.key]
    if (step && index >= 0) {
      event.preventDefault()
      buttons[(index + step + buttons.length) % buttons.length]?.focus()
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted" id="look-icons">
          Icon
        </p>
        <div ref={gridRef} role="group" aria-labelledby="look-icons" onKeyDown={onGridKey} className="grid grid-cols-6 gap-1">
          {COLUMN_ICONS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-label={item.label}
              aria-pressed={item.value === icon}
              onClick={() => onChange({ icon: item.value })}
              className={`inline-flex size-9 items-center justify-center rounded-lg ${
                item.value === icon ? 'bg-nav-active ring-1 ring-action' : 'hover:bg-surface'
              }`}
            >
              <ColumnGlyph icon={item.value} colour={colour} size={16} />
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-medium text-muted" id="look-colours">
          Colour
        </p>
        <div role="group" aria-labelledby="look-colours" className="flex gap-1">
          {COLUMN_COLOURS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-label={item.label}
              aria-pressed={item.value === colour}
              onClick={() => onChange({ colour: item.value })}
              className="inline-flex size-9 items-center justify-center rounded-full hover:bg-surface"
            >
              <span
                className={`size-5 rounded-full ${item.value === colour ? 'ring-2 ring-offset-2' : ''}`}
                style={{ background: item.bar, '--tw-ring-color': item.ink }}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// At most 5 columns on the board; Backlog is kept under the board and not counted (US-20).
export const MAX_COLUMNS = 5
export const NAME_LIMIT = 20

export function ColumnIcon({ column }) {
  if (column.builtIn) return <StatusIcon status={column.value} />
  return <ColumnGlyph icon={column.icon} colour={column.colour} size={13} />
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
  const [name, setName] = useState(column.fresh ? '' : column.label)
  const [tried, setTried] = useState(false)
  const [look, setLook] = useState({ icon: column.icon, colour: column.colour })
  const [picking, setPicking] = useState(Boolean(column.startPicking))
  const ref = useRef(null)
  const id = useId()
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  const trimmed = name.trim()
  const problem = !trimmed ? 'Enter a name.' : taken(trimmed, column.value) ? 'A column already has this name.' : ''
  const error = !trimmed && !tried ? '' : problem
  return (
    <form
      className="relative"
      onSubmit={(event) => {
        event.preventDefault()
        setTried(true)
        if (!problem) onSave(trimmed, look)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        if (picking) {
          event.stopPropagation()
          setPicking(false)
        } else onCancel()
      }}
    >
      <div
        className={`-mx-1.5 -my-1 flex h-8 items-center gap-1.5 rounded-lg bg-white pr-0.5 pl-1.5 shadow-[0_1px_3px_rgba(38,54,41,0.08)] ring-1 focus-within:ring-2 ${
          error ? 'ring-blocked' : 'ring-line focus-within:ring-action'
        }`}
      >
        {column.builtIn ? (
          <ColumnIcon column={column} />
        ) : (
          <button
            type="button"
            aria-label="Choose icon and colour"
            aria-expanded={picking}
            onClick={() => setPicking((value) => !value)}
            className={`-ml-1 inline-flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-surface ${picking ? 'bg-nav-active' : ''}`}
          >
            <ColumnGlyph icon={look.icon} colour={look.colour} size={14} />
          </button>
        )}
        <label htmlFor={id} className="sr-only">
          Column name
        </label>
        <input
          ref={ref}
          id={id}
          value={name}
          maxLength={NAME_LIMIT}
          onChange={(event) => setName(event.target.value)}
          placeholder="Column name"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={`${id}-hint`}
          className="h-full min-w-0 flex-1 bg-transparent text-sm leading-[21px] text-body outline-none focus:outline-none"
        />
        {trimmed.length > 0 && (
          <span aria-hidden="true" className="text-[11px] text-muted tabular-nums">
            {trimmed.length}/{NAME_LIMIT}
          </span>
        )}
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
      {picking && (
        <div className="absolute top-full left-0 z-20 mt-2.5 -ml-1.5 w-[252px] rounded-xl border border-line bg-white p-3 shadow-[0_12px_24px_rgba(38,54,41,0.16)]">
          <LookPicker icon={look.icon} colour={look.colour} onChange={(patch) => setLook((value) => ({ ...value, ...patch }))} onDone />
        </div>
      )}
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
        <p className="text-base text-body">{column.label} is empty. The columns after it move over to fill its place.</p>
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

// To Do and Done: they can be renamed but stay in place and cannot be deleted.
function FixedColumnRow({ column, note, count, error, onRename }) {
  const id = `col-${column.value}`
  return (
    <li className="flex items-center gap-1 rounded-[12px] border border-line bg-surface py-1.5 pr-3 pl-1 sm:gap-2">
      <span className="inline-flex size-11 shrink-0 items-center justify-center sm:size-9">
        <ColumnIcon column={column} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <label htmlFor={id} className="sr-only">
          Name of the {column.value === 'DONE' ? 'last' : 'first'} column
        </label>
        <input
          id={id}
          value={column.label}
          maxLength={NAME_LIMIT}
          onChange={(event) => onRename(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : `${id}-note`}
          className={`h-10 w-full rounded-lg border px-2 text-base text-body focus:bg-white sm:h-9 sm:text-sm ${
            error ? 'border-blocked bg-white' : 'border-transparent bg-transparent hover:border-line focus:border-input'
          }`}
        />
        <NameError id={`${id}-error`} message={error} />
        <span id={`${id}-note`} className="px-2">
          <LockedNote>{note}</LockedNote>
        </span>
      </div>
      <span className="hidden w-14 shrink-0 text-right text-xs text-muted sm:inline">
        {count} {count === 1 ? 'task' : 'tasks'}
      </span>
    </li>
  )
}

function NameError({ id, message }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="px-2 pt-1 text-xs leading-4 text-blocked">
      {message}
    </p>
  )
}

// The full column list: rename, colour, reorder with buttons or drag, add and delete.
export function EditColumnsDialog({ open, onClose, columns: savedColumns, backlog, counts, onSave, onRequestDelete, saving = false }) {
  const [columns, setColumns] = useState(savedColumns)
  const [backlogName, setBacklogName] = useState(backlog.label)
  const [announce, setAnnounce] = useState('')
  // Name errors show only after a save attempt, then update as the owner types.
  const [tried, setTried] = useState(false)
  useEffect(() => {
    if (open) {
      setColumns(savedColumns)
      setBacklogName(backlog.label)
      setTried(false)
    }
  }, [open, savedColumns, backlog.label])
  // Names are 1 to 20 characters after trimming, and no two columns (Backlog included) share one, ignoring case.
  const named = [...columns, { value: 'BACKLOG', label: backlogName }]
  function problemFor(value, label) {
    const name = label.trim().toLowerCase()
    if (!name) return 'Enter a name.'
    if (named.some((item) => item.value !== value && item.label.trim().toLowerCase() === name)) return 'A column already has this name.'
    return ''
  }
  const errorFor = (value, label) => (tried ? problemFor(value, label) : '')
  function save() {
    setTried(true)
    const invalid = named.find((item) => problemFor(item.value, item.label))
    if (invalid) {
      document.getElementById(`col-${invalid.value}`)?.focus()
      return
    }
    onSave(
      columns.map((column) => ({ ...column, label: column.label.trim() })),
      backlogName.trim(),
    )
  }
  // To Do is always first and Done always last: only the columns between them move or are deleted.
  const first = columns[0]
  const done = columns.at(-1)
  const middle = columns.slice(1, -1)
  // An empty column is deleted only after a confirmation. A column added in this window and not
  // saved yet is just taken out again.
  const [confirming, setConfirming] = useState(null)

  function update(value, patch) {
    setColumns((list) => list.map((column) => (column.value === value ? { ...column, ...patch } : column)))
  }
  function move(value, step) {
    setColumns((list) => {
      const index = list.findIndex((column) => column.value === value)
      const to = index + step
      if (to < 1 || to > list.length - 2) return list
      const next = [...list]
      const [item] = next.splice(index, 1)
      next.splice(to, 0, item)
      setAnnounce(`${item.label} moved to position ${to + 1} of ${list.length}.`)
      return next
    })
  }
  function add() {
    setColumns((list) => {
      const column = { value: `c-${Date.now()}`, label: 'New column', builtIn: false, fresh: true, ...autoLook(list) }
      return [...list.slice(0, -1), column, list.at(-1)]
    })
  }

  const full = columns.length >= MAX_COLUMNS
  const fixedRow = (column, note) => (
    <FixedColumnRow
      column={column}
      note={note}
      count={counts[column.value] ?? 0}
      error={errorFor(column.value, column.label)}
      onRename={(label) => update(column.value, { label })}
    />
  )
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
          {first && fixedRow(first, 'Always first. New tasks start here.')}
          {middle.map((column, index) => {
            const count = counts[column.value] ?? 0
            return (
              <li
                key={column.value}
                className={`flex items-center gap-1 rounded-[12px] border bg-white py-1.5 pr-1.5 pl-1 sm:gap-2 ${column.fresh ? 'border-action shadow-[0_0_0_3px_var(--color-nav-active)]' : 'border-line'}`}
              >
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
                    Name of column {index + 2}
                  </label>
                  <input
                    id={`col-${column.value}`}
                    value={column.label}
                    maxLength={NAME_LIMIT}
                    onChange={(event) => update(column.value, { label: event.target.value })}
                    aria-invalid={Boolean(errorFor(column.value, column.label))}
                    aria-describedby={errorFor(column.value, column.label) ? `col-${column.value}-error` : undefined}
                    className={`h-10 w-full min-w-0 rounded-lg border px-2 text-base text-body focus:bg-white sm:h-9 sm:text-sm ${
                      errorFor(column.value, column.label) ? 'border-blocked bg-white' : 'border-transparent bg-transparent hover:border-line focus:border-input'
                    }`}
                  />
                  <NameError id={`col-${column.value}-error`} message={errorFor(column.value, column.label)} />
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
                <RowButton label={`Move ${column.label} down`} onClick={() => move(column.value, 1)} disabled={index === middle.length - 1}>
                  <ChevronIcon direction="down" />
                </RowButton>
                <RowButton
                  label={`Delete ${column.label}`}
                  tone="danger"
                  onClick={() => {
                    if (count) onRequestDelete(column)
                    else if (column.fresh) setColumns((list) => list.filter((item) => item.value !== column.value))
                    else setConfirming(column)
                  }}
                >
                  <TrashIcon />
                </RowButton>
              </li>
            )
          })}
          {done && done !== first && fixedRow(done, 'Always last. Tasks here count as finished in progress and reports.')}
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
            New columns go before {done?.label ?? 'Done'}. A board holds up to {MAX_COLUMNS} columns. Backlog is not counted.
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
              aria-invalid={Boolean(errorFor('BACKLOG', backlogName))}
              aria-describedby={errorFor('BACKLOG', backlogName) ? 'col-BACKLOG-error' : undefined}
              className={`h-10 w-full rounded-lg border bg-white px-2 text-base text-body sm:h-9 sm:text-sm ${errorFor('BACKLOG', backlogName) ? 'border-blocked' : 'border-line'}`}
            />
            <NameError id="col-BACKLOG-error" message={errorFor('BACKLOG', backlogName)} />
          </div>
        </div>

        <p role="status" className="sr-only">
          {announce}
        </p>
        <DeleteColumnDialog
          column={confirming}
          columns={columns}
          count={0}
          onClose={() => setConfirming(null)}
          onConfirm={(column) => {
            setColumns((list) => list.filter((item) => item.value !== column.value))
            setConfirming(null)
            setAnnounce(`${column.label} is deleted when you save the columns.`)
          }}
        />

        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4 max-sm:flex-col-reverse">
          <Button variant="secondary" onClick={onClose} fullOnPhone>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving} fullOnPhone>
            {saving ? 'Saving…' : 'Save columns'}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

// On a phone the lane headings are hidden behind the chips, so renaming opens a small dialog.
export function PhoneRenameDialog({ column, taken, onClose, onSave }) {
  const [name, setName] = useState(column.fresh ? '' : column.label)
  const [look, setLook] = useState({ icon: column.icon, colour: column.colour })
  const id = useId()
  const [tried, setTried] = useState(false)
  const trimmed = name.trim()
  const problem = !trimmed ? 'Enter a name.' : taken(trimmed, column.value) ? 'A column already has this name.' : ''
  const error = !trimmed && !tried ? '' : problem
  const save = () => {
    setTried(true)
    if (!problem) onSave(trimmed, look)
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={column.fresh ? 'Name the new column' : 'Rename column'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className="max-sm:basis-full">
            Cancel
          </Button>
          <Button onClick={save} className="max-sm:basis-full">
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-medium text-body">
          Column name
        </label>
        <input
          id={id}
          autoFocus
          value={name}
          maxLength={NAME_LIMIT}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && save()}
          placeholder="For example, Testing"
          aria-invalid={error ? 'true' : undefined}
          className="min-h-11 w-full rounded-lg border border-input bg-white px-3 text-base text-body aria-[invalid=true]:border-2 aria-[invalid=true]:border-blocked"
        />
        <p className={`flex justify-between text-sm ${error ? 'text-blocked' : 'text-muted'}`}>
          <span role={error ? 'alert' : undefined}>{error}</span>
          <span aria-hidden="true">
            {trimmed.length}/{NAME_LIMIT}
          </span>
        </p>
        {!column.builtIn && (
          <div className="mt-3 border-t border-line pt-4">
            <LookPicker icon={look.icon} colour={look.colour} onChange={(patch) => setLook((value) => ({ ...value, ...patch }))} onDone />
          </div>
        )}
      </div>
    </Dialog>
  )
}

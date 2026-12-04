import { CheckIcon } from '../../../components/icons.jsx'
import Button from '../../../components/ui/Button.jsx'

// US-33 step 4: how many tasks were created and how many rows were skipped. The board has
// already reloaded (useConfirmImport), so Done just closes the dialog.
export default function ImportResultStep({ outcome, headingRef, headingId, onDone }) {
  const { createdCount, skippedCount } = outcome
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-nav-active text-action">
          <CheckIcon />
        </span>
        <div className="flex flex-col gap-1.5">
          <h2 id={headingId} ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-body outline-none sm:text-2xl">
            {createdCount} {createdCount === 1 ? 'task' : 'tasks'} imported
          </h2>
          <p role="status" className="text-sm text-muted">
            {createdCount} {createdCount === 1 ? 'task was' : 'tasks were'} added to the board.
            {skippedCount > 0
              ? ` ${skippedCount} ${skippedCount === 1 ? 'row was' : 'rows were'} skipped because of problems.`
              : ' No rows were skipped.'}
          </p>
        </div>
      </div>
      <div className="mt-2 flex justify-end">
        <Button onClick={onDone}>Done</Button>
      </div>
    </div>
  )
}

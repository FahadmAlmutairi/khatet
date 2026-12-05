// US-20: the owner renames, reorders, adds and deletes the board's columns (acceptance criteria
// in docs/design/board-columns/README.md). Runs on the sample server, which follows the same
// rules as the API (apps/api/src/columns).
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { getColumns, resetMockServer } from '../../api/mockServer.js'
import { renderApp } from '../../test/renderApp.jsx'

function openBoard(projectId = 'p-khatet') {
  resetMockServer({ signedInAs: 'u-fahad' })
  const user = userEvent.setup()
  renderApp(`/projects/${projectId}/board`)
  return user
}

const laneNames = () =>
  screen.getAllByRole('region').map((region) => region.getAttribute('aria-labelledby')).filter((id) => id?.startsWith('column-') && id !== 'column-BACKLOG')
const headings = async () => {
  await screen.findByRole('heading', { name: /^To Do|^Planned/ })
  return laneNames().map((id) => document.getElementById(id).textContent.replace(/ · .*$/, ''))
}

// The menu in the lane's heading (on a phone the same menu sits at the end of the chip row).
async function openColumnMenu(user, name) {
  const lane = await screen.findByRole('region', { name: new RegExp(`^${name}`) })
  await user.click(within(lane).getByRole('button', { name: `Column actions for ${name}` }))
}

// Adds a column after `after` from its menu and names it, with the keyboard only.
async function addColumnAfter(user, after, name) {
  await openColumnMenu(user, after)
  await user.click(screen.getByRole('menuitem', { name: 'Add column after this one' }))
  const field = await screen.findByRole('textbox', { name: 'Column name' })
  await user.type(field, `${name}{Enter}`)
  await screen.findByRole('heading', { name: new RegExp(`^${name}`) })
}

describe('US-20: board columns', () => {
  it('renames any column, including To Do and Done, by keyboard', async () => {
    const user = openBoard()
    const lane = await screen.findByRole('region', { name: /^To Do/ })
    within(lane).getByRole('button', { name: 'Column actions for To Do' }).focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('menuitem', { name: 'Rename' })
    await user.keyboard('{Enter}')
    const field = await screen.findByRole('textbox', { name: 'Column name' })
    await user.clear(field)
    await user.type(field, 'Planned{Enter}')
    expect(await screen.findByRole('heading', { name: /^Planned/ })).toBeInTheDocument()
    expect((await getColumns('p-khatet'))[0].name).toBe('Planned')
  })

  it('refuses an empty name or one another column has', async () => {
    const user = openBoard()
    await openColumnMenu(user, 'In Progress')
    await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
    const field = await screen.findByRole('textbox', { name: 'Column name' })
    await user.clear(field)
    await user.type(field, 'done{Enter}')
    expect(await screen.findByText('A column already has this name.')).toBeInTheDocument()
    await user.clear(field)
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument()
  })

  it('adds a column between To Do and Done, and shows a clear error for a sixth', async () => {
    const user = openBoard()
    await addColumnAfter(user, 'In Progress', 'Testing')
    expect(await headings()).toEqual(['To Do', 'In Progress', 'Testing', 'Ready for Review', 'Done'])

    await openColumnMenu(user, 'Testing')
    await user.click(screen.getByRole('menuitem', { name: 'Add column after this one' }))
    const dialog = await screen.findByRole('dialog', { name: 'This board has 5 columns' })
    expect(within(dialog).getByText('Delete an empty column first, then add the new one.')).toBeInTheDocument()
  })

  it('moves the middle columns left and right, and never To Do or Done', async () => {
    const user = openBoard()
    await addColumnAfter(user, 'Ready for Review', 'Testing')
    await openColumnMenu(user, 'Testing')
    await user.click(screen.getByRole('menuitem', { name: 'Move left' }))
    await waitFor(async () => expect(await headings()).toEqual(['To Do', 'In Progress', 'Testing', 'Ready for Review', 'Done']))

    await openColumnMenu(user, 'In Progress')
    expect(screen.queryByRole('menuitem', { name: 'Move left' })).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Move right' })).toBeInTheDocument()
    await user.keyboard('{Escape}')

    for (const fixed of ['To Do', 'Done']) {
      await openColumnMenu(user, fixed)
      expect(screen.queryByRole('menuitem', { name: /Move (left|right)/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: 'Delete column' })).not.toBeInTheDocument()
      await user.keyboard('{Escape}')
    }
  })

  it('deletes an empty column only after a confirmation', async () => {
    const user = openBoard()
    await addColumnAfter(user, 'In Progress', 'Testing')
    await openColumnMenu(user, 'Testing')
    await user.click(screen.getByRole('menuitem', { name: 'Delete column' }))
    const confirm = await screen.findByRole('dialog', { name: 'Delete the Testing column?' })
    expect(screen.getByRole('heading', { name: /^Testing/ })).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Delete column' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: /^Testing/ })).not.toBeInTheDocument())
    expect(await screen.findByText('The Testing column was deleted.', { selector: '[aria-live]' })).toBeInTheDocument()
  })

  it('refuses to delete a column that has tasks, and keeps every task', async () => {
    const user = openBoard()
    const lane = await screen.findByRole('region', { name: /^In Progress/ })
    const cards = within(lane).getAllByRole('heading', { level: 3 }).length
    await openColumnMenu(user, 'In Progress')
    await user.click(screen.getByRole('menuitem', { name: 'Delete column' }))
    const dialog = await screen.findByRole('dialog', { name: `In Progress still has ${cards} ${cards === 1 ? 'task' : 'tasks'}` })
    expect(within(dialog).getByText(/Move (it|them) to another column first, then delete In Progress\./)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'OK' }))
    expect(within(screen.getByRole('region', { name: /^In Progress/ })).getAllByRole('heading', { level: 3 })).toHaveLength(cards)
  })

  it('moves a task into an added column with the Move to menu', async () => {
    const user = openBoard()
    await addColumnAfter(user, 'In Progress', 'Testing')
    await user.click(screen.getByRole('button', { name: 'More actions for Prepare usability test script' }))
    await user.click(screen.getByRole('menuitem', { name: /Testing/ }))
    const testing = screen.getByRole('region', { name: /^Testing/ })
    expect(await within(testing).findByText('Prepare usability test script')).toBeInTheDocument()
    expect(await screen.findByText('“Prepare usability test script” moved to Testing.', { selector: '[aria-live]' })).toBeInTheDocument()
  })

  it('gives an added column an icon and colour picked automatically', async () => {
    const user = openBoard()
    await addColumnAfter(user, 'In Progress', 'Testing')
    const added = (await getColumns('p-khatet')).find((column) => column.name === 'Testing')
    expect(added).toMatchObject({ kind: 'CUSTOM', icon: expect.any(String), colour: expect.any(String) })
  })

  it('shows members the same columns without any column controls', async () => {
    openBoard('p-study')
    await screen.findByRole('heading', { name: /^To Do/ })
    expect(screen.queryByRole('button', { name: /^Column actions for/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit columns' })).not.toBeInTheDocument()
  })

  describe('Edit columns window', () => {
    async function openEditor(user) {
      await user.click(await screen.findByRole('button', { name: 'Edit columns' }))
      return screen.findByRole('dialog', { name: 'Edit board columns' })
    }

    it('keeps To Do first and Done last: they can be renamed but not moved or deleted', async () => {
      const user = openBoard()
      const dialog = await openEditor(user)
      for (const name of ['To Do', 'Done']) {
        expect(within(dialog).getByDisplayValue(name)).toBeInTheDocument()
        expect(within(dialog).queryByRole('button', { name: `Delete ${name}` })).not.toBeInTheDocument()
        expect(within(dialog).queryByRole('button', { name: `Move ${name} up` })).not.toBeInTheDocument()
      }
      expect(within(dialog).getByRole('button', { name: 'Move In Progress up' })).toBeDisabled()
      expect(within(dialog).getByRole('button', { name: 'Move Ready for Review down' })).toBeDisabled()
      expect(within(dialog).getByText('A board holds up to 5 columns. Backlog is not counted.', { exact: false })).toBeInTheDocument()
    })

    it('saves renames, a new column, the order and Backlog’s name together', async () => {
      const user = openBoard()
      const dialog = await openEditor(user)
      await user.click(within(dialog).getByRole('button', { name: 'Add column' }))
      const fresh = within(dialog).getByDisplayValue('New column')
      await user.clear(fresh)
      await user.type(fresh, 'Testing')
      await user.click(within(dialog).getByRole('button', { name: 'Move Testing up' }))
      const backlog = within(dialog).getByLabelText('Backlog, kept under the board')
      await user.clear(backlog)
      await user.type(backlog, 'Ideas')
      expect(within(dialog).getByRole('button', { name: 'Add column' })).toBeDisabled()
      await user.click(within(dialog).getByRole('button', { name: 'Save columns' }))

      expect(await screen.findByText('Board columns saved.', { selector: '[aria-live]' })).toBeInTheDocument()
      expect(await headings()).toEqual(['To Do', 'In Progress', 'Testing', 'Ready for Review', 'Done'])
      expect(screen.getByRole('heading', { name: /^Ideas/ })).toBeInTheDocument()
    })

    it('asks before deleting an empty column, and refuses a name that is taken', async () => {
      const user = openBoard()
      await addColumnAfter(user, 'In Progress', 'Testing')
      const dialog = await openEditor(user)
      await user.click(within(dialog).getByRole('button', { name: 'Delete Testing' }))
      const confirm = await screen.findByRole('dialog', { name: 'Delete the Testing column?' })
      await user.click(within(confirm).getByRole('button', { name: 'Delete column' }))
      expect(within(dialog).queryByDisplayValue('Testing')).not.toBeInTheDocument()

      const review = within(dialog).getByDisplayValue('Ready for Review')
      await user.clear(review)
      await user.type(review, 'backlog')
      await user.click(within(dialog).getByRole('button', { name: 'Save columns' }))
      // Both fields that share the name are marked.
      expect(await within(dialog).findAllByText('A column already has this name.')).toHaveLength(2)
    })
  })
})

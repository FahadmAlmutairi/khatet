import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/errors.js'
import { addSampleMessage, failNextCall, getMessages, resetMockServer } from '../../api/mockServer.js'
import { renderApp } from '../../test/renderApp.jsx'

async function openChat(user, path = '/projects/p-khatet/board') {
  renderApp(path)
  // The board page loads lazily; the first import in a cold CI worker can take over a second.
  await user.click(await screen.findByRole('button', { name: 'Project chat' }, { timeout: 5000 }))
  return screen.findByRole('complementary', { name: 'Project chat' })
}

describe('project chat (US-24)', () => {
  it('opens from the board with the messages, oldest first, and focus in the message box', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    const log = await within(panel).findByRole('log', { name: 'Messages' })
    const items = within(log).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('saad')
    expect(items[0]).toHaveTextContent('I pushed the sign-in screens')
    expect(items[1]).toHaveTextContent('fahad (you)')
    expect(within(panel).getByRole('textbox', { name: 'Message' })).toHaveFocus()
  })

  it('sends a message with Enter and clears the box', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    const box = within(panel).getByRole('textbox', { name: 'Message' })
    await user.type(box, 'Standup at 10?{Enter}')
    expect(await within(panel).findByText('Standup at 10?')).toBeInTheDocument()
    expect(box).toHaveValue('')
    expect((await getMessages('p-khatet')).at(-1)).toMatchObject({ text: 'Standup at 10?', authorUsername: 'fahad' })
  })

  it('keeps Shift+Enter as a new line', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    const box = within(panel).getByRole('textbox', { name: 'Message' })
    await user.type(box, 'Line one{Shift>}{Enter}{/Shift}Line two')
    expect(box).toHaveValue('Line one\nLine two')
  })

  it('does not send an empty message and says why', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    await within(panel).findByRole('log')
    await user.type(within(panel).getByRole('textbox', { name: 'Message' }), '   {Enter}')
    expect(within(panel).getByRole('alert')).toHaveTextContent('Write a message first.')
    expect(within(panel).getByRole('textbox', { name: 'Message' })).toHaveAttribute('aria-invalid', 'true')
    expect(await getMessages('p-khatet')).toHaveLength(3)
  })

  it('lets a view-only member send messages', async () => {
    resetMockServer({ signedInAs: 'u-ali' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    await user.type(within(panel).getByRole('textbox', { name: 'Message' }), 'I can read the board')
    await user.click(within(panel).getByRole('button', { name: 'Send message' }))
    expect(await within(panel).findByText('I can read the board')).toBeInTheDocument()
  })

  it('shows an empty state in a project without messages', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user, '/projects/p-study/board')
    expect(await within(panel).findByText('No messages yet')).toBeInTheDocument()
  })

  it("shows a teammate's new message on the next refresh", async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    await within(panel).findByRole('log')
    addSampleMessage('p-khatet', 'u-omar', 'Review done, looks good')
    expect(await within(panel).findByText('Review done, looks good', {}, { timeout: 5000 })).toBeInTheDocument()
  })

  it('keeps the text and shows the error when sending fails', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    failNextCall('sendMessage', new ApiError({ code: 'NETWORK', status: 0, message: 'Khatet could not be reached.' }))
    const box = within(panel).getByRole('textbox', { name: 'Message' })
    await user.type(box, 'Hello{Enter}')
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Khatet could not be reached.')
    expect(box).toHaveValue('Hello')
  })

  it('shows an error with Try again when the chat cannot load', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    failNextCall('getMessages', new ApiError({ code: 'NETWORK', status: 0, message: 'Khatet could not be reached.' }))
    const user = userEvent.setup()
    const panel = await openChat(user)
    expect(await within(panel).findByText('The chat could not be loaded')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Try again' }))
    expect(await within(panel).findByRole('log')).toBeInTheDocument()
  })

  it('closes with Esc and returns focus to the chat button', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    await openChat(user)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Project chat' })).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Project chat' })).toHaveFocus())
  })
})

describe('task references in chat (US-25)', () => {
  it('lists tasks after #, attaches the picked one above the input and sends it as a task card', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    await within(panel).findByRole('log')
    const box = within(panel).getByRole('textbox', { name: 'Message' })
    await user.type(box, 'Look at #csv')
    const list = within(panel).getByRole('listbox', { name: 'Tasks to mention' })
    expect(within(list).getAllByRole('option')).toHaveLength(1)
    await user.keyboard('{Enter}')
    expect(box).toHaveValue('Look at ')
    expect(box).toHaveAttribute('placeholder', 'Add a message about this task...')
    const preview = within(panel).getByLabelText('Referenced task')
    expect(preview).toHaveTextContent('Referencing task')
    expect(preview).toHaveTextContent('Fix CSV validation errors')
    await user.type(box, 'please{Enter}')
    expect((await getMessages('p-khatet')).at(-1).text).toBe('#[task:t-6] Look at please')
    expect(within(panel).queryByRole('listbox')).not.toBeInTheDocument()
    expect(within(panel).queryByLabelText('Referenced task')).not.toBeInTheDocument()
    expect(await within(panel).findByRole('button', { name: 'Open task Fix CSV validation errors, blocked' })).toBeInTheDocument()
  })

  it('lets the user remove an attached task reference before sending', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    await within(panel).findByRole('log')
    const box = within(panel).getByRole('textbox', { name: 'Message' })
    await user.type(box, '#csv{Enter}')
    expect(within(panel).getByLabelText('Referenced task')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Remove' }))
    expect(within(panel).queryByLabelText('Referenced task')).not.toBeInTheDocument()
    expect(box).toHaveAttribute('placeholder', 'Message, # for a task, @ for a member')
    expect(box).toHaveFocus()
  })

  it('moves through the list with the arrow keys and closes it with Esc, keeping the chat open', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    await within(panel).findByRole('log')
    const box = within(panel).getByRole('textbox', { name: 'Message' })
    await user.type(box, '#board')
    const options = within(panel).getAllByRole('option')
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowDown}')
    expect(within(panel).getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Escape}')
    expect(within(panel).queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Project chat' })).toBeInTheDocument()
  })

  it('opens the mentioned task from its card', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    addSampleMessage('p-khatet', 'u-omar', 'Blocked on #[task:t-6] still')
    const user = userEvent.setup()
    const panel = await openChat(user)
    const card = await within(panel).findByRole('button', { name: 'Open task Fix CSV validation errors, blocked' })
    expect(card).toHaveTextContent('Task')
    expect(card).toHaveTextContent('In Progress')
    expect(card).toHaveTextContent('Assigned to')
    await user.click(card)
    expect(await screen.findByRole('dialog', { name: 'Fix CSV validation errors' })).toBeInTheDocument()
  })

  it('shows a deleted task without a link', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    addSampleMessage('p-khatet', 'u-omar', '#[task:t-gone] was here before')
    const user = userEvent.setup()
    const panel = await openChat(user)
    expect(await within(panel).findByText('Deleted task')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /Open task/ })).not.toBeInTheDocument()
  })

  it('sends with Enter right after a picked task', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    await within(panel).findByRole('log')
    const box = within(panel).getByRole('textbox', { name: 'Message' })
    await user.type(box, 'See #hierarchy{Enter}')
    expect(within(panel).queryByRole('listbox')).not.toBeInTheDocument()
    await user.keyboard('{Enter}')
    await waitFor(async () => expect((await getMessages('p-khatet')).at(-1).text).toBe('#[task:t-8] See'))
  })

  it('opens the chat with the task attached from Reference in chat in task details', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    renderApp('/projects/p-khatet/board?task=t-6')
    const details = await screen.findByRole('dialog', { name: 'Fix CSV validation errors' }, { timeout: 5000 })
    await user.click(within(details).getByRole('button', { name: 'Reference in chat' }))

    const panel = await screen.findByRole('complementary', { name: 'Project chat' })
    expect(screen.queryByRole('dialog', { name: 'Fix CSV validation errors' })).not.toBeInTheDocument()
    const preview = await within(panel).findByLabelText('Referenced task')
    expect(preview).toHaveTextContent('Fix CSV validation errors')
    const box = within(panel).getByRole('textbox', { name: 'Message' })
    expect(box).toHaveValue('')
    expect(box).toHaveAttribute('placeholder', 'Add a message about this task...')
    expect(box).toHaveFocus()
    await user.type(box, 'is ready{Enter}')
    await waitFor(async () => expect((await getMessages('p-khatet')).at(-1).text).toBe('#[task:t-6] is ready'))
  })
})

describe('member mentions in chat', () => {
  it('lists the other members after @ and sends the picked one as @username', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    const user = userEvent.setup()
    const panel = await openChat(user)
    await within(panel).findByRole('log')
    const box = within(panel).getByRole('textbox', { name: 'Message' })
    await user.type(box, 'Thanks @')
    const list = await within(panel).findByRole('listbox', { name: 'Members to mention' })
    expect(within(list).queryByRole('option', { name: 'fahad' })).not.toBeInTheDocument()
    await user.type(box, 'om')
    expect(within(panel).getAllByRole('option')).toHaveLength(1)
    await user.keyboard('{Enter}')
    expect(box).toHaveValue('Thanks @omar ')
    await user.type(box, 'for the review{Enter}')
    await waitFor(async () => expect((await getMessages('p-khatet')).at(-1).text).toBe('Thanks @omar for the review'))
    const log = within(panel).getByRole('log')
    expect(await within(log).findByText('@omar')).toBeInTheDocument()
  })

  it('shows a mention only for project members and marks one that names the reader', async () => {
    resetMockServer({ signedInAs: 'u-fahad' })
    addSampleMessage('p-khatet', 'u-omar', 'Ping @fahad and @stranger')
    const user = userEvent.setup()
    const panel = await openChat(user)
    const mention = await within(panel).findByText('@fahad')
    expect(mention).toHaveAttribute('title', 'Mentions you')
    expect(within(panel).queryByText('@stranger')).not.toBeInTheDocument()
    expect(within(panel).getByText(/and @stranger/)).toBeInTheDocument()
  })
})

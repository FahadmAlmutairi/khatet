// US-25: a task mentioned in chat is stored in the message text as #[task:<taskId>]
// (docs/api-contract.md, Project chat). The message box shows "#Task title" instead, and the
// token is put in only when the message is sent.

const TOKEN = /#\[task:([^\]\s]+)\]/g

export function taskToken(taskId) {
  return `#[task:${taskId}]`
}

// The message as text parts and task parts, in order.
export function splitMessage(text) {
  const parts = []
  let last = 0
  for (const match of text.matchAll(TOKEN)) {
    if (match.index > last) parts.push({ type: 'text', text: text.slice(last, match.index) })
    parts.push({ type: 'task', taskId: match[1] })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push({ type: 'text', text: text.slice(last) })
  return parts
}

// Swaps each "#Task title" picked from the list for its token. A label the writer has since
// changed no longer matches and stays plain text. Longer labels go first, so "#Fix CSV" does not
// eat the start of "#Fix CSV validation errors".
export function encodeReferences(text, references) {
  const sorted = [...references].sort((a, b) => b.label.length - a.label.length)
  let result = text
  for (const { label, taskId } of sorted) result = result.split(`#${label}`).join(taskToken(taskId))
  return result
}

// The "#..." being typed just before the caret, if any: a # at the start or after a space,
// followed by up to 60 characters on the same line.
export function mentionAt(text, caret) {
  const before = text.slice(0, caret)
  const match = before.match(/(^|\s)#([^\n#]{0,60})$/)
  if (!match) return null
  return { start: caret - match[2].length - 1, query: match[2] }
}

// Chat mentions: "@username" stays plain text in the message, so the API needs no change.
// Usernames are 3 to 20 lowercase letters, digits or "_" (USERNAME_PATTERN in the API).
// It shows as a mention only when the name is a member of the project.
const MEMBER = /(^|[^\w@])@([a-z0-9_]{3,20})(?!\w)/gi

// Splits each text part further into text and member parts, for the given usernames.
export function splitMentions(parts, usernames) {
  if (!usernames || usernames.size === 0) return parts
  const result = []
  for (const part of parts) {
    if (part.type !== 'text') {
      result.push(part)
      continue
    }
    let last = 0
    for (const match of part.text.matchAll(MEMBER)) {
      const username = match[2].toLowerCase()
      if (!usernames.has(username)) continue
      const start = match.index + match[1].length
      if (start > last) result.push({ type: 'text', text: part.text.slice(last, start) })
      result.push({ type: 'member', username })
      last = start + 1 + match[2].length
    }
    if (last < part.text.length) result.push({ type: 'text', text: part.text.slice(last) })
  }
  return result
}

// The "@..." being typed just before the caret, if any: an @ at the start or after a space.
export function memberMentionAt(text, caret) {
  const before = text.slice(0, caret)
  const match = before.match(/(^|\s)@([a-z0-9_]{0,20})$/i)
  if (!match) return null
  return { start: caret - match[2].length - 1, query: match[2] }
}

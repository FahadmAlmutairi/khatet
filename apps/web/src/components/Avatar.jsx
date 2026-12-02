// Khatet's own default avatars: each username always gets the same calm colour from the brand's
// earthy palette, with a soft light from the top left. White initials pass 4.5:1 on every colour.
const AVATAR_COLOURS = ['#2f5d46', '#1f6a63', '#6b4a8a', '#a14a2e', '#3d5a80', '#5f6b2a', '#8a4b62', '#4a5568']

function colourFor(username) {
  let hash = 0
  for (const char of username) hash = (hash * 31 + char.codePointAt(0)) >>> 0
  return AVATAR_COLOURS[hash % AVATAR_COLOURS.length]
}

function initialsFor(username) {
  return username.replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase()
}

export default function Avatar({ username, size = 'md' }) {
  const sizeClass = {
    xs: 'size-6 text-xs',
    sm: 'size-7 text-xs',
    md: 'size-8 text-xs',
    // Members list: 40px on mobile, 36px on desktop (Figma 737:2 and 211:198).
    lg: 'size-10 text-xs font-semibold lg:size-9',
  }[size]
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-white font-medium leading-4 text-white ${sizeClass}`}
      style={{
        backgroundColor: colourFor(username),
        backgroundImage: 'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.22), rgba(255,255,255,0) 60%)',
      }}
      title={`${username}`}
    >
      <span aria-hidden="true">{initialsFor(username)}</span>
    </span>
  )
}

// Shows up to `max` avatars, then a "+N" chip, with every username in the accessible name.
export function AvatarStack({ users, max = 3 }) {
  const shown = users.slice(0, max)
  const extra = users.length - shown.length
  const label = `Assigned to ${users.map((user) => `${user.username}`).join(', ')}`

  return (
    <span role="img" aria-label={label} className="flex -space-x-1">
      {shown.map((user) => (
        <Avatar key={user.id} username={user.username} />
      ))}
      {extra > 0 && (
        <span
          aria-hidden="true"
          className="inline-flex size-8 items-center justify-center rounded-full border-2 border-white bg-surface-subtle text-xs font-medium text-heading"
        >
          +{extra}
        </span>
      )}
    </span>
  )
}

import { describe, expect, it } from 'vitest'
import { buildTimeline, isOverdue, timelineList } from './timelineData.js'

// Noon in Riyadh on Monday 23 November 2026.
const now = new Date('2026-11-23T09:00:00Z')

function task(id, title, dueDate, extra = {}) {
  return { id, title, dueDate, status: 'TODO', isBlocked: false, ...extra }
}

const tasks = [
  task('a', 'Write tests', '2026-10-20'),
  task('b', 'Agree the scope', '2026-09-10', { status: 'DONE' }),
  task('c', 'Fix the header', '2026-10-05'),
  task('d', 'Book the demo room', '2026-12-01'),
  task('e', 'Undated idea', null),
  task('f', 'Write the release notes', '2026-11-30'),
]

describe('buildTimeline (US-29)', () => {
  const timeline = buildTimeline({ tasks, now })

  it('orders dated tasks by due date', () => {
    expect(timeline.tasks.map((item) => item.id)).toEqual(['b', 'c', 'a', 'f', 'd'])
  })

  it('leaves tasks without a due date out and counts them', () => {
    expect(timeline.tasks.map((item) => item.id)).not.toContain('e')
    expect(timeline.undatedCount).toBe(1)
    expect(timeline.datedCount).toBe(5)
  })

  it('covers whole months from the first date to the last, today included', () => {
    expect(timeline.today).toBe('2026-11-23')
    expect(timeline.months.map((month) => month.label)).toEqual(['Sep', 'Oct', 'Nov', 'Dec'])
    expect(timeline.months[0].year).toBe(2026)
    expect(timeline.months[1].year).toBeNull()
    const total = timeline.months.reduce((sum, month) => sum + month.width, 0)
    expect(total).toBeCloseTo(100)
    expect(timeline.position('2026-09-01')).toBe(0)
    expect(timeline.position('2026-12-31') + timeline.span('2026-12-31', '2026-12-31')).toBeCloseTo(100)
  })

  it('reaches today even when everything is in the past', () => {
    const past = buildTimeline({ tasks: [task('x', 'Old', '2026-03-02')], now })
    expect(past.months[0].key).toBe('2026-03')
    expect(past.months.at(-1).key).toBe('2026-11')
    expect(past.isEmpty).toBe(false)
  })

  it('is empty with no dated tasks', () => {
    const empty = buildTimeline({ tasks: [task('e', 'Undated', null)], now })
    expect(empty.isEmpty).toBe(true)
    expect(empty.undatedCount).toBe(1)
  })

  it('marks open tasks past their due date as overdue, never Done ones', () => {
    expect(isOverdue(tasks[2], '2026-11-23')).toBe(true)
    expect(isOverdue(tasks[1], '2026-11-23')).toBe(false)
    expect(isOverdue(tasks[3], '2026-11-23')).toBe(false)
  })
})

describe('timelineList (US-29 list view)', () => {
  it('puts tasks in date order with today in its place, grouped by month', () => {
    const months = timelineList({ tasks, now })
    expect(months.map((month) => month.heading)).toEqual(['September 2026', 'October 2026', 'November 2026', 'December 2026'])
    const november = months[2].items.map((item) => item.task?.title ?? item.kind)
    expect(november).toEqual(['today', 'Write the release notes'])
    expect(months.flatMap((month) => month.items).some((item) => item.task?.id === 'e')).toBe(false)
  })

  it('keeps items due today above the today line', () => {
    const sameDay = [task('t', 'Kick-off notes', '2026-11-22'), task('u', 'Due today', '2026-11-23')]
    const items = timelineList({ tasks: sameDay, now }).find((month) => month.key === '2026-11').items
    expect(items.map((item) => item.task?.title ?? item.kind)).toEqual(['Kick-off notes', 'Due today', 'today'])
  })
})

// US-20: the places a task can go on this board, for the "Move to" menus on cards and in task
// details: Backlog (with its current name) and the board's columns, left to right. Screens
// outside a board fall back to the five built-in statuses.
import { createContext, useContext } from 'react'
import { STATUSES } from '../../lib/domain.js'

const DEFAULT_LANES = STATUSES.map((status) => ({ ...status, builtIn: true }))

export const BoardLanesContext = createContext(DEFAULT_LANES)

export function useBoardLanes() {
  return useContext(BoardLanesContext)
}

// columns: the board's columns as the board draws them ({ value, label, builtIn, icon, colour }).
export function boardLanes(columns, backlogLabel) {
  return [{ value: 'BACKLOG', label: backlogLabel, builtIn: true }, ...columns]
}

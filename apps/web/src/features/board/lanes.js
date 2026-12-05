// US-20: the places a task can go on this board, for the "Move to" menus on cards and in task
// details: Backlog (with its current name) and the board's columns, left to right. Outside a
// board there is no list, and the menus fall back to the five statuses.
import { createContext, useContext } from 'react'

export const BoardLanesContext = createContext(null)

export function useBoardLanes() {
  return useContext(BoardLanesContext)
}

// columns: the board's columns as the board draws them ({ value, label, builtIn, icon, colour }).
export function boardLanes(columns, backlogLabel) {
  return [{ value: 'BACKLOG', label: backlogLabel, builtIn: true }, ...columns]
}

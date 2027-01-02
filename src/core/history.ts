import type { Routine } from './model'

export const HISTORY_LIMIT = 20

export type RoutineHistory = {
  past: Routine[]
  present: Routine
  future: Routine[]
}

export function createHistory(routine: Routine): RoutineHistory {
  return { past: [], present: routine, future: [] }
}

/** Record a completed routine edit. Equal edits do not consume history. */
export function recordChange(history: RoutineHistory, next: Routine): RoutineHistory {
  if (next === history.present || JSON.stringify(next) === JSON.stringify(history.present)) return history
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
  }
}

export function undo(history: RoutineHistory): RoutineHistory {
  if (history.past.length === 0) return history
  return {
    past: history.past.slice(0, -1),
    present: history.past[history.past.length - 1],
    future: [history.present, ...history.future],
  }
}

export function redo(history: RoutineHistory): RoutineHistory {
  if (history.future.length === 0) return history
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: history.future[0],
    future: history.future.slice(1),
  }
}

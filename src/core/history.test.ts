import { describe, expect, it } from 'vitest'
import type { Routine } from './model'
import { createHistory, recordChange, redo, undo } from './history'

const routine = (name: string): Routine => ({ name, stageWidthFeet: 40, stageDepthFeet: 30, dancers: [], formations: [{ id: 'f1', name: 'One', placements: {} }] })

describe('routine history', () => {
  it('undoes and redoes at least 20 changes', () => {
    let state = createHistory(routine('0'))
    for (let i = 1; i <= 25; i += 1) state = recordChange(state, routine(String(i)))
    expect(state.past).toHaveLength(20)
    for (let i = 0; i < 20; i += 1) state = undo(state)
    expect(state.present.name).toBe('5')
    for (let i = 0; i < 20; i += 1) state = redo(state)
    expect(state.present.name).toBe('25')
  })
  it('clears redo history after a new change', () => {
    let state = recordChange(createHistory(routine('A')), routine('B'))
    state = undo(state)
    state = recordChange(state, routine('C'))
    expect(state.future).toEqual([])
    expect(redo(state)).toBe(state)
  })
  it('does not add a step when the routine did not change', () => {
    const state = createHistory(routine('A'))
    expect(recordChange(state, state.present)).toBe(state)
    expect(recordChange(state, routine('A'))).toBe(state)
  })
})

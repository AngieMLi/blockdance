import { describe, expect, it } from 'vitest'
import type { Routine } from './model'
import { parseRoutineFile, serializeRoutine, validateRoutine } from './routineFile'

const valid: Routine = { name: 'Show', stageWidthFeet: 40, stageDepthFeet: 30, dancers: [{ id: 'd1', name: 'A', colour: 'red' }], formations: [{ id: 'f1', name: 'Start', placements: { d1: { kind: 'onstage', position: { x: 0, y: 2 } } } }] }

describe('versioned routine files', () => {
  it('round trips a valid routine', () => { expect(parseRoutineFile(serializeRoutine(valid))).toEqual(valid) })
  it('rejects invalid version, missing placements, duplicate ids, and non-finite positions', () => {
    expect(parseRoutineFile(JSON.stringify({ version: 9, routine: valid }))).toBeUndefined()
    expect(validateRoutine({ ...valid, formations: [{ ...valid.formations[0], placements: {} }] })).toBe(false)
    expect(validateRoutine({ ...valid, dancers: [...valid.dancers, valid.dancers[0]] })).toBe(false)
    expect(validateRoutine({ ...valid, formations: [{ ...valid.formations[0], placements: { d1: { kind: 'onstage', position: { x: Infinity, y: 0 } } } }] })).toBe(false)
    expect(parseRoutineFile('{broken')).toBeUndefined()
  })
})

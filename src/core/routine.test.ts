import { describe, expect, it } from 'vitest'
import type { Routine } from './model'
import { parsePastedNames, routineReducer } from './routine'

const initialRoutine: Routine = {
  name: 'Test routine',
  stageWidthFeet: 40,
  stageDepthFeet: 30,
  dancers: [
    { id: 'd1', name: 'Avery', colour: 'red' },
    { id: 'd2', name: 'Avery', colour: 'blue' },
  ],
  formations: [
    {
      id: 'f1',
      name: 'Start',
      placements: {
        d1: { kind: 'onstage', position: { x: 0, y: 0 } },
        d2: { kind: 'onstage', position: { x: 2, y: 0 } },
      },
    },
    {
      id: 'f2',
      name: 'End',
      placements: {
        d1: { kind: 'onstage', position: { x: 4, y: 0 } },
        d2: { kind: 'onstage', position: { x: 6, y: 0 } },
      },
    },
  ],
}

describe('parsePastedNames', () => {
  it('trims names, skips blank lines, and keeps duplicate names', () => {
    expect(parsePastedNames('  Avery Kim  \r\n\nJordan Lee\n Avery Kim \r')).toEqual([
      'Avery Kim',
      'Jordan Lee',
      'Avery Kim',
    ])
  })
})

describe('routineReducer roster actions', () => {
  it('adds dancers with supplied ids to the stage-right wing in every formation', () => {
    const result = routineReducer(initialRoutine, {
      type: 'addDancers',
      dancers: [
        { id: 'd3', name: 'Sam', colour: 'green' },
        { id: 'd4', name: 'Sam', colour: 'purple' },
      ],
    })

    expect(result.dancers.slice(-2).map(({ id, name }) => [id, name])).toEqual([
      ['d3', 'Sam'], ['d4', 'Sam'],
    ])
    for (const formation of result.formations) {
      expect(formation.placements.d3).toMatchObject({ kind: 'offstage', side: 'stageRight' })
      expect(formation.placements.d4).toMatchObject({ kind: 'offstage', side: 'stageRight' })
      expect(formation.placements.d3).not.toEqual(formation.placements.d4)
    }
  })

  it('renames one dancer without changing duplicate names on other dancers', () => {
    const result = routineReducer(initialRoutine, {
      type: 'renameDancer', dancerId: 'd1', name: '  Avery J.  ',
    })
    expect(result.dancers.map(({ name }) => name)).toEqual(['Avery J.', 'Avery'])
  })

  it('removes one dancer from the roster and every formation', () => {
    const result = routineReducer(initialRoutine, { type: 'removeDancer', dancerId: 'd1' })
    expect(result.dancers.map(({ id }) => id)).toEqual(['d2'])
    expect(result.formations.map(({ placements }) => Object.keys(placements))).toEqual([
      ['d2'], ['d2'],
    ])
  })
})

describe('routineReducer formation actions', () => {
  it('adds a deep copy immediately after its source using the supplied id', () => {
    const result = routineReducer(initialRoutine, {
      type: 'addFormation',
      id: 'f3',
      name: 'Copy',
      sourceFormationId: 'f1',
    })

    expect(result.formations.map(({ id }) => id)).toEqual(['f1', 'f3', 'f2'])
    expect(result.formations[1].placements).toEqual(initialRoutine.formations[0].placements)
    expect(result.formations[1].placements).not.toBe(initialRoutine.formations[0].placements)
    expect(result.formations[1].placements.d1).not.toBe(initialRoutine.formations[0].placements.d1)
  })

  it('renames and reorders formations', () => {
    const renamed = routineReducer(initialRoutine, {
      type: 'renameFormation', formationId: 'f2', name: '  Finish  ',
    })
    const reordered = routineReducer(renamed, {
      type: 'moveFormation', formationId: 'f2', direction: -1,
    })

    expect(reordered.formations.map(({ id, name }) => [id, name])).toEqual([
      ['f2', 'Finish'], ['f1', 'Start'],
    ])
  })

  it('does not remove the last formation', () => {
    const onlyFormation: Routine = { ...initialRoutine, formations: [initialRoutine.formations[0]] }
    const result = routineReducer(onlyFormation, { type: 'removeFormation', formationId: 'f1' })
    expect(result).toBe(onlyFormation)
  })
})

describe('routineReducer formation isolation', () => {
  it('moving a dancer in one formation leaves every other formation unchanged', () => {
    const result = routineReducer(initialRoutine, {
      type: 'moveDancers',
      formationId: 'f1',
      dancerIds: ['d1'],
      startPositions: { d1: { x: 0, y: 0 } },
      delta: { x: 3, y: 2 },
      dropPosition: { x: 3, y: 2 },
    })

    expect(result.formations[0].placements.d1).toEqual({
      kind: 'onstage', position: { x: 3, y: 2 },
    })
    expect(result.formations[1]).toBe(initialRoutine.formations[1])
    expect(result.formations[1].placements).toEqual(initialRoutine.formations[1].placements)
  })
})

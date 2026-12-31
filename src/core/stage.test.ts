import { describe, expect, it } from 'vitest'
import {
  getDropPlacement,
  getOffstageQueuePosition,
  moveDancers,
  OFFSTAGE_DANCER_RADIUS_FEET,
  OFFSTAGE_QUEUE_SPACING_FEET,
  positionToSvgPoint,
  svgPointToPosition,
} from './stage'

const bounds = { widthFeet: 40, depthFeet: 30 }

describe('stage coordinate conversion', () => {
  it('uses the centre as the origin and flips SVG y into upstage feet', () => {
    expect(svgPointToPosition(0, 0)).toEqual({ x: 0, y: 0 })
    expect(svgPointToPosition(8, -6)).toEqual({ x: 8, y: 6 })
  })

  it('converts stored positions back to SVG coordinates', () => {
    expect(positionToSvgPoint({ x: -4, y: 7 })).toEqual({ x: -4, y: -7 })
  })

  it('round trips positions without changing their scale', () => {
    const position = { x: 13.25, y: -9.5 }
    const point = positionToSvgPoint(position)
    expect(svgPointToPosition(point.x, point.y)).toEqual(position)
  })
})

describe('drop placement', () => {
  it('keeps drops inside the stage onstage', () => {
    expect(getDropPlacement({ x: 0, y: 0 }, bounds)).toEqual({
      kind: 'onstage',
      position: { x: 0, y: 0 },
    })
  })

  it.each([
    [{ x: -22, y: 0 }, { kind: 'offstage', side: 'stageRight' }],
    [{ x: 22, y: 0 }, { kind: 'offstage', side: 'stageLeft' }],
  ] as const)('recognizes offstage area %j', (position, expected) => {
    expect(getDropPlacement(position, bounds)).toEqual(expected)
  })

  it('rejects drops outside the stage and all offstage areas', () => {
    expect(getDropPlacement({ x: 22, y: 17 }, bounds)).toBeUndefined()
    expect(getDropPlacement({ x: 0, y: -17 }, bounds)).toBeUndefined()
  })
})

describe('offstage queues', () => {
  it.each(['stageLeft', 'stageRight'] as const)(
    'fits 20 and 40 non-overlapping dancers in the %s wing',
    (side) => {
      for (const count of [20, 40]) {
        const positions = Array.from({ length: count }, (_, index) =>
          getOffstageQueuePosition(side, index, bounds),
        )

        for (const position of positions) {
          const insideWing = side === 'stageRight'
            ? position.x - OFFSTAGE_DANCER_RADIUS_FEET >= -30 &&
              position.x + OFFSTAGE_DANCER_RADIUS_FEET <= -20
            : position.x - OFFSTAGE_DANCER_RADIUS_FEET >= 20 &&
              position.x + OFFSTAGE_DANCER_RADIUS_FEET <= 30
          expect(insideWing).toBe(true)
          expect(position.y - OFFSTAGE_DANCER_RADIUS_FEET).toBeGreaterThanOrEqual(-15)
          expect(position.y + OFFSTAGE_DANCER_RADIUS_FEET).toBeLessThanOrEqual(15)
        }

        for (let first = 0; first < positions.length; first += 1) {
          for (let second = first + 1; second < positions.length; second += 1) {
            const dx = positions[first].x - positions[second].x
            const dy = positions[first].y - positions[second].y
            expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(
              OFFSTAGE_QUEUE_SPACING_FEET - 1e-10,
            )
          }
        }
      }
    },
  )

  it('maps the dancer-facing sides to opposite screen edges', () => {
    expect(getOffstageQueuePosition('stageRight', 0, bounds).x).toBeLessThan(-20)
    expect(getOffstageQueuePosition('stageLeft', 0, bounds).x).toBeGreaterThan(20)
  })
})

describe('moveDancers', () => {
  const initialPlacements = {
    a: { kind: 'onstage' as const, position: { x: 0, y: 0 } },
    b: { kind: 'onstage' as const, position: { x: 2, y: 0 } },
    c: { kind: 'onstage' as const, position: { x: 8, y: 0 } },
  }
  const startPositions = {
    a: { x: 0, y: 0 },
    b: { x: 2, y: 0 },
    c: { x: 8, y: 0 },
  }

  it('moves each requested dancer by the same feet delta and leaves others alone', () => {
    const result = moveDancers({
      placements: initialPlacements,
      startPositions,
      dancerIds: ['a', 'b'],
      delta: { x: 3, y: -2 },
      dropPosition: { x: 3, y: -2 },
      bounds,
    })

    expect(result?.a).toEqual({ kind: 'onstage', position: { x: 3, y: -2 } })
    expect(result?.b).toEqual({ kind: 'onstage', position: { x: 5, y: -2 } })
    expect(result?.c).toEqual(initialPlacements.c)
  })

  it('uses the same stage-edge rule for a single dancer', () => {
    const result = moveDancers({
      placements: initialPlacements,
      startPositions: { ...startPositions, a: { x: 15, y: 0 } },
      dancerIds: ['a'],
      delta: { x: 5, y: 0 },
      dropPosition: { x: 20, y: 0 },
      bounds,
    })

    expect(result?.a).toEqual({
      kind: 'onstage',
      position: { x: 20 - OFFSTAGE_DANCER_RADIUS_FEET, y: 0 },
    })
  })

  it('shifts a group only as much as needed to fit its full circles onstage', () => {
    const result = moveDancers({
      placements: initialPlacements,
      startPositions: { a: { x: 17, y: 0 }, b: { x: 19, y: 0 } },
      dancerIds: ['a', 'b'],
      delta: { x: 2, y: 0 },
      dropPosition: { x: 19, y: 0 },
      bounds,
    })

    const a = result?.a
    const b = result?.b
    expect(a?.kind).toBe('onstage')
    expect(b?.kind).toBe('onstage')
    if (a?.kind === 'onstage' && b?.kind === 'onstage') {
      expect(a.position).toEqual({ x: 18 - OFFSTAGE_DANCER_RADIUS_FEET, y: 0 })
      expect(b.position).toEqual({ x: 20 - OFFSTAGE_DANCER_RADIUS_FEET, y: 0 })
      expect(b.position.x - a.position.x).toBe(2)
    }
  })

  it('moves every selected dancer to the wing where the held dancer lands', () => {
    const result = moveDancers({
      placements: initialPlacements,
      startPositions,
      dancerIds: ['a', 'b'],
      delta: { x: -22, y: 0 },
      dropPosition: { x: -22, y: 0 },
      bounds,
    })

    expect(result?.a).toEqual({ kind: 'offstage', side: 'stageRight' })
    expect(result?.b).toEqual({ kind: 'offstage', side: 'stageRight' })
    expect(result?.c).toEqual(initialPlacements.c)
  })

  it('rejects a group that cannot fit and a drop outside every area', () => {
    const tooWide = moveDancers({
      placements: initialPlacements,
      startPositions: { a: { x: -20, y: 0 }, b: { x: 20, y: 0 } },
      dancerIds: ['a', 'b'],
      delta: { x: 0, y: 0 },
      dropPosition: { x: 0, y: 0 },
      bounds,
    })
    const invalidDrop = moveDancers({
      placements: initialPlacements,
      startPositions,
      dancerIds: ['a', 'b'],
      delta: { x: 0, y: -17 },
      dropPosition: { x: 0, y: -17 },
      bounds,
    })

    expect(tooWide).toBeUndefined()
    expect(invalidDrop).toBeUndefined()
  })
})

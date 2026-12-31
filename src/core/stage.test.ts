import { describe, expect, it } from 'vitest'
import {
  getDropPlacement,
  getOffstageQueuePosition,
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

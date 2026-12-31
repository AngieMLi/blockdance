import { describe, expect, it } from 'vitest'
import { getDropPlacement, getOffstageQueuePosition, positionToSvgPoint, svgPointToPosition } from './stage'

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
    [{ x: -22, y: 0 }, { kind: 'offstage', side: 'left' }],
    [{ x: 22, y: 0 }, { kind: 'offstage', side: 'right' }],
    [{ x: 0, y: 17 }, { kind: 'offstage', side: 'back' }],
  ] as const)('recognizes offstage area %j', (position, expected) => {
    expect(getDropPlacement(position, bounds)).toEqual(expected)
  })

  it('rejects drops outside the stage and all offstage areas', () => {
    expect(getDropPlacement({ x: 22, y: 17 }, bounds)).toBeUndefined()
    expect(getDropPlacement({ x: 0, y: -17 }, bounds)).toBeUndefined()
  })
})

describe('offstage queues', () => {
  it('gives dancers on the same side distinct positions', () => {
    const positions = Array.from({ length: 20 }, (_, index) =>
      getOffstageQueuePosition('left', index, bounds),
    )
    expect(new Set(positions.map(({ x, y }) => `${x},${y}`)).size).toBe(20)
  })

  it('places each queue beyond its matching edge', () => {
    expect(getOffstageQueuePosition('left', 0, bounds).x).toBeLessThan(-20)
    expect(getOffstageQueuePosition('right', 0, bounds).x).toBeGreaterThan(20)
    expect(getOffstageQueuePosition('back', 0, bounds).y).toBeGreaterThan(15)
  })
})

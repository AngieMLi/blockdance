import type { OffstageSide, Placement, Position } from './model'

export const OFFSTAGE_DANCER_RADIUS_FEET = 0.72
export const OFFSTAGE_QUEUE_SPACING_FEET = 2.4

export type StageBounds = {
  widthFeet: number
  depthFeet: number
}

/** SVG uses y-down coordinates; formation positions use y-up feet from centre. */
export function svgPointToPosition(svgX: number, svgY: number): Position {
  return { x: svgX, y: svgY === 0 ? 0 : -svgY }
}

/** Inverse of svgPointToPosition, useful when drawing stored positions. */
export function positionToSvgPoint(position: Position): { x: number; y: number } {
  return { x: position.x, y: position.y === 0 ? 0 : -position.y }
}

export function getDropPlacement(
  position: Position,
  bounds: StageBounds,
): Placement | undefined {
  const halfWidth = bounds.widthFeet / 2
  const halfDepth = bounds.depthFeet / 2

  if (
    position.x >= -halfWidth && position.x <= halfWidth &&
    position.y >= -halfDepth && position.y <= halfDepth
  ) {
    return { kind: 'onstage', position }
  }

  if (position.x < -halfWidth && position.y >= -halfDepth && position.y <= halfDepth) {
    // Dancers facing the audience see stage right on screen-left.
    return { kind: 'offstage', side: 'stageRight' }
  }
  if (position.x > halfWidth && position.y >= -halfDepth && position.y <= halfDepth) {
    return { kind: 'offstage', side: 'stageLeft' }
  }

  return undefined
}

/** Arrange queued dancers in spaced rows just beyond their chosen stage edge. */
export function getOffstageQueuePosition(
  side: OffstageSide,
  index: number,
  bounds: StageBounds,
): Position {
  const halfWidth = bounds.widthFeet / 2
  const halfDepth = bounds.depthFeet / 2
  const spacing = OFFSTAGE_QUEUE_SPACING_FEET
  const columns = 4
  const column = index % columns
  const row = Math.floor(index / columns)
  const x = halfWidth + 1.5 + column * spacing
  const screenSide = side === 'stageRight' ? -1 : 1

  return {
    x: screenSide * x,
    // Reserve the top of each wing for its label, then queue down the wing.
    y: halfDepth - 4.5 - row * spacing,
  }
}

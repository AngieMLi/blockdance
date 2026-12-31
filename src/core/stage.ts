import type { OffstageSide, Placement, Position } from './model'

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
    return { kind: 'offstage', side: 'left' }
  }
  if (position.x > halfWidth && position.y >= -halfDepth && position.y <= halfDepth) {
    return { kind: 'offstage', side: 'right' }
  }
  if (position.y > halfDepth && position.x >= -halfWidth && position.x <= halfWidth) {
    return { kind: 'offstage', side: 'back' }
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
  const spacing = 2.4

  if (side === 'left' || side === 'right') {
    const rows = 5
    const row = index % rows
    const column = Math.floor(index / rows)
    return {
      x: (side === 'left' ? -1 : 1) * (halfWidth + 1.5 + column * spacing),
      y: halfDepth - 2.5 - row * spacing,
    }
  }

  const columns = Math.max(1, Math.floor(bounds.widthFeet / spacing))
  const column = index % columns
  const row = Math.floor(index / columns)
  return {
    x: -halfWidth + spacing / 2 + column * spacing,
    y: halfDepth + 1.5 + row * spacing,
  }
}

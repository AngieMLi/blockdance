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

export type GroupMoveInput = {
  placements: Record<string, Placement>
  startPositions: Record<string, Position>
  dancerIds: string[]
  delta: Position
  dropPosition: Position
  bounds: StageBounds
  dancerRadius?: number
}

/** Move dancers together, keeping their full circles onstage or moving all to one wing. */
export function moveDancers(input: GroupMoveInput): Record<string, Placement> | undefined {
  const {
    placements,
    startPositions,
    dancerIds,
    delta,
    dropPosition,
    bounds,
    dancerRadius = OFFSTAGE_DANCER_RADIUS_FEET,
  } = input
  if (dancerIds.length === 0) return undefined

  const dropPlacement = getDropPlacement(dropPosition, bounds)
  if (!dropPlacement) return undefined

  const nextPlacements = { ...placements }
  if (dropPlacement.kind === 'offstage') {
    for (const dancerId of dancerIds) {
      if (!placements[dancerId]) return undefined
      nextPlacements[dancerId] = { kind: 'offstage', side: dropPlacement.side }
    }
    return nextPlacements
  }

  const movedPositions = dancerIds.map((dancerId) => {
    const start = startPositions[dancerId]
    return start ? { dancerId, x: start.x + delta.x, y: start.y + delta.y } : undefined
  })
  if (movedPositions.some((position) => !position)) return undefined

  const positions = movedPositions as Array<{ dancerId: string; x: number; y: number }>
  const minX = Math.min(...positions.map(({ x }) => x))
  const maxX = Math.max(...positions.map(({ x }) => x))
  const minY = Math.min(...positions.map(({ y }) => y))
  const maxY = Math.max(...positions.map(({ y }) => y))
  const minAllowedX = -bounds.widthFeet / 2 + dancerRadius
  const maxAllowedX = bounds.widthFeet / 2 - dancerRadius
  const minAllowedY = -bounds.depthFeet / 2 + dancerRadius
  const maxAllowedY = bounds.depthFeet / 2 - dancerRadius

  if (
    maxX - minX > maxAllowedX - minAllowedX ||
    maxY - minY > maxAllowedY - minAllowedY
  ) {
    return undefined
  }

  const correctionX = minX < minAllowedX
    ? minAllowedX - minX
    : maxX > maxAllowedX ? maxAllowedX - maxX : 0
  const correctionY = minY < minAllowedY
    ? minAllowedY - minY
    : maxY > maxAllowedY ? maxAllowedY - maxY : 0

  for (const position of positions) {
    nextPlacements[position.dancerId] = {
      kind: 'onstage',
      position: { x: position.x + correctionX, y: position.y + correctionY },
    }
  }
  return nextPlacements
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

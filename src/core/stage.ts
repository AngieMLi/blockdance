import type { OffstageSide, Placement, Position } from './model'

export const OFFSTAGE_DANCER_RADIUS_FEET = 0.72
export const OFFSTAGE_QUEUE_SPACING_FEET = 2.4
export const OFFSTAGE_WING_WIDTH_FEET = 10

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
  dancerRadius = OFFSTAGE_DANCER_RADIUS_FEET,
): Placement | undefined {
  const halfWidth = bounds.widthFeet / 2
  const halfDepth = bounds.depthFeet / 2

  if (
    position.x >= -halfWidth && position.x <= halfWidth &&
    position.y >= -halfDepth && position.y <= halfDepth
  ) {
    return { kind: 'onstage', position }
  }

  if (
    position.x < -halfWidth && position.x >= -halfWidth - OFFSTAGE_WING_WIDTH_FEET &&
    position.y >= -halfDepth && position.y <= halfDepth
  ) {
    // Dancers facing the audience see stage right on screen-left.
    return {
      kind: 'offstage',
      side: 'stageRight',
      position: {
        x: Math.max(-halfWidth - OFFSTAGE_WING_WIDTH_FEET + dancerRadius,
          Math.min(position.x, -halfWidth - dancerRadius)),
        y: Math.max(-halfDepth + dancerRadius,
          Math.min(position.y, halfDepth - dancerRadius)),
      },
    }
  }
  if (
    position.x > halfWidth && position.x <= halfWidth + OFFSTAGE_WING_WIDTH_FEET &&
    position.y >= -halfDepth && position.y <= halfDepth
  ) {
    return {
      kind: 'offstage',
      side: 'stageLeft',
      position: {
        x: Math.min(halfWidth + OFFSTAGE_WING_WIDTH_FEET - dancerRadius,
          Math.max(position.x, halfWidth + dancerRadius)),
        y: Math.max(-halfDepth + dancerRadius,
          Math.min(position.y, halfDepth - dancerRadius)),
      },
    }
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

/** Move dancers together, keeping their full circles inside the stage or a wing. */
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
    const proposedPositions = dancerIds.map((dancerId) => {
      const start = startPositions[dancerId]
      return start ? { dancerId, x: start.x + delta.x, y: start.y + delta.y } : undefined
    })
    if (proposedPositions.some((position) => !position || !placements[position.dancerId])) {
      return undefined
    }

    const positions = proposedPositions as Array<{ dancerId: string; x: number; y: number }>
    const wingEdges = getWingCenterBounds(dropPlacement.side, bounds, dancerRadius)
    const minX = Math.min(...positions.map(({ x }) => x))
    const maxX = Math.max(...positions.map(({ x }) => x))
    const minY = Math.min(...positions.map(({ y }) => y))
    const maxY = Math.max(...positions.map(({ y }) => y))
    const fits = maxX - minX <= wingEdges.maxX - wingEdges.minX &&
      maxY - minY <= wingEdges.maxY - wingEdges.minY

    if (fits) {
      const correctionX = minX < wingEdges.minX
        ? wingEdges.minX - minX
        : maxX > wingEdges.maxX ? wingEdges.maxX - maxX : 0
      const correctionY = minY < wingEdges.minY
        ? wingEdges.minY - minY
        : maxY > wingEdges.maxY ? wingEdges.maxY - maxY : 0
      for (const position of positions) {
        nextPlacements[position.dancerId] = {
          kind: 'offstage',
          side: dropPlacement.side,
          position: { x: position.x + correctionX, y: position.y + correctionY },
        }
      }
      return nextPlacements
    }

    const stationaryPositions = Object.entries(placements)
      .filter(([id, placement]) =>
        !dancerIds.includes(id) &&
        placement.kind === 'offstage' &&
        placement.side === dropPlacement.side,
      )
      .map(([, placement]) => (placement as Extract<Placement, { kind: 'offstage' }>).position)
    const queuePositions = getFreeQueuePositions(
      dropPlacement.side,
      dancerIds.length,
      stationaryPositions,
      bounds,
      dancerRadius,
    )
    if (!queuePositions) return undefined

    dancerIds.forEach((dancerId, index) => {
      nextPlacements[dancerId] = {
        kind: 'offstage',
        side: dropPlacement.side,
        position: queuePositions[index],
      }
    })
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

/** Tidy one wing, keeping the current upstage-to-downstage order. */
export function tidyWingPlacements(
  placements: Record<string, Placement>,
  side: OffstageSide,
  bounds: StageBounds,
): Record<string, Placement> {
  const dancersInWing = Object.entries(placements)
    .filter(([, placement]) => placement.kind === 'offstage' && placement.side === side)
    .map(([id, placement], stableOrder) => ({
      id,
      placement: placement as Extract<Placement, { kind: 'offstage' }>,
      stableOrder,
    }))
    .sort((a, b) => b.placement.position.y - a.placement.position.y || a.stableOrder - b.stableOrder)

  const nextPlacements = { ...placements }
  dancersInWing.forEach(({ id }, index) => {
    nextPlacements[id] = {
      kind: 'offstage',
      side,
      position: getOffstageQueuePosition(side, index, bounds),
    }
  })
  return nextPlacements
}

function getWingCenterBounds(
  side: OffstageSide,
  bounds: StageBounds,
  dancerRadius: number,
): { minX: number; maxX: number; minY: number; maxY: number } {
  const halfWidth = bounds.widthFeet / 2
  const halfDepth = bounds.depthFeet / 2
  const stageEdge = side === 'stageRight' ? -halfWidth : halfWidth
  const outerEdge = side === 'stageRight'
    ? stageEdge - OFFSTAGE_WING_WIDTH_FEET
    : stageEdge + OFFSTAGE_WING_WIDTH_FEET
  return {
    minX: Math.min(stageEdge, outerEdge) + dancerRadius,
    maxX: Math.max(stageEdge, outerEdge) - dancerRadius,
    minY: -halfDepth + dancerRadius,
    maxY: halfDepth - dancerRadius,
  }
}

export function getFreeQueuePositions(
  side: OffstageSide,
  count: number,
  occupiedPositions: Position[],
  bounds: StageBounds,
  dancerRadius = OFFSTAGE_DANCER_RADIUS_FEET,
): Position[] | undefined {
  const wingEdges = getWingCenterBounds(side, bounds, dancerRadius)
  const positions: Position[] = []
  const reserved = [...occupiedPositions]
  const maximumCandidates = Math.ceil(bounds.depthFeet / OFFSTAGE_QUEUE_SPACING_FEET) * 4 + 8

  for (let index = 0; index < maximumCandidates && positions.length < count; index += 1) {
    const candidate = getOffstageQueuePosition(side, index, bounds)
    if (
      candidate.x < wingEdges.minX || candidate.x > wingEdges.maxX ||
      candidate.y < wingEdges.minY || candidate.y > wingEdges.maxY
    ) {
      continue
    }
    const hasRoom = reserved.every((position) =>
      Math.hypot(position.x - candidate.x, position.y - candidate.y) >=
        2 * dancerRadius - 1e-10,
    )
    if (!hasRoom) continue
    positions.push(candidate)
    reserved.push(candidate)
  }

  return positions.length === count ? positions : undefined
}

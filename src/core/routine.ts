import type { Dancer, Formation, OffstageSide, Placement, Position, Routine } from './model'
import {
  getFreeQueuePositions,
  moveDancers as calculateDancerMovement,
  tidyWingPlacements,
} from './stage'

export type RoutineAction =
  | { type: 'addDancers'; dancers: Dancer[] }
  | { type: 'renameDancer'; dancerId: string; name: string }
  | { type: 'removeDancer'; dancerId: string }
  | { type: 'addFormation'; id: string; name: string; sourceFormationId: string }
  | { type: 'renameFormation'; formationId: string; name: string }
  | { type: 'moveFormation'; formationId: string; direction: -1 | 1 }
  | { type: 'removeFormation'; formationId: string }
  | {
      type: 'moveDancers'
      formationId: string
      dancerIds: string[]
      startPositions: Record<string, Position>
      delta: Position
      dropPosition: Position
    }
  | { type: 'tidyWing'; formationId: string; side: OffstageSide }

/** Split pasted input into trimmed, non-empty dancer names. Duplicate names are allowed. */
export function parsePastedNames(text: string): string[] {
  return text.split(/\r\n|\n|\r/).map((name) => name.trim()).filter(Boolean)
}

/** Apply a single routine edit without mutating the current routine or its formations. */
export function routineReducer(routine: Routine, action: RoutineAction): Routine {
  switch (action.type) {
    case 'addDancers':
      return addDancers(routine, action.dancers)
    case 'renameDancer': {
      const name = action.name.trim()
      if (!name || !routine.dancers.some((dancer) => dancer.id === action.dancerId)) return routine
      return {
        ...routine,
        dancers: routine.dancers.map((dancer) => dancer.id === action.dancerId
          ? { ...dancer, name }
          : dancer),
      }
    }
    case 'removeDancer':
      if (!routine.dancers.some((dancer) => dancer.id === action.dancerId)) return routine
      return {
        ...routine,
        dancers: routine.dancers.filter((dancer) => dancer.id !== action.dancerId),
        formations: routine.formations.map((formation) => {
          const placements = { ...formation.placements }
          delete placements[action.dancerId]
          return { ...formation, placements }
        }),
      }
    case 'addFormation':
      return addFormation(routine, action.id, action.name, action.sourceFormationId)
    case 'renameFormation': {
      const name = action.name.trim()
      if (!name || !routine.formations.some((formation) => formation.id === action.formationId)) {
        return routine
      }
      return {
        ...routine,
        formations: routine.formations.map((formation) => formation.id === action.formationId
          ? { ...formation, name }
          : formation),
      }
    }
    case 'moveFormation':
      return moveFormation(routine, action.formationId, action.direction)
    case 'removeFormation':
      if (routine.formations.length <= 1) return routine
      return {
        ...routine,
        formations: routine.formations.filter((formation) => formation.id !== action.formationId),
      }
    case 'moveDancers':
      return moveDancersInFormation(routine, action)
    case 'tidyWing':
      return {
        ...routine,
        formations: routine.formations.map((formation) => formation.id === action.formationId
          ? {
              ...formation,
              placements: tidyWingPlacements(
                formation.placements,
                action.side,
                { widthFeet: routine.stageWidthFeet, depthFeet: routine.stageDepthFeet },
              ),
            }
          : formation),
      }
  }
}

function addDancers(routine: Routine, incomingDancers: Dancer[]): Routine {
  const existingIds = new Set(routine.dancers.map(({ id }) => id))
  const dancers = incomingDancers.filter(({ id }) => {
    if (existingIds.has(id)) return false
    existingIds.add(id)
    return true
  })
  if (dancers.length === 0) return routine

  const bounds = { widthFeet: routine.stageWidthFeet, depthFeet: routine.stageDepthFeet }
  const formations = routine.formations.map((formation) => {
    const placements = { ...formation.placements }
    const occupiedPositions = Object.values(placements)
      .filter((placement): placement is Extract<Placement, { kind: 'offstage' }> =>
        placement.kind === 'offstage' && placement.side === 'stageRight',
      )
      .map(({ position }) => position)
    const positions = getFreeQueuePositions(
      'stageRight',
      dancers.length,
      occupiedPositions,
      bounds,
    )
    if (!positions) return undefined

    dancers.forEach((dancer, index) => {
      placements[dancer.id] = {
        kind: 'offstage',
        side: 'stageRight',
        position: positions[index],
      }
    })
    return { ...formation, placements }
  })
  if (formations.some((formation) => !formation)) return routine

  return {
    ...routine,
    dancers: [...routine.dancers, ...dancers],
    formations: formations as Formation[],
  }
}

function addFormation(
  routine: Routine,
  id: string,
  name: string,
  sourceFormationId: string,
): Routine {
  const sourceIndex = routine.formations.findIndex(({ id: formationId }) =>
    formationId === sourceFormationId,
  )
  if (sourceIndex < 0 || routine.formations.some((formation) => formation.id === id)) return routine

  const source = routine.formations[sourceIndex]
  const placements = Object.fromEntries(Object.entries(source.placements).map(([dancerId, placement]) => [
    dancerId,
    placement.kind === 'onstage'
      ? { ...placement, position: { ...placement.position } }
      : { ...placement, position: { ...placement.position } },
  ]))
  const copy: Formation = { ...source, id, name: name.trim() || source.name, placements }
  const formations = [...routine.formations]
  formations.splice(sourceIndex + 1, 0, copy)
  return { ...routine, formations }
}

function moveFormation(routine: Routine, formationId: string, direction: -1 | 1): Routine {
  const index = routine.formations.findIndex(({ id }) => id === formationId)
  const targetIndex = index + direction
  if (index < 0 || targetIndex < 0 || targetIndex >= routine.formations.length) return routine

  const formations = [...routine.formations]
  ;[formations[index], formations[targetIndex]] = [formations[targetIndex], formations[index]]
  return { ...routine, formations }
}

function moveDancersInFormation(
  routine: Routine,
  action: Extract<RoutineAction, { type: 'moveDancers' }>,
): Routine {
  let didMove = false
  const bounds = { widthFeet: routine.stageWidthFeet, depthFeet: routine.stageDepthFeet }
  const formations = routine.formations.map((formation) => {
    if (formation.id !== action.formationId) return formation
    const placements = calculateDancerMovement({
      placements: formation.placements,
      startPositions: action.startPositions,
      dancerIds: action.dancerIds,
      delta: action.delta,
      dropPosition: action.dropPosition,
      bounds,
    })
    if (!placements) return formation
    didMove = true
    return { ...formation, placements }
  })
  return didMove ? { ...routine, formations } : routine
}

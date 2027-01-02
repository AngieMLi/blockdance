import type { Placement, Routine } from './model'

export const ROUTINE_FILE_VERSION = 1
export type RoutineFile = { version: typeof ROUTINE_FILE_VERSION; routine: Routine }

export function validateRoutine(value: unknown): value is Routine {
  if (!isRecord(value) || typeof value.name !== 'string' ||
      !isFinitePositive(value.stageWidthFeet) || !isFinitePositive(value.stageDepthFeet) ||
      !Array.isArray(value.dancers) || !Array.isArray(value.formations) || value.formations.length === 0) return false
  const dancerIds = new Set<string>()
  const allIds = new Set<string>()
  for (const dancer of value.dancers) {
    if (!isRecord(dancer) || !nonEmpty(dancer.id) || !nonEmpty(dancer.name) || typeof dancer.colour !== 'string' || dancerIds.has(dancer.id)) return false
    dancerIds.add(dancer.id)
    allIds.add(dancer.id)
  }
  const formationIds = new Set<string>()
  for (const formation of value.formations) {
    if (!isRecord(formation) || !nonEmpty(formation.id) || !nonEmpty(formation.name) || !isRecord(formation.placements) || formationIds.has(formation.id) || allIds.has(formation.id)) return false
    formationIds.add(formation.id)
    allIds.add(formation.id)
    const placementIds = Object.keys(formation.placements)
    if (placementIds.length !== dancerIds.size || placementIds.some((id) => !dancerIds.has(id))) return false
    for (const placement of Object.values(formation.placements)) if (!validPlacement(placement)) return false
  }
  return true
}

export function serializeRoutine(routine: Routine): string {
  return JSON.stringify({ version: ROUTINE_FILE_VERSION, routine } satisfies RoutineFile, null, 2)
}

export function parseRoutineFile(text: string): Routine | undefined {
  try {
    const value: unknown = JSON.parse(text)
    if (!isRecord(value) || value.version !== ROUTINE_FILE_VERSION || !validateRoutine(value.routine)) return undefined
    return value.routine
  } catch { return undefined }
}

function validPlacement(value: unknown): value is Placement {
  if (!isRecord(value) || !isRecord(value.position) || !isFiniteNumber(value.position.x) || !isFiniteNumber(value.position.y)) return false
  return value.kind === 'onstage' || (value.kind === 'offstage' && (value.side === 'stageLeft' || value.side === 'stageRight'))
}
function isRecord(value: unknown): value is Record<string, any> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function isFiniteNumber(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) }
function isFinitePositive(value: unknown): value is number { return isFiniteNumber(value) && value > 0 }
function nonEmpty(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }

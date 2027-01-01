export type Position = {
  /** Feet to the right of centre stage. */
  x: number
  /** Feet upstage from centre stage. */
  y: number
}

export type OffstageSide = 'stageLeft' | 'stageRight'

export type Placement =
  | { kind: 'onstage'; position: Position }
  | { kind: 'offstage'; side: OffstageSide; position: Position }

export type Dancer = {
  id: string
  name: string
  colour: string
}

export type Formation = {
  id: string
  name: string
  /** One placement for every dancer, keyed by dancer id. */
  placements: Record<string, Placement>
}

export type Routine = {
  name: string
  stageWidthFeet: number
  stageDepthFeet: number
  dancers: Dancer[]
  formations: Formation[]
}

export const DEFAULT_STAGE_WIDTH_FEET = 40
export const DEFAULT_STAGE_DEPTH_FEET = 30


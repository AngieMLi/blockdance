import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Dancer, Formation, Placement, Position, Routine } from './core/model'
import { DEFAULT_STAGE_DEPTH_FEET, DEFAULT_STAGE_WIDTH_FEET } from './core/model'
import { getDropPlacement, getOffstageQueuePosition, positionToSvgPoint, svgPointToPosition } from './core/stage'
import './App.css'

const dancers: Dancer[] = Array.from({ length: 20 }, (_, index) => ({
  id: `dancer-${index + 1}`,
  name: `Dancer ${String(index + 1).padStart(2, '0')}`,
  colour: `hsl(${(index * 47) % 360} 68% 48%)`,
}))

const sampleFormation: Formation = {
  id: 'formation-1',
  name: 'Sample formation',
  placements: Object.fromEntries(
    dancers.map((dancer, index) => {
      const column = index % 5
      const row = Math.floor(index / 5)
      return [dancer.id, {
        kind: 'onstage' as const,
        position: { x: (column - 2) * 3, y: (1.5 - row) * 3 },
      }]
    }),
  ),
}

const sampleRoutine: Routine = {
  name: 'Untitled routine',
  stageWidthFeet: DEFAULT_STAGE_WIDTH_FEET,
  stageDepthFeet: DEFAULT_STAGE_DEPTH_FEET,
  dancers,
  formations: [sampleFormation],
}

type ActiveDrag = {
  dancerId: string
  pointerId: number
  startingPlacement: Placement
}

type DragPreview = {
  dancerId: string
  position: Position
}

const bounds = {
  widthFeet: DEFAULT_STAGE_WIDTH_FEET,
  depthFeet: DEFAULT_STAGE_DEPTH_FEET,
}

function placementPosition(placement: Placement, dancerId: string, formation: Formation): Position {
  if (placement.kind === 'onstage') return placement.position

  const queueIndex = Object.entries(formation.placements)
    .filter(([, candidate]) => candidate.kind === 'offstage' && candidate.side === placement.side)
    .findIndex(([id]) => id === dancerId)
  return getOffstageQueuePosition(placement.side, Math.max(0, queueIndex), bounds)
}

function pointerPosition(event: ReactPointerEvent<SVGSVGElement>): Position | undefined {
  const matrix = event.currentTarget.getScreenCTM()
  if (!matrix) return undefined
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
  return svgPointToPosition(point.x, point.y)
}

export default function App() {
  const [routine, setRoutine] = useState(sampleRoutine)
  const [preview, setPreview] = useState<DragPreview>()
  const svgRef = useRef<SVGSVGElement>(null)
  const activeDrag = useRef<ActiveDrag | undefined>(undefined)
  const formation = routine.formations[0]

  function startDrag(event: ReactPointerEvent<SVGCircleElement>, dancerId: string) {
    event.preventDefault()
    const startingPlacement = formation.placements[dancerId]
    const position = placementPosition(startingPlacement, dancerId, formation)
    activeDrag.current = { dancerId, pointerId: event.pointerId, startingPlacement }
    svgRef.current?.setPointerCapture(event.pointerId)
    setPreview({ dancerId, position })
  }

  function moveDrag(event: ReactPointerEvent<SVGSVGElement>) {
    if (activeDrag.current?.pointerId !== event.pointerId) return
    const position = pointerPosition(event)
    if (position) setPreview({ dancerId: activeDrag.current.dancerId, position })
  }

  function finishDrag(event: ReactPointerEvent<SVGSVGElement>) {
    const drag = activeDrag.current
    if (!drag || drag.pointerId !== event.pointerId) return

    const position = pointerPosition(event)
    const nextPlacement = position ? getDropPlacement(position, bounds) : undefined
    if (nextPlacement) {
      setRoutine((current) => ({
        ...current,
        formations: current.formations.map((item) => item.id === formation.id
          ? { ...item, placements: { ...item.placements, [drag.dancerId]: nextPlacement } }
          : item),
      }))
    }
    activeDrag.current = undefined
    setPreview(undefined)
  }

  function cancelDrag(event: ReactPointerEvent<SVGSVGElement>) {
    if (activeDrag.current?.pointerId !== event.pointerId) return
    activeDrag.current = undefined
    setPreview(undefined)
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">FORMATION PLANNER</p>
          <h1>BlockDance</h1>
        </div>
        <div className="formation-name">{formation.name}<span>20 dancers</span></div>
      </header>

      <section className="stage-panel" aria-label="Formation stage">
        <div className="stage-topline">
          <div><strong>Stage</strong><span>40 ft × 30 ft</span></div>
          <span>Drag dancers to place them</span>
        </div>
        <div className="stage-frame">
          <svg
            ref={svgRef}
            className="stage-svg"
            viewBox="-30 -25 60 50" // starting from (-30, -25), make visible area 60 wide and 50 tall => 60/50 = 6/5 aspect ratio
            role="application"
            aria-label="Dance stage with offstage waiting areas"
            onPointerMove={moveDrag}
            onPointerUp={finishDrag}
            onPointerCancel={cancelDrag}
          >
            <rect x="-30" y="-25" width="60" height="50" className="canvas-background" />
            <rect x="-30" y="-15" width="10" height="30" className="offstage-zone" />
            <rect x="20" y="-15" width="10" height="30" className="offstage-zone" />
            <rect x="-20" y="-25" width="40" height="10" className="offstage-zone" />
            <rect x="-20" y="-15" width="40" height="30" className="stage-floor" />
            <line x1="0" y1="-15" x2="0" y2="15" className="centre-line" />
            <line x1="-20" y1="0" x2="20" y2="0" className="centre-line" />
            <text x="-25" y="0" className="zone-label" transform="rotate(-90 -25 0)">LEFT WAITING</text>
            <text x="25" y="0" className="zone-label" transform="rotate(90 25 0)">RIGHT WAITING</text>
            <text x="0" y="-21" className="zone-label">BACK WAITING</text>
            <text x="0" y="22" className="audience-label">AUDIENCE</text>

            {routine.dancers.map((dancer) => {
              const placement = formation.placements[dancer.id]
              if (!placement) return null
              const position = preview?.dancerId === dancer.id
                ? preview.position
                : placementPosition(placement, dancer.id, formation)
              const point = positionToSvgPoint(position)
              const isDragging = preview?.dancerId === dancer.id

              return (
                <g key={dancer.id} className={isDragging ? 'dancer is-dragging' : 'dancer'}>
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r="0.72"
                    fill={dancer.colour}
                    aria-label={dancer.name}
                    role="button"
                    tabIndex={0}
                    onPointerDown={(event) => startDrag(event, dancer.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape' && activeDrag.current?.dancerId === dancer.id) {
                        activeDrag.current = undefined
                        setPreview(undefined)
                      }
                    }}
                  />
                  <text x={point.x} y={point.y + 0.22} className="dancer-number">
                    {dancer.id.replace('dancer-', '')}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
        <p className="stage-hint">Onstage positions are measured in feet from centre stage. Drop in a waiting area to move a dancer offstage.</p>
      </section>
    </main>
  )
}

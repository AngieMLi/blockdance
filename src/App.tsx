import { useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import type { Dancer, Formation, OffstageSide, Placement, Position, Routine } from './core/model'
import { DEFAULT_STAGE_DEPTH_FEET, DEFAULT_STAGE_WIDTH_FEET } from './core/model'
import {
  moveDancers,
  OFFSTAGE_DANCER_RADIUS_FEET,
  positionToSvgPoint,
  svgPointToPosition,
  tidyWingPlacements,
} from './core/stage'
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

type ActiveGesture = {
  dancerId: string
  pointerId: number
  startClientX: number
  startClientY: number
  startPointerPosition: Position
  dancerIds: string[]
  startPositions: Record<string, Position>
  moved: boolean
  shiftKey: boolean
}

type DragPreview = Record<string, Position>

const DRAG_THRESHOLD_PIXELS = 5
const bounds = {
  widthFeet: DEFAULT_STAGE_WIDTH_FEET,
  depthFeet: DEFAULT_STAGE_DEPTH_FEET,
}

function placementPosition(placement: Placement): Position {
  return placement.position
}

function pointerPosition(
  svg: SVGSVGElement | null,
  clientX: number,
  clientY: number,
): Position | undefined {
  const matrix = svg?.getScreenCTM()
  if (!matrix) return undefined
  const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse())
  return svgPointToPosition(point.x, point.y)
}

export default function App() {
  const [routine, setRoutine] = useState(sampleRoutine)
  const [selection, setSelection] = useState<Set<string>>(() => new Set())
  const [preview, setPreview] = useState<DragPreview>()
  const svgRef = useRef<SVGSVGElement>(null)
  const activeGesture = useRef<ActiveGesture | undefined>(undefined)
  const formation = routine.formations[0]

  function tidyWing(side: OffstageSide) {
    setRoutine((current) => ({
      ...current,
      formations: current.formations.map((item) => item.id === formation.id
        ? { ...item, placements: tidyWingPlacements(item.placements, side, bounds) }
        : item),
    }))
  }

  function startGesture(event: ReactPointerEvent<SVGCircleElement>, dancerId: string) {
    event.preventDefault()
    const startPointerPosition = pointerPosition(svgRef.current, event.clientX, event.clientY)
    if (!startPointerPosition) return

    // A selected dancer carries the current selection; an unselected dancer moves alone.
    const dancerIds = selection.has(dancerId) ? [...selection] : [dancerId]
    const startPositions = Object.fromEntries(dancerIds.map((id) => {
      const placement = formation.placements[id]
      return [id, placementPosition(placement)]
    })) as Record<string, Position>

    activeGesture.current = {
      dancerId,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startPointerPosition,
      dancerIds,
      startPositions,
      moved: false,
      shiftKey: event.shiftKey,
    }
    svgRef.current?.setPointerCapture(event.pointerId)
  }

  function moveDrag(event: ReactPointerEvent<SVGSVGElement>) {
    const gesture = activeGesture.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    if (!gesture.moved) {
      const distance = Math.hypot(
        event.clientX - gesture.startClientX,
        event.clientY - gesture.startClientY,
      )
      if (distance < DRAG_THRESHOLD_PIXELS) return
      gesture.moved = true
    }

    const position = pointerPosition(event.currentTarget, event.clientX, event.clientY)
    if (!position) return
    const delta = {
      x: position.x - gesture.startPointerPosition.x,
      y: position.y - gesture.startPointerPosition.y,
    }
    setPreview(Object.fromEntries(gesture.dancerIds.map((id) => {
      const start = gesture.startPositions[id]
      return [id, { x: start.x + delta.x, y: start.y + delta.y }]
    })))
  }

  function finishDrag(event: ReactPointerEvent<SVGSVGElement>) {
    const gesture = activeGesture.current
    if (!gesture || gesture.pointerId !== event.pointerId) return

    if (!gesture.moved) {
      setSelection((current) => {
        if (!gesture.shiftKey) return new Set([gesture.dancerId])
        const next = new Set(current)
        if (next.has(gesture.dancerId)) next.delete(gesture.dancerId)
        else next.add(gesture.dancerId)
        return next
      })
    } else {
      const position = pointerPosition(event.currentTarget, event.clientX, event.clientY)
      if (position) {
        const delta = {
          x: position.x - gesture.startPointerPosition.x,
          y: position.y - gesture.startPointerPosition.y,
        }
        const anchorStart = gesture.startPositions[gesture.dancerId]
        const nextPlacements = moveDancers({
          placements: formation.placements,
          startPositions: gesture.startPositions,
          dancerIds: gesture.dancerIds,
          delta,
          dropPosition: { x: anchorStart.x + delta.x, y: anchorStart.y + delta.y },
          bounds,
        })
        if (nextPlacements) {
          setRoutine((current) => ({
            ...current,
            formations: current.formations.map((item) => item.id === formation.id
              ? { ...item, placements: nextPlacements }
              : item),
          }))
        }
      }
    }

    activeGesture.current = undefined
    setPreview(undefined)
  }

  function cancelGesture(event: ReactPointerEvent<SVGSVGElement>) {
    if (activeGesture.current?.pointerId !== event.pointerId) return
    activeGesture.current = undefined
    setPreview(undefined)
  }

  function clearSelectionOnEmptyPointer(event: ReactPointerEvent<SVGSVGElement>) {
    const target = event.target
    if (target instanceof Element && target.closest('[data-dancer-id]')) return
    setSelection(new Set())
  }

  function handleStageKeyDown(event: ReactKeyboardEvent<SVGSVGElement>) {
    if (event.key === 'Escape') {
      activeGesture.current = undefined
      setPreview(undefined)
      setSelection(new Set())
    }
  }

  function handleDancerKeyDown(event: ReactKeyboardEvent<SVGCircleElement>, dancerId: string) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      setSelection(new Set())
      return
    }
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    setSelection((current) => {
      if (!event.shiftKey) return new Set([dancerId])
      const next = new Set(current)
      if (next.has(dancerId)) next.delete(dancerId)
      else next.add(dancerId)
      return next
    })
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
          <div className="wing-actions">
            <div><span>Stage right wing</span><button type="button" onClick={() => tidyWing('stageRight')}>Tidy</button></div>
            <div><span>Stage left wing</span><button type="button" onClick={() => tidyWing('stageLeft')}>Tidy</button></div>
          </div>
          <span>Drag dancers to place them</span>
        </div>
        <div className="stage-frame">
          <svg
            ref={svgRef}
            className="stage-svg"
            viewBox="-30 -25 60 50" // starting from (-30, -25), make visible area 60 wide and 50 tall => 60/50 = 6/5 aspect ratio
            role="application"
            aria-label="Dance stage with offstage waiting areas"
            onPointerDown={clearSelectionOnEmptyPointer}
            onPointerMove={moveDrag}
            onPointerUp={finishDrag}
            onPointerCancel={cancelGesture}
            onKeyDown={handleStageKeyDown}
          >
            <rect x="-30" y="-25" width="60" height="50" className="canvas-background" />
            <rect x="-30" y="-15" width="10" height="30" className="offstage-zone" />
            <rect x="20" y="-15" width="10" height="30" className="offstage-zone" />
            <rect x="-20" y="-15" width="40" height="30" className="stage-floor" />
            <line x1="0" y1="-15" x2="0" y2="15" className="centre-line" />
            <line x1="-20" y1="0" x2="20" y2="0" className="centre-line" />
            <text x="-25" y="-13.4" className="zone-label">Stage right wing</text>
            <text x="25" y="-13.4" className="zone-label">Stage left wing</text>
            <text x="0" y="22" className="audience-label">AUDIENCE</text>

            {routine.dancers.map((dancer) => {
              const placement = formation.placements[dancer.id]
              if (!placement) return null
              const position = preview?.[dancer.id]
                ?? placementPosition(placement)
              const point = positionToSvgPoint(position)
              const isDragging = preview?.[dancer.id] !== undefined
              const isSelected = selection.has(dancer.id)

              return (
                <g
                  key={dancer.id}
                  className={`dancer${isDragging ? ' is-dragging' : ''}${isSelected ? ' is-selected' : ''}`}
                >
                  <circle
                    data-dancer-id={dancer.id}
                    cx={point.x}
                    cy={point.y}
                    r={OFFSTAGE_DANCER_RADIUS_FEET}
                    fill={dancer.colour}
                    aria-label={dancer.name}
                    role="button"
                    tabIndex={0}
                    onPointerDown={(event) => startGesture(event, dancer.id)}
                    onKeyDown={(event) => handleDancerKeyDown(event, dancer.id)}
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

import { useReducer, useRef, useState } from 'react'
import type {
  FormEvent as ReactFormEvent,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import type { Dancer, Formation, OffstageSide, Placement, Position, Routine } from './core/model'
import { DEFAULT_STAGE_DEPTH_FEET, DEFAULT_STAGE_WIDTH_FEET } from './core/model'
import { parsePastedNames, routineReducer } from './core/routine'
import {
  OFFSTAGE_DANCER_RADIUS_FEET,
  positionToSvgPoint,
  svgPointToPosition,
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

function placementPosition(placement: Placement): Position {
  return placement.position
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0][0].toLocaleUpperCase()
  return `${words[0][0]}${words[words.length - 1][0]}`.toLocaleUpperCase()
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
  const [routine, dispatch] = useReducer(routineReducer, sampleRoutine)
  const [openFormationId, setOpenFormationId] = useState(sampleFormation.id)
  const [selection, setSelection] = useState<Set<string>>(() => new Set())
  const [preview, setPreview] = useState<DragPreview>()
  const [newDancerName, setNewDancerName] = useState('')
  const [pastedNames, setPastedNames] = useState('')
  const svgRef = useRef<SVGSVGElement>(null)
  const activeGesture = useRef<ActiveGesture | undefined>(undefined)
  const formation = routine.formations.find((item) => item.id === openFormationId) ?? routine.formations[0]

  function tidyWing(side: OffstageSide) {
    dispatch({ type: 'tidyWing', formationId: formation.id, side })
  }

  function createDancers(names: string[]) {
    const newDancers = names.map((name, index): Dancer => ({
      id: crypto.randomUUID(),
      name,
      colour: `hsl(${((routine.dancers.length + index) * 47) % 360} 68% 48%)`,
    }))
    if (newDancers.length > 0) dispatch({ type: 'addDancers', dancers: newDancers })
  }

  function addDancer(event: ReactFormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newDancerName.trim()
    if (!name) return
    createDancers([name])
    setNewDancerName('')
  }

  function addPastedDancers() {
    createDancers(parsePastedNames(pastedNames))
    setPastedNames('')
  }

  function removeDancer(dancer: Dancer) {
    if (!window.confirm(`Remove ${dancer.name} from the roster and every formation?`)) return
    dispatch({ type: 'removeDancer', dancerId: dancer.id })
    setSelection((current) => {
      const next = new Set(current)
      next.delete(dancer.id)
      return next
    })
  }

  function addFormation() {
    const id = crypto.randomUUID()
    const name = `Formation ${routine.formations.length + 1}`
    dispatch({ type: 'addFormation', id, name, sourceFormationId: formation.id })
    setOpenFormationId(id)
    setSelection(new Set())
  }

  function openFormation(id: string) {
    setOpenFormationId(id)
    setSelection(new Set())
  }

  function removeFormation(id: string) {
    if (routine.formations.length <= 1) return
    const index = routine.formations.findIndex((item) => item.id === id)
    if (index < 0) return
    const nextOpenId = index < routine.formations.length - 1
      ? routine.formations[index + 1].id
      : routine.formations[index - 1].id
    dispatch({ type: 'removeFormation', formationId: id })
    if (id === openFormationId) {
      setOpenFormationId(nextOpenId)
      setSelection(new Set())
    }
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
        dispatch({
          type: 'moveDancers',
          formationId: formation.id,
          startPositions: gesture.startPositions,
          dancerIds: gesture.dancerIds,
          delta,
          dropPosition: { x: anchorStart.x + delta.x, y: anchorStart.y + delta.y },
        })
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
        <div className="formation-name">{formation.name}<span>{routine.dancers.length} dancers</span></div>
      </header>

      <div className="editor-layout">
        <aside className="editor-sidebar">
          <section className="side-panel roster-panel" aria-labelledby="roster-heading">
            <div className="panel-heading">
              <h2 id="roster-heading">Roster</h2>
              <span>{routine.dancers.length}</span>
            </div>
            <form className="inline-add" onSubmit={addDancer}>
              <input
                aria-label="New dancer name"
                placeholder="Dancer name"
                value={newDancerName}
                onChange={(event) => setNewDancerName(event.currentTarget.value)}
              />
              <button type="submit">Add</button>
            </form>
            <label className="paste-label" htmlFor="pasted-names">Paste names, one per line</label>
            <textarea
              id="pasted-names"
              value={pastedNames}
              onChange={(event) => setPastedNames(event.currentTarget.value)}
              rows={3}
              placeholder={'Avery Kim\nJordan Lee'}
            />
            <button
              className="paste-button"
              type="button"
              disabled={parsePastedNames(pastedNames).length === 0}
              onClick={addPastedDancers}
            >
              Add pasted names
            </button>
            <ul className="roster-list">
              {routine.dancers.map((dancer) => (
                <li key={dancer.id}>
                  <span className="roster-swatch" style={{ backgroundColor: dancer.colour }} />
                  <input
                    aria-label={`Rename ${dancer.name}`}
                    defaultValue={dancer.name}
                    onBlur={(event) => {
                      const name = event.currentTarget.value.trim()
                      if (name) dispatch({ type: 'renameDancer', dancerId: dancer.id, name })
                      else event.currentTarget.value = dancer.name
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur()
                    }}
                  />
                  <button
                    className="remove-button"
                    type="button"
                    aria-label={`Remove ${dancer.name}`}
                    onClick={() => removeDancer(dancer)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="side-panel formations-panel" aria-labelledby="formations-heading">
            <div className="panel-heading">
              <h2 id="formations-heading">Formations</h2>
              <button type="button" onClick={addFormation}>Add formation</button>
            </div>
            <ol className="formation-list">
              {routine.formations.map((item, index) => (
                <li className={item.id === openFormationId ? 'is-open' : ''} key={item.id}>
                  <button
                    className="formation-number"
                    type="button"
                    aria-label={`Open formation ${index + 1}, ${item.name}`}
                    aria-current={item.id === openFormationId ? 'page' : undefined}
                    onClick={() => openFormation(item.id)}
                  >
                    {index + 1}
                  </button>
                  <input
                    aria-label={`Rename formation ${item.name}`}
                    defaultValue={item.name}
                    onBlur={(event) => {
                      const name = event.currentTarget.value.trim()
                      if (name) dispatch({ type: 'renameFormation', formationId: item.id, name })
                      else event.currentTarget.value = item.name
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur()
                    }}
                  />
                  <button
                    className="small-action"
                    type="button"
                    aria-label={`Move ${item.name} earlier`}
                    disabled={index === 0}
                    onClick={() => dispatch({ type: 'moveFormation', formationId: item.id, direction: -1 })}
                  >
                    ↑
                  </button>
                  <button
                    className="small-action"
                    type="button"
                    aria-label={`Move ${item.name} later`}
                    disabled={index === routine.formations.length - 1}
                    onClick={() => dispatch({ type: 'moveFormation', formationId: item.id, direction: 1 })}
                  >
                    ↓
                  </button>
                  <button
                    className="remove-button"
                    type="button"
                    aria-label={`Delete ${item.name}`}
                    disabled={routine.formations.length === 1}
                    onClick={() => removeFormation(item.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </aside>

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
                const position = preview?.[dancer.id] ?? placementPosition(placement)
                const point = positionToSvgPoint(position)
                const isDragging = preview?.[dancer.id] !== undefined
                const isSelected = selection.has(dancer.id)

                return (
                  <g
                    key={dancer.id}
                    className={`dancer${isDragging ? ' is-dragging' : ''}${isSelected ? ' is-selected' : ''}`}
                  >
                    <title>{dancer.name}</title>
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
                      {getInitials(dancer.name)}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
          <p className="stage-hint">Onstage positions are measured in feet from centre stage. Drop in a waiting area to move a dancer offstage.</p>
        </section>
      </div>
    </main>
  )
}

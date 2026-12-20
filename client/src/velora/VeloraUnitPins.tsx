import { useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import type { ExplorerEngine } from '../explorer/engine'
import type { VeloraUnitRecord } from './data'
import { strings } from './strings'

interface VeloraUnitPinsProps {
  readonly engine: ExplorerEngine
  readonly units: readonly VeloraUnitRecord[]
  readonly selectedId: string
  readonly tourHref: string
  readonly onSelect: (id: string) => void
  readonly onOpenTour: (unitId: string) => void
}

/**
 * Chips pinned over every residence of the open floor: tap one to switch to it.
 * The residence with a 360 tour also gets a "360° tour" button right on the model.
 */
export const VeloraUnitPins = ({ engine, units, selectedId, tourHref, onSelect, onOpenTour }: VeloraUnitPinsProps) => {
  const els = useRef<(HTMLDivElement | null)[]>([])

  useLayoutEffect(() => {
    const out = { x: 0, y: 0 }
    const update = () => {
      units.forEach((u, i) => {
        const el = els.current[i]
        if (!el) return
        const visible = engine.project(u.center, out)
        el.dataset.hidden = visible ? 'false' : 'true'
        el.style.transform = `translate3d(${out.x.toFixed(1)}px, ${out.y.toFixed(1)}px, 0)`
      })
    }
    const off = engine.addFrameListener(update)
    update()
    engine.requestFrame()
    return off
  }, [engine, units])

  return (
    <div className="vl-pins">
      {units.map((u, i) => (
        <div
          key={u.id}
          ref={(el) => {
            els.current[i] = el
          }}
          className="vl-pin"
          data-selected={u.id === selectedId ? 'true' : 'false'}
          data-tour={u.tourId ? 'true' : 'false'}
        >
          <div className="vl-pin-inner">
          {u.tourId && (
            <Link to={tourHref} className="vl-pin-tour" onClick={() => onOpenTour(u.id)}>
              {strings.scene.pinTour}
            </Link>
          )}
          <button
            type="button"
            className="vl-pin-chip"
            onClick={() => onSelect(u.id)}
            aria-label={strings.unit.title(u.id)}
            aria-current={u.id === selectedId ? 'true' : undefined}
          >
            <span className="vl-dot" data-status={u.status} aria-hidden="true" />
            {u.id}
          </button>
          </div>
        </div>
      ))}
    </div>
  )
}

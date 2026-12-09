import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { getTour, tourPath } from '../../data/tours'
import { useLanguage } from '../../i18n/LanguageContext'
import type { ExplorerEngine } from '../engine'
import type { ExplorerUnit } from '../types'

interface Props {
  engine: ExplorerEngine
  unit: ExplorerUnit
}

/** Room pins projected from model space every frame (DOM transforms only, no React re-render). */
export const RoomMarkers = ({ engine, unit }: Props) => {
  const { t } = useLanguage()
  const tour = getTour(unit.tourId ?? undefined)
  const els = useRef<(HTMLAnchorElement | null)[]>([])
  const rooms = tour ? unit.rooms.filter((r) => tour.rooms.some((tr) => tr.id === r.id)) : []

  useEffect(() => {
    const out = { x: 0, y: 0 }
    const update = () => {
      rooms.forEach((room, i) => {
        const el = els.current[i]
        if (!el) return
        const visible = engine.project(room.pos, out)
        el.dataset.hidden = visible ? 'false' : 'true'
        el.style.transform = `translate3d(${out.x.toFixed(1)}px, ${out.y.toFixed(1)}px, 0)`
      })
    }
    const off = engine.addFrameListener(update)
    update()
    engine.requestFrame()
    return off
    // rooms is derived from unit and tour, which change together with unit.id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, unit.id])

  if (!tour) return null
  return (
    <div className="pointer-events-none absolute inset-0 z-[25] overflow-hidden">
      {rooms.map((room, i) => {
        const name = t.tour.roomNames[room.id] ?? room.id
        return (
          <Link
            key={room.id}
            ref={(el) => {
              els.current[i] = el
            }}
            to={tourPath(tour, room.id)}
            aria-label={t.explorer.openRoom(name)}
            className="ex-marker ex-focus pointer-events-auto -ml-[0.55rem] -mt-[0.55rem] flex items-center gap-1.5 rounded-full"
          >
            <span className="ex-marker-dot" aria-hidden="true" />
            <span className="ex-glass whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-tight">{name}</span>
          </Link>
        )
      })}
    </div>
  )
}

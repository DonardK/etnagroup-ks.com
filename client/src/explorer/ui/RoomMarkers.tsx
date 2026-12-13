import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { getTour, getTourByPdfPath, tourPath } from '../../data/tours'
import { useExplorerLanguage } from '../strings'
import type { ExplorerEngine } from '../engine'
import type { ExplorerUnit } from '../types'

interface Props {
  engine: ExplorerEngine
  unit: ExplorerUnit
}

/** Lower number = keeps its name label first when labels collide. */
const labelRank = (id: string): number => {
  if (id === 'living') return 0
  if (id === 'kitchen_dining') return 1
  if (id.startsWith('bedroom')) return 2
  if (id === 'terrace') return 3
  if (id === 'bathroom') return 4
  return 5 // wc, corridor, entry, anything else
}

const DOT = 9 // half of the dot's size in px
const LABEL_H = 11 // half of the label's height in px
const LABEL_GAP = 6
const PAD = 4

interface Box {
  l: number
  t: number
  r: number
  b: number
}
const overlaps = (a: Box, b: Box) => a.l < b.r + PAD && a.r + PAD > b.l && a.t < b.b + PAD && a.b + PAD > b.t

/**
 * Room pins projected from model space every frame (DOM transforms only, no React re-render).
 * Name labels that would overlap are collapsed to a plain dot, lower-priority rooms first.
 * A collapsed name shows on hover (mouse) or on the first tap (touch); a second tap opens the tour.
 */
export const RoomMarkers = ({ engine, unit }: Props) => {
  const { t } = useExplorerLanguage()
  const tour = getTour(unit.tourId ?? undefined) ?? getTourByPdfPath(unit.pdfPath)
  const els = useRef<(HTMLAnchorElement | null)[]>([])
  const labels = useRef<(HTMLSpanElement | null)[]>([])
  const revealed = useRef<number>(-1)
  const [, bump] = useState(0)
  const rooms = tour ? unit.rooms.filter((r) => tour.rooms.some((tr) => tr.id === r.id)) : []
  const names = rooms.map((r) => t.tour.roomNames[r.id] ?? r.id)

  useLayoutEffect(() => {
    // natural label widths, measured while no label is collapsed
    const widths = rooms.map(() => 0)
    els.current.forEach((el) => el && (el.dataset.collapsed = 'false'))
    labels.current.forEach((el, i) => {
      if (el) widths[i] = el.getBoundingClientRect().width
    })
    const order = rooms.map((_, i) => i).sort((a, b) => labelRank(rooms[a].id) - labelRank(rooms[b].id) || a - b)
    const out = { x: 0, y: 0 }
    const pos: ({ x: number; y: number } | null)[] = []

    const update = () => {
      rooms.forEach((room, i) => {
        const el = els.current[i]
        if (!el) return
        const visible = engine.project(room.pos, out)
        pos[i] = visible ? { x: out.x, y: out.y } : null
        el.dataset.hidden = visible ? 'false' : 'true'
        el.style.transform = `translate3d(${out.x.toFixed(1)}px, ${out.y.toFixed(1)}px, 0)`
      })
      const dots = pos.map((p) => (p ? { l: p.x - DOT, r: p.x + DOT, t: p.y - DOT, b: p.y + DOT } : null))
      const placed: Box[] = dots.filter((d): d is Box => d !== null)
      const first = revealed.current >= 0 ? [revealed.current, ...order.filter((i) => i !== revealed.current)] : order
      for (const i of first) {
        const p = pos[i]
        const el = els.current[i]
        if (!p || !el) continue
        const box: Box = { l: p.x + DOT + LABEL_GAP, r: p.x + DOT + LABEL_GAP + widths[i], t: p.y - LABEL_H, b: p.y + LABEL_H }
        // other markers' dots count too, but this marker's own dot does not
        const clash = placed.some((o) => o !== dots[i] && overlaps(box, o))
        const show = i === revealed.current || !clash
        el.dataset.collapsed = show ? 'false' : 'true'
        el.dataset.revealed = i === revealed.current ? 'true' : 'false'
        if (show) placed.push(box)
      }
    }
    const off = engine.addFrameListener(update)
    update()
    engine.requestFrame()
    return off
    // rooms derives from unit and tour, which change together with unit.id; names with the language
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, unit.id, names.join('|')])

  // a tap anywhere else puts a revealed name away again
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (revealed.current < 0) return
      if ((e.target as Element | null)?.closest?.('.ex-marker')) return
      revealed.current = -1
      engine.requestFrame()
    }
    window.addEventListener('pointerdown', away)
    return () => window.removeEventListener('pointerdown', away)
  }, [engine])

  const onClick = (i: number) => (e: MouseEvent<HTMLAnchorElement>) => {
    const el = els.current[i]
    const touch = (e.nativeEvent as PointerEvent).pointerType !== 'mouse'
    if (touch && el?.dataset.collapsed === 'true' && revealed.current !== i) {
      e.preventDefault() // first tap shows the name, the next one opens the tour
      revealed.current = i
      engine.requestFrame()
      bump((n) => n + 1)
    }
  }

  if (!tour) return null
  return (
    <div className="pointer-events-none absolute inset-0 z-[25] overflow-hidden">
      {rooms.map((room, i) => (
        <Link
          key={room.id}
          ref={(el) => {
            els.current[i] = el
          }}
          to={tourPath(tour, room.id)}
          onClick={onClick(i)}
          aria-label={t.explorer.openRoom(names[i])}
          className="ex-marker ex-focus pointer-events-auto -ml-[0.55rem] -mt-[0.55rem] flex items-center gap-1.5 rounded-full"
        >
          <span className="ex-marker-dot" aria-hidden="true" />
          <span
            ref={(el) => {
              labels.current[i] = el
            }}
            className="ex-marker-label ex-glass whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-tight"
          >
            {names[i]}
          </span>
        </Link>
      ))}
    </div>
  )
}

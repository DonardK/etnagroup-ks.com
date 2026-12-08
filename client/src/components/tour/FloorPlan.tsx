import { useEffect, useRef, type RefObject } from 'react'
import type { Tour } from '../../data/tours'
import { tourAsset } from '../../data/tours'
import type { PannellumViewer } from './panoramaTypes'

const CONE_RADIUS = 40

const conePath = (halfAngleDeg: number) => {
  const half = (halfAngleDeg * Math.PI) / 180
  const x = Math.round(CONE_RADIUS * Math.sin(half) * 10) / 10
  const y = Math.round(-CONE_RADIUS * Math.cos(half) * 10) / 10
  return `M0 0 L${-x} ${y} A${CONE_RADIUS} ${CONE_RADIUS} 0 0 1 ${x} ${y} Z`
}

interface FloorPlanProps {
  tour: Tour
  activeId: string
  roomName: (id: string) => string
  viewerRef: RefObject<PannellumViewer | null>
  /** Re-attaches the cone loop and re-requests the plan image when the viewer is re-created. */
  viewerKey: number
  onSelect: (id: string) => void
  onPrefetch: (id: string) => void
}

/** Floor plan with one dot per room and a view cone that follows the camera. */
export const FloorPlan = ({
  tour,
  activeId,
  roomName,
  viewerRef,
  viewerKey,
  onSelect,
  onPrefetch,
}: FloorPlanProps) => {
  const coneRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    let frame = 0
    let lastEl: SVGSVGElement | null = null
    let lastYaw = NaN
    let lastHalf = NaN

    const tick = () => {
      frame = requestAnimationFrame(tick)
      const viewer = viewerRef.current
      const el = coneRef.current
      if (!viewer || !el || viewer.isLoaded() === undefined) return
      const yaw = Math.round(viewer.getYaw() * 10) / 10
      const half = Math.round(Math.min(60, viewer.getHfov() / 2) * 10) / 10
      if (!Number.isFinite(yaw) || !Number.isFinite(half)) return
      const fresh = el !== lastEl
      if (fresh || yaw !== lastYaw) el.style.transform = `rotate(${yaw}deg)`
      if (fresh || half !== lastHalf) el.firstElementChild?.setAttribute('d', conePath(half))
      lastEl = el
      lastYaw = yaw
      lastHalf = half
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [viewerRef, viewerKey, activeId])

  return (
    <div
      className="relative rounded-2xl border border-[#657432]/15 bg-[#F8F2DD]/90 p-2 shadow-lg backdrop-blur-md"
      role="group"
      aria-label={tour.name}
    >
      <div
        className="relative rounded-lg bg-[#657432]/5"
        style={{
          aspectRatio: tour.planAspect,
          width: `min(19rem, 62vw, calc(max(4rem, min(42vh, var(--etna-plan-max-h))) * ${tour.planAspect}))`,
        }}
      >
        <img
          key={viewerKey}
          src={tourAsset(tour, tour.plan)}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full select-none object-contain"
        />
        {tour.rooms.map((room) => {
          const active = room.id === activeId
          return (
            <div
              key={room.id}
              className={`absolute h-0 w-0 ${active ? 'z-10' : 'z-[1]'}`}
              style={{ left: `${room.x}%`, top: `${room.y}%` }}
            >
              {active && (
                <svg
                  ref={coneRef}
                  viewBox={`${-CONE_RADIUS} ${-CONE_RADIUS} ${CONE_RADIUS * 2} ${CONE_RADIUS * 2}`}
                  width={CONE_RADIUS * 2}
                  height={CONE_RADIUS * 2}
                  className="pointer-events-none absolute"
                  style={{ left: -CONE_RADIUS, top: -CONE_RADIUS }}
                  aria-hidden="true"
                >
                  <path
                    d={conePath(50)}
                    fill="#657432"
                    fillOpacity="0.55"
                    stroke="#ffffff"
                    strokeOpacity="0.85"
                    strokeWidth="1.5"
                  />
                </svg>
              )}
              <button
                type="button"
                onClick={() => onSelect(room.id)}
                onPointerEnter={() => onPrefetch(room.id)}
                onFocus={() => onPrefetch(room.id)}
                aria-label={roomName(room.id)}
                aria-current={active ? 'true' : undefined}
                className="group absolute -left-[11px] -top-[11px] h-[22px] w-[22px] rounded-full outline-none before:absolute before:-inset-2 before:content-['']"
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-[#657432] opacity-40 motion-safe:animate-ping"
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`absolute inset-[3px] rounded-full border-2 shadow-md transition-transform [@media(hover:hover)]:group-hover:scale-125 group-focus-visible:scale-125 group-focus-visible:ring-2 group-focus-visible:ring-[#657432] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[#F8F2DD] ${
                    active ? 'border-white bg-[#657432] ring-2 ring-[#657432]/60' : 'border-[#657432] bg-white'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#2c3319]/90 px-2 py-1 text-xs font-medium text-[#F8F2DD] opacity-0 shadow transition-opacity [@media(hover:hover)]:group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  {roomName(room.id)}
                </span>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

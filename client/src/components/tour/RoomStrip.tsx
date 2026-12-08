import { useEffect, useRef } from 'react'
import { tourAsset, type Tour } from '../../data/tours'

interface RoomStripProps {
  tour: Tour
  activeId: string
  label: string
  roomName: (id: string) => string
  onSelect: (id: string) => void
  onPrefetch: (id: string) => void
  /** Re-requests the thumbnails after a failed load (the viewer's retry attempt). */
  retryKey: number
}

/** Horizontally scrollable room picker; centred when it fits, active room scrolled into view. */
export const RoomStrip = ({ tour, activeId, label, roomName, onSelect, onPrefetch, retryKey }: RoomStripProps) => {
  const activeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    activeRef.current?.scrollIntoView({
      behavior: reduce ? 'auto' : 'smooth',
      inline: 'center',
      block: 'nearest',
    })
  }, [activeId])

  return (
    <nav aria-label={label} className="etna-tour-strip overflow-x-auto overscroll-x-contain">
      <ul className="mx-auto flex w-max gap-2 px-3 py-1">
        {tour.rooms.map((room) => {
          const active = room.id === activeId
          return (
            <li key={room.id}>
              <button
                ref={active ? activeRef : undefined}
                type="button"
                onClick={() => onSelect(room.id)}
                onPointerEnter={() => onPrefetch(room.id)}
                onFocus={() => onPrefetch(room.id)}
                aria-current={active ? 'true' : undefined}
                className={`flex items-center gap-2 rounded-xl border p-1 pr-3 text-left shadow-lg backdrop-blur-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F8F2DD] focus-visible:ring-offset-2 focus-visible:ring-offset-[#23271a] ${
                  active
                    ? 'border-[#657432] bg-[#657432] text-[#F8F2DD]'
                    : 'border-[#657432]/15 bg-[#F8F2DD]/90 text-[#657432] hover:bg-[#F8F2DD]'
                }`}
              >
                <img
                  key={retryKey}
                  src={tourAsset(tour, room.thumb)}
                  alt=""
                  width={48}
                  height={32}
                  loading="lazy"
                  draggable={false}
                  className="h-8 w-12 shrink-0 rounded-lg bg-[#657432]/20 object-cover sm:h-10 sm:w-[60px]"
                />
                <span className="whitespace-nowrap text-xs font-semibold sm:text-sm">{roomName(room.id)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

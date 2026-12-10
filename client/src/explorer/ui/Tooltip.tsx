import { useLayoutEffect, useRef, type RefObject } from 'react'
import { useExplorerLanguage } from '../strings'
import { formatArea, levelLabel } from '../labels'
import type { ExplorerUnit } from '../types'

/** Follows the mouse by writing a transform; it only re-renders when the hovered unit changes. */
export const Tooltip = ({ unit, host, pointer }: { unit: ExplorerUnit; host: HTMLElement | null; pointer: RefObject<{ x: number; y: number }> }) => {
  const { t } = useExplorerLanguage()
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!host) return
    const place = (clientX: number, clientY: number) => {
      const el = ref.current
      if (!el) return
      const rect = host.getBoundingClientRect()
      const x = Math.min(clientX - rect.left + 16, rect.width - el.offsetWidth - 8)
      const y = Math.min(clientY - rect.top + 18, rect.height - el.offsetHeight - 8)
      el.style.transform = `translate3d(${Math.max(8, x)}px, ${Math.max(8, y)}px, 0)`
      el.style.opacity = '1'
    }
    place(pointer.current.x, pointer.current.y)
    const move = (e: PointerEvent) => place(e.clientX, e.clientY)
    host.addEventListener('pointermove', move)
    return () => host.removeEventListener('pointermove', move)
  }, [host, pointer])

  return (
    <div
      ref={ref}
      role="tooltip"
      style={{ opacity: 0 }}
      className="ex-glass pointer-events-none absolute left-0 top-0 z-40 rounded-xl px-3 py-2 text-xs"
    >
      <p className="text-sm font-bold">{unit.id}</p>
      <p className="font-medium text-[#657432]/90">
        {levelLabel(unit.lvl, t)} · {formatArea(unit.area)} · {t.explorer.bedrooms(unit.bedrooms)}
      </p>
    </div>
  )
}

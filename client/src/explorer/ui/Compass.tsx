import { useEffect, useRef } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import type { ExplorerEngine } from '../engine'

/** Needle follows the camera (frame listener writes the rotation, no React renders); a click faces north. */
export const Compass = ({ engine, onClick }: { engine: ExplorerEngine; onClick: () => void }) => {
  const { t } = useLanguage()
  const needle = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const off = engine.addFrameListener((info) => {
      if (needle.current) needle.current.style.transform = `rotate(${info.northDeg.toFixed(1)}deg)`
    })
    engine.requestFrame()
    return off
  }, [engine])
  return (
    <button type="button" onClick={onClick} aria-label={t.explorer.compass} title={t.explorer.compass} className="ex-glass ex-tool ex-focus pointer-events-auto">
      <svg ref={needle} viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false">
        <circle cx="16" cy="16" r="14" fill="none" stroke="#657432" strokeOpacity="0.28" strokeWidth="1.2" />
        <path d="M16 10l3.6 7h-7.2z" fill="#657432" />
        <path d="M16 24l-3.6-7h7.2z" fill="#657432" fillOpacity="0.28" />
        <text x="16" y="8.6" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#657432" fontFamily="Inter, system-ui, sans-serif">
          {t.explorer.north}
        </text>
      </svg>
    </button>
  )
}

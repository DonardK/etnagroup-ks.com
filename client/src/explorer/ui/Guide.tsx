// First-visit guide for the 3D explorer: four short steps, skippable, reopened with the ? button.
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { motion } from 'framer-motion'
import { useExplorerLanguage } from '../strings'
import { BuildingIcon, CloseIcon, DragIcon, FilterIcon, Rotate360Icon } from './icons'

const SEEN_KEY = 'etna-explorer-guide-v1'
const STEP_ICONS: ComponentType[] = [DragIcon, BuildingIcon, Rotate360Icon, FilterIcon]

/** True until the visitor has finished or skipped the guide once (storage errors count as "seen"). */
export const guideUnseen = (): boolean => {
  try {
    return localStorage.getItem(SEEN_KEY) === null
  } catch {
    return false
  }
}

const markSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, '1')
  } catch {
    // private mode: the guide may show again next visit, which is harmless
  }
}

export const Guide = ({ touch, onClose }: { touch: boolean; onClose: () => void }) => {
  const g = useExplorerLanguage().t.explorer.guide
  const [step, setStep] = useState(0)
  const primary = useRef<HTMLButtonElement>(null)
  const last = step === g.steps.length - 1
  const Icon = STEP_ICONS[step]

  const close = () => {
    markSeen()
    onClose()
  }

  useEffect(() => primary.current?.focus(), [step])

  useEffect(() => {
    // Capture phase + preventDefault: the explorer's own Esc and arrow handlers skip handled events.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowRight') setStep((s) => Math.min(s + 1, g.steps.length - 1))
      else if (e.key === 'ArrowLeft') setStep((s) => Math.max(s - 1, 0))
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [g.steps.length])

  return (
    <motion.div
      key="guide"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-[60] flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ex-guide-title"
        aria-describedby="ex-guide-body"
        initial={{ y: 16, scale: 0.97 }}
        animate={{ y: 0, scale: 1 }}
        className="ex-glass relative w-full max-w-sm rounded-3xl !bg-[#F8F2DD]/95 p-6 text-center"
      >
        <button type="button" onClick={close} aria-label={g.skip} title={g.skip} className="ex-focus absolute right-3 top-3 rounded-full p-1.5 opacity-70 hover:opacity-100">
          <CloseIcon />
        </button>
        <p className="mb-4 text-xs font-semibold uppercase tracking-wider opacity-60">{g.title}</p>
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#657432] text-[#F8F2DD] [&_svg]:h-7 [&_svg]:w-7">
          <Icon />
        </div>
        <h2 id="ex-guide-title" className="mb-2 text-lg font-bold">
          {g.steps[step].title}
        </h2>
        <p id="ex-guide-body" className="mb-5 min-h-[4.5rem] text-sm leading-relaxed opacity-80" aria-live="polite">
          {g.steps[step].body(touch)}
        </p>
        <div className="mb-5 flex justify-center gap-1.5" aria-label={g.stepOf(step + 1, g.steps.length)} role="img">
          {g.steps.map((s, i) => (
            <span key={s.title} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-5 bg-[#657432]' : 'w-1.5 bg-[#657432]/30'}`} />
          ))}
        </div>
        <div className="flex items-center gap-2">
          {step > 0 ? (
            <button type="button" onClick={() => setStep(step - 1)} className="ex-focus rounded-full px-4 py-2.5 text-sm font-semibold opacity-75 hover:opacity-100">
              {g.back}
            </button>
          ) : (
            <button type="button" onClick={close} className="ex-focus rounded-full px-4 py-2.5 text-sm font-semibold opacity-75 hover:opacity-100">
              {g.skip}
            </button>
          )}
          <button
            ref={primary}
            type="button"
            onClick={() => (last ? close() : setStep(step + 1))}
            className="ex-focus ml-auto rounded-full bg-[#657432] px-5 py-2.5 text-sm font-semibold text-[#F8F2DD] hover:bg-[#55632a]"
          >
            {last ? g.done : g.next}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

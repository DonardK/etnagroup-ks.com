import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useLanguage } from '../i18n/LanguageContext'
import { EXPLORER_PATH, loadExplorerPoster, type ExplorerPoster } from '../explorer/teaser'

export const CUBE_PATH = 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zm0 9l8-4.5M12 12L4 7.5M12 12v9'

interface Props {
  /** 'wide' for the home and project pages, 'block' (slimmer, opens the explorer on that block) for the Elsa block pages. */
  variant?: 'wide' | 'block'
  block?: string
}

/**
 * Entry point to the 3D explorer. Light on purpose: the explorer's poster image (lazy) and a link, no three.js.
 * If the poster is missing the card keeps its green gradient and still works.
 */
export const ElsaExplorerTeaser = ({ variant = 'wide', block }: Props) => {
  const { t } = useLanguage()
  const [posterFailed, setPosterFailed] = useState(false)
  const [poster, setPoster] = useState<ExplorerPoster | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  // Fetch the poster data and image only when the card is about to scroll into view.
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    let cancelled = false
    const load = () => loadExplorerPoster().then((p) => !cancelled && setPoster(p), () => !cancelled && setPosterFailed(true))
    if (!('IntersectionObserver' in window)) {
      void load()
      return () => {
        cancelled = true
      }
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect()
          void load()
        }
      },
      { rootMargin: '400px 0px' },
    )
    io.observe(el)
    return () => {
      cancelled = true
      io.disconnect()
    }
  }, [])
  const copy = t.explorerTeaser
  const wide = variant === 'wide' || !block
  const title = wide ? copy.title : copy.blockTitle(t.group.block(block))
  const body = wide ? copy.body : copy.blockBody
  const cta = wide ? copy.cta : copy.blockCta
  const to = wide ? EXPLORER_PATH : `${EXPLORER_PATH}?block=${encodeURIComponent(block)}`

  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5 }}
      className={`group relative isolate overflow-hidden bg-gradient-to-br from-[#657432] to-[#3d4520] text-[#F8F2DD] shadow-sm ${
        wide ? 'rounded-3xl' : 'rounded-2xl'
      }`}
    >
      {poster && !posterFailed && (
        <picture>
          <source media="(max-width: 767px)" srcSet={poster.small} />
          <img
            src={poster.full}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setPosterFailed(true)}
            className="absolute inset-0 -z-20 h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
          />
        </picture>
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#2b3015]/90 via-[#2b3015]/60 to-[#2b3015]/10" aria-hidden="true" />

      <div className={`flex flex-col items-start justify-center gap-4 px-6 sm:px-10 ${wide ? 'min-h-[22rem] py-12' : 'min-h-[11rem] py-8'}`}>
        <p className="inline-flex items-center gap-2 rounded-full bg-[#F8F2DD]/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider backdrop-blur-sm">
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={CUBE_PATH} />
          </svg>
          {copy.eyebrow}
        </p>
        <h2 className={`max-w-xl font-bold leading-tight drop-shadow ${wide ? 'text-3xl md:text-5xl' : 'text-2xl md:text-3xl'}`}>{title}</h2>
        <p className={`max-w-xl text-[#F8F2DD]/90 ${wide ? 'text-base md:text-lg' : 'text-sm md:text-base'}`}>{body}</p>
        <Link
          to={to}
          className="inline-flex items-center gap-2 rounded-xl bg-[#F8F2DD] px-5 py-3 text-sm font-semibold text-[#3d4520] transition-all hover:bg-white active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F8F2DD]"
        >
          {cta}
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
          </svg>
        </Link>
      </div>
    </motion.div>
  )
}

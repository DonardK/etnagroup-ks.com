import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { useExplorerLanguage } from '../strings'
import { explorerAsset } from '../data'

const BLOCKS = [
  { letter: 'A', to: '/elsaresidence-bllokua' },
  { letter: 'B', to: '/elsaresidence-bllokub' },
  { letter: 'C', to: '/elsaresidence-bllokuc' },
  { letter: 'D', to: '/elsaresidence-bllokud' },
]

interface Props {
  poster: string
  /** 0..1, or null while the size is unknown. */
  progress: number | null
}

export const ExplorerLoader = ({ poster, progress }: Props) => {
  const { t } = useExplorerLanguage()
  const pct = progress === null ? null : Math.round(progress * 100)
  return (
    <motion.div
      className="absolute inset-0 z-50 flex items-end justify-center bg-[#23271a]"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6 }}
      role="status"
      aria-live="polite"
    >
      <img src={explorerAsset(poster)} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#23271a]/80 via-[#23271a]/25 to-transparent" />
      <div className="relative mb-[max(2.5rem,env(safe-area-inset-bottom))] w-[min(22rem,86vw)] text-center text-[#F8F2DD]">
        <p className="text-lg font-bold tracking-tight">{t.explorer.name}</p>
        <p className="mb-3 text-sm text-[#F8F2DD]/85">{t.explorer.loadingTitle}</p>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
          <div
            className={`h-full rounded-full bg-[#F8F2DD] transition-[width] duration-150 ${pct === null ? 'w-2/5 animate-pulse' : ''}`}
            style={pct === null ? undefined : { width: `${Math.max(4, pct)}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-[#F8F2DD]/80">{pct === null ? t.tour.loading : t.explorer.loadingProgress(pct)}</p>
      </div>
    </motion.div>
  )
}

export const ExplorerFallback = ({ poster, reason, onRetry }: { poster: string; reason: 'webgl' | 'load'; onRetry?: () => void }) => {
  const { t } = useExplorerLanguage()
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#23271a] p-4">
      <img src={explorerAsset(poster)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
      <div className="ex-glass relative w-[min(30rem,100%)] rounded-3xl p-6 text-center">
        <h1 className="text-xl font-bold">{t.explorer.failedTitle}</h1>
        <p className="mt-2 text-sm">{reason === 'webgl' ? t.explorer.noWebgl : t.explorer.loadFailed}</p>
        <ul className="mt-4 grid grid-cols-2 gap-2">
          {BLOCKS.map((b) => (
            <li key={b.letter}>
              <Link
                to={b.to}
                className="ex-focus block rounded-full bg-[#657432] px-4 py-2.5 text-sm font-semibold text-[#F8F2DD] transition-colors hover:bg-[#55632a]"
              >
                {t.group.block(b.letter)}
              </Link>
            </li>
          ))}
        </ul>
        {reason === 'load' && onRetry && (
          <button type="button" onClick={onRetry} className="ex-focus mt-3 rounded-full px-3 py-1.5 text-sm font-semibold underline-offset-2 hover:underline">
            {t.explorer.retry}
          </button>
        )}
      </div>
    </div>
  )
}

import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useLanguage } from '../i18n/LanguageContext'
import { pdfUrl } from '../utils/assetUrl'
import { getTourByPdfPath, tourAsset, tourPath } from '../data/tours'
import { CUBE_PATH, ElsaExplorerTeaser } from './ElsaExplorerTeaser'
import type { ExplorerLink } from '../explorer/unitLinks'

const TOUR_ICON_PATH =
  'M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM3 12c0-2.2 4-4 9-4s9 1.8 9 4-4 4-9 4-9-1.8-9-4z'
const PDF_ICON_PATH =
  'M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z'

export interface Apartment {
  name: string
  pdfPath: string
  area?: string
  note?: string
}

interface ApartmentListProps {
  title: string
  subtitle?: string
  backLink: string
  backLabel: string
  apartments: Apartment[]
  /** Elsa block pages only: a 3D explorer teaser, and per-layout deep links where the explorer has matching units. */
  explorer?: { block: string; linkFor: (pdfPath: string) => ExplorerLink | null }
}

export const ApartmentList = ({
  title,
  subtitle,
  backLink,
  backLabel,
  apartments,
  explorer,
}: ApartmentListProps) => {
  const { t } = useLanguage()

  return (
    <div className="min-h-screen bg-[#F8F2DD]">
      <div className="mx-auto max-w-7xl px-4 py-16">
        <Link
          to={backLink}
          className="mb-8 inline-flex items-center gap-2 text-[#657432]/70 transition-colors hover:text-[#657432]"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          {backLabel}
        </Link>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-2 text-4xl font-bold text-[#657432] md:text-5xl"
        >
          {title}
        </motion.h1>

        {subtitle && (
          <p className="mb-10 text-lg text-[#657432]/70">{subtitle}</p>
        )}

        {explorer && (
          <div className="mt-8">
            <ElsaExplorerTeaser variant="block" block={explorer.block} />
          </div>
        )}

        <div className="mt-10 grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {apartments.map((apt, i) => {
            const tour = getTourByPdfPath(apt.pdfPath)
            const pdfHref = encodeURI(pdfUrl(apt.pdfPath))
            const cover = tour?.rooms[0]
            const link3d = explorer?.linkFor(apt.pdfPath) ?? null
            const link3dEl = link3d && (
              <Link
                to={link3d.to}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#657432]/30 bg-transparent px-4 py-2.5 text-sm font-semibold text-[#657432] transition-all hover:border-[#657432]/60 hover:bg-[#657432]/10 active:scale-[0.97]"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={CUBE_PATH} />
                </svg>
                {link3d.count > 1 ? t.explorerTeaser.seeManyIn3d(link3d.count) : t.explorerTeaser.seeIn3d}
              </Link>
            )
            return (
              <motion.div
                key={apt.pdfPath}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03, duration: 0.3 }}
                className={`group flex flex-col justify-between rounded-2xl border border-[#657432]/15 bg-white/60 backdrop-blur-sm transition-shadow hover:shadow-lg ${
                  tour ? 'overflow-hidden' : 'p-5'
                }`}
              >
                {tour && cover && (
                  <Link
                    to={tourPath(tour)}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="relative block aspect-[3/2] overflow-hidden bg-[#657432]/10"
                  >
                    <img
                      src={tourAsset(tour, cover.thumb)}
                      alt=""
                      width={480}
                      height={320}
                      // the first row is on screen at load (the first photo is the page's LCP image)
                      loading={i < 4 ? 'eager' : 'lazy'}
                      fetchPriority={i === 0 ? 'high' : undefined}
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#657432]/90 px-2.5 py-1 text-xs font-semibold text-[#F8F2DD] shadow-sm backdrop-blur-sm">
                      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={TOUR_ICON_PATH} />
                      </svg>
                      {t.tour.badge}
                    </span>
                  </Link>
                )}

                <div className={`flex flex-1 flex-col justify-between ${tour ? 'p-5' : ''}`}>
                  <div>
                    <div className="mb-1 flex items-center gap-2">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#657432]/10 text-[#657432]">
                        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                      </div>
                      <h3 className="text-lg font-semibold text-[#657432]">{apt.name}</h3>
                    </div>
                    {apt.area && (
                      <p className="ml-11 text-sm text-[#657432]/60">{apt.area}</p>
                    )}
                    {apt.note && (
                      <p className="ml-11 mt-1 text-xs text-[#657432]/50 italic">{apt.note}</p>
                    )}
                  </div>

                  {tour ? (
                    <div className="mt-4 flex flex-col gap-2">
                      <Link
                        to={tourPath(tour)}
                        className="flex items-center justify-center gap-2 rounded-xl bg-[#657432] px-4 py-2.5 text-sm font-semibold text-[#F8F2DD] transition-all hover:bg-[#657432]/85 active:scale-[0.97]"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={TOUR_ICON_PATH} />
                        </svg>
                        {t.tour.cta}
                      </Link>
                      <a
                        href={pdfHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 rounded-xl border border-[#657432]/30 bg-transparent px-4 py-2.5 text-sm font-semibold text-[#657432] transition-all hover:border-[#657432]/60 hover:bg-[#657432]/10 active:scale-[0.97]"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={PDF_ICON_PATH} />
                        </svg>
                        {t.home.viewPlan}
                      </a>
                      {link3dEl}
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-col gap-2">
                      <a
                        href={pdfHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 rounded-xl bg-[#657432] px-4 py-2.5 text-sm font-semibold text-[#F8F2DD] transition-all hover:bg-[#657432]/85 active:scale-[0.97]"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={PDF_ICON_PATH} />
                        </svg>
                        {t.home.viewPlan}
                      </a>
                      {link3dEl}
                    </div>
                  )}
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

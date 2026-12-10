import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { projects } from '../data/projects'
import {
  HERO_POSTER_720_URL,
  HERO_POSTER_URL,
  HERO_VIDEO_1080_URL,
  HERO_VIDEO_720_URL,
  HERO_VIDEO_URL,
} from '../utils/assetUrl'
import { responsiveImage } from '../utils/media'
import { FlatSelector } from '../components/flat-selector/FlatSelector'
import { HomeStructuredData } from '../components/seo/SeoHead'
import { useLanguage } from '../i18n/LanguageContext'
import { getLocalizedProject } from '../data/projects'
import { getProjectTours } from '../data/tours'
import { ElsaExplorerTeaser } from '../components/ElsaExplorerTeaser'

/** Two columns inside max-w-7xl (px-4, gap-8) from md up; full width below. */
const CARD_IMAGE_SIZES = '(min-width: 1280px) 608px, (min-width: 768px) calc((100vw - 64px) / 2), calc(100vw - 32px)'

/** Poster only (no video download) for data-saver users and for reduced-motion preferences. */
const shouldSkipHeroVideo = () =>
  typeof navigator !== 'undefined' &&
  (Boolean(navigator.connection?.saveData) || window.matchMedia('(prefers-reduced-motion: reduce)').matches)

export const HomePage = () => {
  const { locale, t } = useLanguage()
  const heroVideoRef = useRef<HTMLVideoElement>(null)
  // null = poster only. Otherwise the H.264 size for this viewport, picked once (not via <source media>,
  // which older browsers ignore); the AV1 original is the fallback until those files are on R2.
  // Phones (<768px) get the 720p video and the smaller poster; index.html preloads the same poster.
  const [isPhone] = useState(() => window.matchMedia('(max-width: 767px)').matches)
  const posterUrl = isPhone ? HERO_POSTER_720_URL : HERO_POSTER_URL
  const [heroVideoUrl] = useState<string | null>(() =>
    shouldSkipHeroVideo() ? null : isPhone ? HERO_VIDEO_720_URL : HERO_VIDEO_1080_URL,
  )

  useEffect(() => {
    const video = heroVideoRef.current
    if (!video) return
    video.loop = true
    const restart = () => {
      video.currentTime = 0
      void video.play().catch(() => {})
    }
    video.addEventListener('ended', restart)
    return () => video.removeEventListener('ended', restart)
  }, [])

  const statusLabel = (status: (typeof projects)[0]['status']) => t.status[status]

  return (
    <div className="min-h-screen bg-[#F8F2DD]">
      <HomeStructuredData />

      <section className="relative h-screen w-full overflow-hidden bg-[#F8F2DD]">
        <div className="absolute inset-0 h-full w-full bg-[#3d4520] overflow-hidden">
          {heroVideoUrl ? (
            <video
              ref={heroVideoRef}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              poster={posterUrl}
              className="absolute left-1/2 top-1/2 h-full w-full -translate-x-1/2 -translate-y-1/2 object-cover"
              aria-label={t.common.heroVideoAria}
              onEnded={(e) => {
                const v = e.currentTarget
                v.currentTime = 0
                void v.play().catch(() => {})
              }}
            >
              <source src={heroVideoUrl} type="video/mp4" />
              <source src={HERO_VIDEO_URL} type="video/mp4" />
            </video>
          ) : (
            <img
              src={posterUrl}
              alt={t.common.heroVideoAria}
              className="absolute left-1/2 top-1/2 h-full w-full -translate-x-1/2 -translate-y-1/2 object-cover"
              decoding="async"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#F8F2DD]/30 via-transparent to-[#F8F2DD]/50" />
        </div>

        <div className="relative z-10 flex h-full items-center justify-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1 }}
            className="text-center px-4"
          >
            <h1 className="mb-4 text-6xl font-bold text-[#F8F2DD] md:text-8xl drop-shadow-lg" style={{ textShadow: '0 2px 10px rgba(101, 116, 50, 0.3)' }}>
              ETNA GROUP
            </h1>
            <p className="text-2xl text-[#F8F2DD]/95 md:text-3xl drop-shadow-md" style={{ textShadow: '0 2px 8px rgba(101, 116, 50, 0.3)' }}>
              {t.home.tagline}
            </p>
          </motion.div>
        </div>

        <motion.div
          animate={{ y: [0, 10, 0] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="absolute bottom-8 left-1/2 z-10 -translate-x-1/2 text-[#F8F2DD]/80"
        >
          <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
        </motion.div>
      </section>

      <FlatSelector />

      <section className="pt-20">
        <div className="mx-auto max-w-7xl px-4">
          <ElsaExplorerTeaser />
        </div>
      </section>

      <section className="py-20">
        <div className="mx-auto max-w-7xl px-4">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-16 text-center"
          >
            <h2 className="mb-4 text-5xl font-bold text-[#657432] md:text-6xl">{t.home.projectsTitle}</h2>
            <p className="text-xl text-[#657432]/70">{t.home.projectsSubtitle}</p>
          </motion.div>

          <div className="grid gap-8 md:grid-cols-2">
            {projects.map((project, index) => {
              const p = getLocalizedProject(project, locale)
              const hasTours = getProjectTours(project.id).length > 0
              return (
                <motion.div
                  key={project.id}
                  initial={{ opacity: 0, y: 50 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.1 }}
                  whileHover={{ y: -10 }}
                  className="group relative overflow-hidden rounded-3xl bg-[#F8F2DD] border border-[#657432]/20"
                >
                  <Link to={`/projektet/${project.id}`}>
                    <div className="relative h-80 overflow-hidden bg-[#657432]/10">
                      <img
                        {...responsiveImage(project.cardImage || project.heroImage, CARD_IMAGE_SIZES)}
                        alt={`${project.name} — ${project.location}`}
                        className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-110"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#F8F2DD] via-transparent to-transparent" />
                      <div className="absolute right-4 top-4 flex items-center gap-2">
                        {hasTours && (
                          <div
                            className="inline-flex items-center gap-1 rounded-full bg-[#F8F2DD] px-3 py-2 text-xs font-semibold text-[#657432] shadow-sm"
                            title={t.tour.cta}
                          >
                            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={1.8}
                                d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM3 12c0-2.2 4-4 9-4s9 1.8 9 4-4 4-9 4-9-1.8-9-4z"
                              />
                            </svg>
                            {t.tour.badge}
                          </div>
                        )}
                        <div
                          className={`rounded-full px-4 py-2 text-xs font-semibold ${
                            project.status === 'completed'
                              ? 'bg-[#657432] text-[#F8F2DD]'
                              : project.status === 'under-construction'
                                ? 'bg-[#657432]/80 text-[#F8F2DD]'
                                : 'bg-[#657432]/60 text-[#F8F2DD]'
                          }`}
                        >
                          {statusLabel(project.status)}
                        </div>
                      </div>
                    </div>

                    <div className="p-8">
                      <h3 className="mb-2 text-3xl font-bold text-[#657432]">{project.name}</h3>
                      <p className="mb-6 text-[#657432]/70">{p.description}</p>
                      <div className="rounded-xl bg-[#657432]/10 p-4 backdrop-blur-sm">
                        <div className="text-sm text-[#657432]/60">{t.home.location}</div>
                        <div className="text-lg font-semibold text-[#657432]">{project.location}</div>
                      </div>
                      <motion.div
                        initial={{ x: -20, opacity: 0 }}
                        whileHover={{ x: 0, opacity: 1 }}
                        className="mt-6 flex items-center gap-2 text-[#657432]"
                      >
                        <span className="font-semibold">{t.home.viewDetails}</span>
                        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                        </svg>
                      </motion.div>
                    </div>
                  </Link>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}

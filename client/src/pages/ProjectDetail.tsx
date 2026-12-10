import { useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { getProjectById, getLocalizedProject } from '../data/projects'
import { getResidenceHeroImage } from '../data/residenceVisuals'
import { responsiveImage } from '../utils/media'
import { useLanguage } from '../i18n/LanguageContext'
import { buildingCountLabel, localizeGroup } from '../i18n/labels'
import { getProjectTours, tourAsset, tourPath } from '../data/tours'
import { ElsaExplorerTeaser } from '../components/ElsaExplorerTeaser'
import { ElsaResidenceBuildingMap } from '../components/ElsaResidenceBuildingMap'
import { TianiResidenceBuildingMap } from '../components/TianiResidenceBuildingMap'
import { TaraResidenceBuildingMap } from '../components/TaraResidenceBuildingMap'
import { JoniResidenceBuildingMap } from '../components/JoniResidenceBuildingMap'

export const ProjectDetail = () => {
  const { id } = useParams<{ id: string }>()
  const { locale, t } = useLanguage()
  const project = id ? getProjectById(id) : null

  if (!project) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F2DD] text-[#657432]">
        <div className="text-center">
          <h2 className="mb-4 text-3xl font-bold">{t.project.notFound}</h2>
          <Link to="/" className="text-[#657432] hover:underline">
            {t.project.backToHome}
          </Link>
        </div>
      </div>
    )
  }

  const p = getLocalizedProject(project, locale)
  const heroImage = project.heroImage || getResidenceHeroImage(project.id) || ''

  const statusLabel =
    project.status === 'planning'
      ? t.project.statusInPlanning
      : t.status[project.status]

  const projectTours = getProjectTours(project.id)
  const tourGroups = [...new Set(projectTours.map((tour) => tour.apartment.group).filter(Boolean))]
    .map((group) => localizeGroup(group, t))
    .join(', ')

  const mapTitle =
    project.id === 'joni'
      ? t.project.mapSelectFloor
      : project.id === 'tara'
        ? t.project.mapSelectApartment
        : t.project.mapSelectBlock

  const mapHint =
    project.id === 'joni'
      ? t.project.mapHintFloor
      : project.id === 'tara'
        ? t.project.mapHintApartment
        : t.project.mapHintBlock

  return (
    <div className="min-h-screen bg-[#F8F2DD]">
      <section className="relative h-[60vh] overflow-hidden">
        {heroImage && (
          <img
            {...responsiveImage(heroImage, '100vw')}
            fetchPriority="high"
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-center"
            aria-hidden
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#F8F2DD]/80 to-[#F8F2DD]" />
        <div className="relative z-10 flex h-full items-end">
          <div className="mx-auto w-full max-w-7xl px-4 pb-12">
            <h1 className="mb-4 text-5xl font-bold text-[#657432] md:text-6xl">{project.name}</h1>
            <p className="max-w-3xl text-xl text-[#657432]/90">{p.description}</p>
          </div>
        </div>
      </section>

      <section className="border-b border-[#657432]/20 bg-[#F8F2DD] py-12">
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid gap-8 md:grid-cols-3">
            <div className="rounded-2xl bg-[#657432]/10 p-6 backdrop-blur-sm">
              <div className="mb-2 text-sm text-[#657432]/60">{t.project.location}</div>
              <div className="text-xl font-semibold text-[#657432]">{project.location}</div>
            </div>
            <div className="rounded-2xl bg-[#657432]/10 p-6 backdrop-blur-sm">
              <div className="mb-2 text-sm text-[#657432]/60">{t.project.status}</div>
              <div className="text-xl font-semibold text-[#657432]">{statusLabel}</div>
            </div>
            <div className="rounded-2xl bg-[#657432]/10 p-6 backdrop-blur-sm">
              <div className="mb-2 text-sm text-[#657432]/60">{t.project.buildings}</div>
              <div className="text-xl font-semibold text-[#657432]">
                {buildingCountLabel(project.buildingCount, t)}
              </div>
            </div>
          </div>

          <div className="mt-8">
            <h3 className="mb-4 text-2xl font-bold text-[#657432]">{t.project.features}</h3>
            <div className="grid gap-4 md:grid-cols-3">
              {p.features.map((feature, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.1 }}
                  className="flex items-center gap-3 rounded-xl bg-[#657432]/10 p-4 backdrop-blur-sm"
                >
                  <div className="text-2xl">✓</div>
                  <span className="text-[#657432]/90">{feature}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {projectTours.length > 0 && (
        <section className="border-b border-[#657432]/20 bg-[#F8F2DD] py-16" aria-labelledby="project-tours-heading">
          <div className="mx-auto max-w-7xl px-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="mb-8 text-center"
            >
              <h2
                id="project-tours-heading"
                className="mb-2 text-3xl font-bold text-[#657432] md:text-4xl"
              >
                {t.tour.sectionTitle}
              </h2>
              <p className="mx-auto max-w-2xl text-[#657432]/70">{t.tour.sectionSubtitle(tourGroups)}</p>
            </motion.div>

            <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-3 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
              {projectTours.map((tour, index) => {
                const cover = tour.rooms[0]
                return (
                  <motion.div
                    key={tour.id}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: (index % 4) * 0.08, duration: 0.4 }}
                    className="w-[72%] shrink-0 snap-start sm:w-auto"
                  >
                    <Link
                      to={tourPath(tour)}
                      className="group block h-full overflow-hidden rounded-2xl border border-[#657432]/15 bg-white/60 backdrop-blur-sm transition-shadow hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#657432]"
                    >
                      <div className="relative aspect-[3/2] overflow-hidden bg-[#657432]/10">
                        <img
                          src={tourAsset(tour, cover.thumb)}
                          alt=""
                          width={480}
                          height={320}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <span className="absolute left-3 top-3 rounded-full bg-[#657432]/90 px-2.5 py-1 text-xs font-semibold text-[#F8F2DD] shadow-sm backdrop-blur-sm">
                          {t.tour.badge}
                        </span>
                      </div>
                      <div className="p-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-lg font-semibold text-[#657432]">{tour.name}</h3>
                          {tour.type && (
                            <span className="rounded-lg bg-[#657432]/10 px-2 py-0.5 text-sm font-medium text-[#657432]/80">
                              {tour.type}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 flex items-center justify-between text-sm text-[#657432]/60">
                          <span>{t.tour.roomsIn360(tour.rooms.length)}</span>
                          <svg
                            className="h-4 w-4 text-[#657432] transition-transform group-hover:translate-x-1"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                          </svg>
                        </p>
                      </div>
                    </Link>
                  </motion.div>
                )
              })}
            </div>
          </div>
        </section>
      )}

      {project.id === 'elsa' && (
        <section className="bg-[#F8F2DD] pt-16">
          <div className="mx-auto max-w-7xl px-4">
            <ElsaExplorerTeaser />
          </div>
        </section>
      )}

      {['elsa', 'tiani', 'tara', 'joni'].includes(project.id) && (
        <section className="bg-[#F8F2DD] py-20">
          <div className="mx-auto max-w-7xl px-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
            >
              <h2 className="mb-2 text-center text-3xl font-bold text-[#657432] md:text-4xl">
                {mapTitle}
              </h2>
              <p className="mb-10 text-center text-[#657432]/70">{mapHint}</p>
              {project.id === 'elsa' && <ElsaResidenceBuildingMap />}
              {project.id === 'tiani' && <TianiResidenceBuildingMap />}
              {project.id === 'tara' && <TaraResidenceBuildingMap />}
              {project.id === 'joni' && <JoniResidenceBuildingMap />}
            </motion.div>
          </div>
        </section>
      )}

      <section className="hidden bg-gradient-to-b from-[#F8F2DD] to-[#F8F2DD] py-20">
        <div className="mx-auto max-w-7xl px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center"
          >
            <div className="mb-8 flex justify-center">
              <div className="rounded-full bg-[#657432]/10 p-8">
                <svg
                  className="h-24 w-24 text-[#657432]"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                  />
                </svg>
              </div>
            </div>
            <h2 className="mb-4 text-4xl font-bold text-[#657432] md:text-5xl">
              {t.project.sectionUnderConstruction}
            </h2>
            <p className="mx-auto max-w-2xl text-lg text-[#657432]/70 mb-8">
              {t.project.sectionUnderConstructionBody}
            </p>
            <p className="text-[#657432]/80">
              {t.project.moreInfoPrefix}{' '}
              <Link
                to="/kontakt"
                className="font-semibold text-[#657432] underline hover:text-[#657432]/80"
              >
                {t.project.contactUsLink}
              </Link>
              .
            </p>
          </motion.div>
        </div>
      </section>
    </div>
  )
}

import { Link, useParams } from 'react-router-dom'
import { PanoramaTour } from '../components/tour/PanoramaTour'
import { getTour } from '../data/tours'
import { useLanguage } from '../i18n/LanguageContext'
import { EXPLORER_PATH } from '../explorer/teaser'

const TourPage = () => {
  const { tourId, roomId } = useParams<{ tourId: string; roomId?: string }>()
  const { t } = useLanguage()
  const tour = getTour(tourId)

  if (!tour) {
    return (
      <main className="fixed inset-0 flex flex-col items-center justify-center gap-6 bg-[#F8F2DD] p-6 text-center text-[#657432]">
        <p className="text-6xl font-bold tracking-tight" aria-hidden="true">
          360°
        </p>
        <h1 className="text-2xl font-bold">{t.tour.notFound}</h1>
        <Link
          to={EXPLORER_PATH}
          className="rounded-full bg-[#657432] px-6 py-3 text-sm font-semibold text-[#F8F2DD] transition-colors hover:bg-[#55632a] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#657432] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F8F2DD]"
        >
          {t.tour.back}
        </Link>
      </main>
    )
  }

  return <PanoramaTour key={tour.id} tour={tour} roomId={roomId} />
}

export default TourPage

import { Routes, Route, useLocation, useNavigationType, Navigate } from 'react-router-dom'
import { Suspense, lazy, useEffect } from 'react'
import { Navbar } from './components/layout/Navbar'
import { Footer } from './components/layout/Footer'
import { WhatsAppButton } from './components/WhatsAppButton'
import { FloatingAssistantDock } from './components/chat/FloatingAssistantDock'
import { SeoHead } from './components/seo/SeoHead'
import { HomePage } from './pages/HomePage'
import { trackRoute } from './metrics'
// Route-level code splitting: only the home page ships in the initial bundle.
const ProjectDetail = lazy(() => import('./pages/ProjectDetail').then((m) => ({ default: m.ProjectDetail })))
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })))
const ContactPage = lazy(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })))
const ElsaBlockA = lazy(() => import('./pages/ElsaBlockA').then((m) => ({ default: m.ElsaBlockA })))
const ElsaBlockB = lazy(() => import('./pages/ElsaBlockB').then((m) => ({ default: m.ElsaBlockB })))
const ElsaBlockC = lazy(() => import('./pages/ElsaBlockC').then((m) => ({ default: m.ElsaBlockC })))
const ElsaBlockD = lazy(() => import('./pages/ElsaBlockD').then((m) => ({ default: m.ElsaBlockD })))
const ElsaBlockE = lazy(() => import('./pages/ElsaBlockE').then((m) => ({ default: m.ElsaBlockE })))
const TianiBlockA = lazy(() => import('./pages/TianiBlockA').then((m) => ({ default: m.TianiBlockA })))
const TianiBlockB = lazy(() => import('./pages/TianiBlockB').then((m) => ({ default: m.TianiBlockB })))
const TaraApartments = lazy(() => import('./pages/TaraApartments').then((m) => ({ default: m.TaraApartments })))
const JoniKati = lazy(() => import('./pages/JoniKati').then((m) => ({ default: m.JoniKati })))
const QrCodePage = lazy(() => import('./pages/QrCodePage').then((m) => ({ default: m.QrCodePage })))
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })))
const TourPage = lazy(() => import('./pages/TourPage'))
const ElsaExplorerPage = lazy(() => import('./pages/ElsaExplorerPage'))
const PrivatePreviewPage = lazy(() => import('./pages/PrivatePreviewPage'))

const HIDDEN_LAYOUT_PATHS = ['/qr-code']
const isExplorerPath = (pathname: string) => pathname === '/elsa-3d' || pathname.startsWith('/elsa-3d/')
const isDemoPath = (pathname: string) => pathname === '/demo' || pathname.startsWith('/demo/')
const isImmersivePath = (pathname: string) =>
  pathname === '/360' || pathname.startsWith('/360/') || isExplorerPath(pathname) || isDemoPath(pathname)

const PageFallback = () => <div className="min-h-screen bg-[#F8F2DD]" aria-hidden="true" />
const TourFallback = () => <div className="fixed inset-0 bg-[#23271a]" aria-hidden="true" />
const ExplorerFallback = () => <div className="fixed inset-0 bg-[#dfe7e8]" aria-hidden="true" />
const PreviewFallback = () => <div className="fixed inset-0 bg-[#f6f3ee]" aria-hidden="true" />

const tourElement = (
  <Suspense fallback={<TourFallback />}>
    <TourPage />
  </Suspense>
)

function ScrollToTop() {
  const { pathname } = useLocation()
  // Switching rooms inside a tour (/360/<tourId>/<roomId>) is not a page change.
  // Picking a unit in the 3D explorer (/elsa-3d/<unitId>) is not a page change either.
  const page = isExplorerPath(pathname)
    ? '/elsa-3d'
    : isDemoPath(pathname)
      ? pathname.includes('/360')
        ? '/demo/360'
        : '/demo'
      : isImmersivePath(pathname)
        ? pathname.split('/').slice(0, 3).join('/')
        : pathname
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page])
  return null
}

function App() {
  const { pathname } = useLocation()
  const hideSiteLayout = HIDDEN_LAYOUT_PATHS.includes(pathname) || isImmersivePath(pathname)
  const navType = useNavigationType()
  useEffect(() => trackRoute(pathname, navType === 'REPLACE'), [pathname])

  return (
    <div className="min-h-screen bg-[#F8F2DD] flex flex-col overflow-x-hidden">
      <ScrollToTop />
      <SeoHead />
      {!hideSiteLayout && <Navbar />}
      <div className={hideSiteLayout ? 'flex-grow' : 'pt-20 flex-grow'}>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/projektet/:id" element={<ProjectDetail />} />
            <Route path="/per-ne" element={<AboutPage />} />
            <Route path="/kontakt" element={<ContactPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/elsaresidence-bllokua" element={<ElsaBlockA />} />
            <Route path="/elsaresidence-bllokub" element={<ElsaBlockB />} />
            <Route path="/elsaresidence-bllokuc" element={<ElsaBlockC />} />
            <Route path="/elsaresidence-bllokud" element={<ElsaBlockD />} />
            <Route path="/elsaresidence-bllokue" element={<ElsaBlockE />} />
            <Route path="/elsaresidence-blloku-a" element={<Navigate to="/elsaresidence-bllokua" replace />} />
            <Route path="/elsaresidence-blloku-bcd" element={<Navigate to="/projektet/elsa" replace />} />
            <Route path="/elsaresidence-blloku-ef" element={<Navigate to="/elsaresidence-bllokue" replace />} />
            <Route path="/tianiresidence-blloku-a" element={<TianiBlockA />} />
            <Route path="/tianiresidence-blloku-b" element={<TianiBlockB />} />
            <Route path="/tararesidence-apartments" element={<TaraApartments />} />
            <Route path="/joniresidence-kati-1" element={<JoniKati floor={1} />} />
            <Route path="/joniresidence-kati-2" element={<JoniKati floor={2} />} />
            <Route path="/joniresidence-kati-3" element={<JoniKati floor={3} />} />
            <Route path="/joniresidence-kati-4" element={<JoniKati floor={4} />} />
            <Route path="/joniresidence-kati-5" element={<JoniKati floor={5} />} />
            <Route path="/joniresidence-kati-6" element={<JoniKati floor={6} />} />
            <Route path="/joniresidence-apartments" element={<Navigate to="/projektet/joni" replace />} />
            <Route path="/qr-code" element={<QrCodePage />} />
            <Route
              path="/elsa-3d/:unitId?"
              element={
                <Suspense fallback={<ExplorerFallback />}>
                  <ElsaExplorerPage />
                </Suspense>
              }
            />
            <Route path="/360/:tourId/:roomId?" element={tourElement} />
            <Route path="/360/*" element={tourElement} />
            <Route
              path="/demo/:slug/velora/*"
              element={
                <Suspense fallback={<PreviewFallback />}>
                  <PrivatePreviewPage />
                </Suspense>
              }
            />
          </Routes>
        </Suspense>
      </div>
      {!hideSiteLayout && <Footer />}
      {!hideSiteLayout && <WhatsAppButton />}
      {!hideSiteLayout && <FloatingAssistantDock />}
    </div>
  )
}

export default App

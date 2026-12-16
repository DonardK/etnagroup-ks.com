import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { tourPath, type Tour } from '../../data/tours'
import { EXPLORER_PATH } from '../../explorer/teaser'
import { useLanguage } from '../../i18n/LanguageContext'
import { localizeGroup } from '../../i18n/labels'
import { pdfUrl } from '../../utils/assetUrl'
import { FloorPlan } from './FloorPlan'
import { RoomStrip } from './RoomStrip'
import { fullUrl, prefetch } from './panoramaLoading'
import { usePanoramaViewer } from './usePanoramaViewer'
import {
  ChatIcon,
  ChevronLeftIcon,
  ExitFullscreenIcon,
  FloorPlanIcon,
  FullscreenIcon,
  GyroIcon,
  MinusIcon,
  PdfIcon,
  PlusIcon,
} from './icons'
import './tour.css'

interface PanoramaTourProps {
  tour: Tour
  /** Room from the URL; missing or unknown ids fall back to the first room. */
  roomId?: string
}

const HINT_MS = 6000
const ZOOM_STEP = 12

const glass = 'border border-[#657432]/15 bg-[#F8F2DD]/90 shadow-lg backdrop-blur-md'
const focusRing =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#657432] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F8F2DD]'
const roundButton = `flex h-11 w-11 items-center justify-center rounded-full text-[#657432] transition-colors hover:bg-[#F8F2DD] ${glass} ${focusRing}`

export const PanoramaTour = ({ tour, roomId }: PanoramaTourProps) => {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement>(null)
  const panoRef = useRef<HTMLDivElement>(null)

  const activeRoom = tour.rooms.find((r) => r.id === roomId) ?? tour.rooms[0]
  const [attempt, setAttempt] = useState(0)
  const [planOpen, setPlanOpen] = useState(() => window.matchMedia('(min-width: 768px) and (min-height: 501px)').matches)
  const [hintExpired, setHintExpired] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled

  const { viewerRef, status, fullPending, interacted, gyroSupported, gyroActive, zoom, toggleGyro } =
    usePanoramaViewer({ tour, roomId: activeRoom.id, containerRef: panoRef, attempt })

  const roomName = useCallback((id: string) => t.tour.roomNames[id] ?? id, [t])
  const projectName = tour.apartment.project
  const groupName = tour.apartment.group ? localizeGroup(tour.apartment.group, t) : ''

  // Missing or unknown room in the URL -> canonical URL of the first room.
  useEffect(() => {
    if (roomId !== activeRoom.id) navigate(tourPath(tour, activeRoom.id), { replace: true })
  }, [roomId, activeRoom.id, tour, navigate])

  const selectRoom = useCallback(
    (id: string) => {
      if (id !== activeRoom.id) navigate(tourPath(tour, id), { replace: true })
    },
    [activeRoom.id, navigate, tour],
  )

  const prefetchRoom = useCallback(
    (id: string) => {
      const room = tour.rooms.find((r) => r.id === id)
      if (room) prefetch(fullUrl(tour, room))
    },
    [tour],
  )

  // Rooms are navigated with replace, so react-router's history index tells whether the visitor
  // arrived from inside the site (-> go back) or opened the tour link directly (-> the 3D explorer, the tours' only entry).
  const cameFromSite = () => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0
  const goBack = useCallback(() => {
    if (cameFromSite()) navigate(-1)
    else navigate(EXPLORER_PATH)
  }, [navigate])

  const onBackClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    if (cameFromSite()) {
      event.preventDefault()
      navigate(-1)
    }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement && !event.defaultPrevented) goBack()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [goBack])

  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(document.fullscreenElement === rootRef.current)
      viewerRef.current?.resize()
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [viewerRef])

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void rootRef.current?.requestFullscreen().catch(() => {})
  }

  useEffect(() => {
    if (status !== 'ready') return
    const timer = window.setTimeout(() => setHintExpired(true), HINT_MS)
    return () => window.clearTimeout(timer)
  }, [status])

  const showHint = status === 'ready' && !interacted && !hintExpired
  const listingHref = EXPLORER_PATH

  return (
    <div
      ref={rootRef}
      className="etna-tour select-none bg-[#23271a] text-[#657432]"
    >
      <div
        ref={panoRef}
        role="group"
        aria-label={`${t.tour.title(tour.name)} — ${roomName(activeRoom.id)}`}
        className="absolute inset-0"
        onContextMenu={(event) => event.preventDefault()}
      />

      {status === 'ready' && fullPending && (
        <div className="etna-tour-progress-wrap pointer-events-none absolute inset-x-0 top-0 z-30 h-[3px] overflow-hidden bg-white/10">
          <div className="etna-tour-progress h-full w-2/5 bg-[#657432] shadow-[0_0_8px_#657432]" />
        </div>
      )}

      {/* Top: title card, plan toggle and floor plan share one grid so they never collide. */}
      <div className="etna-tour-top pointer-events-none absolute inset-x-0 top-0 z-[45]">
        <div className={`etna-tour-title pointer-events-auto flex min-w-0 max-w-[24rem] items-start gap-2 rounded-2xl p-2 ${glass}`}>
          <Link
            to={listingHref}
            onClick={onBackClick}
            aria-label={t.tour.back}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#657432] text-[#F8F2DD] transition-colors hover:bg-[#55632a] ${focusRing}`}
          >
            <ChevronLeftIcon />
          </Link>
          <div className="min-w-0 flex-1 pr-1">
            <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#657432]">
              {projectName}
              {groupName && ` · ${groupName}`}
            </p>
            <h1 className="truncate text-base font-bold leading-tight">
              {tour.name}
              {tour.type && <span className="ml-1.5 font-medium text-[#657432]/70">{tour.type}</span>}
            </h1>
            <p className="truncate text-sm font-medium text-[#657432]/90" aria-live="polite">
              {roomName(activeRoom.id)}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs font-semibold">
              <a
                href={encodeURI(pdfUrl(tour.pdfPath))}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t.tour.pdf}
                className={`inline-flex items-center gap-1 rounded-full border border-[#657432]/25 px-2.5 py-1 transition-colors hover:bg-[#657432]/10 ${focusRing}`}
              >
                <PdfIcon />
                PDF
              </a>
              <Link
                to="/kontakt"
                className={`inline-flex items-center gap-1 rounded-full border border-[#657432]/25 px-2.5 py-1 transition-colors hover:bg-[#657432]/10 ${focusRing}`}
              >
                <ChatIcon />
                {t.nav.contact}
              </Link>
            </div>
          </div>
        </div>

        <div className="etna-tour-aside">
        <button
          type="button"
          onClick={() => setPlanOpen((open) => !open)}
          aria-expanded={planOpen}
          aria-controls="etna-tour-plan"
          aria-label={planOpen ? t.tour.hidePlan : t.tour.showPlan}
          title={planOpen ? t.tour.hidePlan : t.tour.showPlan}
          className={`etna-tour-plan-toggle pointer-events-auto flex h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold transition-colors hover:bg-[#F8F2DD] sm:px-4 ${glass} ${focusRing} ${
            planOpen ? 'bg-[#657432]/15' : ''
          }`}
        >
          <FloorPlanIcon />
          <span className="hidden sm:inline">{t.tour.floorPlan}</span>
        </button>

        {planOpen && (
          <div id="etna-tour-plan" className="etna-tour-plan pointer-events-auto">
            <FloorPlan
              tour={tour}
              activeId={activeRoom.id}
              roomName={roomName}
              viewerRef={viewerRef}
              viewerKey={attempt}
              onSelect={selectRoom}
              onPrefetch={prefetchRoom}
            />
          </div>
        )}
        </div>
      </div>

      {/* Hint pill */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-700 ${
          showHint ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="flex max-w-[80vw] items-center gap-2 rounded-2xl bg-black/45 px-4 py-2 text-center text-sm font-medium text-white backdrop-blur-sm">
          <span aria-hidden="true">↔</span>
          {t.tour.hint}
        </div>
      </div>

      {/* Bottom: gradient, disclaimer + controls, room strip. */}
      <div className="etna-tour-bottom pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 bg-gradient-to-t from-black/60 via-black/25 to-transparent pt-12">
        <div className="etna-tour-inset flex items-end justify-between gap-3">
          <p className="pointer-events-auto min-w-0 flex-1 text-[11px] leading-snug text-white/90 [text-shadow:0_1px_3px_rgba(0,0,0,0.7)] line-clamp-2 sm:line-clamp-1 sm:text-xs">
            {t.tour.disclaimer}
          </p>
          <div className="pointer-events-auto flex shrink-0 flex-col gap-2">
            <button
              type="button"
              onClick={() => zoom(-ZOOM_STEP)}
              aria-label={t.tour.zoomIn}
              title={t.tour.zoomIn}
              className={`etna-tour-zoom ${roundButton}`}
            >
              <PlusIcon />
            </button>
            <button
              type="button"
              onClick={() => zoom(ZOOM_STEP)}
              aria-label={t.tour.zoomOut}
              title={t.tour.zoomOut}
              className={`etna-tour-zoom ${roundButton}`}
            >
              <MinusIcon />
            </button>
            {gyroSupported && (
              <button
                type="button"
                onClick={toggleGyro}
                aria-pressed={gyroActive}
                aria-label={t.tour.gyro}
                title={t.tour.gyro}
                className={`${roundButton} ${gyroActive ? '!bg-[#657432] !text-[#F8F2DD]' : ''}`}
              >
                <GyroIcon />
              </button>
            )}
            {canFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? t.tour.exitFullscreen : t.tour.fullscreen}
                title={isFullscreen ? t.tour.exitFullscreen : t.tour.fullscreen}
                className={roundButton}
              >
                {isFullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
              </button>
            )}
          </div>
        </div>
        <div className="pointer-events-auto">
          <RoomStrip
            tour={tour}
            activeId={activeRoom.id}
            label={t.tour.rooms}
            roomName={roomName}
            onSelect={selectRoom}
            onPrefetch={prefetchRoom}
            retryKey={attempt}
          />
        </div>
      </div>

      {/* First-image loader */}
      <div
        role="status"
        aria-live="polite"
        className={`absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-[#23271a] text-[#F8F2DD] transition-opacity duration-500 ${
          status === 'loading' ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {status === 'loading' && (
          <>
            <span
              aria-hidden="true"
              className="h-10 w-10 rounded-full border-[3px] border-[#F8F2DD]/20 border-t-[#F8F2DD] motion-safe:animate-spin"
            />
            <p className="text-sm font-medium tracking-wide">{t.tour.loading}</p>
          </>
        )}
      </div>

      {status === 'error' && (
        <div role="alert" className="absolute inset-0 z-50 flex items-center justify-center bg-[#23271a]/95 p-6">
          <div className={`w-full max-w-sm rounded-2xl p-6 text-center ${glass}`}>
            <p className="text-base font-medium leading-relaxed">{t.tour.error}</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                autoFocus
                className={`rounded-full bg-[#657432] px-6 py-2.5 text-sm font-semibold text-[#F8F2DD] transition-colors hover:bg-[#55632a] ${focusRing}`}
              >
                {t.tour.retry}
              </button>
              <Link
                to={listingHref}
                className={`rounded-full border border-[#657432]/30 px-6 py-2.5 text-sm font-semibold transition-colors hover:bg-[#657432]/10 ${focusRing}`}
              >
                {t.tour.back}
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

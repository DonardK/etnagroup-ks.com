import { AnimatePresence, MotionConfig, motion, useDragControls } from 'framer-motion'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useExplorerLanguage } from './strings'
import { explorerData, SHARE_BASE, getUnit } from './data'
import { ExplorerEngine, webglAvailable, type BusyKind, type Mode } from './engine'
import { applyFilter, defaultFilter, filterBounds, isFilterActive, type UnitFilter } from './filters'
import { levelLabel } from './labels'
import { Breadcrumb } from './ui/Breadcrumb'
import { Compass } from './ui/Compass'
import { FilterPanel } from './ui/FilterPanel'
import { ChevronLeftIcon, CloseIcon, FilterIcon, HelpIcon, MoonIcon, ResetIcon, SunIcon } from './ui/icons'
import { Guide, guideUnseen } from './ui/Guide'
import { ExplorerFallback, ExplorerLoader } from './ui/Loader'
import { RoomMarkers } from './ui/RoomMarkers'
import { Tooltip } from './ui/Tooltip'
import { UnitCard } from './ui/UnitCard'
import { COMPACT_QUERY, REDUCED_MOTION_QUERY, useMedia } from './useMedia'
import './explorer.css'

type Status = 'loading' | 'ready' | 'nowebgl' | 'error'

const PANEL_W = 320
const CARD_W = 360
const GAP = 12
/** Phone unit sheet: the peek (handle, title, area, two buttons) is about this tall; the camera keeps the unit above it. */
const SHEET_PEEK_H = 176

const bounds = filterBounds(explorerData.units)
const BASE_PATH = '/elsa-3d'

/**
 * Starting filter from the page link (used by the "see it in 3D" links on the block pages):
 * ?block=A or ?block=B,C limits the blocks, ?area=74.4 shows only units of exactly that area.
 * Unknown blocks and areas that no unit has are ignored, so a stale link still opens the overview.
 */
const initialFilter = (search: string): UnitFilter => {
  const base = defaultFilter(bounds)
  const params = new URLSearchParams(search)
  const blocks = (params.get('block') ?? '').split(',').filter((b) => bounds.blocks.includes(b))
  const area = Number(params.get('area'))
  const areaKnown = Number.isFinite(area) && explorerData.units.some((u) => u.area === area)
  return { ...base, blocks, ...(areaKnown ? { areaMin: area, areaMax: area } : {}) }
}

export const ElsaExplorer = ({ unitId }: { unitId?: string }) => {
  const { t } = useExplorerLanguage()
  const ex = t.explorer
  const navigate = useNavigate()
  const { search } = useLocation()
  const hostRef = useRef<HTMLDivElement>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const [engine, setEngine] = useState<ExplorerEngine | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [progress, setProgress] = useState<number | null>(0)
  const [attempt, setAttempt] = useState(0)

  const compact = useMedia(COMPACT_QUERY)
  const reduced = useMedia(REDUCED_MOTION_QUERY)
  const phone = useMedia('(max-width: 767px)')

  const selected = getUnit(unitId)
  const [balcony, setBalcony] = useState(false)
  const [night, setNight] = useState(false)
  const [busy, setBusy] = useState<Record<BusyKind, boolean>>({ interior: false, night: false })
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [interacted, setInteracted] = useState(false)
  const [hintGone, setHintGone] = useState(false)
  const [filter, setFilter] = useState<UnitFilter>(() => initialFilter(search))
  const [panelOpen, setPanelOpen] = useState(() => !unitId && !window.matchMedia(COMPACT_QUERY).matches)
  const [toast, setToast] = useState<string | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const sheetDrag = useDragControls()
  const sheetDragged = useRef(false) // a drag that ends over the handle must not also count as a tap

  const poster = phone ? explorerData.assets.posterSmall : explorerData.assets.poster
  const hasNight = !!explorerData.assets.night

  // ---- routing -------------------------------------------------------------------------------
  const select = useCallback(
    (id: string, fromList = false) => {
      navigate(`${BASE_PATH}/${id}`, { replace: true })
      // beside the unit card the filter panel only fits on wide screens
      if (compact || !fromList || window.innerWidth < 1100) setPanelOpen(false)
    },
    [navigate, compact],
  )
  const deselect = useCallback(() => navigate(BASE_PATH, { replace: true }), [navigate])

  useEffect(() => setSheetOpen(false), [selected?.id])

  useEffect(() => {
    if (unitId && !selected) navigate(BASE_PATH, { replace: true }) // unknown id: overview
  }, [unitId, selected, navigate])

  // ---- engine lifecycle ----------------------------------------------------------------------
  const handlers = useRef({ select, setHoverId })
  handlers.current = { select, setHoverId }

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    if (!webglAvailable()) {
      setStatus('nowebgl')
      return
    }
    let created: ExplorerEngine
    try {
      created = new ExplorerEngine(
        host,
        explorerData,
        {
          onHover: (id) => handlers.current.setHoverId(id),
          onPick: (id) => handlers.current.select(id),
          onInteract: () => setInteracted(true),
          onBusy: (kind, value) => setBusy((b) => (b[kind] === value ? b : { ...b, [kind]: value })),
          onError: () => {},
        },
        { reducedMotion: window.matchMedia(REDUCED_MOTION_QUERY).matches, phone: window.matchMedia('(max-width: 767px)').matches },
      )
    } catch {
      setStatus('nowebgl')
      return
    }
    let cancelled = false
    setEngine(created)
    setStatus('loading')
    setProgress(0)
    created
      .load(setProgress)
      .then(() => !cancelled && setStatus('ready'))
      .catch(() => !cancelled && setStatus('error'))
    return () => {
      cancelled = true
      created.dispose()
      setEngine(null)
    }
  }, [attempt])

  useEffect(() => engine?.setReducedMotion(reduced), [engine, reduced])

  // ---- selection -> camera -------------------------------------------------------------------
  const firstSync = useRef(true)
  useEffect(() => {
    if (!engine || status !== 'ready') return
    setBalcony(false)
    if (selected) engine.showUnit(selected, firstSync.current)
    else engine.showOverview(firstSync.current)
    firstSync.current = false
  }, [engine, status, selected])

  // ---- filters -> glow -----------------------------------------------------------------------
  const results = useMemo(() => applyFilter(explorerData.units, filter), [filter])
  const active = isFilterActive(filter, bounds)
  useEffect(() => {
    if (!engine) return
    engine.setMatches(active ? new Set(results.map((u) => u.id)) : null)
  }, [engine, active, results, status])

  // ---- layout insets for the camera ----------------------------------------------------------
  const showCard = !!selected && !balcony && !(compact && panelOpen)
  const showPanel = panelOpen
  useEffect(() => {
    if (!engine) return
    const h = window.innerHeight
    engine.setInsets({
      left: !compact && showPanel ? PANEL_W + GAP : 0,
      right: !compact && showCard ? CARD_W + GAP : 0,
      top: 40,
      bottom: compact && showCard ? (sheetOpen ? Math.round(h * 0.5) : SHEET_PEEK_H) : 0,
    })
  }, [engine, compact, showPanel, showCard, sheetOpen])

  // ---- hint ----------------------------------------------------------------------------------
  useEffect(() => {
    if (status !== 'ready') return
    const id = window.setTimeout(() => setHintGone(true), 9000)
    return () => window.clearTimeout(id)
  }, [status])
  const showHint = status === 'ready' && !interacted && !hintGone && !selected

  // ---- actions -------------------------------------------------------------------------------
  const enterBalcony = useCallback(() => {
    if (!engine || !selected?.balcony) return
    engine.showBalcony(selected)
    setBalcony(true)
  }, [engine, selected])

  const leaveBalcony = useCallback(() => {
    if (!engine || !selected) return
    engine.showUnit(selected)
    setBalcony(false)
  }, [engine, selected])

  const toggleNight = () => {
    if (!engine) return
    const next = !night
    setNight(next)
    void engine.setNight(next)
  }

  const resetView = () => {
    if (!engine) return
    if (selected && balcony) engine.showBalcony(selected)
    else if (selected) engine.showUnit(selected)
    else engine.showOverview()
  }

  const showToast = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(null), 2600)
  }

  const share = async () => {
    if (!selected) return
    const url = `${SHARE_BASE}/${selected.id}`
    if (phone && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: ex.actions.shareTitle(selected.id), url })
        return
      } catch (e) {
        if ((e as DOMException).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      showToast(ex.actions.linkCopied)
    } catch {
      showToast(url)
    }
  }

  // Esc goes up one level: balcony -> dollhouse -> overview
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (balcony) leaveBalcony()
      else if (compact && panelOpen) setPanelOpen(false)
      else if (selected) deselect()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [balcony, compact, panelOpen, selected, leaveBalcony, deselect])

  const mode: Mode = balcony ? 'balcony' : selected ? 'unit' : 'overview'
  const hoverUnit = hoverId ? getUnit(hoverId) : undefined
  const ready = status === 'ready'

  // First visit: open the short guide once the model is on screen.
  useEffect(() => {
    if (ready && guideUnseen()) setGuideOpen(true)
  }, [ready])
  const toolbarRight = !compact && showCard ? CARD_W + GAP * 2 : GAP

  const panelBody = (
    <>
      <div className="flex items-center justify-between px-4 pb-1 pt-3">
        <h2 className="text-base font-bold">{ex.filters.title}</h2>
        <button type="button" onClick={() => setPanelOpen(false)} aria-label={ex.filters.hide} title={ex.filters.hide} className="ex-tool ex-focus -mr-2 !h-9 !w-9">
          <CloseIcon />
        </button>
      </div>
      <FilterPanel
        bounds={bounds}
        filter={filter}
        onChange={setFilter}
        total={explorerData.units.length}
        results={results}
        selectedId={selected?.id ?? null}
        onSelect={(id) => select(id, true)}
        onPreview={(id) => engine?.setPreview(id)}
      />
    </>
  )

  return (
    <MotionConfig reducedMotion="user">
      <div className="etna-explorer select-none" data-mode={mode}>
        <h1 className="sr-only">{ex.seoTitle}</h1>
        <div
          ref={hostRef}
          className="etna-explorer-host"
          onContextMenu={(e) => e.preventDefault()}
          onPointerMove={(e) => {
            pointer.current.x = e.clientX
            pointer.current.y = e.clientY
          }}
        />

        {ready && engine && (
          <>
            {/* top left: back + breadcrumb */}
            <div className="pointer-events-none absolute z-30 flex items-center gap-2" style={{ left: 'var(--ex-left)', top: 'var(--ex-top)', right: 'calc(var(--ex-right) + 3.75rem)' }}>
              <Link to="/projektet/elsa" aria-label={ex.backToProject} title={ex.backToProject} className="ex-glass ex-tool ex-focus pointer-events-auto shrink-0">
                <ChevronLeftIcon />
              </Link>
              <div className="ex-glass pointer-events-auto flex h-11 min-w-0 items-center rounded-full px-3">
                <Breadcrumb
                  unit={selected ?? null}
                  balcony={balcony}
                  onOverview={() => (selected ? deselect() : resetView())}
                  onBlock={(b) => {
                    setFilter({ ...defaultFilter(bounds), blocks: [b] })
                    deselect()
                  }}
                  onFloor={(b, lvl) => {
                    setFilter({ ...defaultFilter(bounds), blocks: [b], lvlMin: lvl, lvlMax: lvl })
                    deselect()
                  }}
                  onUnit={() => (balcony ? leaveBalcony() : resetView())}
                />
              </div>
            </div>

            {/* top right: tools */}
            <div
              className="pointer-events-none absolute z-30 flex flex-col items-end gap-2 transition-[right] duration-300"
              style={{ top: 'var(--ex-top)', right: `max(${toolbarRight}px, var(--ex-right))` }}
            >
              <Compass engine={engine} onClick={() => engine.resetNorth()} />
              <button type="button" onClick={resetView} aria-label={ex.resetView} title={ex.resetView} className="ex-glass ex-tool ex-focus pointer-events-auto">
                <ResetIcon />
              </button>
              {hasNight && (
                <button
                  type="button"
                  onClick={toggleNight}
                  aria-pressed={night}
                  aria-label={night ? ex.dayMode : ex.nightMode}
                  title={night ? ex.dayMode : ex.nightMode}
                  className="ex-glass ex-tool ex-focus pointer-events-auto"
                >
                  {busy.night ? <span className="ex-spinner" role="status" aria-label={ex.loadingNight} /> : night ? <SunIcon /> : <MoonIcon />}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPanelOpen((o) => !o)}
                aria-expanded={showPanel}
                aria-label={showPanel ? ex.filters.hide : ex.filters.show}
                title={showPanel ? ex.filters.hide : ex.filters.show}
                className={`ex-glass ex-tool ex-focus pointer-events-auto relative ${showPanel ? '!bg-[#657432] !text-[#F8F2DD]' : ''}`}
              >
                <FilterIcon />
                {active && !showPanel && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-[#657432] ring-2 ring-[#F8F2DD]" aria-hidden="true" />}
              </button>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                aria-label={ex.guide.help}
                title={ex.guide.help}
                className="ex-glass ex-tool ex-focus pointer-events-auto"
              >
                <HelpIcon />
              </button>
            </div>

            {/* filters: side panel on desktop, bottom sheet on phones */}
            <AnimatePresence>
              {showPanel && (
                <motion.aside
                  key="panel"
                  aria-label={ex.filters.title}
                  initial={compact ? { y: '100%' } : { x: -24, opacity: 0 }}
                  animate={compact ? { y: 0 } : { x: 0, opacity: 1 }}
                  exit={compact ? { y: '100%' } : { x: -24, opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className={
                    compact
                      ? 'ex-glass absolute inset-x-0 bottom-0 z-40 flex max-h-[72dvh] flex-col rounded-t-3xl pb-[env(safe-area-inset-bottom)]'
                      : 'ex-glass absolute bottom-3 z-30 flex flex-col rounded-3xl'
                  }
                  style={compact ? undefined : { left: 'var(--ex-left)', top: 'calc(var(--ex-top) + 3.5rem)', width: PANEL_W }}
                >
                  {panelBody}
                </motion.aside>
              )}
            </AnimatePresence>

            {/* unit card */}
            <AnimatePresence mode="wait">
              {showCard && selected && (
                <motion.aside
                  key={selected.id}
                  initial={compact ? { y: '100%' } : { x: 28, opacity: 0 }}
                  animate={compact ? { y: 0 } : { x: 0, opacity: 1 }}
                  exit={compact ? { y: '100%' } : { x: 28, opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className={
                    compact
                      ? `ex-glass absolute inset-x-0 bottom-0 z-40 flex flex-col rounded-t-3xl pb-[env(safe-area-inset-bottom)] ${sheetOpen ? 'max-h-[58dvh]' : ''}`
                      : 'ex-glass absolute z-30 flex flex-col rounded-3xl'
                  }
                  {...(compact
                    ? {
                        drag: 'y' as const,
                        dragControls: sheetDrag,
                        dragListener: false,
                        dragConstraints: { top: 0, bottom: 0 },
                        dragElastic: { top: 0.12, bottom: 0.3 },
                        onDragStart: () => {
                          sheetDragged.current = true
                        },
                        onDragEnd: (_: unknown, info: { offset: { y: number }; velocity: { y: number } }) => {
                          window.setTimeout(() => (sheetDragged.current = false), 60)
                          if (info.offset.y < -36 || info.velocity.y < -450) setSheetOpen(true)
                          else if (info.offset.y > 36 || info.velocity.y > 450) setSheetOpen(false)
                        },
                      }
                    : {})}
                  style={compact ? undefined : { right: 'var(--ex-right)', top: 'var(--ex-top)', bottom: 'var(--ex-bottom)', width: CARD_W, maxHeight: 'calc(100% - var(--ex-top) - var(--ex-bottom))', height: 'fit-content' }}
                >
                  <UnitCard
                    unit={selected}
                    onClose={deselect}
                    onBalcony={enterBalcony}
                    onShare={share}
                    sheet={compact ? { open: sheetOpen, onToggle: () => !sheetDragged.current && setSheetOpen((o) => !o), onDragStart: (e) => sheetDrag.start(e) } : undefined}
                  />
                </motion.aside>
              )}
            </AnimatePresence>

            {/* balcony: back button + hint */}
            <AnimatePresence>
              {balcony && (
                <motion.div
                  key="balcony"
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  className="absolute inset-x-0 z-30 flex flex-col items-center gap-2"
                  style={{ bottom: 'var(--ex-bottom)' }}
                >
                  <p className="rounded-full bg-black/45 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">{ex.balconyHint}</p>
                  <button type="button" onClick={leaveBalcony} className="ex-glass ex-focus inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold">
                    <ChevronLeftIcon />
                    {ex.actions.backToUnit}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {mode === 'unit' && selected && <RoomMarkers key={selected.id} engine={engine} unit={selected} />}

            {mode === 'unit' && selected?.tourId && selected.rooms.length > 0 && !busy.interior && (
              <p className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 rounded-full bg-black/45 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm" style={{ top: 'calc(var(--ex-top) + 3.6rem)' }} aria-hidden="true">
                {ex.markersHint}
              </p>
            )}

            {busy.interior && (
              <div className="ex-glass pointer-events-none absolute left-1/2 top-1/2 z-30 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold" role="status">
                <span className="ex-spinner" aria-hidden="true" />
                {ex.loadingInterior}
              </div>
            )}

            {hoverUnit && !compact && mode !== 'balcony' && <Tooltip unit={hoverUnit} host={hostRef.current} pointer={pointer} />}

            <AnimatePresence>
              {showHint && (
                <motion.p
                  key="hint"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute left-1/2 z-20 max-w-[88vw] -translate-x-1/2 rounded-full bg-black/45 px-4 py-2 text-center text-xs font-medium text-white backdrop-blur-sm sm:text-sm"
                  style={{ bottom: 'calc(var(--ex-bottom) + 0.25rem)' }}
                >
                  {phone || compact ? ex.hintTouch : ex.hintMouse}
                </motion.p>
              )}
            </AnimatePresence>

            {explorerData.placeholder && (
              <p
                title={ex.placeholderTitle}
                className="ex-glass pointer-events-auto absolute z-20 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider"
                style={{ left: 'var(--ex-left)', bottom: 'var(--ex-bottom)' }}
              >
                {ex.placeholderBadge}
              </p>
            )}

            {selected && (
              <p className="sr-only" aria-live="polite">
                {selected.id}, {levelLabel(selected.lvl, t)}
              </p>
            )}
          </>
        )}

        <AnimatePresence>{ready && guideOpen && <Guide touch={phone || compact} onClose={() => setGuideOpen(false)} />}</AnimatePresence>

        <div
          role="status"
          aria-live="polite"
          className={`ex-glass pointer-events-none absolute left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-sm font-semibold transition-opacity ${toast ? 'opacity-100' : 'opacity-0'}`}
          style={{ bottom: 'calc(var(--ex-bottom) + 3rem)' }}
        >
          {toast}
        </div>

        <AnimatePresence>{status === 'loading' && <ExplorerLoader key="loader" poster={poster} progress={progress} />}</AnimatePresence>
        {(status === 'nowebgl' || status === 'error') && (
          <ExplorerFallback
            poster={poster}
            reason={status === 'nowebgl' ? 'webgl' : 'load'}
            onRetry={() => {
              setStatus('loading')
              setAttempt((a) => a + 1)
            }}
          />
        )}
      </div>
    </MotionConfig>
  )
}

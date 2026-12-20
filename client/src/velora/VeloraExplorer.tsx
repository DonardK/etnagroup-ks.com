import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { explorerAsset } from '../explorer/assetPath'
import { ExplorerEngine, webglAvailable } from '../explorer/engine'
import { trackClick } from '../metrics'
import {
  VELORA_LOCKED_FLOOR_TINT,
  VELORA_OVERLAY_THEME,
  getVeloraUnit,
  veloraAllUnitIds,
  veloraClickFloor,
  veloraExplorerData,
  veloraUnitColors,
  veloraUnits,
} from './data'
import {
  applyVeloraFilter,
  defaultVeloraFilter,
  isVeloraFilterActive,
  veloraFilterBounds,
  type VeloraFilter,
} from './filters'
import { strings } from './strings'
import { VeloraFilterPanel } from './VeloraFilterPanel'
import { VeloraUnitCard } from './VeloraUnitCard'
import { VeloraUnitPins } from './VeloraUnitPins'
import './velora.css'

type SceneState =
  | Readonly<{ status: 'loading'; progress: number | null }>
  | Readonly<{ status: 'ready' }>
  | Readonly<{ status: 'nowebgl' }>
  | Readonly<{ status: 'context_lost' }>
  | Readonly<{ status: 'error' }>

const COMPACT_QUERY = '(max-width: 899px), (pointer: coarse) and (max-height: 520px)'
const PHONE_QUERY = '(max-width: 767px)'
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const DESKTOP_PANEL_W = 360
const DESKTOP_GAP = 12

const useMediaQuery = (query: string): boolean => {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const update = () => setMatches(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [query])
  return matches
}

const bounds = veloraFilterBounds(veloraUnits)

// In-memory return target so browser Back from /360 also restores the unit that opened the tour.
let returnUnitId: string | null = null

export interface VeloraExplorerProps {
  readonly slug: string
  readonly initialUnitId?: string
}

export const VeloraExplorer = ({ slug, initialUnitId }: VeloraExplorerProps) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const compassRef = useRef<SVGSVGElement>(null)
  const toastTimer = useRef<number | null>(null)
  const filterTrackTimer = useRef<number | null>(null)
  const pointerPos = useRef({ x: 0, y: 0, isMouse: false })

  const compact = useMediaQuery(COMPACT_QUERY)
  const phone = useMediaQuery(PHONE_QUERY)
  const reduced = useMediaQuery(REDUCED_MOTION_QUERY)

  const [engine, setEngine] = useState<ExplorerEngine | null>(null)
  const [scene, setScene] = useState<SceneState>({ status: 'loading', progress: 0 })
  const [attempt, setAttempt] = useState(0)
  const [posterHidden, setPosterHidden] = useState(false)
  const [interiorBusy, setInteriorBusy] = useState(false)
  const [interacted, setInteracted] = useState(false)
  const [hintGone, setHintGone] = useState(false)

  const [selectedId, setSelectedId] = useState<string | null>(
    () => getVeloraUnit(initialUnitId ?? returnUnitId)?.id ?? null,
  )
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [filter, setFilter] = useState<VeloraFilter>(() => defaultVeloraFilter(bounds))
  const [desktopPanelOpen, setDesktopPanelOpen] = useState(true)
  // phone: false = peek bar (3D stays visible), true = full sheet
  const [sheetOpen, setSheetOpen] = useState(false)
  const swipeY = useRef<number | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    returnUnitId = null
  }, [])
  const [viewportH, setViewportH] = useState(() => window.innerHeight)

  const selectedUnit = useMemo(() => getVeloraUnit(selectedId), [selectedId])
  const hoverUnit = useMemo(() => getVeloraUnit(hoverId), [hoverId])
  const results = useMemo(() => applyVeloraFilter(veloraUnits, filter), [filter])
  const filterActive = useMemo(() => isVeloraFilterActive(filter, bounds), [filter])

  const showToast = useCallback((message: string) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    setToast(message)
    toastTimer.current = window.setTimeout(() => {
      setToast(null)
      toastTimer.current = null
    }, 3200)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
      if (filterTrackTimer.current !== null) window.clearTimeout(filterTrackTimer.current)
    }
  }, [])

  // Track container height cleanly as mobile browser chrome expands/collapses.
  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setViewportH(el.clientHeight || window.innerHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const selectUnit = useCallback((id: string) => {
    setSelectedId(id)
    setDesktopPanelOpen(true)
    setSheetOpen(false)
    trackClick('unit')
  }, [])

  const deselectUnit = useCallback(() => {
    setSelectedId(null)
  }, [])

  const handleLockedFloor = useCallback(
    (lvl: number) => {
      showToast(strings.lockedFloorToast(lvl))
      trackClick('locked')
    },
    [showToast],
  )

  const handleFilterChange = useCallback((next: VeloraFilter, debounceTrack = false) => {
    setFilter(next)
    if (debounceTrack) {
      if (filterTrackTimer.current !== null) window.clearTimeout(filterTrackTimer.current)
      filterTrackTimer.current = window.setTimeout(() => {
        trackClick('filter')
        filterTrackTimer.current = null
      }, 400)
    } else {
      if (filterTrackTimer.current !== null) {
        window.clearTimeout(filterTrackTimer.current)
        filterTrackTimer.current = null
      }
      trackClick('filter')
    }
  }, [])

  const handleResetFilters = useCallback(() => {
    if (filterTrackTimer.current !== null) {
      window.clearTimeout(filterTrackTimer.current)
      filterTrackTimer.current = null
    }
    setFilter(defaultVeloraFilter(bounds))
    trackClick('filter')
  }, [])

  const handleOpenTour360 = useCallback(() => {
    returnUnitId = selectedId
    trackClick('tour360')
  }, [selectedId])

  // the 360 button pinned on the model can belong to a residence other than the open one
  const handlePinTour = useCallback((unitId: string) => {
    returnUnitId = unitId
    trackClick('tour360')
  }, [])

  const handleCtaClick = useCallback(() => {
    trackClick('cta')
  }, [])

  const handlersRef = useRef({ selectUnit, handleLockedFloor })
  handlersRef.current = { selectUnit, handleLockedFloor }

  // ---- Engine lifecycle ----------------------------------------------------------------------
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    if (!webglAvailable()) {
      setScene({ status: 'nowebgl' })
      return
    }
    let created: ExplorerEngine
    try {
      created = new ExplorerEngine(
        host,
        veloraExplorerData,
        {
          onHover: (id) => setHoverId(id),
          onPick: (id) => handlersRef.current.selectUnit(id),
          onLockedPick: (lvl) => handlersRef.current.handleLockedFloor(lvl),
          onInteract: () => setInteracted(true),
          onBusy: (kind, busy) => {
            if (kind === 'interior') setInteriorBusy(busy)
          },
          onError: () => {},
          onContextLost: () => setScene({ status: 'context_lost' }),
        },
        {
          reducedMotion: window.matchMedia(REDUCED_MOTION_QUERY).matches,
          phone: window.matchMedia(PHONE_QUERY).matches,
          singleBlockOcclusion: true,
          touchTapGuard: true,
          unitColors: veloraUnitColors,
          overlayTheme: VELORA_OVERLAY_THEME,
          lockedFloorTint: VELORA_LOCKED_FLOOR_TINT,
          dimUnmatchedInOverview: true,
          unitFrameFloor: true,
        },
      )
    } catch {
      setScene({ status: 'nowebgl' })
      return
    }

    let cancelled = false
    setEngine(created)
    setScene({ status: 'loading', progress: 0 })

    created
      .load((p) => {
        if (!cancelled) setScene({ status: 'loading', progress: p })
      })
      .then(() => {
        if (!cancelled) setScene({ status: 'ready' })
      })
      .catch(() => {
        if (!cancelled) setScene({ status: 'error' })
      })

    return () => {
      cancelled = true
      created.dispose()
      setEngine(null)
    }
  }, [attempt])

  useEffect(() => {
    engine?.setReducedMotion(reduced)
  }, [engine, reduced])

  // Compass rotation via engine frame listener.
  useEffect(() => {
    if (!engine) return
    return engine.addFrameListener(({ northDeg }) => {
      if (compassRef.current) {
        compassRef.current.style.transform = `rotate(${northDeg.toFixed(1)}deg)`
      }
    })
  }, [engine])

  // Sync unit selection -> camera.
  const ready = scene.status === 'ready'
  const firstSync = useRef(true)
  useEffect(() => {
    if (!engine || !ready) return
    if (selectedUnit) engine.showUnit(selectedUnit, firstSync.current)
    else engine.showOverview(firstSync.current)
    firstSync.current = false
  }, [engine, ready, selectedUnit])

  // Sync filter matches -> 3D status colors & dim unmatched.
  useEffect(() => {
    if (!engine) return
    engine.setMatches(filterActive ? new Set(results.map((u) => u.id)) : veloraAllUnitIds)
  }, [engine, filterActive, results, ready])

  // Sync camera insets on panel/sheet/viewport changes.
  useEffect(() => {
    if (!engine) return
    if (compact) {
      const sheetExpanded = sheetOpen
      engine.setInsets({
        left: 0,
        right: 0,
        top: 76,
        bottom: sheetExpanded ? Math.round(viewportH * 0.46) : 92,
      })
    } else {
      engine.setInsets({
        left: 0,
        right: desktopPanelOpen ? DESKTOP_PANEL_W + DESKTOP_GAP : 0,
        top: 76,
        bottom: 72,
      })
    }
  }, [engine, compact, desktopPanelOpen, sheetOpen, viewportH])

  // Auto-hide orbit hint after 9s.
  useEffect(() => {
    if (!ready) return
    const id = window.setTimeout(() => setHintGone(true), 9000)
    return () => window.clearTimeout(id)
  }, [ready])

  // Keyboard Escape: deselect unit or collapse mobile sheet.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (compact && sheetOpen) {
        setSheetOpen(false)
        e.preventDefault()
      } else if (selectedId) {
        deselectUnit()
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedId, compact, sheetOpen, deselectUnit])

  const posterPath = phone ? veloraExplorerData.assets.posterSmall : veloraExplorerData.assets.poster
  const tourHref = `/demo/${slug}/velora/360`
  const showHint = ready && !interacted && !hintGone && !selectedUnit && !(compact && sheetOpen)
  const mobileSheetExpanded = compact && sheetOpen
  const floorUnits = useMemo(() => veloraUnits.filter((u) => u.lvl === veloraClickFloor), [])

  const handleResetView = () => {
    if (!engine) return
    if (selectedUnit) engine.showUnit(selectedUnit)
    else engine.showOverview()
  }

  const handleReloadEngine = () => {
    firstSync.current = true
    setAttempt((n) => n + 1)
  }

  const panelContent = selectedUnit ? (
    <VeloraUnitCard
      unit={selectedUnit}
      tourHref={tourHref}
      showBackButton={compact}
      onBack={deselectUnit}
      onOpenTour360={handleOpenTour360}
      onCtaClick={handleCtaClick}
    />
  ) : (
    <>
      <VeloraFilterPanel
        bounds={bounds}
        filter={filter}
        isActive={filterActive}
        total={veloraUnits.length}
        floor={veloraClickFloor}
        results={results}
        selectedId={selectedId}
        onChange={handleFilterChange}
        onReset={handleResetFilters}
        onSelect={selectUnit}
        onPreview={(id) => engine?.setPreview(id)}
      />
      <a
        href={strings.ctaHref}
        data-track-skip
        onClick={handleCtaClick}
        className="vl-cta"
      >
        {strings.ctaLabel}
      </a>
    </>
  )

  return (
    <div ref={rootRef} className="velora-demo" dir={strings.dir} lang={strings.locale}>
      {/* 3D canvas host */}
      <main aria-label={strings.header} className="vl-canvas-host">
        <div
          ref={hostRef}
          className="vl-canvas-host"
          onContextMenu={(e) => e.preventDefault()}
          onPointerMove={(e) => {
            pointerPos.current = { x: e.clientX, y: e.clientY, isMouse: e.pointerType === 'mouse' }
          }}
        />

        {engine && ready && selectedUnit && !mobileSheetExpanded && (
          <VeloraUnitPins
            engine={engine}
            units={floorUnits}
            selectedId={selectedUnit.id}
            tourHref={tourHref}
            onSelect={selectUnit}
            onOpenTour={handlePinTour}
          />
        )}

        {/* Loading / error / context-lost / no-WebGL states */}
        {scene.status === 'loading' && (
          <div className="vl-overlay-state" aria-busy="true">
            {!posterHidden && (
              <img
                src={explorerAsset(posterPath)}
                alt=""
                className="vl-poster"
                onError={() => setPosterHidden(true)}
              />
            )}
            <div className="vl-status-card vl-card" role="status" aria-live="polite">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                <span className="vl-spinner" aria-hidden="true" />
                <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>{strings.scene.loading}</span>
              </div>
              <div className="vl-progress-track">
                <div
                  className="vl-progress-fill"
                  style={{ width: `${Math.round((scene.progress ?? 0.25) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {(scene.status === 'error' || scene.status === 'context_lost' || scene.status === 'nowebgl') && (
          <div className="vl-overlay-state">
            <div className="vl-status-card vl-card" role="alert">
              <p style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
                {scene.status === 'context_lost'
                  ? strings.scene.contextLostTitle
                  : scene.status === 'nowebgl'
                    ? strings.scene.noWebglTitle
                    : strings.scene.errorTitle}
              </p>
              <p style={{ margin: '0.4rem 0 0.9rem', fontSize: '0.84rem', color: 'var(--vl-ink-muted)' }}>
                {scene.status === 'context_lost'
                  ? strings.scene.contextLostBody
                  : scene.status === 'nowebgl'
                    ? strings.scene.noWebglBody
                    : strings.scene.errorBody}
              </p>
              {scene.status !== 'nowebgl' && (
                <button type="button" className="vl-btn-primary" onClick={handleReloadEngine}>
                  {strings.scene.reloadAction}
                </button>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Top header + always-visible disclaimer */}
      <header
        className="vl-header"
        style={!compact && desktopPanelOpen ? { right: `calc(var(--vl-right) + ${DESKTOP_PANEL_W + DESKTOP_GAP}px)` } : undefined}
      >
        <div className="vl-header-card vl-card">
          <h1 className="vl-header-title">{strings.header}</h1>
          <p className="vl-disclaimer">{strings.disclaimer}</p>
        </div>

        {compact && ready && (
          <div className="vl-tool-group">
            <button
              type="button"
              className="vl-icon-btn"
              onClick={handleResetView}
              aria-label={strings.scene.resetView}
              title={strings.scene.resetView}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7M4 4v4.7h4.7"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        )}
      </header>

      {/* Locked-floor toast */}
      {toast && (
        <div className="vl-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {/* Interior busy pill */}
      {interiorBusy && (
        <div
          className="vl-hint vl-card"
          role="status"
          aria-live="polite"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
        >
          <span className="vl-spinner" aria-hidden="true" />
          <span>{strings.scene.loadingInterior}</span>
        </div>
      )}

      {/* Initial orbit hint */}
      {showHint && !interiorBusy && <div className="vl-hint vl-card">{strings.scene.hint}</div>}
      {ready && selectedUnit && !mobileSheetExpanded && (
        <div className="vl-hint vl-card">{strings.scene.switchHint(veloraClickFloor)}</div>
      )}

      {/* Desktop hover tooltip (mouse only, never required for interaction) */}
      {!compact && ready && hoverUnit && pointerPos.current.isMouse && (
        <div
          className="vl-tooltip"
          style={{
            left: Math.min(pointerPos.current.x + 14, window.innerWidth - 220),
            top: Math.max(12, pointerPos.current.y - 44),
          }}
        >
          <strong>{strings.unit.title(hoverUnit.id)}</strong> · {hoverUnit.shortType} ·{' '}
          {strings.formatSqft(hoverUnit.area)}
        </div>
      )}

      {/* Desktop bottom-left controls & footer */}
      {!compact && (
        <div className="vl-bottom-left" data-panel-open={desktopPanelOpen}>
          {ready && (
            <div className="vl-tool-group">
              <button
                type="button"
                className="vl-icon-btn"
                onClick={() => engine?.resetNorth()}
                aria-label={strings.scene.faceNorth}
                title={strings.scene.faceNorth}
              >
                <svg
                  ref={compassRef}
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <polygon points="12,3 15.5,12 12,10.5 8.5,12" fill="var(--vl-brass)" />
                  <polygon points="12,21 15.5,12 12,13.5 8.5,12" fill="var(--vl-ink-muted)" opacity="0.45" />
                </svg>
              </button>
              <button
                type="button"
                className="vl-icon-btn"
                onClick={handleResetView}
                aria-label={strings.scene.resetView}
                title={strings.scene.resetView}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7M4 4v4.7h4.7"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              {!desktopPanelOpen && (
                <button
                  type="button"
                  className="vl-icon-btn"
                  onClick={() => setDesktopPanelOpen(true)}
                  style={{ padding: '0 1rem' }}
                >
                  {strings.filters.openButton}
                </button>
              )}
            </div>
          )}

          <footer className="vl-footer-strip vl-card">
            <div className="vl-footer-meta">
              <span>{strings.footerCredit}</span>
              <span aria-hidden="true">·</span>
              <a
                href={strings.footerEmailHref}
                data-track-skip
                className="vl-footer-link"
              >
                {strings.footerEmail}
              </a>
            </div>
            <a
              href={strings.ctaHref}
              data-track-skip
              onClick={handleCtaClick}
              className="vl-cta-inline"
            >
              {strings.ctaLabel}
            </a>
          </footer>
        </div>
      )}

      {/* Desktop right side panel */}
      {!compact && (
        <aside
          className="vl-side-panel vl-card"
          data-open={desktopPanelOpen}
          aria-label={selectedUnit ? strings.unit.title(selectedUnit.id) : strings.filters.title}
        >
          <div className="vl-panel-head">
            {selectedUnit ? (
              <button type="button" className="vl-back-btn" onClick={deselectUnit}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M10 3.5L5.5 8L10 12.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>{strings.unit.backToList}</span>
              </button>
            ) : (
              <h2 className="vl-panel-title">{strings.filters.title}</h2>
            )}
            <button
              type="button"
              className="vl-icon-btn"
              style={{ boxShadow: 'none', border: 'none', background: 'transparent' }}
              onClick={() => {
                if (selectedUnit) deselectUnit()
                setDesktopPanelOpen(false)
              }}
              aria-label={strings.filters.closeButton}
              title={strings.filters.closeButton}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="vl-panel-scroll">{panelContent}</div>
        </aside>
      )}

      {/* Mobile bottom sheet */}
      {compact && (
        <aside
          className="vl-sheet"
          aria-label={selectedUnit ? strings.unit.title(selectedUnit.id) : strings.filters.title}
        >
          <div
            className="vl-sheet-bar"
            onTouchStart={(e) => {
              swipeY.current = e.touches[0].clientY
            }}
            onTouchEnd={(e) => {
              if (swipeY.current === null) return
              const dy = e.changedTouches[0].clientY - swipeY.current
              swipeY.current = null
              if (dy < -30) setSheetOpen(true)
              else if (dy > 30) setSheetOpen(false)
            }}
          >
            <span className="vl-sheet-handle" aria-hidden="true" />
            <div className="vl-sheet-summary" onClick={() => setSheetOpen((o) => !o)}>
              <span className="vl-sheet-summary-main">
                {selectedUnit
                  ? strings.unit.title(selectedUnit.id)
                  : strings.scene.collapsedSummary(veloraClickFloor, results.length, veloraUnits.length)}
              </span>
              <span className="vl-sheet-summary-sub">
                {selectedUnit
                  ? `${selectedUnit.shortType} · ${strings.formatSqft(selectedUnit.area)} · ${strings.status[selectedUnit.status]}`
                  : strings.demoBadge}
              </span>
            </div>

            <div className="vl-sheet-actions">
              {selectedUnit ? (
                <>
                  <button
                    type="button"
                    className="vl-btn-secondary"
                    onClick={() => setSheetOpen((o) => !o)}
                    aria-expanded={mobileSheetExpanded}
                  >
                    {mobileSheetExpanded ? strings.scene.lessButton : strings.scene.detailsButton}
                  </button>
                  <button
                    type="button"
                    className="vl-sheet-x"
                    onClick={() => {
                      deselectUnit()
                      setSheetOpen(false)
                    }}
                    aria-label={strings.scene.closeUnit}
                  >
                    ×
                  </button>
                </>
              ) : mobileSheetExpanded ? (
                <button
                  type="button"
                  className="vl-btn-secondary"
                  onClick={() => setSheetOpen(false)}
                  aria-label={strings.scene.collapseSheet}
                >
                  {strings.filters.closeButton}
                </button>
              ) : (
                <button
                  type="button"
                  className="vl-btn-secondary"
                  onClick={() => setSheetOpen(true)}
                  aria-expanded={false}
                >
                  {strings.filters.openButton}
                </button>
              )}
            </div>
          </div>

          {mobileSheetExpanded ? (
            <div className="vl-sheet-body">
              {panelContent}
              <footer className="vl-footer-meta" style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--vl-sand)' }}>
                <span>{strings.footerCredit}</span>
                <span aria-hidden="true">·</span>
                <a
                  href={strings.footerEmailHref}
                  data-track-skip
                  className="vl-footer-link"
                >
                  {strings.footerEmail}
                </a>
              </footer>
            </div>
          ) : (
            <footer className="vl-sheet-collapsed-footer">
              <span>{strings.footerCredit}</span>
              <a
                href={strings.footerEmailHref}
                data-track-skip
                className="vl-footer-link"
              >
                {strings.footerEmail}
              </a>
            </footer>
          )}
        </aside>
      )}
    </div>
  )
}

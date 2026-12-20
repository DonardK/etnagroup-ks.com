import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import 'pannellum/build/pannellum.js'
import 'pannellum/build/pannellum.css'
import { trackClick } from '../metrics'
import { veloraTour360, type VeloraTourRoom } from './data'
import {
  createPanoCache,
  isAbortError,
  probeWebGL,
  roomFullUrl,
  roomPreviewUrl,
  selectPanoTier,
  type PanoTier,
} from './panoCache'
import { strings } from './strings'
import './velora.css'

type PannellumView = number | 'same'

interface VeloraHotSpotConfig {
  readonly pitch: number
  readonly yaw: number
  readonly cssClass?: string
  readonly createTooltipFunc?: (div: HTMLElement, args: unknown) => void
  readonly createTooltipArgs?: unknown
  readonly clickHandlerFunc?: (event: MouseEvent, args: unknown) => void
  readonly clickHandlerArgs?: unknown
}

interface VeloraSceneConfig {
  readonly type: 'equirectangular'
  readonly panorama: string
  readonly yaw: number
  readonly pitch: number
  readonly northOffset: number
  readonly sceneFadeDuration: number
  readonly hotSpots: readonly VeloraHotSpotConfig[]
}

interface VeloraPannellumViewer {
  loadScene(sceneId: string, pitch?: PannellumView, yaw?: PannellumView, hfov?: PannellumView): void
  addScene(sceneId: string, config: VeloraSceneConfig): VeloraPannellumViewer
  getScene(): string
  isLoaded(): boolean | undefined
  getHfov(): number
  setHfov(hfov: number, animated?: boolean | number): void
  getRenderer(): { getCanvas(): HTMLCanvasElement | undefined } | undefined
  resize(): void
  destroy(): void
  on(type: string, listener: (...args: unknown[]) => void): VeloraPannellumViewer
  isOrientationSupported(): boolean
  isOrientationActive(): boolean
  startOrientation(): void
  stopOrientation(): void
}

interface VeloraPannellumGlobal {
  viewer(
    container: HTMLElement,
    config: {
      default: Record<string, unknown> & { firstScene: string }
      scenes: Record<string, VeloraSceneConfig>
    },
  ): VeloraPannellumViewer
}

type DeviceOrientationPermissionAPI = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

type TourState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'ready'; upgrading: boolean }>
  | Readonly<{ status: 'nowebgl' }>
  | Readonly<{ status: 'context_lost' }>
  | Readonly<{ status: 'error' }>

interface PendingSwap {
  readonly sceneId: string
  readonly preserveView: boolean
}

const PHONE_QUERY = '(max-width: 767px), (pointer: coarse) and (max-width: 899px)'
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
// Pannellum default keys minus Escape (27) so Escape is never swallowed.
const CAPTURED_KEYS = [16, 17, 37, 38, 39, 40, 61, 65, 68, 83, 87, 107, 109, 173, 187, 189]
const FIRST_LOAD_TIMEOUT_MS = 20000
const GYRO_POLL_MS = 200
const GYRO_POLL_TICKS = 15
const DRAG_SLOP_PX = 10
const SVG_NS = 'http://www.w3.org/2000/svg'

const previewSceneId = (roomId: string): string => `${roomId}~preview`
const fullSceneId = (roomId: string): string => `${roomId}~full`

const getPannellum = (): VeloraPannellumGlobal | undefined =>
  (window as unknown as { pannellum?: VeloraPannellumGlobal }).pannellum

const createArrowSvg = (): SVGSVGElement => {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '18')
  svg.setAttribute('height', '18')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')

  const shaft = document.createElementNS(SVG_NS, 'path')
  shaft.setAttribute('d', 'M5 12h14')
  const head = document.createElementNS(SVG_NS, 'path')
  head.setAttribute('d', 'm13 5 7 7-7 7')
  svg.append(shaft, head)
  return svg
}

export interface VeloraTour360Props {
  readonly slug: string
  readonly roomId?: string
}

export const VeloraTour360 = ({ slug, roomId }: VeloraTour360Props) => {
  const navigate = useNavigate()
  const tour = veloraTour360
  const rooms = tour.rooms

  const activeRoom = useMemo<VeloraTourRoom | undefined>(
    () => rooms.find((r) => r.id === roomId) ?? rooms[0],
    [rooms, roomId],
  )

  const containerRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<VeloraPannellumViewer | null>(null)
  const activateRoomRef = useRef<((room: VeloraTourRoom) => void) | null>(null)
  const activeRoomRef = useRef<VeloraTourRoom | undefined>(activeRoom)
  activeRoomRef.current = activeRoom

  const dragOriginRef = useRef<{ x: number; y: number } | null>(null)
  const dragMovedRef = useRef(false)
  const gyroPollRef = useRef<number | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  const [state, setState] = useState<TourState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [gyroSupported, setGyroSupported] = useState(false)
  const [gyroActive, setGyroActive] = useState(false)
  const [interacted, setInteracted] = useState(false)
  const [hintGone, setHintGone] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    setToast(message)
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, 3000)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
      if (gyroPollRef.current !== null) window.clearInterval(gyroPollRef.current)
    }
  }, [])

  const selectRoom = useCallback(
    (targetRoomId: string) => {
      const target = rooms.find((r) => r.id === targetRoomId)
      const current = activeRoomRef.current
      if (!target || !current || target.id === current.id) return
      const nextPath = `/demo/${slug}/velora/360/${target.id}`
      trackClick('room', nextPath)
      navigate(nextPath, { replace: true })
    },
    [rooms, slug, navigate],
  )

  const selectRoomRef = useRef(selectRoom)
  selectRoomRef.current = selectRoom

  // Auto-hide interaction hint after 8s once ready.
  const isReady = state.status === 'ready'
  useEffect(() => {
    if (!isReady) return
    const id = window.setTimeout(() => setHintGone(true), 8000)
    return () => window.clearTimeout(id)
  }, [isReady])

  // Track pointer movement on container so dragging across a hotspot never triggers a room jump.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onPointerDown = (e: PointerEvent) => {
      dragOriginRef.current = { x: e.clientX, y: e.clientY }
      dragMovedRef.current = false
    }
    const onPointerMove = (e: PointerEvent) => {
      const origin = dragOriginRef.current
      if (!origin || dragMovedRef.current) return
      if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > DRAG_SLOP_PX) {
        dragMovedRef.current = true
      }
    }
    const onPointerEnd = () => {
      dragOriginRef.current = null
    }
    el.addEventListener('pointerdown', onPointerDown, true)
    el.addEventListener('pointermove', onPointerMove, true)
    el.addEventListener('pointerup', onPointerEnd, true)
    el.addEventListener('pointercancel', onPointerEnd, true)
    return () => {
      el.removeEventListener('pointerdown', onPointerDown, true)
      el.removeEventListener('pointermove', onPointerMove, true)
      el.removeEventListener('pointerup', onPointerEnd, true)
      el.removeEventListener('pointercancel', onPointerEnd, true)
    }
  }, [])

  // Pannellum viewer + abortable panoCache lifecycle.
  useEffect(() => {
    const container = containerRef.current
    const initialRoom = activeRoomRef.current
    if (!container || !initialRoom) {
      setState({ status: 'error' })
      return
    }

    const probe = probeWebGL()
    if (!probe.supported) {
      setState({ status: 'nowebgl' })
      return
    }

    const pannellum = getPannellum()
    if (!pannellum) {
      setState({ status: 'error' })
      return
    }

    const tier: PanoTier = selectPanoTier(probe.maxTextureSize)
    const isPhone = window.matchMedia(PHONE_QUERY).matches
    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches
    const sceneFadeDuration = reducedMotion ? 0 : 350
    const cache = createPanoCache()

    let disposed = false
    let viewer: VeloraPannellumViewer | null = null
    let attachedCanvas: HTMLCanvasElement | null = null
    let dragging = false
    let everLoaded = false
    let roomSeq = 0
    let activeStartedRoomId: string | null = null
    let pendingSwap: PendingSwap | null = null
    let upgradingTargetSceneId: string | null = null
    let firstLoadTimer: number | null = null
    let resizeObserver: ResizeObserver | null = null

    setState({ status: 'loading' })
    setGyroSupported(false)
    setGyroActive(false)
    setInteracted(false)

    const onContextLost = (event: Event) => {
      event.preventDefault()
      if (!disposed) setState({ status: 'context_lost' })
    }

    const buildHotSpots = (room: VeloraTourRoom): VeloraHotSpotConfig[] => {
      const list: VeloraHotSpotConfig[] = []
      for (const h of room.hotspots) {
        const target = rooms.find((r) => r.id === h.targetRoomId)
        if (!target) continue
        const targetId = target.id
        const targetLabel = target.label
        list.push({
          pitch: h.pitch,
          yaw: h.yaw,
          cssClass: 'vl-hotspot',
          createTooltipFunc: (div) => {
            div.setAttribute('role', 'button')
            div.setAttribute('tabindex', '0')
            div.setAttribute('aria-label', strings.tour.goToRoom(targetLabel))

            const circle = document.createElement('span')
            circle.className = 'vl-hotspot-circle'
            circle.append(createArrowSvg())

            const label = document.createElement('span')
            label.className = 'vl-hotspot-label'
            label.textContent = targetLabel

            div.append(circle, label)
            div.addEventListener('keydown', (e: KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                e.stopPropagation()
                selectRoomRef.current(targetId)
              }
            })
          },
          clickHandlerFunc: () => {
            if (dragMovedRef.current) return
            selectRoomRef.current(targetId)
          },
        })
      }
      return list
    }

    const buildSceneConfig = (
      room: VeloraTourRoom,
      blobUrl: string,
      allowFade: boolean,
    ): VeloraSceneConfig => ({
      type: 'equirectangular',
      panorama: blobUrl,
      yaw: room.yaw,
      pitch: room.pitch,
      northOffset: 0,
      sceneFadeDuration: allowFade ? sceneFadeDuration : 0,
      hotSpots: buildHotSpots(room),
    })

    const loadSceneSafe = (sceneId: string, preserveView: boolean) => {
      if (disposed || !viewer) return
      if (viewer.getScene() === sceneId) {
        pendingSwap = null
        return
      }
      if (!viewer.isLoaded() || (preserveView && dragging)) {
        pendingSwap = { sceneId, preserveView }
        return
      }
      pendingSwap = null
      if (preserveView) {
        viewer.loadScene(sceneId, 'same', 'same', 'same')
      } else {
        viewer.loadScene(sceneId, undefined, undefined, 'same')
      }
    }

    const flushPending = () => {
      if (disposed || !pendingSwap) return
      const next = pendingSwap
      pendingSwap = null
      loadSceneSafe(next.sceneId, next.preserveView)
    }

    const syncGyroState = () => {
      if (!disposed && viewer) setGyroActive(viewer.isOrientationActive())
    }

    const onDragEnd = () => {
      dragging = false
      flushPending()
      syncGyroState()
    }

    const ensureViewerAndLoad = (
      sceneId: string,
      config: VeloraSceneConfig,
      preserveView: boolean,
    ) => {
      if (disposed) return
      if (!viewer) {
        try {
          viewer = pannellum.viewer(container, {
            default: {
              firstScene: sceneId,
              autoLoad: true,
              showControls: false,
              compass: false,
              orientationOnByDefault: false,
              northOffset: 0,
              capturedKeyNumbers: CAPTURED_KEYS,
              keyboardZoom: true,
              mouseZoom: true,
              friction: 0.15,
              sceneFadeDuration,
              hfov: isPhone ? 100 : 90,
              minHfov: 45,
              maxHfov: isPhone ? 115 : 110,
            },
            scenes: { [sceneId]: config },
          })
        } catch {
          setState({ status: 'error' })
          return
        }

        viewerRef.current = viewer
        setGyroSupported(
          typeof window !== 'undefined' &&
            'DeviceOrientationEvent' in window &&
            viewer.isOrientationSupported(),
        )

        const canvas = viewer.getRenderer()?.getCanvas()
        if (canvas) {
          attachedCanvas = canvas
          canvas.addEventListener('webglcontextlost', onContextLost, false)
        }

        resizeObserver = new ResizeObserver(() => {
          if (!disposed) viewer?.resize()
        })
        resizeObserver.observe(container)

        firstLoadTimer = window.setTimeout(() => {
          if (!disposed && !everLoaded) setState({ status: 'error' })
        }, FIRST_LOAD_TIMEOUT_MS)

        viewer.on('load', () => {
          if (disposed || !viewer) return
          everLoaded = true
          if (firstLoadTimer !== null) {
            window.clearTimeout(firstLoadTimer)
            firstLoadTimer = null
          }
          // Leaving a faded scene for a 0-fade preview leaves Pannellum's fade overlay opaque.
          container.querySelectorAll<HTMLElement>('.pnlm-fade-img').forEach((img) => {
            img.style.opacity = '0'
          })
          const activeScene = viewer.getScene()
          const stillUpgrading =
            upgradingTargetSceneId !== null && activeScene !== upgradingTargetSceneId
          if (!stillUpgrading) upgradingTargetSceneId = null
          setState({ status: 'ready', upgrading: stillUpgrading })
          // Defer queued loadScene past Pannellum's renderInit cleanup.
          window.setTimeout(flushPending, 0)
        })

        viewer.on('error', () => {
          if (disposed) return
          const current = activeRoomRef.current
          if (current) {
            cache.forget(roomPreviewUrl(current))
            cache.forget(roomFullUrl(current, tier))
            if (tier === '6k') cache.forget(roomFullUrl(current, '4k'))
          }
          setState({ status: 'error' })
        })

        viewer.on('mousedown', () => {
          dragging = true
          setInteracted(true)
        })
        viewer.on('touchstart', () => {
          dragging = true
          setInteracted(true)
        })
        viewer.on('mouseup', onDragEnd)
        viewer.on('touchend', onDragEnd)
        return
      }

      viewer.addScene(sceneId, config)
      loadSceneSafe(sceneId, preserveView)
    }

    const loadSharpWithFallback = async (room: VeloraTourRoom): Promise<string> => {
      const targetUrl = roomFullUrl(room, tier)
      try {
        return await cache.load(targetUrl)
      } catch (err) {
        if (isAbortError(err) || tier !== '6k') throw err
        // If 6k fails to fetch on desktop, gracefully fall back to 4k once.
        return cache.load(roomFullUrl(room, '4k'))
      }
    }

    const activateRoom = (room: VeloraTourRoom) => {
      if (disposed || activeStartedRoomId === room.id) return
      activeStartedRoomId = room.id
      const seq = ++roomSeq
      pendingSwap = null
      upgradingTargetSceneId = null

      const pUrl = roomPreviewUrl(room)
      const fUrl = roomFullUrl(room, tier)
      const keep = new Set<string>([pUrl, fUrl])
      if (tier === '6k') keep.add(roomFullUrl(room, '4k'))
      cache.abortExcept(keep)

      const fullId = fullSceneId(room.id)
      const cachedFull =
        tier !== 'preview'
          ? (cache.get(fUrl) ?? (tier === '6k' ? cache.get(roomFullUrl(room, '4k')) : undefined))
          : undefined

      if (cachedFull) {
        ensureViewerAndLoad(fullId, buildSceneConfig(room, cachedFull, true), false)
        if (everLoaded) setState({ status: 'ready', upgrading: false })
        return
      }

      const startUpgrade = () => {
        if (disposed || seq !== roomSeq || tier === 'preview') return
        upgradingTargetSceneId = fullId
        if (everLoaded) setState({ status: 'ready', upgrading: true })
        void loadSharpWithFallback(room).then(
          (fullBlob) => {
            if (disposed || seq !== roomSeq) return
            ensureViewerAndLoad(fullId, buildSceneConfig(room, fullBlob, true), true)
          },
          (err: unknown) => {
            if (disposed || seq !== roomSeq || isAbortError(err)) return
            // Keep showing the already-loaded preview if the sharp pano fails.
            upgradingTargetSceneId = null
            if (everLoaded) setState({ status: 'ready', upgrading: false })
          },
        )
      }

      void cache.load(pUrl).then(
        (previewBlob) => {
          if (disposed || seq !== roomSeq) return
          ensureViewerAndLoad(
            previewSceneId(room.id),
            buildSceneConfig(room, previewBlob, false),
            false,
          )
          startUpgrade()
        },
        (err: unknown) => {
          if (disposed || seq !== roomSeq || isAbortError(err)) return
          if (tier === 'preview') {
            setState({ status: 'error' })
            return
          }
          // Preview failed — try loading sharp pano directly before showing error.
          void loadSharpWithFallback(room).then(
            (fullBlob) => {
              if (disposed || seq !== roomSeq) return
              ensureViewerAndLoad(fullId, buildSceneConfig(room, fullBlob, true), false)
            },
            (fullErr: unknown) => {
              if (disposed || seq !== roomSeq || isAbortError(fullErr)) return
              setState({ status: 'error' })
            },
          )
        },
      )
    }

    activateRoomRef.current = activateRoom
    activateRoom(initialRoom)

    return () => {
      disposed = true
      activateRoomRef.current = null
      if (firstLoadTimer !== null) window.clearTimeout(firstLoadTimer)
      if (gyroPollRef.current !== null) {
        window.clearInterval(gyroPollRef.current)
        gyroPollRef.current = null
      }
      resizeObserver?.disconnect()
      if (attachedCanvas) {
        attachedCanvas.removeEventListener('webglcontextlost', onContextLost, false)
      }
      viewerRef.current = null
      if (viewer) {
        try {
          viewer.destroy()
        } catch {
          /* viewer already torn down */
        }
      }
      cache.dispose()
    }
  }, [attempt, rooms])

  // Drive room transitions whenever the URL roomId changes.
  useEffect(() => {
    if (activeRoom) activateRoomRef.current?.(activeRoom)
  }, [activeRoom])

  const handleZoom = useCallback((delta: number) => {
    const viewer = viewerRef.current
    if (!viewer) return
    setInteracted(true)
    viewer.setHfov(viewer.getHfov() + delta, 250)
  }, [])

  const startOrientationWithPoll = useCallback((viewer: VeloraPannellumViewer) => {
    viewer.startOrientation()
    setGyroActive(viewer.isOrientationActive())
    if (gyroPollRef.current !== null) window.clearInterval(gyroPollRef.current)
    let ticks = 0
    gyroPollRef.current = window.setInterval(() => {
      const stillCurrent = viewerRef.current === viewer
      const active = stillCurrent && viewer.isOrientationActive()
      if (stillCurrent) setGyroActive(active)
      if (active || !stillCurrent || ++ticks >= GYRO_POLL_TICKS) {
        if (gyroPollRef.current !== null) {
          window.clearInterval(gyroPollRef.current)
          gyroPollRef.current = null
        }
      }
    }, GYRO_POLL_MS)
  }, [])

  const handleToggleGyro = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    if (gyroPollRef.current !== null) {
      window.clearInterval(gyroPollRef.current)
      gyroPollRef.current = null
    }
    if (viewer.isOrientationActive()) {
      viewer.stopOrientation()
      setGyroActive(false)
      return
    }
    const doe = window.DeviceOrientationEvent as DeviceOrientationPermissionAPI | undefined
    if (typeof doe?.requestPermission === 'function') {
      void doe
        .requestPermission()
        .then((res) => {
          if (res === 'granted' && viewerRef.current === viewer) {
            startOrientationWithPoll(viewer)
          } else {
            setGyroActive(false)
            showToast(strings.tour.gyroDenied)
          }
        })
        .catch(() => {
          setGyroActive(false)
          showToast(strings.tour.gyroDenied)
        })
      return
    }
    startOrientationWithPoll(viewer)
  }, [showToast, startOrientationWithPoll])

  const handleRetry = useCallback(() => {
    setAttempt((n) => n + 1)
  }, [])

  const handleCtaClick = useCallback(() => {
    trackClick('cta')
  }, [])

  const explorerHref = `/demo/${slug}/velora`
  const backState = useMemo(() => ({ selectedUnitId: tour.unitId }), [tour.unitId])
  const showHint = isReady && !interacted && !hintGone

  return (
    <div className="velora-demo velora-tour" dir={strings.dir} lang={strings.locale}>
      {/* Pannellum 360° viewport */}
      <main
        aria-label={strings.tour.residenceTourTitle(tour.unitId)}
        className="vl-tour-stage"
      >
        <div ref={containerRef} className="vl-tour-canvas" />
      </main>

      {/* Top bar: back button + header + illustrative interior note + always-visible disclaimer */}
      <header className="vl-tour-top">
        <Link to={explorerHref} state={backState} className="vl-card vl-pill-btn vl-tour-back">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M19 12H5" />
            <path d="m12 19-7-7 7-7" />
          </svg>
          <span>{strings.tour.backTo3d}</span>
        </Link>

        <div className="vl-card vl-header-card vl-tour-header-card">
          <div className="vl-tour-title-row">
            <h1 className="vl-header-title">{strings.header}</h1>
            <span className="vl-tour-unit-pill">
              {strings.tour.residenceTourTitle(tour.unitId)}
            </span>
          </div>
          <p className="vl-tour-illustrative">{strings.tour.illustrativeLabel}</p>
          <p className="vl-disclaimer">{strings.disclaimer}</p>
        </div>
      </header>

      {/* Minimal viewer controls (zoom +/- and gyro when supported) */}
      {isReady && (
        <div className="vl-tour-controls" role="group" aria-label={strings.tour.residenceTourTitle(tour.unitId)}>
          <button
            type="button"
            className="vl-card vl-icon-btn"
            onClick={() => handleZoom(-12)}
            aria-label={strings.tour.zoomIn}
            title={strings.tour.zoomIn}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M12 5v14" />
              <path d="M5 12h14" />
            </svg>
          </button>
          <button
            type="button"
            className="vl-card vl-icon-btn"
            onClick={() => handleZoom(12)}
            aria-label={strings.tour.zoomOut}
            title={strings.tour.zoomOut}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M5 12h14" />
            </svg>
          </button>
          {gyroSupported && (
            <button
              type="button"
              className={`vl-card vl-icon-btn${gyroActive ? ' is-active' : ''}`}
              onClick={handleToggleGyro}
              aria-pressed={gyroActive}
              aria-label={gyroActive ? strings.tour.gyroOff : strings.tour.gyroOn}
              title={gyroActive ? strings.tour.gyroOff : strings.tour.gyroOn}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <ellipse cx="12" cy="12" rx="9" ry="3.5" />
                <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* Non-blocking enhancement indicator while sharp 4k/6k upgrades over preview */}
      {state.status === 'ready' && state.upgrading && (
        <div className="vl-card vl-tour-upgrading" role="status" aria-live="polite">
          <span className="vl-spinner" aria-hidden="true" />
          <span>{strings.tour.enhancing}</span>
        </div>
      )}

      {/* Subtle transient toast (e.g. iOS gyro permission denied) */}
      {toast && (
        <div role="status" aria-live="polite" className="vl-toast">
          {toast}
        </div>
      )}

      {/* Gentle drag/hotspot hint */}
      {showHint && (
        <div className="vl-card vl-hint vl-tour-hint" aria-hidden="true">
          {strings.tour.hint}
        </div>
      )}

      {/* Bottom dock: room strip (3 chips) + CTA */}
      <div className="vl-tour-bottom">
        {state.status !== 'nowebgl' && (
          <nav aria-label={strings.tour.roomsNavLabel} className="vl-card vl-tour-rooms">
            {rooms.map((room) => {
              const active = activeRoom?.id === room.id
              return (
                <button
                  key={room.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectRoom(room.id)}
                  className={`vl-tour-room-chip${active ? ' is-active' : ''}`}
                >
                  {room.label}
                </button>
              )
            })}
          </nav>
        )}

        <a
          href={strings.ctaHref}
          data-track-skip
          onClick={handleCtaClick}
          className="vl-cta vl-tour-cta"
        >
          {strings.ctaLabel}
        </a>
      </div>

      {/* Loading, WebGL failure, context-lost, or load error overlays */}
      {state.status === 'loading' && (
        <div className="vl-overlay-state vl-tour-overlay" role="status" aria-live="polite">
          <div className="vl-card vl-status-card">
            <span className="vl-spinner" aria-hidden="true" />
            <p className="vl-header-title" style={{ marginTop: '0.65rem' }}>
              {strings.tour.loading}
            </p>
            {activeRoom && (
              <p className="vl-disclaimer" style={{ marginTop: '0.25rem' }}>
                {activeRoom.label}
              </p>
            )}
          </div>
        </div>
      )}

      {state.status === 'nowebgl' && (
        <div className="vl-overlay-state vl-tour-overlay" role="alert">
          <div className="vl-card vl-status-card">
            <p className="vl-header-title">{strings.tour.noWebglTitle}</p>
            <p className="vl-empty-body" style={{ marginTop: '0.45rem' }}>
              {strings.tour.noWebglBody}
            </p>
            <Link to={explorerHref} state={backState} className="vl-primary-btn">
              {strings.tour.backTo3d}
            </Link>
          </div>
        </div>
      )}

      {state.status === 'context_lost' && (
        <div className="vl-overlay-state vl-tour-overlay" role="alert">
          <div className="vl-card vl-status-card">
            <p className="vl-header-title">{strings.tour.contextLostTitle}</p>
            <p className="vl-empty-body" style={{ marginTop: '0.45rem' }}>
              {strings.tour.contextLostBody}
            </p>
            <div className="vl-tour-error-actions">
              <button type="button" onClick={handleRetry} className="vl-primary-btn">
                {strings.tour.retryAction}
              </button>
              <Link to={explorerHref} state={backState} className="vl-secondary-btn">
                {strings.tour.backTo3d}
              </Link>
            </div>
          </div>
        </div>
      )}

      {state.status === 'error' && (
        <div className="vl-overlay-state vl-tour-overlay" role="alert">
          <div className="vl-card vl-status-card">
            <p className="vl-header-title">{strings.tour.errorTitle}</p>
            <p className="vl-empty-body" style={{ marginTop: '0.45rem' }}>
              {strings.tour.errorBody}
            </p>
            <div className="vl-tour-error-actions">
              <button type="button" onClick={handleRetry} className="vl-primary-btn">
                {strings.tour.retryAction}
              </button>
              <Link to={explorerHref} state={backState} className="vl-secondary-btn">
                {strings.tour.backTo3d}
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default VeloraTour360

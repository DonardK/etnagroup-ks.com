import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import 'pannellum/build/pannellum.js'
import 'pannellum/build/pannellum.css'
import type { Tour } from '../../data/tours'
import { tourAsset } from '../../data/tours'
import type { PannellumScene, PannellumViewer } from './panoramaTypes'
import {
  LO_SUFFIX,
  abandon,
  baseRoomId,
  download,
  forget,
  fullUrl,
  isDownloaded,
  loSceneId,
  prefetch,
  previewUrl,
  saveDataOn,
} from './panoramaLoading'

export type ViewerStatus = 'loading' | 'ready' | 'error'

const PITCH = -4
const IDLE_PREFETCH_MS = 1000
const FIRST_LOAD_TIMEOUT_MS = 20000
const FULL_RETRY_MS = 2000
const GYRO_POLL_MS = 250
const GYRO_POLL_TICKS = 32 // ~8 s: iOS shows a permission prompt first
// Pannellum's default captured keys minus Escape (27), so Escape still leaves the tour.
const CAPTURED_KEYS = [16, 17, 37, 38, 39, 40, 61, 65, 68, 83, 87, 107, 109, 173, 187, 189]

interface Options {
  tour: Tour
  /** Room the URL asks for; drives the viewer after it was created. */
  roomId: string
  containerRef: RefObject<HTMLDivElement | null>
  /** Bump to re-create the viewer after an error. */
  attempt: number
}

/**
 * Owns the Pannellum viewer for one tour: creates it once (and again only on retry), keeps the
 * shown scene in step with `roomId`, and upgrades each room from its tiny preview to the sharp
 * pano without moving the camera.
 */
export function usePanoramaViewer({ tour, roomId, containerRef, attempt }: Options) {
  const viewerRef = useRef<PannellumViewer | null>(null)
  const wantedRef = useRef(roomId)
  const syncRef = useRef<() => void>(() => {})
  const gyroPollRef = useRef<number | undefined>(undefined)
  const [status, setStatus] = useState<ViewerStatus>('loading')
  const [fullPending, setFullPending] = useState(false)
  const [interacted, setInteracted] = useState(false)
  const [gyroSupported, setGyroSupported] = useState(false)
  const [gyroActive, setGyroActive] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container || !window.pannellum) return

    let disposed = false
    let dragging = false
    let swapPending = false
    let everLoaded = false
    let idleTimer: number | undefined
    let idleScheduled = false
    let retryTimer: number | undefined
    let fullToken = 0
    let loadingFull: string | undefined

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const landscape = container.clientWidth >= container.clientHeight

    const scenes: Record<string, PannellumScene> = {}
    for (const room of tour.rooms) {
      const base = { type: 'equirectangular', yaw: room.yaw, pitch: PITCH } as const
      // A scene change fades only if the scene being left has a fade, so the preview -> sharp
      // swap (leaving the preview) is instant. See the 'load' handler for the other side.
      scenes[loSceneId(room.id)] = { ...base, panorama: previewUrl(tour, room), sceneFadeDuration: 0 }
      scenes[room.id] = { ...base, panorama: fullUrl(tour, room) }
    }
    const roomById = (id: string) => tour.rooms.find((r) => r.id === id)
    const sceneFor = (id: string) => {
      const room = roomById(id)
      return room && isDownloaded(fullUrl(tour, room)) ? id : loSceneId(id)
    }

    setStatus('loading')
    setInteracted(false)
    setGyroActive(false)

    let viewer: PannellumViewer
    try {
      viewer = window.pannellum.viewer(container, {
        default: {
          firstScene: sceneFor(wantedRef.current),
          autoLoad: true,
          showControls: false,
          compass: false,
          capturedKeyNumbers: CAPTURED_KEYS,
          keyboardZoom: true,
          mouseZoom: true,
          friction: 0.15,
          sceneFadeDuration: reduceMotion ? 0 : 450,
          hfov: landscape ? 100 : 75,
          minHfov: 40,
          maxHfov: landscape ? 120 : 95,
        },
        scenes,
      })
    } catch {
      setStatus('error')
      return
    }
    viewerRef.current = viewer
    setGyroSupported(viewer.isOrientationSupported())

    /** Puts the wanted room on screen (sharp if it is cached, otherwise the preview). */
    const apply = () => {
      if (disposed) return
      const wanted = wantedRef.current
      const target = sceneFor(wanted)
      const current = viewer.getScene()
      if (current === target) return
      // loadScene is ignored while a scene loads; the 'load' handler calls apply() again.
      if (!viewer.isLoaded()) return
      if (baseRoomId(current) === wanted) {
        // Preview -> sharp swap of the same room: keep the view, wait for the drag to end.
        if (dragging) {
          swapPending = true
          return
        }
        viewer.loadScene(target, 'same', 'same', 'same')
      } else {
        // New room: open on its own direction, but keep the user's zoom level.
        viewer.loadScene(target, undefined, undefined, 'same')
      }
    }

    /** Downloads the sharp pano of the wanted room (one retry), then swaps it in. */
    const ensureFull = () => {
      const room = roomById(wantedRef.current)
      if (!room) return
      const url = fullUrl(tour, room)
      const token = ++fullToken
      if (loadingFull && loadingFull !== url) abandon(loadingFull)
      loadingFull = undefined
      if (isDownloaded(url)) {
        setFullPending(false)
        return
      }
      loadingFull = url
      setFullPending(true)
      const attempt = (canRetry: boolean) =>
        download(url).then(
          () => {
            if (disposed || token !== fullToken) return
            loadingFull = undefined
            setFullPending(false)
            apply()
          },
          () => {
            if (disposed || token !== fullToken) return
            if (canRetry) {
              retryTimer = window.setTimeout(() => {
                if (!disposed && token === fullToken) void attempt(false)
              }, FULL_RETRY_MS)
            } else {
              // Keep the preview; entering the room again retries.
              loadingFull = undefined
              setFullPending(false)
            }
          },
        )
      void attempt(true)
    }

    const scheduleIdlePrefetch = () => {
      if (idleScheduled || saveDataOn()) return
      idleScheduled = true
      idleTimer = window.setTimeout(() => {
        for (const room of tour.rooms) prefetch(previewUrl(tour, room))
        new Image().src = tourAsset(tour, tour.plan) // the plan is closed by default on phones
      }, IDLE_PREFETCH_MS)
    }

    const sync = () => {
      if (disposed || !everLoaded) return
      apply()
      ensureFull()
    }
    syncRef.current = sync

    const flushSwap = () => {
      dragging = false
      if (swapPending) {
        swapPending = false
        apply()
      }
    }
    const syncGyro = () => {
      if (!disposed) setGyroActive(viewer.isOrientationActive())
    }

    const firstLoadTimer = window.setTimeout(() => {
      if (!disposed && !everLoaded) setStatus('error')
    }, FIRST_LOAD_TIMEOUT_MS)

    viewer.on('load', () => {
      if (disposed) return
      everLoaded = true
      window.clearTimeout(firstLoadTimer)
      // Leaving a faded scene for a preview (sceneFadeDuration 0) skips Pannellum's own fade-out,
      // so fade the old frame out here; Pannellum removes the element on the next faded load.
      container.querySelectorAll<HTMLElement>('.pnlm-fade-img').forEach((img) => {
        img.style.opacity = '0'
      })
      setStatus('ready')
      // 'load' fires inside Pannellum's renderInit, which clears its panorama image once we return:
      // a loadScene from here would have its freshly created image wiped and never finish.
      window.setTimeout(apply, 0)
      ensureFull()
      if (!viewer.getScene().endsWith(LO_SUFFIX)) scheduleIdlePrefetch()
    })
    viewer.on('error', () => {
      if (disposed) return
      const room = roomById(wantedRef.current)
      if (room) forget(fullUrl(tour, room))
      setStatus('error')
    })
    viewer.on('mousedown', () => {
      dragging = true
      setInteracted(true)
    })
    viewer.on('touchstart', () => {
      dragging = true
      setInteracted(true)
    })
    viewer.on('mouseup', flushSwap)
    viewer.on('touchend', () => {
      flushSwap()
      syncGyro()
    })

    return () => {
      disposed = true
      window.clearTimeout(firstLoadTimer)
      window.clearTimeout(idleTimer)
      window.clearTimeout(retryTimer)
      window.clearInterval(gyroPollRef.current)
      if (loadingFull) abandon(loadingFull)
      syncRef.current = () => {}
      viewerRef.current = null
      try {
        viewer.destroy()
      } catch {
        /* viewer already torn down */
      }
    }
  }, [tour, attempt, containerRef])

  // The URL is the source of truth for the room.
  useEffect(() => {
    wantedRef.current = roomId
    syncRef.current()
  }, [roomId, tour])

  const zoom = useCallback((delta: number) => {
    const viewer = viewerRef.current
    if (viewer) viewer.setHfov(viewer.getHfov() + delta, 250)
  }, [])

  const toggleGyro = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    window.clearInterval(gyroPollRef.current)
    if (viewer.isOrientationActive()) {
      viewer.stopOrientation()
      setGyroActive(false)
      return
    }
    viewer.startOrientation()
    setGyroActive(viewer.isOrientationActive())
    // iOS asks for permission first, so the real state is only known once the prompt is answered.
    let ticks = 0
    gyroPollRef.current = window.setInterval(() => {
      const active = viewerRef.current === viewer && viewer.isOrientationActive()
      if (viewerRef.current === viewer) setGyroActive(active)
      if (active || viewerRef.current !== viewer || ++ticks >= GYRO_POLL_TICKS) window.clearInterval(gyroPollRef.current)
    }, GYRO_POLL_MS)
  }, [])

  return { viewerRef, status, fullPending, interacted, gyroSupported, gyroActive, zoom, toggleGyro }
}

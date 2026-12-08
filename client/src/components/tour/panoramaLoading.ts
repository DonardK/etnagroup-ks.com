import { tourAsset, type Tour, type TourRoom } from '../../data/tours'

/** Suffix of the low-resolution scene Pannellum shows while the sharp pano downloads. */
export const LO_SUFFIX = '~lo'

export const loSceneId = (roomId: string) => `${roomId}${LO_SUFFIX}`
export const baseRoomId = (sceneId: string) =>
  sceneId.endsWith(LO_SUFFIX) ? sceneId.slice(0, -LO_SUFFIX.length) : sceneId

/** URLs already in the HTTP cache this session, so Pannellum can load them instantly. */
const downloaded = new Set<string>()
const inflight = new Map<string, Promise<void>>()
const controllers = new Map<string, AbortController>()
/** URLs somebody explicitly asked to prefetch (hover); those are never aborted. */
const prefetched = new Set<string>()

export const saveDataOn = (): boolean => Boolean(navigator.connection?.saveData)

export const fullUrl = (tour: Tour, room: TourRoom) => tourAsset(tour, room.pano)
export const previewUrl = (tour: Tour, room: TourRoom) => tourAsset(tour, room.preview)

export const isDownloaded = (url: string) => downloaded.has(url)
export const forget = (url: string) => downloaded.delete(url)

/**
 * Fetches a file with the same CORS settings Pannellum uses for its <img>, so the response is
 * served from the HTTP cache when the scene loads. Concurrent calls share one request; a failed
 * request is dropped so a later visit retries.
 */
export function download(url: string): Promise<void> {
  if (downloaded.has(url)) return Promise.resolve()
  let pending = inflight.get(url)
  if (!pending) {
    const controller = new AbortController()
    const request: Promise<void> = fetch(url, { mode: 'cors', credentials: 'omit', signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
        return response.blob()
      })
      .then(() => {
        downloaded.add(url)
      })
      .finally(() => {
        if (inflight.get(url) === request) {
          inflight.delete(url)
          controllers.delete(url)
        }
      })
    pending = request
    inflight.set(url, request)
    controllers.set(url, controller)
  }
  return pending
}

/** Fire-and-forget variant for prefetching. */
export function prefetch(url: string): void {
  if (saveDataOn()) return
  prefetched.add(url)
  download(url).catch(() => {})
}

/** Cancels a running download nobody asked to prefetch (the visitor left the room). */
export function abandon(url: string): void {
  if (prefetched.has(url)) return
  controllers.get(url)?.abort()
  controllers.delete(url)
  inflight.delete(url)
}

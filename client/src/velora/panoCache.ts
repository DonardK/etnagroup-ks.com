// Abortable panorama fetch + object-URL cache and GPU tier detection for the Velora 360° viewer.
// Owns all object URLs for a viewer mount and revokes them cleanly on dispose().

import { explorerAsset } from '../explorer/assetPath'
import type { VeloraTourRoom } from './data'

export type PanoTier = 'preview' | '4k' | '6k'

export interface WebGLProbe {
  readonly supported: boolean
  readonly maxTextureSize: number
}

interface NetworkInfo {
  readonly saveData?: boolean
}

const isSaveDataEnabled = (): boolean => {
  const nav = navigator as Navigator & { connection?: NetworkInfo }
  return Boolean(nav.connection?.saveData)
}

/**
 * Probes WebGL availability and MAX_TEXTURE_SIZE, immediately releasing the temporary context
 * so mobile browsers never lose a WebGL context slot.
 */
export const probeWebGL = (): WebGLProbe => {
  try {
    const canvas = document.createElement('canvas')
    const gl = (canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null
    if (!gl) return { supported: false, maxTextureSize: 0 }
    const raw = gl.getParameter(gl.MAX_TEXTURE_SIZE)
    const maxTextureSize = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return { supported: true, maxTextureSize }
  } catch {
    return { supported: false, maxTextureSize: 0 }
  }
}

/**
 * Chooses the maximum sharp panorama tier for this device.
 * 6k is used ONLY on non-phone desktop displays (width >= 900, non-coarse pointer)
 * whose GPU reports MAX_TEXTURE_SIZE >= 8192 and without Save-Data. Never loads 6k on phones.
 */
export const selectPanoTier = (maxTextureSize: number): PanoTier => {
  const isWide = window.matchMedia('(min-width: 900px)').matches
  const isCoarse = window.matchMedia('(pointer: coarse)').matches
  if (maxTextureSize >= 8192 && isWide && !isCoarse && !isSaveDataEnabled()) {
    return '6k'
  }
  if (maxTextureSize >= 4096) return '4k'
  return 'preview'
}

export const roomPreviewUrl = (room: VeloraTourRoom): string => explorerAsset(room.preview)

export const roomFullUrl = (room: VeloraTourRoom, tier: PanoTier): string => {
  if (tier === '6k') return explorerAsset(room.pano6k)
  if (tier === '4k') return explorerAsset(room.pano4k)
  return explorerAsset(room.preview)
}

export const isAbortError = (err: unknown): boolean =>
  (err instanceof DOMException && err.name === 'AbortError') ||
  (typeof err === 'object' && err !== null && 'name' in err && (err as { name?: unknown }).name === 'AbortError')

export interface PanoCache {
  /** Synchronously returns a cached blob: object URL if already downloaded. */
  get(url: string): string | undefined
  /** Downloads a panorama via CORS fetch and resolves to its cached blob: object URL. */
  load(url: string): Promise<string>
  /** Aborts all in-flight downloads whose URLs are not in `keepUrls`. */
  abortExcept(keepUrls?: ReadonlySet<string>): void
  /** Aborts and revokes a single URL so a subsequent call re-fetches fresh. */
  forget(url: string): void
  /** Aborts every in-flight request and revokes every created object URL. */
  dispose(): void
}

interface InflightEntry {
  readonly controller: AbortController
  readonly promise: Promise<string>
}

export const createPanoCache = (): PanoCache => {
  const entries = new Map<string, string>()
  const inflight = new Map<string, InflightEntry>()
  let disposed = false

  const get = (url: string): string | undefined => (disposed ? undefined : entries.get(url))

  const load = (url: string): Promise<string> => {
    if (disposed) return Promise.reject(new DOMException('Panorama cache disposed', 'AbortError'))

    const cached = entries.get(url)
    if (cached) return Promise.resolve(cached)

    const existing = inflight.get(url)
    if (existing) return existing.promise

    const controller = new AbortController()
    const promise = fetch(url, { mode: 'cors', credentials: 'omit', signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} while loading panorama`)
        return res.blob()
      })
      .then((blob) => {
        if (disposed || controller.signal.aborted) {
          throw new DOMException('Panorama load aborted', 'AbortError')
        }
        const objectUrl = URL.createObjectURL(blob)
        entries.set(url, objectUrl)
        return objectUrl
      })
      .finally(() => {
        const current = inflight.get(url)
        if (current?.controller === controller) {
          inflight.delete(url)
        }
      })

    inflight.set(url, { controller, promise })
    return promise
  }

  const abortExcept = (keepUrls?: ReadonlySet<string>): void => {
    for (const [url, item] of inflight) {
      if (keepUrls?.has(url)) continue
      item.controller.abort()
      inflight.delete(url)
    }
  }

  const forget = (url: string): void => {
    const running = inflight.get(url)
    if (running) {
      running.controller.abort()
      inflight.delete(url)
    }
    const existing = entries.get(url)
    if (existing) {
      URL.revokeObjectURL(existing)
      entries.delete(url)
    }
  }

  const dispose = (): void => {
    if (disposed) return
    disposed = true
    for (const item of inflight.values()) {
      item.controller.abort()
    }
    inflight.clear()
    for (const objectUrl of entries.values()) {
      URL.revokeObjectURL(objectUrl)
    }
    entries.clear()
  }

  return { get, load, abortExcept, forget, dispose }
}

// Shared helpers for anonymous site metrics (see docs/metrics/README.md).
// Used by api/track.ts, api/contact.ts and admin/metrics.ts.
// Privacy: nothing here ever reads or stores an IP address, user-agent string, query string or cookie value.

import toursData from '../../src/data/tours.generated.json'

// --- Minimal D1 typings (the project has no @cloudflare/workers-types) -------------------------

export interface D1Result<T = unknown> {
  results: T[]
}

export interface D1PreparedStatement {
  bind: (...values: unknown[]) => D1PreparedStatement
  run: () => Promise<unknown>
  all: <T = unknown>() => Promise<D1Result<T>>
  first: <T = unknown>() => Promise<T | null>
}

export interface D1Database {
  prepare: (query: string) => D1PreparedStatement
  batch: <T = unknown>(statements: D1PreparedStatement[]) => Promise<D1Result<T>[]>
}

// --- Validation helpers -------------------------------------------------------------------------

export const ID_RE = /^[A-Za-z0-9-]{8,40}$/
export const isValidId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v)

/** pathname only: starts with "/", max 200 chars, no query/hash/whitespace/control characters. */
export const isValidPath = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.startsWith('/') &&
  v.length <= 200 &&
  !/[?#\s\u0000-\u001f]/.test(v)

export const CLICK_KINDS = ['contact', 'phone', 'whatsapp', 'email', 'pdf'] as const
export type ClickKind = (typeof CLICK_KINDS)[number]

const BOT_UA_RE =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|preview|facebookexternalhit|python|curl|wget|httpclient/i

/** True when the request looks like a crawler/tool (or has no user agent). The UA itself is never stored. */
export const isBotUserAgent = (ua: string | null): boolean => !ua || BOT_UA_RE.test(ua)

/** True when the browser carries the staff cookie set after logging in to /admin. */
export const hasStaffCookie = (cookieHeader: string | null): boolean =>
  !!cookieHeader && /(?:^|;\s*)etna_staff=1(?:;|$)/.test(cookieHeader)

/** True when Origin (or Referer if there is no Origin) is present and on the same host as the request. */
export const isSameOrigin = (request: Request): boolean => {
  const source = request.headers.get('Origin') || request.headers.get('Referer')
  if (!source) return false
  try {
    return new URL(source).host === new URL(request.url).host
  } catch {
    return false
  }
}

export const deviceOf = (ua: string | null): 'mobile' | 'desktop' =>
  ua && /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? 'mobile' : 'desktop'

export const countryOf = (request: Request): string | null => {
  const cf = (request as unknown as { cf?: { country?: string } }).cf
  const raw = cf?.country || request.headers.get('CF-IPCountry') || ''
  const code = raw.toUpperCase()
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX' || code === 'T1') return null
  return code
}

export const monthOf = (ts: number): string => new Date(ts).toISOString().slice(0, 7)

// --- Path classification ------------------------------------------------------------------------

export type PageType = 'tour' | 'listing' | 'project' | 'home' | 'explorer' | 'other'

export interface PathInfo {
  pageType: PageType
  project: string | null
  tour: string | null
  room: string | null
}

interface TourRoom {
  id: string
}
interface TourRecord {
  id: string
  pdfPath?: string
  area?: number
  rooms: TourRoom[]
}

const TOURS: TourRecord[] = (toursData as { tours: TourRecord[] }).tours
const TOUR_BY_ID = new Map<string, TourRecord>(TOURS.map((t) => [t.id, t]))

const PROJECTS = ['elsa', 'tiani', 'tara', 'joni']

// Listing pages. The live routes are /elsaresidence-bllokua..e; the hyphenated variants are redirects but accepted too.
const LISTING_RES: Array<[RegExp, string]> = [
  [/^\/elsaresidence-blloku-?[a-e]$/, 'elsa'],
  [/^\/tianiresidence-blloku-[ab]$/, 'tiani'],
  [/^\/tararesidence-apartments$/, 'tara'],
  [/^\/joniresidence-kati-[1-6]$/, 'joni'],
]

export const classifyPath = (rawPath: string): PathInfo => {
  const path = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath
  const lower = path.toLowerCase()

  if (lower === '/') return { pageType: 'home', project: null, tour: null, room: null }

  if (lower === '/360' || lower.startsWith('/360/')) {
    const [, , tourId, roomId] = path.split('/') // ['', '360', tour, room]
    const tour = tourId ? TOUR_BY_ID.get(tourId) : undefined
    if (!tour) return { pageType: 'tour', project: null, tour: null, room: null }
    const room = roomId && tour.rooms.some((r) => r.id === roomId) ? roomId : null
    const project = PROJECTS.includes(tour.id.split('-')[0]) ? tour.id.split('-')[0] : null
    return { pageType: 'tour', project, tour: tour.id, room }
  }

  for (const [re, project] of LISTING_RES) {
    if (re.test(lower)) return { pageType: 'listing', project, tour: null, room: null }
  }

  // 3D explorer: /elsa-3d and /elsa-3d/<unitId>. One visit is one page view; its path is the last unit opened.
  if (lower === '/elsa-3d' || lower.startsWith('/elsa-3d/')) {
    return { pageType: 'explorer', project: 'elsa', tour: null, room: null }
  }

  const proj = /^\/projektet\/([^/]+)$/.exec(lower)
  if (proj) {
    return { pageType: 'project', project: PROJECTS.includes(proj[1]) ? proj[1] : null, tour: null, room: null }
  }

  return { pageType: 'other', project: null, tour: null, room: null }
}

// --- Labels -------------------------------------------------------------------------------------

const ROOM_LABELS: Record<string, string> = {
  living: 'Living room',
  kitchen_dining: 'Kitchen & dining',
  corridor: 'Corridor',
  entry: 'Entrance',
  bathroom: 'Bathroom',
  wc: 'WC',
  bedroom: 'Bedroom',
  bedroom_1: 'Bedroom 1',
  bedroom_2: 'Bedroom 2',
  bedroom_3: 'Bedroom 3',
  terrace: 'Terrace',
}

export const roomLabel = (id: string): string => ROOM_LABELS[id] ?? id

/** e.g. "elsa-a-108-4" -> "Elsa A-108.4 m²" */
export const tourLabel = (id: string): string => {
  const tour = TOUR_BY_ID.get(id)
  if (!tour) return id
  const name = id.split('-')[0]
  const project = name.charAt(0).toUpperCase() + name.slice(1)
  const block = /Blloku ([A-Z])/.exec(tour.pdfPath ?? '')?.[1]
  const prefix = block ? `${project} ${block}` : project
  // area as in the PDF name (what the site and sales team use), e.g. "Elsa-A-114m².pdf" → 114 (the 3D export says 114.52)
  const area = /-([\d.]+)\s*m²?\.pdf$/i.exec(tour.pdfPath ?? '')?.[1] ?? tour.area
  return area !== undefined ? `${prefix}-${area} m²` : prefix
}

export const tourRoomLabel = (tour: string, room: string): string => `${tourLabel(tour)} · ${roomLabel(room)}`

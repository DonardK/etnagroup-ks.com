// Cloudflare Pages Function — anonymous page/engagement tracking.
// Endpoint: POST /api/track (body sent with navigator.sendBeacon, so Content-Type is text/plain).
// One JSON event per request: view | room | time | click. Always answers 204 with an empty body.
// Privacy: no cookies, no IP address, no user-agent string and no query strings are ever stored.
// The random session id (sid) and page-view id (pv) only live in browser memory.
// See docs/metrics/README.md.

import {
  CLICK_KINDS,
  DEMO_CLICK_KINDS,
  DEMO_PROJECT,
  classifyPath,
  countryOf,
  deviceOf,
  hasStaffCookie,
  isBotUserAgent,
  isSameOrigin,
  isValidId,
  isValidPath,
  monthOf,
  verifyDemoPathSlug,
  type D1Database,
} from '../utils/metrics'

interface Env {
  METRICS_DB?: D1Database
}

interface PagesContext {
  request: Request
  env: Env
  waitUntil?: (promise: Promise<unknown>) => void
}

const MAX_BODY_BYTES = 2048
const MAX_ENGAGED_S = 1800
const REF_RE = /^[a-z0-9.-]{1,100}$/i

const noContent = (): Response => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })

export const onRequest = async (context: PagesContext): Promise<Response> => {
  const { request, env } = context

  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'POST', 'cache-control': 'no-store' } })
  }

  const db = env.METRICS_DB
  if (!db) return noContent()

  const ua = request.headers.get('User-Agent')
  if (isBotUserAgent(ua)) return noContent()
  if (hasStaffCookie(request.headers.get('Cookie'))) return noContent()
  if (!isSameOrigin(request)) return noContent()

  const declared = Number(request.headers.get('Content-Length') ?? '0')
  if (declared > MAX_BODY_BYTES) return noContent()

  let event: Record<string, unknown>
  try {
    const text = await request.text()
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return noContent()
    const parsed: unknown = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return noContent()
    event = parsed as Record<string, unknown>
  } catch {
    return noContent()
  }

  const { t, sid, pv } = event
  if (!isValidId(sid) || !isValidId(pv)) return noContent()

  const now = Date.now()
  const month = monthOf(now)

  let write: Promise<unknown> | null = null

  switch (t) {
    case 'view': {
      const path = event.path
      if (!isValidPath(path)) return noContent()
      if (!(await verifyDemoPathSlug(path))) return noContent()
      let ref: string | null = null
      if (event.ref !== undefined && event.ref !== null && event.ref !== '') {
        if (typeof event.ref !== 'string' || !REF_RE.test(event.ref)) return noContent()
        ref = event.ref.toLowerCase()
        if (ref === new URL(request.url).hostname.toLowerCase()) ref = null
      }
      const info = classifyPath(path)
      write = db
        .prepare(
          `INSERT INTO pageviews (id, sid, ts, month, path, page_type, project, tour, room, engaged_s, country, device, ref_host)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET path = excluded.path, page_type = excluded.page_type,
             project = excluded.project, tour = excluded.tour, room = excluded.room
           WHERE pageviews.sid = excluded.sid`,
        )
        .bind(pv, sid, now, month, info.storedPath, info.pageType, info.project, info.tour, info.room, countryOf(request), deviceOf(ua), ref)
        .run()
      break
    }

    case 'room': {
      const path = event.path
      if (!isValidPath(path)) return noContent()
      if (!(await verifyDemoPathSlug(path))) return noContent()
      const info = classifyPath(path)
      if (info.pageType !== 'tour' || !info.tour || !info.room) return noContent()
      write = db
        .prepare(
          `INSERT INTO events (sid, pv, ts, month, type, page_type, kind, tour, room)
           VALUES (?, ?, ?, ?, 'room', 'tour', NULL, ?, ?)`,
        )
        .bind(sid, pv, now, month, info.tour, info.room)
        .run()
      break
    }

    case 'time': {
      const s = event.s
      if (typeof s !== 'number' || !Number.isInteger(s) || s < 0 || s > 86400) return noContent()
      write = db
        .prepare('UPDATE pageviews SET engaged_s = MAX(engaged_s, ?) WHERE id = ? AND sid = ?')
        .bind(Math.min(s, MAX_ENGAGED_S), pv, sid)
        .run()
      break
    }

    case 'click': {
      const kind = event.kind
      const path = event.path
      if (typeof kind !== 'string' || !isValidPath(path)) return noContent()
      if (!(await verifyDemoPathSlug(path))) return noContent()
      const info = classifyPath(path)
      const allowedKinds: readonly string[] = info.project === DEMO_PROJECT ? DEMO_CLICK_KINDS : CLICK_KINDS
      if (!allowedKinds.includes(kind)) return noContent()
      write = db
        .prepare(
          `INSERT INTO events (sid, pv, ts, month, type, page_type, kind, tour, room)
           VALUES (?, ?, ?, ?, 'click', ?, ?, NULL, NULL)`,
        )
        .bind(sid, pv, now, month, info.pageType, kind)
        .run()
      break
    }

    default:
      return noContent()
  }

  // Tracking must never fail or slow the visitor: log and swallow any database error.
  const safe = write.catch((err: unknown) => console.error('track write error:', err))
  if (context.waitUntil) context.waitUntil(safe)
  else await safe

  return noContent()
}

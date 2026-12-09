import { sendSiteEmail } from '../utils/sendEmail'
import { hasStaffCookie, isValidId, monthOf, tourLabel, type D1Database } from '../utils/metrics'

interface Env {
  RESEND_API_KEY?: string
  // Anonymous metrics (optional): adds a "website activity" block to the email and records the enquiry.
  METRICS_DB?: D1Database
  // Local testing only (client/.dev.vars): log the email instead of sending.
  EMAIL_DRY_RUN?: string
}

interface PagesContext {
  request: Request
  env: Env
  waitUntil?: (promise: Promise<unknown>) => void
}

interface ContactBody {
  name?: string
  email?: string
  phone?: string
  project?: string
  message?: string
  sid?: string
}

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })

/** Anonymous visit summary for the email, built from the sid the browser sent. Returns null on any problem. */
const buildActivityBlock = async (db: D1Database, sid: string): Promise<string | null> => {
  const title = '— Website activity in this visit (anonymous, no cookies) —'
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const query = db.batch<Record<string, unknown>>([
      db
        .prepare(
          `SELECT COUNT(*) AS pv, COALESCE(SUM(engaged_s), 0) AS eng, COALESCE(SUM(page_type = 'tour'), 0) AS tv
           FROM pageviews WHERE sid = ?`,
        )
        .bind(sid),
      db
        .prepare(
          `SELECT tour, room FROM pageviews WHERE sid = ? AND page_type = 'tour' AND tour IS NOT NULL
           UNION
           SELECT tour, room FROM events WHERE sid = ? AND type = 'room' AND tour IS NOT NULL`,
        )
        .bind(sid, sid),
    ])
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('metrics lookup timed out')), 1500)
    })
    const [summary, tours] = await Promise.race([query, timeout])
    const row = summary.results[0] as { pv?: number; eng?: number; tv?: number } | undefined
    const pv = Number(row?.pv ?? 0)
    if (!pv) return 'Website activity: not recorded (e.g. ad blocker or a new tab)'

    const rooms = new Map<string, Set<string>>()
    for (const r of tours.results as Array<{ tour: string; room: string | null }>) {
      if (!rooms.has(r.tour)) rooms.set(r.tour, new Set())
      if (r.room) rooms.get(r.tour)!.add(r.room)
    }
    const viewedTour = Number(row?.tv ?? 0) > 0 || rooms.size > 0
    const known = [...rooms.entries()].filter(([id]) => tourLabel(id) !== id)

    const eng = Number(row?.eng ?? 0)
    const minutes = Math.round(eng / 60)
    const lines = [title, `Viewed a 360° tour: ${viewedTour ? 'yes' : 'no'}`]
    if (viewedTour && known.length) {
      const list = known.map(([id, set]) =>
        set.size ? `${tourLabel(id)} (${set.size} ${set.size === 1 ? 'room' : 'rooms'})` : tourLabel(id),
      )
      lines.push(`Apartments in 360°: ${list.join(', ')}`)
    }
    lines.push(`Pages viewed: ${pv} · Time on site: ${eng < 60 ? '<1 min' : `${minutes} min`}`)
    return lines.join('\n')
  } catch (err) {
    console.error('contact activity lookup skipped:', err)
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

const MAX_FIELD = 500
const MAX_MESSAGE = 4000

export const onRequestPost = async (context: PagesContext): Promise<Response> => {
  if (context.request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405)
  }

  let body: ContactBody
  try {
    body = (await context.request.json()) as ContactBody
  } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }

  const name = body.name?.trim().slice(0, MAX_FIELD)
  const email = body.email?.trim().slice(0, MAX_FIELD)
  const phone = body.phone?.trim().slice(0, MAX_FIELD)
  const project = body.project?.trim().slice(0, MAX_FIELD) || 'General'
  const message = body.message?.trim().slice(0, MAX_MESSAGE)

  if (!name || !email || !phone || !message) {
    return json({ error: 'Missing required fields' }, 400)
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'Invalid email' }, 400)
  }

  const text = [
    'New contact form submission — etnagroup-ks.com',
    '',
    `Name: ${name}`,
    `Email: ${email}`,
    `Phone: ${phone}`,
    `Project: ${project}`,
    '',
    'Message:',
    message,
  ].join('\n')

  // Optional anonymous activity summary (never blocks or fails the enquiry).
  const db = context.env.METRICS_DB
  const sid = isValidId(body.sid) ? body.sid : null
  let emailText = text
  if (db && sid) {
    const activity = await buildActivityBlock(db, sid)
    if (activity) emailText = `${text}\n\n${activity}`
  }

  try {
    await sendSiteEmail(context.env, {
      subject: `[Contact] ${name} — ${project}`,
      text: emailText,
      replyTo: { email, name },
    })
    if (db && sid && !hasStaffCookie(context.request.headers.get('Cookie'))) {
      const now = Date.now()
      const record = db
        .prepare(
          `INSERT INTO events (sid, pv, ts, month, type, page_type, kind, tour, room)
           VALUES (?, NULL, ?, ?, 'enquiry', 'other', 'form', NULL, NULL)`,
        )
        .bind(sid, now, monthOf(now))
        .run()
        .catch((err: unknown) => console.error('contact enquiry record error:', err))
      if (context.waitUntil) context.waitUntil(record)
    }
    return json({ ok: true })
  } catch (err) {
    console.error('contact send error:', err)
    return json({ error: 'Failed to send message' }, 503)
  }
}

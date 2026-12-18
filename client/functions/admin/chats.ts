// Cloudflare Pages Function — GET /admin/chats: AI chat logs (etna-chat-logs D1), newest first.
// Protected by functions/admin/_middleware.ts (HTTP Basic Auth). ?before=<updated_at ms> pages back.

import type { D1Database } from '../utils/metrics'

interface Env {
  CHAT_DB?: D1Database
}

interface PagesContext {
  request: Request
  env: Env
}

interface SessionRow {
  id: string
  created_at: number
  updated_at: number
  country: string | null
  user_agent: string | null
}

interface MessageRow {
  session_id: string
  role: 'user' | 'assistant'
  content: string
  created_at: number
}

const PAGE = 30

const esc = (v: unknown): string =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

// Kosovo time, so the times match what staff see on their phones.
const when = (ms: number): string =>
  new Date(ms).toLocaleString('en-GB', { timeZone: 'Europe/Belgrade', dateStyle: 'medium', timeStyle: 'short' })

const device = (ua: string | null): string => {
  if (!ua) return ''
  if (/iPhone|iPad/.test(ua)) return 'iPhone/iPad'
  if (/Android/.test(ua)) return 'Android'
  if (/Windows/.test(ua)) return 'Windows'
  if (/Macintosh/.test(ua)) return 'Mac'
  return 'Other'
}

const CSS = `
body{font:15px/1.5 system-ui,sans-serif;margin:0;background:#F8F2DD;color:#2f3518}
main{max-width:860px;margin:0 auto;padding:24px 16px}
h1{color:#657432;margin:0 0 4px}
nav a{color:#657432;margin-right:16px}
.s{background:#fff;border:1px solid #6574322e;border-radius:14px;padding:14px 16px;margin:16px 0}
.h{font-size:13px;color:#657432b0;margin-bottom:8px}
.m{white-space:pre-wrap;margin:6px 0;padding:8px 12px;border-radius:10px}
.u{background:#657432;color:#F8F2DD;margin-left:15%}
.a{background:#f1ecd8;margin-right:15%}
.e{background:#fde2e2}
.more{display:inline-block;margin:8px 0 24px;color:#657432}
`

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const db = context.env.CHAT_DB
  if (!db) return new Response('CHAT_DB binding missing', { status: 503 })

  const beforeRaw = new URL(context.request.url).searchParams.get('before')
  const before = beforeRaw && /^\d{1,15}$/.test(beforeRaw) ? Number(beforeRaw) : Number.MAX_SAFE_INTEGER

  const [sessionsRes, totalRow] = await Promise.all([
    db
      .prepare(
        `SELECT id, created_at, updated_at, country, user_agent FROM chat_sessions
         WHERE updated_at < ? ORDER BY updated_at DESC LIMIT ?`,
      )
      .bind(before, PAGE)
      .all<SessionRow>(),
    db.prepare('SELECT COUNT(*) AS n FROM chat_sessions').first<{ n: number }>(),
  ])
  const sessions = sessionsRes.results

  const bySession = new Map<string, MessageRow[]>()
  if (sessions.length > 0) {
    const marks = sessions.map(() => '?').join(',')
    const msgs = await db
      .prepare(
        `SELECT session_id, role, content, created_at FROM chat_messages
         WHERE session_id IN (${marks}) ORDER BY created_at, id`,
      )
      .bind(...sessions.map((s) => s.id))
      .all<MessageRow>()
    for (const m of msgs.results) {
      const list = bySession.get(m.session_id)
      if (list) list.push(m)
      else bySession.set(m.session_id, [m])
    }
  }

  const blocks = sessions
    .map((s) => {
      const msgs = bySession.get(s.id) ?? []
      const info = [when(s.created_at), s.country, device(s.user_agent), `${msgs.length} messages`]
        .filter(Boolean)
        .map(esc)
        .join(' · ')
      const body = msgs
        .map((m) => {
          const cls = m.role === 'user' ? 'u' : m.content.startsWith('[error]') ? 'a e' : 'a'
          return `<div class="m ${cls}">${esc(m.content)}</div>`
        })
        .join('')
      return `<section class="s"><div class="h">${info}</div>${body}</section>`
    })
    .join('')

  const total = totalRow?.n ?? 0
  const last = sessions[sessions.length - 1]
  const more =
    sessions.length === PAGE && last ? `<a class="more" href="/admin/chats?before=${last.updated_at}">Older chats →</a>` : ''

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Chat logs — Etna</title><style>${CSS}</style></head>
<body><main><h1>AI chat logs</h1>
<nav><a href="/admin/metrics">Metrics</a><a href="/admin/chats">Newest chats</a></nav>
<p>${esc(total)} ${total === 1 ? 'chat' : 'chats'} in total, newest first. Times are Kosovo time.</p>
${blocks || '<p>No chats yet.</p>'}${more}</main></body></html>`

  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

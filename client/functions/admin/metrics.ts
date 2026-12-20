// Cloudflare Pages Function — GET /admin/metrics (HTML dashboard) and ?format=csv (downloads).
// Protected by functions/admin/_middleware.ts (HTTP Basic Auth). All SQL lives in loadData() below.
// See docs/metrics/README.md for how to read the numbers.

import {
  CLICK_KINDS,
  DEMO_CLICK_KINDS,
  DEMO_PROJECT,
  DEMO_TOUR_ID,
  tourLabel,
  tourRoomLabel,
  type D1Database,
  type DemoClickKind,
} from '../utils/metrics'

interface Env {
  METRICS_DB?: D1Database
}

interface PagesContext {
  request: Request
  env: Env
}

// --- Data ---------------------------------------------------------------------------------------

interface MonthStats {
  month: string
  totalViews: number
  tourViews: number
  tourSharePct: number | null
  sessions: number
  tourSessions: number
  otherSessions: number
  engTourAvg: number | null
  engTourN: number
  engListingAvg: number | null
  engListingN: number
  explorerViews: number
  explorerUnitViews: number
  engExplorerAvg: number | null
  engExplorerN: number
  roomsTotal: number
  avgRooms: number | null
  clicks: Record<string, { after: number; none: number }>
  enqAfter: number
  enqNone: number
  rateTourPct: number | null
  rateOtherPct: number | null
}

interface Ranked {
  label: string
  n: number
}

interface Data {
  months: string[] // months that have data, newest first
  stats: Map<string, MonthStats>
  topTours: Ranked[]
  topRooms: Ranked[]
  topUnits: Ranked[]
  countries: Ranked[]
  devices: Ranked[]
}

type Row = Record<string, string | number | null>

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

const NOT_DEMO_PV = `COALESCE(project, '') <> '${DEMO_PROJECT}'`
const NOT_DEMO_PV_P = `COALESCE(p.project, '') <> '${DEMO_PROJECT}'`
const ETNA_CLICK_SQL = CLICK_KINDS.map((k) => `'${k}'`).join(', ')
const NOT_DEMO_EV = `NOT EXISTS (SELECT 1 FROM pageviews dp WHERE dp.id = e.pv AND dp.project = '${DEMO_PROJECT}') AND COALESCE(e.tour, '') <> '${DEMO_TOUR_ID}'`

// "after a tour" = the same session has a tour page view at or before the event.
const AFTER_TOUR = `EXISTS (SELECT 1 FROM pageviews p WHERE p.sid = e.sid AND p.page_type = 'tour' AND ${NOT_DEMO_PV_P} AND p.ts <= e.ts)`

// Distinct (session, tour, room) triples: rooms seen on tour page loads plus in-tour room changes.
const ROOMS_DISTINCT = `
  SELECT month, sid, tour, room FROM pageviews WHERE ${NOT_DEMO_PV} AND page_type = 'tour' AND tour IS NOT NULL AND room IS NOT NULL
  UNION
  SELECT e.month, e.sid, e.tour, e.room FROM events e WHERE e.type = 'room' AND e.tour IS NOT NULL AND e.room IS NOT NULL AND ${NOT_DEMO_EV}`

const ROOMS_ALL_FOR_MONTH = `
  SELECT tour, room FROM pageviews WHERE month = ?1 AND ${NOT_DEMO_PV} AND page_type = 'tour' AND tour IS NOT NULL AND room IS NOT NULL
  UNION ALL
  SELECT e.tour, e.room FROM events e WHERE e.month = ?1 AND e.type = 'room' AND e.tour IS NOT NULL AND e.room IS NOT NULL AND ${NOT_DEMO_EV}`

const loadData = async (db: D1Database, selectedMonth: string): Promise<Data> => {
  const [monthsR, viewsR, tourSessR, engR, roomsR, evR, topToursR, topRoomsR, countriesR, devicesR, topUnitsR] = await db.batch<Row>([
    db.prepare(
      `SELECT month FROM pageviews WHERE ${NOT_DEMO_PV}
       UNION
       SELECT e.month FROM events e WHERE ${NOT_DEMO_EV} AND (e.type <> 'click' OR e.kind IN (${ETNA_CLICK_SQL}))
       ORDER BY month DESC`,
    ),
    db.prepare(
      `SELECT month, COUNT(*) AS total, COALESCE(SUM(page_type = 'tour'), 0) AS tour,
         COALESCE(SUM(page_type = 'explorer'), 0) AS explorer,
         COALESCE(SUM(page_type = 'explorer' AND path <> '/elsa-3d'), 0) AS explorer_unit,
         COUNT(DISTINCT sid) AS sessions
       FROM pageviews WHERE ${NOT_DEMO_PV} GROUP BY month`,
    ),
    db.prepare(`SELECT month, COUNT(DISTINCT sid) AS n FROM pageviews WHERE ${NOT_DEMO_PV} AND page_type = 'tour' GROUP BY month`),
    db.prepare(
      `SELECT month, page_type, AVG(engaged_s) AS avg_s, COUNT(*) AS n FROM pageviews
       WHERE ${NOT_DEMO_PV} AND engaged_s > 0 AND page_type IN ('tour', 'listing', 'explorer') GROUP BY month, page_type`,
    ),
    db.prepare(`SELECT month, COUNT(*) AS n FROM (${ROOMS_DISTINCT}) GROUP BY month`),
    db.prepare(
      `SELECT e.month AS month, e.type AS type, COALESCE(e.kind, '') AS kind, ${AFTER_TOUR} AS aft, COUNT(*) AS n
       FROM events e WHERE e.type IN ('click', 'enquiry') AND ${NOT_DEMO_EV} AND (e.type <> 'click' OR e.kind IN (${ETNA_CLICK_SQL}))
       GROUP BY e.month, e.type, kind, aft`,
    ),
    db
      .prepare(
        `SELECT tour AS k, COUNT(*) AS n FROM pageviews WHERE month = ?1 AND ${NOT_DEMO_PV} AND page_type = 'tour' AND tour IS NOT NULL
         GROUP BY tour ORDER BY n DESC, tour LIMIT 10`,
      )
      .bind(selectedMonth),
    db
      .prepare(`SELECT tour, room, COUNT(*) AS n FROM (${ROOMS_ALL_FOR_MONTH}) GROUP BY tour, room ORDER BY n DESC, tour, room LIMIT 10`)
      .bind(selectedMonth),
    db
      .prepare(
        `SELECT country AS k, COUNT(DISTINCT sid) AS n FROM pageviews WHERE month = ?1 AND ${NOT_DEMO_PV}
         GROUP BY country ORDER BY n DESC, country IS NULL, country LIMIT 10`,
      )
      .bind(selectedMonth),
    db
      .prepare(
        `SELECT device AS k, COUNT(DISTINCT sid) AS n FROM pageviews WHERE month = ?1 AND ${NOT_DEMO_PV}
         GROUP BY device ORDER BY n DESC, device`,
      )
      .bind(selectedMonth),
    // explorer page views keep the path of the last unit opened (/elsa-3d/<unitId>)
    db
      .prepare(
        `SELECT path AS k, COUNT(*) AS n FROM pageviews WHERE month = ?1 AND ${NOT_DEMO_PV} AND page_type = 'explorer' AND path <> '/elsa-3d'
         GROUP BY path ORDER BY n DESC, path LIMIT 10`,
      )
      .bind(selectedMonth),
  ])

  const months = monthsR.results.map((r) => String(r.month))
  const by = (rows: Row[]) => new Map(rows.map((r) => [String(r.month), r]))
  const views = by(viewsR.results)
  const tourSess = by(tourSessR.results)
  const rooms = by(roomsR.results)

  const stats = new Map<string, MonthStats>()
  for (const month of months) {
    const v = views.get(month)
    const totalViews = Number(v?.total ?? 0)
    const tourViews = Number(v?.tour ?? 0)
    const sessions = Number(v?.sessions ?? 0)
    const tourSessions = Number(tourSess.get(month)?.n ?? 0)
    const otherSessions = Math.max(sessions - tourSessions, 0)
    const roomsTotal = Number(rooms.get(month)?.n ?? 0)

    const eng = (type: string) => engR.results.find((r) => r.month === month && r.page_type === type)
    const clicks: MonthStats['clicks'] = {}
    for (const kind of CLICK_KINDS) clicks[kind] = { after: 0, none: 0 }
    let enqAfter = 0
    let enqNone = 0
    for (const r of evR.results) {
      if (r.month !== month) continue
      const slot = Number(r.aft) ? 'after' : 'none'
      if (r.type === 'enquiry') {
        if (slot === 'after') enqAfter += Number(r.n)
        else enqNone += Number(r.n)
      } else if (clicks[String(r.kind)]) {
        clicks[String(r.kind)][slot] += Number(r.n)
      }
    }

    stats.set(month, {
      month,
      totalViews,
      tourViews,
      tourSharePct: totalViews ? (tourViews / totalViews) * 100 : null,
      sessions,
      tourSessions,
      otherSessions,
      engTourAvg: eng('tour') ? Number(eng('tour')!.avg_s) : null,
      engTourN: Number(eng('tour')?.n ?? 0),
      engListingAvg: eng('listing') ? Number(eng('listing')!.avg_s) : null,
      engListingN: Number(eng('listing')?.n ?? 0),
      explorerViews: Number(v?.explorer ?? 0),
      explorerUnitViews: Number(v?.explorer_unit ?? 0),
      engExplorerAvg: eng('explorer') ? Number(eng('explorer')!.avg_s) : null,
      engExplorerN: Number(eng('explorer')?.n ?? 0),
      roomsTotal,
      avgRooms: tourSessions ? roomsTotal / tourSessions : null,
      clicks,
      enqAfter,
      enqNone,
      rateTourPct: tourSessions ? (enqAfter / tourSessions) * 100 : null,
      rateOtherPct: otherSessions ? (enqNone / otherSessions) * 100 : null,
    })
  }

  return {
    months,
    stats,
    topTours: topToursR.results.map((r) => ({ label: tourLabel(String(r.k)), n: Number(r.n) })),
    topRooms: topRoomsR.results.map((r) => ({ label: tourRoomLabel(String(r.tour), String(r.room)), n: Number(r.n) })),
    topUnits: topUnitsR.results.map((r) => ({ label: String(r.k).replace(/^\/elsa-3d\//i, ''), n: Number(r.n) })),
    countries: countriesR.results.map((r) => ({ label: r.k ? String(r.k) : 'Unknown', n: Number(r.n) })),
    devices: devicesR.results.map((r) => ({ label: r.k ? String(r.k) : 'Unknown', n: Number(r.n) })),
  }
}

const emptyStats = (month: string): MonthStats => {
  const clicks: MonthStats['clicks'] = {}
  for (const kind of CLICK_KINDS) clicks[kind] = { after: 0, none: 0 }
  return {
    month, totalViews: 0, tourViews: 0, tourSharePct: null, sessions: 0, tourSessions: 0, otherSessions: 0,
    engTourAvg: null, engTourN: 0, engListingAvg: null, engListingN: 0,
    explorerViews: 0, explorerUnitViews: 0, engExplorerAvg: null, engExplorerN: 0, roomsTotal: 0, avgRooms: null,
    clicks, enqAfter: 0, enqNone: 0, rateTourPct: null, rateOtherPct: null,
  }
}

// --- Formatting ---------------------------------------------------------------------------------

const esc = (v: unknown): string =>
  String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const pct = (v: number | null): string => (v === null ? '–' : `${v.toFixed(1)}%`)
const num = (v: number | null, digits = 2): string => (v === null ? '–' : v.toFixed(digits))
const mmss = (s: number | null): string => {
  if (s === null) return '–'
  const t = Math.round(s)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

const csvCell = (v: string | number | null): string => {
  if (v === null) return ''
  const s = String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const csvLine = (cells: Array<string | number | null>): string => cells.map(csvCell).join(',')

const round = (v: number | null, digits: number): number | null => (v === null ? null : Number(v.toFixed(digits)))

// --- CSV ----------------------------------------------------------------------------------------

const csvResponse = (body: string, filename: string): Response =>
  new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
    },
  })

const monthlyCsv = (data: Data): string => {
  const header = [
    'month', 'total_views', 'tour_views', 'tour_share_pct', 'sessions', 'tour_sessions',
    'avg_engaged_tour_s', 'avg_engaged_listing_s', 'avg_rooms_per_tour_session',
    'explorer_views', 'explorer_views_with_unit', 'avg_engaged_explorer_s',
    ...CLICK_KINDS.flatMap((k) => [`${k}_clicks_after_tour`, `${k}_clicks_no_tour`]),
    'enquiries_after_tour', 'enquiries_no_tour', 'enquiry_rate_tour_sessions_pct', 'enquiry_rate_other_sessions_pct',
  ]
  const lines = [csvLine(header)]
  for (const month of [...data.months].sort()) {
    const s = data.stats.get(month)!
    lines.push(
      csvLine([
        s.month, s.totalViews, s.tourViews, round(s.tourSharePct, 1), s.sessions, s.tourSessions,
        round(s.engTourAvg, 0), round(s.engListingAvg, 0), round(s.avgRooms, 2),
        s.explorerViews, s.explorerUnitViews, round(s.engExplorerAvg, 0),
        ...CLICK_KINDS.flatMap((k) => [s.clicks[k].after, s.clicks[k].none]),
        s.enqAfter, s.enqNone, round(s.rateTourPct, 1), round(s.rateOtherPct, 1),
      ]),
    )
  }
  return lines.join('\r\n') + '\r\n'
}

const topCsv = (data: Data, month: string): string => {
  const lines = [csvLine(['month', 'list', 'rank', 'label', 'views'])]
  data.topTours.forEach((r, i) => lines.push(csvLine([month, 'apartment', i + 1, r.label, r.n])))
  data.topRooms.forEach((r, i) => lines.push(csvLine([month, 'room', i + 1, r.label, r.n])))
  data.topUnits.forEach((r, i) => lines.push(csvLine([month, 'explorer_unit', i + 1, r.label, r.n])))
  return lines.join('\r\n') + '\r\n'
}

// --- HTML ---------------------------------------------------------------------------------------

const CSS = `
*{box-sizing:border-box}body{margin:0;background:#f5f1e8;color:#2b2b24;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:980px;margin:0 auto;padding:16px}
h1{font-size:1.5rem;margin:.2em 0;color:#4a5524}h2{font-size:1.1rem;margin:1.6em 0 .5em;color:#4a5524;border-bottom:2px solid #657432;padding-bottom:.2em}
.muted{color:#6b6b5e;font-size:.9rem}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:.6em 0}
.chips a{padding:.3em .8em;border-radius:999px;border:1px solid #657432;color:#657432;text-decoration:none;background:#fff}
.chips a.on{background:#657432;color:#fff}
.btn{display:inline-block;padding:.5em 1em;border-radius:8px;background:#657432;color:#fff;text-decoration:none;margin:.2em .4em .2em 0}
.btn.alt{background:#fff;color:#657432;border:1px solid #657432}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.card{background:#fff;border-radius:10px;padding:12px;border:1px solid #e3dccb}
.card b{display:block;font-size:1.5rem;color:#2b2b24}.card span{font-size:.85rem;color:#6b6b5e}
.key{background:#fff;border:2px solid #657432;border-radius:12px;padding:14px;margin:.6em 0}
.key .row{display:flex;flex-wrap:wrap;gap:20px}.key b{font-size:1.8rem;color:#657432;display:block}
.warn{background:#fff7d6;border:1px solid #e0c96a;border-radius:8px;padding:8px 12px;margin:.6em 0;font-size:.9rem}
.wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;background:#fff;border-radius:8px;overflow:hidden}
th,td{padding:6px 10px;text-align:left;border-bottom:1px solid #eee8d8;white-space:nowrap}th{background:#ece6d3;font-weight:600}
td.n,th.n{text-align:right}
`

const table = (heads: string[], rows: string[][], numericFrom = 1): string =>
  `<div class="wrap"><table><thead><tr>${heads
    .map((h, i) => `<th class="${i >= numericFrom ? 'n' : ''}">${esc(h)}</th>`)
    .join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c, i) => `<td class="${i >= numericFrom ? 'n' : ''}">${esc(c)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`

const rankedTable = (label: string, rows: Ranked[]): string =>
  rows.length ? table([label, 'Count'], rows.map((r) => [r.label, String(r.n)])) : '<p class="muted">No data for this month.</p>'

const renderHtml = (data: Data, month: string, hasMonthData: boolean): string => {
  const s = data.stats.get(month) ?? emptyStats(month)
  const small = s.tourSessions < 30 || s.otherSessions < 30
  const monthsForPicker = data.months.includes(month) ? data.months : [month, ...data.months]

  const clickRows = CLICK_KINDS.map((k) => [
    k,
    String(s.clicks[k].after),
    String(s.clicks[k].none),
    String(s.clicks[k].after + s.clicks[k].none),
  ])
  const sumAfter = CLICK_KINDS.reduce((a, k) => a + s.clicks[k].after, 0)
  const sumNone = CLICK_KINDS.reduce((a, k) => a + s.clicks[k].none, 0)
  clickRows.push(['Total', String(sumAfter), String(sumNone), String(sumAfter + sumNone)])

  const allRows = [...data.months].map((m) => {
    const x = data.stats.get(m)!
    return [
      m, String(x.totalViews), String(x.tourViews), pct(x.tourSharePct), String(x.sessions), String(x.tourSessions),
      mmss(x.engTourAvg), mmss(x.engListingAvg), mmss(x.engExplorerAvg), String(x.explorerViews), num(x.avgRooms),
      String(x.enqAfter), String(x.enqNone), pct(x.rateTourPct), pct(x.rateOtherPct),
    ]
  })

  const deviceTotal = data.devices.reduce((a, d) => a + d.n, 0)
  const devices = data.devices.map((d) => ({ label: d.label, n: d.n, p: deviceTotal ? (d.n / deviceTotal) * 100 : 0 }))

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Etna metrics ${esc(month)}</title><style>${CSS}</style></head>
<body><main>
<h1>Etna Group — website metrics</h1>
<p class="muted">Anonymous: no cookies for visitors, no IP addresses, no personal data. Months are UTC. Ad blockers hide some visitors, so treat numbers as minimums.</p>

<div class="chips">${monthsForPicker
    .map((m) => `<a href="/admin/metrics?month=${esc(m)}" class="${m === month ? 'on' : ''}">${esc(m)}</a>`)
    .join('')}<a href="#all">All months</a></div>
<p><a class="btn" href="/admin/metrics?format=csv">Download CSV (all months)</a>
<a class="btn alt" href="/admin/metrics?format=csv&amp;table=top&amp;month=${esc(month)}">CSV: top apartments &amp; rooms (${esc(month)})</a>
<a class="btn alt" href="/admin/chats">AI chat logs</a>
<a class="btn alt" href="/admin/metrics?project=${esc(DEMO_PROJECT)}">Velora demo</a></p>

<h2>${esc(month)}${hasMonthData ? '' : ' — no data yet'}</h2>
<div class="cards">
<div class="card"><b>${s.totalViews}</b><span>page views</span></div>
<div class="card"><b>${s.tourViews}</b><span>360° tour views</span></div>
<div class="card"><b>${pct(s.tourSharePct)}</b><span>tour share of views</span></div>
<div class="card"><b>${s.sessions}</b><span>sessions (visits)</span></div>
<div class="card"><b>${s.tourSessions}</b><span>sessions that viewed a tour</span></div>
<div class="card"><b>${num(s.avgRooms)}</b><span>avg rooms per tour session</span></div>
<div class="card"><b>${s.explorerViews}</b><span>3D explorer visits (/elsa-3d)</span></div>
<div class="card"><b>${s.explorerUnitViews}</b><span>explorer visits that opened a unit</span></div>
</div>

<h2>Enquiry rate per session</h2>
<div class="key"><div class="row">
<div><b>${pct(s.rateTourPct)}</b>sessions that viewed a tour<br><span class="muted">${s.enqAfter} ${s.enqAfter === 1 ? 'enquiry' : 'enquiries'} ÷ ${s.tourSessions} sessions</span></div>
<div><b>${pct(s.rateOtherPct)}</b>sessions without a tour<br><span class="muted">${s.enqNone} ${s.enqNone === 1 ? 'enquiry' : 'enquiries'} ÷ ${s.otherSessions} sessions</span></div>
</div></div>
${small ? '<div class="warn">Small numbers: fewer than 30 sessions in at least one group, so this ratio is only indicative.</div>' : ''}
<p class="muted">An enquiry counts as "after a tour" when the same visit (browser tab) viewed a 360° tour before sending the form.</p>

<h2>Time on page</h2>
${table(
    ['Page type', 'Avg engaged time', 'Views averaged'],
    [
      ['Tour pages', mmss(s.engTourAvg), String(s.engTourN)],
      ['Listing pages', mmss(s.engListingAvg), String(s.engListingN)],
      ['3D explorer', mmss(s.engExplorerAvg), String(s.engExplorerN)],
    ],
  )}
<p class="muted">Engaged time = seconds the tab was visible, capped at 30 minutes. Only views with a time above 0 are averaged.</p>

<h2>Contact clicks and enquiries</h2>
${table(['Click', 'After viewing a tour', 'No tour', 'Total'], clickRows)}
<p></p>
${table(
    ['Enquiry form', 'After viewing a tour', 'No tour', 'Total'],
    [['Enquiries sent', String(s.enqAfter), String(s.enqNone), String(s.enqAfter + s.enqNone)]],
  )}

<h2>Top apartments (tour views)</h2>
${rankedTable('Apartment', data.topTours)}
<h2>Top rooms (room views)</h2>
${rankedTable('Room', data.topRooms)}

<h2>Top 3D explorer units</h2>
${rankedTable('Unit (last one opened per visit)', data.topUnits)}

<h2>Visitors</h2>
<div class="wrap" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
<div>${data.countries.length ? table(['Country (sessions)', 'Sessions'], data.countries.map((c) => [c.label, String(c.n)])) : '<p class="muted">No data.</p>'}</div>
<div>${devices.length ? table(['Device (sessions)', 'Sessions', 'Share'], devices.map((d) => [d.label, String(d.n), pct(d.p)])) : '<p class="muted">No data.</p>'}</div>
</div>

<h2 id="all">All months</h2>
${allRows.length
    ? table(
        ['Month', 'Views', 'Tour views', 'Tour share', 'Sessions', 'Tour sessions', 'Eng. tour', 'Eng. listing', 'Eng. explorer', 'Explorer visits', 'Rooms / tour session', 'Enq. after tour', 'Enq. no tour', 'Rate tour sessions', 'Rate other sessions'],
        allRows,
      )
    : '<p class="muted">No data yet.</p>'}
<p class="muted">Sorted newest first.</p>
</main></body></html>`
}

// --- Velora demo metrics (?project=velora-demo) -------------------------------------------------

interface DemoVisit {
  sid: string
  firstTs: number
  country: string
  device: string
  durationS: number
  units: number
  filters: number
  tour360: number
  cta: number
  locked: number
  rooms: number
}

interface DemoData {
  visits: DemoVisit[]
  totalVisits: number
  totalPageviews: number
  totalDurationS: number
  avgDurationS: number | null
  tourVisits: number
  totals: Record<DemoClickKind, { count: number; visits: number }>
}

const fmtZone = (ms: number, timeZone: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms))

const emptyDemoTotals = (): Record<DemoClickKind, { count: number; visits: number }> => {
  const out = {} as Record<DemoClickKind, { count: number; visits: number }>
  for (const kind of DEMO_CLICK_KINDS) out[kind] = { count: 0, visits: 0 }
  return out
}

const loadDemoData = async (db: D1Database): Promise<DemoData> => {
  // Separate pageviews and events queries avoid join fan-out inflating SUM(engaged_s).
  const [sessionsR, evBySidR, totalsR, totalsEvR] = await db.batch<Row>([
    db
      .prepare(
        `SELECT sid, MIN(ts) AS first_ts, MAX(country) AS country, MAX(device) AS device,
           COALESCE(SUM(engaged_s), 0) AS duration_s,
           COALESCE(SUM(page_type = 'tour'), 0) AS tour_pvs
         FROM pageviews WHERE project = ?1
         GROUP BY sid ORDER BY first_ts DESC LIMIT 200`,
      )
      .bind(DEMO_PROJECT),
    db
      .prepare(
        `SELECT p.sid AS sid, e.kind AS kind, COUNT(*) AS n
         FROM events e JOIN pageviews p ON p.id = e.pv
         WHERE p.project = ?1 AND e.type = 'click'
         GROUP BY p.sid, e.kind`,
      )
      .bind(DEMO_PROJECT),
    db
      .prepare(
        `SELECT COUNT(DISTINCT sid) AS visits, COUNT(*) AS pageviews,
           COALESCE(SUM(engaged_s), 0) AS total_s,
           COUNT(DISTINCT CASE WHEN page_type = 'tour' THEN sid END) AS tour_visits
         FROM pageviews WHERE project = ?1`,
      )
      .bind(DEMO_PROJECT),
    db
      .prepare(
        `SELECT e.kind AS kind, COUNT(*) AS n, COUNT(DISTINCT p.sid) AS visits
         FROM events e JOIN pageviews p ON p.id = e.pv
         WHERE p.project = ?1 AND e.type = 'click'
         GROUP BY e.kind`,
      )
      .bind(DEMO_PROJECT),
  ])

  const countsBySid = new Map<string, Record<string, number>>()
  for (const r of evBySidR.results) {
    const sid = String(r.sid)
    let bucket = countsBySid.get(sid)
    if (!bucket) {
      bucket = {}
      countsBySid.set(sid, bucket)
    }
    bucket[String(r.kind)] = Number(r.n ?? 0)
  }

  const visits: DemoVisit[] = sessionsR.results.map((r) => {
    const sid = String(r.sid)
    const c = countsBySid.get(sid) ?? {}
    const tourPvs = Number(r.tour_pvs ?? 0)
    return {
      sid,
      firstTs: Number(r.first_ts ?? 0),
      country: r.country ? String(r.country) : 'Unknown',
      device: r.device ? String(r.device) : 'Unknown',
      durationS: Number(r.duration_s ?? 0),
      units: c.unit ?? 0,
      filters: c.filter ?? 0,
      tour360: Math.max(c.tour360 ?? 0, tourPvs),
      cta: c.cta ?? 0,
      locked: c.locked ?? 0,
      rooms: c.room ?? 0,
    }
  })

  const totals = emptyDemoTotals()
  for (const r of totalsEvR.results) {
    const kind = String(r.kind) as DemoClickKind
    if ((DEMO_CLICK_KINDS as readonly string[]).includes(kind)) {
      totals[kind] = { count: Number(r.n ?? 0), visits: Number(r.visits ?? 0) }
    }
  }

  const summary = totalsR.results[0]
  const totalVisits = Number(summary?.visits ?? 0)
  const totalPageviews = Number(summary?.pageviews ?? 0)
  const totalDurationS = Number(summary?.total_s ?? 0)
  const tourVisits = Number(summary?.tour_visits ?? 0)

  return {
    visits,
    totalVisits,
    totalPageviews,
    totalDurationS,
    avgDurationS: totalVisits ? totalDurationS / totalVisits : null,
    tourVisits,
    totals,
  }
}

const demoCsv = (data: DemoData): string => {
  const header = [
    'belgrade_time', 'dubai_time', 'country', 'device', 'duration_s',
    'units_tapped', 'filters', 'tour360_opened', 'cta_clicked', 'locked_taps', 'room_switches',
  ]
  const lines = [csvLine(header)]
  for (const v of data.visits) {
    lines.push(
      csvLine([
        fmtZone(v.firstTs, 'Europe/Belgrade'),
        fmtZone(v.firstTs, 'Asia/Dubai'),
        v.country,
        v.device,
        v.durationS,
        v.units,
        v.filters,
        v.tour360,
        v.cta,
        v.locked,
        v.rooms,
      ]),
    )
  }
  return lines.join('\r\n') + '\r\n'
}

const renderDemoHtml = (data: DemoData): string => {
  const tourOpenedTotal = Math.max(data.totals.tour360.count, data.tourVisits)
  const visitRows = data.visits.map((v) => [
    fmtZone(v.firstTs, 'Europe/Belgrade'),
    fmtZone(v.firstTs, 'Asia/Dubai'),
    v.country,
    v.device,
    mmss(v.durationS),
    String(v.units),
    String(v.filters),
    String(v.tour360),
    String(v.cta),
  ])

  const breakdownRows = DEMO_CLICK_KINDS.map((k) => [
    k,
    String(data.totals[k].count),
    String(data.totals[k].visits),
  ])

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Velora demo metrics</title><style>${CSS}</style></head>
<body><main>
<h1>Velora Residence — private demo metrics</h1>
<p class="muted">Excluded from Etna Group totals. Grouped per browser visit (session id). Times shown in Europe/Belgrade and Asia/Dubai.</p>
<p><a class="btn alt" href="/admin/metrics">← Etna metrics</a>
<a class="btn" href="/admin/metrics?project=${esc(DEMO_PROJECT)}&amp;format=csv">Download CSV</a></p>

<h2>Totals</h2>
<div class="cards">
<div class="card"><b>${data.totalVisits}</b><span>visits (sessions)</span></div>
<div class="card"><b>${mmss(data.avgDurationS)}</b><span>avg duration</span></div>
<div class="card"><b>${data.totals.unit.count}</b><span>units tapped (${data.totals.unit.visits} visits)</span></div>
<div class="card"><b>${data.totals.filter.count}</b><span>filters used (${data.totals.filter.visits} visits)</span></div>
<div class="card"><b>${tourOpenedTotal}</b><span>360° opened (${Math.max(data.totals.tour360.visits, data.tourVisits)} visits)</span></div>
<div class="card"><b>${data.totals.cta.count}</b><span>CTA clicked (${data.totals.cta.visits} visits)</span></div>
</div>

<h2>Visits (newest first)</h2>
${visitRows.length
    ? table(
        ['Belgrade time', 'Dubai time', 'Country', 'Device', 'Duration', 'Units tapped', 'Filters', '360° opened', 'CTA clicked'],
        visitRows,
        4,
      )
    : '<p class="muted">No visits recorded yet.</p>'}
${data.totalVisits > 200 ? '<p class="muted">Showing the 200 most recent visits; totals above cover all visits.</p>' : ''}

<h2>All demo events</h2>
${table(['Event kind', 'Total events', 'Visits with event'], breakdownRows)}
</main></body></html>`
}

// --- Handler ------------------------------------------------------------------------------------

export const onRequestGet = async (context: PagesContext): Promise<Response> => {
  const db = context.env.METRICS_DB
  if (!db) return new Response('METRICS_DB binding is not configured', { status: 503 })

  const url = new URL(context.request.url)
  const format = url.searchParams.get('format')
  const date = new Date().toISOString().slice(0, 10)

  if (url.searchParams.get('project') === DEMO_PROJECT) {
    let demo: DemoData
    try {
      demo = await loadDemoData(db)
    } catch (err) {
      console.error('admin demo metrics query error:', err)
      return new Response('Could not read metrics (has the METRICS_DB migration been applied?)', { status: 500 })
    }
    if (format === 'csv') {
      return csvResponse(demoCsv(demo), `velora-demo-metrics-${date}.csv`)
    }
    return new Response(renderDemoHtml(demo), {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    })
  }

  const requested = url.searchParams.get('month') ?? ''
  const month = MONTH_RE.test(requested) ? requested : new Date().toISOString().slice(0, 7)

  let data: Data
  try {
    data = await loadData(db, month)
  } catch (err) {
    console.error('admin metrics query error:', err)
    return new Response('Could not read metrics (has the METRICS_DB migration been applied?)', { status: 500 })
  }

  if (format === 'csv') {
    if (url.searchParams.get('table') === 'top') {
      return csvResponse(topCsv(data, month), `etna-metrics-top-${month}.csv`)
    }
    return csvResponse(monthlyCsv(data), `etna-metrics-${date}.csv`)
  }

  return new Response(renderHtml(data, month, data.months.includes(month)), {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  })
}

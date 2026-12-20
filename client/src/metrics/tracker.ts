// Lazy tracker chunk: anonymous page views, engaged time and key clicks via sendBeacon.
// Plain DOM code; never touches cookies or storage; never throws.
const send = (e: object) => {
  try {
    navigator.sendBeacon('/api/track', JSON.stringify(e))
  } catch {
    /* ignore */
  }
}

export const init = (sid: string, uid: () => string) => {
  let pv = ''
  let path = ''
  let tour = ''
  let room = ''
  let acc = 0 // visible ms accumulated for the current page view
  let t0 = 0 // start of the current visible stretch (0 = hidden)
  let sent = 0
  let ref: string | undefined
  try {
    const u = new URL(document.referrer)
    if (u.host !== location.host) ref = u.hostname
  } catch {
    /* no referrer */
  }

  const flush = () => {
    const s = Math.min(Math.floor((acc + (t0 ? Date.now() - t0 : 0)) / 1000), 1800)
    if (pv && s > sent) send({ t: 'time', sid, pv, s: (sent = s) })
  }
  const isExplorer = (p: string) => p === '/elsa-3d' || p.startsWith('/elsa-3d/')
  const parse = (p: string) => {
    const m = /^\/360\/([^/]+)(?:\/([^/]+))?/.exec(p)
    if (m) {
      tour = m[1]
      room = m[2] ?? ''
      return
    }
    const dm = /^\/demo\/[^/]+\/velora\/360(?:\/([^/]+))?\/?$/i.exec(p)
    if (dm) {
      tour = 'velora-603'
      room = dm[1] ?? ''
      return
    }
    tour = ''
    room = ''
  }
  const view = () => send({ t: 'view', sid, pv, path, ref })

  const tick = () => {
    if (t0) acc += Date.now() - t0
    t0 = document.visibilityState === 'visible' ? Date.now() : 0
    if (!t0) flush()
  }
  document.addEventListener('visibilitychange', tick)
  addEventListener('pagehide', flush)
  t0 = document.visibilityState === 'visible' ? Date.now() : 0
  setInterval(() => t0 && flush(), 15000)

  document.addEventListener(
    'click',
    (e) => {
      const anchor = (e.target as Element).closest?.('a')
      if (!anchor || anchor.hasAttribute('data-track-skip')) return
      const h = anchor.getAttribute('href')
      if (!h) return
      const l = h.toLowerCase()
      let u: URL | undefined
      try {
        u = new URL(h, location.href)
      } catch {
        /* ignore */
      }
      const kind = l.startsWith('tel:')
        ? 'phone'
        : l.startsWith('mailto:')
          ? 'email'
          : /wa\.me|whatsapp/.test(l)
            ? 'whatsapp'
            : /\.pdf([?#]|$)/.test(l)
              ? 'pdf'
              : u && u.origin === location.origin && u.pathname === '/kontakt'
                ? 'contact'
                : ''
      if (kind && pv) send({ t: 'click', sid, pv, kind, path: location.pathname })
    },
    true,
  )

  const route = (p: string, replace: boolean) => {
    if (p === path) return
    const prev = tour
    const prevPath = path
    const prevRoom = room
    parse(p)
    if (pv && tour && tour === prev) {
      // same tour: room change, not a new page view
      path = p
      if (room && room !== prevRoom) send({ t: 'room', sid, pv, path })
      else room = prevRoom
    } else if (pv && isExplorer(prevPath) && isExplorer(p)) {
      // picking a unit in the 3D explorer: same page view, the stored path becomes the last unit opened
      path = p
      view()
    } else if (replace && pv) {
      // redirect: same page view, new path
      path = p
      view()
    } else {
      // new page view; end the previous one
      flush()
      const first = !pv
      if (!first) ref = undefined
      pv = uid()
      path = p
      acc = sent = 0
      // the first view began at navigation start, before this lazy chunk loaded
      t0 = document.visibilityState === 'visible' ? (first ? performance.timeOrigin : Date.now()) : 0
      view()
    }
  }

  const click = (kind: string, clickPath?: string) => {
    if (kind && pv) send({ t: 'click', sid, pv, kind, path: clickPath ?? location.pathname })
  }

  return { route, click }
}

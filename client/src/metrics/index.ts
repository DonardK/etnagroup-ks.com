// Privacy-friendly measurement stub (main bundle). The real tracker is a lazy chunk loaded
// after window load + idle. No cookies, no storage: the session id lives in this variable only.

type QueuedEvent =
  | { readonly type: 'route'; readonly path: string; readonly replace: boolean }
  | { readonly type: 'click'; readonly kind: string; readonly path: string }

interface TrackerHandle {
  route: (path: string, replace: boolean) => void
  click: (kind: string, path?: string) => void
}

const MAX_QUEUE = 100
const uid = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)
const sid = uid()
const queue: QueuedEvent[] = []
let tracker: TrackerHandle | undefined

const enqueue = (item: QueuedEvent) => {
  if (queue.length < MAX_QUEUE) queue.push(item)
}

export const getSessionId = () => sid

export const trackRoute = (path: string, replace: boolean): void => {
  if (tracker) tracker.route(path, replace)
  else enqueue({ type: 'route', path, replace })
}

export const trackClick = (kind: string, path?: string): void => {
  const resolvedPath = path ?? window.location.pathname
  if (tracker) tracker.click(kind, resolvedPath)
  else enqueue({ type: 'click', kind, path: resolvedPath })
}

export const startMetrics = () => {
  if (import.meta.env.DEV || navigator.webdriver) return
  const run = () =>
    import('./tracker')
      .then((m) => {
        tracker = m.init(sid, uid)
        for (const item of queue.splice(0)) {
          if (item.type === 'route') tracker.route(item.path, item.replace)
          else tracker.click(item.kind, item.path)
        }
      })
      .catch(() => {})
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 1500))
  if (document.readyState === 'complete') idle()
  else addEventListener('load', idle)
}

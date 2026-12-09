// Privacy-friendly measurement stub (main bundle). The real tracker is a lazy chunk loaded
// after window load + idle. No cookies, no storage: the session id lives in this variable only.
type Route = (path: string, replace: boolean) => void

const uid = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)
const sid = uid()
const queue: [string, boolean][] = []
let route: Route | undefined

export const getSessionId = () => sid

export const trackRoute: Route = (path, replace) => {
  if (route) route(path, replace)
  else queue.push([path, replace])
}

export const startMetrics = () => {
  if (import.meta.env.DEV || navigator.webdriver) return
  const run = () =>
    import('./tracker')
      .then((m) => {
        route = m.init(sid, uid)
        queue.splice(0).forEach(([p, r]) => route!(p, r))
      })
      .catch(() => {})
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 1500))
  if (document.readyState === 'complete') idle()
  else addEventListener('load', idle)
}

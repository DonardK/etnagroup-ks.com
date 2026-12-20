import { Suspense, lazy, useEffect, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { isSlugAllowedClient } from '../velora/slugGate'

const VeloraExplorer = lazy(() =>
  import('../velora/VeloraExplorer').then((m) => ({ default: m.VeloraExplorer })),
)
const VeloraTour360 = lazy(() =>
  import('../velora/VeloraTour360').then((m) => ({ default: m.VeloraTour360 })),
)

type GateState =
  | Readonly<{ status: 'checking' }>
  | Readonly<{ status: 'allowed' }>
  | Readonly<{ status: 'denied' }>

type SubRoute =
  | Readonly<{ kind: 'explorer' }>
  | Readonly<{ kind: 'tour'; roomId?: string }>
  | Readonly<{ kind: 'not_found' }>

const ROOM_ID_RE = /^[a-z0-9_-]{1,32}$/i

const parseSubRoute = (splat: string | undefined): SubRoute => {
  const clean = (splat ?? '').replace(/^\/+|\/+$/g, '')
  if (clean === '') return { kind: 'explorer' }
  const parts = clean.split('/')
  if (parts[0] === '360' && parts.length === 1) return { kind: 'tour' }
  if (parts[0] === '360' && parts.length === 2 && ROOM_ID_RE.test(parts[1])) {
    return { kind: 'tour', roomId: parts[1] }
  }
  return { kind: 'not_found' }
}

const NotFoundView = () => (
  <main className="min-h-screen flex items-center justify-center bg-[#f6f3ee] text-[#1f1c18] px-6">
    <div className="text-center">
      <p className="text-sm uppercase tracking-widest text-[#766c5e]">404</p>
      <h1 className="mt-2 text-2xl font-medium">Page not found</h1>
    </div>
  </main>
)

const PreviewSurfaceFallback = () => (
  <div className="fixed inset-0 bg-[#f6f2eb]" aria-busy="true" aria-label="Loading preview" />
)

const readSelectedUnitState = (state: unknown): string | undefined => {
  if (!state || typeof state !== 'object' || !('selectedUnitId' in state)) return undefined
  const id = (state as { selectedUnitId?: unknown }).selectedUnitId
  return typeof id === 'string' && id.length > 0 ? id : undefined
}

const PrivatePreviewPage = () => {
  const { slug, '*': splat } = useParams<{ slug?: string; '*': string }>()
  const location = useLocation()
  const [gate, setGate] = useState<GateState>(() =>
    import.meta.env.DEV ? { status: 'allowed' } : { status: 'checking' },
  )

  useEffect(() => {
    const prevLang = document.documentElement.lang
    document.documentElement.lang = 'en'
    return () => {
      document.documentElement.lang = prevLang
    }
  }, [])

  useEffect(() => {
    if (import.meta.env.DEV) {
      setGate({ status: 'allowed' })
      return
    }
    let cancelled = false
    setGate({ status: 'checking' })
    void isSlugAllowedClient(slug).then((ok) => {
      if (!cancelled) setGate({ status: ok ? 'allowed' : 'denied' })
    })
    return () => {
      cancelled = true
    }
  }, [slug])

  const subRoute = parseSubRoute(splat)

  useEffect(() => {
    if (gate.status === 'allowed' && subRoute.kind === 'tour') {
      document.title = 'Velora Residence – 360° interactive demo'
    } else if (gate.status === 'allowed' && subRoute.kind === 'explorer') {
      document.title = 'Velora Residence – interactive demo'
    } else if (gate.status === 'denied' || subRoute.kind === 'not_found') {
      document.title = 'Page not found'
    }
  }, [gate.status, subRoute.kind])

  if (gate.status === 'checking') {
    return <PreviewSurfaceFallback />
  }

  if (gate.status === 'denied' || subRoute.kind === 'not_found') {
    return <NotFoundView />
  }

  if (subRoute.kind === 'tour') {
    return (
      <Suspense fallback={<PreviewSurfaceFallback />}>
        <VeloraTour360 slug={slug ?? ''} roomId={subRoute.roomId} />
      </Suspense>
    )
  }

  const initialUnitId = readSelectedUnitState(location.state)

  return (
    <Suspense fallback={<PreviewSurfaceFallback />}>
      <VeloraExplorer slug={slug ?? ''} initialUnitId={initialUnitId} />
    </Suspense>
  )
}

export default PrivatePreviewPage

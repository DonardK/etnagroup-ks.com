// Cloudflare Pages Function — gates /demo/* by constant-time SHA-256 slug verification.
// Valid paths: /demo/:slug/velora, /demo/:slug/velora/360, /demo/:slug/velora/360/:roomId.
// Anything else returns a real HTTP 404. On match, serves the SPA index.html rewritten with
// Velora-only noindex metadata and strict no-referrer / no-store headers.
// The slug itself must never appear in this repository; only its SHA-256 digest is stored.

interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>
}

interface Env {
  ASSETS: Fetcher
}

interface PagesContext {
  request: Request
  env: Env
}

interface ElementLike {
  getAttribute(name: string): string | null
  setAttribute(name: string, value: string): ElementLike
  setInnerContent(content: string): ElementLike
  remove(): ElementLike
}

interface HTMLRewriterLike {
  on(selector: string, handlers: { element?: (el: ElementLike) => void }): HTMLRewriterLike
  transform(response: Response): Response
}

declare const HTMLRewriter: new () => HTMLRewriterLike

const VELORA_SLUG_SHA256 = '22917cc55ce7e6439bbb07dc162227608f390d16776d2f84e9f9258b9f6d66bb'
const MAX_SLUG_LEN = 128
const ROOM_ID_RE = /^[a-z0-9_-]{1,32}$/i

const BASE_HEADERS: Readonly<Record<string, string>> = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
}

const hexToBytes = (hex: string): Uint8Array => {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

const EXPECTED_DIGEST = hexToBytes(VELORA_SLUG_SHA256)

const verifySlug = async (slug: string): Promise<boolean> => {
  if (!slug || slug.length > MAX_SLUG_LEN) return false
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(slug)))
  if (digest.length !== EXPECTED_DIGEST.length) return false
  let diff = 0
  for (let i = 0; i < digest.length; i++) diff |= digest[i] ^ EXPECTED_DIGEST[i]
  return diff === 0
}

const extractValidSlug = (pathname: string): string | null => {
  const clean = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  const parts = clean.split('/').filter(Boolean)
  if (parts[0] !== 'demo' || parts[2] !== 'velora') return null
  if (parts.length === 3) return parts[1]
  if (parts.length === 4 && parts[3] === '360') return parts[1]
  if (parts.length === 5 && parts[3] === '360' && ROOM_ID_RE.test(parts[4])) return parts[1]
  return null
}

const notFound = (): Response =>
  new Response('Not Found', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_HEADERS },
  })

export const onRequest = async (context: PagesContext): Promise<Response> => {
  const { request, env } = context

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, {
      status: 405,
      headers: { Allow: 'GET, HEAD', ...BASE_HEADERS },
    })
  }

  const url = new URL(request.url)
  const slug = extractValidSlug(url.pathname)
  if (!slug || !(await verifySlug(slug))) {
    return notFound()
  }

  const indexRes = await env.ASSETS.fetch(new URL('/', request.url))
  if (!indexRes.ok) {
    return new Response('Preview unavailable', {
      status: 502,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_HEADERS },
    })
  }

  const headers = new Headers(indexRes.headers)
  headers.delete('content-length')
  headers.delete('etag')
  headers.set('Content-Type', 'text/html; charset=utf-8')
  for (const [k, v] of Object.entries(BASE_HEADERS)) headers.set(k, v)

  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers })
  }

  const rewritten = new HTMLRewriter()
    .on('html', {
      element(el) {
        el.setAttribute('lang', 'en')
      },
    })
    .on('title', {
      element(el) {
        el.setInnerContent('Velora Residence – interactive demo')
      },
    })
    .on('link', {
      element(el) {
        if ((el.getAttribute('rel') ?? '').toLowerCase() === 'canonical') {
          el.remove()
        }
      },
    })
    .on('meta', {
      element(el) {
        const name = (el.getAttribute('name') ?? '').toLowerCase()
        const prop = (el.getAttribute('property') ?? '').toLowerCase()
        if (name === 'robots') {
          el.setAttribute('content', 'noindex, nofollow, noarchive')
          return
        }
        if (
          prop.startsWith('og:') ||
          name.startsWith('twitter:') ||
          name.startsWith('geo.') ||
          name === 'description' ||
          name === 'keywords' ||
          name === 'author'
        ) {
          el.remove()
        }
      },
    })
    .transform(indexRes)

  return new Response(rewritten.body, { status: 200, headers })
}

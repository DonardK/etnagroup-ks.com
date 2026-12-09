// Cloudflare Pages middleware — protects every /admin/* request with HTTP Basic Auth.
// Username is ignored; the password must equal the ADMIN_PASSWORD secret.
// Fails closed: if ADMIN_PASSWORD is not set, the admin area answers 503.
// On success it also sets the etna_staff cookie so staff browsing is not counted by /api/track
// (this cookie is only ever set in browsers where someone logged in here — never for visitors).

interface Env {
  ADMIN_PASSWORD?: string
}

interface PagesContext {
  request: Request
  env: Env
  next: () => Promise<Response>
}

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
}

const withHeaders = (res: Response, extra: Record<string, string> = {}): Response => {
  const out = new Response(res.body, res)
  for (const [k, v] of Object.entries({ ...SECURITY_HEADERS, ...extra })) out.headers.set(k, v)
  return out
}

const sha256 = async (bytes: Uint8Array): Promise<Uint8Array> =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))

/** Constant-time comparison: compare SHA-256 digests (always 32 bytes) with an XOR loop. */
const safeEqual = async (a: Uint8Array, b: Uint8Array): Promise<boolean> => {
  const [da, db] = await Promise.all([sha256(a), sha256(b)])
  let diff = 0
  for (let i = 0; i < da.length; i++) diff |= da[i] ^ db[i]
  return diff === 0
}

const passwordFromHeader = (header: string | null): Uint8Array | null => {
  if (!header || !/^Basic\s+/i.test(header)) return null
  try {
    const binary = atob(header.replace(/^Basic\s+/i, '').trim())
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    const colon = bytes.indexOf(58) // ':' — the username may be anything; the password is the rest
    return colon === -1 ? null : bytes.slice(colon + 1)
  } catch {
    return null
  }
}

export const onRequest = async (context: PagesContext): Promise<Response> => {
  const expected = context.env.ADMIN_PASSWORD
  if (!expected) {
    return withHeaders(new Response('Admin not configured', { status: 503 }))
  }

  const given = passwordFromHeader(context.request.headers.get('Authorization'))
  const ok = given !== null && (await safeEqual(given, new TextEncoder().encode(expected)))
  if (!ok) {
    return withHeaders(new Response('Authentication required', { status: 401 }), {
      'WWW-Authenticate': 'Basic realm="Etna metrics", charset="UTF-8"',
    })
  }

  const res = await context.next()
  return withHeaders(res, {
    'Set-Cookie': 'etna_staff=1; Path=/; Max-Age=31536000; Secure; SameSite=Lax; HttpOnly',
  })
}

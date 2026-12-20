// Constant-time SHA-256 slug verification for the private demo route.
// The slug itself must never appear in this repository; only its SHA-256 digest is stored.

export const VELORA_SLUG_SHA256 = '22917cc55ce7e6439bbb07dc162227608f390d16776d2f84e9f9258b9f6d66bb'

const MAX_SLUG_LEN = 128

const hexToBytes = (hex: string): Uint8Array => {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

const EXPECTED_DIGEST = hexToBytes(VELORA_SLUG_SHA256)

const timingSafeEqual = (a: Uint8Array, b: Uint8Array): boolean => {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

/** Verifies a candidate slug against the expected SHA-256 digest in constant time. */
export const verifyDemoSlug = async (slug: string | undefined): Promise<boolean> => {
  if (typeof slug !== 'string' || slug.length === 0 || slug.length > MAX_SLUG_LEN) return false
  if (typeof crypto === 'undefined' || !crypto.subtle) return false
  try {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(slug)))
    return timingSafeEqual(digest, EXPECTED_DIGEST)
  } catch {
    return false
  }
}

/**
 * Client-side slug check mirroring functions/demo/[[path]].ts for static hosts (e.g. GitHub Pages).
 * Skipped only in local Vite dev mode so developers can inspect the demo at any slug.
 */
export const isSlugAllowedClient = async (slug: string | undefined): Promise<boolean> => {
  if (import.meta.env.DEV) return true
  return verifyDemoSlug(slug)
}

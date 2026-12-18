// Lightweight, decoupled signal so any component (e.g. the Navbar) can open the
// floating ChatWidget without prop drilling or shared React state.
export const OPEN_CHAT_EVENT = 'etna:open-chat'

const SESSION_STORAGE_KEY = 'etna-chat-session'

/** RFC 4122 v4 id; falls back to getRandomValues where randomUUID is missing (older iOS Safari). */
const newUuid = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

let memoryId: string | null = null

/** Stable per-tab session id sent to /api/chat for server-side logging. Works when storage is blocked. */
export const getChatSessionId = (): string => {
  try {
    let id = sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!id) {
      id = memoryId ?? newUuid()
      sessionStorage.setItem(SESSION_STORAGE_KEY, id)
    }
    return id
  } catch {
    // Private mode or in-app browsers can throw on storage access: keep one id for this page load.
    memoryId ??= newUuid()
    return memoryId
  }
}

export const openChat = (): void => {
  window.dispatchEvent(new Event(OPEN_CHAT_EVENT))
}

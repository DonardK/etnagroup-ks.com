import { useEffect, useState } from 'react'

export const useMedia = (query: string): boolean => {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setMatches(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  return matches
}

/** Phones and short landscape touch screens get bottom sheets instead of side panels. */
export const COMPACT_QUERY = '(max-width: 767px), (pointer: coarse) and (max-height: 520px)'
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

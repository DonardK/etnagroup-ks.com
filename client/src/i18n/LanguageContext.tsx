import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { translations, type Locale, type TranslationTree } from './translations'

const STORAGE_KEY = 'etna-locale'

const HTML_LANG: Record<Locale, string> = {
  sq: 'sq',
  en: 'en',
  de: 'de',
}

interface LanguageContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: TranslationTree
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

const isLocale = (value: string | null): value is Locale =>
  value === 'en' || value === 'sq' || value === 'de'

const readInitialLocale = (): Locale => {
  const fromLink = new URLSearchParams(window.location.search).get('lang')
  try {
    // Kept for this tab only: a reload after ?lang drops out of the address stays in that language,
    // and a shared link never replaces the language a returning visitor chose.
    if (isLocale(fromLink)) sessionStorage.setItem(STORAGE_KEY, fromLink)
    const stored = sessionStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY)
    if (isLocale(stored)) return stored
  } catch {
    /* private browsing */
  }
  return isLocale(fromLink) ? fromLink : 'sq'
}

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [locale, setLocaleState] = useState<Locale>(readInitialLocale)

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
      sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[locale]
  }, [locale])

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: translations[locale],
    }),
    [locale, setLocale],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export const useLanguage = (): LanguageContextValue => {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider')
  return ctx
}

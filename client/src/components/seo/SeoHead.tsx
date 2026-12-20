import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { getProjectById } from '../../data/projects'
import { getTour } from '../../data/tours'
import { useLanguage } from '../../i18n/LanguageContext'
import type { Locale } from '../../i18n/translations'

const SITE_URL = 'https://etnagroup-ks.com'

const OG_LOCALE: Record<Locale, string> = {
  sq: 'sq_AL',
  en: 'en_US',
  de: 'de_DE',
}

const ORG_DESCRIPTION: Record<Locale, string> = {
  sq: 'Komplekse rezidenciale premium në Kosovë — Elsa, Tiani, Tara dhe Joni Residence.',
  en: 'Premium residential complexes in Kosovo — Elsa, Tiani, Tara and Joni Residence.',
  de: 'Erstklassige Wohnanlagen im Kosovo — Elsa, Tiani, Tara und Joni Residence.',
}

const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = content
}

const upsertLink = (rel: string, href: string) => {
  let el = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    document.head.appendChild(el)
  }
  el.href = href
}

const removeSelectors = (selectors: readonly string[]) => {
  for (const sel of selectors) {
    document.querySelectorAll(sel).forEach((el) => el.remove())
  }
}

export const SeoHead = () => {
  const { pathname } = useLocation()
  const { locale, t } = useLanguage()

  useEffect(() => {
    // Private demo routes: noindex/noarchive, never leak slug into canonical/og:url or show Etna OG tags.
    // The brand title is set by PrivatePreviewPage only after slug verification succeeds.
    if (pathname === '/demo' || pathname.startsWith('/demo/')) {
      // keep the brand title PrivatePreviewPage sets after slug verification across in-demo route changes
      if (!document.title.startsWith('Velora')) document.title = 'Private preview'
      upsertMeta('name', 'robots', 'noindex, nofollow, noarchive')
      removeSelectors([
        'link[rel="canonical"]',
        'meta[property^="og:"]',
        'meta[name^="twitter:"]',
        'meta[name^="geo."]',
        'meta[name="description"]',
        'meta[name="keywords"]',
        'meta[name="author"]',
      ])
      return
    }

    let title: string = t.seo.defaultTitle
    let description: string = t.seo.defaultDescription
    let robots = 'index, follow, max-image-preview:large'

    if (pathname === '/') {
      title = t.seo.homeTitle
      description = t.seo.homeDescription
    } else if (pathname === '/per-ne') {
      title = t.seo.aboutTitle
      description = t.seo.aboutDescription
    } else if (pathname === '/kontakt') {
      title = t.seo.contactTitle
      description = t.seo.contactDescription
    } else if (pathname === '/privacy') {
      title = t.seo.privacyTitle
      description = t.seo.privacyDescription
    } else if (pathname.startsWith('/projektet/')) {
      const id = pathname.split('/')[2]
      const project = id ? getProjectById(id) : undefined
      if (project) {
        title = t.seo.projectTitle(project.name)
        const city = project.location.split(',')[0]
        description = t.seo.projectDescription(project.name, city)
      }
    } else if (pathname === '/360' || pathname.startsWith('/360/')) {
      // /360/<tourId>/<roomId> is valid; anything else renders the tour not-found page.
      const [, tourId, ...rest] = pathname.split('/').filter(Boolean)
      const tour = getTour(tourId)
      if (tour && rest.length <= 1) {
        const label = `${tour.apartment.project} ${tour.name}`
        title = `${t.tour.title(label)} — Etna Group`
        description = t.tour.seoDescription(label)
      }
      // Tours open only from the 3D explorer, so they stay out of search results.
      robots = 'noindex'
    }

    // Tour rooms share one canonical URL: /360/<tourId> without the room segment.
    const canonicalPath = pathname.startsWith('/360/') ? pathname.split('/').slice(0, 3).join('/') : pathname
    const url = `${SITE_URL}${canonicalPath === '/' ? '' : canonicalPath}`

    document.title = title
    upsertMeta('name', 'description', description)
    upsertMeta('name', 'robots', robots)
    upsertMeta('property', 'og:type', 'website')
    upsertMeta('property', 'og:site_name', t.seo.siteName)
    upsertMeta('property', 'og:title', title)
    upsertMeta('property', 'og:description', description)
    upsertMeta('property', 'og:url', url)
    upsertMeta('property', 'og:locale', OG_LOCALE[locale])
    upsertMeta(
      'property',
      'og:image',
      'https://media.etnagroup-ks.com/brand/Logo.png',
    )
    upsertMeta('name', 'twitter:card', 'summary_large_image')
    upsertMeta('name', 'twitter:title', title)
    upsertMeta('name', 'twitter:description', description)
    upsertLink('canonical', url)
  }, [pathname, locale, t])

  return null
}

/** JSON-LD for homepage — mount once on HomePage. */
export const HomeStructuredData = () => {
  const { locale, t } = useLanguage()

  useEffect(() => {
    const scriptId = 'etna-jsonld-org'
    let script = document.getElementById(scriptId) as HTMLScriptElement | null
    if (!script) {
      script = document.createElement('script')
      script.id = scriptId
      script.type = 'application/ld+json'
      document.head.appendChild(script)
    }

    const data = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${SITE_URL}/#organization`,
          name: 'Etna Group',
          url: SITE_URL,
          logo: 'https://media.etnagroup-ks.com/brand/Logo.png',
          description: ORG_DESCRIPTION[locale],
          telephone: '+38346383838',
          email: 'info@etnagroup-ks.com',
          address: {
            '@type': 'PostalAddress',
            addressLocality: t.cities.prishtina,
            addressCountry: 'XK',
          },
          sameAs: [
            'https://www.facebook.com/etnagroupks/',
            'https://www.instagram.com/etna.shpk',
            'https://www.tiktok.com/@etnagroup',
          ],
        },
        {
          '@type': 'WebSite',
          '@id': `${SITE_URL}/#website`,
          url: SITE_URL,
          name: 'Etna Group',
          publisher: { '@id': `${SITE_URL}/#organization` },
          inLanguage: ['sq', 'en', 'de'],
          potentialAction: {
            '@type': 'SearchAction',
            target: `${SITE_URL}/#gjej-banesen`,
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@type': 'RealEstateAgent',
          '@id': `${SITE_URL}/#agent`,
          name: 'Etna Group',
          url: SITE_URL,
          telephone: '+38346383838',
          areaServed: [t.cities.prishtina, t.cities.prizren, t.cities.malisheva],
        },
      ],
    }

    script.textContent = JSON.stringify(data)
    return () => {
      script?.remove()
    }
  }, [locale, t])

  return null
}

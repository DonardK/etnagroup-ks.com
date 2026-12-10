// Explorer UI strings. They live here, not in i18n/translations.ts, so they load only with the lazy
// /elsa-3d route chunk instead of the main bundle. Language switching works as before (see useExplorerLanguage).
import { useMemo } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import type { Locale, TranslationTree } from '../i18n/translations'

export type ExplorerStrings = {
  name: string
  seoTitle: string
  seoDescription: string
  placeholderBadge: string
  placeholderTitle: string
  loadingTitle: string
  loadingProgress: (pct: number) => string
  failedTitle: string
  noWebgl: string
  loadFailed: string
  retry: string
  backToProject: string
  breadcrumb: string
  resetView: string
  compass: string
  north: string
  dayMode: string
  nightMode: string
  loadingNight: string
  loadingInterior: string
  hintMouse: string
  hintTouch: string
  markersHint: string
  openRoom: (room: string) => string
  filters: {
    title: string
    show: string
    hide: string
    bedrooms: string
    area: string
    floor: string
    block: string
    areaMin: string
    areaMax: string
    floorMin: string
    floorMax: string
    reset: string
    count: (n: number, total: number) => string
    none: string
    results: string
    resultsHint: string
  }
  bedrooms: (n: number) => string
  groundFloor: string
  basement: (n: number) => string
  unitLabel: string
  areaLabel: string
  layoutLabel: string
  blockLabel: string
  floorLabel: string
  actions: {
    open360: string
    soon360: string
    planPdf: string
    contact: string
    whatsapp: string
    whatsappMessage: (id: string, area: string) => string
    share: string
    shareTitle: (id: string) => string
    linkCopied: string
    balcony: string
    backToBuilding: string
    backToUnit: string
    close: string
    sheetExpand: string
    sheetCollapse: string
    details: string
  }
  balconyHint: string
}

const sq: ExplorerStrings = {
  name: 'Elsa Residence',
  seoTitle: 'Elsa Residence në 3D — zgjidhni banesën tuaj | Etna Group',
  seoDescription:
    'Eksploroni Elsa Residence në 3D: rrotullojeni ndërtesën, filtroni banesat sipas dhomave, sipërfaqes dhe katit, hyni brenda banesës dhe hapni turin 360°.',
  placeholderBadge: 'Model provizor',
  placeholderTitle: 'Ky është një model provizor. Modeli i vërtetë po përgatitet.',
  loadingTitle: 'Po përgatisim modelin 3D',
  loadingProgress: (pct: number) => `${pct}% e ngarkuar`,
  failedTitle: 'Modeli 3D nuk mund të shfaqet',
  noWebgl: 'Shfletuesi juaj nuk e mbështet grafikën 3D. Shihni banesat sipas bllokut:',
  loadFailed: 'Modeli nuk u ngarkua. Kontrolloni lidhjen dhe provoni përsëri, ose shihni banesat sipas bllokut:',
  retry: 'Provo përsëri',
  backToProject: 'Kthehu te projekti',
  breadcrumb: 'Navigimi',
  resetView: 'Rivendos pamjen',
  compass: 'Veriu. Klikoni për ta kthyer pamjen nga veriu',
  north: 'V',
  dayMode: 'Kalo në pamjen e ditës',
  nightMode: 'Kalo në pamjen e natës',
  loadingNight: 'Po ngarkohet pamja e natës…',
  loadingInterior: 'Po ngarkohet brendësia…',
  hintMouse: 'Tërhiqni për të rrotulluar · rrota e miut për zmadhim · klikoni një banesë',
  hintTouch: 'Një gisht rrotullon · dy gishta zmadhojnë · prekni një banesë',
  markersHint: 'Zgjidhni një dhomë për të hapur turin 360°',
  openRoom: (room: string) => `Hap turin 360° — ${room}`,
  filters: {
    title: 'Filtro banesat',
    show: 'Shfaq filtrat',
    hide: 'Fshih filtrat',
    bedrooms: 'Dhoma gjumi',
    area: 'Sipërfaqja',
    floor: 'Kati',
    block: 'Blloku',
    areaMin: 'Sipërfaqja minimale',
    areaMax: 'Sipërfaqja maksimale',
    floorMin: 'Kati i parë',
    floorMax: 'Kati i fundit',
    reset: 'Pastro filtrat',
    count: (n: number, total: number) => (n === total ? `${total} banesa` : `${n} nga ${total} banesa`),
    none: 'Asnjë banesë nuk përputhet. Provoni një gamë më të gjerë.',
    results: 'Rezultatet',
    resultsHint: 'Përdorni shigjetat lart e poshtë për të lëvizur në listë.',
  },
  bedrooms: (n: number) => (n === 1 ? '1 dhomë gjumi' : `${n} dhoma gjumi`),
  groundFloor: 'Përdhesa',
  basement: (n: number) => `Bodrumi ${n}`,
  unitLabel: 'Banesa',
  areaLabel: 'Sipërfaqja',
  layoutLabel: 'Tipi',
  blockLabel: 'Blloku',
  floorLabel: 'Kati',
  actions: {
    open360: 'Hap turin 360°',
    soon360: 'Turi 360° vjen së shpejti për këtë banesë.',
    planPdf: 'Planimetria PDF',
    contact: 'Kontakt',
    whatsapp: 'WhatsApp',
    whatsappMessage: (id: string, area: string) => `Përshëndetje, jam i/e interesuar për banesën ${id} (${area} m²) në Elsa Residence.`,
    share: 'Ndaj',
    shareTitle: (id: string) => `Banesa ${id} në Elsa Residence`,
    linkCopied: 'Lidhja u kopjua',
    balcony: 'Pamja nga ballkoni',
    backToBuilding: 'Kthehu te ndërtesa',
    backToUnit: 'Kthehu te banesa',
    close: 'Mbyll kartën',
    sheetExpand: 'Hap kartën e banesës',
    sheetCollapse: 'Mbyll detajet',
    details: 'Detajet',
  },
  balconyHint: 'Tërhiqni për të parë përreth',
}

const en: ExplorerStrings = {
  name: 'Elsa Residence',
  seoTitle: 'Elsa Residence in 3D — choose your apartment | Etna Group',
  seoDescription:
    'Explore Elsa Residence in 3D: orbit the building, filter apartments by bedrooms, area and floor, step inside an apartment and open its 360° tour.',
  placeholderBadge: 'Placeholder model',
  placeholderTitle: 'This is a placeholder model. The real model is being prepared.',
  loadingTitle: 'Preparing the 3D model',
  loadingProgress: (pct: number) => `${pct}% loaded`,
  failedTitle: 'The 3D model cannot be shown',
  noWebgl: 'Your browser does not support 3D graphics. Browse the apartments by block instead:',
  loadFailed: 'The model did not load. Check your connection and try again, or browse the apartments by block:',
  retry: 'Try again',
  backToProject: 'Back to the project',
  breadcrumb: 'Navigation',
  resetView: 'Reset view',
  compass: 'North. Click to turn the view to face north',
  north: 'N',
  dayMode: 'Switch to the day view',
  nightMode: 'Switch to the night view',
  loadingNight: 'Loading the night view…',
  loadingInterior: 'Loading the interior…',
  hintMouse: 'Drag to orbit · scroll to zoom · click an apartment',
  hintTouch: 'One finger orbits · two fingers zoom · tap an apartment',
  markersHint: 'Pick a room to open the 360° tour',
  openRoom: (room: string) => `Open 360° tour — ${room}`,
  filters: {
    title: 'Filter apartments',
    show: 'Show filters',
    hide: 'Hide filters',
    bedrooms: 'Bedrooms',
    area: 'Area',
    floor: 'Floor',
    block: 'Block',
    areaMin: 'Minimum area',
    areaMax: 'Maximum area',
    floorMin: 'Lowest floor',
    floorMax: 'Highest floor',
    reset: 'Clear filters',
    count: (n: number, total: number) => (n === total ? `${total} apartments` : `${n} of ${total} apartments`),
    none: 'No apartment matches. Try a wider range.',
    results: 'Results',
    resultsHint: 'Use the up and down arrow keys to move through the list.',
  },
  bedrooms: (n: number) => (n === 1 ? '1 bedroom' : `${n} bedrooms`),
  groundFloor: 'Ground floor',
  basement: (n: number) => `Basement ${n}`,
  unitLabel: 'Apartment',
  areaLabel: 'Area',
  layoutLabel: 'Layout',
  blockLabel: 'Block',
  floorLabel: 'Floor',
  actions: {
    open360: 'Open 360° tour',
    soon360: '360° tour coming soon for this apartment.',
    planPdf: 'Floor plan PDF',
    contact: 'Contact',
    whatsapp: 'WhatsApp',
    whatsappMessage: (id: string, area: string) => `Hello, I am interested in apartment ${id} (${area} m²) at Elsa Residence.`,
    share: 'Share',
    shareTitle: (id: string) => `Apartment ${id} at Elsa Residence`,
    linkCopied: 'Link copied',
    balcony: 'Balcony view',
    backToBuilding: 'Back to the building',
    backToUnit: 'Back to the apartment',
    close: 'Close card',
    sheetExpand: 'Expand the apartment card',
    sheetCollapse: 'Collapse details',
    details: 'Details',
  },
  balconyHint: 'Drag to look around',
}

const de: ExplorerStrings = {
  name: 'Elsa Residence',
  seoTitle: 'Elsa Residence in 3D — Wohnung auswählen | Etna Group',
  seoDescription:
    'Entdecken Sie die Elsa Residence in 3D: Gebäude drehen, Wohnungen nach Zimmern, Fläche und Etage filtern, in die Wohnung eintreten und den 360°-Rundgang öffnen.',
  placeholderBadge: 'Platzhaltermodell',
  placeholderTitle: 'Dies ist ein Platzhaltermodell. Das echte Modell wird gerade vorbereitet.',
  loadingTitle: 'Das 3D-Modell wird vorbereitet',
  loadingProgress: (pct: number) => `${pct} % geladen`,
  failedTitle: 'Das 3D-Modell kann nicht angezeigt werden',
  noWebgl: 'Ihr Browser unterstützt keine 3D-Grafik. Sehen Sie sich die Wohnungen stattdessen nach Block an:',
  loadFailed: 'Das Modell konnte nicht geladen werden. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut, oder sehen Sie sich die Wohnungen nach Block an:',
  retry: 'Erneut versuchen',
  backToProject: 'Zurück zum Projekt',
  breadcrumb: 'Navigation',
  resetView: 'Ansicht zurücksetzen',
  compass: 'Norden. Klicken, um die Ansicht nach Norden auszurichten',
  north: 'N',
  dayMode: 'Zur Tagansicht wechseln',
  nightMode: 'Zur Nachtansicht wechseln',
  loadingNight: 'Nachtansicht wird geladen …',
  loadingInterior: 'Innenraum wird geladen …',
  hintMouse: 'Ziehen zum Drehen · Mausrad zum Zoomen · Wohnung anklicken',
  hintTouch: 'Ein Finger dreht · zwei Finger zoomen · Wohnung antippen',
  markersHint: 'Raum wählen, um den 360°-Rundgang zu öffnen',
  openRoom: (room: string) => `360°-Rundgang öffnen — ${room}`,
  filters: {
    title: 'Wohnungen filtern',
    show: 'Filter anzeigen',
    hide: 'Filter ausblenden',
    bedrooms: 'Schlafzimmer',
    area: 'Fläche',
    floor: 'Etage',
    block: 'Block',
    areaMin: 'Mindestfläche',
    areaMax: 'Höchstfläche',
    floorMin: 'Unterste Etage',
    floorMax: 'Oberste Etage',
    reset: 'Filter zurücksetzen',
    count: (n: number, total: number) => (n === total ? `${total} Wohnungen` : `${n} von ${total} Wohnungen`),
    none: 'Keine Wohnung passt. Versuchen Sie einen größeren Bereich.',
    results: 'Ergebnisse',
    resultsHint: 'Mit den Pfeiltasten nach oben und unten durch die Liste gehen.',
  },
  bedrooms: (n: number) => (n === 1 ? '1 Schlafzimmer' : `${n} Schlafzimmer`),
  groundFloor: 'Erdgeschoss',
  basement: (n: number) => `Untergeschoss ${n}`,
  unitLabel: 'Wohnung',
  areaLabel: 'Fläche',
  layoutLabel: 'Typ',
  blockLabel: 'Block',
  floorLabel: 'Etage',
  actions: {
    open360: '360°-Rundgang öffnen',
    soon360: 'Der 360°-Rundgang für diese Wohnung folgt in Kürze.',
    planPdf: 'Grundriss als PDF',
    contact: 'Kontakt',
    whatsapp: 'WhatsApp',
    whatsappMessage: (id: string, area: string) => `Guten Tag, ich interessiere mich für Wohnung ${id} (${area} m²) in der Elsa Residence.`,
    share: 'Teilen',
    shareTitle: (id: string) => `Wohnung ${id} in der Elsa Residence`,
    linkCopied: 'Link kopiert',
    balcony: 'Blick vom Balkon',
    backToBuilding: 'Zurück zum Gebäude',
    backToUnit: 'Zurück zur Wohnung',
    close: 'Karte schließen',
    sheetExpand: 'Wohnungskarte öffnen',
    sheetCollapse: 'Details einklappen',
    details: 'Details',
  },
  balconyHint: 'Ziehen, um sich umzusehen',
}

const explorerStrings: Record<Locale, ExplorerStrings> = { sq, en, de }

/** Site translations plus the explorer section, for the current language. */
export type ExplorerTranslations = TranslationTree & { explorer: ExplorerStrings }

export const useExplorerLanguage = () => {
  const { locale, setLocale, t } = useLanguage()
  const full = useMemo<ExplorerTranslations>(() => ({ ...t, explorer: explorerStrings[locale] }), [t, locale])
  return { locale, setLocale, t: full }
}

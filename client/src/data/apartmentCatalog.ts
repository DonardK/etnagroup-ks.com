// Unified apartment catalog used by the chat assistant to surface real floor-plan
// (planimetri) PDFs, matched deterministically by square meters across all
// projects/cities. Mirrors the per-project data files and the PDFs under
// client/public/Residences Apartments/. Keep in sync when plans change.

import type { Apartment } from '../components/ApartmentList'
import { apartmentSpecs } from './apartmentSpecs'

export interface CatalogApartment {
  project: string
  projectId: string
  city: string
  /** Block / floor grouping, e.g. "Blloku A" or "Kati 1". Empty for single towers. */
  group: string
  /** Net area in square meters. */
  area: number
  /** Path relative to the site base URL. */
  pdfPath: string
}

interface AreaEntry {
  area: number
  pdfPath: string
}

const make = (
  project: string,
  projectId: string,
  city: string,
  group: string,
  items: AreaEntry[],
): CatalogApartment[] => items.map((i) => ({ project, projectId, city, group, ...i }))

const ELSA_BASE = 'Residences Apartments/Elsa Residence PDF'
const TIANI_BASE = 'Residences Apartments/Tiani Residence PDF'
const TARA_BASE = 'Residences Apartments/Tara Residence PDF'
const JONI_BASE = 'Residences Apartments/Joni Residence PDF'

export const apartmentCatalog: CatalogApartment[] = [
  // --- Elsa Residence — Prishtinë ---
  ...make('Elsa Residence', 'elsa', 'Prishtinë', 'Blloku A', [
    { area: 66.39, pdfPath: `${ELSA_BASE}/Elsa Blloku A/Elsa-A-66.39m².pdf` },
    { area: 74.4, pdfPath: `${ELSA_BASE}/Elsa Blloku A/Elsa-A-74.4m².pdf` },
    { area: 74.43, pdfPath: `${ELSA_BASE}/Elsa Blloku A/Elsa-A-74.43m².pdf` },
    { area: 82.3, pdfPath: `${ELSA_BASE}/Elsa Blloku A/Elsa-A-82.3m².pdf` },
    { area: 93.37, pdfPath: `${ELSA_BASE}/Elsa Blloku A/Elsa-A-93.37m².pdf` },
    { area: 108.4, pdfPath: `${ELSA_BASE}/Elsa Blloku A/Elsa-A-108.4m².pdf` },
    { area: 114, pdfPath: `${ELSA_BASE}/Elsa Blloku A/Elsa-A-114m².pdf` },
  ]),
  // Elsa Blloku B filenames: Elsa-B-{area}m².pdf (not B_{area}m2.pdf).
  ...make('Elsa Residence', 'elsa', 'Prishtinë', 'Blloku B', [
    { area: 53.35, pdfPath: `${ELSA_BASE}/Elsa Blloku B/Elsa-B-53.35m².pdf` },
    { area: 66.26, pdfPath: `${ELSA_BASE}/Elsa Blloku B/Elsa-B-66.26m².pdf` },
    { area: 84.34, pdfPath: `${ELSA_BASE}/Elsa Blloku B/Elsa-B-84.34m².pdf` },
    { area: 90.65, pdfPath: `${ELSA_BASE}/Elsa Blloku B/Elsa-B-90.65m².pdf` },
    { area: 91.11, pdfPath: `${ELSA_BASE}/Elsa Blloku B/Elsa-B-91.11m².pdf` },
    { area: 106.5, pdfPath: `${ELSA_BASE}/Elsa Blloku B/Elsa-B-106.5m².pdf` },
    { area: 113.4, pdfPath: `${ELSA_BASE}/Elsa Blloku B/Elsa-B-113.40m².pdf` },
    { area: 115.99, pdfPath: `${ELSA_BASE}/Elsa Blloku B/Elsa-B-115.99m².pdf` },
    { area: 127.11, pdfPath: `${ELSA_BASE}/Elsa Blloku B/Elsa-B-127.11m².pdf` },
    { area: 132.21, pdfPath: `${ELSA_BASE}/Elsa Blloku B/Elsa-B-132.21m².pdf` },
  ]),
  ...make('Elsa Residence', 'elsa', 'Prishtinë', 'Blloku C', [
    { area: 53.35, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-53.35 m2.pdf` },
    { area: 53.35, pdfPath: `${ELSA_BASE}/Elsa Blloku C/CP-53.35 m2.pdf` },
    { area: 66.26, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-66.26 m2.pdf` },
    { area: 66.26, pdfPath: `${ELSA_BASE}/Elsa Blloku C/CP-66.26 m2.pdf` },
    { area: 67.98, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-67.98 m2.pdf` },
    { area: 84.34, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-84.34 m2.pdf` },
    { area: 84.34, pdfPath: `${ELSA_BASE}/Elsa Blloku C/CP-84.34 m2.pdf` },
    { area: 91.11, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-91.11 m2.pdf` },
    { area: 91.11, pdfPath: `${ELSA_BASE}/Elsa Blloku C/CP-91.11 m2.pdf` },
    { area: 99.65, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-99.65 m2.pdf` },
    { area: 99.65, pdfPath: `${ELSA_BASE}/Elsa Blloku C/CP-99.65 m2.pdf` },
    { area: 104.46, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-104.46 m2.pdf` },
    { area: 113.97, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-113.97 m2.pdf` },
    { area: 115.99, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-115.99 m2.pdf` },
    { area: 118.88, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-118.88 m2.pdf` },
    { area: 127.8, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-127.8 m2.pdf` },
    { area: 128.18, pdfPath: `${ELSA_BASE}/Elsa Blloku C/C-128.18 m2.pdf` },
  ]),
  ...make('Elsa Residence', 'elsa', 'Prishtinë', 'Blloku D', [
    { area: 53.35, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D_53.35 m2 K2-3.pdf` },
    { area: 53.35, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-03_P_53.35m2.pdf` },
    { area: 66.26, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-66.26 m2 K1-5.pdf` },
    { area: 66.26, pdfPath: `${ELSA_BASE}/Elsa Blloku D/DP-66.26 m2 KP-05.pdf` },
    { area: 67.89, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-67.89 m² K6-24.pdf` },
    { area: 84.34, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-84.34 m2 K2-3.pdf` },
    { area: 84.34, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-02_P_84.34m2.pdf` },
    { area: 91.11, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-91.11 m2 K2-3.pdf` },
    { area: 91.11, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-04_P_91.11m2.pdf` },
    { area: 99.65, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-01_P_99.65 m².pdf` },
    { area: 104.46, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-104.46 m2 K7.pdf` },
    { area: 106.5, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-106.5 m² K1,2,5.pdf` },
    { area: 113.4, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D_113.40 m2 K4-5.pdf` },
    { area: 113.97, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D_113.97 m2 K1-2.pdf` },
    { area: 115.41, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D_115.41 m2 K4-5.pdf` },
    { area: 115.99, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D_115.99 m2 K1.pdf` },
    { area: 118.88, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-118.88 m2 K6.pdf` },
    { area: 127.8, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D_127.80 m2 K6.pdf` },
    { area: 128.18, pdfPath: `${ELSA_BASE}/Elsa Blloku D/D-128.18 m2 K7.pdf` },
  ]),

  // --- Tiani Residence — Prizren ---
  ...make('Tiani Residence', 'tiani', 'Prizren', 'Blloku A', [
    { area: 90.2, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-90.2m².pdf` },
    { area: 92.1, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-92.1m².pdf` },
    { area: 93.5, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-93.5m².pdf` },
    { area: 94.4, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-94.4m².pdf` },
    { area: 99.0, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-99.0m².pdf` },
    { area: 99.1, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-99.1m².pdf` },
    { area: 107.4, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-107.4m².pdf` },
    { area: 115.5, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-115.5m².pdf` },
    { area: 116.6, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-116.6m².pdf` },
    { area: 130.7, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-130.7m².pdf` },
    { area: 130.9, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-130.9m².pdf` },
    { area: 138.8, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-138.8m².pdf` },
    { area: 184.8, pdfPath: `${TIANI_BASE}/Tiani Blloku A/Tiani-A-184.8m².pdf` },
  ]),
  ...make('Tiani Residence', 'tiani', 'Prizren', 'Blloku B', [
    { area: 68.6, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-68.6m².pdf` },
    { area: 84.9, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-84.9m².pdf` },
    { area: 87.8, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-87.8m².pdf` },
    { area: 88.0, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-88.0m².pdf` },
    { area: 88.7, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-88.7m².pdf` },
    { area: 88.8, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-88.8m².pdf` },
    { area: 90.0, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-90.0m².pdf` },
    { area: 92.6, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-92.6m².pdf` },
    { area: 144.7, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-144.7m².pdf` },
    { area: 150.5, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-150.5m².pdf` },
    { area: 179.1, pdfPath: `${TIANI_BASE}/Tiani Blloku B/Tiani-B-179.1m².pdf` },
  ]),

  // --- Tara Residence — Prizren (single tower) ---
  ...make('Tara Residence', 'tara', 'Prizren', '', [
    { area: 46.1, pdfPath: `${TARA_BASE}/Tara-46.1m².pdf` },
    { area: 64.3, pdfPath: `${TARA_BASE}/Tara-64.3m².pdf` },
    { area: 74.13, pdfPath: `${TARA_BASE}/Tara-74.13m².pdf` },
    { area: 74.3, pdfPath: `${TARA_BASE}/Tara-74.3m².pdf` },
    { area: 76.7, pdfPath: `${TARA_BASE}/Tara-76.7m².pdf` },
    { area: 91.2, pdfPath: `${TARA_BASE}/Tara-91.2m².pdf` },
    { area: 93.8, pdfPath: `${TARA_BASE}/Tara-93.8m².pdf` },
    { area: 115, pdfPath: `${TARA_BASE}/Tara-115m².pdf` },
    { area: 120.1, pdfPath: `${TARA_BASE}/Tara-120.1m².pdf` },
    { area: 122.5, pdfPath: `${TARA_BASE}/Tara-122.5m².pdf` },
    { area: 129.0, pdfPath: `${TARA_BASE}/Tara-129.0m².pdf` },
    { area: 129.4, pdfPath: `${TARA_BASE}/Tara-129.4m².pdf` },
    { area: 139.5, pdfPath: `${TARA_BASE}/Tara-139.5m².pdf` },
    { area: 145.1, pdfPath: `${TARA_BASE}/Tara-145.1m².pdf` },
    { area: 159.1, pdfPath: `${TARA_BASE}/Tara-159.1m².pdf` },
    { area: 183.3, pdfPath: `${TARA_BASE}/Tara-183.3m².pdf` },
  ]),

  // --- Joni Residence — Malishevë ---
  ...make('Joni Residence', 'joni', 'Malishevë', 'Kati 1', [
    { area: 91.2, pdfPath: `${JONI_BASE}/Kati 1/Joni-K1-91.2m².pdf` },
    { area: 102.8, pdfPath: `${JONI_BASE}/Kati 1/Joni-K1-102.8m².pdf` },
    { area: 112.3, pdfPath: `${JONI_BASE}/Kati 1/Joni-K1-112.3m².pdf` },
    { area: 130.6, pdfPath: `${JONI_BASE}/Kati 1/Joni-K1-130.6m².pdf` },
  ]),
  ...make('Joni Residence', 'joni', 'Malishevë', 'Kati 1–6', [
    { area: 52.0, pdfPath: `${JONI_BASE}/Kati 1-6/Joni-K1-6-52.0m².pdf` },
    { area: 83.6, pdfPath: `${JONI_BASE}/Kati 1-6/Joni-K1-6-83.6m².pdf` },
    { area: 108.5, pdfPath: `${JONI_BASE}/Kati 1-6/Joni-K1-6-108.5m².pdf` },
    { area: 109.0, pdfPath: `${JONI_BASE}/Kati 1-6/Joni-K1-6-109.0m².pdf` },
  ]),
  ...make('Joni Residence', 'joni', 'Malishevë', 'Kati 2–6', [
    { area: 80.4, pdfPath: `${JONI_BASE}/Kati 2-6/Joni-K2-6-80.4m².pdf` },
    { area: 83.5, pdfPath: `${JONI_BASE}/Kati 2-6/Joni-K2-6-83.5m².pdf` },
    { area: 85.3, pdfPath: `${JONI_BASE}/Kati 2-6/Joni-K2-6-85.3m².pdf` },
    { area: 106.8, pdfPath: `${JONI_BASE}/Kati 2-6/Joni-K2-6-106.8m².pdf` },
  ]),
]

// --- Page-facing helpers (single source of truth for the apartment pages) ---

/** Reproduce the exact area label from the PDF filename, e.g. "127.80 m²". */
const areaLabelFromPath = (pdfPath: string): string => {
  const file = pdfPath.split('/').pop() ?? ''
  const match = file.match(/(\d+(?:\.\d+)?)\s*m[²2]/i)
  if (match) return `${match[1]} m²`
  const token = file.replace(/\.pdf$/i, '').split('-').pop() ?? ''
  return token.replace(/\s*m[²2]$/i, ' m²').trim()
}

const blockLetter = (group: string): string => {
  const match = group.match(/Blloku\s+([A-Za-z])/)
  return match ? match[1].toUpperCase() : ''
}

export const toApartment = (apt: CatalogApartment): Apartment => {
  const areaLabel = areaLabelFromPath(apt.pdfPath)
  const letter = blockLetter(apt.group)
  return {
    name: letter ? `${letter}-${areaLabel}` : areaLabel,
    area: areaLabel,
    pdfPath: apt.pdfPath,
  }
}

/** Apartments for a project (optionally a single block/group), as the pages expect. */
export const getApartmentList = (projectId: string, group?: string): Apartment[] =>
  apartmentCatalog
    .filter((a) => a.projectId === projectId && (group === undefined || a.group === group))
    .map(toApartment)

/** Joni floor-specific listing: floor 1 gets "Kati 1" + shared "Kati 1–6"; floors 2–6 get "Kati 2–6" + shared. */
export const getJoniFloorApartments = (kati: number): Apartment[] => {
  let groups: string[]
  if (kati === 1) groups = ['Kati 1', 'Kati 1–6']
  else if (kati >= 2 && kati <= 6) groups = ['Kati 2–6', 'Kati 1–6']
  else return []
  return apartmentCatalog
    .filter((a) => a.projectId === 'joni' && groups.includes(a.group))
    .sort((a, b) => a.area - b.area)
    .map(toApartment)
}

export interface ApartmentMatchGroup {
  project: string
  projectId: string
  city: string
  apartments: CatalogApartment[]
}

/**
 * Extract a requested apartment area (m²) from a user's message.
 * Returns null when no plausible size is mentioned.
 */
export function parseRequestedArea(text: string): number | null {
  // Normalize decimal commas (e.g. "90,5" -> "90.5").
  const normalized = text.toLowerCase().replace(/(\d),(\d)/g, '$1.$2')

  // 1) Number directly followed by an area unit (strongest signal).
  const withUnit = normalized.match(
    /(\d{2,3}(?:\.\d+)?)\s*(?:m²|m2|m\^2|qm|sqm|metra(?:\s*katror[ëe])?|metror|meter|quadratmeter|quadrat(?:meter)?|m\b)/,
  )
  if (withUnit) {
    const value = parseFloat(withUnit[1])
    if (value >= 20 && value <= 400) return value
  }

  // 2) A size keyword present + a plausible 2–3 digit number anywhere.
  if (
    /(metra|m²|m2|sipërfaqe|siperfaqe|banes|apartment|flat|katror|quadratmeter|quadrat|qm|wohnfl|wohnung|größe|groesse|grösse|zimmer|wohn)/.test(
      normalized,
    )
  ) {
    const num = normalized.match(/(\d{2,3}(?:\.\d+)?)/)
    if (num) {
      const value = parseFloat(num[1])
      if (value >= 20 && value <= 400) return value
    }
  }

  return null
}

const PROJECT_ALIASES: Record<string, RegExp> = {
  elsa: /\belsa\b/i,
  tiani: /\btiani\b/i,
  tara: /\btara\b/i,
  joni: /\bjoni\b/i,
  // Only the sold-out flagship — do not match the company name "Etna Group".
  etna: /\betna\s+residence\b/i,
}

const CITY_TO_PROJECTS: { re: RegExp; ids: string[] }[] = [
  { re: /prishtin/i, ids: ['elsa'] },
  { re: /prizren/i, ids: ['tiani', 'tara'] },
  { re: /malishev/i, ids: ['joni'] },
  { re: /fush[eë]\s*kosov/i, ids: ['etna'] },
]

/**
 * Detect which residence(s)/city the user named in their message.
 * Returns matching project ids, or an empty array if none were mentioned.
 */
export function parseRequestedProjects(text: string): string[] {
  const ids = new Set<string>()
  for (const [id, re] of Object.entries(PROJECT_ALIASES)) {
    if (re.test(text)) ids.add(id)
  }
  for (const { re, ids: cityIds } of CITY_TO_PROJECTS) {
    if (re.test(text)) for (const id of cityIds) ids.add(id)
  }
  return [...ids]
}

/**
 * Find apartments closest to a target area, grouped by project/city.
 * Always returns at least the closest apartment for each project so the user
 * gets an option in every city, ordered by how close the best match is.
 */
export function findApartmentsByArea(
  targetArea: number,
  opts?: {
    tolerance?: number
    maxPerProject?: number
    projectIds?: string[]
    groups?: string[]
    bedrooms?: number[]
  },
): ApartmentMatchGroup[] {
  const tolerance = opts?.tolerance ?? 12
  const maxPerProject = opts?.maxPerProject ?? 4
  const source = filterCatalog(apartmentCatalog, opts)
  if (source.length === 0) return []

  const byProject = new Map<string, CatalogApartment[]>()
  for (const apt of source) {
    const list = byProject.get(apt.projectId) ?? []
    list.push(apt)
    byProject.set(apt.projectId, list)
  }

  const distance = (a: CatalogApartment) => Math.abs(a.area - targetArea)
  const groups: ApartmentMatchGroup[] = []

  for (const list of byProject.values()) {
    const sorted = [...list].sort((a, b) => distance(a) - distance(b))
    let chosen = sorted.filter((a) => distance(a) <= tolerance).slice(0, maxPerProject)
    if (chosen.length === 0) chosen = sorted.slice(0, 1)
    chosen.sort((a, b) => a.area - b.area)
    const head = chosen[0]
    groups.push({
      project: head.project,
      projectId: head.projectId,
      city: head.city,
      apartments: chosen,
    })
  }

  const bestDistance = (g: ApartmentMatchGroup) => Math.min(...g.apartments.map(distance))
  groups.sort((a, b) => bestDistance(a) - bestDistance(b))
  return groups
}

// --- Visual flat selector filters ---

export const FILTER_CITIES = ['Prishtinë', 'Prizren', 'Malishevë'] as const

export type SizeRangeId = 'under60' | '60-80' | '80-100' | '100-120' | 'over120'

export const SIZE_RANGES: Record<SizeRangeId, { min: number; max: number }> = {
  under60: { min: 0, max: 59.99 },
  '60-80': { min: 60, max: 80 },
  '80-100': { min: 80, max: 100 },
  '100-120': { min: 100, max: 120 },
  over120: { min: 120.01, max: 9999 },
}

/** Bedroom count from spec type (e.g. "2+1" → 2) or room names. */
export function getBedroomCount(pdfPath: string): number | null {
  const spec = apartmentSpecs[pdfPath]
  if (spec?.type) {
    const m = spec.type.match(/^(\d+)\+/)
    if (m) return parseInt(m[1], 10)
  }
  if (spec?.rooms?.length) {
    const n = spec.rooms.filter((r) => /dhomë gjumi/i.test(r.name)).length
    if (n > 0) return n
  }
  return null
}

export interface FlatFilter {
  cities: string[]
  bedrooms: number[]
  sizeRange: SizeRangeId | null
}

export function filterApartments(filter: FlatFilter): CatalogApartment[] {
  return apartmentCatalog.filter((apt) => {
    if (filter.cities.length > 0 && !filter.cities.includes(apt.city)) return false
    if (filter.bedrooms.length > 0) {
      const beds = getBedroomCount(apt.pdfPath)
      if (beds === null || !filter.bedrooms.includes(beds)) return false
    }
    if (filter.sizeRange) {
      const { min, max } = SIZE_RANGES[filter.sizeRange]
      if (apt.area < min || apt.area > max) return false
    }
    return true
  })
}

function filterCatalog(
  list: CatalogApartment[],
  opts?: { projectIds?: string[]; groups?: string[]; bedrooms?: number[] },
): CatalogApartment[] {
  let source = list
  if (opts?.projectIds && opts.projectIds.length > 0) {
    const allowed = new Set(opts.projectIds)
    source = source.filter((a) => allowed.has(a.projectId))
  }
  if (opts?.groups && opts.groups.length > 0) {
    const groups = new Set(opts.groups)
    source = source.filter((a) => groups.has(a.group))
  }
  if (opts?.bedrooms && opts.bedrooms.length > 0) {
    const beds = new Set(opts.bedrooms)
    source = source.filter((a) => {
      const n = getBedroomCount(a.pdfPath)
      return n !== null && beds.has(n)
    })
  }
  return source
}

/** Layout type from the PDF spec, or inferred from bedroom count (e.g. 2 bedrooms → "2+1"). */
export function inferApartmentType(pdfPath: string): string | undefined {
  const spec = apartmentSpecs[pdfPath]
  if (spec?.type) return spec.type
  const beds = getBedroomCount(pdfPath)
  return beds && beds > 0 ? `${beds}+1` : undefined
}

/**
 * Detect block / floor grouping: "Blloku B", "block A", "kati 3", "floor 1".
 */
export function parseRequestedGroups(text: string): string[] {
  const groups = new Set<string>()
  const blockRe = /\bbllok(?:u|un|ut)?\s*([a-e])\b|\bblock\s*([a-e])\b|\bblok(?:k)?\s*([a-e])\b/gi
  for (const m of text.matchAll(blockRe)) {
    const letter = (m[1] || m[2] || m[3] || '').toUpperCase()
    if (letter) groups.add(`Blloku ${letter}`)
  }
  const floorRe = /\bkati(?:t)?\s*(\d)\b|\bfloor\s*(\d)\b|\betage\s*(\d)\b/gi
  for (const m of text.matchAll(floorRe)) {
    const n = parseInt(m[1] || m[2] || m[3], 10)
    if (n === 1) {
      groups.add('Kati 1')
      groups.add('Kati 1–6')
    } else if (n >= 2 && n <= 6) {
      groups.add('Kati 2–6')
      groups.add('Kati 1–6')
    }
  }
  return [...groups]
}

/**
 * Detect bedroom count / tipi: "2+1", "dy dhoma gjumi", "3 bedrooms".
 */
export function parseRequestedBedrooms(text: string): number[] {
  const beds = new Set<number>()
  const normalized = text.toLowerCase()
  for (const m of normalized.matchAll(/\b([1-4])\s*\+\s*1\b/g)) {
    beds.add(parseInt(m[1], 10))
  }
  if (
    /\b(?:nj[ëe]|one|ein)\s+(?:dhom|bed|schlaf)/.test(normalized) ||
    /\b1\s*(?:dhom[ëe]\s*gjumi|bedroom|schlafzimmer)\b/.test(normalized)
  ) {
    beds.add(1)
  }
  if (
    /\b(?:dy|two|zwei)\s+(?:dhom|bed|schlaf)/.test(normalized) ||
    /\b2\s*(?:dhoma?\s*gjumi|bedrooms?|schlafzimmer)\b/.test(normalized)
  ) {
    beds.add(2)
  }
  if (
    /\b(?:tre|tri|three|drei)\s+(?:dhom|bed|schlaf)/.test(normalized) ||
    /\b3\s*(?:dhoma?\s*gjumi|bedrooms?|schlafzimmer)\b/.test(normalized)
  ) {
    beds.add(3)
  }
  return [...beds]
}

const LISTING_INTENT_RE =
  /planimetr|apartament|banes|layout|tipi|available|disponueshm|gjend|show me|m[ëe] trego|cilat|which|lista|list of|offer|ofro|opsion|optionen|wohnungen/i

const CHITCHAT_RE =
  /^(?:faleminderit|falemnderit|thanks?|thank you|danke|ok+|okej|okey|mir[eë]|hi|hey|hello|ciao|pershendetje|p[eë]rsh[eë]ndetje|çkemi|si je|si jeni)[\s!.]*$/i

/** Spread types/sizes so a project listing is not only the smallest 1+1 units. */
function pickDiverseApartments(list: CatalogApartment[], max: number): CatalogApartment[] {
  const sorted = [...list].sort((a, b) => a.area - b.area)
  if (sorted.length <= max) return sorted
  const byType = new Map<string, CatalogApartment[]>()
  for (const apt of sorted) {
    const t = inferApartmentType(apt.pdfPath) ?? 'other'
    const arr = byType.get(t) ?? []
    arr.push(apt)
    byType.set(t, arr)
  }
  const picked: CatalogApartment[] = []
  const used = new Set<string>()
  const types = [...byType.keys()].sort()
  let round = 0
  while (picked.length < max) {
    let added = false
    for (const t of types) {
      const arr = byType.get(t)
      const apt = arr?.[Math.min(round, (arr?.length ?? 1) - 1)]
      if (apt && !used.has(apt.pdfPath)) {
        used.add(apt.pdfPath)
        picked.push(apt)
        added = true
        if (picked.length >= max) break
      }
    }
    if (!added) break
    round += 1
  }
  return picked.sort((a, b) => a.area - b.area)
}

function groupByProject(list: CatalogApartment[]): ApartmentMatchGroup[] {
  const byProject = new Map<string, CatalogApartment[]>()
  for (const apt of list) {
    const items = byProject.get(apt.projectId) ?? []
    items.push(apt)
    byProject.set(apt.projectId, items)
  }
  const groups: ApartmentMatchGroup[] = []
  for (const items of byProject.values()) {
    const sorted = [...items].sort((a, b) => a.area - b.area)
    const head = sorted[0]
    groups.push({
      project: head.project,
      projectId: head.projectId,
      city: head.city,
      apartments: sorted,
    })
  }
  return groups
}

/**
 * Resolve apartments for a chat turn: size, project/city, block/floor, and/or bedrooms.
 * Optional previous user messages fill in missing filters so follow-ups like
 * "90m²" after "Elsa 2+1" stay on the same search.
 * Returns undefined when the message is too vague to pick units (the catalog overview still goes to the model).
 */
export function findApartmentsForQuery(
  text: string,
  previousUserTexts: string[] = [],
): ApartmentMatchGroup[] | undefined {
  if (CHITCHAT_RE.test(text.trim())) return undefined

  const namedProjectThisTurn = parseRequestedProjects(text)
  let area = parseRequestedArea(text)
  let projectIds = namedProjectThisTurn
  let groups = parseRequestedGroups(text)
  let bedrooms = parseRequestedBedrooms(text)
  const wantsList = LISTING_INTENT_RE.test(text)

  for (let i = previousUserTexts.length - 1; i >= 0; i--) {
    const prev = previousUserTexts[i]
    if (CHITCHAT_RE.test(prev.trim())) continue
    if (area == null) area = parseRequestedArea(prev)
    if (projectIds.length === 0) projectIds = parseRequestedProjects(prev)
    // A newly named project must not keep the previous block/floor filter
    // (Elsa "Blloku B" then "Tara" would otherwise match nothing).
    if (groups.length === 0 && namedProjectThisTurn.length === 0) {
      groups = parseRequestedGroups(prev)
    }
    if (bedrooms.length === 0) bedrooms = parseRequestedBedrooms(prev)
  }

  if (area == null && projectIds.length === 0 && groups.length === 0 && bedrooms.length === 0) {
    return undefined
  }
  if (
    area == null &&
    groups.length === 0 &&
    bedrooms.length === 0 &&
    projectIds.length === 0 &&
    !wantsList
  ) {
    return undefined
  }

  const maxPerProject =
    groups.length > 0 ? 20 : projectIds.length === 1 || bedrooms.length > 0 ? 6 : 4

  if (area != null) {
    return findApartmentsByArea(area, { projectIds, groups, bedrooms, maxPerProject })
  }

  const source = filterCatalog(apartmentCatalog, { projectIds, groups, bedrooms })
  if (source.length === 0) return []

  const grouped = groupByProject(source)
  for (const g of grouped) {
    g.apartments =
      groups.length > 0
        ? g.apartments.slice(0, maxPerProject)
        : pickDiverseApartments(g.apartments, maxPerProject)
  }
  return grouped
}

/** Compact real-unit list injected into every chat turn so the model cannot invent sizes. */
export function formatCatalogInventory(): string {
  const by = new Map<string, CatalogApartment[]>()
  for (const apt of apartmentCatalog) {
    const key = `${apt.project} (${apt.city})${apt.group ? `, ${apt.group}` : ''}`
    const list = by.get(key) ?? []
    list.push(apt)
    by.set(key, list)
  }
  const lines = [
    'CATALOG — published LAYOUT TYPES only (not unit counts, not “available to buy”). Never invent other sizes, blocks, or how many apartments exist.',
  ]
  for (const [key, list] of by) {
    const bits: string[] = []
    const seen = new Set<string>()
    for (const a of list) {
      const type = inferApartmentType(a.pdfPath)
      const bit = type ? `${a.area} m² (${type})` : `${a.area} m²`
      if (seen.has(bit)) continue
      seen.add(bit)
      bits.push(bit)
    }
    lines.push(`- ${key}: ${bits.join(', ')}`)
  }
  lines.push(
    '- Elsa Residence (Prishtinë), Blloku E: planimetri not published yet (coming soon).',
  )
  return lines.join('\n')
}

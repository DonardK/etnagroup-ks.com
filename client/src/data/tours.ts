// 360° apartment tours. tours.generated.json is written by scripts/build_tours.py;
// the panoramas live on R2 under tours/<tourId>/ (scripts/upload-media.mjs --only tours).
// Blocks B/C/D tours share rendered layouts: `media` names the folder (tours/<media>/); tours without it use their id.
// In dev the files are read from the local public/tours folder, so new tours work before any upload.
import data from './tours.generated.json'
import { apartmentCatalog, inferApartmentType, toApartment, type CatalogApartment } from './apartmentCatalog'
import { assetUrl } from '../utils/assetUrl'

export interface TourRoom {
  id: string
  /** Initial view direction in degrees (0 = up on the floor plan). */
  yaw: number
  /** Camera position on the floor plan, in % of its width / height. */
  x: number
  y: number
  pano: string
  preview: string
  thumb: string
}

export interface Tour {
  id: string
  pdfPath: string
  /** Folder under tours/ holding the files, when shared between tours. Defaults to the tour id. */
  media?: string
  area: number
  planAspect: number
  plan: string
  rooms: TourRoom[]
  apartment: CatalogApartment
  /** Display name as on the listing pages, e.g. "A-66.39 m²". */
  name: string
  type?: string
}

// A manifest entry without a catalog match is skipped: throwing here would take down the whole site.
export const tours: Tour[] = data.tours.flatMap((tour) => {
  const apartment = apartmentCatalog.find((a) => a.pdfPath === tour.pdfPath)
  if (!apartment) {
    if (import.meta.env.DEV) console.warn(`Tour ${tour.id}: no catalog apartment for ${tour.pdfPath}, skipped`)
    return []
  }
  return [{ ...tour, apartment, name: toApartment(apartment).name, type: inferApartmentType(tour.pdfPath) }]
})

export const getTour = (id: string | undefined): Tour | undefined => tours.find((t) => t.id === id)

export const getTourByPdfPath = (pdfPath: string): Tour | undefined =>
  tours.find((t) => t.pdfPath === pdfPath)

export const getProjectTours = (projectId: string): Tour[] =>
  tours.filter((t) => t.apartment.projectId === projectId)

export const tourPath = (tour: Tour, roomId?: string): string =>
  `/360/${tour.id}${roomId ? `/${roomId}` : ''}`

export const tourAsset = (tour: Tour, file: string): string => {
  const path = `tours/${tour.media ?? tour.id}/${file}`
  return import.meta.env.DEV ? `${import.meta.env.BASE_URL}${path}` : assetUrl(path)
}

/** Page that lists the tour's apartment block, e.g. /elsaresidence-bllokua. */
export const tourListingPath = ({ apartment }: Tour): string => {
  const block = apartment.group.match(/^Blloku ([A-Z])$/)
  if (apartment.projectId === 'elsa' && block) return `/elsaresidence-blloku${block[1].toLowerCase()}`
  return `/projektet/${apartment.projectId}`
}

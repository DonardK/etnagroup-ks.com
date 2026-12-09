// Shape of client/src/data/explorer.generated.json (see docs/explorer/contract.md).
export type Vec3 = [number, number, number]

export interface ExplorerLevel {
  lvl: number
  label: string
  y0: number
  y1: number
}

export interface ExplorerBlock {
  id: string
  name: string
  listing: string
  levels: ExplorerLevel[]
}

export interface ExplorerRoom {
  id: string
  pos: Vec3
}

export interface ExplorerUnit {
  id: string
  block: string
  lvl: number
  type: string
  pdfPath: string
  area: number
  bedrooms: number
  tourId: string | null
  mirrored: boolean
  center: Vec3
  bbox: [Vec3, Vec3]
  balcony: { pos: Vec3; dir: Vec3 } | null
  rooms: ExplorerRoom[]
}

export interface ExplorerInterior {
  url: string
  offset: Vec3
}

export interface ExplorerData {
  version: number
  placeholder?: boolean
  north: [number, number]
  assets: {
    model: string
    night?: string
    /** Equirectangular sky (WebP): scene background and reflection map for glass and refl* materials. */
    environment?: string
    environmentNight?: string
    poster: string
    posterSmall: string
    interiors: Record<string, ExplorerInterior>
  }
  camera: {
    target: Vec3
    position: Vec3
    minDistance: number
    maxDistance: number
    /** Optional polar angle limits in degrees from straight up (default 8 and 86). */
    minPolarDeg?: number
    maxPolarDeg?: number
  }
  blocks: ExplorerBlock[]
  units: ExplorerUnit[]
}

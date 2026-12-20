// Hand-written sample metadata layered over pipeline-generated velora.generated.json.
// Never hardcodes geometry, sizes, or floor-plan attributes that come from the JSON.

import type { OverlayTheme } from '../explorer/engine'
import type { ExplorerData, ExplorerUnit } from '../explorer/types'
import type { UnitStatus } from './filters'
import { formatViewDirection, strings } from './strings'
import rawGenerated from './velora.generated.json'

export interface VeloraTourHotspot {
  readonly targetRoomId: string
  readonly yaw: number
  readonly pitch: number
}

export interface VeloraTourRoom {
  readonly id: string
  readonly label: string
  readonly yaw: number
  readonly pitch: number
  readonly pano4k: string
  readonly pano6k: string
  readonly preview: string
  readonly hotspots: readonly VeloraTourHotspot[]
}

export interface VeloraGeneratedData extends ExplorerData {
  readonly velora: {
    readonly floor: number
    readonly facing: Readonly<Record<string, readonly string[]>>
  }
  readonly tour360: {
    readonly unitId: string
    readonly rooms: readonly VeloraTourRoom[]
  }
}

export interface VeloraUnitRecord extends ExplorerUnit {
  readonly status: UnitStatus
  readonly facing: readonly string[]
  readonly viewLabel: string
  readonly typeLabel: string
  readonly shortType: string
  readonly floorLabel: string
}

/** Sample availability status for the demo (labelled "Demo data – connect your price list"). */
const SAMPLE_STATUS: Readonly<Record<string, UnitStatus>> = {
  '601': 'available',
  '602': 'reserved',
  '603': 'available',
  '604': 'sold',
  '605': 'available',
  '606': 'available',
  '607': 'reserved',
  '608': 'available',
}

/** Architectural overlay fill colors per status in the 3D scene. */
export const STATUS_OVERLAY_COLORS: Readonly<Record<UnitStatus, string>> = {
  available: '#6b8a6d',
  reserved: '#c49648',
  sold: '#9a8e85',
}

/** Warm brass / ivory / ink overlay palette matching velora.css (opt-in for ExplorerEngine). */
export const VELORA_OVERLAY_THEME: Readonly<OverlayTheme> = {
  accent: '#a98445',
  accentLight: '#c8a35c',
  hoverEdge: '#fbf8f3',
  dim: '#5e574e',
}

/** Soft neutral grey tint applied to non-clickable floors in overview. */
export const VELORA_LOCKED_FLOOR_TINT = '#d6d2cb'

const generated = rawGenerated as unknown as VeloraGeneratedData

export const veloraExplorerData: ExplorerData = generated
export const veloraClickFloor: number = generated.velora.floor
export const veloraTour360 = generated.tour360
export const veloraBuildingName: string = generated.blocks[0]?.name ?? 'Velora Residence'

export const veloraUnits: readonly VeloraUnitRecord[] = generated.units.map((u) => {
  const status: UnitStatus = SAMPLE_STATUS[u.id] ?? 'available'
  const facing = generated.velora.facing[u.id] ?? []
  return {
    ...u,
    status,
    facing,
    viewLabel: formatViewDirection(facing),
    typeLabel: strings.unit.unitFullType(u.type, u.bedrooms),
    shortType: strings.unit.unitShortBedroom(u.bedrooms),
    floorLabel: strings.floorLabel(u.lvl),
  }
})

const unitMap = new Map<string, VeloraUnitRecord>(veloraUnits.map((u) => [u.id, u]))

export const getVeloraUnit = (id: string | null | undefined): VeloraUnitRecord | undefined =>
  id ? unitMap.get(id) : undefined

export const veloraAllUnitIds: ReadonlySet<string> = new Set(veloraUnits.map((u) => u.id))

export const veloraUnitColors: Readonly<Record<string, string>> = Object.fromEntries(
  veloraUnits.map((u) => [u.id, STATUS_OVERLAY_COLORS[u.status]]),
)

// Pure filter helpers for the Velora demo: no DOM, no three.js.
// Run `node src/velora/filters.check.mjs` to self-check (erasable TypeScript syntax only).

export const UNIT_STATUSES = ['available', 'reserved', 'sold'] as const
export type UnitStatus = (typeof UNIT_STATUSES)[number]

export interface VeloraFilterUnit {
  readonly id: string
  readonly area: number
  readonly bedrooms: number
  readonly status: UnitStatus
}

export interface VeloraFilter {
  /** Selected bedroom counts; empty = any. */
  readonly bedrooms: readonly number[]
  readonly areaMin: number
  readonly areaMax: number
  /** Selected availability statuses; empty = any. */
  readonly statuses: readonly UnitStatus[]
}

export interface VeloraFilterBounds {
  readonly areaMin: number
  readonly areaMax: number
  readonly bedrooms: readonly number[]
  readonly statuses: readonly UnitStatus[]
}

export const veloraFilterBounds = (units: readonly VeloraFilterUnit[]): VeloraFilterBounds => {
  const areas = units.map((u) => u.area)
  return {
    areaMin: areas.length ? Math.floor(Math.min(...areas)) : 0,
    areaMax: areas.length ? Math.ceil(Math.max(...areas)) : 0,
    bedrooms: [...new Set(units.map((u) => u.bedrooms))].sort((a, b) => a - b),
    statuses: [...UNIT_STATUSES],
  }
}

export const defaultVeloraFilter = (bounds: VeloraFilterBounds): VeloraFilter => ({
  bedrooms: [],
  areaMin: bounds.areaMin,
  areaMax: bounds.areaMax,
  statuses: [],
})

export const isVeloraFilterActive = (filter: VeloraFilter, bounds: VeloraFilterBounds): boolean =>
  filter.bedrooms.length > 0 ||
  filter.statuses.length > 0 ||
  filter.areaMin > bounds.areaMin ||
  filter.areaMax < bounds.areaMax

export const matchVeloraUnit = (unit: VeloraFilterUnit, filter: VeloraFilter): boolean =>
  (filter.bedrooms.length === 0 || filter.bedrooms.includes(unit.bedrooms)) &&
  (filter.statuses.length === 0 || filter.statuses.includes(unit.status)) &&
  unit.area >= filter.areaMin &&
  unit.area <= filter.areaMax

export const compareVeloraUnits = (a: VeloraFilterUnit, b: VeloraFilterUnit): number =>
  a.id.localeCompare(b.id, undefined, { numeric: true })

export const sortVeloraUnits = <T extends VeloraFilterUnit>(units: readonly T[]): T[] =>
  [...units].sort(compareVeloraUnits)

export const applyVeloraFilter = <T extends VeloraFilterUnit>(
  units: readonly T[],
  filter: VeloraFilter,
): T[] => sortVeloraUnits(units.filter((u) => matchVeloraUnit(u, filter)))

export const toggleFilterItem = <T>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value]

export const clampAreaRange = (min: number, max: number, moved: 'min' | 'max'): [number, number] =>
  moved === 'min' ? [Math.min(min, max), max] : [min, Math.max(min, max)]

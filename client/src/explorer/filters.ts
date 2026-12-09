// Pure filter helpers for the explorer: no DOM, no three.js. Run `node src/explorer/filters.check.mjs` to self-check.
// Only erasable TypeScript syntax here, so Node can run this file directly.

export interface FilterUnit {
  id: string
  block: string
  lvl: number
  area: number
  bedrooms: number
}

export interface UnitFilter {
  /** Selected bedroom counts; empty = any. */
  bedrooms: number[]
  areaMin: number
  areaMax: number
  lvlMin: number
  lvlMax: number
  /** Selected block ids; empty = any. */
  blocks: string[]
}

export interface FilterBounds {
  areaMin: number
  areaMax: number
  lvlMin: number
  lvlMax: number
  bedrooms: number[]
  blocks: string[]
}

export const filterBounds = (units: readonly FilterUnit[]): FilterBounds => {
  const areas = units.map((u) => u.area)
  const lvls = units.map((u) => u.lvl)
  return {
    areaMin: areas.length ? Math.floor(Math.min(...areas)) : 0,
    areaMax: areas.length ? Math.ceil(Math.max(...areas)) : 0,
    lvlMin: lvls.length ? Math.min(...lvls) : 0,
    lvlMax: lvls.length ? Math.max(...lvls) : 0,
    bedrooms: [...new Set(units.map((u) => u.bedrooms))].sort((a, b) => a - b),
    blocks: [...new Set(units.map((u) => u.block))].sort(),
  }
}

export const defaultFilter = (bounds: FilterBounds): UnitFilter => ({
  bedrooms: [],
  areaMin: bounds.areaMin,
  areaMax: bounds.areaMax,
  lvlMin: bounds.lvlMin,
  lvlMax: bounds.lvlMax,
  blocks: [],
})

export const isFilterActive = (filter: UnitFilter, bounds: FilterBounds): boolean =>
  filter.bedrooms.length > 0 ||
  filter.blocks.length > 0 ||
  filter.areaMin > bounds.areaMin ||
  filter.areaMax < bounds.areaMax ||
  filter.lvlMin > bounds.lvlMin ||
  filter.lvlMax < bounds.lvlMax

export const matchUnit = (unit: FilterUnit, filter: UnitFilter): boolean =>
  (filter.bedrooms.length === 0 || filter.bedrooms.includes(unit.bedrooms)) &&
  (filter.blocks.length === 0 || filter.blocks.includes(unit.block)) &&
  unit.area >= filter.areaMin &&
  unit.area <= filter.areaMax &&
  unit.lvl >= filter.lvlMin &&
  unit.lvl <= filter.lvlMax

/** Order used by the results list: block, then floor, then unit id. */
export const compareUnits = (a: FilterUnit, b: FilterUnit): number =>
  a.block.localeCompare(b.block) || a.lvl - b.lvl || a.id.localeCompare(b.id, undefined, { numeric: true })

export const sortUnits = <T extends FilterUnit>(units: readonly T[]): T[] => [...units].sort(compareUnits)

export const applyFilter = <T extends FilterUnit>(units: readonly T[], filter: UnitFilter): T[] =>
  sortUnits(units.filter((u) => matchUnit(u, filter)))

/** Toggles a value in a list without mutating it. */
export const toggleValue = <T>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value]

/** Keeps min <= max after one of them moved; `moved` says which handle the visitor is dragging. */
export const clampRange = (min: number, max: number, moved: 'min' | 'max'): [number, number] =>
  moved === 'min' ? [Math.min(min, max), max] : [min, Math.max(min, max)]

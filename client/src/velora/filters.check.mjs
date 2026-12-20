// Self-check for src/velora/filters.ts: node src/velora/filters.check.mjs
import assert from 'node:assert/strict'
import {
  UNIT_STATUSES,
  applyVeloraFilter,
  clampAreaRange,
  compareVeloraUnits,
  defaultVeloraFilter,
  isVeloraFilterActive,
  matchVeloraUnit,
  sortVeloraUnits,
  toggleFilterItem,
  veloraFilterBounds,
} from './filters.ts'

const units = [
  { id: '608', area: 1425, bedrooms: 2, status: 'available' },
  { id: '601', area: 1070, bedrooms: 1, status: 'available' },
  { id: '604', area: 855, bedrooms: 1, status: 'sold' },
  { id: '607', area: 1575, bedrooms: 2, status: 'reserved' },
  { id: '603', area: 1235, bedrooms: 2, status: 'available' },
  { id: '602', area: 1285, bedrooms: 2, status: 'reserved' },
  { id: '605', area: 890, bedrooms: 1, status: 'available' },
  { id: '606', area: 875, bedrooms: 1, status: 'available' },
]

const bounds = veloraFilterBounds(units)
assert.deepEqual(bounds, {
  areaMin: 855,
  areaMax: 1575,
  bedrooms: [1, 2],
  statuses: [...UNIT_STATUSES],
})

const all = defaultVeloraFilter(bounds)
assert.equal(isVeloraFilterActive(all, bounds), false)
assert.equal(applyVeloraFilter(units, all).length, units.length, 'default filter keeps all units')

// Numeric-aware ordering
assert.deepEqual(
  sortVeloraUnits(units).map((u) => u.id),
  ['601', '602', '603', '604', '605', '606', '607', '608'],
)
assert.ok(compareVeloraUnits(units[0], units[1]) > 0)

const patch = (p) => ({ ...all, ...p })

// Bedrooms
assert.deepEqual(applyVeloraFilter(units, patch({ bedrooms: [1] })).map((u) => u.id), ['601', '604', '605', '606'])
assert.deepEqual(applyVeloraFilter(units, patch({ bedrooms: [2] })).map((u) => u.id), ['602', '603', '607', '608'])
assert.deepEqual(applyVeloraFilter(units, patch({ bedrooms: [1, 2] })).length, 8)

// Status
assert.deepEqual(applyVeloraFilter(units, patch({ statuses: ['available'] })).map((u) => u.id), ['601', '603', '605', '606', '608'])
assert.deepEqual(applyVeloraFilter(units, patch({ statuses: ['reserved'] })).map((u) => u.id), ['602', '607'])
assert.deepEqual(applyVeloraFilter(units, patch({ statuses: ['sold'] })).map((u) => u.id), ['604'])
assert.deepEqual(applyVeloraFilter(units, patch({ statuses: ['reserved', 'sold'] })).map((u) => u.id), ['602', '604', '607'])

// Size range (inclusive edges + combined)
assert.deepEqual(applyVeloraFilter(units, patch({ areaMin: 1200, areaMax: 1500 })).map((u) => u.id), ['602', '603', '608'])
assert.equal(matchVeloraUnit(units[2], patch({ areaMin: 855, areaMax: 855 })), true)
assert.equal(matchVeloraUnit(units[2], patch({ areaMin: 856 })), false)
assert.deepEqual(
  applyVeloraFilter(units, patch({ bedrooms: [2], statuses: ['available'], areaMin: 1200, areaMax: 1300 })).map((u) => u.id),
  ['603'],
)
assert.equal(applyVeloraFilter(units, patch({ bedrooms: [2], statuses: ['sold'] })).length, 0)

// Active checks
assert.equal(isVeloraFilterActive(patch({ bedrooms: [1] }), bounds), true)
assert.equal(isVeloraFilterActive(patch({ statuses: ['available'] }), bounds), true)
assert.equal(isVeloraFilterActive(patch({ areaMin: 900 }), bounds), true)
assert.equal(isVeloraFilterActive(patch({ areaMax: 1400 }), bounds), true)

// Helpers
assert.deepEqual(toggleFilterItem(['available', 'reserved'], 'reserved'), ['available'])
assert.deepEqual(toggleFilterItem(['available'], 'sold'), ['available', 'sold'])
assert.deepEqual(clampAreaRange(1400, 1200, 'min'), [1200, 1200])
assert.deepEqual(clampAreaRange(1400, 1200, 'max'), [1400, 1400])
assert.deepEqual(clampAreaRange(900, 1200, 'min'), [900, 1200])
assert.deepEqual(veloraFilterBounds([]), { areaMin: 0, areaMax: 0, bedrooms: [], statuses: [...UNIT_STATUSES] })

// Input array is never mutated
const originalOrder = units.map((u) => u.id)
applyVeloraFilter(units, all)
assert.deepEqual(units.map((u) => u.id), originalOrder)

console.log('velora/filters.check.mjs: all assertions passed')

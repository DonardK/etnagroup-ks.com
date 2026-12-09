// Self-check for filters.ts: node src/explorer/filters.check.mjs   (Node 22.18+ strips the types itself)
import assert from 'node:assert/strict'
import {
  applyFilter, clampRange, compareUnits, defaultFilter, filterBounds, isFilterActive, matchUnit, sortUnits, toggleValue,
} from './filters.ts'

const units = [
  { id: 'B-1-02', block: 'B', lvl: 1, area: 84.34, bedrooms: 2 },
  { id: 'A-3-04', block: 'A', lvl: 3, area: 74.4, bedrooms: 2 },
  { id: 'A-0-01', block: 'A', lvl: 0, area: 66.39, bedrooms: 1 },
  { id: 'A-3-10', block: 'A', lvl: 3, area: 108.4, bedrooms: 3 },
  { id: 'A-3-02', block: 'A', lvl: 3, area: 114, bedrooms: 3 },
  { id: 'B-7-01', block: 'B', lvl: 7, area: 53.35, bedrooms: 1 },
]

const bounds = filterBounds(units)
assert.deepEqual(bounds, { areaMin: 53, areaMax: 114, lvlMin: 0, lvlMax: 7, bedrooms: [1, 2, 3], blocks: ['A', 'B'] })

const all = defaultFilter(bounds)
assert.equal(isFilterActive(all, bounds), false)
assert.equal(applyFilter(units, all).length, units.length, 'default filter keeps everything')

// sorted by block, floor, then id (numeric aware)
assert.deepEqual(sortUnits(units).map((u) => u.id), ['A-0-01', 'A-3-02', 'A-3-04', 'A-3-10', 'B-1-02', 'B-7-01'])
assert.ok(compareUnits(units[0], units[1]) > 0)

const f = (patch) => ({ ...all, ...patch })
assert.deepEqual(applyFilter(units, f({ bedrooms: [3] })).map((u) => u.id), ['A-3-02', 'A-3-10'])
assert.deepEqual(applyFilter(units, f({ bedrooms: [1, 3] })).length, 4)
assert.deepEqual(applyFilter(units, f({ blocks: ['B'] })).map((u) => u.id), ['B-1-02', 'B-7-01'])
assert.deepEqual(applyFilter(units, f({ areaMin: 70, areaMax: 90 })).map((u) => u.id), ['A-3-04', 'B-1-02'])
assert.deepEqual(applyFilter(units, f({ lvlMin: 3, lvlMax: 3 })).map((u) => u.id), ['A-3-02', 'A-3-04', 'A-3-10'])
assert.deepEqual(applyFilter(units, f({ lvlMin: 1, lvlMax: 7, bedrooms: [1], blocks: ['B'] })).map((u) => u.id), ['B-7-01'])
assert.equal(applyFilter(units, f({ areaMin: 200, areaMax: 300 })).length, 0)

// inclusive edges
assert.equal(matchUnit(units[1], f({ areaMin: 74.4, areaMax: 74.4 })), true)
assert.equal(matchUnit(units[1], f({ areaMin: 74.41 })), false)

assert.equal(isFilterActive(f({ bedrooms: [2] }), bounds), true)
assert.equal(isFilterActive(f({ areaMax: 100 }), bounds), true)
assert.equal(isFilterActive(f({ lvlMin: 1 }), bounds), true)
assert.equal(isFilterActive(f({ blocks: ['A'] }), bounds), true)

// helpers
assert.deepEqual(toggleValue([1, 2], 2), [1])
assert.deepEqual(toggleValue([1], 3), [1, 3])
assert.deepEqual(clampRange(80, 60, 'min'), [60, 60])
assert.deepEqual(clampRange(80, 60, 'max'), [80, 80])
assert.deepEqual(clampRange(50, 60, 'min'), [50, 60])
assert.deepEqual(filterBounds([]), { areaMin: 0, areaMax: 0, lvlMin: 0, lvlMax: 0, bedrooms: [], blocks: [] })

// input array is never mutated
const copy = units.map((u) => u.id)
applyFilter(units, all)
assert.deepEqual(units.map((u) => u.id), copy)

console.log('filters.check.mjs: all assertions passed')

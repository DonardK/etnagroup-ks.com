import { useId, useRef, type KeyboardEvent } from 'react'
import { useExplorerLanguage } from '../strings'
import { clampRange, defaultFilter, isFilterActive, toggleValue, type FilterBounds, type UnitFilter } from '../filters'
import { formatArea, levelLabel } from '../labels'
import type { ExplorerUnit } from '../types'

interface Props {
  bounds: FilterBounds
  filter: UnitFilter
  onChange: (filter: UnitFilter) => void
  total: number
  results: ExplorerUnit[]
  selectedId: string | null
  onSelect: (id: string) => void
  onPreview: (id: string | null) => void
}

const Range = ({ label, value, min, max, onChange, display }: {
  label: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  display: string
}) => {
  const id = useId()
  return (
    <div>
      <div className="flex items-baseline justify-between text-[11px] font-medium text-[#657432]/80">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="font-semibold text-[#657432]">
          {display}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="ex-range ex-focus"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}

export const FilterPanel = ({ bounds, filter, onChange, total, results, selectedId, onSelect, onPreview }: Props) => {
  const { t } = useExplorerLanguage()
  const ex = t.explorer
  const listRef = useRef<HTMLUListElement>(null)
  const active = isFilterActive(filter, bounds)
  const patch = (p: Partial<UnitFilter>) => onChange({ ...filter, ...p })

  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return
    const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    if (!buttons.length) return
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
    let next = i
    if (e.key === 'ArrowDown') next = Math.min(buttons.length - 1, i + 1)
    else if (e.key === 'ArrowUp') next = Math.max(0, i - 1)
    else if (e.key === 'Home') next = 0
    else next = buttons.length - 1
    e.preventDefault()
    buttons[next]?.focus()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="ex-scroll shrink-0 space-y-3 overflow-y-auto px-4 pb-3 pt-1">
        <fieldset>
          <legend className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider">{ex.filters.bedrooms}</legend>
          <div className="flex flex-wrap gap-1.5">
            {bounds.bedrooms.map((n) => (
              <button
                key={n}
                type="button"
                className="ex-chip ex-focus"
                aria-pressed={filter.bedrooms.includes(n)}
                aria-label={ex.bedrooms(n)}
                onClick={() => patch({ bedrooms: toggleValue(filter.bedrooms, n) })}
              >
                {n}
              </button>
            ))}
          </div>
        </fieldset>

        {bounds.blocks.length > 1 && (
          <fieldset>
            <legend className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider">{ex.filters.block}</legend>
            <div className="flex flex-wrap gap-1.5">
              {bounds.blocks.map((b) => (
                <button
                  key={b}
                  type="button"
                  className="ex-chip ex-focus"
                  aria-pressed={filter.blocks.includes(b)}
                  aria-label={t.group.block(b)}
                  onClick={() => patch({ blocks: toggleValue(filter.blocks, b) })}
                >
                  {b}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset className="space-y-1">
          <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wider">{ex.filters.area}</legend>
          <Range
            label={ex.filters.areaMin}
            value={filter.areaMin}
            min={bounds.areaMin}
            max={bounds.areaMax}
            display={`${filter.areaMin} m²`}
            onChange={(v) => {
              const [lo, hi] = clampRange(v, filter.areaMax, 'min')
              patch({ areaMin: lo, areaMax: hi })
            }}
          />
          <Range
            label={ex.filters.areaMax}
            value={filter.areaMax}
            min={bounds.areaMin}
            max={bounds.areaMax}
            display={`${filter.areaMax} m²`}
            onChange={(v) => {
              const [lo, hi] = clampRange(filter.areaMin, v, 'max')
              patch({ areaMin: lo, areaMax: hi })
            }}
          />
        </fieldset>

        {bounds.lvlMax > bounds.lvlMin && (
          <fieldset className="space-y-1">
            <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wider">{ex.filters.floor}</legend>
            <Range
              label={ex.filters.floorMin}
              value={filter.lvlMin}
              min={bounds.lvlMin}
              max={bounds.lvlMax}
              display={levelLabel(filter.lvlMin, t)}
              onChange={(v) => {
                const [lo, hi] = clampRange(v, filter.lvlMax, 'min')
                patch({ lvlMin: lo, lvlMax: hi })
              }}
            />
            <Range
              label={ex.filters.floorMax}
              value={filter.lvlMax}
              min={bounds.lvlMin}
              max={bounds.lvlMax}
              display={levelLabel(filter.lvlMax, t)}
              onChange={(v) => {
                const [lo, hi] = clampRange(filter.lvlMin, v, 'max')
                patch({ lvlMin: lo, lvlMax: hi })
              }}
            />
          </fieldset>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#657432]/15 px-4 py-2">
        <h3 className="text-sm font-bold" id="ex-results-title" aria-live="polite">
          {ex.filters.count(results.length, total)}
        </h3>
        {active && (
          <button
            type="button"
            className="ex-focus rounded-full px-2.5 py-1 text-xs font-semibold underline-offset-2 hover:underline"
            onClick={() => onChange(defaultFilter(bounds))}
          >
            {ex.filters.reset}
          </button>
        )}
      </div>

      {results.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-[#657432]/80">{ex.filters.none}</p>
      ) : (
        <ul
          ref={listRef}
          aria-labelledby="ex-results-title"
          onKeyDown={onListKey}
          onMouseLeave={() => onPreview(null)}
          className="ex-scroll min-h-0 flex-1 divide-y divide-[#657432]/10 overflow-y-auto border-t border-[#657432]/10 pb-2"
        >
          {results.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                aria-current={u.id === selectedId ? 'true' : undefined}
                onClick={() => onSelect(u.id)}
                onMouseEnter={() => onPreview(u.id)}
                onFocus={() => onPreview(u.id)}
                onBlur={() => onPreview(null)}
                className={`ex-focus flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-[#657432]/10 focus-visible:bg-[#657432]/10 ${
                  u.id === selectedId ? 'bg-[#657432]/15' : ''
                }`}
              >
                <span className="w-[4.2rem] shrink-0 text-sm font-bold tabular-nums">{u.id}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">{ex.bedrooms(u.bedrooms)}</span>
                  <span className="block truncate text-[11px] text-[#657432]/80">
                    {levelLabel(u.lvl, t)} · {formatArea(u.area)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="sr-only">{ex.filters.resultsHint}</p>
    </div>
  )
}

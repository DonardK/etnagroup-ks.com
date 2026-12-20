import { useId } from 'react'
import type { VeloraUnitRecord } from './data'
import {
  clampAreaRange,
  toggleFilterItem,
  type UnitStatus,
  type VeloraFilter,
  type VeloraFilterBounds,
} from './filters'
import { strings } from './strings'

interface VeloraFilterPanelProps {
  readonly bounds: VeloraFilterBounds
  readonly filter: VeloraFilter
  readonly isActive: boolean
  readonly total: number
  readonly floor: number
  readonly results: readonly VeloraUnitRecord[]
  readonly selectedId: string | null
  readonly onChange: (next: VeloraFilter, debounceTrack?: boolean) => void
  readonly onReset: () => void
  readonly onSelect: (id: string) => void
  readonly onPreview: (id: string | null) => void
}

export const VeloraFilterPanel = ({
  bounds,
  filter,
  isActive,
  total,
  floor,
  results,
  selectedId,
  onChange,
  onReset,
  onSelect,
  onPreview,
}: VeloraFilterPanelProps) => {
  const minSliderId = useId()
  const maxSliderId = useId()
  const f = strings.filters

  const toggleBedroom = (count: number) => {
    onChange({ ...filter, bedrooms: toggleFilterItem(filter.bedrooms, count) })
  }

  const toggleStatus = (status: UnitStatus) => {
    onChange({ ...filter, statuses: toggleFilterItem(filter.statuses, status) })
  }

  const updateArea = (value: number, moved: 'min' | 'max') => {
    const [areaMin, areaMax] =
      moved === 'min'
        ? clampAreaRange(value, filter.areaMax, 'min')
        : clampAreaRange(filter.areaMin, value, 'max')
    onChange({ ...filter, areaMin, areaMax }, true)
  }

  return (
    <div>
      <div className="vl-demo-badge">
        <span className="vl-demo-badge-dot" aria-hidden="true" />
        <span>{strings.demoBadge}</span>
      </div>

      {/* Bedrooms */}
      <div className="vl-section">
        <div className="vl-section-head">
          <span className="vl-section-label">{f.bedroomsLabel}</span>
        </div>
        <div className="vl-chips" role="group" aria-label={f.bedroomsLabel}>
          {bounds.bedrooms.map((count) => {
            const pressed = filter.bedrooms.includes(count)
            return (
              <button
                key={count}
                type="button"
                className="vl-chip"
                aria-pressed={pressed}
                onClick={() => toggleBedroom(count)}
              >
                {f.bedroomChip(count)}
              </button>
            )
          })}
          <button
            type="button"
            className="vl-chip"
            disabled
            aria-disabled="true"
            title={f.penthouseHint}
          >
            <span>{f.penthouseChip}</span>
            <span className="vl-chip-hint">{f.penthouseHint}</span>
          </button>
        </div>
      </div>

      {/* Size range (sq ft) */}
      {bounds.areaMax > bounds.areaMin && (
        <div className="vl-section">
          <div className="vl-section-head">
            <span className="vl-section-label">{f.sizeLabel}</span>
            <span className="vl-section-value">
              {strings.formatSqft(filter.areaMin)} – {strings.formatSqft(filter.areaMax)}
            </span>
          </div>
          <div className="vl-ranges">
            <div className="vl-range-row">
              <label htmlFor={minSliderId} className="vl-range-label">
                Min
              </label>
              <input
                id={minSliderId}
                type="range"
                className="vl-range"
                min={bounds.areaMin}
                max={bounds.areaMax}
                step={1}
                value={filter.areaMin}
                aria-label={f.sizeMinLabel}
                aria-valuetext={strings.formatSqft(filter.areaMin)}
                onChange={(e) => updateArea(Number(e.target.value), 'min')}
              />
            </div>
            <div className="vl-range-row">
              <label htmlFor={maxSliderId} className="vl-range-label">
                Max
              </label>
              <input
                id={maxSliderId}
                type="range"
                className="vl-range"
                min={bounds.areaMin}
                max={bounds.areaMax}
                step={1}
                value={filter.areaMax}
                aria-label={f.sizeMaxLabel}
                aria-valuetext={strings.formatSqft(filter.areaMax)}
                onChange={(e) => updateArea(Number(e.target.value), 'max')}
              />
            </div>
          </div>
        </div>
      )}

      {/* Status */}
      <div className="vl-section">
        <div className="vl-section-head">
          <span className="vl-section-label">{f.statusLabel}</span>
        </div>
        <div className="vl-chips" role="group" aria-label={f.statusLabel}>
          {bounds.statuses.map((status) => {
            const pressed = filter.statuses.includes(status)
            return (
              <button
                key={status}
                type="button"
                className="vl-chip"
                aria-pressed={pressed}
                onClick={() => toggleStatus(status)}
              >
                <span className="vl-dot" data-status={status} aria-hidden="true" />
                <span>{strings.status[status]}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Matching residences */}
      <div className="vl-section">
        <div className="vl-section-head">
          <span className="vl-section-label">{f.resultsCount(results.length, total, floor)}</span>
          {isActive && (
            <button type="button" className="vl-link-btn" onClick={onReset}>
              {f.resetButton}
            </button>
          )}
        </div>

        {results.length === 0 ? (
          <div className="vl-empty" role="status">
            <p className="vl-empty-title">{f.emptyTitle}</p>
            <p className="vl-empty-body">{f.emptyBody}</p>
            <button type="button" className="vl-btn-secondary" onClick={onReset}>
              {f.resetButton}
            </button>
          </div>
        ) : (
          <ul className="vl-list">
            {results.map((unit) => (
              <li key={unit.id}>
                <button
                  type="button"
                  className="vl-unit-row"
                  data-selected={selectedId === unit.id}
                  onClick={() => onSelect(unit.id)}
                  onMouseEnter={() => onPreview(unit.id)}
                  onMouseLeave={() => onPreview(null)}
                  onFocus={() => onPreview(unit.id)}
                  onBlur={() => onPreview(null)}
                >
                  <span className="vl-unit-row-left">
                    <span className="vl-unit-row-id">
                      <span>{strings.unit.title(unit.id)}</span>
                      {unit.tourId && <span className="vl-tour-tag">{f.tourBadge}</span>}
                    </span>
                    <span className="vl-unit-row-meta">
                      {unit.shortType} · {strings.formatSqft(unit.area)}
                    </span>
                  </span>
                  <span className="vl-status-pill" data-status={unit.status}>
                    <span className="vl-dot" data-status={unit.status} aria-hidden="true" />
                    <span>{strings.status[unit.status]}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

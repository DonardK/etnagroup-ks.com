import { Link } from 'react-router-dom'
import type { VeloraUnitRecord } from './data'
import { strings } from './strings'

interface VeloraUnitCardProps {
  readonly unit: VeloraUnitRecord
  readonly tourHref: string
  readonly showBackButton?: boolean
  readonly onBack: () => void
  readonly onOpenTour360: () => void
  readonly onCtaClick: () => void
}

export const VeloraUnitCard = ({
  unit,
  tourHref,
  showBackButton = true,
  onBack,
  onOpenTour360,
  onCtaClick,
}: VeloraUnitCardProps) => {
  const u = strings.unit

  return (
    <div>
      {showBackButton && (
        <div className="vl-unit-top">
          <button type="button" className="vl-back-btn" onClick={onBack}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M10 3.5L5.5 8L10 12.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>{u.backToList}</span>
          </button>
        </div>
      )}

      <div className="vl-unit-heading-row">
        <h2 className="vl-unit-heading">{u.title(unit.id)}</h2>
        <span className="vl-status-pill" data-status={unit.status}>
          <span className="vl-dot" data-status={unit.status} aria-hidden="true" />
          <span>{strings.status[unit.status]}</span>
        </span>
      </div>

      <div className="vl-demo-badge">
        <span className="vl-demo-badge-dot" aria-hidden="true" />
        <span>{strings.demoBadge}</span>
      </div>

      <dl className="vl-specs">
        <div className="vl-spec vl-spec-full">
          <dt>{u.typeLabel}</dt>
          <dd>{unit.typeLabel}</dd>
        </div>
        <div className="vl-spec">
          <dt>{u.sizeLabel}</dt>
          <dd>{strings.formatSqft(unit.area)}</dd>
        </div>
        <div className="vl-spec">
          <dt>{u.floorLabel}</dt>
          <dd>{unit.floorLabel}</dd>
        </div>
        <div className="vl-spec vl-spec-full">
          <dt>{u.viewLabel}</dt>
          <dd>{unit.viewLabel}</dd>
        </div>
        <div className="vl-spec vl-spec-full">
          <dt>{u.statusLabel}</dt>
          <dd>{strings.status[unit.status]}</dd>
        </div>
      </dl>

      {unit.tourId && (
        <div className="vl-section">
          <Link to={tourHref} onClick={onOpenTour360} className="vl-btn-primary">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
              <ellipse cx="12" cy="12" rx="4.5" ry="9" stroke="currentColor" strokeWidth="1.4" />
              <path d="M3.5 12h17" stroke="currentColor" strokeWidth="1.4" />
            </svg>
            <span>{u.openTour360}</span>
          </Link>
        </div>
      )}

      <a
        href={strings.ctaHref}
        data-track-skip
        onClick={onCtaClick}
        className="vl-cta"
      >
        {strings.ctaLabel}
      </a>
    </div>
  )
}

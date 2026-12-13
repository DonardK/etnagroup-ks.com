import type { PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { getTour, getTourByPdfPath, tourPath } from '../../data/tours'
import { inferApartmentType } from '../../data/apartmentCatalog'
import { useExplorerLanguage } from '../strings'
import { pdfUrl } from '../../utils/assetUrl'
import { WHATSAPP_NUMBER, getBlock } from '../data'
import { formatArea, levelLabel } from '../labels'
import type { ExplorerUnit } from '../types'
import { BalconyIcon, ChatIcon, ChevronLeftIcon, CloseIcon, PdfIcon, Rotate360Icon, ShareIcon, WhatsAppIcon } from './icons'

interface Props {
  unit: ExplorerUnit
  onClose: () => void
  onBalcony: () => void
  onShare: () => void
  /** Phone bottom sheet: a compact peek that expands on tap or drag. Omit for the desktop side card. */
  sheet?: { open: boolean; onToggle: () => void; onDragStart: (e: ReactPointerEvent) => void }
}

const action =
  'ex-focus inline-flex items-center justify-center gap-2 rounded-full border border-[#657432]/30 px-3.5 py-2 text-sm font-semibold transition-colors hover:bg-[#657432]/10'
const primary =
  'ex-focus inline-flex items-center justify-center gap-2 rounded-full bg-[#657432] px-4 py-2.5 text-sm font-semibold text-[#F8F2DD] transition-colors hover:bg-[#55632a]'

export const UnitCard = ({ unit, onClose, onBalcony, onShare, sheet }: Props) => {
  const { t } = useExplorerLanguage()
  const ex = t.explorer
  const tour = getTour(unit.tourId ?? undefined) ?? getTourByPdfPath(unit.pdfPath)
  const block = getBlock(unit.block)
  const whatsapp = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    ex.actions.whatsappMessage(unit.id, String(unit.area)),
  )}`

  const specs: [string, string][] = [
    [ex.areaLabel, formatArea(unit.area)],
    [ex.filters.bedrooms, String(unit.bedrooms)],
    [ex.floorLabel, levelLabel(unit.lvl, t)],
    // unit.type is the internal layout id (L09, LA82_3): show the buyer-facing type (2+1) instead
    [ex.layoutLabel, inferApartmentType(unit.pdfPath) ?? `${unit.bedrooms}+1`],
  ]

  const peek = !!sheet && !sheet.open

  return (
    <section aria-labelledby="ex-unit-title" className="flex max-h-full min-h-0 flex-col">
      {sheet && (
        <button
          type="button"
          onClick={sheet.onToggle}
          onPointerDown={sheet.onDragStart}
          aria-expanded={sheet.open}
          aria-label={sheet.open ? ex.actions.sheetCollapse : ex.actions.sheetExpand}
          className="ex-focus flex w-full shrink-0 touch-none justify-center pb-1 pt-2.5"
        >
          <span className="h-1.5 w-11 rounded-full bg-[#657432]/35" aria-hidden="true" />
        </button>
      )}
      <div className={`flex items-start justify-between gap-3 px-5 pb-3 ${sheet ? 'pt-1' : 'pt-4'}`}>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#657432]/80">
            {block?.name ?? t.group.block(unit.block)} · {levelLabel(unit.lvl, t)}
          </p>
          <h2 id="ex-unit-title" className={`font-bold leading-tight tracking-tight ${peek ? 'text-xl' : 'text-2xl'}`}>
            <span className="sr-only">{ex.unitLabel} </span>
            {unit.id}
          </h2>
        </div>
        <button type="button" onClick={onClose} aria-label={ex.actions.close} title={ex.actions.close} className="ex-tool ex-focus -mr-2 -mt-1 shrink-0">
          <CloseIcon />
        </button>
      </div>

      {peek && (
        <div className="px-5 pb-4">
          <p className="text-sm font-semibold">
            {formatArea(unit.area)} · {ex.bedrooms(unit.bedrooms)}
          </p>
          <div className="mt-3 flex gap-2">
            {tour && (
              <Link to={tourPath(tour, tour.rooms[0]?.id)} className={`${primary} min-w-0 flex-1`}>
                <Rotate360Icon />
                {ex.actions.open360}
              </Link>
            )}
            <button type="button" onClick={sheet?.onToggle} className={`${action} ${tour ? '' : 'flex-1'}`}>
              {ex.actions.details}
              <span className="rotate-90" aria-hidden="true">
                <ChevronLeftIcon />
              </span>
            </button>
          </div>
        </div>
      )}

      <div className={`ex-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-5 ${peek ? 'hidden' : ''}`}>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-[#657432]/[0.07] p-3.5">
          {specs.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-[#657432]/70">{label}</dt>
              <dd className="text-base font-bold">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 flex flex-col gap-2">
          {tour ? (
            <Link to={tourPath(tour, tour.rooms[0]?.id)} className={primary}>
              <Rotate360Icon />
              {ex.actions.open360}
            </Link>
          ) : (
            <p className="rounded-2xl border border-dashed border-[#657432]/30 px-3.5 py-2.5 text-sm text-[#657432]/85">
              {ex.actions.soon360}
            </p>
          )}

          {unit.balcony && (
            <button type="button" onClick={onBalcony} className={action}>
              <BalconyIcon />
              {ex.actions.balcony}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <a href={encodeURI(pdfUrl(unit.pdfPath))} target="_blank" rel="noopener noreferrer" className={action}>
              <PdfIcon />
              {ex.actions.planPdf}
            </a>
            <Link to="/kontakt" className={action}>
              <ChatIcon />
              {ex.actions.contact}
            </Link>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={action}>
              <WhatsAppIcon />
              {ex.actions.whatsapp}
            </a>
            <button type="button" onClick={onShare} className={action}>
              <ShareIcon />
              {ex.actions.share}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="ex-focus mt-1 self-center rounded-full px-3 py-1.5 text-sm font-semibold underline-offset-2 hover:underline"
          >
            {ex.actions.backToBuilding}
          </button>
        </div>
      </div>
    </section>
  )
}

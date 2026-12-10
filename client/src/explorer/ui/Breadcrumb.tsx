import { Fragment } from 'react'
import { useExplorerLanguage } from '../strings'
import { getBlock } from '../data'
import { levelLabel } from '../labels'
import type { ExplorerUnit } from '../types'
import { ChevronRightIcon } from './icons'

interface Props {
  unit: ExplorerUnit | null
  balcony: boolean
  onOverview: () => void
  onBlock: (block: string) => void
  onFloor: (block: string, lvl: number) => void
  onUnit: () => void
}

const crumb = 'ex-focus rounded-md px-1.5 py-0.5 transition-colors hover:bg-[#657432]/10'

export const Breadcrumb = ({ unit, balcony, onOverview, onBlock, onFloor, onUnit }: Props) => {
  const { t } = useExplorerLanguage()
  const items: { key: string; label: string; onClick: () => void; current: boolean }[] = [
    { key: 'root', label: t.explorer.name, onClick: onOverview, current: !unit },
  ]
  if (unit) {
    items.push(
      { key: 'block', label: getBlock(unit.block)?.name ?? t.group.block(unit.block), onClick: () => onBlock(unit.block), current: false },
      { key: 'floor', label: levelLabel(unit.lvl, t), onClick: () => onFloor(unit.block, unit.lvl), current: false },
      { key: 'unit', label: unit.id, onClick: onUnit, current: !balcony },
    )
  }
  return (
    <nav aria-label={t.explorer.breadcrumb} className="min-w-0">
      <ol className="ex-noscroll flex items-center gap-0.5 overflow-x-auto whitespace-nowrap text-[13px] font-semibold">
        {items.map((item, i) => (
          <Fragment key={item.key}>
            {i > 0 && (
              <li aria-hidden="true" className="shrink-0 text-[#657432]/50">
                <ChevronRightIcon />
              </li>
            )}
            <li className="shrink-0">
              <button type="button" onClick={item.onClick} aria-current={item.current ? 'page' : undefined} className={`${crumb} ${item.current ? 'text-[#3f4a1f]' : ''}`}>
                {item.label}
              </button>
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  )
}

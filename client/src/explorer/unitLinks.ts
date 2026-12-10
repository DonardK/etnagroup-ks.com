// Deep links from the Elsa block pages into the 3D explorer. Loaded only by those pages.
// Apartments on the block pages are layouts (one PDF per layout), not numbered units, so a layout is matched to
// explorer units ONLY through the contract field `unit.pdfPath`, which must equal the catalog pdfPath exactly.
// Nothing is guessed: no matching unit means no link.
import { units } from '../data/explorer.generated.json'
import { EXPLORER_PATH } from './teaser'

export interface ExplorerLink {
  to: string
  /** Number of explorer units that share this layout. */
  count: number
}

interface MatchUnit {
  id: string
  block: string
  area: number
  pdfPath: string
}

const byPdf = new Map<string, MatchUnit[]>()
for (const u of units as MatchUnit[]) {
  const list = byPdf.get(u.pdfPath)
  if (list) list.push(u)
  else byPdf.set(u.pdfPath, [u])
}

/**
 * One unit with this layout: straight to that unit.
 * Several: the explorer opened on that block with the area filter set to the layout's area (query read by the explorer).
 */
export const explorerLinkForPdf = (pdfPath: string): ExplorerLink | null => {
  const list = byPdf.get(pdfPath)
  if (!list || list.length === 0) return null
  if (list.length === 1) return { to: `${EXPLORER_PATH}/${encodeURIComponent(list[0].id)}`, count: 1 }
  const blocks = [...new Set(list.map((u) => u.block))]
  const params = new URLSearchParams()
  if (blocks.length === 1) params.set('block', blocks[0])
  params.set('area', String(list[0].area))
  return { to: `${EXPLORER_PATH}?${params.toString()}`, count: list.length }
}

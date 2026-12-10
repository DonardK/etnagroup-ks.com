import raw from '../data/explorer.generated.json'
import type { ExplorerData, ExplorerUnit } from './types'

export const explorerData = raw as unknown as ExplorerData

const unitsById = new Map(explorerData.units.map((u) => [u.id, u]))

export const getUnit = (id: string | undefined): ExplorerUnit | undefined => (id ? unitsById.get(id) : undefined)

export const getBlock = (id: string) => explorerData.blocks.find((b) => b.id === id)

export { explorerAsset } from './assetPath'

export const SHARE_BASE = 'https://etnagroup-ks.com/elsa-3d'
export const WHATSAPP_NUMBER = '38346383838' // same number as components/WhatsAppButton.tsx

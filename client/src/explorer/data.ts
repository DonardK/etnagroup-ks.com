import raw from '../data/explorer.generated.json'
import { assetUrl } from '../utils/assetUrl'
import type { ExplorerData, ExplorerUnit } from './types'

export const explorerData = raw as unknown as ExplorerData

const unitsById = new Map(explorerData.units.map((u) => [u.id, u]))

export const getUnit = (id: string | undefined): ExplorerUnit | undefined => (id ? unitsById.get(id) : undefined)

export const getBlock = (id: string) => explorerData.blocks.find((b) => b.id === id)

/** Vite dev serves client/public at "/"; production loads the same keys from R2. */
export const explorerAsset = (path: string): string => (import.meta.env.DEV ? `/${path}` : assetUrl(path))

export const SHARE_BASE = 'https://etnagroup-ks.com/elsa-3d'
export const WHATSAPP_NUMBER = '38346383838' // same number as components/WhatsAppButton.tsx

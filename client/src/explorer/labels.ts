import type { TranslationTree } from '../i18n/translations'

/** "Përdhesa" for level 0, "Kati 3" otherwise, "Bodrumi 1" below ground. */
export const levelLabel = (lvl: number, t: TranslationTree): string =>
  lvl === 0 ? t.explorer.groundFloor : lvl < 0 ? t.explorer.basement(-lvl) : t.group.floor(lvl)

export const formatArea = (area: number): string => `${Number.isInteger(area) ? area : area.toFixed(2).replace(/0$/, '')} m²`

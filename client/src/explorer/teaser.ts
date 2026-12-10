// Light entry points to the explorer for the home, project and block pages. No three.js here.
// The poster paths live in the generated explorer JSON, which also holds every unit, so it is imported
// dynamically (its own chunk, fetched only when a teaser scrolls into view) and never ends up in the main bundle.
import { explorerAsset } from './assetPath'

export const EXPLORER_PATH = '/elsa-3d'

export interface ExplorerPoster {
  full: string
  small: string
}

export const loadExplorerPoster = async (): Promise<ExplorerPoster> => {
  const { assets } = await import('../data/explorer.generated.json')
  return { full: explorerAsset(assets.poster), small: explorerAsset(assets.posterSmall) }
}

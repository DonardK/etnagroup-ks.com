import { assetUrl } from '../utils/assetUrl'

/** Vite dev serves client/public at "/"; production loads the same keys from R2. */
export const explorerAsset = (path: string): string => (import.meta.env.DEV ? `/${path}` : assetUrl(path))

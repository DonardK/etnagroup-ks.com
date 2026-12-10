import { useEffect } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { ElsaExplorer } from '../explorer/ElsaExplorer'
import { setExplorerSeo } from '../explorer/seo'
import { useExplorerLanguage } from '../explorer/strings'

/** /elsa-3d and /elsa-3d/:unitId share one mounted explorer, so picking a unit never reloads the scene. */
const ElsaExplorerPage = () => {
  const { unitId } = useParams<{ unitId?: string }>()
  const { pathname } = useLocation()
  const { t } = useExplorerLanguage()

  // App's SeoHead runs first on every path change; this overrides its default title and description.
  useEffect(() => {
    setExplorerSeo(t.explorer.seoTitle, t.explorer.seoDescription)
  }, [pathname, t])

  return <ElsaExplorer unitId={unitId} />
}

export default ElsaExplorerPage

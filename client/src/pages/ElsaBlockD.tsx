import { explorerLinkForPdf } from '../explorer/unitLinks'
import { ResidenceApartmentPage } from '../components/ResidenceApartmentPage'
import { elsaBllokuDApartments } from '../data/elsaApartmentPdfs'

// Blocks A to D are in the 3D model (block E is not, so it gets no teaser or link).
export const ElsaBlockD = () => (
  <ResidenceApartmentPage
    residence="elsa"
    block="D"
    apartments={elsaBllokuDApartments}
    explorer={{ block: 'D', linkFor: explorerLinkForPdf }}
  />
)

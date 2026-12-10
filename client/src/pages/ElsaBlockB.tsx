import { explorerLinkForPdf } from '../explorer/unitLinks'
import { ResidenceApartmentPage } from '../components/ResidenceApartmentPage'
import { elsaBllokuBApartments } from '../data/elsaApartmentPdfs'

// Blocks A to D are in the 3D model (block E is not, so it gets no teaser or link).
export const ElsaBlockB = () => (
  <ResidenceApartmentPage
    residence="elsa"
    block="B"
    apartments={elsaBllokuBApartments}
    explorer={{ block: 'B', linkFor: explorerLinkForPdf }}
  />
)

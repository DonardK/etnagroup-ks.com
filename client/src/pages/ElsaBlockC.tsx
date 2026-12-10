import { explorerLinkForPdf } from '../explorer/unitLinks'
import { ResidenceApartmentPage } from '../components/ResidenceApartmentPage'
import { elsaBllokuCApartments } from '../data/elsaApartmentPdfs'

// Blocks A to D are in the 3D model (block E is not, so it gets no teaser or link).
export const ElsaBlockC = () => (
  <ResidenceApartmentPage
    residence="elsa"
    block="C"
    apartments={elsaBllokuCApartments}
    explorer={{ block: 'C', linkFor: explorerLinkForPdf }}
  />
)

import { explorerLinkForPdf } from '../explorer/unitLinks'
import { ResidenceApartmentPage } from '../components/ResidenceApartmentPage'
import { elsaBllokuAApartments } from '../data/elsaApartmentPdfs'

// Blocks A to D are in the 3D model (block E is not, so it gets no teaser or link).
export const ElsaBlockA = () => (
  <ResidenceApartmentPage
    residence="elsa"
    block="A"
    apartments={elsaBllokuAApartments}
    explorer={{ block: 'A', linkFor: explorerLinkForPdf }}
  />
)

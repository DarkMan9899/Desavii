import { useParams } from 'react-router-dom';
import { PartnerListingCatalogPageContent } from '../../modules/listings/index.js';

export default function ManagerListingCatalogPage() {
  const { id } = useParams();
  return <PartnerListingCatalogPageContent listingId={Number(id)} />;
}

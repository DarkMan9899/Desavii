import { LISTING_SECTIONS } from '../../modules/listings/index.js';
import { PartnerListingSectionContent } from '../../modules/partner/index.js';

export default function PartnerListingRoomsPage() {
  return <PartnerListingSectionContent section={LISTING_SECTIONS.UNITS} />;
}

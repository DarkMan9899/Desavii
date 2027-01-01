/**
 * PartnerListingEditorContent — `/:locale/partner/listings/:id/edit`: the
 * listing wizard on a listing that exists. The wizard keeps its place in
 * the address (`listingId`, `step`), so an address without them is
 * completed first.
 *
 * It opens once the server has said what the listing still lacks (or could
 * not say): the steps would otherwise appear as if none needed attention.
 */

import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import PageLoader from '../../../../components/PageLoader/PageLoader.jsx';
import {
  PARTNER_CAPABILITIES,
  usePartnerCapability,
} from '../../../availability/index.js';
import {
  PartnerListingWizard,
  usePublishReadiness,
} from '../../../listings/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import PartnerListingPage from '../PartnerListingPage/PartnerListingPage.jsx';
import {
  LISTING_PAGES,
  listingPagePath,
} from '../PartnerListingPage/listingPages.js';
import WizardSheet from '../shared/WizardSheet.jsx';

// Category is fixed once a listing exists.
const FIRST_STEP = 'basicInfo';

export default function PartnerListingEditorContent() {
  const { id } = useParams();
  const partnerHref = usePartnerHref();
  const [searchParams] = useSearchParams();
  const canUnpublish = usePartnerCapability(
    PARTNER_CAPABILITIES.ARCHIVE_LISTINGS,
  );
  const { isFetched: isReadinessKnown } = usePublishReadiness(Number(id)).query;

  if (searchParams.get('listingId') !== id) {
    return (
      <Navigate
        replace
        to={{ search: `?listingId=${id}&step=${FIRST_STEP}` }}
      />
    );
  }

  return (
    <PartnerListingPage page={LISTING_PAGES.EDIT}>
      {(listing) =>
        isReadinessKnown ? (
          <WizardSheet>
            <PartnerListingWizard
              // The company is only chosen when a listing is created.
              partnerships={[]}
              canUnpublish={canUnpublish}
              exitPath={partnerHref(
                listingPagePath(listing.id, LISTING_PAGES.OVERVIEW),
              )}
            />
          </WizardSheet>
        ) : (
          <PageLoader />
        )
      }
    </PartnerListingPage>
  );
}

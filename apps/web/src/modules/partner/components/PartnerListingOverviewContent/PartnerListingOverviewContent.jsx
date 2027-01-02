/**
 * PartnerListingOverviewContent — `/:locale/partner/listings/:id`. One
 * listing at a glance: whether guests can see it and what to do next, what
 * it still needs before review, its main facts, and its bookings.
 */

import { useParams, useNavigate } from 'react-router-dom';
import DetailColumns from '../../../../components/workspace/DetailColumns.jsx';
import {
  ListingReadinessPanel,
  isListingEditable,
} from '../../../listings/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import PartnerListingPage from '../PartnerListingPage/PartnerListingPage.jsx';
import {
  LISTING_PAGES,
  listingPagePath,
  offeringsPage,
} from '../PartnerListingPage/listingPages.js';
import ListingBookingsPanel from './ListingBookingsPanel.jsx';
import ListingFactsPanel from './ListingFactsPanel.jsx';
import ListingStatusPanel from './ListingStatusPanel.jsx';

const ARCHIVED = 'ARCHIVED';

export default function PartnerListingOverviewContent() {
  const { id } = useParams();
  const navigate = useNavigate();
  const partnerHref = usePartnerHref();
  const needsSubmission = ({ status }) =>
    isListingEditable(status) && status !== ARCHIVED;

  const openStep = (step, focus) => {
    const path = listingPagePath(id, LISTING_PAGES.EDIT);
    navigate(
      partnerHref(path, {
        listingId: id,
        step,
        returnTo: 'review',
        ...(focus && { focus }),
      }),
    );
  };

  return (
    <PartnerListingPage page={LISTING_PAGES.OVERVIEW}>
      {(listing) => (
        <DetailColumns aside={<ListingFactsPanel listing={listing} />}>
          <ListingStatusPanel listing={listing} />
          {needsSubmission(listing) && (
            <ListingReadinessPanel
              listingId={listing.id}
              offeringsHref={partnerHref(
                listingPagePath(
                  listing.id,
                  offeringsPage(listing.listing_type),
                ),
              )}
              onOpenStep={openStep}
            />
          )}
          <ListingBookingsPanel listingId={listing.id} />
        </DetailColumns>
      )}
    </PartnerListingPage>
  );
}

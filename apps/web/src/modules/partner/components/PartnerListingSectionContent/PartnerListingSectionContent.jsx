/**
 * PartnerListingSectionContent — `/:locale/partner/listings/:id/rooms`,
 * `/menu`, `/catalog` and `/opening-hours`: the parts of a listing that are
 * kept up to date after it is published, without its wizard.
 */

import PropTypes from 'prop-types';
import {
  LISTING_SECTIONS,
  ListingSectionEditor,
} from '../../../listings/index.js';
import PartnerListingPage from '../PartnerListingPage/PartnerListingPage.jsx';

export default function PartnerListingSectionContent({ section }) {
  return (
    <PartnerListingPage page={section}>
      {(listing) => (
        <ListingSectionEditor section={section} listing={listing} isCompact />
      )}
    </PartnerListingPage>
  );
}

PartnerListingSectionContent.propTypes = {
  section: PropTypes.oneOf(Object.values(LISTING_SECTIONS)).isRequired,
};

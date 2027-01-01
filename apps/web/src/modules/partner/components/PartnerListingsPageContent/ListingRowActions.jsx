/**
 * The next step of a listing, one press from the list. Taking a listing off
 * the site is done on its own page, where one sees what is being removed.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import useCompanyListingActions from '../../hooks/useCompanyListingActions.jsx';
import usePartnerHref from '../../hooks/usePartnerHref.js';

export default function ListingRowActions({ listing }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const partnerHref = usePartnerHref();
  const { next, dialog } = useCompanyListingActions(listing);

  return (
    <>
      <ActionButtons
        actions={[
          ...next.map((action) => ({ ...action, isPrimary: false })),
          {
            id: 'edit',
            label: t('partner.listings.actions.edit'),
            run: () => navigate(partnerHref(`listings/${listing.id}/edit`)),
          },
        ]}
      />
      {dialog}
    </>
  );
}

ListingRowActions.propTypes = {
  listing: PropTypes.shape({
    id: PropTypes.number.isRequired,
    status: PropTypes.string.isRequired,
  }).isRequired,
};

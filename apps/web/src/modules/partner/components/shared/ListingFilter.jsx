/** Narrows a list to one of the company's listings. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import FilterSelect from '../../../../components/workspace/FilterSelect.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { useCompanyListingsQuery } from '../../../listings/index.js';

export default function ListingFilter({ value, onChange }) {
  const { t } = useTranslation();
  const { activePartnerId } = usePartnerContext();
  const { data: listings = [] } = useCompanyListingsQuery(activePartnerId);

  return (
    <FilterSelect
      label={t('partner.common.listing')}
      allLabel={t('partner.common.allListings')}
      options={listings.map((listing) => ({
        value: String(listing.id),
        label: listing.title ?? listing.slug,
      }))}
      value={value}
      onChange={onChange}
    />
  );
}

ListingFilter.propTypes = {
  // The listing's id, or empty for every listing.
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};

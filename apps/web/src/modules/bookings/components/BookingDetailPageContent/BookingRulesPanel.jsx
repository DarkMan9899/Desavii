/**
 * The rules the company publishes for the booked place: arrival, cancelling,
 * children, pets. Nothing when it publishes none; they are read from the
 * public listing, so a listing no longer public has none to show.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { PolicyList } from '@desavii/ui/components/data-display';
import Panel from '../../../../components/workspace/Panel.jsx';
import { useListingMetadataQuery } from '../../../listings/queries/useListingMetadataQuery.js';
import { useListingQuery } from '../../../listings/queries/useListingQuery.js';
import { resolveListingRules } from '../../../listings/utils/listingRules.js';

export default function BookingRulesPanel({ booking }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { data: listing } = useListingQuery(
    booking.listing_is_public ? booking.listing_id : undefined,
  );
  const { data: metadata } = useListingMetadataQuery(
    listing?.category_ids?.[0],
    locale,
  );
  if (!listing || !metadata) return null;

  const rules = resolveListingRules(
    { policies: metadata.policies, listing, locale },
    t,
  );
  if (rules.length === 0) return null;

  return (
    <Panel
      title={t('bookings.detail.rules')}
      description={t('bookings.detail.rulesNote')}
    >
      <PolicyList policies={rules} />
    </Panel>
  );
}

BookingRulesPanel.propTypes = {
  booking: PropTypes.shape({
    listing_id: PropTypes.number.isRequired,
    listing_is_public: PropTypes.bool,
  }).isRequired,
};

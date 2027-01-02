/** Whose place it is, where, and how to open its public page. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { useListingQuery } from '../../../listings/queries/useListingQuery.js';

export default function BookingPlacePanel({ booking }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  // The public listing: a private stay gives only its city there.
  const { data: listing } = useListingQuery(
    booking.listing_is_public ? booking.listing_id : undefined,
  );
  const location = listing?.location;
  const localName = location?.name_translations?.find(
    ({ language_code: language }) => language === locale,
  );
  const address = [
    localName?.city_name ?? location?.city_name,
    location?.address_line,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Panel
      title={t('bookings.detail.listing')}
      description={
        booking.listing_is_public
          ? undefined
          : t('bookings.detail.listingUnavailable')
      }
      actions={
        booking.listing_is_public && (
          <TextLink href={`/${locale}/listings/${booking.listing_slug}`}>
            {t('bookings.detail.openListing')}
          </TextLink>
        )
      }
    >
      <DetailList
        items={[
          {
            label: t('bookings.detail.company'),
            value: booking.partner_display_name,
          },
          ...(address
            ? [{ label: t('bookings.detail.address'), value: address }]
            : []),
        ]}
      />
    </Panel>
  );
}

BookingPlacePanel.propTypes = {
  booking: PropTypes.shape({
    listing_id: PropTypes.number,
    listing_slug: PropTypes.string,
    listing_is_public: PropTypes.bool,
    partner_display_name: PropTypes.string,
  }).isRequired,
};

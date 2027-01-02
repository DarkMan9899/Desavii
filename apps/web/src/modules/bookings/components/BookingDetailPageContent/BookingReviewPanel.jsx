/** The customer's review of a trip that took place, or the form to write it. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import {
  ReviewForm,
  useReviewForBookingQuery,
} from '../../../reviews/index.js';

export default function BookingReviewPanel({ booking }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const query = useReviewForBookingQuery(booking.id);
  const isSent = Boolean(query.data);

  return (
    <Panel
      title={t('bookings.detail.review.heading')}
      description={
        isSent || query.isPending
          ? undefined
          : t('bookings.detail.review.invite')
      }
      actions={
        isSent && (
          <TextLink href={`/${locale}/account/reviews`}>
            {t('bookings.detail.review.seeAll')}
          </TextLink>
        )
      }
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={isSent ? t('bookings.detail.review.sent') : undefined}
    >
      <ReviewForm bookingId={booking.id} listingId={booking.listing_id} />
    </Panel>
  );
}

BookingReviewPanel.propTypes = {
  booking: PropTypes.shape({
    id: PropTypes.number.isRequired,
    listing_id: PropTypes.number.isRequired,
  }).isRequired,
};

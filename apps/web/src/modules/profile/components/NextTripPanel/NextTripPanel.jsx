/**
 * The nearest confirmed trip, or the one under way, first on the account's
 * Overview: the place in its own picture, the days, and what was booked.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import RouterLink from '../../../../components/RouterLink.jsx';
import { getBusinessToday } from '../../../../utils/businessDate.js';
import {
  BookingCover,
  TripDates,
  bookingTicketFacts,
} from '../../../bookings/index.js';
import styles from './NextTripPanel.module.scss';

export default function NextTripPanel({ booking }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const hasBegun = booking.date_from <= getBusinessToday();

  return (
    <article className={styles.panel}>
      <div className={styles.cover}>
        <BookingCover booking={booking} isEager />
      </div>
      <div className={styles.content}>
        <p className={styles.eyebrow}>
          {t(
            hasBegun
              ? 'dashboard.nextTrip.current'
              : 'dashboard.nextTrip.heading',
          )}
        </p>
        <TripDates booking={booking} />
        <div>
          <h2 className={styles.title}>
            {booking.listing_title ??
              t('bookings.ticket.listingFallback', {
                reference: booking.booking_reference,
              })}
          </h2>
          <p className={styles.facts}>
            {[
              booking.partner_display_name,
              ...bookingTicketFacts(t, booking).map(({ text }) => text),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <RouterLink
          href={`/${locale}/account/bookings/${booking.id}`}
          className={styles.open}
        >
          {t('dashboard.nextTrip.viewDetails')}
        </RouterLink>
      </div>
    </article>
  );
}

NextTripPanel.propTypes = {
  // A row of the customer's `GET /bookings`.
  booking: PropTypes.shape({
    id: PropTypes.number.isRequired,
    booking_reference: PropTypes.string.isRequired,
    date_from: PropTypes.string.isRequired,
    listing_title: PropTypes.string,
    partner_display_name: PropTypes.string,
  }).isRequired,
};

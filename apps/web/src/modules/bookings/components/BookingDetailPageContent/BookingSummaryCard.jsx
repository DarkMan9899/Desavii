/**
 * The top of a booking's page: the place and the days, where the booking
 * stands in plain words, and what the customer can do about it now.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import CopyButton from '../../../../components/CopyButton/CopyButton.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { resolveBookingDisplayAmount } from '../../../../utils/resolveBookingDisplayAmount.js';
import { isBookingRequest } from '../../constants/customerBookings.js';
import { isFreeReservation } from '../../utils/restaurantReservation.js';
import { toTripSummary } from '../../utils/bookingTrip.js';
import BookingCover from '../BookingCover/BookingCover.jsx';
import BookingStatusBadge from '../BookingStatusBadge/BookingStatusBadge.jsx';
import BookingTotal from '../BookingTotal/BookingTotal.jsx';
import TripDates from '../TripDates/TripDates.jsx';
import styles from './BookingSummaryCard.module.scss';

export default function BookingSummaryCard({ booking, actions = undefined }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { formatDateTime } = useWorkspaceFormat();
  const price = resolveBookingDisplayAmount(booking);

  return (
    <div
      className={[
        styles.card,
        isBookingRequest(booking.status) && styles.request,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className={styles.cover}>
        <BookingCover booking={booking} isEager />
        <div className={styles.dates}>
          <TripDates booking={toTripSummary(booking)} />
        </div>
      </div>
      <div className={styles.body}>
        <div className={styles.status}>
          <BookingStatusBadge status={booking.status} />
          <p>{t(`bookings.detail.explanation.${booking.status}`)}</p>
          {booking.answer_by && (
            <p className={styles.deadline}>
              {t('bookings.detail.answerBy', {
                time: formatDateTime(booking.answer_by),
              })}
            </p>
          )}
        </div>
        <div className={styles.price}>
          <BookingTotal
            booking={booking}
            amount={price.amount}
            currencyCode={price.currencyCode}
            locale={locale}
            suffix={t('bookings.detail.total')}
            size="lg"
          />
          {!isFreeReservation(booking) && (
            <p className={styles.note}>{t('bookings.detail.priceSnapshot')}</p>
          )}
        </div>
        <div className={styles.actions}>
          {actions}
          <CopyButton
            text={booking.booking_reference}
            label={t('bookings.detail.copyReference')}
          />
        </div>
      </div>
    </div>
  );
}

BookingSummaryCard.propTypes = {
  booking: PropTypes.shape({
    booking_reference: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    // Only while the request waits for the company.
    answer_by: PropTypes.string,
  }).isRequired,
  actions: PropTypes.node,
};

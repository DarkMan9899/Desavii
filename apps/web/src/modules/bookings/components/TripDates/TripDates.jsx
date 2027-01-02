/**
 * The days of a booking as a calendar leaf: the first day large, then until
 * when and for how long. The year only when it is not this one.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { getBusinessToday } from '../../../../utils/businessDate.js';
import { isBookingRequest } from '../../constants/customerBookings.js';
import { bookingDuration } from '../../utils/bookingTicketFacts.js';
import styles from './TripDates.module.scss';

const YEAR_LENGTH = 4;
const DAY_START = 8;

const yearOf = (day) => day.slice(0, YEAR_LENGTH);

export default function TripDates({ booking }) {
  const { t } = useTranslation();
  const { formatMonth, formatShortDay } = useWorkspaceFormat();
  const { date_from: from, date_to: to, status } = booking;
  if (!from) return null;

  const isThisYear = yearOf(from) === yearOf(getBusinessToday());
  const duration = bookingDuration(t, booking);

  return (
    <div className={styles.dates}>
      {isBookingRequest(status) && (
        <p className={styles.note}>{t('bookings.ticket.requestedFor')}</p>
      )}
      <time dateTime={from} className={styles.first}>
        <span className={styles.day}>{Number(from.slice(DAY_START))}</span>{' '}
        <span className={styles.month}>
          {formatMonth(from)}
          {!isThisYear && ` ${yearOf(from)}`}
        </span>
      </time>
      {to && to !== from && (
        <p className={styles.last}>
          {t('bookings.ticket.until', { date: formatShortDay(to) })}
        </p>
      )}
      {duration && <p className={styles.note}>{duration}</p>}
    </div>
  );
}

TripDates.propTypes = {
  booking: PropTypes.shape({
    status: PropTypes.string.isRequired,
    date_from: PropTypes.string,
    date_to: PropTypes.string,
  }).isRequired,
};

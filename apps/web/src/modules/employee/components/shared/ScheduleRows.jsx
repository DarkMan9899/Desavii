/**
 * Bookings of one day, one below another: what happens and when, who the
 * guest is, what was booked, and where the booking stands. The whole line
 * opens the booking.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import RouterLink from '../../../../components/RouterLink.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { usePartnerHref } from '../../../partner/index.js';
import {
  describeBooked,
  handoverPlace,
  PHASES,
  phaseKey,
  phaseTime,
} from '../../utils/scheduleRow.js';
import styles from './ScheduleRows.module.scss';

export default function ScheduleRows({ bookings }) {
  const { t } = useTranslation();
  const { formatNumber } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();

  return (
    <ul className={styles.rows}>
      {bookings.map((booking) => {
        const time = phaseTime(booking);
        const place = handoverPlace(booking);
        return (
          <li key={booking.id}>
            <RouterLink
              href={partnerHref(`bookings/${booking.id}`)}
              className={styles.row}
            >
              <span className={styles.when}>
                {time && <span className={styles.time}>{time}</span>}
                <span className={styles.phase}>{t(phaseKey(booking))}</span>
              </span>
              <span className={styles.main}>
                <span className={styles.guest}>
                  {booking.customer_display_name ??
                    t('partner.bookings.unnamedGuest')}
                </span>
                <span className={styles.what}>
                  {describeBooked(t, booking, formatNumber)}
                </span>
                {place && <span className={styles.what}>{place}</span>}
              </span>
              <StatusBadge kind="booking" status={booking.status} />
            </RouterLink>
          </li>
        );
      })}
    </ul>
  );
}

export const scheduledBookingsShape = PropTypes.arrayOf(
  PropTypes.shape({
    id: PropTypes.number.isRequired,
    booking_type: PropTypes.string.isRequired,
    booking_reference: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    phase: PropTypes.oneOf(Object.values(PHASES)).isRequired,
    listing_title: PropTypes.string,
    customer_display_name: PropTypes.string,
    date_from: PropTypes.string,
    date_to: PropTypes.string,
    items: PropTypes.arrayOf(
      PropTypes.shape({
        unit_label: PropTypes.string,
        quantity: PropTypes.number,
        guest_count: PropTypes.number,
        start_time: PropTypes.string,
        end_time: PropTypes.string,
        pickup_location: PropTypes.string,
        return_location: PropTypes.string,
      }),
    ).isRequired,
  }),
);

ScheduleRows.propTypes = { bookings: scheduledBookingsShape.isRequired };

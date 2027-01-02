/**
 * Bookings one below another: who, what and when. The whole line opens the
 * booking.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import RouterLink from '../../../../components/RouterLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import formatStay from '../../utils/formatStay.js';
import styles from './BookingRows.module.scss';

export default function BookingRows({ bookings, renderAside = undefined }) {
  const { t } = useTranslation();
  const { formatDay } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();

  return (
    <ul className={styles.rows}>
      {bookings.map((booking) => (
        <li key={booking.id}>
          <RouterLink
            href={partnerHref(`bookings/${booking.id}`)}
            className={styles.row}
          >
            <span className={styles.main}>
              <span className={styles.guest}>
                {booking.customer_display_name ??
                  t('partner.bookings.unnamedGuest')}
              </span>
              <span className={styles.what}>
                {[
                  booking.listing_title ?? booking.booking_reference,
                  booking.company_name,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            <span className={styles.aside}>
              <span className={styles.when}>
                {formatStay(booking, formatDay)}
              </span>
              {renderAside?.(booking)}
            </span>
          </RouterLink>
        </li>
      ))}
    </ul>
  );
}

BookingRows.propTypes = {
  bookings: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.number.isRequired,
      booking_reference: PropTypes.string.isRequired,
      listing_title: PropTypes.string,
      // Where bookings of several companies stand together.
      company_name: PropTypes.string,
      customer_display_name: PropTypes.string,
      date_from: PropTypes.string,
      date_to: PropTypes.string,
      start_time: PropTypes.string,
    }),
  ).isRequired,
  // What else matters about each one, under its dates.
  renderAside: PropTypes.func,
};

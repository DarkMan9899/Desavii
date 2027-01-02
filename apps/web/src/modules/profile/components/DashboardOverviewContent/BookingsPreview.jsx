/** A few of the customer's bookings under one heading, with a way to the rest. */

import { useId } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { BookingTicket } from '../../../bookings/index.js';
import styles from './BookingsPreview.module.scss';

export default function BookingsPreview({
  title,
  description = undefined,
  group,
  bookings,
}) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const titleId = useId();
  if (bookings.length === 0) return null;

  return (
    <section aria-labelledby={titleId} className={styles.preview}>
      <div className={styles.header}>
        <div>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {description && <p className={styles.description}>{description}</p>}
        </div>
        <TextLink href={`/${locale}/account/bookings?group=${group}`}>
          {t('dashboard.viewAll')}
        </TextLink>
      </div>
      <ul className={styles.list}>
        {bookings.map((booking) => (
          <li key={booking.id}>
            <BookingTicket booking={booking} headingLevel={3} />
          </li>
        ))}
      </ul>
    </section>
  );
}

BookingsPreview.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  // The group of the bookings page these come from.
  group: PropTypes.oneOf(['requests', 'upcoming']).isRequired,
  bookings: PropTypes.arrayOf(
    PropTypes.shape({ id: PropTypes.number.isRequired }),
  ).isRequired,
};

/**
 * One booking of the customer as a travel ticket: the place, what was
 * booked and the stub with the days. A confirmed trip has the stub in the
 * brand's navy; a request nobody has answered yet is only an outline of a
 * ticket, so the two are never mistaken for each other.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import {
  Armchair,
  BedDouble,
  Car,
  PackagePlus,
  Ticket,
  UsersRound,
  Utensils,
} from 'lucide-react';
import RouterLink from '../../../../components/RouterLink.jsx';
import { resolveBookingDisplayAmount } from '../../../../utils/resolveBookingDisplayAmount.js';
import {
  isBookingRequest,
  isClosedBooking,
} from '../../constants/customerBookings.js';
import { bookingTicketFacts } from '../../utils/bookingTicketFacts.js';
import BookingCover from '../BookingCover/BookingCover.jsx';
import BookingStatusBadge from '../BookingStatusBadge/BookingStatusBadge.jsx';
import BookingTotal from '../BookingTotal/BookingTotal.jsx';
import TripDates from '../TripDates/TripDates.jsx';
import styles from './BookingTicket.module.scss';

const STAY_UNIT_ICON = BedDouble;
// What was booked at a place nobody sleeps at.
const UNIT_ICONS = {
  restaurants: Armchair,
  tours: Ticket,
  'car-rentals': Car,
  attractions: Ticket,
  'entertainment-venues': Ticket,
};

const FACT_ICONS = {
  people: UsersRound,
  menu: Utensils,
  extras: PackagePlus,
};

const CONFIRMED = 'CONFIRMED';

function ticketStyle(status) {
  if (isBookingRequest(status)) return styles.request;
  if (isClosedBooking(status)) return styles.closed;
  return status === CONFIRMED ? styles.confirmed : styles.past;
}

export default function BookingTicket({ booking, headingLevel = 2 }) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const Heading = `h${headingLevel}`;
  const price = resolveBookingDisplayAmount(booking);
  const facts = bookingTicketFacts(t, booking);
  const unitIcon = UNIT_ICONS[booking.listing_category_slug] ?? STAY_UNIT_ICON;

  return (
    <article className={[styles.frame, ticketStyle(booking.status)].join(' ')}>
      <div className={styles.ticket}>
        <div className={styles.main}>
          <div className={styles.cover}>
            <BookingCover booking={booking} />
          </div>
          <div className={styles.body}>
            <div>
              <BookingStatusBadge status={booking.status} />
            </div>
            <Heading className={styles.title}>
              <RouterLink
                href={`/${locale}/account/bookings/${booking.id}`}
                className={styles.link}
              >
                {booking.listing_title ??
                  t('bookings.ticket.listingFallback', {
                    reference: booking.booking_reference,
                  })}
              </RouterLink>
            </Heading>
            {booking.partner_display_name && (
              <p className={styles.company}>{booking.partner_display_name}</p>
            )}
            {facts.length > 0 && (
              <ul className={styles.facts}>
                {facts.map(({ id, text }) => {
                  const Icon = id === 'unit' ? unitIcon : FACT_ICONS[id];
                  return (
                    <li key={id} className={styles.fact}>
                      <Icon aria-hidden="true" focusable="false" />
                      <span>{text}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className={styles.footer}>
              <BookingTotal
                booking={booking}
                amount={price.amount}
                currencyCode={price.currencyCode}
                locale={locale}
                suffix={t('bookings.list.total')}
                size="sm"
              />
              <span className={styles.reference}>
                {booking.booking_reference}
              </span>
            </div>
          </div>
        </div>
        <div className={styles.stub}>
          <TripDates booking={booking} />
        </div>
      </div>
    </article>
  );
}

BookingTicket.propTypes = {
  booking: PropTypes.shape({
    id: PropTypes.number.isRequired,
    booking_reference: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    listing_title: PropTypes.string,
    listing_category_slug: PropTypes.string,
    partner_display_name: PropTypes.string,
  }).isRequired,
  headingLevel: PropTypes.oneOf([2, 3]),
};

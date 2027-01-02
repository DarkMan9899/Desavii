/**
 * BookingItemExtras — Phase B5: the optional extras requested with a
 * booking item, exactly as accepted (the stored snapshot — never re-read
 * from today's catalog). Shared by the guest's, the partner's and the
 * admin's booking detail.
 *
 * An extra has no status of its own; it follows the booking's:
 * - PENDING_VENDOR — requested, waiting for the partner's confirmation;
 * - CONFIRMED / COMPLETED — the partner confirmed the booking; the extras
 *   are settled at the venue;
 * - REJECTED / CANCELLED_BY_* / EXPIRED — not provided, nothing to settle.
 * Never shown as prepaid, prepared or guaranteed. Renders nothing for an
 * item without extras.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import MenuPreorderSummary from '../MenuPreorderSummary/MenuPreorderSummary.jsx';
import { formatExtraLineDetail } from '../../../listings/utils/listingCatalog.js';

const STATUS_NOTES = Object.freeze({
  PENDING_VENDOR: 'bookings.extras.status.pending',
  CONFIRMED: 'bookings.extras.status.confirmed',
  COMPLETED: 'bookings.extras.status.confirmed',
  REJECTED: 'bookings.extras.status.notProvided',
  CANCELLED_BY_CUSTOMER: 'bookings.extras.status.notProvided',
  CANCELLED_BY_VENDOR: 'bookings.extras.status.notProvided',
  EXPIRED: 'bookings.extras.status.notProvided',
});

export default function BookingItemExtras({
  item,
  bookingStatus = null,
  locale,
  headingLevel = 3,
}) {
  const { t } = useTranslation();
  const extras = item.extras ?? null;
  if (!extras) return null;

  return (
    <MenuPreorderSummary
      lines={extras.lines.map((line, index) => ({
        // A deleted catalog item keeps its snapshot but loses its id.
        key: line.catalog_item_id ?? `extra-${index}`,
        title: line.title,
        quantity: line.quantity,
        lineTotalAmount: line.line_total_amount,
        detail: formatExtraLineDetail(t, {
          pricingBasis: line.pricing_basis,
          multiplier: line.multiplier,
        }),
      }))}
      subtotalAmount={extras.subtotal_amount}
      currency={extras.currency}
      locale={locale}
      priceMode="snapshot"
      heading={t('bookings.extras.heading')}
      subtotalLabel={t('bookings.extras.subtotal')}
      headingLevel={headingLevel}
      payNote={t(STATUS_NOTES[bookingStatus] ?? 'bookings.extras.payAtVenue')}
    />
  );
}

BookingItemExtras.propTypes = {
  item: PropTypes.shape({
    extras: PropTypes.shape({
      lines: PropTypes.arrayOf(
        PropTypes.shape({
          catalog_item_id: PropTypes.number,
          title: PropTypes.string.isRequired,
          pricing_basis: PropTypes.string.isRequired,
          quantity: PropTypes.number.isRequired,
          multiplier: PropTypes.number.isRequired,
          line_total_amount: PropTypes.string.isRequired,
        }),
      ).isRequired,
      subtotal_amount: PropTypes.string.isRequired,
      currency: PropTypes.string.isRequired,
    }),
  }).isRequired,
  bookingStatus: PropTypes.string,
  locale: PropTypes.string.isRequired,
  headingLevel: PropTypes.oneOf([2, 3, 4]),
};

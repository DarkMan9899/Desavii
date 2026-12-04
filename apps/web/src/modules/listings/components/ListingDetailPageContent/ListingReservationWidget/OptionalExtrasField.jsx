/**
 * OptionalExtrasField — Phase B5: the reservation panel's optional extras
 * block for a non-restaurant listing whose catalog has requestable items.
 * Never required: the booking works the same without it. Shows what has
 * been chosen (with its estimate) and opens the picker — the same place a
 * restaurant's dishes are chosen. When some extras depend on the stay's
 * nights or the party, and those are not chosen yet, it says so instead of
 * silently hiding them.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import MenuPreorderSummary from '../../../../bookings/components/MenuPreorderSummary/MenuPreorderSummary.jsx';
import { formatExtraLineDetail } from '../../../utils/listingCatalog.js';
import styles from './MenuPreorder.module.scss';

export default function OptionalExtrasField({
  extras,
  needsBookingDetails,
  onOpen,
  priceLocale,
}) {
  const { t } = useTranslation();
  const { selection } = extras;

  return (
    <div className={styles.preorderBlock}>
      <p className={styles.modeLegend}>
        {t('pages.listingDetail.reservation.extras.heading')}
      </p>
      {extras.hasSelection && selection.subtotalAmount ? (
        <MenuPreorderSummary
          lines={selection.lines.map((line) => ({
            key: line.catalogItemId,
            title: line.title,
            quantity: line.quantity,
            lineTotalAmount: line.lineTotalAmount,
            detail: formatExtraLineDetail(t, line),
          }))}
          subtotalAmount={selection.subtotalAmount}
          currency={selection.currency}
          locale={priceLocale}
          heading={t('pages.listingDetail.reservation.extras.chosen')}
          subtotalLabel={t('bookings.extras.subtotal')}
          headingLevel={4}
          payNote={t('pages.listingDetail.reservation.extras.payAtVenue')}
        />
      ) : (
        <p className={styles.preorderEmpty}>
          {t('pages.listingDetail.reservation.extras.empty')}
        </p>
      )}
      {needsBookingDetails && (
        <p className={styles.preorderEmpty}>
          {t('pages.listingDetail.reservation.extras.needsDetails')}
        </p>
      )}
      {extras.hasRequestable && (
        <Button variant="secondary" ariaHasPopup="dialog" onClick={onOpen}>
          {t(
            extras.hasSelection
              ? 'pages.listingDetail.reservation.extras.edit'
              : 'pages.listingDetail.reservation.extras.choose',
          )}
        </Button>
      )}
    </div>
  );
}

OptionalExtrasField.propTypes = {
  extras: PropTypes.shape({
    hasRequestable: PropTypes.bool.isRequired,
    hasSelection: PropTypes.bool.isRequired,
    selection: PropTypes.shape({
      lines: PropTypes.arrayOf(
        PropTypes.shape({ catalogItemId: PropTypes.number }),
      ).isRequired,
      subtotalAmount: PropTypes.string,
      currency: PropTypes.string,
    }).isRequired,
  }).isRequired,
  needsBookingDetails: PropTypes.bool.isRequired,
  onOpen: PropTypes.func.isRequired,
  priceLocale: PropTypes.string.isRequired,
};

/** The company's bookings, one a row, each opening its own page. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { isFreeReservation } from '../../../bookings/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import formatStay from '../../utils/formatStay.js';
import styles from './BookingsTable.module.scss';

const PREFIX = 'partner.bookings';

/** On a narrow screen a period breaks after its dash, never inside a day. */
const keepDaysWhole = (stay) => stay.replace(/(?<!–) /g, '\u00a0');

export default function BookingsTable({ bookings, query, emptyKey }) {
  const { t } = useTranslation();
  const { formatAmount, formatDate, formatDay } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();

  const columns = [
    {
      key: 'reference',
      header: t(`${PREFIX}.table.reference`),
      isNoWrap: true,
      render: (booking) => (
        <div className={styles.booking}>
          <TextLink href={partnerHref(`bookings/${booking.id}`)}>
            {booking.booking_reference}
          </TextLink>
          <span className={styles.guest}>
            {booking.customer_display_name ?? t(`${PREFIX}.unnamedGuest`)}
          </span>
        </div>
      ),
    },
    {
      key: 'listing',
      header: t('partner.common.listing'),
      render: (booking) =>
        booking.listing_title ??
        t('workspace.common.recordNumber', { id: booking.listing_id }),
    },
    {
      key: 'dates',
      header: t(`${PREFIX}.table.dates`),
      render: (booking) => keepDaysWhole(formatStay(booking, formatDay)),
    },
    {
      key: 'status',
      header: t(`${PREFIX}.table.status`),
      render: (booking) => (
        <div className={styles.status}>
          <StatusBadge kind="booking" status={booking.status} />
        </div>
      ),
    },
    {
      key: 'received',
      header: t(`${PREFIX}.table.received`),
      isNoWrap: true,
      render: (booking) => formatDate(booking.requested_at),
    },
    {
      key: 'total',
      header: t(`${PREFIX}.table.total`),
      align: 'right',
      render: (booking) =>
        isFreeReservation(booking)
          ? t('bookings.freeReservation.label')
          : formatAmount(booking.total_amount, booking.currency),
    },
  ];

  return (
    <RecordTable
      caption={t(`${PREFIX}.heading`)}
      columns={columns}
      rows={bookings}
      query={query}
      emptyTitle={t(`${PREFIX}.${emptyKey}.title`)}
      emptyDescription={t(`${PREFIX}.${emptyKey}.description`)}
    />
  );
}

BookingsTable.propTypes = {
  bookings: PropTypes.arrayOf(
    PropTypes.shape({ id: PropTypes.number.isRequired }),
  ).isRequired,
  // What React Query returned for these bookings.
  // eslint-disable-next-line react/forbid-prop-types -- validated by RecordTable itself
  query: PropTypes.object.isRequired,
  // No bookings at all, or none that match the filters.
  emptyKey: PropTypes.oneOf(['none', 'filtered']).isRequired,
};

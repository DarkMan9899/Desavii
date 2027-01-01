/** Where a booking stands: its status, listing, total and when it came. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { usePartnerCapability } from '../../../availability/index.js';
import { isFreeReservation } from '../../../bookings/index.js';
import useListingPageCapability from '../../hooks/useListingPageCapability.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import AnswerDeadline from '../shared/AnswerDeadline.jsx';

const PREFIX = 'partner.bookings';

export default function BookingSummaryPanel({ booking }) {
  const { t } = useTranslation();
  const { formatAmount, formatDateTime } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const canOpenListing = usePartnerCapability(useListingPageCapability());
  const listingName =
    booking.listing_title ??
    t('workspace.common.recordNumber', { id: booking.listing_id });

  const items = [
    {
      label: t(`${PREFIX}.table.status`),
      value: <StatusBadge kind="booking" status={booking.status} />,
    },
    booking.answer_by && {
      label: t(`${PREFIX}.record.answerBy`),
      value: (
        <>
          {formatDateTime(booking.answer_by)}{' '}
          <AnswerDeadline answerBy={booking.answer_by} />
        </>
      ),
    },
    {
      label: t('partner.common.listing'),
      value: canOpenListing ? (
        <TextLink href={partnerHref(`listings/${booking.listing_id}`)}>
          {listingName}
        </TextLink>
      ) : (
        listingName
      ),
    },
    {
      label: t('bookings.detail.total'),
      value: isFreeReservation(booking)
        ? t('bookings.freeReservation.label')
        : formatAmount(booking.total_amount, booking.currency),
    },
    {
      label: t(`${PREFIX}.table.received`),
      value: formatDateTime(booking.requested_at),
    },
    booking.cancellation_reason && {
      label: t(`${PREFIX}.record.reason`),
      value: booking.cancellation_reason,
      isWide: true,
    },
  ];

  return (
    <Panel title={t(`${PREFIX}.record.summary`)}>
      <DetailList items={items.filter(Boolean)} />
    </Panel>
  );
}

BookingSummaryPanel.propTypes = {
  booking: PropTypes.shape({
    status: PropTypes.string.isRequired,
    // Only while the request waits for the company.
    answer_by: PropTypes.string,
    listing_id: PropTypes.number.isRequired,
    listing_title: PropTypes.string,
    total_amount: PropTypes.string.isRequired,
    currency: PropTypes.string.isRequired,
    requested_at: PropTypes.string.isRequired,
    cancellation_reason: PropTypes.string,
  }).isRequired,
};

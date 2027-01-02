/** The newest bookings of one listing. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import RecordRows from '../../../../components/workspace/RecordRows.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { usePartnerBookingsQuery } from '../../../bookings/index.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';
import formatStay from '../../utils/formatStay.js';

const PREFIX = 'partner.listingPages.bookings';
const SHOWN = 5;

export default function ListingBookingsPanel({ listingId }) {
  const { t } = useTranslation();
  const { formatDay } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { activePartnerId } = usePartnerContext();
  const query = usePartnerBookingsQuery({
    partnerId: activePartnerId,
    listingId: String(listingId),
    limit: SHOWN,
  });
  const bookings = query.data?.pages[0].results ?? [];
  const describe = (booking) =>
    [
      booking.customer_display_name ?? booking.booking_reference,
      formatStay(booking, formatDay),
    ].join(' · ');

  return (
    <Panel
      title={t(`${PREFIX}.heading`)}
      actions={
        <TextLink href={partnerHref('bookings', { listingId })}>
          {t(`${PREFIX}.viewAll`)}
        </TextLink>
      }
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={bookings.length === 0 ? t(`${PREFIX}.empty`) : undefined}
    >
      <RecordRows
        rows={bookings.map((booking) => ({
          key: booking.id,
          name: (
            <TextLink href={partnerHref(`bookings/${booking.id}`)}>
              {describe(booking)}
            </TextLink>
          ),
          detail: <StatusBadge kind="booking" status={booking.status} />,
        }))}
      />
    </Panel>
  );
}

ListingBookingsPanel.propTypes = {
  listingId: PropTypes.number.isRequired,
};

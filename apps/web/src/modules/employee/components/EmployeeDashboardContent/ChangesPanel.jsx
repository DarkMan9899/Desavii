/** What happened to the company's bookings in the last days, and by whom. */

import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import Timeline from '../../../../components/workspace/Timeline.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { usePartnerHref } from '../../../partner/index.js';
import useBookingChangesQuery from '../../queries/useBookingChangesQuery.js';

const PREFIX = 'employee.dashboard.changes';
// Named as in the history on the page of a booking.
const ACTOR_KEYS = {
  SELF: 'partner.bookings.history.you',
  GUEST: 'partner.bookings.history.guest',
  COMPANY: 'partner.bookings.history.colleague',
  SYSTEM: 'partner.bookings.history.automatic',
};

export default function ChangesPanel() {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { activePartnerId } = usePartnerContext();
  const query = useBookingChangesQuery(activePartnerId);
  const changes = query.data ?? [];

  return (
    <Panel
      title={t(`${PREFIX}.heading`)}
      isLoading={query.isPending}
      isError={query.isError && !query.data}
      onRetry={query.refetch}
      emptyText={changes.length === 0 ? t(`${PREFIX}.empty`) : undefined}
    >
      <Timeline
        entries={changes.map((change) => ({
          id: change.id,
          title: <StatusBadge kind="booking" status={change.to_status} />,
          time: formatDateTime(change.changed_at),
          actor: t(ACTOR_KEYS[change.actor]),
          note: (
            <>
              <TextLink href={partnerHref(`bookings/${change.booking_id}`)}>
                {change.customer_display_name ??
                  t('partner.bookings.unnamedGuest')}
              </TextLink>
              {` · ${change.listing_title ?? change.booking_reference}`}
            </>
          ),
        }))}
      />
    </Panel>
  );
}

/** Every status a booking went through, when, and by whom. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import Timeline from '../../../../components/workspace/Timeline.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useBookingHistoryQuery } from '../../../bookings/index.js';

const PREFIX = 'partner.bookings.history';

export default function BookingHistoryPanel({ booking }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { formatDateTime } = useWorkspaceFormat();
  const query = useBookingHistoryQuery(booking.id);
  const entries = query.data ?? [];

  const actorOf = (userId) => {
    if (userId === null) return t(`${PREFIX}.automatic`);
    if (userId === user.id) return t(`${PREFIX}.you`);
    return userId === booking.customer_user_id
      ? t(`${PREFIX}.guest`)
      : t(`${PREFIX}.colleague`);
  };

  return (
    <Panel
      title={t(`${PREFIX}.heading`)}
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={entries.length === 0 ? t(`${PREFIX}.empty`) : undefined}
    >
      <Timeline
        entries={entries.map((entry) => ({
          id: entry.id,
          title: <StatusBadge kind="booking" status={entry.to_status} />,
          time: formatDateTime(entry.changed_at),
          actor: actorOf(entry.changed_by),
        }))}
      />
    </Panel>
  );
}

BookingHistoryPanel.propTypes = {
  booking: PropTypes.shape({
    id: PropTypes.number.isRequired,
    customer_user_id: PropTypes.number.isRequired,
  }).isRequired,
};

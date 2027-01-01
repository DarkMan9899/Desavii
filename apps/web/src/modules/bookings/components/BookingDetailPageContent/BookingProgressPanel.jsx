/** Every status the booking went through, and when. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import Timeline from '../../../../components/workspace/Timeline.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { useBookingHistoryQuery } from '../../queries/useBookingHistoryQuery.js';
import BookingStatusBadge from '../BookingStatusBadge/BookingStatusBadge.jsx';

export default function BookingProgressPanel({ bookingId }) {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const query = useBookingHistoryQuery(bookingId);
  const entries = query.data ?? [];

  return (
    <Panel
      title={t('bookings.detail.history')}
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={
        entries.length === 0 ? t('bookings.detail.historyEmpty') : undefined
      }
    >
      <Timeline
        entries={entries.map((entry) => ({
          id: entry.id,
          title: <BookingStatusBadge status={entry.to_status} />,
          time: formatDateTime(entry.changed_at),
        }))}
      />
    </Panel>
  );
}

BookingProgressPanel.propTypes = {
  bookingId: PropTypes.number.isRequired,
};

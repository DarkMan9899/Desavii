/** The latest bookings of one customer or company. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminPanel from './AdminPanel.jsx';
import AdminTable from './AdminTable.jsx';
import AdminStatusBadge from './AdminStatusBadge.jsx';
import RecordLink from './RecordLink.jsx';

export default function RecentBookingsPanel({ title, emptyText, query }) {
  const { t } = useTranslation();
  const { formatAmount, formatDate } = useAdminFormat();
  const bookings = query.data ?? [];

  const columns = [
    {
      key: 'reference',
      header: t('admin.bookings.table.reference'),
      render: (booking) => (
        <RecordLink kind="booking" id={booking.id}>
          {booking.booking_reference}
        </RecordLink>
      ),
    },
    {
      key: 'status',
      header: t('admin.bookings.table.status'),
      render: (booking) => (
        <AdminStatusBadge kind="booking" status={booking.status} />
      ),
    },
    {
      key: 'submitted',
      header: t('admin.bookings.table.submitted'),
      isNoWrap: true,
      render: (booking) => formatDate(booking.requested_at),
    },
    {
      key: 'total',
      header: t('admin.bookings.table.total'),
      align: 'right',
      isNoWrap: true,
      render: (booking) => formatAmount(booking.total_amount, booking.currency),
    },
  ];

  return (
    <AdminPanel
      title={title}
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={bookings.length === 0 ? emptyText : undefined}
      isFlush={bookings.length > 0}
    >
      <AdminTable
        caption={title}
        columns={columns}
        rows={bookings}
        query={query}
        emptyTitle={emptyText}
        isFramed={false}
      />
    </AdminPanel>
  );
}

RecentBookingsPanel.propTypes = {
  title: PropTypes.string.isRequired,
  emptyText: PropTypes.string.isRequired,
  query: PropTypes.shape({
    // eslint-disable-next-line react/forbid-prop-types -- booking summaries as the API returns them
    data: PropTypes.array,
    isPending: PropTypes.bool,
    isError: PropTypes.bool,
    refetch: PropTypes.func,
  }).isRequired,
};

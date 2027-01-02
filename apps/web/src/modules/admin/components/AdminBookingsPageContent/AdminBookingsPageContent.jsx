/**
 * AdminBookingsPageContent — `/:locale/admin/bookings`. Every booking on
 * the marketplace: found by reference, customer or company, and narrowed
 * by status, refund review and the days it was made.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import { useAdminBookingsQuery } from '../../queries/useAdminBookingsQuery.js';
import { statusOptions } from '../../utils/adminStatus.js';
import AdminDateRangeField from '../shared/AdminDateRangeField.jsx';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSearchField from '../shared/AdminSearchField.jsx';
import AdminSortSelect, { DEFAULT_SORT } from '../shared/AdminSortSelect.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';

const DEFAULT_FILTERS = {
  keyword: '',
  status: '',
  refundStatus: '',
  createdFrom: '',
  createdTo: '',
  sort: DEFAULT_SORT,
};
const STATUSES = [
  'DRAFT',
  'PENDING_VENDOR',
  'CONFIRMED',
  'REJECTED',
  'CANCELLED_BY_CUSTOMER',
  'CANCELLED_BY_VENDOR',
  'COMPLETED',
  'NO_SHOW',
  'EXPIRED',
];
// "Not applicable", the state of almost every booking, is not a choice.
const REFUND_STATUSES = [
  'REQUIRES_MANUAL_REVIEW',
  'AUTO_REFUNDED',
  'MANUALLY_REFUNDED',
  'RESOLVED_NO_REFUND',
  'REFUND_FAILED',
];

export default function AdminBookingsPageContent() {
  const { t } = useTranslation();
  const { formatAmount, formatDate, formatDay } = useAdminFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const query = useAdminBookingsQuery(filters);
  const bookings = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const columns = [
    {
      key: 'reference',
      header: t('admin.bookings.table.reference'),
      isNoWrap: true,
      render: (booking) => (
        <RecordLink kind="booking" id={booking.id}>
          {booking.booking_reference}
        </RecordLink>
      ),
    },
    {
      key: 'customer',
      header: t('admin.bookings.table.customer'),
      render: (booking) => (
        <RecordLink kind="user" id={booking.customer_user_id}>
          {booking.customer_display_name ??
            t('admin.bookings.table.customerLink', {
              id: booking.customer_user_id,
            })}
        </RecordLink>
      ),
    },
    {
      key: 'partner',
      header: t('admin.bookings.table.partner'),
      render: (booking) => (
        <RecordLink kind="partner" id={booking.partner_id}>
          {booking.partner_display_name ??
            t('admin.bookings.table.partnerLink', { id: booking.partner_id })}
        </RecordLink>
      ),
    },
    {
      key: 'startsOn',
      header: t('admin.bookings.table.startsOn'),
      isNoWrap: true,
      render: (booking) => formatDay(booking.date_from),
    },
    {
      key: 'submitted',
      header: t('admin.bookings.table.submitted'),
      isNoWrap: true,
      render: (booking) => formatDate(booking.requested_at),
    },
    {
      key: 'status',
      header: t('admin.bookings.table.status'),
      render: (booking) => (
        <AdminStatusBadge kind="booking" status={booking.status} />
      ),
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
    <AdminPage
      title={t('admin.bookings.heading')}
      description={t('admin.bookings.description')}
    >
      <AdminFilters
        activeCount={activeCount}
        onClear={clearFilters}
        search={
          <AdminSearchField
            label={t('admin.bookings.filters.keywordLabel')}
            placeholder={t('admin.bookings.filters.keywordPlaceholder')}
            value={filters.keyword}
            onSearch={(keyword) => updateFilters({ keyword })}
          />
        }
      >
        <AdminFilterSelect
          label={t('admin.bookings.filters.statusLabel')}
          allLabel={t('admin.bookings.filters.statusAll')}
          options={statusOptions(t, 'booking', STATUSES)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
        <AdminFilterSelect
          label={t('admin.bookings.filters.refundStatusLabel')}
          allLabel={t('admin.bookings.filters.refundStatusAll')}
          options={statusOptions(t, 'refund', REFUND_STATUSES)}
          value={filters.refundStatus}
          onChange={(refundStatus) => updateFilters({ refundStatus })}
        />
        <AdminDateRangeField
          label={t('admin.bookings.filters.createdLabel')}
          from={filters.createdFrom}
          to={filters.createdTo}
          onChange={({ from, to }) =>
            updateFilters({ createdFrom: from, createdTo: to })
          }
        />
        <AdminSortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </AdminFilters>

      <AdminTable
        caption={t('admin.bookings.heading')}
        columns={columns}
        rows={bookings}
        query={query}
        emptyTitle={t('admin.bookings.empty.title')}
        emptyDescription={t('admin.bookings.empty.description')}
      />
    </AdminPage>
  );
}

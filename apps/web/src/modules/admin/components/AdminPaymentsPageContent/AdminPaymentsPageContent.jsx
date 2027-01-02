/**
 * AdminPaymentsPageContent — `/:locale/admin/payments`. Every payment on
 * the marketplace, with the booking it belongs to. While online payments
 * are switched off the page says so above the records.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { usePaymentsConfigQuery } from '../../../payments/index.js';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import { useAdminPaymentsQuery } from '../../queries/useAdminPaymentsQuery.js';
import { statusOptions } from '../../utils/adminStatus.js';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSortSelect, { DEFAULT_SORT } from '../shared/AdminSortSelect.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import PaymentsPausedNotice from '../shared/PaymentsPausedNotice.jsx';
import RecordLink from '../shared/RecordLink.jsx';

const DEFAULT_FILTERS = { status: '', sort: DEFAULT_SORT };
const STATUSES = [
  'CREATED',
  'REQUIRES_ACTION',
  'PROCESSING',
  'AUTHORIZED',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
];

export default function AdminPaymentsPageContent() {
  const { t } = useTranslation();
  const { formatAmount, formatDate } = useAdminFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const { data: paymentsConfig } = usePaymentsConfigQuery();
  const query = useAdminPaymentsQuery(filters);
  const payments = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const columns = [
    {
      key: 'reference',
      header: t('admin.payments.table.reference'),
      isNoWrap: true,
      render: (payment) => (
        <RecordLink kind="payment" id={payment.id}>
          {payment.payment_reference}
        </RecordLink>
      ),
    },
    {
      key: 'booking',
      header: t('admin.payments.table.booking'),
      render: (payment) => (
        <RecordLink kind="booking" id={payment.booking_id}>
          {t('admin.payments.table.bookingLink', { id: payment.booking_id })}
        </RecordLink>
      ),
    },
    {
      key: 'created',
      header: t('admin.payments.table.created'),
      isNoWrap: true,
      render: (payment) => formatDate(payment.created_at),
    },
    {
      key: 'provider',
      header: t('admin.payments.table.provider'),
      render: (payment) =>
        t(`payments.provider.${payment.provider}`, {
          defaultValue: payment.provider,
        }),
    },
    {
      key: 'status',
      header: t('admin.payments.table.status'),
      render: (payment) => (
        <AdminStatusBadge kind="payment" status={payment.status} />
      ),
    },
    {
      key: 'total',
      header: t('admin.payments.table.total'),
      align: 'right',
      isNoWrap: true,
      render: (payment) => formatAmount(payment.total_amount, payment.currency),
    },
  ];

  return (
    <AdminPage
      title={t('admin.payments.heading')}
      description={t('admin.payments.description')}
    >
      {paymentsConfig && !paymentsConfig.enabled && <PaymentsPausedNotice />}

      <AdminFilters activeCount={activeCount} onClear={clearFilters}>
        <AdminFilterSelect
          label={t('admin.payments.filters.statusLabel')}
          allLabel={t('admin.payments.filters.statusAll')}
          options={statusOptions(t, 'payment', STATUSES)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
        <AdminSortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </AdminFilters>

      <AdminTable
        caption={t('admin.payments.heading')}
        columns={columns}
        rows={payments}
        query={query}
        emptyTitle={t('admin.payments.empty.title')}
        emptyDescription={t('admin.payments.empty.description')}
      />
    </AdminPage>
  );
}

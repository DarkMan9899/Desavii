/**
 * AdminContactInquiriesPageContent — `/:locale/admin/contact-inquiries`.
 * Messages sent through the public Contact page. One opens beside the list,
 * so the list keeps its place.
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminContactInquiriesQuery } from '../../../contact/index.js';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import { ADMIN_STATUS_KINDS, statusOptions } from '../../utils/adminStatus.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSortSelect, { DEFAULT_SORT } from '../shared/AdminSortSelect.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import InquiryDrawer from './InquiryDrawer.jsx';

const PREFIX = 'admin.contactInquiries';
const DEFAULT_FILTERS = { status: '', sort: DEFAULT_SORT };
const STATUSES = Object.keys(ADMIN_STATUS_KINDS.inquiry.variants);

export default function AdminContactInquiriesPageContent() {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const query = useAdminContactInquiriesQuery({
    status: filters.status || undefined,
    sort: filters.sort,
  });
  const inquiries = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  const [opened, setOpened] = useState(null);

  const columns = [
    { key: 'subject', header: t(`${PREFIX}.columns.subject`) },
    {
      key: 'type',
      header: t(`${PREFIX}.columns.type`),
      render: (row) => t(`contact.inquiryTypes.${row.type}`),
    },
    { key: 'email', header: t(`${PREFIX}.columns.email`) },
    {
      key: 'status',
      header: t(`${PREFIX}.columns.status`),
      render: (row) => <AdminStatusBadge kind="inquiry" status={row.status} />,
    },
    {
      key: 'createdAt',
      header: t(`${PREFIX}.columns.date`),
      render: (row) => formatDateTime(row.created_at),
    },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <ActionButton
          action={{
            label: t(`${PREFIX}.viewAction`),
            run: () => setOpened(row),
          }}
        />
      ),
    },
  ];

  return (
    <AdminPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
    >
      <AdminFilters activeCount={activeCount} onClear={clearFilters}>
        <AdminFilterSelect
          label={t(`${PREFIX}.filters.statusLabel`)}
          allLabel={t(`${PREFIX}.filters.statusAll`)}
          options={statusOptions(t, 'inquiry', STATUSES)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
        <AdminSortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </AdminFilters>
      <AdminTable
        caption={t(`${PREFIX}.heading`)}
        columns={columns}
        rows={inquiries}
        query={query}
        emptyTitle={t(`${PREFIX}.empty.title`)}
        emptyDescription={t(`${PREFIX}.empty.description`)}
      />
      {opened && (
        <InquiryDrawer inquiry={opened} onClose={() => setOpened(null)} />
      )}
    </AdminPage>
  );
}

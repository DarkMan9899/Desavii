/**
 * AdminManagersPageContent — `/:locale/admin/managers`. Everyone with the
 * Manager role and how many companies each looks after. The role is given
 * to an existing user, found by name; companies are assigned on the
 * manager's own page.
 */

import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UserPlus } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import { useManagersQuery } from '../../../managers/index.js';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSortSelect, { DEFAULT_SORT } from '../shared/AdminSortSelect.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import PromoteManagerDialog from './PromoteManagerDialog.jsx';

const DEFAULT_FILTERS = { sort: DEFAULT_SORT };
const ICON_SIZE = 18;

export default function AdminManagersPageContent() {
  const { t } = useTranslation();
  const { formatDate, formatNumber } = useAdminFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const query = useManagersQuery(filters);
  const managers = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  const [isPromoting, setIsPromoting] = useState(false);
  const closeDialog = useCallback(() => setIsPromoting(false), []);

  const columns = [
    {
      key: 'name',
      header: t('admin.managers.columns.name'),
      render: (manager) => (
        <RecordLink kind="manager" id={manager.user_id}>
          {`${manager.first_name} ${manager.last_name}`}
        </RecordLink>
      ),
    },
    { key: 'email', header: t('admin.managers.columns.email') },
    {
      key: 'assignedCompanies',
      header: t('admin.managers.columns.assignedCompanies'),
      align: 'right',
      render: (manager) => formatNumber(manager.assigned_company_count),
    },
    {
      key: 'registered',
      header: t('admin.users.table.joined'),
      isNoWrap: true,
      render: (manager) => formatDate(manager.created_at),
    },
  ];

  return (
    <AdminPage
      title={t('admin.managers.heading')}
      description={t('admin.managers.description')}
      actions={
        <Button
          onClick={() => setIsPromoting(true)}
          iconLeft={<UserPlus size={ICON_SIZE} aria-hidden="true" />}
        >
          {t('admin.managers.addAction')}
        </Button>
      }
    >
      <AdminFilters activeCount={activeCount} onClear={clearFilters}>
        <AdminSortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </AdminFilters>
      <AdminTable
        caption={t('admin.managers.heading')}
        columns={columns}
        rows={managers}
        rowKey="user_id"
        query={query}
        emptyTitle={t('admin.managers.empty.title')}
        emptyDescription={t('admin.managers.empty.description')}
      />
      {isPromoting && <PromoteManagerDialog onClose={closeDialog} />}
    </AdminPage>
  );
}

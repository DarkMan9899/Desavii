/**
 * AdminUsersPageContent — `/:locale/admin/users`. Everyone with an account:
 * who they are, their roles, whether they can sign in, and suspending or
 * giving back an account right from the list. The search and filters live
 * in the address, so a filtered list is a link.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import useUserStatusAction from '../../hooks/useUserStatusAction.js';
import { useAdminUsersQuery } from '../../queries/useAdminUsersQuery.js';
import { statusOptions } from '../../utils/adminStatus.js';
import { PLATFORM_ROLES, roleName } from '../../utils/platformRoles.js';
import ActionButton from '../shared/ActionButton.jsx';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSearchField from '../shared/AdminSearchField.jsx';
import AdminSortSelect, { DEFAULT_SORT } from '../shared/AdminSortSelect.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import UserRoles from '../shared/UserRoles.jsx';

const DEFAULT_FILTERS = {
  keyword: '',
  status: '',
  role: '',
  sort: DEFAULT_SORT,
};
const STATUSES = ['ACTIVE', 'SUSPENDED', 'BANNED', 'PENDING_DELETION'];

export default function AdminUsersPageContent() {
  const { t } = useTranslation();
  const { formatDate } = useAdminFormat();
  const getStatusAction = useUserStatusAction();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const query = useAdminUsersQuery(filters);
  const users = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );

  const columns = [
    {
      key: 'name',
      header: t('admin.users.table.name'),
      render: (user) => (
        <RecordLink kind="user" id={user.id}>
          {`${user.first_name} ${user.last_name}`}
        </RecordLink>
      ),
    },
    { key: 'email', header: t('admin.users.table.email') },
    {
      key: 'roles',
      header: t('admin.users.table.roles'),
      render: (user) => <UserRoles roles={user.role_codes} />,
    },
    {
      key: 'status',
      header: t('admin.users.table.status'),
      render: (user) => (
        <AdminStatusBadge kind="user" status={user.status_code} />
      ),
    },
    {
      key: 'joined',
      header: t('admin.users.table.joined'),
      isNoWrap: true,
      render: (user) => formatDate(user.created_at),
    },
    {
      key: 'actions',
      header: '',
      render: (user) => <ActionButton action={getStatusAction(user)} />,
    },
  ];

  return (
    <AdminPage
      title={t('admin.users.heading')}
      description={t('admin.users.description')}
    >
      <AdminFilters
        activeCount={activeCount}
        onClear={clearFilters}
        search={
          <AdminSearchField
            label={t('admin.users.filters.keywordLabel')}
            placeholder={t('admin.users.filters.keywordPlaceholder')}
            value={filters.keyword}
            onSearch={(keyword) => updateFilters({ keyword })}
          />
        }
      >
        <AdminFilterSelect
          label={t('admin.users.filters.statusLabel')}
          allLabel={t('admin.users.filters.statusAll')}
          options={statusOptions(t, 'user', STATUSES)}
          value={filters.status}
          onChange={(status) => updateFilters({ status })}
        />
        <AdminFilterSelect
          label={t('admin.users.filters.roleLabel')}
          allLabel={t('admin.users.filters.roleAll')}
          options={PLATFORM_ROLES.map((code) => ({
            value: code,
            label: roleName(t, code),
          }))}
          value={filters.role}
          onChange={(role) => updateFilters({ role })}
        />
        <AdminSortSelect
          value={filters.sort}
          onChange={(sort) => updateFilters({ sort })}
        />
      </AdminFilters>

      <AdminTable
        caption={t('admin.users.heading')}
        columns={columns}
        rows={users}
        query={query}
        emptyTitle={t('admin.users.empty.title')}
        emptyDescription={t('admin.users.empty.description')}
      />
    </AdminPage>
  );
}

/**
 * AdminAuditLogsPageContent — `/:locale/admin/audit-logs`. Who did what, to
 * which record, and when. Nothing here can be changed or undone.
 *
 * The filters by kind of action and of record offer everything that has a
 * name in the locale files. An action added later than its name still
 * reads as words, never as its code.
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import { useAdminAuditLogsQuery } from '../../queries/useAdminAuditLogsQuery.js';
import ActionButton from '../shared/ActionButton.jsx';
import { auditActionLabel, auditTargetLabel } from '../../utils/auditLabels.js';
import AdminDateRangeField from '../shared/AdminDateRangeField.jsx';
import AdminFilters from '../shared/AdminFilters.jsx';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import AdminSearchField from '../shared/AdminSearchField.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import AuditEntryDrawer from './AuditEntryDrawer.jsx';

const PREFIX = 'admin.auditLogs';
const DEFAULT_FILTERS = {
  action: '',
  targetType: '',
  actorId: '',
  targetId: '',
  dateFrom: '',
  dateTo: '',
};

/** Everything named under one locale key, in alphabetical order. */
function useNamedOptions(key) {
  const { t } = useTranslation();
  const { locale } = useParams();
  return useMemo(
    () =>
      Object.entries(t(`${PREFIX}.${key}`, { returnObjects: true }))
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, locale)),
    [t, key, locale],
  );
}

export default function AdminAuditLogsPageContent() {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const { filters, updateFilters, activeCount, clearFilters } =
    useAdminListFilters(DEFAULT_FILTERS);
  const query = useAdminAuditLogsQuery(filters);
  const entries = useMemo(
    () => query.data?.pages.flatMap((page) => page.results) ?? [],
    [query.data],
  );
  const [opened, setOpened] = useState(null);
  const actionOptions = useNamedOptions('action');
  const targetTypeOptions = useNamedOptions('targetType');

  const columns = [
    {
      key: 'createdAt',
      header: t(`${PREFIX}.table.timestamp`),
      render: (entry) => formatDateTime(entry.created_at),
    },
    {
      key: 'actor',
      header: t(`${PREFIX}.table.actor`),
      render: (entry) =>
        entry.actor_id ? (
          <RecordLink kind="user" id={entry.actor_id}>
            {entry.actor_name || `${EMPTY_VALUE} #${entry.actor_id}`}
          </RecordLink>
        ) : (
          t(`${PREFIX}.systemActor`)
        ),
    },
    {
      key: 'action',
      header: t(`${PREFIX}.table.action`),
      render: (entry) => auditActionLabel(t, entry.action),
    },
    {
      key: 'target',
      header: t(`${PREFIX}.table.target`),
      render: (entry) => (
        <RecordLink kind={entry.target_type} id={entry.target_id}>
          {auditTargetLabel(t, entry)}
        </RecordLink>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (entry) => (
        <ActionButton
          action={{
            label: t(`${PREFIX}.detailsAction`),
            run: () => setOpened(entry),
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
          label={t(`${PREFIX}.filters.actionLabel`)}
          allLabel={t(`${PREFIX}.filters.actionAll`)}
          options={actionOptions}
          value={filters.action}
          onChange={(action) => updateFilters({ action })}
        />
        <AdminFilterSelect
          label={t(`${PREFIX}.filters.targetTypeLabel`)}
          allLabel={t(`${PREFIX}.filters.targetTypeAll`)}
          options={targetTypeOptions}
          value={filters.targetType}
          onChange={(targetType) => updateFilters({ targetType })}
        />
        <AdminSearchField
          type="number"
          label={t(`${PREFIX}.filters.targetIdLabel`)}
          placeholder={t(`${PREFIX}.filters.targetIdPlaceholder`)}
          value={filters.targetId}
          onSearch={(targetId) => updateFilters({ targetId })}
        />
        <AdminSearchField
          type="number"
          label={t(`${PREFIX}.filters.actorIdLabel`)}
          placeholder={t(`${PREFIX}.filters.actorIdPlaceholder`)}
          value={filters.actorId}
          onSearch={(actorId) => updateFilters({ actorId })}
        />
        <AdminDateRangeField
          label={t(`${PREFIX}.filters.dateRangeLabel`)}
          from={filters.dateFrom}
          to={filters.dateTo}
          onChange={({ from, to }) =>
            updateFilters({ dateFrom: from, dateTo: to })
          }
        />
      </AdminFilters>
      <AdminTable
        caption={t(`${PREFIX}.heading`)}
        columns={columns}
        rows={entries}
        query={query}
        emptyTitle={t(`${PREFIX}.empty.title`)}
        emptyDescription={t(`${PREFIX}.empty.description`)}
      />
      {opened && (
        <AuditEntryDrawer
          entry={opened}
          actionLabel={auditActionLabel(t, opened.action)}
          targetLabel={auditTargetLabel(t, opened)}
          onFilter={(changes) =>
            updateFilters({ ...DEFAULT_FILTERS, ...changes })
          }
          onClose={() => setOpened(null)}
        />
      )}
    </AdminPage>
  );
}

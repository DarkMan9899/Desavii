/** Every synchronisation conflict nobody has reviewed yet, oldest first. */

import { useTranslation } from 'react-i18next';
import { useAdminInventoryConflictsOverviewQuery } from '../../../availability/index.js';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import ActionButtons from '../shared/ActionButtons.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import InspectLink from './InspectLink.jsx';
import useConflictActions, { conflictTypeName } from './useConflictActions.js';

export default function ConflictsOverviewPanel() {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const query = useAdminInventoryConflictsOverviewQuery();
  const getActions = useConflictActions();
  const title = t('admin.inventory.overview.conflictsHeading');

  const columns = [
    {
      key: 'listing',
      header: t('admin.inventory.overview.columns.listing'),
      render: (row) => <InspectLink row={row} />,
    },
    {
      key: 'partner',
      header: t('admin.inventory.overview.columns.partner'),
      render: (row) => (
        <RecordLink kind="partner" id={row.partner_id}>
          {row.partner_display_name}
        </RecordLink>
      ),
    },
    {
      key: 'type',
      header: t('admin.inventory.conflicts.columns.type'),
      render: (row) => conflictTypeName(t, row),
    },
    {
      key: 'event',
      header: t('admin.inventory.conflicts.columns.event'),
      render: (row) => row.external_event_uid || EMPTY_VALUE,
    },
    {
      key: 'createdAt',
      header: t('admin.inventory.conflicts.columns.createdAt'),
      render: (row) => formatDateTime(row.created_at),
    },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <ActionButtons actions={getActions(row.connection_id, row)} />
      ),
    },
  ];

  return (
    <AdminPanel title={title} isFlush>
      <AdminTable
        caption={title}
        columns={columns}
        rows={query.data ?? []}
        query={query}
        emptyTitle={t('admin.inventory.overview.conflictsEmptyTitle')}
        emptyDescription={t(
          'admin.inventory.overview.conflictsEmptyDescription',
        )}
        isFramed={false}
      />
    </AdminPanel>
  );
}

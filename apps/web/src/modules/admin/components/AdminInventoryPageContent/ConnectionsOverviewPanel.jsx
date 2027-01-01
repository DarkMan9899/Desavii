/** Every active calendar connection of every company, failing ones first. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useAdminInventoryOverviewQuery } from '../../../availability/index.js';
import useAdminFormat, { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import { statusOptions } from '../../utils/adminStatus.js';
import AdminFilterSelect from '../shared/AdminFilterSelect.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import RecordLink from '../shared/RecordLink.jsx';
import InspectLink from './InspectLink.jsx';

const STATUSES = ['ACTIVE', 'ERROR', 'PAUSED'];

export default function ConnectionsOverviewPanel({ status, onStatusChange }) {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const query = useAdminInventoryOverviewQuery();
  const connections = (query.data ?? []).filter(
    (connection) => !status || connection.status === status,
  );
  const title = t('admin.inventory.overview.connectionsHeading');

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
    { key: 'name', header: t('admin.inventory.connections.columns.name') },
    {
      key: 'type',
      header: t('admin.inventory.connections.columns.type'),
      render: (row) =>
        t(`partner.connections.connectorTypes.${row.connector_type}`, {
          defaultValue: row.connector_type,
        }),
    },
    {
      key: 'status',
      header: t('admin.inventory.connections.columns.status'),
      render: (row) => (
        <AdminStatusBadge kind="connection" status={row.status} />
      ),
    },
    {
      key: 'lastSync',
      header: t('admin.inventory.connections.columns.lastSync'),
      render: (row) =>
        row.last_successful_sync_at
          ? formatDateTime(row.last_successful_sync_at)
          : t('admin.inventory.connections.neverSynced'),
    },
    {
      key: 'lastError',
      header: t('admin.inventory.overview.columns.lastError'),
      render: (row) => row.last_error || EMPTY_VALUE,
    },
  ];

  return (
    <AdminPanel
      title={title}
      actions={
        <AdminFilterSelect
          label={t('admin.inventory.overview.statusFilterLabel')}
          allLabel={t('admin.inventory.overview.statusAll')}
          options={statusOptions(t, 'connection', STATUSES)}
          value={status}
          onChange={onStatusChange}
        />
      }
      isFlush
    >
      <AdminTable
        caption={title}
        columns={columns}
        rows={connections}
        query={query}
        emptyTitle={t('admin.inventory.overview.connectionsEmptyTitle')}
        isFramed={false}
      />
    </AdminPanel>
  );
}

ConnectionsOverviewPanel.propTypes = {
  // A connection status, or empty for all of them.
  status: PropTypes.string.isRequired,
  onStatusChange: PropTypes.func.isRequired,
};

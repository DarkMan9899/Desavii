/** The company's calendar connections; one opens its history beside them. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Badge } from '@desavii/ui/components/primitives';
import { useInventoryConnectionsQuery } from '../../../availability/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import ActionButtons from '../shared/ActionButtons.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import AdminTable from '../shared/AdminTable.jsx';
import ConnectionDrawer from './ConnectionDrawer.jsx';
import useConnectionActions, { isReachable } from './useConnectionActions.js';

const PREFIX = 'admin.inventory.connections';

export default function ConnectionsTable({ partnerId }) {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const query = useInventoryConnectionsQuery(partnerId);
  const getActions = useConnectionActions(partnerId);
  const [opened, setOpened] = useState(null);

  const columns = [
    { key: 'name', header: t(`${PREFIX}.columns.name`) },
    {
      key: 'type',
      header: t(`${PREFIX}.columns.type`),
      render: (row) =>
        t(`partner.connections.connectorTypes.${row.connector_type}`, {
          defaultValue: row.connector_type,
        }),
    },
    {
      key: 'status',
      header: t(`${PREFIX}.columns.status`),
      render: (row) =>
        isReachable(row) ? (
          <AdminStatusBadge kind="connection" status={row.status} />
        ) : (
          <Badge
            variant="neutral"
            size="sm"
            label={t(`${PREFIX}.notImplemented`)}
          />
        ),
    },
    {
      key: 'lastSync',
      header: t(`${PREFIX}.columns.lastSync`),
      render: (row) =>
        row.last_successful_sync_at
          ? formatDateTime(row.last_successful_sync_at)
          : t(`${PREFIX}.neverSynced`),
    },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <ActionButtons
          actions={[
            {
              id: 'details',
              label: t(`${PREFIX}.detailsAction`),
              run: () => setOpened(row),
            },
            ...getActions(row),
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <AdminTable
        caption={t(`${PREFIX}.tabLabel`)}
        columns={columns}
        rows={query.data ?? []}
        query={query}
        emptyTitle={t(`${PREFIX}.emptyTitle`)}
        isFramed={false}
      />
      {opened && (
        <ConnectionDrawer connection={opened} onClose={() => setOpened(null)} />
      )}
    </>
  );
}

ConnectionsTable.propTypes = { partnerId: PropTypes.number.isRequired };

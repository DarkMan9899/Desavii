/**
 * Connections (`/:locale/partner/connections`): the calendars the company
 * exchanges with other booking sites. One is read so that what is sold
 * there closes here; one is shared so that the other site closes what is
 * taken here. Only the owner gets this far (`MANAGE_CONNECTIONS` on the
 * route, and on the server).
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import RecordTable from '../../../../components/workspace/RecordTable.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  useCreateInventoryConnectionMutation,
  useInventoryConnectionsQuery,
  useSetInventoryConnectionMappingMutation,
  useUpdateInventoryConnectionMutation,
} from '../../../availability/index.js';
import { useCompanyListingsQuery } from '../../../listings/index.js';
import PartnerPage from '../shared/PartnerPage.jsx';
import ConnectionDialog from './ConnectionDialog.jsx';
import ConnectionDrawer from './ConnectionDrawer.jsx';
import { toConnectionChanges, toNewConnection } from './connectionForm.js';
import { readsCalendar } from './connectionPurpose.js';
import useConnectionActions from './useConnectionActions.js';

const PREFIX = 'partner.connections';
const VIEWS = Object.freeze({ ADD: 'add', DETAILS: 'details', EDIT: 'edit' });

export default function PartnerConnectionsPageContent() {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const runAction = useWorkspaceAction();
  const { activePartnerId } = usePartnerContext();
  // { kind, id }: what is open over the list
  const [view, setView] = useState(null);

  const query = useInventoryConnectionsQuery(activePartnerId);
  const { data: listings = [] } = useCompanyListingsQuery(activePartnerId);
  const create = useCreateInventoryConnectionMutation(activePartnerId);
  const update = useUpdateInventoryConnectionMutation(activePartnerId);
  const setUnit = useSetInventoryConnectionMappingMutation(activePartnerId);
  const { getActions, readNow } = useConnectionActions(activePartnerId);

  const connections = query.data ?? [];
  const opened = connections.find(({ id }) => id === view?.id);
  const listingTitle = ({ listing_id: id }) => {
    const listing = listings.find((candidate) => candidate.id === id);
    return listing?.title ?? listing?.slug;
  };
  const showDetails = (id) => setView({ kind: VIEWS.DETAILS, id });

  async function add(values) {
    let created;
    const isDone = await runAction({
      perform: async () => {
        const response = await create.mutateAsync(
          toNewConnection(values, activePartnerId),
        );
        created = response.data;
      },
      successMessage: t(`${PREFIX}.createSuccess`),
      errorMessage: t(`${PREFIX}.createError`),
    });
    if (!isDone) return;
    showDetails(created.id);
    if (readsCalendar(created)) await readNow(created.id);
  }

  async function saveChanges(connection, values) {
    const { id } = connection;
    const { fields, unitId } = toConnectionChanges(values, connection);
    const isDone = await runAction({
      perform: async () => {
        if (fields) await update.mutateAsync({ id, ...fields });
        if (unitId) await setUnit.mutateAsync({ id, bookableUnitId: unitId });
      },
      successMessage: t(`${PREFIX}.updateSuccess`),
      errorMessage: t(`${PREFIX}.updateError`),
    });
    if (!isDone) return;
    showDetails(id);
    const isReadAnew = Boolean(fields?.config || unitId);
    if (isReadAnew && readsCalendar(connection)) await readNow(id);
  }

  const columns = [
    { key: 'name', header: t(`${PREFIX}.columns.name`) },
    {
      key: 'listing',
      header: t(`${PREFIX}.form.listingLabel`),
      render: (row) => listingTitle(row),
    },
    {
      key: 'direction',
      header: t(`${PREFIX}.columns.purpose`),
      render: (row) => t(`${PREFIX}.purposes.${row.direction}`),
    },
    {
      key: 'status',
      header: t(`${PREFIX}.columns.status`),
      render: (row) => <StatusBadge kind="connection" status={row.status} />,
    },
    {
      key: 'lastSync',
      header: t(`${PREFIX}.columns.lastSync`),
      render: (row) =>
        readsCalendar(row) && !row.last_successful_sync_at
          ? t(`${PREFIX}.neverSynced`)
          : formatDateTime(
              readsCalendar(row) ? row.last_successful_sync_at : null,
            ),
    },
    {
      key: 'actions',
      render: (row) => (
        <ActionButtons
          actions={[
            {
              id: 'details',
              label: t(`${PREFIX}.detailsAction`),
              run: () => showDetails(row.id),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
      actions={
        <Button onClick={() => setView({ kind: VIEWS.ADD })}>
          {t(`${PREFIX}.addAction`)}
        </Button>
      }
    >
      <RecordTable
        caption={t(`${PREFIX}.heading`)}
        columns={columns}
        rows={connections}
        query={query}
        emptyTitle={t(`${PREFIX}.emptyTitle`)}
        emptyDescription={t(`${PREFIX}.emptyDescription`)}
      />

      {view?.kind === VIEWS.ADD && (
        <ConnectionDialog
          listings={listings}
          onClose={() => setView(null)}
          onSave={(values) => add(values)}
          isSending={create.isPending}
        />
      )}
      {view?.kind === VIEWS.EDIT && opened && (
        <ConnectionDialog
          connection={opened}
          listings={listings}
          onClose={() => showDetails(opened.id)}
          onSave={(values) => saveChanges(opened, values)}
          isSending={update.isPending || setUnit.isPending}
        />
      )}
      {view?.kind === VIEWS.DETAILS && opened && (
        <ConnectionDrawer
          connection={opened}
          listingTitle={listingTitle(opened)}
          actions={getActions(opened, {
            onEdit: () => setView({ kind: VIEWS.EDIT, id: opened.id }),
            onDisconnected: () => setView(null),
          })}
          onClose={() => setView(null)}
        />
      )}
    </PartnerPage>
  );
}

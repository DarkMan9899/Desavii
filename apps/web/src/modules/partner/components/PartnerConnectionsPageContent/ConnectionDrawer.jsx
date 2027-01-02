/**
 * One connection: how it is doing, the address to give the other site, the
 * dates sold on both sides, and every time the other calendar was read.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Alert, Drawer } from '@desavii/ui/components/feedback-overlays';
import CopyButton from '../../../../components/CopyButton/CopyButton.jsx';
import ActionButtons from '../../../../components/workspace/ActionButtons.jsx';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import RecordRows from '../../../../components/workspace/RecordRows.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import Timeline from '../../../../components/workspace/Timeline.jsx';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  useBookableUnitsQuery,
  useConnectionConflictsQuery,
  useConnectionSyncRunsQuery,
  useResolveConnectionConflictMutation,
} from '../../../availability/index.js';
import unitName from '../../utils/unitName.js';
import {
  isSharing,
  readsCalendar,
  sharedCalendarUrl,
} from './connectionPurpose.js';
import describeFeedError from './feedError.js';
import styles from './ConnectionDrawer.module.scss';

const PREFIX = 'partner.connections';

function SharedCalendar({ token }) {
  const { t } = useTranslation();
  const address = sharedCalendarUrl(token);
  return (
    <Panel
      title={t(`${PREFIX}.share.title`)}
      description={t(`${PREFIX}.share.description`)}
    >
      <Stack gap="3" align="flex-start">
        <code className={styles.address}>{address}</code>
        <CopyButton text={address} label={t(`${PREFIX}.share.copyAction`)} />
      </Stack>
    </Panel>
  );
}

SharedCalendar.propTypes = { token: PropTypes.string.isRequired };

function Conflicts({ connectionId }) {
  const { t } = useTranslation();
  const { formatDay, formatDateTime } = useWorkspaceFormat();
  const runAction = useWorkspaceAction();
  const query = useConnectionConflictsQuery(connectionId);
  const resolve = useResolveConnectionConflictMutation();
  const conflicts = query.data ?? [];

  const askToResolve = (conflictId) =>
    runAction({
      confirmation: {
        title: t(`${PREFIX}.resolveConfirmTitle`),
        description: t(`${PREFIX}.resolveConfirmDescription`),
        confirmLabel: t(`${PREFIX}.resolveConfirmAction`),
      },
      perform: () => resolve.mutateAsync({ id: connectionId, conflictId }),
      successMessage: t(`${PREFIX}.resolveSuccess`),
      errorMessage: t(`${PREFIX}.resolveError`),
    });

  const describe = ({ conflict_type: type, details, created_at: metAt }) =>
    [
      t(`${PREFIX}.conflictTypes.${type}`, { defaultValue: type }),
      details?.dateFrom
        ? `${formatDay(details.dateFrom)} – ${formatDay(details.dateTo)}`
        : formatDateTime(metAt),
    ].join(' · ');

  return (
    <Panel
      title={t(`${PREFIX}.conflicts.title`)}
      description={t(`${PREFIX}.conflicts.description`)}
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={
        conflicts.length === 0 ? t(`${PREFIX}.conflicts.emptyTitle`) : undefined
      }
    >
      <RecordRows
        rows={conflicts.map((conflict) => ({
          key: conflict.id,
          name: describe(conflict),
          detail: (
            <ActionButtons
              actions={[
                {
                  id: 'resolve',
                  label: t(`${PREFIX}.resolveAction`),
                  isRunning:
                    resolve.isPending &&
                    resolve.variables?.conflictId === conflict.id,
                  run: () => askToResolve(conflict.id),
                },
              ]}
            />
          ),
        }))}
      />
    </Panel>
  );
}

Conflicts.propTypes = { connectionId: PropTypes.number.isRequired };

function History({ connectionId }) {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const query = useConnectionSyncRunsQuery(connectionId);
  const runs = query.data ?? [];

  return (
    <Panel
      title={t(`${PREFIX}.syncRuns.title`)}
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={
        runs.length === 0 ? t(`${PREFIX}.syncRuns.emptyTitle`) : undefined
      }
    >
      <Timeline
        entries={runs.map((run) => ({
          id: run.id,
          title: <StatusBadge kind="connectionSync" status={run.status} />,
          time: formatDateTime(run.started_at),
          actor: t(`${PREFIX}.syncTriggers.${run.trigger_code}`, {
            defaultValue: run.trigger_code,
          }),
          note:
            run.status === 'FAILED'
              ? describeFeedError(t, run.error_code)
              : t(`${PREFIX}.syncRuns.changes`, {
                  created: run.records_created,
                  updated: run.records_updated,
                  skipped: run.records_skipped,
                }),
        }))}
      />
    </Panel>
  );
}

History.propTypes = { connectionId: PropTypes.number.isRequired };

export default function ConnectionDrawer({
  connection,
  listingTitle = undefined,
  actions,
  onClose,
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const unitsQuery = useBookableUnitsQuery(connection.listing_id ?? undefined);
  const unit = unitsQuery.data?.find(
    ({ id }) => id === connection.bookable_unit_id,
  );
  const isRead = readsCalendar(connection);
  const isShared =
    isSharing(connection.direction) && Boolean(connection.export_token);

  const facts = [
    {
      label: t(`${PREFIX}.columns.purpose`),
      value: t(`${PREFIX}.purposes.${connection.direction}`),
    },
    {
      label: t(`${PREFIX}.columns.status`),
      value: <StatusBadge kind="connection" status={connection.status} />,
    },
    { label: t(`${PREFIX}.form.listingLabel`), value: listingTitle },
    {
      label: t(`${PREFIX}.form.unitLabel`),
      value: connection.bookable_unit_id
        ? unit && unitName(unit, t)
        : t(`${PREFIX}.${isRead ? 'noUnit' : 'wholeListing'}`),
    },
    ...(isRead
      ? [
          {
            label: t(`${PREFIX}.columns.lastSync`),
            value: connection.last_successful_sync_at
              ? formatDateTime(connection.last_successful_sync_at)
              : t(`${PREFIX}.neverSynced`),
          },
        ]
      : []),
  ];

  return (
    <Drawer
      isOpen
      onClose={onClose}
      title={connection.name}
      closeLabel={t('common.close')}
    >
      <Stack gap="4">
        {connection.status === 'ERROR' && (
          <Alert variant="danger">
            {describeFeedError(t, connection.last_error_code)}
          </Alert>
        )}
        <DetailList items={facts} />
        <ActionButtons actions={actions} align="start" />
        {isShared && <SharedCalendar token={connection.export_token} />}
        {isRead && (
          <>
            <Conflicts connectionId={connection.id} />
            <History connectionId={connection.id} />
          </>
        )}
      </Stack>
    </Drawer>
  );
}

ConnectionDrawer.propTypes = {
  connection: PropTypes.shape({
    id: PropTypes.number.isRequired,
    name: PropTypes.string.isRequired,
    listing_id: PropTypes.number,
    bookable_unit_id: PropTypes.number,
    connector_type: PropTypes.string.isRequired,
    direction: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
    export_token: PropTypes.string,
    last_successful_sync_at: PropTypes.string,
    last_error_code: PropTypes.string,
  }).isRequired,
  listingTitle: PropTypes.string,
  actions: PropTypes.arrayOf(
    PropTypes.shape({ id: PropTypes.string.isRequired }),
  ).isRequired,
  onClose: PropTypes.func.isRequired,
};

/** One connection's unresolved conflicts and past synchronisations. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Drawer } from '@desavii/ui/components/feedback-overlays';
import {
  useConnectionConflictsQuery,
  useConnectionSyncRunsQuery,
} from '../../../availability/index.js';
import useAdminFormat from '../../hooks/useAdminFormat.js';
import ActionButtons from '../shared/ActionButtons.jsx';
import AdminPanel from '../shared/AdminPanel.jsx';
import AdminStatusBadge from '../shared/AdminStatusBadge.jsx';
import RecordRows from '../shared/RecordRows.jsx';
import Timeline from '../shared/Timeline.jsx';
import useConflictActions, { conflictTypeName } from './useConflictActions.js';

const PREFIX = 'admin.inventory';

export default function ConnectionDrawer({ connection, onClose }) {
  const { t } = useTranslation();
  const { formatDateTime } = useAdminFormat();
  const conflictsQuery = useConnectionConflictsQuery(connection.id);
  const syncRunsQuery = useConnectionSyncRunsQuery(connection.id);
  const getActions = useConflictActions();
  const conflicts = conflictsQuery.data ?? [];
  const syncRuns = syncRunsQuery.data ?? [];

  return (
    <Drawer
      isOpen
      onClose={onClose}
      title={connection.name}
      closeLabel={t('common.close')}
    >
      <Stack gap="4">
        <AdminPanel
          title={t(`${PREFIX}.conflicts.tabLabel`)}
          isLoading={conflictsQuery.isPending}
          isError={conflictsQuery.isError}
          onRetry={conflictsQuery.refetch}
          emptyText={
            conflicts.length === 0
              ? t(`${PREFIX}.conflicts.emptyTitle`)
              : undefined
          }
        >
          <RecordRows
            rows={conflicts.map((conflict) => ({
              key: conflict.id,
              name: [
                conflictTypeName(t, conflict),
                conflict.external_event_uid,
                formatDateTime(conflict.created_at),
              ]
                .filter(Boolean)
                .join(' · '),
              detail: (
                <ActionButtons actions={getActions(connection.id, conflict)} />
              ),
            }))}
          />
        </AdminPanel>
        <AdminPanel
          title={t(`${PREFIX}.syncRuns.tabLabel`)}
          isLoading={syncRunsQuery.isPending}
          isError={syncRunsQuery.isError}
          onRetry={syncRunsQuery.refetch}
          emptyText={
            syncRuns.length === 0
              ? t(`${PREFIX}.syncRuns.emptyTitle`)
              : undefined
          }
        >
          <Timeline
            entries={syncRuns.map((run) => ({
              id: run.id,
              title: (
                <AdminStatusBadge kind="connectionSync" status={run.status} />
              ),
              time: formatDateTime(run.started_at),
              actor: t(`partner.connections.syncTriggers.${run.trigger_code}`, {
                defaultValue: run.trigger_code,
              }),
              note:
                run.error_message ||
                t(`${PREFIX}.syncRuns.recordsSummary`, {
                  created: run.records_created ?? 0,
                  skipped: run.records_skipped ?? 0,
                }),
            }))}
          />
        </AdminPanel>
      </Stack>
    </Drawer>
  );
}

ConnectionDrawer.propTypes = {
  connection: PropTypes.shape({
    id: PropTypes.number.isRequired,
    name: PropTypes.string.isRequired,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
};

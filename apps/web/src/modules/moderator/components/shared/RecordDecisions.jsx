/** Every decision made about one record, the newest first. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import { Button } from '@desavii/ui/components/primitives';
import Panel from '../../../../components/workspace/Panel.jsx';
import Timeline from '../../../../components/workspace/Timeline.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { SUBJECTS } from '../../constants/decisions.js';
import useModerationDecisionsQuery from '../../queries/useModerationDecisionsQuery.js';
import DecisionResult from './DecisionResult.jsx';

export default function RecordDecisions({ subject, id }) {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const query = useModerationDecisionsQuery({ subject, targetId: id });
  const decisions = query.data?.pages.flatMap((page) => page.results) ?? [];

  return (
    <Panel
      title={t('moderator.record.history')}
      isLoading={query.isPending}
      isError={query.isError && decisions.length === 0}
      onRetry={query.refetch}
      emptyText={
        decisions.length === 0 ? t('moderator.record.noHistory') : undefined
      }
    >
      <Stack gap="4">
        <Timeline
          entries={decisions.map((decision) => ({
            id: decision.id,
            title: <DecisionResult decision={decision} />,
            time: formatDateTime(decision.created_at),
            actor: decision.actor_name ?? t('admin.auditLogs.systemActor'),
            note: decision.notes,
          }))}
        />
        {query.hasNextPage && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => query.fetchNextPage()}
            loading={query.isFetchingNextPage}
          >
            {t('workspace.common.loadMore')}
          </Button>
        )}
      </Stack>
    </Panel>
  );
}

RecordDecisions.propTypes = {
  subject: PropTypes.oneOf(Object.values(SUBJECTS)).isRequired,
  id: PropTypes.number.isRequired,
};

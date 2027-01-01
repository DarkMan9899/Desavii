/** The latest decisions, whoever made them. */

import { useTranslation } from 'react-i18next';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import Timeline from '../../../../components/workspace/Timeline.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import useModeratorHref from '../../hooks/useModeratorHref.js';
import useModerationDecisionsQuery from '../../queries/useModerationDecisionsQuery.js';
import DecisionResult from '../shared/DecisionResult.jsx';
import DecisionSubject from '../shared/DecisionSubject.jsx';
import styles from './RecentDecisionsPanel.module.scss';

const SHOWN = 5;

export default function RecentDecisionsPanel() {
  const { t } = useTranslation();
  const { formatDateTime } = useWorkspaceFormat();
  const href = useModeratorHref();
  const query = useModerationDecisionsQuery({ limit: SHOWN });
  const decisions = query.data?.pages[0].results ?? [];

  return (
    <Panel
      title={t('moderator.dashboard.recent.heading')}
      actions={
        <TextLink href={href('history')}>
          {t('moderator.dashboard.recent.all')}
        </TextLink>
      }
      isLoading={query.isPending}
      isError={query.isError}
      onRetry={query.refetch}
      emptyText={
        decisions.length === 0 ? t('moderator.record.noHistory') : undefined
      }
    >
      <Timeline
        entries={decisions.map((decision) => ({
          id: decision.id,
          title: (
            <span className={styles.entry}>
              <DecisionSubject decision={decision} />
              <DecisionResult decision={decision} />
            </span>
          ),
          time: formatDateTime(decision.created_at),
          actor: decision.actor_name ?? t('admin.auditLogs.systemActor'),
        }))}
      />
    </Panel>
  );
}

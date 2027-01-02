/**
 * ModeratorDashboardContent — `/:locale/moderator`. First what waits for a
 * decision now, then, apart from it, what has been decided in a period, the
 * latest decisions and what the person has not read yet.
 *
 * The page opens once both sets of figures are there: opening piece by piece
 * would push what is being read down the screen.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import PanelPair from '../../../../components/workspace/PanelPair.jsx';
import { StaffPage } from '../../../admin/index.js';
import { UnreadNotificationsPanel } from '../../../notifications/index.js';
import useDecisionSummary from '../../hooks/useDecisionSummary.js';
import useModeratorHref from '../../hooks/useModeratorHref.js';
import useModerationQueuesQuery from '../../queries/useModerationQueuesQuery.js';
import DecisionsSection from './DecisionsSection.jsx';
import RecentDecisionsPanel from './RecentDecisionsPanel.jsx';
import WorkQueues from './WorkQueues.jsx';

export default function ModeratorDashboardContent() {
  const { t } = useTranslation();
  const href = useModeratorHref();
  const queues = useModerationQueuesQuery();
  const summary = useDecisionSummary();
  // Stays open afterwards, whatever another period has to load.
  const [isOpen, setIsOpen] = useState(false);
  if (!isOpen && !queues.isPending && !summary.query.isPending) {
    setIsOpen(true);
  }

  return (
    <StaffPage
      title={t('moderator.dashboard.heading')}
      description={t('moderator.dashboard.description')}
    >
      {isOpen && queues.data ? (
        <WorkQueues queues={queues.data} />
      ) : (
        <DetailState
          query={queues}
          errorTitle={t('moderator.dashboard.queues.error')}
        />
      )}
      {isOpen && (
        <>
          <DecisionsSection summary={summary} />
          <PanelPair>
            <RecentDecisionsPanel />
            <UnreadNotificationsPanel
              audience="moderator"
              allHref={href('notifications')}
            />
          </PanelPair>
        </>
      )}
    </StaffPage>
  );
}

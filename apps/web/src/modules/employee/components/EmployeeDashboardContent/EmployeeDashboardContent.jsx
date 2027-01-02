/**
 * EmployeeDashboardContent — `/:locale/employee`. The working day of the
 * selected company, in the order it is worked through: the requests that
 * expire without an answer, today's schedule, who comes next, and what has
 * changed lately. No money and no statistics of a period: those are the
 * company's Owner's and Managers'.
 */

import { useTranslation } from 'react-i18next';
import DetailColumns from '../../../../components/workspace/DetailColumns.jsx';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import { COMPANY_WORKSPACES } from '../../../../hooks/useCompanyWorkspace.js';
import { getBusinessToday } from '../../../../utils/businessDate.js';
import { UnreadNotificationsPanel } from '../../../notifications/index.js';
import {
  PartnerPage,
  RequestsPanel,
  SchedulePanel,
  useCompanyDashboard,
  usePartnerHref,
} from '../../../partner/index.js';
import useScheduleQuery from '../../queries/useScheduleQuery.js';
import ChangesPanel from './ChangesPanel.jsx';
import DayFigures from './DayFigures.jsx';
import QuickLinks from './QuickLinks.jsx';
import TodayPanel from './TodayPanel.jsx';

const PREFIX = 'employee.dashboard';

export default function EmployeeDashboardContent() {
  const { t } = useTranslation();
  const { formatLongDay } = useWorkspaceFormat();
  const partnerHref = usePartnerHref();
  const { activePartnerId } = usePartnerContext();
  const { query } = useCompanyDashboard();
  const scheduleQuery = useScheduleQuery(activePartnerId);
  const { data } = query;
  const isReady = data && !scheduleQuery.isPending;

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={formatLongDay(data?.today ?? getBusinessToday())}
      actions={<QuickLinks />}
    >
      {isReady ? (
        <>
          <DayFigures day={data} schedule={scheduleQuery.data} />
          <DetailColumns
            aside={
              <>
                <ChangesPanel />
                <UnreadNotificationsPanel
                  audience={COMPANY_WORKSPACES.EMPLOYEE}
                  allHref={partnerHref('notifications')}
                />
              </>
            }
          >
            <RequestsPanel requests={data.bookings.pending} />
            <TodayPanel query={scheduleQuery} />
            <SchedulePanel
              kind="upcoming"
              bookings={data.bookings.upcoming}
              filters={{ status: 'CONFIRMED', from: data.today }}
            />
          </DetailColumns>
        </>
      ) : (
        <DetailState
          query={query}
          errorTitle={t('partner.dashboard.error.title')}
        />
      )}
    </PartnerPage>
  );
}

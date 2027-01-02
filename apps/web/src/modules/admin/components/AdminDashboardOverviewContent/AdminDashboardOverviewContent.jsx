/**
 * AdminDashboardOverviewContent — `/:locale/admin`. What needs somebody
 * first, then how much there is in total, then what happened in a period,
 * and last who did what. Each role sees the figures of the sections it can
 * open: the API leaves the others out.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminListFilters } from '../../hooks/useAdminListFilters.js';
import { useAdminDashboardQuery } from '../../queries/useAdminDashboardQuery.js';
import {
  DEFAULT_RANGE,
  resolveDashboardRequest,
} from '../../../../utils/dashboardPeriod.js';
import AdminDetailState from '../shared/AdminDetailState.jsx';
import AdminPage from '../shared/AdminPage.jsx';
import DetailColumns from '../shared/DetailColumns.jsx';
import AttentionPanel from './AttentionPanel.jsx';
import PeriodPicker from '../../../../components/workspace/PeriodPicker.jsx';
import PeriodSection from './PeriodSection.jsx';
import QuickActionsPanel from './QuickActionsPanel.jsx';
import RecentActivityPanel from './RecentActivityPanel.jsx';
import ServiceAlert from './ServiceAlert.jsx';
import TotalsSection from './TotalsSection.jsx';

const DEFAULT_PERIOD = { range: DEFAULT_RANGE, from: '', to: '' };

export default function AdminDashboardOverviewContent() {
  const { t } = useTranslation();
  const { filters: period, updateFilters } =
    useAdminListFilters(DEFAULT_PERIOD);
  const { request, isTooLong } = useMemo(
    () => resolveDashboardRequest(period),
    [period],
  );
  const query = useAdminDashboardQuery(request);
  const { data } = query;

  return (
    <AdminPage
      title={t('admin.dashboard.heading')}
      description={t('admin.dashboard.description')}
    >
      <ServiceAlert />
      {data ? (
        <>
          <AttentionPanel pendingActions={data.pending_actions} />
          <TotalsSection counts={data.counts} />
          <PeriodSection
            data={data}
            isUpdating={query.isPlaceholderData}
            controls={
              <PeriodPicker
                period={period}
                isTooLong={isTooLong}
                onChange={(change) => updateFilters(change, { replace: true })}
              />
            }
          />
          {data.recent_activity ? (
            <DetailColumns aside={<QuickActionsPanel />}>
              <RecentActivityPanel entries={data.recent_activity} />
            </DetailColumns>
          ) : (
            <QuickActionsPanel />
          )}
        </>
      ) : (
        <AdminDetailState
          query={query}
          errorTitle={t('admin.dashboard.error.title')}
        />
      )}
    </AdminPage>
  );
}

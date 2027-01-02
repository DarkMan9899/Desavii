/** PartnerDashboardOverviewContent — `/:locale/partner`. */

import { useTranslation } from 'react-i18next';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { getBusinessToday } from '../../../../utils/businessDate.js';
import useCompanyDashboard from '../../hooks/useCompanyDashboard.js';
import PartnerPage from '../shared/PartnerPage.jsx';
import CompanyDashboard from './CompanyDashboard.jsx';
import QuickActions from './QuickActions.jsx';

export default function PartnerDashboardOverviewContent() {
  const { t } = useTranslation();
  const { formatDay } = useWorkspaceFormat();
  const dashboard = useCompanyDashboard();

  return (
    <PartnerPage
      title={t('partner.dashboard.heading')}
      description={t('partner.dashboard.description', {
        date: formatDay(dashboard.query.data?.today ?? getBusinessToday()),
      })}
      actions={<QuickActions />}
    >
      <CompanyDashboard dashboard={dashboard} />
    </PartnerPage>
  );
}

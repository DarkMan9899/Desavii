/**
 * ManagerDashboardContent — `/:locale/manager`. First every company
 * assigned to the manager together, then the working day of the one
 * selected in the header. With a single assignment both would say the same,
 * so only the company's day is shown.
 */

import { useTranslation } from 'react-i18next';
import DashboardSection from '../../../../components/workspace/DashboardSection.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import { getBusinessToday } from '../../../../utils/businessDate.js';
import {
  CompanyDashboard,
  PartnerPage,
  QuickActions,
  useCompanyDashboard,
  usePartnerHref,
} from '../../../partner/index.js';
import PortfolioSection from './PortfolioSection.jsx';

const PREFIX = 'manager.dashboard';

export default function ManagerDashboardContent() {
  const { t } = useTranslation();
  const { formatDay } = useWorkspaceFormat();
  const managerHref = usePartnerHref();
  const { activePartner, partnerships } = usePartnerContext();
  const dashboard = useCompanyDashboard();
  const hasSeveral = partnerships.length > 1;

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`, {
        date: formatDay(dashboard.query.data?.today ?? getBusinessToday()),
      })}
      actions={<QuickActions />}
    >
      {hasSeveral ? (
        <>
          <PortfolioSection />
          <DashboardSection
            title={t(`${PREFIX}.selected.heading`, {
              company: activePartner.display_name,
            })}
            description={t(`${PREFIX}.selected.description`)}
            controls={
              <TextLink href={managerHref('companies')}>
                {t(`${PREFIX}.selected.allCompanies`)}
              </TextLink>
            }
          >
            <CompanyDashboard dashboard={dashboard} hasPersonal={false} />
          </DashboardSection>
        </>
      ) : (
        <CompanyDashboard dashboard={dashboard} />
      )}
    </PartnerPage>
  );
}

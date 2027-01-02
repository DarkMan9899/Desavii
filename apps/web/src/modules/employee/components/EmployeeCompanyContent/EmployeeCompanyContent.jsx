/**
 * EmployeeCompanyContent — `/:locale/employee/company`. The company one works
 * in: the details guests reach it by, and the colleagues to turn to. Its
 * Owner changes both, in the Partner Workspace.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import {
  CompanyFacts,
  PartnerPage,
  useMyCompanyProfileQuery,
  useStaffQuery,
} from '../../../partner/index.js';
import ColleaguesPanel from './ColleaguesPanel.jsx';

export default function EmployeeCompanyContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { activePartner, activePartnerId } = usePartnerContext();
  const query = useMyCompanyProfileQuery(activePartnerId);
  const staffQuery = useStaffQuery(activePartnerId);
  const { data: profile } = query;

  return (
    <PartnerPage
      title={t('employee.nav.company')}
      description={t('employee.company.description', {
        company: activePartner.display_name,
      })}
      actions={
        profile?.standing === 'ACTIVE' && (
          <TextLink href={`/${locale}/companies/${profile.slug}`}>
            {t('partner.profile.viewPublicProfile')}
          </TextLink>
        )
      }
    >
      {profile ? (
        <CompanyFacts profile={profile} />
      ) : (
        <DetailState
          query={query}
          errorTitle={t('partner.profile.error.title')}
        />
      )}
      {/* Not before the details, which would push it down the page. */}
      {!query.isPending && <ColleaguesPanel query={staffQuery} />}
    </PartnerPage>
  );
}

/**
 * ManagerCompanyContext — the assigned company the Manager Workspace acts
 * for, in the header of every page. With several assignments its name is
 * the selector that changes it; it leads to the page with all of them: the
 * profile of a company is for its own members.
 */

import { useTranslation } from 'react-i18next';
import CompanyIdentity from '../../../../components/CompanyIdentity/CompanyIdentity.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import {
  PartnerCompanySwitcher,
  usePartnerHref,
} from '../../../partner/index.js';

export default function ManagerCompanyContext() {
  const { t } = useTranslation();
  const managerHref = usePartnerHref();
  const { activePartner, partnerships } = usePartnerContext();

  return (
    <CompanyIdentity
      company={activePartner}
      logoUrl={activePartner.logo_url}
      relation={t('manager.context.assigned')}
      isVerified={activePartner.verification_status === 'APPROVED'}
      href={managerHref('companies')}
      linkLabel={t('manager.context.openCompanies')}
      switcher={partnerships.length > 1 && <PartnerCompanySwitcher />}
    />
  );
}

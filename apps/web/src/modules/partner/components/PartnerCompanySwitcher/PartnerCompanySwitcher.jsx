/**
 * PartnerCompanySwitcher (Phase 1.5): binds the shared `CompanySwitcher` to
 * the company context of the workspace, in the header beside the company's
 * logo. It lets a person who works in several companies choose which one the
 * workspace acts for. Renders nothing for a single company.
 */

import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import CompanySwitcher from '../../../../components/CompanySwitcher/CompanySwitcher.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useOpenCompany from '../../hooks/useOpenCompany.js';
import sectionStart from '../../utils/sectionStart.js';

export default function PartnerCompanySwitcher() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const openCompany = useOpenCompany();
  const { partnerships, activePartnerId } = usePartnerContext();

  return (
    <CompanySwitcher
      companies={partnerships}
      activeCompanyId={activePartnerId}
      onSelect={(companyId) => {
        if (companyId !== activePartnerId) {
          openCompany(companyId, sectionStart(pathname));
        }
      }}
      label={t('partner.companySwitcher.label')}
    />
  );
}

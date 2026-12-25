/**
 * PartnerCompanySwitcher (Phase 1.5): the Partner Workspace's binding of
 * the shared `CompanySwitcher` to `PartnerContext`, rendered under
 * `PartnerWorkspaceIdentity` in `PartnerLayout`. It lets a user who owns,
 * manages or works for several companies choose which one the workspace
 * acts for. Renders nothing for a single company, so a one-company
 * workspace looks exactly as before.
 */

import { useTranslation } from 'react-i18next';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import CompanySwitcher from '../../../../components/CompanySwitcher/CompanySwitcher.jsx';

export default function PartnerCompanySwitcher() {
  const { t } = useTranslation();
  const { partnerships, activePartnerId, setActivePartnerId } =
    usePartnerContext();

  return (
    <CompanySwitcher
      companies={partnerships}
      activeCompanyId={activePartnerId}
      onSelect={setActivePartnerId}
      label={t('partner.companySwitcher.label')}
    />
  );
}

/**
 * ManagerCompanySwitcher: Sprint F. The Manager Workspace's binding of
 * the shared `CompanySwitcher` (Phase 1.5) to `ManagerContext`. Renders
 * nothing when the Manager is assigned to zero or one company; a
 * Manager's "current company" is a filter, not an identity.
 */

import { useTranslation } from 'react-i18next';
import { useManagerContext } from '../../../../contexts/ManagerContext.jsx';
import CompanySwitcher from '../../../../components/CompanySwitcher/CompanySwitcher.jsx';

export default function ManagerCompanySwitcher() {
  const { t } = useTranslation();
  const { companies, activeCompanyId, setActiveCompanyId } =
    useManagerContext();

  return (
    <CompanySwitcher
      companies={companies}
      activeCompanyId={activeCompanyId}
      onSelect={setActiveCompanyId}
      label={t('manager.companySwitcher.label')}
    />
  );
}

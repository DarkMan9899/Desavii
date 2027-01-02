/**
 * ManagerLayout — the Manager Workspace: the shared `WorkspaceShell` with
 * the Manager sections, a menu in the brand's royal blue, and the assigned
 * company it acts for always in the header.
 *
 * Composed behind `RequireAuth` + `RequireManager` + `ManagerProvider`
 * (`routes/index.jsx`). Its company pages are those of the Partner
 * Workspace, opened for the selected company with the rights of a company's
 * Manager; the pages about all assigned companies are its own.
 *
 * The page is keyed by the active company (Phase 1.5), so changing company
 * remounts it: no page-local state (filters, open forms) carries over into
 * another company.
 */

import { useCallback } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import WorkspaceShell from './WorkspaceShell.jsx';
import useWorkspaceSections from './workspace/useWorkspaceSections.js';
import {
  MANAGER_NAV_GROUP_ORDER,
  MANAGER_NAV_ITEMS,
  canOpenManagerSection,
  managerSectionHref,
} from './managerNavigation.js';
import CompanyStandingNotice from '../components/CompanyStandingNotice/CompanyStandingNotice.jsx';
import { ManagerCompanyContext } from '../modules/manager/index.js';
import { usePartnerContext } from '../contexts/PartnerContext.jsx';
import styles from './ManagerLayout.module.scss';

const MANAGER_MAP = {
  items: MANAGER_NAV_ITEMS,
  groupOrder: MANAGER_NAV_GROUP_ORDER,
  groupLabelPrefix: 'manager.nav.groups',
  hrefOf: managerSectionHref,
};

export default function ManagerLayout() {
  const { t } = useTranslation();
  const { activePartner } = usePartnerContext();
  const companyRole = activePartner?.role;
  const canOpen = useCallback(
    (item) => canOpenManagerSection(item, companyRole),
    [companyRole],
  );
  const navigation = useWorkspaceSections(MANAGER_MAP, canOpen);

  return (
    <WorkspaceShell
      workspace="manager"
      menuLabel={t('nav.manager')}
      navigation={navigation}
      context={activePartner && <ManagerCompanyContext />}
      notice={<CompanyStandingNotice company={activePartner} />}
      menuClassName={styles.menu}
    >
      <Outlet key={activePartner?.partner_id} />
    </WorkspaceShell>
  );
}

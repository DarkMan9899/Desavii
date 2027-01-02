/**
 * EmployeeLayout — the Employee Workspace: the shared `WorkspaceShell` with
 * the Employee sections, a menu in a warm light tone, and the company it
 * acts for always in the header.
 *
 * Composed behind `RequireAuth` + `RequirePartner` + `PartnerProvider`, both
 * for this workspace's memberships (`routes/index.jsx`): a company where the
 * person is the Owner or a Manager is in their Partner Workspace instead.
 *
 * The page is keyed by the active company (Phase 1.5), so changing company
 * remounts it: no page-local state (filters, a chosen day) carries over into
 * another company.
 */

import { useCallback } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import WorkspaceShell from './WorkspaceShell.jsx';
import useWorkspaceSections from './workspace/useWorkspaceSections.js';
import {
  EMPLOYEE_NAV_GROUP_ORDER,
  EMPLOYEE_NAV_ITEMS,
  canOpenEmployeeSection,
  employeeSectionHref,
} from './employeeNavigation.js';
import {
  PartnerCompanyContext,
  PartnerCompanyNotice,
} from '../modules/partner/index.js';
import { usePartnerContext } from '../contexts/PartnerContext.jsx';
import styles from './EmployeeLayout.module.scss';

const EMPLOYEE_MAP = {
  items: EMPLOYEE_NAV_ITEMS,
  groupOrder: EMPLOYEE_NAV_GROUP_ORDER,
  groupLabelPrefix: 'employee.nav.groups',
  hrefOf: employeeSectionHref,
};

export default function EmployeeLayout() {
  const { t } = useTranslation();
  const { activePartner } = usePartnerContext();
  const companyRole = activePartner?.role;
  const canOpen = useCallback(
    (item) => canOpenEmployeeSection(item, companyRole),
    [companyRole],
  );
  const navigation = useWorkspaceSections(EMPLOYEE_MAP, canOpen);

  return (
    <WorkspaceShell
      workspace="employee"
      menuLabel={t('nav.employee')}
      navigation={navigation}
      context={<PartnerCompanyContext profilePath="company" />}
      notice={<PartnerCompanyNotice />}
      menuClassName={styles.menu}
    >
      <Outlet key={activePartner?.partner_id} />
    </WorkspaceShell>
  );
}

/**
 * PartnerLayout — the Partner Workspace: the shared `WorkspaceShell` with
 * the Partner sections, a menu in the brand's navy, and the active company
 * always in the header.
 *
 * Composed behind `RequireAuth` + `RequirePartner` (`routes/index.jsx`).
 *
 * The page is keyed by the active company (Phase 1.5), so changing company
 * remounts it: no page-local state (filters, open forms, a selected
 * listing) carries over into another company.
 *
 * A page the role cannot open is refused by its own route
 * (`RequirePartnerCapability`), not here: a listing's page first moves the
 * workspace to that listing's company (`AlignListingCompany`), and only
 * then is the role known.
 */

import { useCallback } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import WorkspaceShell from './WorkspaceShell.jsx';
import useWorkspaceSections from './workspace/useWorkspaceSections.js';
import {
  PARTNER_NAV_GROUP_ORDER,
  PARTNER_NAV_ITEMS,
  canOpenPartnerSection,
  partnerSectionHref,
} from './partnerNavigation.js';
import {
  AddCompanyLink,
  PartnerCompanyContext,
  PartnerCompanyNotice,
} from '../modules/partner/index.js';
import { usePartnerContext } from '../contexts/PartnerContext.jsx';
import styles from './PartnerLayout.module.scss';

const PARTNER_MAP = {
  items: PARTNER_NAV_ITEMS,
  groupOrder: PARTNER_NAV_GROUP_ORDER,
  groupLabelPrefix: 'partner.nav.groups',
  hrefOf: partnerSectionHref,
};

export default function PartnerLayout() {
  const { t } = useTranslation();
  const { activePartner } = usePartnerContext();
  const companyRole = activePartner?.role;
  const canOpen = useCallback(
    (item) => canOpenPartnerSection(item, companyRole),
    [companyRole],
  );
  const navigation = useWorkspaceSections(PARTNER_MAP, canOpen);

  return (
    <WorkspaceShell
      workspace="partner"
      menuLabel={t('nav.partner')}
      navigation={navigation}
      context={<PartnerCompanyContext />}
      contextAction={<AddCompanyLink />}
      notice={<PartnerCompanyNotice />}
      menuClassName={styles.menu}
    >
      <Outlet key={activePartner?.partner_id} />
    </WorkspaceShell>
  );
}

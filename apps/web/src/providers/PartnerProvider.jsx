/**
 * PartnerProvider: Phase 9 (Partner Dashboard), multi-company context
 * since Phase 1.5. Holds which of the user's companies the workspace acts
 * for. `partnerships` are those of `AuthContext.partnerships` (`GET
 * /partners/mine`: every APPROVED company this user belongs to, sorted by
 * `display_name` server-side) that belong to this workspace
 * (`companyMemberships.js`): an Employee's in the Employee Workspace, the
 * others in the Partner Workspace. The active company comes from
 * `useActiveCompany`: this tab's selection, else a still-authorized
 * stored preference (refresh, new tab, direct link), else the first
 * company. `setActivePartnerId` only accepts one of `partnerships`.
 * Mounted inside `RequirePartner` in `routes/index.jsx`, never at the app
 * root, since it has nothing meaningful to hold for a non-partner visitor.
 */

import { useMemo } from 'react';
import PropTypes from 'prop-types';
import PartnerContext from '../contexts/PartnerContext.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import useActiveCompany from '../hooks/useActiveCompany.js';
import { COMPANY_WORKSPACES } from '../hooks/useCompanyWorkspace.js';
import { membershipsIn } from '../utils/companyMemberships.js';

export default function PartnerProvider({
  workspace = COMPANY_WORKSPACES.PARTNER,
  children,
}) {
  const { partnerships: memberships, user } = useAuth();
  const partnerships = useMemo(
    () => membershipsIn(workspace, memberships),
    [workspace, memberships],
  );
  const { activeCompany, activeCompanyId, selectCompany } = useActiveCompany({
    workspace,
    userId: user?.id,
    companies: partnerships,
  });

  const value = useMemo(
    () => ({
      partnerships,
      activePartnerId: activeCompanyId,
      activePartner: activeCompany,
      setActivePartnerId: selectCompany,
    }),
    [partnerships, activeCompanyId, activeCompany, selectCompany],
  );

  return (
    <PartnerContext.Provider value={value}>{children}</PartnerContext.Provider>
  );
}

PartnerProvider.propTypes = {
  workspace: PropTypes.oneOf([
    COMPANY_WORKSPACES.PARTNER,
    COMPANY_WORKSPACES.EMPLOYEE,
  ]),
  children: PropTypes.node.isRequired,
};

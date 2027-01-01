/**
 * RequirePartner — FRONTEND_ARCHITECTURE.md §12, mirroring
 * `RequireRole.jsx`'s shape exactly: renders children if the
 * authenticated user has at least one membership of this `workspace` in
 * `AuthContext`'s `partnerships` (populated from `GET /partners/mine`,
 * Phase 5): an Owner's or a Manager's for the Partner Workspace, an
 * Employee's for the Employee Workspace (`companyMemberships.js`);
 * otherwise renders `ForbiddenPage`. Reads exclusively from
 * `AuthContext` — never its own API call, per §12.
 *
 * Must be composed inside `RequireAuth` (this component assumes
 * `isAuthenticated` — it doesn't itself redirect an anonymous visitor to
 * login, that's `RequireAuth`'s job).
 *
 * Replaces the "RequireAuth only" placeholder `PartnerLayout.jsx`
 * previously flagged — that comment predates the `partners` backend
 * module (Phase 5), which is what now makes a real partner-scoped check
 * possible.
 */

import PropTypes from 'prop-types';
import { useAuth } from '../contexts/AuthContext.jsx';
import { COMPANY_WORKSPACES } from '../hooks/useCompanyWorkspace.js';
import ErrorLayout from '../layouts/ErrorLayout.jsx';
import ForbiddenPage from '../pages/ForbiddenPage.jsx';
import { membershipsIn } from '../utils/companyMemberships.js';

export default function RequirePartner({
  workspace = COMPANY_WORKSPACES.PARTNER,
  children,
}) {
  const { partnerships } = useAuth();
  const isMember = membershipsIn(workspace, partnerships).length > 0;

  if (!isMember) {
    return (
      <ErrorLayout>
        <ForbiddenPage />
      </ErrorLayout>
    );
  }

  return children;
}

RequirePartner.propTypes = {
  workspace: PropTypes.oneOf([
    COMPANY_WORKSPACES.PARTNER,
    COMPANY_WORKSPACES.EMPLOYEE,
  ]),
  children: PropTypes.node.isRequired,
};

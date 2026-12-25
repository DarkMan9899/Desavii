/**
 * PartnerProvider: Phase 9 (Partner Dashboard), multi-company context
 * since Phase 1.5. Holds which of the user's companies the Partner
 * Workspace acts for. `partnerships` is `AuthContext.partnerships`
 * (`GET /partners/mine`: every APPROVED company this user belongs to,
 * sorted by `display_name` server-side). The active company comes from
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

export default function PartnerProvider({ children }) {
  const { partnerships, user } = useAuth();
  const { activeCompany, activeCompanyId, selectCompany } = useActiveCompany({
    workspace: 'partner',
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
  children: PropTypes.node.isRequired,
};

/**
 * ManagerProvider: Sprint F (Manager Workspace), multi-company context
 * since Phase 1.5. Unlike `PartnerProvider` (which reads `partnerships`
 * synchronously off `AuthContext`, already populated at login), a
 * Manager's assigned companies live behind their own endpoint
 * (`GET /managers/mine/companies`); there is no reason to fetch that for
 * every signed-in user the way `partnerships` is, so this Provider owns
 * its own `useMyManagedCompaniesQuery()` fetch instead of extending
 * `AuthContext`. The active company comes from the same `useActiveCompany`
 * mechanism as the Partner Workspace (this tab's selection, else a
 * still-assigned stored preference, else the first company), so it
 * survives a refresh and is dropped once the assignment ends. Mounted
 * inside `RequireManager` in `routes/index.jsx`, the same placement rule
 * `PartnerProvider` documents.
 *
 * Phase 1.7 (TD-070): the assigned companies are re-fetched after every
 * access re-check (`useAccessRevalidation.js`), so an ended assignment
 * disappears from the switcher; when one does, cached data fetched for it
 * is dropped (`usePurgeOnAccessLoss.js`).
 *
 * The assigned companies are also given out as the `PartnerContext` of the
 * company pages both workspaces share (Phase 2.3): an assigned platform
 * manager acts as a company's Manager there (D24, `resolveCompanyRole` of
 * the API), whatever company role the same person may have of their own.
 */

import { useEffect, useMemo, useRef } from 'react';
import PropTypes from 'prop-types';
import ManagerContext from '../contexts/ManagerContext.jsx';
import PartnerContext from '../contexts/PartnerContext.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useMyManagedCompaniesQuery } from '../modules/managers/index.js';
import { COMPANY_ROLES } from '../modules/availability/utils/partnerCapabilities.js';
import useActiveCompany from '../hooks/useActiveCompany.js';
import useRequestedCompany from '../hooks/useRequestedCompany.js';
import { onAccessRevalidated } from '../api/authEvents.js';
import usePurgeOnAccessLoss from './usePurgeOnAccessLoss.js';
import { createAccessSnapshot } from '../utils/accessSnapshot.js';

export default function ManagerProvider({ children }) {
  const { user } = useAuth();
  const {
    data: companies,
    isPending,
    isError,
    refetch,
  } = useMyManagedCompaniesQuery();
  useEffect(() => onAccessRevalidated(() => refetch()), [refetch]);
  const accessSnapshot = useMemo(
    () =>
      companies === undefined
        ? undefined
        : createAccessSnapshot({ userId: user?.id, companies }),
    [companies, user?.id],
  );
  usePurgeOnAccessLoss(accessSnapshot);

  // The notice of a new assignment can be opened before this list has heard
  // of it: then it is read once more, and not again if it is still unknown.
  const { requestedId } = useRequestedCompany();
  const isUnknownRequest =
    requestedId !== null &&
    companies !== undefined &&
    !companies.some(({ partner_id: id }) => id === requestedId);
  const lastLookedUp = useRef(null);
  useEffect(() => {
    if (!isUnknownRequest || lastLookedUp.current === requestedId) return;
    lastLookedUp.current = requestedId;
    refetch();
  }, [isUnknownRequest, requestedId, refetch]);

  const { activeCompany, activeCompanyId, selectCompany } = useActiveCompany({
    workspace: 'manager',
    userId: user?.id,
    companies,
  });

  const value = useMemo(
    () => ({
      companies: companies ?? [],
      isPending,
      isError,
      refetch,
      activeCompanyId,
      activeCompany,
      setActiveCompanyId: selectCompany,
    }),
    [
      companies,
      isPending,
      isError,
      refetch,
      activeCompanyId,
      activeCompany,
      selectCompany,
    ],
  );

  const companyContext = useMemo(() => {
    const partnerships = (companies ?? []).map((company) => ({
      ...company,
      role: COMPANY_ROLES.MANAGER,
    }));
    return {
      partnerships,
      activePartnerId: activeCompanyId,
      activePartner:
        partnerships.find(
          ({ partner_id: companyId }) => companyId === activeCompanyId,
        ) ?? null,
      setActivePartnerId: selectCompany,
    };
  }, [companies, activeCompanyId, selectCompany]);

  return (
    <ManagerContext.Provider value={value}>
      <PartnerContext.Provider value={companyContext}>
        {children}
      </PartnerContext.Provider>
    </ManagerContext.Provider>
  );
}

ManagerProvider.propTypes = {
  children: PropTypes.node.isRequired,
};

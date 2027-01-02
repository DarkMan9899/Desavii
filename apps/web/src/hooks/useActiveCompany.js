/**
 * `useActiveCompany` (Phase 1.5, multi-company context): the single
 * active-company mechanism behind `PartnerProvider` and
 * `ManagerProvider`.
 *
 * `companies` is always the server's list of companies this user may act
 * for in that workspace (`GET /partners/mine` or
 * `GET /managers/mine/companies`), each `{ partner_id, ... }`. The active
 * company is resolved in this order, and is always one of those companies:
 *   1. the one the address asks for (`useRequestedCompany`), which becomes
 *      the selected one;
 *   2. the company selected in this tab (`selectCompany`);
 *   3. the stored preference from an earlier visit (refresh, new tab,
 *      direct link), only while it is still in `companies`;
 *   4. the first company.
 * A stored or selected id that is no longer authorized (membership
 * removed, assignment ended) is discarded,
 * never trusted: browser storage is a preference, not a permission. The
 * API still authorizes every request on its own (`resolveCompanyRole`).
 *
 * `selectCompany(id)` refuses ids outside `companies` and returns whether
 * it switched, so a caller aligning the context with a loaded resource
 * (a booking deep link) cannot move it to a company the user has no
 * access to here.
 *
 * @param {{ workspace: 'partner'|'employee'|'manager', userId: number|null|undefined,
 *   companies: Array<{ partner_id: number }>|undefined }} options
 *   `companies` is `undefined` while the list is still loading.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  clearActiveCompanyPreference,
  getActiveCompanyPreference,
  setActiveCompanyPreference,
} from '../utils/activeCompanyPreference.js';
import useRequestedCompany from './useRequestedCompany.js';

export default function useActiveCompany({ workspace, userId, companies }) {
  const [selectedId, setSelectedId] = useState(() =>
    getActiveCompanyPreference(workspace, userId),
  );

  const companyIds = useMemo(
    () => (companies ?? []).map((company) => company.partner_id),
    [companies],
  );
  const { requestedId, forgetRequest } = useRequestedCompany();
  const isRequestAuthorized =
    requestedId !== null && companyIds.includes(requestedId);
  const isSelectionAuthorized =
    selectedId !== null && companyIds.includes(selectedId);

  useEffect(() => {
    if (companies === undefined || selectedId === null) return;
    if (!isSelectionAuthorized) {
      clearActiveCompanyPreference(workspace, userId);
      setSelectedId(null);
    }
  }, [companies, selectedId, isSelectionAuthorized, workspace, userId]);

  const chosenId = isRequestAuthorized ? requestedId : selectedId;
  const activeCompany =
    companies?.find((company) => company.partner_id === chosenId) ??
    companies?.[0] ??
    null;

  const selectCompany = useCallback(
    (companyId) => {
      const id = Number(companyId);
      if (!companyIds.includes(id)) return false;
      setSelectedId(id);
      setActiveCompanyPreference(workspace, userId, id);
      return true;
    },
    [companyIds, workspace, userId],
  );

  useEffect(() => {
    if (!isRequestAuthorized) return;
    selectCompany(requestedId);
    forgetRequest();
  }, [isRequestAuthorized, requestedId, selectCompany, forgetRequest]);

  return {
    activeCompany,
    activeCompanyId: activeCompany?.partner_id ?? null,
    selectCompany,
  };
}

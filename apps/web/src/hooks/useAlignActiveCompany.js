/**
 * `useAlignActiveCompany` (Phase 1.5, multi-company context): when a page
 * opened by a direct link (a booking from a notification or an email)
 * shows a resource that belongs to another of the user's companies, make
 * that company the workspace's active one, so the identity card, the
 * navigation and the role-based actions all describe the company that
 * actually owns what is on screen.
 *
 * `selectCompany` is `useActiveCompany#selectCompany`: it only switches to
 * a company the user is authorized for in this workspace and returns
 * false otherwise, so a resource from an unrelated company never moves
 * the context (the API has already decided whether the resource itself
 * may be shown). Switching remounts the routed page (the layouts key it
 * by the active company), and the remounted page then finds the ids
 * equal, so this runs at most once per resource.
 *
 * @param {number|null|undefined} resourceCompanyId the loaded resource's `partner_id`
 * @param {number|null} activeCompanyId
 * @param {(companyId: number) => boolean} selectCompany
 */

import { useEffect } from 'react';

export default function useAlignActiveCompany(
  resourceCompanyId,
  activeCompanyId,
  selectCompany,
) {
  useEffect(() => {
    if (resourceCompanyId == null || resourceCompanyId === activeCompanyId) {
      return;
    }
    selectCompany(resourceCompanyId);
  }, [resourceCompanyId, activeCompanyId, selectCompany]);
}

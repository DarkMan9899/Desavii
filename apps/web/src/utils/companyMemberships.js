/**
 * Which workspace a person's membership in a company is used in: an
 * Employee's in the Employee Workspace, an Owner's or a company Manager's in
 * the Partner Workspace. Somebody with both kinds has both workspaces, each
 * with its own companies.
 *
 * Read from the memberships the server returned, never granted here. A role
 * this version does not know gets the workspace with the fewest rights.
 */

import { COMPANY_WORKSPACES } from '../hooks/useCompanyWorkspace.js';
import {
  COMPANY_ROLES,
  companyRoleForMembership,
} from '../modules/availability/utils/partnerCapabilities.js';

const PARTNER_ROLES = [COMPANY_ROLES.OWNER, COMPANY_ROLES.MANAGER];

/** @param {string} membershipRole - as in `GET /partners/mine` */
export function workspaceOfRole(membershipRole) {
  return PARTNER_ROLES.includes(companyRoleForMembership(membershipRole))
    ? COMPANY_WORKSPACES.PARTNER
    : COMPANY_WORKSPACES.EMPLOYEE;
}

/** The memberships used in one of the two workspaces. */
export function membershipsIn(workspace, partnerships) {
  return partnerships.filter(({ role }) => workspaceOfRole(role) === workspace);
}

/** @returns {string|null} `null` for a company the person is not a member of */
export function workspaceOfCompany(companyId, partnerships) {
  const membership = partnerships.find(
    ({ partner_id: id }) => id === companyId,
  );
  return membership ? workspaceOfRole(membership.role) : null;
}

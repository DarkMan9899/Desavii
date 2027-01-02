/**
 * Staff roles an Owner may assign (D24, Phase 1.4 owner decision): Manager,
 * or Employee — stored as the existing `BOOKING_MANAGER` code. EDITOR and
 * ANALYTICS_VIEWER remain valid stored codes for existing members (both
 * are Employees) but are no longer offered; the API accepts only these two.
 */

import {
  COMPANY_ROLES,
  companyRoleForMembership,
} from '../../availability/utils/partnerCapabilities.js';

export const OWNER_ROLE_CODE = 'OWNER';
export const EMPLOYEE_ROLE_CODE = 'BOOKING_MANAGER';
export const MANAGER_ROLE_CODE = 'MANAGER';

export const ASSIGNABLE_STAFF_ROLES = Object.freeze([
  MANAGER_ROLE_CODE,
  EMPLOYEE_ROLE_CODE,
]);

/**
 * The assignable option that represents a member's current role, so an
 * existing EDITOR/ANALYTICS_VIEWER member shows as "Employee" in the role
 * selector instead of an empty value.
 *
 * @param {string} roleCode - a `partner_employee_roles` code.
 * @returns {string} one of `ASSIGNABLE_STAFF_ROLES`.
 */
export function toAssignableStaffRole(roleCode) {
  return companyRoleForMembership(roleCode) === COMPANY_ROLES.MANAGER
    ? MANAGER_ROLE_CODE
    : EMPLOYEE_ROLE_CODE;
}

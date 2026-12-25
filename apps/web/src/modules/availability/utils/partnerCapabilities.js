/**
 * Frontend mirror of `apps/api/src/core/domain/partnerCapabilities.js`
 * (D03/D24 fixed company roles, Phase 1.4). UI-only gating — what the
 * workspace offers (navigation, actions); the server is the enforcement
 * authority and re-checks every request. `partnerCapabilities.parity.test.js`
 * fails if this mirror ever drifts from the API matrix.
 */

export const COMPANY_ROLES = Object.freeze({
  OWNER: 'OWNER',
  MANAGER: 'MANAGER',
  EMPLOYEE: 'EMPLOYEE',
});

export const PARTNER_CAPABILITIES = Object.freeze({
  VIEW_LISTINGS: 'VIEW_LISTINGS',
  MANAGE_LISTINGS: 'MANAGE_LISTINGS',
  ARCHIVE_LISTINGS: 'ARCHIVE_LISTINGS',
  MANAGE_PRICING: 'MANAGE_PRICING',
  MANAGE_MENUS: 'MANAGE_MENUS',
  VIEW_AVAILABILITY: 'VIEW_AVAILABILITY',
  MANAGE_AVAILABILITY: 'MANAGE_AVAILABILITY',
  MANAGE_EXTERNAL_RESERVATIONS: 'MANAGE_EXTERNAL_RESERVATIONS',
  MANAGE_MANUAL_BLOCKS: 'MANAGE_MANUAL_BLOCKS',
  VIEW_SYNC_LOGS: 'VIEW_SYNC_LOGS',
  MANAGE_CONNECTIONS: 'MANAGE_CONNECTIONS',
  VIEW_BOOKINGS: 'VIEW_BOOKINGS',
  MANAGE_BOOKINGS: 'MANAGE_BOOKINGS',
  RESPOND_TO_REVIEWS: 'RESPOND_TO_REVIEWS',
  VIEW_ANALYTICS: 'VIEW_ANALYTICS',
  VIEW_FINANCES: 'VIEW_FINANCES',
  MANAGE_COMPANY_PROFILE: 'MANAGE_COMPANY_PROFILE',
  MANAGE_STAFF: 'MANAGE_STAFF',
});

const EMPLOYEE_CAPABILITIES = Object.freeze([
  PARTNER_CAPABILITIES.VIEW_LISTINGS,
  PARTNER_CAPABILITIES.VIEW_AVAILABILITY,
  PARTNER_CAPABILITIES.MANAGE_AVAILABILITY,
  PARTNER_CAPABILITIES.MANAGE_EXTERNAL_RESERVATIONS,
  PARTNER_CAPABILITIES.MANAGE_MANUAL_BLOCKS,
  PARTNER_CAPABILITIES.VIEW_SYNC_LOGS,
  PARTNER_CAPABILITIES.VIEW_BOOKINGS,
  PARTNER_CAPABILITIES.MANAGE_BOOKINGS,
]);

const MANAGER_CAPABILITIES = Object.freeze([
  ...EMPLOYEE_CAPABILITIES,
  PARTNER_CAPABILITIES.MANAGE_LISTINGS,
  PARTNER_CAPABILITIES.MANAGE_PRICING,
  PARTNER_CAPABILITIES.MANAGE_MENUS,
  PARTNER_CAPABILITIES.RESPOND_TO_REVIEWS,
  PARTNER_CAPABILITIES.VIEW_ANALYTICS,
]);

const COMPANY_ROLE_CAPABILITIES = Object.freeze({
  [COMPANY_ROLES.OWNER]: Object.freeze(Object.values(PARTNER_CAPABILITIES)),
  [COMPANY_ROLES.MANAGER]: MANAGER_CAPABILITIES,
  [COMPANY_ROLES.EMPLOYEE]: EMPLOYEE_CAPABILITIES,
});

const MEMBERSHIP_ROLE_TO_COMPANY_ROLE = Object.freeze({
  OWNER: COMPANY_ROLES.OWNER,
  MANAGER: COMPANY_ROLES.MANAGER,
  BOOKING_MANAGER: COMPANY_ROLES.EMPLOYEE,
  EDITOR: COMPANY_ROLES.EMPLOYEE,
  ANALYTICS_VIEWER: COMPANY_ROLES.EMPLOYEE,
});

/** @returns {string|null} the D24 company role for a membership code. */
export function companyRoleForMembership(membershipRoleCode) {
  return MEMBERSHIP_ROLE_TO_COMPANY_ROLE[membershipRoleCode] ?? null;
}

/** @returns {boolean} */
export function companyRoleHasCapability(companyRole, capability) {
  const granted = COMPANY_ROLE_CAPABILITIES[companyRole];
  return granted ? granted.includes(capability) : false;
}

/**
 * @param {string|null|undefined} roleCode - `activePartner.role` from
 *   `usePartnerContext()` (a `partner_employee_roles` code).
 * @param {string} capability
 * @returns {boolean}
 */
export function roleHasCapability(roleCode, capability) {
  return companyRoleHasCapability(
    companyRoleForMembership(roleCode),
    capability,
  );
}

export default {
  COMPANY_ROLES,
  PARTNER_CAPABILITIES,
  companyRoleForMembership,
  companyRoleHasCapability,
  roleHasCapability,
};

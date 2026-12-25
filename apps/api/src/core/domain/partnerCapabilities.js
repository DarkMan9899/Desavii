/**
 * Company capability matrix — D03 (fixed roles: a company owner can never
 * customise what a role may do) and D24 (the fixed matrix itself).
 *
 * Three company roles exist, strictly nested — OWNER ⊃ MANAGER ⊃ EMPLOYEE:
 *  - OWNER: the company owner, every company capability.
 *  - MANAGER: day-to-day company management — listings, rooms/inventory,
 *    pricing, menus, calendars, bookings, review responses, analytics —
 *    but never the owner-only areas (primary business profile, finances,
 *    staff and membership management, listing archive, integrations).
 *  - EMPLOYEE: operational staff — calendars and bookings only (customer
 *    communication is participant-based messaging, reached from a booking
 *    the employee can see).
 *
 * The stored `partner_employee_roles` codes stay unchanged (owner decision,
 * Phase 1.4: mapped in code, no data migration): OWNER and MANAGER map to
 * themselves; BOOKING_MANAGER, EDITOR and ANALYTICS_VIEWER are all
 * Employees. A platform MANAGER (global role) assigned to a company through
 * `manager_companies` is that company's MANAGER — resolved by
 * `partners/authorization/partnerAuthorization.js#resolveCompanyRole`.
 *
 * Pure domain logic — no database access, no request/response shapes. The
 * web mirror (`apps/web/src/modules/availability/utils/partnerCapabilities.js`)
 * must stay identical; a parity test enforces it.
 */

export const COMPANY_ROLES = Object.freeze({
  OWNER: 'OWNER',
  MANAGER: 'MANAGER',
  EMPLOYEE: 'EMPLOYEE',
});

export const PARTNER_CAPABILITIES = Object.freeze({
  // Read a non-public listing of the company and the company's own
  // (all-status) listing search view — calendars and bookings need it.
  VIEW_LISTINGS: 'VIEW_LISTINGS',
  // Create, edit, submit for moderation, renew; listing content, media,
  // rooms/bookable units, opening hours and AI listing assistance.
  MANAGE_LISTINGS: 'MANAGE_LISTINGS',
  // Remove a listing from the marketplace: unpublish, archive, delete.
  ARCHIVE_LISTINGS: 'ARCHIVE_LISTINGS',
  // Per-date price overrides on the availability calendar.
  MANAGE_PRICING: 'MANAGE_PRICING',
  MANAGE_MENUS: 'MANAGE_MENUS',
  VIEW_AVAILABILITY: 'VIEW_AVAILABILITY',
  // Calendar status/quantity and blackout dates (never prices).
  MANAGE_AVAILABILITY: 'MANAGE_AVAILABILITY',
  MANAGE_EXTERNAL_RESERVATIONS: 'MANAGE_EXTERNAL_RESERVATIONS',
  MANAGE_MANUAL_BLOCKS: 'MANAGE_MANUAL_BLOCKS',
  // Read-only connection and sync status, used by the calendar to label
  // externally-synced reservations. Managing integrations is
  // MANAGE_CONNECTIONS.
  VIEW_SYNC_LOGS: 'VIEW_SYNC_LOGS',
  MANAGE_CONNECTIONS: 'MANAGE_CONNECTIONS',
  VIEW_BOOKINGS: 'VIEW_BOOKINGS',
  // The existing company-side booking actions: confirm, reject, cancel,
  // complete, mark no-show.
  MANAGE_BOOKINGS: 'MANAGE_BOOKINGS',
  RESPOND_TO_REVIEWS: 'RESPOND_TO_REVIEWS',
  VIEW_ANALYTICS: 'VIEW_ANALYTICS',
  // Payments, payable balance/ledger and AI usage cost.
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

// Highest first — used to pick one role when a user holds several grants
// for the same company (e.g. an Employee membership plus a platform
// Manager assignment).
const COMPANY_ROLE_RANK = Object.freeze([
  COMPANY_ROLES.OWNER,
  COMPANY_ROLES.MANAGER,
  COMPANY_ROLES.EMPLOYEE,
]);

/**
 * @param {string|null|undefined} membershipRoleCode - a
 *   `partner_employee_roles.code`.
 * @returns {string|null} the D24 company role, or `null` for no/unknown code.
 */
export function companyRoleForMembership(membershipRoleCode) {
  return MEMBERSHIP_ROLE_TO_COMPANY_ROLE[membershipRoleCode] ?? null;
}

/**
 * @param {Array<string|null|undefined>} companyRoles
 * @returns {string|null} the highest-ranked role present, or `null`.
 */
export function highestCompanyRole(companyRoles) {
  return COMPANY_ROLE_RANK.find((role) => companyRoles.includes(role)) ?? null;
}

/**
 * @param {string|null|undefined} companyRole - one of `COMPANY_ROLES`.
 * @param {string} capability - one of `PARTNER_CAPABILITIES`.
 * @returns {boolean}
 */
export function companyRoleHasCapability(companyRole, capability) {
  const granted = COMPANY_ROLE_CAPABILITIES[companyRole];
  return granted ? granted.includes(capability) : false;
}

/**
 * Membership-code convenience wrapper over `companyRoleHasCapability`.
 *
 * @param {string|null|undefined} membershipRoleCode
 * @param {string} capability
 * @returns {boolean}
 */
export function roleHasCapability(membershipRoleCode, capability) {
  return companyRoleHasCapability(
    companyRoleForMembership(membershipRoleCode),
    capability,
  );
}

export default {
  COMPANY_ROLES,
  PARTNER_CAPABILITIES,
  companyRoleForMembership,
  highestCompanyRole,
  companyRoleHasCapability,
  roleHasCapability,
};

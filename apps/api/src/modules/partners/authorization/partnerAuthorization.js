/**
 * The single company-authorization entry point (D03/D24, Phase 1.4).
 *
 * Every company-scoped service asks one question — "does this principal
 * hold this company capability for this partner?" — answered here from
 * `core/domain/partnerCapabilities.js`, instead of the private
 * owner-or-permission copies each service used to carry (TD-009).
 *
 * A principal's company role for one partner is resolved fresh on every
 * request (never trusted from the JWT or the client) from three sources:
 *  1. an active OWNER membership → OWNER;
 *  2. any other active `partner_employees` membership → its mapped role
 *     (MANAGER → MANAGER; BOOKING_MANAGER/EDITOR/ANALYTICS_VIEWER →
 *     EMPLOYEE);
 *  3. the global platform MANAGER role with an active `manager_companies`
 *     assignment to that partner → MANAGER (owner decision, Phase 1.4).
 * The highest one wins. Roles are strictly nested, so holding several
 * grants never adds up to more than the highest single grant, and a grant
 * for one company never applies to another.
 */

import {
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
} from '../../../errors/AppError.js';
import {
  isPartnerOwner,
  getPartnerEmployeeRoleCode,
  listActivePartnerIdsForUser,
} from '../../../infrastructure/database/repositories/partnerEmployeeRepository.js';
import {
  isManagerAssignedToPartner,
  listAssignedPartnerIds,
} from '../../../infrastructure/database/repositories/managerAssignmentRepository.js';
import {
  COMPANY_ROLES,
  companyRoleForMembership,
  companyRoleHasCapability,
  highestCompanyRole,
} from '../../../core/domain/partnerCapabilities.js';
import { hasAdminAreaRole } from '../../../core/domain/adminAreaRoles.js';

/** The global role whose `manager_companies` assignments make it a company MANAGER. */
const PLATFORM_MANAGER_ROLE = 'MANAGER';

/**
 * @param {{userId: number, roles?: string[]}|null|undefined} principal
 * @param {number|null|undefined} partnerId
 * @returns {Promise<string|null>} one of `COMPANY_ROLES`, or `null`.
 */
export async function resolveCompanyRole(principal, partnerId) {
  if (!principal || partnerId === null || partnerId === undefined) {
    return null;
  }
  if (await isPartnerOwner(principal.userId, partnerId)) {
    return COMPANY_ROLES.OWNER;
  }
  const membershipRole = companyRoleForMembership(
    await getPartnerEmployeeRoleCode(principal.userId, partnerId),
  );
  const isAssignedPlatformManager =
    (principal.roles ?? []).includes(PLATFORM_MANAGER_ROLE) &&
    (await isManagerAssignedToPartner(principal.userId, partnerId));
  return highestCompanyRole([
    membershipRole,
    isAssignedPlatformManager ? COMPANY_ROLES.MANAGER : null,
  ]);
}

/**
 * Every company the principal holds a company role in, from the same two
 * live sources `resolveCompanyRole` reads: active memberships, plus active
 * Manager assignments while the principal still holds the global MANAGER
 * role (Phase 1.7 — used to decide whether two users share a company).
 *
 * @param {{userId: number, roles?: string[]}|null|undefined} principal
 * @returns {Promise<number[]>} distinct partner ids.
 */
export async function listCompanyIds(principal) {
  if (!principal) return [];
  const isPlatformManager = (principal.roles ?? []).includes(
    PLATFORM_MANAGER_ROLE,
  );
  const [memberships, assignments] = await Promise.all([
    listActivePartnerIdsForUser(principal.userId),
    isPlatformManager ? listAssignedPartnerIds(principal.userId) : [],
  ]);
  return [...new Set([...memberships, ...assignments])];
}

/** @returns {Promise<boolean>} */
export async function hasCompanyCapability(principal, partnerId, capability) {
  const companyRole = await resolveCompanyRole(principal, partnerId);
  return companyRoleHasCapability(companyRole, capability);
}

/**
 * Company capability OR a global admin permission (`permissionKey`) — the
 * shape every company-scoped service uses, so platform staff (Admin,
 * Support, Moderator) keep exactly the permission-based access they had.
 *
 * @param {object} args
 * @param {object|null|undefined} args.principal
 * @param {number} args.partnerId
 * @param {string} args.capability - one of `PARTNER_CAPABILITIES`.
 * @param {string} [args.permissionKey] - a global permission key.
 * @param {{hasPermission: Function}} [args.permissionResolver]
 * @returns {Promise<boolean>}
 */
export async function hasCompanyCapabilityOrPermission({
  principal,
  partnerId,
  capability,
  permissionKey,
  permissionResolver,
}) {
  if (!principal) return false;
  if (await hasCompanyCapability(principal, partnerId, capability)) {
    return true;
  }
  if (!permissionKey || !permissionResolver) return false;
  return permissionResolver.hasPermission(principal.roles, permissionKey);
}

/**
 * The one refusal rule for company records (TD-078). Someone with a role in
 * the company, and admin-area staff, may know the record exists and are told
 * the action is not allowed (403). Anyone else gets the answer a missing
 * record gets (404), so an id never confirms another company's record.
 */
async function refuseCompanyAccess(principal, partnerId) {
  const mayKnowRecord =
    hasAdminAreaRole(principal.roles) ||
    (await resolveCompanyRole(principal, partnerId)) !== null;
  throw mayKnowRecord ? new AuthorizationError() : new NotFoundError();
}

/** Throws unless `hasCompanyCapabilityOrPermission` — see `refuseCompanyAccess`. */
export async function assertCompanyCapabilityOrPermission(args) {
  if (!args.principal) throw new AuthenticationError();
  if (await hasCompanyCapabilityOrPermission(args)) return;
  await refuseCompanyAccess(args.principal, args.partnerId);
}

/** Any ACTIVE `partner_employees` row, any role — the common read gate. */
export async function assertIsPartnerMember(principal, partnerId) {
  if (!principal) throw new AuthenticationError();
  if (await isPartnerOwner(principal.userId, partnerId)) return;
  const roleCode = await getPartnerEmployeeRoleCode(
    principal.userId,
    partnerId,
  );
  if (roleCode) return;
  await refuseCompanyAccess(principal, partnerId);
}

/** Company capability only (no admin bypass) — throws unless granted. */
export async function assertPartnerCapability(
  principal,
  partnerId,
  capability,
) {
  if (!principal) throw new AuthenticationError();
  if (await hasCompanyCapability(principal, partnerId, capability)) return;
  await refuseCompanyAccess(principal, partnerId);
}

/**
 * Who must use two-factor authentication, and when a session counts as
 * signed in (Phase 1.8, D07).
 *
 * One rule, used by sign-in, token refresh, every authenticated request and
 * the settings screen. It looks at all of the account's global roles, so an
 * account that also holds an ordinary role, or works in another workspace,
 * is still subject to it.
 */

import { hasPrivilegedRole } from './privilegedRoles.js';

export const BLOCKING_STATUS_CODES = Object.freeze(['SUSPENDED', 'BANNED']);

export function isTwoFactorMandatory(roleCodes) {
  return hasPrivilegedRole(roleCodes);
}

export function isAccountBlocked(statusCode) {
  return BLOCKING_STATUS_CODES.includes(statusCode);
}

/**
 * @param {object} access
 * @param {string[]} access.roleCodes - current global roles
 * @param {boolean} access.isTwoFactorEnabled
 * @param {Date|null} access.twoFactorVerifiedAt - when THIS session passed it
 */
export function hasSatisfiedTwoFactor({
  roleCodes,
  isTwoFactorEnabled,
  twoFactorVerifiedAt,
}) {
  if (twoFactorVerifiedAt) return true;
  return !isTwoFactorEnabled && !isTwoFactorMandatory(roleCodes);
}

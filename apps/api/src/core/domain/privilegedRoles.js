/**
 * The global roles that administer the platform. They share the stricter
 * account rules: a mandatory second factor (`twoFactorPolicy.js`) and a
 * shorter session (`sessionLifetime.js`).
 *
 * Callers pass all of the account's global roles, so an account that also
 * holds an ordinary role, or works in another workspace, is still
 * privileged.
 */
export const PRIVILEGED_ROLES = Object.freeze([
  'ADMIN',
  'SUPER_ADMIN',
  'MODERATOR',
]);

/** @param {string[]} roleCodes - the account's global roles */
export function hasPrivilegedRole(roleCodes) {
  return roleCodes.some((code) => PRIVILEGED_ROLES.includes(code));
}

/**
 * The global roles that work in the admin area, where companies, listings
 * and bookings of the whole platform are listed. What each of them may do
 * there is decided by permissions; this only says who may see that a record
 * exists.
 */
export const ADMIN_AREA_ROLES = Object.freeze([
  'ADMIN',
  'SUPER_ADMIN',
  'MODERATOR',
  'SUPPORT',
]);

/** @param {string[]|undefined} roles - global role codes. */
export function hasAdminAreaRole(roles) {
  return ADMIN_AREA_ROLES.some((role) => roles?.includes(role));
}

export default ADMIN_AREA_ROLES;

/**
 * Phase 1.7 (TD-070): a small, comparable picture of what the signed-in
 * user may currently reach — their platform roles, permissions and the
 * companies they act for. Two snapshots of the SAME user are compared after
 * every access revalidation; if anything was taken away, cached data
 * fetched under the wider access must be dropped (`usePurgeOnAccessLoss`).
 */

/**
 * @param {object} access
 * @param {number|null|undefined} access.userId
 * @param {string[]} [access.roles]
 * @param {string[]} [access.permissions]
 * @param {Array<{partner_id: number}>} [access.companies]
 * @returns {{userId: number, roles: string[], permissions: string[], companyIds: number[]}|null}
 *   `null` for a signed-out visitor.
 */
export function createAccessSnapshot({
  userId,
  roles = [],
  permissions = [],
  companies = [],
}) {
  if (userId === null || userId === undefined) return null;
  return {
    userId,
    roles,
    permissions,
    companyIds: companies.map((company) => company.partner_id),
  };
}

const lostAny = (before, after) =>
  before.some((entry) => !after.includes(entry));

/**
 * True when the same user's access shrank between two snapshots. A change
 * of user (sign-out, another account) is not a loss: ending a session
 * already clears everything (`AuthProvider#resetIdentity`).
 */
export function hasLostAccess(previous, next) {
  if (!previous || !next || previous.userId !== next.userId) return false;
  return (
    lostAny(previous.roles, next.roles) ||
    lostAny(previous.permissions, next.permissions) ||
    lostAny(previous.companyIds, next.companyIds)
  );
}

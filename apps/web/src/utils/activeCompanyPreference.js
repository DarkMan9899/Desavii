/**
 * "Active company" persistence (Phase 1.5, multi-company context): which
 * of a user's authorized companies the Partner, Employee or Manager
 * Workspace last acted for, so a refresh, a new tab or a direct link reopens that company
 * instead of always the first one. Same shape as `workspacePreference.js`
 * and `currencyPreference.js`: a plain, try/catch-guarded `localStorage`
 * helper with a versioned key, not a Context.
 *
 * The stored value is only a preference, never an authorization: callers
 * (`useActiveCompany`) use it solely when it is one of the companies the
 * server just returned for this user, and drop it otherwise. The key is
 * scoped per workspace and per user id, so a second account on the same
 * browser never inherits another account's selection.
 */

const STORAGE_PREFIX = 'desavii:activeCompany:v1';
const WORKSPACES = ['partner', 'employee', 'manager'];

function storageKey(workspace, userId) {
  if (!WORKSPACES.includes(workspace) || userId == null) return null;
  return `${STORAGE_PREFIX}:${workspace}:${userId}`;
}

/** @returns {number|null} the stored company id, or null when none/invalid. */
export function getActiveCompanyPreference(workspace, userId) {
  const key = storageKey(workspace, userId);
  if (!key) return null;
  try {
    const value = Number(window.localStorage.getItem(key));
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    // Storage unavailable (private browsing, disabled cookies): treat as
    // "no preference recorded", same fallback `workspacePreference.js` uses.
    return null;
  }
}

export function setActiveCompanyPreference(workspace, userId, companyId) {
  const key = storageKey(workspace, userId);
  if (!key || !Number.isInteger(companyId) || companyId <= 0) return;
  try {
    window.localStorage.setItem(key, String(companyId));
  } catch {
    // Ignore: losing this preference is not worth failing the switch.
  }
}

export function clearActiveCompanyPreference(workspace, userId) {
  const key = storageKey(workspace, userId);
  if (!key) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore, as above.
  }
}

export default {
  getActiveCompanyPreference,
  setActiveCompanyPreference,
  clearActiveCompanyPreference,
};

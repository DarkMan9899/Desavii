/**
 * Remembers that someone signed out in this browser until the server has
 * confirmed it (TD-062).
 *
 * The refresh cookie is httpOnly, so it cannot be removed from here; until
 * the server revokes the session it stays valid. This marker has two jobs:
 * the session is never restored while it is set, and the sign-out is sent
 * again when the server can be reached. It holds no credential — the retry
 * is authorized by the cookie the browser still has.
 */

const STORAGE_KEY = 'desavii:pendingSignOut';
const PENDING = '1';

export function markSignOutPending() {
  try {
    window.localStorage.setItem(STORAGE_KEY, PENDING);
  } catch {
    // Storage unavailable: the removed session hint still keeps the session
    // from being restored; only the automatic retry is lost.
  }
}

export function isSignOutPending() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === PENDING;
  } catch {
    return false;
  }
}

export function clearPendingSignOut() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: nothing was stored either.
  }
}

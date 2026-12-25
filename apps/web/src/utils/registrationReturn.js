/**
 * Where a new customer continues once their address is confirmed (Phase 1.8
 * closure). The confirmation link opens in a new tab, so the page they came
 * from is kept in `localStorage` until then. It is only a preference: the
 * value passes `getSafeRedirectPath` and the usual access rules again when
 * it is used, and on another device the default destination applies.
 */

import { getSafeRedirectPath } from './authDestinations.js';

const STORAGE_KEY = 'desavii:registrationReturn';

/** `null` forgets the destination of an earlier registration. */
export function setRegistrationReturn(path) {
  try {
    if (path) window.localStorage.setItem(STORAGE_KEY, path);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: the default destination is used instead.
  }
}

export function getRegistrationReturn() {
  try {
    return getSafeRedirectPath(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

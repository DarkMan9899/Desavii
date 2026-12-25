/**
 * Runs every request that reads or replaces the refresh cookie one at a
 * time across all tabs of this origin (Phase 1.3).
 *
 * The refresh token is single-use with reuse detection (apps/api's
 * `authenticationService.refresh`): presenting a token another tab has
 * just rotated revokes the whole session. Tabs share the cookie, so two
 * tabs restoring at the same moment used to race each other into that
 * revocation. The lock is held until the request settles, so each one is
 * sent with the cookie the previous one left behind.
 *
 * Phase 1.8: sign-in and sign-out take the same lock. A sign-out therefore
 * waits for a refresh already on its way and revokes the token that refresh
 * leaves, instead of having the late answer put a dead cookie back (TD-066).
 *
 * The Web Locks API provides the lock. Browsers without it use a lease in
 * localStorage (TD-063, `storageLease.js`).
 *
 * The lock is not reentrant: a task must never call `withRefreshLock`.
 */

import { withStorageLease } from './storageLease.js';

const REFRESH_LOCK_NAME = 'desavii-auth-refresh';

export function withRefreshLock(task) {
  const locks = globalThis.navigator?.locks;
  if (typeof locks?.request !== 'function') return withStorageLease(task);
  return locks.request(REFRESH_LOCK_NAME, () => task());
}

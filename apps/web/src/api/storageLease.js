/**
 * A cross-tab lock for browsers without the Web Locks API (TD-063).
 *
 * localStorage has no atomic "write if free", so a tab writes its own mark,
 * waits long enough for a competing write to land, and only proceeds if its
 * mark is still there. A lease expires on its own, so a tab closed while
 * holding it cannot block the others; it outlasts the longest request made
 * under it. Only a random owner id and a time are stored.
 *
 * Where localStorage is unavailable there is nothing the tabs share to
 * coordinate through, and the task runs directly.
 */

import { SESSION_REQUEST_TIMEOUT_MS } from './sessionTimeouts.js';

const LEASE_KEY = 'desavii:authRefreshLease';
const LEASE_MARGIN_MS = 5_000;
const LEASE_DURATION_MS = SESSION_REQUEST_TIMEOUT_MS + LEASE_MARGIN_MS;
const SETTLE_MS = 50;
const RETRY_MS = 100;

let leaseCount = 0;
const tabId = Math.random().toString(36).slice(2);

function createOwnerId() {
  leaseCount += 1;
  return `${tabId}:${leaseCount}`;
}

function wait(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function getStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readLease(storage) {
  try {
    const lease = JSON.parse(storage.getItem(LEASE_KEY));
    return lease && lease.expiresAt > Date.now() ? lease : null;
  } catch {
    return null;
  }
}

/** @returns {Promise<boolean>} false when storage refuses to be written */
async function acquire(storage, owner) {
  for (;;) {
    if (!readLease(storage)) {
      try {
        storage.setItem(
          LEASE_KEY,
          JSON.stringify({ owner, expiresAt: Date.now() + LEASE_DURATION_MS }),
        );
      } catch {
        return false;
      }
      // eslint-disable-next-line no-await-in-loop -- each attempt depends on the previous one
      await wait(SETTLE_MS);
      if (readLease(storage)?.owner === owner) return true;
    }
    // eslint-disable-next-line no-await-in-loop -- as above
    await wait(RETRY_MS);
  }
}

export async function withStorageLease(task) {
  const storage = getStorage();
  const owner = createOwnerId();
  if (!storage || !(await acquire(storage, owner))) return task();
  try {
    return await task();
  } finally {
    if (readLease(storage)?.owner === owner) storage.removeItem(LEASE_KEY);
  }
}

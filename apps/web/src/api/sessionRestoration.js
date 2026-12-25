/**
 * Lets `client.js` wait for a session that is still being restored.
 *
 * Public pages load without waiting for the session. A request sent before
 * it is back goes out as a visitor's, and what only its owner may see (the
 * preview of a listing that is not public yet) is refused like a missing
 * page. With this the client can tell "refused" from "asked too early".
 */

let restoration = Promise.resolve();

/** @param {Promise<void>} promise settles when the attempt is over. */
export function trackSessionRestoration(promise) {
  restoration = promise.catch(() => undefined);
  return promise;
}

/** Resolves once no restoration is running, whether it worked or not. */
export function whenSessionRestored() {
  return restoration;
}

/**
 * Sends a session renewal so that leaving the page cannot lose its answer.
 *
 * The server retires the old single-use token when it answers. If the page
 * that asked is gone by then, the browser must still store the new one:
 * otherwise the next page load presents the retired token, which the server
 * treats as stolen, and the person is signed out. Two things prevent that:
 *
 * - `keepalive` (fetch only) lets the request finish without its page;
 * - a renewal notes when it started and removes the note once it worked. The
 *   next page that finds a note gives that answer time to arrive before it
 *   sends the cookie itself.
 *
 * Only call this inside `withRefreshLock`: a note found there can only come
 * from a page that no longer exists.
 */

import { SESSION_REQUEST_TIMEOUT_MS } from './sessionTimeouts.js';

const STARTED_AT_KEY = 'desavii:sessionRefreshStartedAt';
const ABANDONED_ANSWER_MS = 3_000;
const REFRESH_CONFIG = Object.freeze({
  timeout: SESSION_REQUEST_TIMEOUT_MS,
  adapter: 'fetch',
  fetchOptions: Object.freeze({ keepalive: true }),
});

/** Runs `use(storage)`; without usable storage only `keepalive` protects. */
function withStorage(use) {
  try {
    return use(window.localStorage);
  } catch {
    return null;
  }
}

async function waitForAbandonedAnswer() {
  const startedAt = Number(
    withStorage((storage) => storage.getItem(STARTED_AT_KEY)),
  );
  const elapsed = Date.now() - startedAt;
  const mayStillBeAnswered = elapsed >= 0 && elapsed < ABANDONED_ANSWER_MS;
  if (!mayStillBeAnswered) return;
  await new Promise((resolve) => {
    setTimeout(resolve, ABANDONED_ANSWER_MS - elapsed);
  });
}

/**
 * @template T
 * @param {(config: object) => Promise<T>} send posts the renewal with `config`
 * @returns {Promise<T>}
 */
export async function sendSessionRefresh(send) {
  await waitForAbandonedAnswer();
  withStorage((storage) => storage.setItem(STARTED_AT_KEY, Date.now()));
  // The note stays if this fails: a page being left sees its request fail
  // too, although the answer is still on its way.
  const answer = await send(REFRESH_CONFIG);
  withStorage((storage) => storage.removeItem(STARTED_AT_KEY));
  return answer;
}

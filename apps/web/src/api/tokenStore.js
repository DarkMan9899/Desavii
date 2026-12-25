/**
 * In-memory access-token store (FRONTEND_ARCHITECTURE.md §10.2/§34.1).
 *
 * The access token is held ONLY in this module-level variable — never
 * `localStorage`/`sessionStorage` (readable by any injected script,
 * i.e. XSS-exfiltratable) and never a cookie the frontend itself sets
 * (the refresh token already owns the httpOnly-cookie mechanism,
 * `apps/api/src/modules/auth/controllers/authController.js`). This is
 * the single source `api/client.js`'s request interceptor reads from,
 * and the single place `AuthProvider` (the only writer) updates on
 * login/refresh/logout — a plain module-level variable rather than a
 * React Context specifically so the axios interceptor (outside React)
 * can read it synchronously on every request without a hook.
 *
 * Lost on every full page reload by construction (no persistence) — that
 * is intentional, not a bug: `AuthProvider`'s bootstrap (`POST
 * /auth/refresh` via the httpOnly cookie, then `GET /auth/me`) is what
 * re-acquires it, exactly per §11.1.
 *
 * Phase 1.3: the store also keeps a session epoch — a counter that moves
 * forward every time the tab's session ends (logout, expiry, a change made
 * in another tab). Asynchronous work that started under one session reads
 * the epoch first and hands it back on completion; a result that arrives
 * after the session it belonged to has ended is discarded instead of
 * silently restoring a token the user has already given up.
 */

let accessToken = null;
let sessionEpoch = 0;

export function getAccessToken() {
  return accessToken;
}

export function getSessionEpoch() {
  return sessionEpoch;
}

/**
 * Stores `token` unless the session that requested it (`epoch`, read when
 * the request started) has ended in the meantime. Returns whether it was
 * stored.
 */
export function setAccessToken(token, epoch = sessionEpoch) {
  if (epoch !== sessionEpoch) return false;
  accessToken = token;
  return true;
}

export function clearAccessToken() {
  accessToken = null;
}

/** Ends the current session: drops the token and invalidates pending work. */
export function endSessionEpoch() {
  accessToken = null;
  sessionEpoch += 1;
}

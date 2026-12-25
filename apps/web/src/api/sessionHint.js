/**
 * The `session_hint` cookie (apps/api `authController.js`) is a plain,
 * secret-free marker that a refresh-token cookie exists. It is
 * deliberately readable from JavaScript so `AuthProvider`'s bootstrap can
 * skip `POST /auth/refresh` for visitors who never had a session.
 *
 * Phase 1.3: when a logout could not reach the server, the httpOnly
 * refresh cookie cannot be removed from here — but the hint can. Without
 * it, the next page load no longer restores the session the user asked to
 * leave. The cookie attributes mirror the ones the API sets so the browser
 * matches and expires the same cookie.
 */

const SESSION_HINT_COOKIE = 'session_hint';

export function hasSessionHint() {
  return document.cookie
    .split('; ')
    .some((entry) => entry.startsWith(`${SESSION_HINT_COOKIE}=`));
}

export function clearSessionHint() {
  document.cookie = `${SESSION_HINT_COOKIE}=; Path=/; Max-Age=0; Secure; SameSite=Strict`;
}

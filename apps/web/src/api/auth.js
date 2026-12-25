/**
 * Auth module — raw endpoint calls (FRONTEND_ARCHITECTURE.md §3.1's
 * `api/` contract) for opening, renewing and ending a session. Managing the
 * second factor and the session list is `accountSecurity.js`.
 *
 * Every call that reads or replaces the refresh cookie runs under the
 * cross-tab lock (`refreshLock.js`) with a time limit.
 */

import apiClient from './client.js';
import { withRefreshLock } from './refreshLock.js';
import { sendSessionRefresh } from './sessionRefresh.js';
import { clearPendingSignOut, isSignOutPending } from './pendingSignOut.js';
import {
  SESSION_REQUEST_TIMEOUT_MS,
  SIGN_OUT_TIMEOUT_MS,
} from './sessionTimeouts.js';

const HTTP_UNAUTHORIZED = 401;

/**
 * A request that may open a session. The new session replaces the one the
 * cookie held (the API ends it), so an earlier sign-out is no longer
 * pending. Cleared under the lock: a retry waiting for its turn must see
 * it, or it would end the session just opened.
 */
function postSignIn(path, body) {
  return withRefreshLock(async () => {
    const response = await apiClient.post(path, body, {
      timeout: SESSION_REQUEST_TIMEOUT_MS,
    });
    if (response.data.data.access_token) clearPendingSignOut();
    return response.data;
  });
}

function postSignOut(path) {
  return apiClient
    .post(path, undefined, { timeout: SIGN_OUT_TIMEOUT_MS })
    .then((response) => response.data);
}

function post(path, body) {
  return apiClient.post(path, body).then((response) => response.data);
}

/**
 * Sends the email that completes a registration. The answer is the same
 * whether or not the address has an account; no session is opened.
 */
export function register({
  email,
  password,
  firstName,
  lastName,
  phone,
  locale,
}) {
  return post('/auth/register', {
    email,
    password,
    firstName,
    lastName,
    phone,
    locale,
  });
}

export function resendRegistrationEmail({ resendToken, locale }) {
  return post('/auth/register/resend', { resend_token: resendToken, locale });
}

/** Creates the account and opens its first session. */
export function confirmRegistration({ token, password }) {
  return postSignIn('/auth/register/confirm', { token, password });
}

/** For the signed-in account. `is_verified`: nothing to do, no email sent. */
export function requestEmailVerification({ locale }) {
  return post('/auth/email-verification/request', { locale });
}

export function confirmEmailVerification({ token }) {
  return post('/auth/email-verification/confirm', { token });
}

/**
 * Answers with a session, or with `next_step` and `challenge_token` when
 * the account still has a second factor to give or to set up.
 */
export function login({ email, password }) {
  return postSignIn('/auth/login', { email, password });
}

/** `secondFactor` is `{ code }` or `{ recovery_code }`. */
export function verifyTwoFactorLogin({ challengeToken, secondFactor }) {
  return postSignIn('/auth/two-factor/verify', {
    challenge_token: challengeToken,
    ...secondFactor,
  });
}

export function startTwoFactorEnrollment({ challengeToken, setupCode }) {
  return post('/auth/two-factor/enrollment/start', {
    challenge_token: challengeToken,
    setup_code: setupCode,
  });
}

export function confirmTwoFactorEnrollment({ challengeToken, code }) {
  return postSignIn('/auth/two-factor/enrollment/confirm', {
    challenge_token: challengeToken,
    code,
  });
}

export function refresh() {
  return withRefreshLock(() =>
    sendSessionRefresh((config) =>
      apiClient.post('/auth/refresh', {}, config),
    ).then((response) => response.data),
  );
}

/** Always resolves the same way whether or not the email matched an account — see the API's own doc comment. */
export function requestPasswordReset({ email, locale }) {
  return post('/auth/password-reset/request', { email, locale });
}

export function resetPassword({ token, newPassword }) {
  return post('/auth/password-reset/confirm', { token, newPassword });
}

/** Authorized by the refresh cookie alone, so it needs no fresh access token. */
export function logout() {
  return withRefreshLock(() => postSignOut('/auth/logout'));
}

/**
 * Not under the lock: it needs a valid access token, and renewing an
 * expired one takes the lock itself.
 */
export function logoutAll() {
  return postSignOut('/auth/logout-all');
}

/**
 * Sends the sign-out the server never confirmed, if one is still pending
 * once the lock is held — a sign-in may have replaced the session while this
 * call was waiting. A 401 means this browser holds no session any more, so
 * there is nothing left to retry; any other failure keeps it pending.
 * @returns {Promise<boolean>} whether the server confirmed ending a session
 */
export function retryPendingLogout() {
  return withRefreshLock(async () => {
    if (!isSignOutPending()) return false;
    const isConfirmed = await postSignOut('/auth/logout').then(
      () => true,
      (error) => {
        if (error.status !== HTTP_UNAUTHORIZED) throw error;
        return false;
      },
    );
    clearPendingSignOut();
    return isConfirmed;
  });
}

/** `GET /auth/me` — `{ user, roles, permissions }`, hydrates AuthContext. */
export function me() {
  return apiClient.get('/auth/me').then((response) => response.data);
}

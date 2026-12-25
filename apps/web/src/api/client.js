/**
 * Axios instance — the ONLY place in the codebase that constructs a
 * base HTTP client (FRONTEND_ARCHITECTURE.md §10.1). Every module's
 * api/*.js file imports this instance rather than creating its own.
 *
 * Application Foundation phase: adds the Authorization header (§10.2),
 * refresh-token rotation with concurrent-request de-duplication (§10.3),
 * and API error normalization (§10.8) that Sprint 1 explicitly deferred.
 * Idempotency-Key generation (§10.5) is still deferred — it belongs to
 * individual mutation hooks once a mutation that needs one exists
 * (booking holds, payments — none of which are built yet).
 */

import axios from 'axios';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '../translations/i18n.js';
import {
  getAccessToken,
  getSessionEpoch,
  setAccessToken,
  clearAccessToken,
} from './tokenStore.js';
import { emitSessionExpired, emitAccessDenied } from './authEvents.js';
import { withRefreshLock } from './refreshLock.js';
import { sendSessionRefresh } from './sessionRefresh.js';
import { whenSessionRestored } from './sessionRestoration.js';
import { normalizeError } from './ApiError.js';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  // Required so the browser sends/receives the httpOnly refresh-token
  // cookie apps/api's authController sets (`credentials: true` is also
  // set on the backend's CORS config specifically for this — cookies are
  // never sent cross-origin without both sides opting in).
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    // apps/api's authController only sets the refresh-token cookie for
    // requests carrying this header — see its own file header for why.
    'X-Client': 'web',
  },
});

// Locale header (API_SPECIFICATION.md §15) — read from the URL's locale
// segment, falling back to the platform default for any request issued
// before routing has resolved.
apiClient.interceptors.request.use((requestConfig) => {
  const pathLocale = window.location.pathname.split('/')[1];
  const locale = SUPPORTED_LOCALES.includes(pathLocale)
    ? pathLocale
    : DEFAULT_LOCALE;
  requestConfig.headers['Accept-Language'] = locale;

  // §10.2: attached to every request that has one — public endpoints
  // simply ignore an Authorization header they don't require.
  const accessToken = getAccessToken();
  if (accessToken) {
    requestConfig.headers.Authorization = `Bearer ${accessToken}`;
  }
  // Phase 1.3: which session sent this request. Only a request that went
  // out WITH a token, under the session that is still current, may trigger
  // a refresh — a request sent after logout (no token) or under a session
  // that has since ended is a genuine "not signed in", not an expiry.
  requestConfig.sessionEpoch = getSessionEpoch();
  requestConfig.sentWithToken = Boolean(accessToken);

  return requestConfig;
});

// §10.3: single in-flight refresh shared by every request that hits a
// 401 at the same time, so a page that fires several queries right as
// the access token expires triggers exactly one `POST /auth/refresh`,
// not one per failed request (which would race against the refresh
// token's single-use rotation).
let refreshPromise = null;

const HTTP_UNAUTHORIZED = 401;
// Both can mean that access was taken away: a company's staff are told an
// action is not allowed (403), but someone who no longer belongs to it gets
// the answer a missing record gets (404, TD-078).
const REFUSED_STATUSES = new Set([403, 404]);

// Endpoints with nothing to renew: the public ones carry no session, and
// `/auth/logout` is authorized by the refresh cookie itself (Phase 1.8) — it
// also holds the refresh lock, which a renewal would wait for. The other
// protected ones (`/auth/logout-all`, `/auth/me`) are renewed like any
// other request.
const NEVER_RENEWED_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/register/resend',
  '/auth/register/confirm',
  '/auth/refresh',
  '/auth/logout',
  '/auth/password-reset/request',
  '/auth/password-reset/confirm',
  '/auth/two-factor/verify',
  '/auth/two-factor/enrollment/start',
  '/auth/two-factor/enrollment/confirm',
]);

/** Thrown when a refresh completes after the session it served has ended. */
export class SessionEndedError extends Error {
  constructor() {
    super('The session ended while it was being refreshed.');
    this.name = 'SessionEndedError';
  }
}

function refreshAccessToken() {
  if (!refreshPromise) {
    const epoch = getSessionEpoch();
    refreshPromise = withRefreshLock(() =>
      sendSessionRefresh((config) =>
        axios.post(
          `${API_BASE_URL}/auth/refresh`,
          {},
          {
            ...config,
            withCredentials: true,
            headers: { 'X-Client': 'web' },
          },
        ),
      ),
    )
      .then((response) => {
        const token = response.data.data.access_token;
        if (!setAccessToken(token, epoch)) throw new SessionEndedError();
        return token;
      })
      .catch((error) => {
        if (error instanceof SessionEndedError || epoch !== getSessionEpoch()) {
          throw new SessionEndedError();
        }
        clearAccessToken();
        emitSessionExpired({
          rejectedByServer: error.response?.status === HTTP_UNAUTHORIZED,
        });
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function canRenewSession(originalRequest, status, code) {
  return (
    status === HTTP_UNAUTHORIZED &&
    code === 'UNAUTHENTICATED' &&
    Boolean(originalRequest) &&
    !NEVER_RENEWED_PATHS.has(originalRequest.url) &&
    !originalRequest.retried &&
    originalRequest.sentWithToken &&
    originalRequest.sessionEpoch === getSessionEpoch()
  );
}

function isCurrentSessionRefused(originalRequest, status) {
  return (
    REFUSED_STATUSES.has(status) &&
    Boolean(originalRequest?.sentWithToken) &&
    originalRequest.sessionEpoch === getSessionEpoch()
  );
}

// Sent as a visitor and refused: the answer may be different for the person
// whose session was still being restored at that moment.
function mayBeAskedTooEarly(originalRequest, status) {
  return (
    (status === HTTP_UNAUTHORIZED || REFUSED_STATUSES.has(status)) &&
    originalRequest?.sentWithToken === false &&
    !originalRequest.retried &&
    !NEVER_RENEWED_PATHS.has(originalRequest.url)
  );
}

/**
 * A request for a file (`responseType: 'blob'`) gets its error envelope as a
 * blob too. Reading it back lets an expired session be renewed, and the
 * error be described, exactly as for any other request.
 */
async function readBlobErrorBody(response) {
  if (!(response?.data instanceof Blob)) return;
  try {
    response.data = JSON.parse(await response.data.text());
  } catch {
    // Not our envelope (a proxy's own error page) — handled by status alone.
    response.data = undefined;
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    await readBlobErrorBody(error.response);
    const originalRequest = error.config;
    const status = error.response?.status;
    const code = error.response?.data?.error?.code;

    // §10.3: retried at most once — a request that fails 401 again
    // immediately after a successful refresh is a genuine auth failure,
    // never looped.
    if (canRenewSession(originalRequest, status, code)) {
      originalRequest.retried = true;
      try {
        const token = await refreshAccessToken();
        originalRequest.headers.Authorization = `Bearer ${token}`;
        return await apiClient(originalRequest);
      } catch {
        return Promise.reject(normalizeError(error));
      }
    }

    if (mayBeAskedTooEarly(originalRequest, status)) {
      await whenSessionRestored();
      if (
        getAccessToken() &&
        originalRequest.sessionEpoch === getSessionEpoch()
      ) {
        originalRequest.retried = true;
        return apiClient(originalRequest);
      }
    }

    // Phase 1.7 (TD-070): a refusal of this session's own request may mean
    // its access just shrank (a revoked membership or role) — let the
    // session re-check what it may still reach.
    if (isCurrentSessionRefused(originalRequest, status)) {
      emitAccessDenied();
    }

    return Promise.reject(normalizeError(error));
  },
);

export default apiClient;

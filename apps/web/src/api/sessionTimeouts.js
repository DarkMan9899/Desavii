/**
 * Time limits for the requests that hold the refresh lock. Without one, a
 * connection that never answers would block every other tab. The limit for
 * opening and renewing a session is generous: giving up on a refresh the
 * server did process loses its single-use token. A sign-out is shorter,
 * because the person is waiting for it and it can be retried.
 */
export const SESSION_REQUEST_TIMEOUT_MS = 20_000;
export const SIGN_OUT_TIMEOUT_MS = 10_000;

/**
 * A minimal pub-sub so `client.js`'s response interceptor (framework-
 * agnostic, outside React — FRONTEND_ARCHITECTURE.md §10's `api/`
 * contract forbids it importing React hooks/Context) can signal
 * "the session is no longer valid" without importing `AuthProvider`
 * directly, which would create a circular dependency (`AuthProvider`
 * already depends on `api/auth.js`, which depends on `client.js`).
 * `AuthProvider` is this event's only subscriber — it clears
 * `AuthContext` state and lets `RequireAuth` redirect to login.
 *
 * Phase 1.3: the event carries `{ rejectedByServer }` — true when the API
 * refused the refresh (the session is gone for every tab), false when the
 * refresh never got an answer (a network failure local to this tab).
 */

const listeners = new Set();

export function onSessionExpired(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitSessionExpired(detail = { rejectedByServer: false }) {
  listeners.forEach((listener) => listener(detail));
}

/*
 * Phase 1.7 (TD-070): access can shrink while a session stays valid — a
 * company membership revoked, a Manager assignment ended, a platform role
 * removed. `client.js` announces every 403 or 404 the API returns for a
 * request sent with this session's token (`access-denied`), and the access
 * revalidation in `AuthProvider` announces each completed re-check of the
 * user's access (`access-revalidated`) so providers holding their own
 * copy of what the user may reach (e.g. a Manager's assigned companies)
 * can refresh it too.
 */

const accessDeniedListeners = new Set();
const accessRevalidatedListeners = new Set();

export function onAccessDenied(listener) {
  accessDeniedListeners.add(listener);
  return () => accessDeniedListeners.delete(listener);
}

export function emitAccessDenied() {
  accessDeniedListeners.forEach((listener) => listener());
}

export function onAccessRevalidated(listener) {
  accessRevalidatedListeners.add(listener);
  return () => accessRevalidatedListeners.delete(listener);
}

export function emitAccessRevalidated() {
  accessRevalidatedListeners.forEach((listener) => listener());
}

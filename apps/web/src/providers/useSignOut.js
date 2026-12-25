/**
 * Sign-out orchestration for `AuthProvider` (Phase 1.3).
 *
 * The local session always ends — a user who asked to leave must never be
 * left signed in on screen. What differs is whether the server confirmed
 * it revoked the session:
 * - confirmed: `POST /auth/logout` succeeded, or the API refused the
 *   request because the session was already gone (it then also cleared the
 *   session cookies, so no `session_hint` remains);
 * - not confirmed (network failure, server error): the httpOnly refresh
 *   cookie may still be valid. The sign-out stays pending
 *   (`pendingSignOut.js`), which keeps the session from being restored and
 *   lets `usePendingSignOut` send it again, and the user is told.
 *
 * It is pending from the click, not from the failure: someone who leaves or
 * reloads the page before the answer cancels the request, and must not find
 * themselves signed in again.
 *
 * "Everywhere" is confirmed only by a successful answer: a refusal says
 * that this session is gone, not that the others are.
 *
 * Concurrent calls (a double click, a second control) share one request.
 */

import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import * as authApi from '../api/auth.js';
import { hasSessionHint, clearSessionHint } from '../api/sessionHint.js';
import {
  clearPendingSignOut,
  markSignOutPending,
} from '../api/pendingSignOut.js';
import { useToast } from '../contexts/ToastContext.jsx';

const HTTP_UNAUTHORIZED = 401;

const THIS_SESSION = {
  revoke: () => {
    markSignOutPending();
    return authApi.logout();
  },
  isAlreadyEnded: (error) =>
    error?.status === HTTP_UNAUTHORIZED && !hasSessionHint(),
  notConfirmedKey: 'auth.logout.notConfirmed',
};

const EVERY_SESSION = {
  revoke: () => authApi.logoutAll(),
  isAlreadyEnded: () => false,
  notConfirmedKey: 'auth.logout.allNotConfirmed',
};

async function revokeOnServer({ revoke, isAlreadyEnded }) {
  try {
    await revoke();
    return true;
  } catch (error) {
    return isAlreadyEnded(error);
  }
}

export default function useSignOut(endSignedOutSession) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const pendingRef = useRef(null);

  const signOut = useCallback(
    (scope, navigateAway) => {
      if (!pendingRef.current) {
        pendingRef.current = revokeOnServer(scope)
          .then((serverConfirmed) => {
            if (serverConfirmed) {
              clearPendingSignOut();
            } else {
              markSignOutPending();
              clearSessionHint();
            }
            endSignedOutSession(navigateAway);
            if (!serverConfirmed) {
              showToast(t(scope.notConfirmedKey), { variant: 'warning' });
            }
            return { serverConfirmed };
          })
          .finally(() => {
            pendingRef.current = null;
          });
      }
      return pendingRef.current;
    },
    [endSignedOutSession, showToast, t],
  );

  const logout = useCallback(
    ({ navigateAway } = {}) => signOut(THIS_SESSION, navigateAway),
    [signOut],
  );

  const logoutAll = useCallback(
    ({ navigateAway } = {}) => signOut(EVERY_SESSION, navigateAway),
    [signOut],
  );

  return { logout, logoutAll };
}

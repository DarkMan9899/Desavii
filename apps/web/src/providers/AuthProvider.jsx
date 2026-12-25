/**
 * AuthProvider — the one source of truth for the session
 * (FRONTEND_ARCHITECTURE.md §11). It only composes; each responsibility has
 * its own hook (Phase 1.8, TD-065/TD-080):
 *
 * - `useAuthSession` — who is signed in, what they may reach, and why a
 *   session ended;
 * - `useSessionRestore` — restoring a session when the app starts;
 * - `useSignIn` — password, second factor and confirmed
 *   registration;
 * - `useSignOut` / `usePendingSignOut` — ending a session, and finishing a
 *   sign-out the server could not confirm;
 * - `useCrossTabSession` — following sign-ins and sign-outs in other tabs;
 * - `useAccessRevalidation` / `usePurgeOnAccessLoss` — re-reading access
 *   while signed in and dropping data fetched under wider access.
 *
 * `refreshUser` is the same `GET /auth/me` round trip a sign-in performs,
 * for a profile change that must show at once.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';
import PropTypes from 'prop-types';
import AuthContext from '../contexts/AuthContext.jsx';
import { onSessionExpired } from '../api/authEvents.js';
import { AUTH_SIGNAL } from '../api/authChannel.js';
import { SESSION_NOTICE } from '../constants/sessionNotice.js';
import { createAccessSnapshot } from '../utils/accessSnapshot.js';
import useAuthSession from './useAuthSession.js';
import useSessionRestore from './useSessionRestore.js';
import useSignIn from './useSignIn.js';
import useSignOut from './useSignOut.js';
import usePendingSignOut from './usePendingSignOut.js';
import useCrossTabSession from './useCrossTabSession.js';
import useAccessRevalidation from './useAccessRevalidation.js';
import usePurgeOnAccessLoss from './usePurgeOnAccessLoss.js';

export default function AuthProvider({ children }) {
  const channelRef = useRef(null);
  const { session, clearSession, leaveSession, hydrateFromMe } =
    useAuthSession();
  const { isBootstrapping, setIsBootstrapping, restoreSession } =
    useSessionRestore({ clearSession, hydrateFromMe });

  useCrossTabSession({
    channelRef,
    clearSession,
    restoreSession,
    setIsBootstrapping,
  });
  usePendingSignOut();

  // client.js's response interceptor emits this when a mid-session refresh
  // definitively fails. A refusal by the server ends the session for every
  // tab; a network failure only concerns this one.
  useEffect(
    () =>
      onSessionExpired(({ rejectedByServer }) => {
        clearSession(
          rejectedByServer ? SESSION_NOTICE.ENDED : SESSION_NOTICE.UNREACHABLE,
        );
        if (rejectedByServer) channelRef.current?.post(AUTH_SIGNAL.SIGNED_OUT);
      }),
    [clearSession],
  );

  useAccessRevalidation({
    isAuthenticated: Boolean(session.user),
    revalidate: hydrateFromMe,
  });
  const accessSnapshot = useMemo(
    () =>
      createAccessSnapshot({
        userId: session.user?.id,
        roles: session.roles,
        permissions: session.permissions,
        companies: session.partnerships,
      }),
    [session],
  );
  usePurgeOnAccessLoss(accessSnapshot);

  const announceSignIn = useCallback(
    () => channelRef.current?.post(AUTH_SIGNAL.SIGNED_IN),
    [],
  );
  const {
    login,
    verifyTwoFactor,
    confirmTwoFactorEnrollment,
    confirmRegistration,
  } = useSignIn({ hydrateFromMe, announceSignIn });

  const endSignedOutSession = useCallback(
    (navigateAway) => {
      channelRef.current?.post(AUTH_SIGNAL.SIGNED_OUT);
      leaveSession(navigateAway);
    },
    [leaveSession],
  );
  const { logout, logoutAll } = useSignOut(endSignedOutSession);

  const value = useMemo(
    () => ({
      user: session.user,
      roles: session.roles,
      permissions: session.permissions,
      partnerships: session.partnerships,
      sessionNotice: session.notice,
      isAuthenticated: Boolean(session.user),
      isBootstrapping,
      login,
      verifyTwoFactor,
      confirmTwoFactorEnrollment,
      confirmRegistration,
      logout,
      logoutAll,
      refreshUser: hydrateFromMe,
    }),
    [
      session,
      isBootstrapping,
      login,
      verifyTwoFactor,
      confirmTwoFactorEnrollment,
      confirmRegistration,
      logout,
      logoutAll,
      hydrateFromMe,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

AuthProvider.propTypes = {
  children: PropTypes.node.isRequired,
};

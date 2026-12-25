/**
 * The signed-in identity of this tab: who the user is, what they may reach,
 * and — when a session ended without them asking — why (`notice`, a
 * `SESSION_NOTICE`). Split out of `AuthProvider` in Phase 1.8 (TD-065).
 *
 * Every asynchronous step reads the session epoch (`tokenStore.js`) first
 * and is discarded if the session ended meanwhile, so a late response can
 * never sign a user back in. Ending a session clears the whole React Query
 * cache, so the next account in this tab never sees the previous one's data.
 */

import { startTransition, useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as authApi from '../api/auth.js';
import * as partnersApi from '../api/partners.js';
import { getSessionEpoch, endSessionEpoch } from '../api/tokenStore.js';

const EMPTY_SESSION = {
  user: null,
  roles: [],
  permissions: [],
  partnerships: [],
  notice: null,
};

export default function useAuthSession() {
  const queryClient = useQueryClient();
  const [session, setSession] = useState(EMPTY_SESSION);

  // Forgets everything this tab holds for the current identity: the
  // token, any pending work started under it, and all cached server data
  // (`clear()` also silently cancels in-flight queries).
  const resetIdentity = useCallback(() => {
    endSessionEpoch();
    queryClient.clear();
  }, [queryClient]);

  // An explanation already waiting to be shown is kept: the tab was signed
  // out by the first event, not by one that follows it.
  const clearSession = useCallback(
    (notice = null) => {
      resetIdentity();
      setSession((previous) => ({
        ...EMPTY_SESSION,
        notice: previous.user ? notice : (previous.notice ?? notice),
      }));
    },
    [resetIdentity],
  );

  // Ends a session the user asked to leave. `navigateAway` (UserMenu sends
  // people home) runs inside the same transition as the session update:
  // React Router's navigation is a transition too, and two updates in one
  // transition share a lane, so the next page and the signed-out state
  // commit together — even while that page is still loading. Navigating first and clearing later lets the clear render on
  // its own against the protected page still on screen, whose RequireAuth
  // then strands the user on the login page with a stale `?redirect=`.
  // The token is dropped at once, so nothing is sent with it in between.
  const leaveSession = useCallback(
    (navigateAway) => {
      resetIdentity();
      startTransition(() => {
        navigateAway?.();
        setSession(EMPTY_SESSION);
      });
    },
    [resetIdentity],
  );

  // `GET /auth/me` rather than the sign-in response: only it carries roles
  // and permissions, so one code path fills the whole session. Partner
  // memberships are fetched here through `api/` because a foundational
  // provider may not depend on a feature module (FRONTEND_ARCHITECTURE.md
  // §6.3); a non-partner gets an empty list.
  const hydrateFromMe = useCallback(async () => {
    const epoch = getSessionEpoch();
    const [{ data }, { data: partnerships }] = await Promise.all([
      authApi.me(),
      partnersApi.getMyPartnerships(),
    ]);
    if (epoch !== getSessionEpoch()) return;
    setSession({
      user: data.user,
      roles: data.roles,
      permissions: data.permissions,
      partnerships,
      notice: null,
    });
  }, []);

  return { session, clearSession, leaveSession, hydrateFromMe };
}

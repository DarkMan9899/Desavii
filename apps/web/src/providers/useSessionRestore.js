/**
 * Restores the session the shared refresh cookie holds
 * (FRONTEND_ARCHITECTURE.md §11.1), once when the app starts and again when
 * another tab signs in. `isBootstrapping` tells route guards "still
 * checking" apart from "signed out", so they never flash a redirect.
 *
 * Nothing is requested without the `session_hint` cookie: a visitor who
 * never signed in has no session to restore. Nor is a session restored that
 * someone signed out of while the server could not be reached
 * (`pendingSignOut.js`), even if a late response put the hint back.
 */

import { useCallback, useEffect, useState } from 'react';
import * as authApi from '../api/auth.js';
import { setAccessToken, getSessionEpoch } from '../api/tokenStore.js';
import { hasSessionHint, clearSessionHint } from '../api/sessionHint.js';
import { isSignOutPending } from '../api/pendingSignOut.js';
import { trackSessionRestoration } from '../api/sessionRestoration.js';
import { SESSION_NOTICE } from '../constants/sessionNotice.js';

const HTTP_UNAUTHORIZED = 401;

// Module-scoped (not component state) so it survives React 18 StrictMode's
// dev-mode mount->cleanup->mount double-invocation of the bootstrap effect
// below: both invocations call this, but only the first actually issues
// `POST /auth/refresh` — the second reuses that same in-flight promise.
// Kept separate from `client.js`'s own `refreshPromise`, whose failure path
// emits `emitSessionExpired` (meant for a mid-session refresh failing).
let bootstrapRefreshPromise = null;

function getBootstrapRefresh() {
  if (!bootstrapRefreshPromise) {
    bootstrapRefreshPromise = authApi.refresh().finally(() => {
      bootstrapRefreshPromise = null;
    });
  }
  return bootstrapRefreshPromise;
}

export default function useSessionRestore({ clearSession, hydrateFromMe }) {
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  const attemptRestore = useCallback(
    async (isCancelled) => {
      if (isSignOutPending()) {
        clearSessionHint();
        return;
      }
      if (!hasSessionHint()) return;
      const epoch = getSessionEpoch();
      try {
        const { data } = await getBootstrapRefresh();
        if (isCancelled() || !setAccessToken(data.access_token, epoch)) return;
        await hydrateFromMe();
      } catch (error) {
        if (isCancelled() || epoch !== getSessionEpoch()) return;
        clearSession(
          error?.status === HTTP_UNAUTHORIZED
            ? SESSION_NOTICE.ENDED
            : SESSION_NOTICE.UNREACHABLE,
        );
      }
    },
    [hydrateFromMe, clearSession],
  );
  const restoreSession = useCallback(
    (isCancelled = () => false) =>
      trackSessionRestoration(attemptRestore(isCancelled)),
    [attemptRestore],
  );

  useEffect(() => {
    let cancelled = false;
    restoreSession(() => cancelled).finally(() => {
      if (!cancelled) setIsBootstrapping(false);
    });
    return () => {
      cancelled = true;
    };
    // Deliberately once-on-mount only — a session refresh mid-session is
    // client.js's 401-interceptor concern (§10.3), not this effect's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { isBootstrapping, setIsBootstrapping, restoreSession };
}

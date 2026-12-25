/**
 * Keeps this tab's session in step with the other tabs (Phase 1.3).
 *
 * Opens this tab's end of the auth channel (`api/authChannel.js`) and
 * exposes it through `channelRef` so `AuthProvider` can announce its own
 * sign-ins and sign-outs. When another tab announces one, this tab drops
 * its session at once; after a sign-in it adopts whichever session the
 * shared refresh cookie now belongs to. `isBootstrapping` is raised while
 * that happens so route guards wait instead of redirecting.
 */

import { useCallback, useEffect, useRef } from 'react';
import { openAuthChannel, AUTH_SIGNAL } from '../api/authChannel.js';
import { SESSION_NOTICE } from '../constants/sessionNotice.js';

export default function useCrossTabSession({
  channelRef,
  clearSession,
  restoreSession,
  setIsBootstrapping,
}) {
  const restoreRunRef = useRef(0);

  const handleRemoteSignal = useCallback(
    (signal) => {
      if (signal !== AUTH_SIGNAL.SIGNED_IN) {
        clearSession(SESSION_NOTICE.ENDED_IN_OTHER_TAB);
        return;
      }
      clearSession();
      restoreRunRef.current += 1;
      const run = restoreRunRef.current;
      setIsBootstrapping(true);
      restoreSession().finally(() => {
        if (run === restoreRunRef.current) setIsBootstrapping(false);
      });
    },
    [clearSession, restoreSession, setIsBootstrapping],
  );

  useEffect(() => {
    const channel = openAuthChannel(handleRemoteSignal);
    channelRef.current = channel;
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [channelRef, handleRemoteSignal]);
}

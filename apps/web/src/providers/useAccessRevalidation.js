/**
 * Phase 1.7 (TD-070) — re-checks what a signed-in user may still reach.
 *
 * The API enforces every revocation on the next request (memberships,
 * Manager assignments and platform roles are all resolved live), but this
 * tab only learns about it when it asks. This hook re-reads the user's
 * access when the API refuses one of this session's requests (403, 404), when
 * the user comes back to the tab (focus, visible again), reconnects
 * (online) or moves to another page. The timing rules — a refusal is never
 * dropped, routine triggers are throttled — live in
 * `accessRevalidationScheduler.js`. Each finished re-check is announced
 * (`emitAccessRevalidated`) for providers that hold their own access data.
 *
 * Detection is therefore prompt but not instantaneous: a tab left open and
 * untouched keeps showing what it already rendered until one of these
 * triggers happens — the server never serves it anything new meanwhile.
 */

import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { onAccessDenied, emitAccessRevalidated } from '../api/authEvents.js';
import { createAccessRevalidationScheduler } from './accessRevalidationScheduler.js';

export const ROUTINE_MIN_INTERVAL_MS = 15_000;
export const ACCESS_DENIED_MIN_INTERVAL_MS = 2_000;

const WINDOW_TRIGGERS = ['focus', 'online'];

/**
 * @param {object} options
 * @param {boolean} options.isAuthenticated
 * @param {() => Promise<void>} options.revalidate - re-reads the session's
 *   access (`AuthProvider#hydrateFromMe`).
 */
export default function useAccessRevalidation({ isAuthenticated, revalidate }) {
  const { pathname } = useLocation();
  const isAuthenticatedRef = useRef(isAuthenticated);
  const revalidateRef = useRef(revalidate);
  const schedulerRef = useRef(null);
  const previousPathnameRef = useRef(pathname);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
    revalidateRef.current = revalidate;
  }, [isAuthenticated, revalidate]);

  useEffect(() => {
    const scheduler = createAccessRevalidationScheduler({
      isActive: () => isAuthenticatedRef.current,
      revalidate: () => revalidateRef.current(),
      onRevalidated: emitAccessRevalidated,
      routineMinIntervalMs: ROUTINE_MIN_INTERVAL_MS,
      deniedMinIntervalMs: ACCESS_DENIED_MIN_INTERVAL_MS,
    });
    schedulerRef.current = scheduler;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') scheduler.onRoutineTrigger();
    };
    WINDOW_TRIGGERS.forEach((type) =>
      window.addEventListener(type, scheduler.onRoutineTrigger),
    );
    document.addEventListener('visibilitychange', onVisibilityChange);
    const stopListeningForDenials = onAccessDenied(scheduler.onDenied);
    return () => {
      WINDOW_TRIGGERS.forEach((type) =>
        window.removeEventListener(type, scheduler.onRoutineTrigger),
      );
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopListeningForDenials();
      scheduler.dispose();
      schedulerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (previousPathnameRef.current === pathname) return;
    previousPathnameRef.current = pathname;
    schedulerRef.current?.onRoutineTrigger();
  }, [pathname]);
}

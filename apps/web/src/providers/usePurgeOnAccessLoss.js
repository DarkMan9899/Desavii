/**
 * Phase 1.7 (TD-070) — drops cached server data once the signed-in user's
 * access shrinks (see `utils/accessSnapshot.js`).
 *
 * Query keys are not all scoped by company, so data fetched for a company
 * the user just lost cannot be singled out reliably; every cached query is
 * therefore cancelled (a late response can no longer land) and reset to its
 * empty state, which also refetches whatever is still on screen under the
 * user's CURRENT access. The session itself is kept — only access changed.
 *
 * @param {ReturnType<import('../utils/accessSnapshot.js').createAccessSnapshot>|undefined} snapshot
 *   the current access, or `undefined` while it is still loading (ignored,
 *   so a refetch in progress never reads as "everything was taken away").
 */

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { hasLostAccess } from '../utils/accessSnapshot.js';

export default function usePurgeOnAccessLoss(snapshot) {
  const queryClient = useQueryClient();
  const lastKnownRef = useRef(snapshot);

  useEffect(() => {
    if (snapshot === undefined) return;
    const previous = lastKnownRef.current;
    lastKnownRef.current = snapshot;
    if (!hasLostAccess(previous, snapshot)) return;
    queryClient
      .cancelQueries(undefined, { silent: true })
      .then(() => queryClient.resetQueries());
  }, [snapshot, queryClient]);
}

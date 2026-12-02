/**
 * Phase A1 — after a readiness "Fix" link changes the wizard step, move
 * focus to the field that fixes the issue. The step mounts first and some
 * of its fields arrive later (category metadata, units, the map), so the
 * target is looked for on each animation frame for a bounded time; when
 * it never appears, the step heading is focused instead. `onDone` runs
 * once either way, so the caller can clear the request.
 */

import { useEffect } from 'react';
import {
  findReadinessTarget,
  focusReadinessTarget,
} from '../utils/publishReadiness.js';

/** About one second at 60 fps — long enough for metadata-driven fields. */
export const READINESS_FOCUS_MAX_FRAMES = 60;

export function useReadinessFocus({ rootRef, field, stepId, onDone }) {
  useEffect(() => {
    if (!field) return undefined;
    let frame = 0;
    let handle = 0;

    function attempt() {
      const root = rootRef.current;
      const isReady = Boolean(findReadinessTarget(root, field));
      if (isReady || frame >= READINESS_FOCUS_MAX_FRAMES) {
        focusReadinessTarget(root, field);
        onDone();
        return;
      }
      frame += 1;
      handle = window.requestAnimationFrame(attempt);
    }

    handle = window.requestAnimationFrame(attempt);
    return () => window.cancelAnimationFrame(handle);
    // `onDone` is a fresh closure each render; the request is identified
    // by the field and the step it targets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field, stepId]);
}

export default useReadinessFocus;

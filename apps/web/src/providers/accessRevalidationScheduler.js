/**
 * Phase 1.7 (TD-070) — decides WHEN the signed-in user's access is re-read
 * (`useAccessRevalidation.js` wires it to browser and API events). Plain
 * JavaScript, no React, so every timing rule is testable on its own:
 * - a refusal (403, 404) is never dropped: one that arrives while a re-check is
 *   running (which may have started before the revocation) queues one more
 *   re-check after it; one that arrives within `deniedMinIntervalMs` of the
 *   last re-check runs as soon as that interval ends — so a page whose
 *   queries all fail together still causes a single re-check;
 * - a routine trigger (focus, visible, online, navigation) is best effort:
 *   at most one re-check per `routineMinIntervalMs`, skipped while one runs.
 */

/**
 * @param {object} options
 * @param {() => boolean} options.isActive - false while signed out.
 * @param {() => Promise<void>} options.revalidate
 * @param {() => void} options.onRevalidated - after every re-check, even a failed one.
 * @param {number} options.routineMinIntervalMs
 * @param {number} options.deniedMinIntervalMs
 * @param {() => number} [options.now]
 */
export function createAccessRevalidationScheduler({
  isActive,
  revalidate,
  onRevalidated,
  routineMinIntervalMs,
  deniedMinIntervalMs,
  now = () => Date.now(),
}) {
  let running = false;
  let lastStartedAt = Number.NEGATIVE_INFINITY;
  let deniedWhileRunning = false;
  let deniedTimer = null;

  const scheduler = {
    onDenied() {
      if (!isActive() || deniedTimer) return;
      if (running) {
        deniedWhileRunning = true;
        return;
      }
      const waitMs = lastStartedAt + deniedMinIntervalMs - now();
      if (waitMs > 0) {
        deniedTimer = setTimeout(() => {
          deniedTimer = null;
          scheduler.onDenied();
        }, waitMs);
        return;
      }
      scheduler.start();
    },

    onRoutineTrigger() {
      if (!isActive() || running) return;
      if (now() - lastStartedAt < routineMinIntervalMs) return;
      scheduler.start();
    },

    start() {
      running = true;
      lastStartedAt = now();
      revalidate()
        // A failed re-check changes nothing here: an ended session is
        // already handled by `client.js` (refresh, then session-expired).
        .catch(() => undefined)
        .finally(() => {
          running = false;
          onRevalidated();
          if (deniedWhileRunning) {
            deniedWhileRunning = false;
            scheduler.onDenied();
          }
        });
    },

    dispose() {
      clearTimeout(deniedTimer);
      deniedTimer = null;
      deniedWhileRunning = false;
    },
  };

  const { onDenied, onRoutineTrigger, dispose } = scheduler;
  return { onDenied, onRoutineTrigger, dispose };
}

export default createAccessRevalidationScheduler;

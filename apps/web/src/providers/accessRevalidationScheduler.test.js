/**
 * Phase 1.7 (TD-070) — the timing rules of an access re-check: a refusal is
 * never dropped, overlapping refusals share one re-check, routine triggers
 * are throttled.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { createAccessRevalidationScheduler } from './accessRevalidationScheduler.js';

const ROUTINE_MS = 15_000;
const DENIED_MS = 2_000;

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup({ active = true } = {}) {
  const runs = [];
  const revalidate = vi.fn(() => {
    const run = deferred();
    runs.push(run);
    return run.promise;
  });
  const onRevalidated = vi.fn();
  const scheduler = createAccessRevalidationScheduler({
    isActive: () => active,
    revalidate,
    onRevalidated,
    routineMinIntervalMs: ROUTINE_MS,
    deniedMinIntervalMs: DENIED_MS,
  });
  const finishLatest = async () => {
    runs.at(-1).resolve();
    await vi.advanceTimersByTimeAsync(0);
  };
  return { scheduler, revalidate, onRevalidated, runs, finishLatest };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-19T12:00:00Z'));
});

afterEach(() => vi.useRealTimers());

describe('createAccessRevalidationScheduler (apps/web/src/providers)', () => {
  test('a refusal re-checks at once and announces the result', async () => {
    const { scheduler, revalidate, onRevalidated, finishLatest } = setup();
    scheduler.onDenied();
    expect(revalidate).toHaveBeenCalledTimes(1);
    await finishLatest();
    expect(onRevalidated).toHaveBeenCalledTimes(1);
  });

  test('refusals during a running re-check queue exactly one more after it', async () => {
    const { scheduler, revalidate, finishLatest } = setup();
    scheduler.onDenied();
    scheduler.onDenied();
    scheduler.onDenied();
    expect(revalidate).toHaveBeenCalledTimes(1);

    await finishLatest();
    // The running check may predate the revocation, so one more follows —
    // as soon as the minimum interval since it started has passed.
    expect(revalidate).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(DENIED_MS);
    expect(revalidate).toHaveBeenCalledTimes(2);
    await finishLatest();
    await vi.advanceTimersByTimeAsync(DENIED_MS * 5);
    expect(revalidate).toHaveBeenCalledTimes(2);
  });

  test('a refusal just after a routine re-check is deferred, never dropped', async () => {
    const { scheduler, revalidate, finishLatest } = setup();
    scheduler.onRoutineTrigger();
    await finishLatest();
    vi.advanceTimersByTime(500);
    scheduler.onDenied();
    scheduler.onDenied();
    expect(revalidate).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(DENIED_MS - 500);
    expect(revalidate).toHaveBeenCalledTimes(2);
  });

  test('routine triggers re-check at most once per interval and never overlap', async () => {
    const { scheduler, revalidate, finishLatest } = setup();
    scheduler.onRoutineTrigger();
    scheduler.onRoutineTrigger();
    expect(revalidate).toHaveBeenCalledTimes(1);
    await finishLatest();
    vi.advanceTimersByTime(ROUTINE_MS - 1);
    scheduler.onRoutineTrigger();
    expect(revalidate).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    scheduler.onRoutineTrigger();
    expect(revalidate).toHaveBeenCalledTimes(2);
  });

  test('a failed re-check is still announced and does not block the next one', async () => {
    const { scheduler, revalidate, onRevalidated, runs } = setup();
    scheduler.onDenied();
    runs[0].reject(new Error('offline'));
    await vi.advanceTimersByTimeAsync(DENIED_MS);
    expect(onRevalidated).toHaveBeenCalledTimes(1);
    scheduler.onDenied();
    expect(revalidate).toHaveBeenCalledTimes(2);
  });

  test('nothing is re-checked while signed out', () => {
    const { scheduler, revalidate } = setup({ active: false });
    scheduler.onDenied();
    scheduler.onRoutineTrigger();
    expect(revalidate).not.toHaveBeenCalled();
  });

  test('dispose cancels a deferred re-check', async () => {
    const { scheduler, revalidate, finishLatest } = setup();
    scheduler.onDenied();
    await finishLatest();
    scheduler.onDenied();
    scheduler.dispose();
    await vi.advanceTimersByTimeAsync(DENIED_MS * 2);
    expect(revalidate).toHaveBeenCalledTimes(1);
  });
});

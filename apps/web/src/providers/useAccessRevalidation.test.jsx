/**
 * Phase 1.7 (TD-070) — which events re-check the signed-in user's access:
 * a refused request, focus / tab visible / reconnect, and navigation. The
 * timing rules themselves are covered by `accessRevalidationScheduler.test.js`.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import PropTypes from 'prop-types';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import useAccessRevalidation, {
  ROUTINE_MIN_INTERVAL_MS,
  ACCESS_DENIED_MIN_INTERVAL_MS,
} from './useAccessRevalidation.js';
import { emitAccessDenied, onAccessRevalidated } from '../api/authEvents.js';

function Router({ children }) {
  return (
    <MemoryRouter initialEntries={['/en/partner']}>{children}</MemoryRouter>
  );
}
Router.propTypes = { children: PropTypes.node.isRequired };

function setup({ isAuthenticated = true } = {}) {
  const check = vi.fn().mockResolvedValue(undefined);
  const view = renderHook(
    (props) => {
      useAccessRevalidation(props);
      return useNavigate();
    },
    { initialProps: { isAuthenticated, revalidate: check }, wrapper: Router },
  );
  return { check, view };
}

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

let revalidatedCount;
let stopListening;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-19T12:00:00Z'));
  revalidatedCount = 0;
  stopListening = onAccessRevalidated(() => {
    revalidatedCount += 1;
  });
});

afterEach(() => {
  stopListening();
  vi.useRealTimers();
});

describe('useAccessRevalidation (apps/web/src/providers)', () => {
  test('a refused request re-checks access and announces the result', async () => {
    const { check } = setup();
    act(() => emitAccessDenied());
    await flush();
    expect(check).toHaveBeenCalledTimes(1);
    expect(revalidatedCount).toBe(1);
  });

  test('a refusal right after the sign-in navigation re-check still re-checks', async () => {
    const { check, view } = setup();
    act(() => view.result.current('/en/partner/bookings'));
    await flush();
    expect(check).toHaveBeenCalledTimes(1);

    act(() => emitAccessDenied());
    await flush();
    expect(check).toHaveBeenCalledTimes(1);
    await flush(ACCESS_DENIED_MIN_INTERVAL_MS);
    expect(check).toHaveBeenCalledTimes(2);
  });

  test('focus, reconnect and a visible tab re-check access at most once per interval', async () => {
    const { check } = setup();
    act(() => window.dispatchEvent(new Event('focus')));
    await flush();
    act(() => window.dispatchEvent(new Event('online')));
    await flush();
    expect(check).toHaveBeenCalledTimes(1);

    await flush(ROUTINE_MIN_INTERVAL_MS);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    await flush();
    expect(check).toHaveBeenCalledTimes(2);
  });

  test('moving to another page re-checks access; rendering the first page does not', async () => {
    const { check, view } = setup();
    await flush();
    expect(check).not.toHaveBeenCalled();
    act(() => view.result.current('/en/partner/bookings'));
    await flush();
    expect(check).toHaveBeenCalledTimes(1);
  });

  test('a signed-out visitor is never re-checked', async () => {
    const { check } = setup({ isAuthenticated: false });
    act(() => {
      emitAccessDenied();
      window.dispatchEvent(new Event('focus'));
    });
    await flush(ACCESS_DENIED_MIN_INTERVAL_MS);
    expect(check).not.toHaveBeenCalled();
  });

  test('stops listening once unmounted', async () => {
    const { check, view } = setup();
    view.unmount();
    act(() => {
      emitAccessDenied();
      window.dispatchEvent(new Event('focus'));
    });
    await flush(ACCESS_DENIED_MIN_INTERVAL_MS);
    expect(check).not.toHaveBeenCalled();
  });
});

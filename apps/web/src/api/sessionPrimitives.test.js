/**
 * Phase 1.3 — the small session primitives: the token store's session
 * epoch, the cross-tab refresh lock, the auth channel and the session hint.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  setAccessToken,
  getAccessToken,
  getSessionEpoch,
  endSessionEpoch,
} from './tokenStore.js';
import { withRefreshLock } from './refreshLock.js';
import { openAuthChannel, AUTH_SIGNAL } from './authChannel.js';
import { hasSessionHint, clearSessionHint } from './sessionHint.js';

afterEach(() => {
  vi.unstubAllGlobals();
  endSessionEpoch();
});

describe('tokenStore session epoch', () => {
  test('a token requested under an ended session is not stored', () => {
    const epoch = getSessionEpoch();
    endSessionEpoch();

    expect(setAccessToken('late', epoch)).toBe(false);
    expect(getAccessToken()).toBeNull();
  });

  test('a token requested under the current session is stored', () => {
    const epoch = getSessionEpoch();

    expect(setAccessToken('current', epoch)).toBe(true);
    expect(getAccessToken()).toBe('current');
  });

  test('ending a session drops the token and moves the epoch forward', () => {
    setAccessToken('current');
    const before = getSessionEpoch();

    endSessionEpoch();

    expect(getAccessToken()).toBeNull();
    expect(getSessionEpoch()).toBe(before + 1);
  });
});

describe('withRefreshLock', () => {
  test('runs the task under the named Web Lock and returns its result', async () => {
    const request = vi.fn((name, task) => task());
    vi.stubGlobal('navigator', { ...globalThis.navigator, locks: { request } });

    await expect(withRefreshLock(async () => 'done')).resolves.toBe('done');
    expect(request).toHaveBeenCalledWith(
      'desavii-auth-refresh',
      expect.any(Function),
    );
  });

  // TD-063: browsers without Web Locks take a lease in localStorage.
  describe('where Web Locks are unavailable', () => {
    beforeEach(() => {
      window.localStorage.clear();
      vi.stubGlobal('navigator', { ...globalThis.navigator, locks: undefined });
    });

    test('never runs two tasks at the same time, and runs every one', async () => {
      const running = [];
      let mostAtOnce = 0;
      const task = (name) => async () => {
        running.push(name);
        mostAtOnce = Math.max(mostAtOnce, running.length);
        await new Promise((resolve) => {
          setTimeout(resolve, 20);
        });
        running.splice(running.indexOf(name), 1);
        return name;
      };

      const results = await Promise.all(
        ['a', 'b', 'c'].map((name) => withRefreshLock(task(name))),
      );

      expect(results).toEqual(['a', 'b', 'c']);
      expect(mostAtOnce).toBe(1);
      expect(window.localStorage).toHaveLength(0);
    });

    test('a failed task releases the lease', async () => {
      await expect(
        withRefreshLock(async () => {
          throw new Error('refused');
        }),
      ).rejects.toThrow('refused');
      await expect(withRefreshLock(async () => 'next')).resolves.toBe('next');
    });

    test('a lease left behind by a closed tab stops counting once it expires', async () => {
      window.localStorage.setItem(
        'desavii:authRefreshLease',
        JSON.stringify({ owner: 'closed-tab', expiresAt: Date.now() - 1 }),
      );
      await expect(withRefreshLock(async () => 'done')).resolves.toBe('done');
    });

    test('runs the task directly when storage is unavailable too', async () => {
      vi.stubGlobal('localStorage', undefined);
      await expect(withRefreshLock(async () => 'done')).resolves.toBe('done');
    });
  });
});

describe('openAuthChannel', () => {
  test('delivers known signals from another tab, ignores anything else, and never echoes its own', async () => {
    const thisTab = vi.fn();
    const otherTab = vi.fn();
    const first = openAuthChannel(thisTab);
    const second = openAuthChannel(otherTab);

    first.post(AUTH_SIGNAL.SIGNED_OUT);
    const raw = new BroadcastChannel('desavii-auth');
    raw.postMessage({ type: 'something-else', token: 'never' });
    raw.close();

    await vi.waitFor(() =>
      expect(otherTab).toHaveBeenCalledWith(AUTH_SIGNAL.SIGNED_OUT),
    );
    expect(otherTab).toHaveBeenCalledTimes(1);
    expect(thisTab).not.toHaveBeenCalled();
    first.close();
    second.close();
  });

  test('is a no-op where BroadcastChannel is unavailable', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const channel = openAuthChannel(vi.fn());

    expect(() => channel.post(AUTH_SIGNAL.SIGNED_IN)).not.toThrow();
    expect(() => channel.close()).not.toThrow();
  });
});

describe('session hint', () => {
  test('clearSessionHint removes the marker a page load restores the session from', () => {
    document.cookie = 'session_hint=1; path=/';
    expect(hasSessionHint()).toBe(true);

    clearSessionHint();

    expect(hasSessionHint()).toBe(false);
  });
});

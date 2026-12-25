/**
 * Phase 1.8 — the calls that open and end a session: they take turns under
 * the refresh lock, and a sign-out the server never confirmed is sent again
 * exactly as long as it still applies (TD-062, TD-066).
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { AxiosError } from 'axios';
import apiClient from './client.js';
import * as authApi from './auth.js';
import { isSignOutPending, markSignOutPending } from './pendingSignOut.js';

// The renewal's own transport is covered by sessionRefresh.test.js; here it
// must use the adapter each test installs.
vi.mock('./sessionRefresh.js', () => ({
  sendSessionRefresh: (send) => send({}),
}));

const originalAdapter = apiClient.defaults.adapter;
let requests;
let answers;

function answer(path, status, data) {
  answers[path] = { status, data };
}

function createQueueingLocks() {
  let tail = Promise.resolve();
  return {
    request: (_name, task) => {
      const run = tail.then(task);
      tail = run.catch(() => {});
      return run;
    },
  };
}

beforeEach(() => {
  window.localStorage.clear();
  requests = [];
  answers = {};
  vi.stubGlobal('navigator', {
    ...globalThis.navigator,
    locks: createQueueingLocks(),
  });
  apiClient.defaults.adapter = async (config) => {
    requests.push(config.url);
    const { status, data } = answers[config.url] ?? {};
    if (!status) throw new AxiosError('offline', 'ERR_NETWORK', config);
    const response = { status, data, headers: {}, config };
    if (status >= 400) {
      throw new AxiosError('refused', undefined, config, {}, response);
    }
    return response;
  };
});

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
  vi.unstubAllGlobals();
});

describe('retryPendingLogout', () => {
  test('sends nothing when no sign-out is pending', async () => {
    await expect(authApi.retryPendingLogout()).resolves.toBe(false);
    expect(requests).toEqual([]);
  });

  test('a confirmed retry settles the sign-out', async () => {
    markSignOutPending();
    answer('/auth/logout', 200, { data: { revoked: true } });

    await expect(authApi.retryPendingLogout()).resolves.toBe(true);
    expect(isSignOutPending()).toBe(false);
  });

  test('a refusal settles it without claiming the server confirmed it', async () => {
    markSignOutPending();
    answer('/auth/logout', 401, { error: { code: 'UNAUTHENTICATED' } });

    await expect(authApi.retryPendingLogout()).resolves.toBe(false);
    expect(isSignOutPending()).toBe(false);
  });

  test.each([
    ['the server is unreachable', undefined],
    ['the server fails', 503],
  ])('stays pending while %s', async (_name, status) => {
    markSignOutPending();
    if (status) answer('/auth/logout', status, {});

    await expect(authApi.retryPendingLogout()).rejects.toBeTruthy();
    expect(isSignOutPending()).toBe(true);
  });

  test('a sign-in that got its turn first is never signed out by the retry', async () => {
    markSignOutPending();
    answer('/auth/login', 200, { data: { access_token: 'new-session' } });
    answer('/auth/logout', 200, { data: { revoked: true } });

    const signIn = authApi.login({ email: 'a@b.com', password: 'x' });
    const retry = authApi.retryPendingLogout();

    await signIn;
    await expect(retry).resolves.toBe(false);
    expect(requests).toEqual(['/auth/login']);
  });

  test('a sign-in that still needs a second factor leaves the sign-out pending', async () => {
    markSignOutPending();
    answer('/auth/login', 200, {
      data: { next_step: 'TWO_FACTOR_VERIFICATION', challenge_token: 'c' },
    });

    await authApi.login({ email: 'a@b.com', password: 'x' });

    expect(isSignOutPending()).toBe(true);
  });
});

test('a sign-out waits for a refresh already on its way (TD-066)', async () => {
  const order = [];
  let finishRefresh;
  apiClient.defaults.adapter = (config) => {
    order.push(`sent ${config.url}`);
    const response = { status: 200, data: { data: {} }, headers: {}, config };
    if (config.url !== '/auth/refresh') return Promise.resolve(response);
    return new Promise((resolve) => {
      finishRefresh = () => {
        order.push('refresh answered');
        resolve(response);
      };
    });
  };

  const refresh = authApi.refresh();
  const signOut = authApi.logout();
  await vi.waitFor(() => expect(finishRefresh).toBeTypeOf('function'));
  finishRefresh();
  await Promise.all([refresh, signOut]);

  expect(order).toEqual([
    'sent /auth/refresh',
    'refresh answered',
    'sent /auth/logout',
  ]);
});

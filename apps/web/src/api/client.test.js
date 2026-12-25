/**
 * Phase 1.3 — `client.js`'s 401 handling: one refresh for many expired
 * requests, never a refresh for a request sent without a session, never a
 * token restored by a refresh that outlived its session, and no renewal for
 * the requests that open or end a session.
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import axios, { AxiosError } from 'axios';
import apiClient from './client.js';
import {
  setAccessToken,
  getAccessToken,
  endSessionEpoch,
} from './tokenStore.js';
import { onSessionExpired, onAccessDenied } from './authEvents.js';
import { trackSessionRestoration } from './sessionRestoration.js';

// The renewal's own transport is covered by sessionRefresh.test.js; here it
// must use the adapter each test installs.
vi.mock('./sessionRefresh.js', () => ({
  sendSessionRefresh: (send) => send({}),
}));

const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const FORBIDDEN = { error: { code: 'FORBIDDEN' } };
const HTTP_NOT_FOUND = 404;
const NOT_FOUND = { error: { code: 'NOT_FOUND' } };
const EXPIRED = { error: { code: 'UNAUTHENTICATED' } };

function respond(config, status, data) {
  const response = { data, status, statusText: '', headers: {}, config };
  if (status < 400) return Promise.resolve(response);
  return Promise.reject(
    new AxiosError('failed', 'ERR_BAD_RESPONSE', config, {}, response),
  );
}

function refreshOk(token) {
  return { data: { access_token: token } };
}

let apiAdapter;
let refreshAdapter;
let expiredEvents;
let stopListening;
const originalApiAdapter = apiClient.defaults.adapter;
const originalRootAdapter = axios.defaults.adapter;

beforeEach(() => {
  endSessionEpoch();
  apiAdapter = vi.fn();
  refreshAdapter = vi.fn();
  apiClient.defaults.adapter = apiAdapter;
  axios.defaults.adapter = refreshAdapter;
  expiredEvents = [];
  stopListening = onSessionExpired((detail) => expiredEvents.push(detail));
});

afterEach(() => {
  stopListening();
  apiClient.defaults.adapter = originalApiAdapter;
  axios.defaults.adapter = originalRootAdapter;
  vi.unstubAllGlobals();
});

describe('api client session renewal (apps/web/src/api)', () => {
  test('several requests that expire together share one refresh and are retried with the new token', async () => {
    setAccessToken('expired');
    apiAdapter.mockImplementation((config) =>
      config.headers.Authorization === 'Bearer fresh'
        ? respond(config, HTTP_OK, { ok: config.url })
        : respond(config, HTTP_UNAUTHORIZED, EXPIRED),
    );
    refreshAdapter.mockImplementation((config) =>
      respond(config, HTTP_OK, refreshOk('fresh')),
    );

    const results = await Promise.all([
      apiClient.get('/bookings'),
      apiClient.get('/favorites'),
      apiClient.get('/notifications'),
    ]);

    expect(refreshAdapter).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r.data.ok)).toEqual([
      '/bookings',
      '/favorites',
      '/notifications',
    ]);
    expect(getAccessToken()).toBe('fresh');
  });

  test('a refresh that completes after the session ended is discarded and nothing is retried', async () => {
    setAccessToken('expired');
    let finishRefresh;
    refreshAdapter.mockImplementation(
      (config) =>
        new Promise((resolve) => {
          finishRefresh = () =>
            resolve(respond(config, HTTP_OK, refreshOk('late')));
        }),
    );
    apiAdapter.mockImplementation((config) =>
      respond(config, HTTP_UNAUTHORIZED, EXPIRED),
    );

    const pending = apiClient.get('/notifications');
    await vi.waitFor(() => expect(refreshAdapter).toHaveBeenCalled());
    endSessionEpoch();
    finishRefresh();

    await expect(pending).rejects.toMatchObject({ status: HTTP_UNAUTHORIZED });
    expect(getAccessToken()).toBeNull();
    expect(apiAdapter).toHaveBeenCalledTimes(1);
    expect(expiredEvents).toEqual([]);
  });

  test('a request sent without a session never triggers a refresh', async () => {
    apiAdapter.mockImplementation((config) =>
      respond(config, HTTP_UNAUTHORIZED, EXPIRED),
    );

    await expect(apiClient.get('/bookings')).rejects.toMatchObject({
      status: HTTP_UNAUTHORIZED,
    });
    expect(refreshAdapter).not.toHaveBeenCalled();
  });

  // Phase 1.8: the refresh cookie authorizes a sign-out by itself. Renewing
  // the access token first would also wait for the lock the sign-out holds.
  test('a refused logout is reported as it is, never renewed', async () => {
    setAccessToken('expired');
    apiAdapter.mockImplementation((config) =>
      respond(config, HTTP_UNAUTHORIZED, EXPIRED),
    );

    await expect(apiClient.post('/auth/logout')).rejects.toMatchObject({
      status: HTTP_UNAUTHORIZED,
    });
    expect(refreshAdapter).not.toHaveBeenCalled();
  });

  test('signing out everywhere needs a valid token, so an expired one is renewed first', async () => {
    setAccessToken('expired');
    const sentWith = [];
    apiAdapter.mockImplementation((config) => {
      sentWith.push(config.headers.Authorization);
      return config.headers.Authorization === 'Bearer fresh'
        ? respond(config, HTTP_OK, { revoked_count: 2 })
        : respond(config, HTTP_UNAUTHORIZED, EXPIRED);
    });
    refreshAdapter.mockImplementation((config) =>
      respond(config, HTTP_OK, refreshOk('fresh')),
    );

    const response = await apiClient.post('/auth/logout-all');

    expect(response.data).toEqual({ revoked_count: 2 });
    expect(sentWith).toEqual(['Bearer expired', 'Bearer fresh']);
  });

  test.each([
    '/auth/login',
    '/auth/register',
    '/auth/password-reset/confirm',
    '/auth/two-factor/verify',
    '/auth/two-factor/enrollment/start',
    '/auth/two-factor/enrollment/confirm',
  ])('the public endpoint %s never triggers a refresh', async (url) => {
    setAccessToken('expired');
    apiAdapter.mockImplementation((config) =>
      respond(config, HTTP_UNAUTHORIZED, EXPIRED),
    );

    await expect(apiClient.post(url, {})).rejects.toBeTruthy();
    expect(refreshAdapter).not.toHaveBeenCalled();
  });

  test('a refresh refused by the server reports a server rejection; a network failure does not', async () => {
    apiAdapter.mockImplementation((config) =>
      respond(config, HTTP_UNAUTHORIZED, EXPIRED),
    );

    setAccessToken('expired');
    refreshAdapter.mockImplementationOnce((config) =>
      respond(config, HTTP_UNAUTHORIZED, {
        error: { code: 'INVALID_REFRESH_TOKEN' },
      }),
    );
    await expect(apiClient.get('/bookings')).rejects.toBeTruthy();

    setAccessToken('expired');
    refreshAdapter.mockImplementationOnce(() =>
      Promise.reject(new AxiosError('offline', 'ERR_NETWORK')),
    );
    await expect(apiClient.get('/bookings')).rejects.toBeTruthy();

    expect(expiredEvents).toEqual([
      { rejectedByServer: true },
      { rejectedByServer: false },
    ]);
    expect(getAccessToken()).toBeNull();
  });

  test('the refresh is taken under the cross-tab refresh lock when the browser offers one', async () => {
    const request = vi.fn((name, task) => task());
    vi.stubGlobal('navigator', { ...globalThis.navigator, locks: { request } });
    setAccessToken('expired');
    apiAdapter.mockImplementation((config) =>
      config.headers.Authorization === 'Bearer fresh'
        ? respond(config, HTTP_OK, {})
        : respond(config, HTTP_UNAUTHORIZED, EXPIRED),
    );
    refreshAdapter.mockImplementation((config) =>
      respond(config, HTTP_OK, refreshOk('fresh')),
    );

    await apiClient.get('/bookings');

    expect(request).toHaveBeenCalledWith(
      'desavii-auth-refresh',
      expect.any(Function),
    );
  });
});

// Phase 1.7 (TD-070): a refusal may mean the session's access just shrank.
describe('api client access refusals (apps/web/src/api)', () => {
  let deniedCount;
  let stopDenied;

  beforeEach(() => {
    deniedCount = 0;
    stopDenied = onAccessDenied(() => {
      deniedCount += 1;
    });
    apiAdapter.mockImplementation((config) =>
      respond(config, HTTP_FORBIDDEN, FORBIDDEN),
    );
  });

  afterEach(() => stopDenied());

  test("a 403 for this session's request is announced and still rejected", async () => {
    setAccessToken('current');
    await expect(apiClient.get('/partners/15/staff')).rejects.toMatchObject({
      status: HTTP_FORBIDDEN,
    });
    expect(deniedCount).toBe(1);
    expect(refreshAdapter).not.toHaveBeenCalled();
  });

  test("a 404 for this session's request is announced too: a removed member's company looks missing", async () => {
    apiAdapter.mockImplementation((config) =>
      respond(config, HTTP_NOT_FOUND, NOT_FOUND),
    );
    setAccessToken('current');
    await expect(apiClient.get('/partners/15/staff')).rejects.toMatchObject({
      status: HTTP_NOT_FOUND,
    });
    expect(deniedCount).toBe(1);
  });

  test('a 403 for a request sent without a session is not announced', async () => {
    await expect(apiClient.get('/partners/15/staff')).rejects.toBeTruthy();
    expect(deniedCount).toBe(0);
  });

  test('a 403 that arrives after its session ended is not announced', async () => {
    setAccessToken('current');
    let answer;
    apiAdapter.mockImplementation(
      (config) =>
        new Promise((resolve, reject) => {
          answer = () =>
            respond(config, HTTP_FORBIDDEN, FORBIDDEN).catch(reject);
        }),
    );
    const request = apiClient.get('/partners/15/staff');
    await vi.waitFor(() => expect(answer).toBeTypeOf('function'));
    endSessionEpoch();
    answer();
    await expect(request).rejects.toBeTruthy();
    expect(deniedCount).toBe(0);
  });

  // Phase 1.7 (TD-077): a file request gets its error body as a blob. jsdom
  // does not implement `Blob.text()`, which every supported browser has.
  function errorBlob(body) {
    return Object.assign(new Blob([body]), { text: async () => body });
  }

  test('a file request that meets an expired session renews it and is retried as a file', async () => {
    const file = new Blob(['bytes']);
    setAccessToken('expired');
    apiAdapter.mockImplementation((config) =>
      config.headers.Authorization === 'Bearer fresh'
        ? respond(config, HTTP_OK, file)
        : respond(
            config,
            HTTP_UNAUTHORIZED,
            errorBlob(JSON.stringify(EXPIRED)),
          ),
    );
    refreshAdapter.mockImplementation((config) =>
      respond(config, HTTP_OK, refreshOk('fresh')),
    );

    const response = await apiClient.get('/file', { responseType: 'blob' });
    expect(response.data).toBe(file);
    expect(refreshAdapter).toHaveBeenCalledTimes(1);
    expect(apiAdapter.mock.calls[1][0].responseType).toBe('blob');
  });

  test('a refused file request reports the server’s own error, and an unreadable body its status', async () => {
    setAccessToken('valid');
    apiAdapter.mockImplementationOnce((config) =>
      respond(config, HTTP_FORBIDDEN, errorBlob(JSON.stringify(FORBIDDEN))),
    );
    await expect(
      apiClient.get('/file', { responseType: 'blob' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', status: HTTP_FORBIDDEN });

    apiAdapter.mockImplementationOnce((config) =>
      respond(config, HTTP_FORBIDDEN, errorBlob('<html>proxy</html>')),
    );
    await expect(
      apiClient.get('/file', { responseType: 'blob' }),
    ).rejects.toMatchObject({ status: HTTP_FORBIDDEN });
  });
});

// A public page asks for its data while the session is still being restored.
describe('api client requests sent before the session is back (apps/web/src/api)', () => {
  const DRAFT = { data: { id: 7 } };

  beforeEach(() => {
    apiAdapter.mockImplementation((config) =>
      config.headers.Authorization === 'Bearer restored'
        ? respond(config, HTTP_OK, DRAFT)
        : respond(config, HTTP_NOT_FOUND, NOT_FOUND),
    );
  });

  afterEach(() => trackSessionRestoration(Promise.resolve()));

  test('a refusal waits for the session and is asked once more with it', async () => {
    let finish;
    trackSessionRestoration(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const request = apiClient.get('/listings/my-draft');
    await vi.waitFor(() => expect(apiAdapter).toHaveBeenCalledTimes(1));
    setAccessToken('restored');
    finish();

    await expect(request).resolves.toMatchObject({ data: DRAFT });
    expect(apiAdapter).toHaveBeenCalledTimes(2);
  });

  test('a visitor without a session gets the refusal after one request', async () => {
    await expect(apiClient.get('/listings/my-draft')).rejects.toMatchObject({
      status: HTTP_NOT_FOUND,
    });
    expect(apiAdapter).toHaveBeenCalledTimes(1);
  });

  test('a refusal that stays one for the signed-in person is final after the second request', async () => {
    let finish;
    trackSessionRestoration(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    apiAdapter.mockImplementation((config) =>
      respond(config, HTTP_NOT_FOUND, NOT_FOUND),
    );
    const request = apiClient.get('/listings/gone');
    await vi.waitFor(() => expect(apiAdapter).toHaveBeenCalledTimes(1));
    setAccessToken('restored');
    finish();

    await expect(request).rejects.toMatchObject({ status: HTTP_NOT_FOUND });
    expect(apiAdapter).toHaveBeenCalledTimes(2);
  });

  test('a session that ended while waiting is not used', async () => {
    let finish;
    trackSessionRestoration(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const request = apiClient.get('/listings/my-draft');
    await vi.waitFor(() => expect(apiAdapter).toHaveBeenCalledTimes(1));
    endSessionEpoch();
    setAccessToken('restored');
    finish();

    await expect(request).rejects.toMatchObject({ status: HTTP_NOT_FOUND });
    expect(apiAdapter).toHaveBeenCalledTimes(1);
  });
});

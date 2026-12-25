/**
 * Phase 1.3 (logout and session lifecycle), end-to-end through the real
 * Express app: a logout ends the device session it belongs to even when it
 * carries a token a rotation has just replaced; it leaves the account's
 * other sessions alone; and a refused refresh clears the web client's
 * session cookies so the browser stops retrying it on every page load.
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app from '../../../src/app.js';
import { closeMysqlPool } from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { registerAccount } from '../helpers/registerAccount.js';

const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const email = `session-lifecycle-${Date.now()}-${Math.floor(Math.random() * 100000)}@example.com`;
const password = 'StrongPass!2024';

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  await registerAccount(app, {
    email,
    password,
    firstName: 'Session',
    lastName: 'Lifecycle',
  });
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

function login() {
  return request(app)
    .post('/api/v1/auth/login')
    .send({ email, password })
    .then((res) => res.body.data);
}

function refresh(refreshToken, client) {
  const req = request(app).post('/api/v1/auth/refresh');
  if (client) req.set('X-Client', client);
  return req.send({ refresh_token: refreshToken });
}

function logout({ access_token: accessToken }, refreshToken) {
  return request(app)
    .post('/api/v1/auth/logout')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ refresh_token: refreshToken });
}

function cookieNamed(setCookieHeader, name) {
  return (setCookieHeader ?? []).find((entry) => entry.startsWith(`${name}=`));
}

describe('Session lifecycle (Phase 1.3)', () => {
  test('a logout carrying the token a rotation just replaced still ends the rotated session', async () => {
    const session = await login();
    const rotated = await refresh(session.refresh_token);
    expect(rotated.status).toBe(HTTP_OK);

    const logoutRes = await logout(session, session.refresh_token);
    expect(logoutRes.status).toBe(HTTP_OK);

    const afterLogout = await refresh(rotated.body.data.refresh_token);
    expect(afterLogout.status).toBe(HTTP_UNAUTHORIZED);
  });

  test('logging one device out leaves the account’s other sessions working', async () => {
    const thisDevice = await login();
    const otherDevice = await login();

    await logout(thisDevice, thisDevice.refresh_token);

    expect((await refresh(thisDevice.refresh_token)).status).toBe(
      HTTP_UNAUTHORIZED,
    );
    expect((await refresh(otherDevice.refresh_token)).status).toBe(HTTP_OK);
  });

  test('a refused refresh from the web client clears both session cookies', async () => {
    const session = await login();
    await logout(session, session.refresh_token);

    const res = await refresh(session.refresh_token, 'web');

    expect(res.status).toBe(HTTP_UNAUTHORIZED);
    const setCookie = res.headers['set-cookie'];
    // `res.clearCookie` re-sets each cookie with an already-past Expires.
    expect(cookieNamed(setCookie, 'refresh_token')).toMatch(
      /Expires=Thu, 01 Jan 1970/,
    );
    expect(cookieNamed(setCookie, 'session_hint')).toMatch(
      /Expires=Thu, 01 Jan 1970/,
    );
  });

  test('a refused refresh from a non-web client sets no cookies', async () => {
    const res = await refresh('not-a-real-token');

    expect(res.status).toBe(HTTP_UNAUTHORIZED);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('a successful web refresh still sets a fresh session cookie pair', async () => {
    const session = await login();

    const res = await refresh(session.refresh_token, 'web');

    expect(res.status).toBe(HTTP_OK);
    expect(cookieNamed(res.headers['set-cookie'], 'session_hint')).not.toMatch(
      /Expires=Thu, 01 Jan 1970/,
    );
  });
});

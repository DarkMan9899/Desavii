/**
 * TD-102 (owner decision), end to end: a session of a Super Admin, Admin or
 * Moderator lasts at most 24 hours and any other at most 30 days from the
 * sign-in; refreshing never extends it. Time passes here by moving the
 * stored sign-in into the past; the API itself is not relaxed.
 */

import { randomUUID } from 'node:crypto';
import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import app from '../../../src/app.js';
import { decodeToken } from '../../../src/core/domain/tokenService.js';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { registerAccount } from '../helpers/registerAccount.js';
import { signIn } from '../helpers/signIn.js';

const AUTH = '/api/v1/auth';
const PASSWORD = 'Synthetic hill road 61';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MONTH = 30 * DAY;
const MS_PER_SECOND = 1000;
// Between the response and the check; a limit is never off by a minute.
const TOLERANCE_MS = 30_000;

async function query(sql, params) {
  const [rows] = await getMysqlPool().query(sql, params);
  return rows;
}

function sessionIdOf(session) {
  return decodeToken(session.access_token).sid;
}

async function readSession(session) {
  const [row] = await query(
    'SELECT created_at, expires_at FROM user_sessions WHERE id = ?',
    [sessionIdOf(session)],
  );
  return row;
}

/** The sign-in happened `ms` earlier, with everything that was derived from it. */
async function letPass(session, ms) {
  const { created_at: createdAt, expires_at: expiresAt } =
    await readSession(session);
  await query(
    'UPDATE user_sessions SET created_at = ?, expires_at = ? WHERE id = ?',
    [
      new Date(createdAt.getTime() - ms),
      new Date(expiresAt.getTime() - ms),
      sessionIdOf(session),
    ],
  );
}

function refresh(session, client) {
  const req = request(app).post(`${AUTH}/refresh`);
  if (client) req.set('X-Client', client);
  return req.send({ refresh_token: session.refresh_token });
}

async function readMe(session) {
  const res = await request(app)
    .get(`${AUTH}/me`)
    .set('Authorization', `Bearer ${session.access_token}`);
  return res.status;
}

function endOfRefreshToken(session) {
  return decodeToken(session.refresh_token).exp * MS_PER_SECOND;
}

function expectAround(actualMs, expectedMs) {
  expect(Math.abs(actualMs - expectedMs)).toBeLessThan(TOLERANCE_MS);
}

async function createCustomer() {
  const res = await registerAccount(app, {
    email: `session-limit-${randomUUID()}@example.test`,
    password: PASSWORD,
    firstName: 'Se',
    lastName: 'Limit',
  });
  return res.body.data;
}

async function createAdmin() {
  return (await signIn(app, DEV_CREDENTIALS.admin)).body.data;
}

function setRole(action, session, role) {
  const sql =
    action === 'grant'
      ? 'INSERT INTO role_user (user_id, role_id) SELECT ?, id FROM roles WHERE code = ?'
      : 'DELETE FROM role_user WHERE user_id = ? AND role_id = (SELECT id FROM roles WHERE code = ?)';
  return query(sql, [session.user.id, role]);
}

beforeAll(async () => {
  await up();
  await seedAll();
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe.each([
  ['a customer', createCustomer, MONTH],
  ['an administrator', createAdmin, DAY],
])('the session of %s', (_who, open, limit) => {
  test('ends at a fixed moment that a refresh does not move', async () => {
    const session = await open();
    expectAround(endOfRefreshToken(session), Date.now() + limit);

    await letPass(session, limit / 2);
    const before = await readSession(session);
    const res = await refresh(session, 'web');

    expect(res.status).toBe(200);
    const renewed = res.body.data;
    expectAround(endOfRefreshToken(renewed), Date.now() + limit / 2);
    expect((await readSession(renewed)).expires_at).toEqual(before.expires_at);
    const cookie = res.headers['set-cookie'].find((entry) =>
      entry.startsWith('refresh_token='),
    );
    const cookieEnd = Date.parse(cookie.match(/Expires=([^;]+)/)[1]);
    expect(cookieEnd).toBe(endOfRefreshToken(renewed));
  });

  test('works until just before its limit and stops at it, for both tokens', async () => {
    const session = await open();
    await letPass(session, limit - HOUR);
    expect(await readMe(session)).toBe(200);

    await letPass(session, HOUR);
    expect(await readMe(session)).toBe(401);
    const res = await refresh(session);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });
});

describe('a role that changes while the session is open', () => {
  test('gaining a privileged role ends a session older than 24 hours at once', async () => {
    const session = await createCustomer();
    // The second factor is passed, so that only the age can refuse it.
    await query(
      'UPDATE user_sessions SET two_factor_verified_at = ? WHERE id = ?',
      [new Date(), sessionIdOf(session)],
    );
    await letPass(session, DAY + HOUR);
    expect(await readMe(session)).toBe(200);

    await setRole('grant', session, 'MODERATOR');
    expect(await readMe(session)).toBe(401);
    expect((await refresh(session)).status).toBe(401);
  });

  test('losing it gives no time back', async () => {
    const session = await createCustomer();
    await query(
      'UPDATE user_sessions SET two_factor_verified_at = ? WHERE id = ?',
      [new Date(), sessionIdOf(session)],
    );
    await setRole('grant', session, 'MODERATOR');
    const asModerator = (await refresh(session)).body.data;
    expectAround(endOfRefreshToken(asModerator), Date.now() + DAY);

    await setRole('revoke', session, 'MODERATOR');
    const res = await refresh(asModerator);
    expect(res.status).toBe(200);
    expectAround(endOfRefreshToken(res.body.data), Date.now() + DAY);
  });
});

test('a session past its limit is no longer listed', async () => {
  const first = await createCustomer();
  const login = await request(app)
    .post(`${AUTH}/login`)
    .send({ email: first.user.email, password: PASSWORD });
  await letPass(first, MONTH);

  const res = await request(app)
    .get(`${AUTH}/sessions`)
    .set('Authorization', `Bearer ${login.body.data.access_token}`);

  expect(res.status).toBe(200);
  expect(res.body.data.map(({ id }) => id)).toEqual([
    sessionIdOf(login.body.data),
  ]);
});

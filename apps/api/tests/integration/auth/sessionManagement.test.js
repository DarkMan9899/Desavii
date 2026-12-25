/**
 * Phase 1.8 (TD-061, TD-062): ending a session stops its access token and
 * its refresh token at once, whoever ends it; and an account sees and ends
 * only its own sessions.
 */

import { randomUUID } from 'node:crypto';
import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import app from '../../../src/app.js';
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
const PASSWORD = 'Synthetic river bend 52';
const NEW_PASSWORD = 'Synthetic river bend 53';

function call(method, path, { token, cookie, web, body } = {}) {
  const req = request(app)[method](path);
  if (token) req.set('Authorization', `Bearer ${token}`);
  if (cookie) req.set('Cookie', cookie);
  if (web) req.set('X-Client', 'web');
  return body ? req.send(body) : req;
}

async function createAccount() {
  const email = `sessions-${randomUUID()}@example.test`;
  const res = await registerAccount(app, {
    email,
    password: PASSWORD,
    firstName: 'Se',
    lastName: 'Ssion',
  });
  return { email, userId: res.body.data.user.id, first: res.body.data };
}

async function login(email, password = PASSWORD) {
  const res = await call('post', `${AUTH}/login`, {
    body: { email, password },
  });
  expect(res.status).toBe(200);
  return res.body.data;
}

async function isAccessLive(session) {
  const res = await call('get', `${AUTH}/me`, { token: session.access_token });
  return res.status === 200;
}

async function isRefreshLive(session) {
  const res = await call('post', `${AUTH}/refresh`, {
    body: { refresh_token: session.refresh_token },
  });
  return res.status === 200;
}

async function expectDead(session) {
  expect(await isAccessLive(session)).toBe(false);
  expect(await isRefreshLive(session)).toBe(false);
}

function listSessions(session) {
  return call('get', `${AUTH}/sessions`, { token: session.access_token });
}

beforeAll(async () => {
  await up();
  await seedAll();
});

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('a session that ended stops working at once', () => {
  test('after logout, on this device only', async () => {
    const { email } = await createAccount();
    const [mine, otherDevice] = [await login(email), await login(email)];

    await call('post', `${AUTH}/logout`, {
      token: mine.access_token,
      body: { refresh_token: mine.refresh_token },
    }).expect(200);

    await expectDead(mine);
    expect(await isAccessLive(otherDevice)).toBe(true);
  });

  test('after a logout that names only the access token', async () => {
    const { email } = await createAccount();
    const mine = await login(email);
    await call('post', `${AUTH}/logout`, { token: mine.access_token }).expect(
      200,
    );
    await expectDead(mine);
  });

  test('after a logout that has only the refresh token left, as in a retry', async () => {
    const { email } = await createAccount();
    const mine = await login(email);
    await call('post', `${AUTH}/logout`, {
      body: { refresh_token: mine.refresh_token },
    }).expect(200);
    await expectDead(mine);
  });

  test('a logout without any credential claims nothing', async () => {
    const res = await call('post', `${AUTH}/logout`);
    expect(res.status).toBe(401);
  });

  test('after logging out everywhere', async () => {
    const { email, first } = await createAccount();
    const other = await login(email);
    await call('post', `${AUTH}/logout-all`, {
      token: first.access_token,
    }).expect(200);
    await expectDead(first);
    await expectDead(other);
  });

  test('when an administrator suspends the account, and not again after reactivation', async () => {
    const { userId, first } = await createAccount();
    const admin = (await signIn(app, DEV_CREDENTIALS.admin)).body.data;
    const setStatus = (status) =>
      call('patch', `/api/v1/users/${userId}/status`, {
        token: admin.access_token,
        body: { status },
      });

    expect((await setStatus('SUSPENDED')).status).toBe(200);
    await expectDead(first);
    expect((await setStatus('ACTIVE')).status).toBe(200);
    await expectDead(first);
  });

  test('a changed password ends the other sessions and keeps this one', async () => {
    const { userId, first, email } = await createAccount();
    const other = await login(email);
    const res = await call('post', `/api/v1/users/${userId}/change-password`, {
      token: first.access_token,
      body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
    });
    expect(res.status).toBe(200);
    await expectDead(other);
    expect(await isAccessLive(first)).toBe(true);
    expect(await isRefreshLive(first)).toBe(true);
  });

  test('a changed password cancels a sign-in that is waiting for its code', async () => {
    const { userId, first, email } = await createAccount();
    await getMysqlPool().query(
      "INSERT INTO role_user (user_id, role_id) SELECT ?, id FROM roles WHERE code = 'ADMIN'",
      [userId],
    );
    const pending = await login(email);
    await getMysqlPool().query(
      "DELETE ur FROM role_user ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ? AND r.code = 'ADMIN'",
      [userId],
    );
    await call('post', `/api/v1/users/${userId}/change-password`, {
      token: first.access_token,
      body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
    }).expect(200);
    const res = await call('post', `${AUTH}/two-factor/enrollment/start`, {
      body: { challenge_token: pending.challenge_token, setup_code: 'any' },
    });
    expect(res.body.error.code).toBe('TWO_FACTOR_CHALLENGE_EXPIRED');
  });

  test('a refresh that races a logout never leaves a usable session', async () => {
    const { email } = await createAccount();
    const mine = await login(email);
    const [refreshed] = await Promise.all([
      call('post', `${AUTH}/refresh`, {
        body: { refresh_token: mine.refresh_token },
      }),
      call('post', `${AUTH}/logout`, {
        token: mine.access_token,
        body: { refresh_token: mine.refresh_token },
      }),
    ]);
    if (refreshed.status === 200) await expectDead(refreshed.body.data);
    await expectDead(mine);
  });

  test('signing in again from the same browser ends the session its cookie held', async () => {
    const { email } = await createAccount();
    const signInWeb = (cookie) =>
      call('post', `${AUTH}/login`, {
        web: true,
        cookie,
        body: { email, password: PASSWORD },
      });
    const first = await signInWeb();
    const cookie = first.headers['set-cookie'].map((c) => c.split(';')[0]);
    const second = await signInWeb(cookie);

    expect(await isAccessLive(first.body.data)).toBe(false);
    expect(await isAccessLive(second.body.data)).toBe(true);
  });
});

describe('the session list', () => {
  test('shows the account’s live sessions, marks the current one and exposes no credential', async () => {
    const { email, first } = await createAccount();
    await login(email);
    const res = await listSessions(first);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data.filter((s) => s.is_current)).toHaveLength(1);
    expect(Object.keys(res.body.data[0]).sort()).toEqual([
      'created_at',
      'id',
      'is_current',
      'last_used_at',
      'user_agent',
    ]);
  });

  test('ends another session of the same account and leaves this one', async () => {
    const { email, first } = await createAccount();
    const other = await login(email);
    const { body } = await listSessions(first);
    const target = body.data.find((session) => !session.is_current);

    await call('delete', `${AUTH}/sessions/${target.id}`, {
      token: first.access_token,
    }).expect(200);

    await expectDead(other);
    const after = await listSessions(first);
    expect(after.body.data.map((s) => s.is_current)).toEqual([true]);
  });

  test('another account’s session is neither listed nor ended', async () => {
    const [owner, stranger] = [await createAccount(), await createAccount()];
    const { body } = await listSessions(owner.first);
    const ownerSessionId = body.data[0].id;

    const listed = await listSessions(stranger.first);
    expect(listed.body.data.map((s) => s.id)).not.toContain(ownerSessionId);
    const attempt = (id) =>
      call('delete', `${AUTH}/sessions/${id}`, {
        token: stranger.first.access_token,
      });
    const foreign = await attempt(ownerSessionId);
    const missing = await attempt(randomUUID());
    expect(foreign.status).toBe(404);
    expect(foreign.body.error.code).toBe(missing.body.error.code);
    expect(foreign.body.error.message).toBe(missing.body.error.message);
    expect(await isAccessLive(owner.first)).toBe(true);
  });

  test.each([
    ['get', `${AUTH}/sessions`],
    ['delete', `${AUTH}/sessions/${randomUUID()}`],
  ])('%s needs a session', async (method, path) => {
    expect((await call(method, path)).status).toBe(401);
  });

  test('refuses an id that is not one', async () => {
    const { first } = await createAccount();
    const res = await call('delete', `${AUTH}/sessions/1`, {
      token: first.access_token,
    });
    expect(res.status).toBe(422);
  });
});

describe('account enumeration (TD-053)', () => {
  test('an unknown address and a wrong password answer alike', async () => {
    const { email } = await createAccount();
    const attempt = (body) => call('post', `${AUTH}/login`, { body });
    const unknown = await attempt({
      email: `nobody-${randomUUID()}@example.test`,
      password: 'wrong password here',
    });
    const wrong = await attempt({ email, password: 'wrong password here' });
    const withoutId = ({ status, body }) => ({
      status,
      error: { ...body.error, request_id: null },
    });
    expect(withoutId(unknown)).toEqual(withoutId(wrong));
    expect(unknown.status).toBe(401);
  });

  test('a suspended account is only told so with its right password', async () => {
    const { email, userId } = await createAccount();
    await getMysqlPool().query(
      "UPDATE users SET status_id = (SELECT id FROM user_statuses WHERE code = 'SUSPENDED') WHERE id = ?",
      [userId],
    );
    const attempt = (password) =>
      call('post', `${AUTH}/login`, { body: { email, password } });
    expect((await attempt('wrong password here')).body.error.code).toBe(
      'INVALID_CREDENTIALS',
    );
    expect((await attempt(PASSWORD)).body.error.code).toBe('ACCOUNT_SUSPENDED');
  });
});

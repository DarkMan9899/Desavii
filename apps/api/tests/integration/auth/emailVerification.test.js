/**
 * Phase 1.8 closure: an account exists only once its address is proven,
 * registration never tells whether an address has one, and booking or
 * applying as a partner needs a verified address — while accounts created
 * before that rule keep signing in and can catch up.
 */

import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import app, { services } from '../../../src/app.js';
import { hashSecretToken } from '../../../src/core/domain/secretToken.js';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import {
  readEmails,
  readLinkToken,
  registerAccount,
} from '../helpers/registerAccount.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';

const AUTH = '/api/v1/auth';
const PASSWORD = 'Synthetic apricot orchard 61';
const OTHER_PASSWORD = 'Synthetic basalt canyon 62';
const EMAILS_PER_HOUR = 5;
const CONFIRM_ATTEMPTS = 10;
const HOUR_MS = 3_600_000;
const LONG_EXPIRED_MS = 25 * HOUR_MS;

function post(path, body, token) {
  const req = request(app).post(path);
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req.send(body);
}

function uniqueEmail() {
  return `verify-${randomUUID()}@example.test`;
}

function fields(email, password = PASSWORD) {
  return { email, password, firstName: 'Ani', lastName: 'Test' };
}

function register(email, password) {
  return post(`${AUTH}/register`, fields(email, password));
}

function confirm(token, password = PASSWORD) {
  return post(`${AUTH}/register/confirm`, { token, password });
}

async function query(sql, params) {
  const [rows] = await getMysqlPool().query(sql, params);
  return rows;
}

function findUser(email) {
  return query('SELECT * FROM users WHERE normalized_email = ?', [email]);
}

function expectError(res, status, code) {
  expect({ status: res.status, code: res.body.error?.code }).toEqual({
    status,
    code,
  });
  expect(JSON.stringify(res.body)).not.toMatch(/access_token|refresh_token/);
  expect(res.headers['set-cookie']).toBeUndefined();
}

/** An account from before verification was required, signed in. */
async function createLegacyAccount() {
  const email = uniqueEmail();
  const res = await registerAccount(app, fields(email));
  const { user, access_token: token } = res.body.data;
  await query(
    'UPDATE users SET is_email_verified = 0, email_verified_at = NULL WHERE id = ?',
    [user.id],
  );
  return { email, userId: user.id, token };
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('registering', () => {
  test('gives no account and no session until the link is confirmed', async () => {
    const email = uniqueEmail();
    const res = await request(app)
      .post(`${AUTH}/register`)
      .set('X-Client', 'web')
      .send(fields(email));

    expect(res.status).toBe(202);
    expect(Object.keys(res.body.data).sort()).toEqual([
      'expires_at',
      'next_step',
      'resend_token',
    ]);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(res.headers['cache-control']).toBe('no-store');
    expect(await findUser(email)).toHaveLength(0);
    expectError(
      await post(`${AUTH}/login`, { email, password: PASSWORD }),
      401,
      'INVALID_CREDENTIALS',
    );

    const confirmed = await confirm(await readLinkToken(email));
    expect(confirmed.status).toBe(201);
    expect(confirmed.body.data.user.is_email_verified).toBe(true);
    const [user] = await findUser(email);
    expect(user.email_verified_at).not.toBeNull();
  });

  test('answers alike for a free and a taken address; only the email differs', async () => {
    const taken = uniqueEmail();
    await registerAccount(app, fields(taken));
    const free = uniqueEmail();

    const responses = [
      await register(free, OTHER_PASSWORD),
      await register(taken, OTHER_PASSWORD),
    ];

    const shapes = responses.map((res) => ({
      status: res.status,
      nextStep: res.body.data.next_step,
      fields: Object.keys(res.body.data),
      tokenLength: res.body.data.resend_token.length,
      headers: Object.keys(res.headers).sort(),
      length: res.headers['content-length'],
    }));
    expect(shapes[0].status).toBe(202);
    expect(shapes[1]).toEqual(shapes[0]);

    const [toFree] = await readEmails(free);
    const toTaken = (await readEmails(taken)).at(-1);
    expect(toFree.body).toContain('/auth/verify-email/');
    expect(toTaken.body).toContain('/auth/login');
    expect(toTaken.body).not.toContain('/auth/verify-email/');
    const login = await post(`${AUTH}/login`, {
      email: taken,
      password: PASSWORD,
    });
    expect(login.status).toBe(200);
  });

  test('asking for the email again and hitting its limit also answer alike', async () => {
    const taken = uniqueEmail();
    await registerAccount(app, fields(taken));
    await resetRateLimits();

    const outcomes = await Promise.all(
      [uniqueEmail(), taken].map(async (email) => {
        const { resend_token: resendToken } = (await register(email)).body.data;
        const statuses = [];
        for (let sent = 1; sent <= EMAILS_PER_HOUR; sent += 1) {
          // eslint-disable-next-line no-await-in-loop -- the limit counts consecutive requests
          const res = await post(`${AUTH}/register/resend`, {
            resend_token: resendToken,
          });
          statuses.push([res.status, res.body.error?.code]);
        }
        const again = await register(email);
        return [...statuses, [again.status, again.body.error?.code]];
      }),
    );

    expect(outcomes[0]).toEqual([
      ...Array(EMAILS_PER_HOUR - 1).fill([200, undefined]),
      [429, 'EMAIL_LIMIT_REACHED'],
      [429, 'EMAIL_LIMIT_REACHED'],
    ]);
    expect(outcomes[1]).toEqual(outcomes[0]);
  });

  test('sends the email in the requested language', async () => {
    const email = uniqueEmail();
    await post(`${AUTH}/register`, { ...fields(email), locale: 'hy' });
    const [message] = await readEmails(email);
    expect(message.subject).toBe(
      'Հաստատեք ձեր էլ. հասցեն՝ գրանցումն ավարտելու համար',
    );
    expect(message.body).toContain('/hy/auth/verify-email/');
  });

  test('keeps tokens and passwords only as hashes', async () => {
    const email = uniqueEmail();
    const res = await register(email);
    const token = await readLinkToken(email);
    const rows = await query(
      'SELECT * FROM pending_registrations WHERE normalized_email = ?',
      [email],
    );
    expect(rows).toHaveLength(1);
    const stored = JSON.stringify(rows);
    [token, res.body.data.resend_token, PASSWORD].forEach((secret) =>
      expect(stored).not.toContain(secret),
    );
  });
});

describe('confirming a registration', () => {
  test('the link alone is not enough: a stranger cannot make the mailbox owner open an account for them', async () => {
    const email = uniqueEmail();
    await register(email, OTHER_PASSWORD);
    const token = await readLinkToken(email);

    expectError(await confirm(token), 401, 'REGISTRATION_PASSWORD_INCORRECT');
    expect(await findUser(email)).toHaveLength(0);
  });

  test('ten wrong passwords spend the link, even for the right one', async () => {
    const email = uniqueEmail();
    await register(email);
    const token = await readLinkToken(email);
    for (let attempt = 0; attempt < CONFIRM_ATTEMPTS; attempt += 1) {
      // eslint-disable-next-line no-await-in-loop -- attempts are consecutive
      await confirm(token, OTHER_PASSWORD);
    }
    expectError(await confirm(token), 404, 'VERIFICATION_LINK_INVALID');
  }, 30_000);

  test('an unknown, used, replaced and expired link are refused alike', async () => {
    const used = uniqueEmail();
    await registerAccount(app, fields(used));
    const usedToken = await readLinkToken(used);

    const email = uniqueEmail();
    const { resend_token: resendToken } = (await register(email)).body.data;
    const replacedToken = await readLinkToken(email);
    await post(`${AUTH}/register/resend`, { resend_token: resendToken });
    const liveToken = await readLinkToken(email);
    expect(liveToken).not.toBe(replacedToken);

    const refusals = [
      await confirm('unknown'),
      await confirm(usedToken),
      await confirm(replacedToken),
    ];
    await query(
      'UPDATE pending_registrations SET expires_at = ? WHERE normalized_email = ?',
      [new Date(Date.now() - 1000), email],
    );
    refusals.push(await confirm(liveToken));
    refusals.forEach((res) =>
      expectError(res, 404, 'VERIFICATION_LINK_INVALID'),
    );
    expectError(
      await post(`${AUTH}/register/resend`, { resend_token: resendToken }),
      404,
      'REGISTRATION_OVER',
    );
  });

  test('an expired one is removed by the hourly clean-up', async () => {
    const expired = uniqueEmail();
    await register(expired);
    await query(
      'UPDATE pending_registrations SET expires_at = ? WHERE normalized_email = ?',
      [new Date(Date.now() - LONG_EXPIRED_MS), expired],
    );
    await services.expiredDataCleanupService.run();
    const rows = await query(
      'SELECT id FROM pending_registrations WHERE normalized_email = ?',
      [expired],
    );
    expect(rows).toHaveLength(0);
  });
});

describe('an account created before verification was required', () => {
  const GATED = [
    '/api/v1/bookings',
    '/api/v1/booking-holds',
    '/api/v1/partners/applications',
    '/api/v1/partners/applications/1/submit',
  ];

  test('signs in and uses its account, but cannot book or apply', async () => {
    const { email, token } = await createLegacyAccount();
    const login = await post(`${AUTH}/login`, { email, password: PASSWORD });
    expect(login.status).toBe(200);
    const me = await request(app)
      .get(`${AUTH}/me`)
      .set('Authorization', `Bearer ${token}`);
    expect(me.body.data.user.is_email_verified).toBe(false);
    const bookings = await request(app)
      .get('/api/v1/bookings')
      .set('Authorization', `Bearer ${token}`);
    expect(bookings.status).toBe(200);

    const refusals = await Promise.all(
      GATED.map((path) => post(path, {}, token)),
    );
    refusals.forEach((res) => expectError(res, 403, 'EMAIL_NOT_VERIFIED'));
  });

  test('verifies through a link it asked for, which takes effect in the same session', async () => {
    const { email, userId, token } = await createLegacyAccount();
    const requested = await post(
      `${AUTH}/email-verification/request`,
      { locale: 'ru' },
      token,
    );
    expect(requested.status).toBe(200);
    const link = (await readEmails(email)).at(-1).body;
    expect(link).toContain('/ru/account/verify-email/');
    const linkToken = await readLinkToken(email);

    const confirmed = await post(
      `${AUTH}/email-verification/confirm`,
      { token: linkToken },
      token,
    );
    expect(confirmed.body.data).toEqual({ is_verified: true });
    const responses = await Promise.all(
      GATED.map((path) => post(path, {}, token)),
    );
    responses.forEach((res) => expect(res.status).not.toBe(403));
    expectError(
      await post(
        `${AUTH}/email-verification/confirm`,
        { token: linkToken },
        token,
      ),
      404,
      'VERIFICATION_LINK_INVALID',
    );
    const audit = await query(
      "SELECT actor_id FROM audit_logs WHERE action = 'user.email_verified' AND target_id = ?",
      [userId],
    );
    expect(audit).toEqual([{ actor_id: userId }]);
  });

  test('another account, a signed-out visitor and an expired link cannot use it', async () => {
    const mine = await createLegacyAccount();
    const other = await createLegacyAccount();
    await post(`${AUTH}/email-verification/request`, {}, mine.token);
    const body = { token: await readLinkToken(mine.email) };
    const path = `${AUTH}/email-verification/confirm`;

    expectError(await post(path, body), 401, 'UNAUTHENTICATED');
    expectError(
      await post(path, body, other.token),
      404,
      'VERIFICATION_LINK_INVALID',
    );
    await query(
      'UPDATE email_verification_tokens SET expires_at = ? WHERE user_id = ?',
      [new Date(Date.now() - 1000), mine.userId],
    );
    expectError(
      await post(path, body, mine.token),
      404,
      'VERIFICATION_LINK_INVALID',
    );
    await query(
      'UPDATE email_verification_tokens SET expires_at = ? WHERE user_id = ?',
      [new Date(Date.now() + HOUR_MS), mine.userId],
    );
    expect((await post(path, body, mine.token)).status).toBe(200);
  });

  test('a verified account is told so and gets no email', async () => {
    const email = uniqueEmail();
    const res = await registerAccount(app, fields(email));
    const before = (await readEmails(email)).length;
    const requested = await post(
      `${AUTH}/email-verification/request`,
      {},
      res.body.data.access_token,
    );
    expect(requested.body.data).toEqual({ is_verified: true });
    expect(await readEmails(email)).toHaveLength(before);
  });

  test('completing a password reset proves the mailbox as well', async () => {
    const { userId } = await createLegacyAccount();
    await query(
      'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, SHA2(?, 256), ?)',
      [userId, `reset-${userId}`, new Date(Date.now() + HOUR_MS)],
    );
    const res = await post(`${AUTH}/password-reset/confirm`, {
      token: `reset-${userId}`,
      newPassword: OTHER_PASSWORD,
    });
    expect(res.status).toBe(200);
    const [user] = await query(
      'SELECT is_email_verified FROM users WHERE id = ?',
      [userId],
    );
    expect(user.is_email_verified).toBe(1);
  });
});

test('cleaning up expired registrations does not deadlock with one being confirmed', async () => {
  const [
    { MySqlPendingRegistrationRepository },
    { MySqlExpiredDataRepository },
    { withTransaction },
  ] = await Promise.all([
    import('../../../src/modules/auth/repositories/mysqlPendingRegistrationRepository.js'),
    import('../../../src/modules/auth/repositories/mysqlExpiredDataRepository.js'),
    import('../../../src/infrastructure/database/transaction.js'),
  ]);
  const repository = new MySqlPendingRegistrationRepository();
  const CLEANUP_IS_WAITING_MS = 300;
  // Alone in the table, the live row is the one next to the expired range.
  await getMysqlPool().query('DELETE FROM pending_registrations');
  const email = uniqueEmail();
  await register(email);
  const tokenHash = hashSecretToken(await readLinkToken(email));

  let cleanup;
  await withTransaction(async (connection) => {
    const { id } = await repository.lockByTokenHash(tokenHash, connection);
    cleanup = Promise.allSettled([
      new MySqlExpiredDataRepository().deleteExpiredBefore(new Date()),
    ]);
    await delay(CLEANUP_IS_WAITING_MS);
    await repository.delete(id, connection);
  });

  expect(await cleanup).toEqual([
    { status: 'fulfilled', value: expect.any(Number) },
  ]);
});

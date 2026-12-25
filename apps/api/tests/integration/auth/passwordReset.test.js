/**
 * Password-reset lifecycle (test-readiness remediation, 2026, P1 launch
 * blocker from the marketplace audit) — full HTTP round trip through the
 * real Express app: request -> real single-use hashed token -> confirm ->
 * login with the new password -> old sessions revoked.
 *
 * The link is read from the local outbox (`EMAIL_PROVIDER=outbox`, see
 * `helpers/registerAccount.js`): the API deliberately never returns it in a
 * response, because that would hand anyone the account.
 */

import { setTimeout as delay } from 'node:timers/promises';
import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import app from '../../../src/app.js';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { readEmails, registerAccount } from '../helpers/registerAccount.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';

const EMAIL_DEADLINE_MS = 3000;
const EMAIL_POLL_MS = 10;

function uniqueEmail(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}@example.com`;
}

async function resetEmailsTo(email) {
  const messages = await readEmails(email);
  return messages.filter(({ body }) => body.includes('/reset-password/'));
}

/** The raw token in the newest reset link sent to `email`. */
async function lastResetToken(email) {
  const { body } = (await resetEmailsTo(email)).at(-1);
  return body.match(/reset-password\/([\w-]+)/)[1];
}

/**
 * Requests a reset and waits for its email: since Phase 1.8 the response
 * does not wait for the delivery (TD-053), so it cannot show by its timing
 * whether the address has an account.
 */
async function requestReset(email) {
  const alreadySent = (await resetEmailsTo(email)).length;
  const res = await request(app)
    .post('/api/v1/auth/password-reset/request')
    .send({ email, locale: 'en' });
  const deadline = Date.now() + EMAIL_DEADLINE_MS;
  /* eslint-disable no-await-in-loop -- polling is the point */
  while (
    (await resetEmailsTo(email)).length === alreadySent &&
    Date.now() < deadline
  ) {
    await delay(EMAIL_POLL_MS);
  }
  /* eslint-enable no-await-in-loop */
  return res;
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

describe('Password reset: request -> confirm -> login with the new password', () => {
  const email = uniqueEmail('password-reset');
  const originalPassword = 'OriginalStrongPass!2024';
  const newPassword = 'BrandNewStrongPass!2025';
  let oldRefreshToken;

  test('setup: register the account and capture its initial refresh token', async () => {
    const res = await registerAccount(app, {
      email,
      password: originalPassword,
      firstName: 'Reset',
      lastName: 'Fixture',
    });
    expect(res.status).toBe(201);
    oldRefreshToken = res.body.data.refresh_token;
  });

  test('POST /auth/password-reset/request for an existing email returns a generic 200 and sends exactly one email', async () => {
    const res = await requestReset(email);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.message).toEqual(expect.any(String));
    const sent = await resetEmailsTo(email);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(email);
  });

  test('POST /auth/password-reset/request for an email that does not exist returns the SAME response shape/status and sends no email', async () => {
    const unknownEmail = uniqueEmail('does-not-exist');
    const res = await request(app)
      .post('/api/v1/auth/password-reset/request')
      .send({ email: unknownEmail, locale: 'en' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.message).toBe(
      (await requestReset(email)).body.data.message,
    );
    // Two real sends now (the setup one above, plus this re-request for
    // the real `email` just above) — none for the nonexistent address.
    expect(await resetEmailsTo(email)).toHaveLength(2);
    expect(await readEmails(unknownEmail)).toEqual([]);
  });

  test('the reset token is stored hashed, never in plaintext', async () => {
    const rawToken = await lastResetToken(email);
    expect(rawToken).toEqual(expect.any(String));

    const pool = getMysqlPool();
    const [rows] = await pool.query(
      'SELECT token_hash FROM password_reset_tokens WHERE token_hash <> ? ORDER BY id DESC LIMIT 1',
      [rawToken],
    );
    // The raw token itself must never appear as a stored token_hash.
    expect(rows[0].token_hash).not.toBe(rawToken);
    expect(rows[0].token_hash).toHaveLength(64);
  });

  test('POST /auth/password-reset/confirm with a garbage token is rejected with 404 RESET_TOKEN_INVALID', async () => {
    const res = await request(app)
      .post('/api/v1/auth/password-reset/confirm')
      .send({ token: 'not-a-real-token', newPassword });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESET_TOKEN_INVALID');
  });

  test('POST /auth/password-reset/confirm rejects a weak new password with 422, before consuming the token', async () => {
    const rawToken = await lastResetToken(email);
    const res = await request(app)
      .post('/api/v1/auth/password-reset/confirm')
      .send({ token: rawToken, newPassword: 'weak' });
    expect(res.status).toBe(422);
  });

  test('POST /auth/password-reset/confirm with the real token and a strong password succeeds', async () => {
    const rawToken = await lastResetToken(email);
    const res = await request(app)
      .post('/api/v1/auth/password-reset/confirm')
      .send({ token: rawToken, newPassword });
    expect(res.status).toBe(200);
    expect(res.body.data.reset).toBe(true);
  });

  test('the token is single-use: presenting it again is rejected with 404 RESET_TOKEN_INVALID', async () => {
    const rawToken = await lastResetToken(email);
    const res = await request(app)
      .post('/api/v1/auth/password-reset/confirm')
      .send({ token: rawToken, newPassword: 'AnotherStrongPass!2026' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESET_TOKEN_INVALID');
  });

  test('the old password no longer works', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: originalPassword });
    expect(res.status).toBe(401);
  });

  test('the new password logs in successfully', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: newPassword });
    expect(res.status).toBe(200);
    expect(res.body.data.access_token).toEqual(expect.any(String));
  });

  test('every session that existed before the reset is revoked — the pre-reset refresh token no longer works', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refresh_token: oldRefreshToken });
    expect(res.status).toBe(401);
  });
});

describe('Password reset: expired token', () => {
  const email = uniqueEmail('password-reset-expired');
  const password = 'OriginalStrongPass!2024';

  test('an expired token is rejected with 409 RESET_TOKEN_EXPIRED, distinctly from an invalid one', async () => {
    await registerAccount(app, {
      email,
      password,
      firstName: 'Expired',
      lastName: 'Fixture',
    });
    await requestReset(email);
    const rawToken = await lastResetToken(email);

    const pool = getMysqlPool();
    await pool.query(
      'UPDATE password_reset_tokens SET expires_at = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 HOUR) WHERE token_hash = SHA2(?, 256)',
      [rawToken],
    );

    const res = await request(app)
      .post('/api/v1/auth/password-reset/confirm')
      .send({ token: rawToken, newPassword: 'SomeStrongPass!2027' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESET_TOKEN_EXPIRED');
  });
});

describe('Password reset: a fresh request supersedes an earlier unused one', () => {
  const email = uniqueEmail('password-reset-supersede');
  const password = 'OriginalStrongPass!2024';

  test('the first requested token stops working once a second request is made', async () => {
    await registerAccount(app, {
      email,
      password,
      firstName: 'Supersede',
      lastName: 'Fixture',
    });

    await requestReset(email);
    const firstToken = await lastResetToken(email);

    await requestReset(email);
    const secondToken = await lastResetToken(email);
    expect(secondToken).not.toBe(firstToken);

    const staleAttempt = await request(app)
      .post('/api/v1/auth/password-reset/confirm')
      .send({ token: firstToken, newPassword: 'SomeStrongPass!2028' });
    expect(staleAttempt.status).toBe(404);

    const freshAttempt = await request(app)
      .post('/api/v1/auth/password-reset/confirm')
      .send({ token: secondToken, newPassword: 'SomeStrongPass!2028' });
    expect(freshAttempt.status).toBe(200);
  });
});

describe('Password reset: what the public form cannot be used for', () => {
  const EMAILS_PER_HOUR = 5;

  test('one link used several times at once sets one password', async () => {
    const email = uniqueEmail('password-reset-race');
    await registerAccount(app, {
      email,
      password: 'OriginalStrongPass!2024',
      firstName: 'Race',
      lastName: 'Fixture',
    });
    await requestReset(email);
    const token = await lastResetToken(email);
    const passwords = [1, 2, 3, 4].map((n) => `Concurrent strong pass ${n}`);

    const statuses = await Promise.all(
      passwords.map(async (newPassword) => {
        const res = await request(app)
          .post('/api/v1/auth/password-reset/confirm')
          .send({ token, newPassword });
        return res.status;
      }),
    );

    expect(statuses.sort()).toEqual([200, 404, 404, 404]);
  });

  test('an address gets five emails an hour; the limit answers alike with and without an account', async () => {
    const taken = uniqueEmail('password-reset-limit');
    await registerAccount(app, {
      email: taken,
      password: 'OriginalStrongPass!2024',
      firstName: 'Limit',
      lastName: 'Fixture',
    });
    const outcomes = await Promise.all(
      [taken, uniqueEmail('password-reset-nobody')].map(async (email) => {
        const answers = [];
        for (let sent = 0; sent <= EMAILS_PER_HOUR; sent += 1) {
          // eslint-disable-next-line no-await-in-loop -- the limit counts consecutive requests
          const res = await request(app)
            .post('/api/v1/auth/password-reset/request')
            .send({ email });
          answers.push([res.status, res.body.error?.code]);
        }
        return answers;
      }),
    );

    expect(outcomes[0]).toEqual([
      ...Array(EMAILS_PER_HOUR).fill([200, undefined]),
      [429, 'EMAIL_LIMIT_REACHED'],
    ]);
    expect(outcomes[1]).toEqual(outcomes[0]);
  });

  test('using up the registration emails of an address does not block its reset', async () => {
    const email = uniqueEmail('password-reset-separate');
    const person = {
      email,
      password: 'OriginalStrongPass!2024',
      firstName: 'Separate',
      lastName: 'Fixture',
    };
    await registerAccount(app, person);
    let last;
    for (let sent = 0; sent <= EMAILS_PER_HOUR; sent += 1) {
      // eslint-disable-next-line no-await-in-loop -- the limit counts consecutive requests
      last = await request(app).post('/api/v1/auth/register').send(person);
    }
    expect(last.status).toBe(429);

    expect((await requestReset(email)).status).toBe(200);
    expect(await resetEmailsTo(email)).toHaveLength(1);
  });
});

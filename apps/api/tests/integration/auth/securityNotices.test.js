/**
 * TD-086: the owner is told by email about every change to the account's
 * password or second factor — over real HTTP and MySQL, read from the local
 * outbox. Also what `PATCH /users/:id` does not offer: changing the address.
 */

import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import app from '../../../src/app.js';
import config from '../../../src/config/index.js';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { readEmails, registerAccount } from '../helpers/registerAccount.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { twoFactorCode } from '../helpers/signIn.js';

const API = '/api/v1';
const PASSWORD = 'Synthetic mountain pass 41';
const NEW_PASSWORD = 'Another synthetic river 52';
const NOTICE_DEADLINE_MS = 3000;
const NOTICE_POLL_MS = 10;

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

function post(path, body, { token, language = 'en' } = {}) {
  const req = request(app)
    .post(`${API}${path}`)
    .set('Accept-Language', language);
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req.send(body);
}

async function createAccount() {
  const email = `security-notice-${randomUUID()}@example.test`;
  const res = await registerAccount(app, {
    email,
    password: PASSWORD,
    firstName: 'Notice',
    lastName: 'Fixture',
  });
  return {
    email,
    userId: res.body.data.user.id,
    token: res.body.data.access_token,
  };
}

/** Notices are the only emails with a link to the contact page. */
async function noticesTo(email) {
  const messages = await readEmails(email);
  return messages.filter(({ body }) => /\/contact\n/.test(body));
}

/** Waits for notice number `count`: the response does not wait for it. */
async function waitForNotice(email, count) {
  const deadline = Date.now() + NOTICE_DEADLINE_MS;
  let notices = await noticesTo(email);
  /* eslint-disable no-await-in-loop -- polling is the point */
  while (notices.length < count && Date.now() < deadline) {
    await delay(NOTICE_POLL_MS);
    notices = await noticesTo(email);
  }
  /* eslint-enable no-await-in-loop */
  expect(notices).toHaveLength(count);
  return notices.at(-1);
}

async function enableTwoFactor({ token }, credentials = {}) {
  const setup = await post(
    '/auth/two-factor/setup',
    { password: PASSWORD, ...credentials },
    { token },
  );
  const { secret, challenge_token: challenge } = setup.body.data;
  const confirmed = await post(
    '/auth/two-factor/setup/confirm',
    { challenge_token: challenge, code: twoFactorCode(secret) },
    { token },
  );
  expect(confirmed.status).toBe(200);
  return { secret, recoveryCodes: confirmed.body.data.recovery_codes };
}

describe('a notice after each change', () => {
  test('a changed password, in the language the site was used in', async () => {
    const account = await createAccount();
    const res = await post(
      `/users/${account.userId}/change-password`,
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
      { token: account.token, language: 'hy' },
    );
    expect(res.status).toBe(200);

    const { subject, body } = await waitForNotice(account.email, 1);
    expect(subject).toBe('Ձեր Desavii գաղտնաբառը փոխվել է');
    expect(body.match(/https?:\S+/g)).toEqual([
      `${config.webAppUrl}/hy/auth/forgot-password`,
      `${config.webAppUrl}/hy/contact`,
      // The signature every email ends with.
      `${config.webAppUrl}/hy`,
    ]);
    expect(body).not.toContain(PASSWORD);
    expect(body).not.toContain(NEW_PASSWORD);
  });

  test('a refused change sends nothing', async () => {
    const account = await createAccount();
    const res = await post(
      `/users/${account.userId}/change-password`,
      { currentPassword: 'not the password', newPassword: NEW_PASSWORD },
      { token: account.token },
    );
    expect(res.status).toBe(401);
    await delay(NOTICE_POLL_MS);
    expect(await noticesTo(account.email)).toHaveLength(0);
  });

  test('a reset password, in the language saved in the profile', async () => {
    const account = await createAccount();
    await getMysqlPool().query(
      "UPDATE users SET preferred_language_id = (SELECT id FROM languages WHERE code = 'ru') WHERE id = ?",
      [account.userId],
    );
    await post('/auth/password-reset/request', { email: account.email });
    let link;
    const deadline = Date.now() + NOTICE_DEADLINE_MS;
    /* eslint-disable no-await-in-loop -- polling is the point */
    while (!link && Date.now() < deadline) {
      await delay(NOTICE_POLL_MS);
      const { body } = (await readEmails(account.email)).at(-1);
      link = body.match(/reset-password\/([\w-]+)/);
    }
    /* eslint-enable no-await-in-loop */
    const res = await post('/auth/password-reset/confirm', {
      token: link[1],
      newPassword: NEW_PASSWORD,
    });
    expect(res.status).toBe(200);

    const { subject, body } = await waitForNotice(account.email, 1);
    expect(subject).toBe('Пароль Desavii сброшен');
    expect(body).toContain('/ru/auth/forgot-password');
  });

  test('two-factor authentication turned on, replaced, given new codes and turned off', async () => {
    const account = await createAccount();
    const { token, email } = account;

    const first = await enableTwoFactor(account);
    expect((await waitForNotice(email, 1)).subject).toBe(
      'Two-factor authentication is on',
    );

    const second = await enableTwoFactor(account, {
      recovery_code: first.recoveryCodes[0],
    });
    expect((await waitForNotice(email, 2)).subject).toBe(
      'Your authenticator app was changed',
    );

    const renewed = await post(
      '/auth/two-factor/recovery-codes',
      { password: PASSWORD, recovery_code: second.recoveryCodes[0] },
      { token },
    );
    expect((await waitForNotice(email, 3)).subject).toBe(
      'New recovery codes were created',
    );

    const [code] = renewed.body.data.recovery_codes;
    await post(
      '/auth/two-factor/disable',
      { password: PASSWORD, recovery_code: code },
      { token },
    );
    expect((await waitForNotice(email, 4)).subject).toBe(
      'Two-factor authentication is off',
    );

    const sent = JSON.stringify(await noticesTo(email));
    [
      first.secret,
      second.secret,
      ...first.recoveryCodes,
      ...second.recoveryCodes,
      ...renewed.body.data.recovery_codes,
    ].forEach((secret) => expect(sent).not.toContain(secret));
  });

  test('notices are not counted by the hourly email limit', async () => {
    const account = await createAccount();
    const passwords = [
      PASSWORD,
      ...[1, 2, 3, 4, 5, 6].map((n) => `Notice river ${n} synthetic`),
    ];
    for (let step = 1; step < passwords.length; step += 1) {
      // eslint-disable-next-line no-await-in-loop -- each change needs the password before it
      const res = await post(
        `/users/${account.userId}/change-password`,
        {
          currentPassword: passwords[step - 1],
          newPassword: passwords[step],
        },
        { token: account.token },
      );
      expect(res.status).toBe(200);
    }
    await waitForNotice(account.email, passwords.length - 1);
  });
});

test('the address of an account cannot be changed through its profile', async () => {
  const account = await createAccount();
  const res = await request(app)
    .patch(`${API}/users/${account.userId}`)
    .set('Authorization', `Bearer ${account.token}`)
    .send({ firstName: 'Changed', email: 'someone-else@example.test' });
  expect(res.status).toBe(200);
  expect(res.body.data).toMatchObject({
    first_name: 'Changed',
    email: account.email,
    is_email_verified: true,
  });
});

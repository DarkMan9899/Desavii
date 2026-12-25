/**
 * Phase 1.2 — registration hardening, through the real Express app and the
 * real MySQL schema (D03/D07/D24/D27): one account per address however it
 * is cased or spaced and however many confirmations race for it; a new
 * account is always an ACTIVE CUSTOMER with a verified address and no
 * company membership, whatever else the request body claims; Armenian and
 * Cyrillic names are stored exactly; every invalid field is reported field
 * by field. What the emailed link guarantees is `emailVerification.test.js`.
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app from '../../../src/app.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { readLinkToken, registerAccount } from '../helpers/registerAccount.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';

const PASSWORD = 'Synthetic!Pass2026';
// `EmailSendLimiter` allows five emails per address and hour.
const CONCURRENT_REQUESTS = 5;

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

function uniqueEmail(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}@example.test`;
}

function register(body) {
  return request(app).post('/api/v1/auth/register').send(body);
}

function confirm(token) {
  return request(app)
    .post('/api/v1/auth/register/confirm')
    .send({ token, password: PASSWORD });
}

async function accountState(normalizedEmail) {
  const pool = getMysqlPool();
  const [users] = await pool.query(
    `SELECT u.id, u.first_name, u.last_name, u.is_email_verified, u.email_verified_at, s.code AS status
       FROM users u JOIN user_statuses s ON s.id = u.status_id
      WHERE u.normalized_email = ? AND u.deleted_at IS NULL`,
    [normalizedEmail],
  );
  if (users.length !== 1) return { accounts: users.length };
  const [{ id }] = users;
  const [roles] = await pool.query(
    'SELECT r.code FROM role_user ru JOIN roles r ON r.id = ru.role_id WHERE ru.user_id = ? ORDER BY r.code',
    [id],
  );
  const [[memberships]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM partners WHERE owner_user_id = ?) AS ownedCompanies,
       (SELECT COUNT(*) FROM partner_employees WHERE user_id = ?) AS employeeMemberships,
       (SELECT COUNT(*) FROM manager_companies WHERE manager_user_id = ?) AS managedCompanies`,
    [id, id, id],
  );
  return {
    accounts: 1,
    user: users[0],
    roles: roles.map((row) => row.code),
    memberships: {
      ownedCompanies: Number(memberships.ownedCompanies),
      employeeMemberships: Number(memberships.employeeMemberships),
      managedCompanies: Number(memberships.managedCompanies),
    },
  };
}

const NO_MEMBERSHIPS = {
  ownedCompanies: 0,
  employeeMemberships: 0,
  managedCompanies: 0,
};

describe('POST /auth/register — one account per address', () => {
  test('simultaneous confirmations of one address create exactly one account; every other one gets 409 EMAIL_ALREADY_EXISTS', async () => {
    const email = uniqueEmail('p12-race');
    const tokens = [];
    for (let index = 0; index < CONCURRENT_REQUESTS; index += 1) {
      // eslint-disable-next-line no-await-in-loop -- each link is read from the newest email
      await register({
        email,
        password: PASSWORD,
        firstName: 'Race',
        lastName: 'Test',
      });
      // eslint-disable-next-line no-await-in-loop -- as above
      tokens.push(await readLinkToken(email));
    }

    const responses = await Promise.all(tokens.map(confirm));

    const created = responses.filter((res) => res.status === 201);
    const rejected = responses.filter((res) => res.status !== 201);
    expect(created).toHaveLength(1);
    expect(rejected).toHaveLength(CONCURRENT_REQUESTS - 1);
    rejected.forEach((res) => {
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
    });

    const state = await accountState(email);
    expect(state.accounts).toBe(1);
    expect(state.roles).toEqual(['CUSTOMER']);
  });

  test('one link confirmed several times at once creates one account', async () => {
    const email = uniqueEmail('p12-double');
    await register({
      email,
      password: PASSWORD,
      firstName: 'Double',
      lastName: 'Click',
    });
    const token = await readLinkToken(email);

    const responses = await Promise.all([confirm(token), confirm(token)]);

    expect(responses.map((res) => res.status).sort()).toEqual([201, 404]);
    expect((await accountState(email)).accounts).toBe(1);
  });

  test('the same address in another case or with surrounding spaces is the same account', async () => {
    const email = uniqueEmail('p12-case');
    const fields = { password: PASSWORD, firstName: 'Case', lastName: 'Test' };
    expect((await registerAccount(app, { ...fields, email })).status).toBe(201);

    const res = await register({
      ...fields,
      email: `  ${email.toUpperCase()}  `,
    });

    expect(res.status).toBe(202);
    expect(await readLinkToken(email)).toBeNull();
    expect((await accountState(email)).accounts).toBe(1);
  });
});

describe('POST /auth/register — default account, never more', () => {
  test('roles, companies, status and verification sent in the body are ignored: the account is an ACTIVE CUSTOMER with no membership, verified only by its link', async () => {
    const email = uniqueEmail('p12-inject');
    const res = await registerAccount(app, {
      email,
      password: PASSWORD,
      firstName: 'Inject',
      lastName: 'Test',
      roles: [
        'ADMIN',
        'SUPER_ADMIN',
        'MODERATOR',
        'SUPPORT',
        'MANAGER',
        'MARKETING',
      ],
      role: 'ADMIN',
      roleCode: 'SUPER_ADMIN',
      roleIds: [1, 2, 3, 4, 5],
      isAdmin: true,
      partnerId: 1,
      companyId: 1,
      partnerships: [{ partner_id: 1, role: 'OWNER' }],
      employeeRole: 'BOOKING_MANAGER',
      managerCompanies: [1],
      status: 'SUSPENDED',
      statusId: 2,
      isEmailVerified: true,
      is_email_verified: 1,
      emailVerifiedAt: '2020-01-01T00:00:00Z',
    });

    expect(res.status).toBe(201);
    const auth = { Authorization: `Bearer ${res.body.data.access_token}` };
    const me = await request(app).get('/api/v1/auth/me').set(auth);
    expect(me.body.data.roles).toEqual(['CUSTOMER']);
    expect(me.body.data.user.is_email_verified).toBe(true);
    const mine = await request(app).get('/api/v1/partners/mine').set(auth);
    expect(mine.status).toBe(200);
    expect(mine.body.data).toEqual([]);

    const state = await accountState(email);
    expect(state.roles).toEqual(['CUSTOMER']);
    expect(state.user.status).toBe('ACTIVE');
    expect(state.user.is_email_verified).toBe(1);
    expect(state.user.email_verified_at.getFullYear()).toBe(
      new Date().getFullYear(),
    );
    expect(state.memberships).toEqual(NO_MEMBERSHIPS);
  });

  test.each(['en', 'hy', 'ru'])(
    'an account confirmed on the %s site gets its later emails in that language',
    async (locale) => {
      const email = uniqueEmail(`language-${locale}`);
      await register({
        email,
        password: PASSWORD,
        firstName: 'Ani',
        lastName: 'Test',
      });
      const token = await readLinkToken(email);
      const confirmed = await confirm(token).set('Accept-Language', locale);
      expect(confirmed.status).toBe(201);

      const [[stored]] = await getMysqlPool().query(
        `SELECT l.code FROM users u
           JOIN languages l ON l.id = u.preferred_language_id
          WHERE u.normalized_email = ?`,
        [email],
      );
      expect(stored).toEqual({ code: locale });
    },
  );

  test('the new account cannot reach a privileged workspace API', async () => {
    const res = await registerAccount(app, {
      email: uniqueEmail('p12-noaccess'),
      password: PASSWORD,
      firstName: 'No',
      lastName: 'Access',
      roles: ['ADMIN'],
    });
    const auth = { Authorization: `Bearer ${res.body.data.access_token}` };

    const adminUsers = await request(app).get('/api/v1/users').set(auth);

    expect(adminUsers.status).toBe(403);
  });

  test('Armenian and Cyrillic names (with hyphens) and a formatted phone are stored exactly as entered', async () => {
    const email = uniqueEmail('p12-names');
    const res = await registerAccount(app, {
      email,
      password: PASSWORD,
      firstName: '  Անի  ',
      lastName: 'Սարգսյան-Щербакова',
      phone: ' +374 10 123456 ',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.first_name).toBe('Անի');
    expect(res.body.data.user.last_name).toBe('Սարգսյան-Щербакова');
    expect(res.body.data.user.phone).toBe('+374 10 123456');
    const state = await accountState(email);
    expect(state.user.first_name).toBe('Անի');
    expect(state.user.last_name).toBe('Սարգսյան-Щербакова');
  });

  test('the registered credentials log in, whatever the email case, with the same CUSTOMER role', async () => {
    const email = uniqueEmail('p12-login');
    await registerAccount(app, {
      email,
      password: PASSWORD,
      firstName: 'Ёлка',
      lastName: 'Тест',
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: email.toUpperCase(), password: PASSWORD });

    expect(res.status).toBe(200);
    const me = await request(app)
      .get('/api/v1/auth/me')
      .set({ Authorization: `Bearer ${res.body.data.access_token}` });
    expect(me.body.data.roles).toEqual(['CUSTOMER']);
  });
});

describe('POST /auth/register — field-by-field validation when the web form is bypassed', () => {
  function fields(res) {
    return res.body.error.details.map(
      ({ field, issue }) => `${field}:${issue}`,
    );
  }

  test('an empty body names every required field', async () => {
    const res = await register({});

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(fields(res)).toEqual([
      'body.email:invalid_type',
      'body.password:invalid_type',
      'body.firstName:invalid_type',
      'body.lastName:invalid_type',
    ]);
  });

  test('an email longer than the column allows is a field error, not a database error', async () => {
    const res = await register({
      email: `${'a'.repeat(250)}@example.test`,
      password: PASSWORD,
      firstName: 'Long',
      lastName: 'Email',
    });

    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual([
      { field: 'body.email', issue: 'too_big', maximum: 255, type: 'string' },
    ]);
  });

  test.each([
    [
      'an invalid email',
      { email: 'not-an-email' },
      ['body.email:invalid_string'],
    ],
    ['a short password', { password: 'short' }, ['body.password:too_small']],
    [
      'a common password',
      { password: '1q2w3e4r5t6y7u8i9o0p' },
      ['body.password:password_too_common'],
    ],
    [
      'whitespace-only names',
      { firstName: '   ', lastName: ' ' },
      ['body.firstName:too_small', 'body.lastName:too_small'],
    ],
    [
      'a name over 100 characters',
      { firstName: 'x'.repeat(101) },
      ['body.firstName:too_big'],
    ],
    ['a phone under 3 characters', { phone: '12' }, ['body.phone:too_small']],
    [
      'a phone over 30 characters',
      { phone: '1'.repeat(31) },
      ['body.phone:too_big'],
    ],
    [
      'wrong value types',
      { email: 42, password: true, firstName: ['x'], lastName: { a: 1 } },
      [
        'body.email:invalid_type',
        'body.password:invalid_type',
        'body.firstName:invalid_type',
        'body.lastName:invalid_type',
      ],
    ],
  ])(
    'rejects %s with 422 and the exact field issues',
    async (_name, override, expected) => {
      const email = uniqueEmail('p12-invalid');
      const res = await register({
        email,
        password: PASSWORD,
        firstName: 'Valid',
        lastName: 'Name',
        ...override,
      });

      expect(res.status).toBe(422);
      expect(fields(res)).toEqual(expected);
      expect((await accountState(email)).accounts).toBe(0);
    },
  );
});

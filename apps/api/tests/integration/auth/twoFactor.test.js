/**
 * Phase 1.8 (D07): two-factor authentication over real HTTP and MySQL —
 * mandatory for Admin, Super Admin and Moderator, optional for everyone
 * else, and impossible to walk around through the API.
 */

import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  describe,
  test,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
} from '@jest/globals';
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
import { issueSetupCode, twoFactorCode } from '../helpers/signIn.js';

const AUTH = '/api/v1/auth';
const PASSWORD = 'Synthetic mountain pass 41';
const STEP_MS = 30_000;
const MAX_ATTEMPTS = 5;
const WRONG_CODE = '000000';
const SETUP_CODE = /Setup code \(shown only once\): ([\w-]+)/;
const COMMANDS = new URL(
  '../../../src/infrastructure/database/cli/',
  import.meta.url,
);

const execFileAsync = promisify(execFile);

function send(method, path, { token, body, web = false } = {}) {
  const req = request(app)[method](`${AUTH}${path}`);
  if (token) req.set('Authorization', `Bearer ${token}`);
  if (web) req.set('X-Client', 'web');
  return body ? req.send(body) : req;
}

function post(path, body, options = {}) {
  return send('post', path, { ...options, body });
}

function query(sql, params) {
  return getMysqlPool().query(sql, params);
}

/** A new account; `roles` are added to its CUSTOMER role. */
async function createAccount(roles = []) {
  const email = `two-factor-${randomUUID()}@example.test`;
  const res = await registerAccount(app, {
    email,
    password: PASSWORD,
    firstName: 'Two',
    lastName: 'Factor',
  });
  const userId = res.body.data.user.id;
  await Promise.all(
    roles.map((role) =>
      query(
        'INSERT INTO role_user (user_id, role_id) SELECT ?, id FROM roles WHERE code = ?',
        [userId, role],
      ),
    ),
  );
  return { email, userId, accessToken: res.body.data.access_token };
}

async function login(email) {
  const res = await post('/login', { email, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.data;
}

/** Lets the next sign-in reuse the current 30 seconds; see `helpers/signIn.js`. */
function forgetUsedCode(userId) {
  return query(
    'UPDATE user_two_factor SET last_used_step = NULL WHERE user_id = ?',
    [userId],
  );
}

function startEnrollment(challenge, setupCode) {
  return post('/two-factor/enrollment/start', {
    challenge_token: challenge,
    setup_code: setupCode,
  });
}

function runCommand(file, ...args) {
  return execFileAsync(
    process.execPath,
    [fileURLToPath(new URL(file, COMMANDS)), ...args],
    { env: { ...process.env, NODE_OPTIONS: '' } },
  );
}

/** Enrolls a privileged account at sign-in, with an operator's setup code. */
async function enrollAtLogin(account) {
  const setupCode = await issueSetupCode(account.email);
  const { challenge_token: challenge } = await login(account.email);
  const started = await startEnrollment(challenge, setupCode);
  const { secret } = started.body.data;
  const confirmed = await post('/two-factor/enrollment/confirm', {
    challenge_token: challenge,
    code: twoFactorCode(secret),
  });
  expect(confirmed.status).toBe(200);
  return {
    secret,
    recoveryCodes: confirmed.body.data.recovery_codes,
    accessToken: confirmed.body.data.access_token,
  };
}

/** Turns two-factor authentication on from the settings of a signed-in account. */
async function enableInSettings(token, credentials = {}) {
  const setup = await post(
    '/two-factor/setup',
    { password: PASSWORD, ...credentials },
    { token },
  );
  expect(setup.status).toBe(200);
  const { secret, challenge_token: challenge } = setup.body.data;
  const confirmed = await post(
    '/two-factor/setup/confirm',
    { challenge_token: challenge, code: twoFactorCode(secret) },
    { token },
  );
  expect(confirmed.status).toBe(200);
  return { secret, recoveryCodes: confirmed.body.data.recovery_codes };
}

function expectNoSession(res) {
  expect(JSON.stringify(res.body)).not.toMatch(/access_token|refresh_token/);
  expect(res.headers['set-cookie']).toBeUndefined();
}

function expectError(res, status, code) {
  expect({ status: res.status, code: res.body.error?.code }).toEqual({
    status,
    code,
  });
  expectNoSession(res);
}

async function countSessions(userId) {
  const [[row]] = await query(
    'SELECT COUNT(*) AS total FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL',
    [userId],
  );
  return row.total;
}

beforeAll(async () => {
  await up();
  await seedAll();
});

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('mandatory two-factor authentication', () => {
  test.each([['ADMIN'], ['SUPER_ADMIN'], ['MODERATOR']])(
    '%s: the password alone gives an enrollment step and no session',
    async (role) => {
      const account = await createAccount([role]);
      const before = await countSessions(account.userId);

      const res = await post(
        '/login',
        { email: account.email, password: PASSWORD },
        { web: true },
      );

      expect(res.status).toBe(200);
      expect(Object.keys(res.body.data).sort()).toEqual([
        'challenge_token',
        'expires_at',
        'next_step',
      ]);
      expect(res.body.data.next_step).toBe('TWO_FACTOR_ENROLLMENT');
      expect(res.headers['cache-control']).toBe('no-store');
      expectNoSession(res);
      expect(await countSessions(account.userId)).toBe(before);
    },
  );

  test('enrolling completes the sign-in, gives ten recovery codes, and the next login asks for a code', async () => {
    const account = await createAccount(['ADMIN']);
    const { accessToken, recoveryCodes, secret } = await enrollAtLogin(account);

    expect(new Set(recoveryCodes).size).toBe(10);
    const me = await send('get', '/me', { token: accessToken });
    expect(me.status).toBe(200);

    const next = await login(account.email);
    expect(next.next_step).toBe('TWO_FACTOR_VERIFICATION');
    await forgetUsedCode(account.userId);
    const verified = await post(
      '/two-factor/verify',
      { challenge_token: next.challenge_token, code: twoFactorCode(secret) },
      { web: true },
    );
    expect(verified.status).toBe(200);
    const signedIn = await send('get', '/me', {
      token: verified.body.data.access_token,
    });
    expect(signedIn.body.data.roles).toContain('ADMIN');
    expect(verified.headers['set-cookie'].join()).toContain('refresh_token=');
  });

  test('an ordinary session of an account that becomes privileged stops working until the second factor is passed', async () => {
    const account = await createAccount();
    expect(
      (await send('get', '/me', { token: account.accessToken })).status,
    ).toBe(200);
    await query(
      "INSERT INTO role_user (user_id, role_id) SELECT ?, id FROM roles WHERE code = 'MODERATOR'",
      [account.userId],
    );

    expectError(
      await send('get', '/me', { token: account.accessToken }),
      401,
      'UNAUTHENTICATED',
    );
  });

  test('refreshing such a session ends it instead of renewing it', async () => {
    const account = await createAccount();
    const { refresh_token: refreshToken } = await login(account.email);
    await query(
      "INSERT INTO role_user (user_id, role_id) SELECT ?, id FROM roles WHERE code = 'ADMIN'",
      [account.userId],
    );

    expectError(
      await post('/refresh', { refresh_token: refreshToken }),
      401,
      'INVALID_REFRESH_TOKEN',
    );
    const [[row]] = await query(
      "SELECT COUNT(*) AS total FROM user_sessions WHERE user_id = ? AND revoked_reason = 'TWO_FACTOR_REQUIRED'",
      [account.userId],
    );
    expect(row.total).toBe(1);
  });

  test('a challenge token is not a session: no protected route accepts it', async () => {
    const account = await createAccount(['SUPER_ADMIN']);
    const { challenge_token: token } = await login(account.email);
    const attempts = await Promise.all([
      send('get', '/me', { token }),
      send('get', '/two-factor', { token }),
      send('get', '/sessions', { token }),
      post('/two-factor/setup', { password: PASSWORD }, { token }),
      request(app)
        .get('/api/v1/admin/audit-logs')
        .set('Authorization', `Bearer ${token}`),
    ]);
    attempts.forEach((res) => expectError(res, 401, 'UNAUTHENTICATED'));
  });

  test('cannot be turned off, whatever is presented', async () => {
    const account = await createAccount(['MODERATOR']);
    const { accessToken, recoveryCodes } = await enrollAtLogin(account);

    const res = await post(
      '/two-factor/disable',
      { password: PASSWORD, recovery_code: recoveryCodes[0] },
      { token: accessToken },
    );

    expectError(res, 403, 'TWO_FACTOR_MANDATORY');
    const status = await send('get', '/two-factor', { token: accessToken });
    expect(status.body.data).toMatchObject({
      is_enabled: true,
      is_mandatory: true,
      recovery_codes_remaining: 10,
    });
  });
});

describe('sign-in challenges', () => {
  let account;
  let secret;
  let recoveryCodes;

  beforeAll(async () => {
    account = await createAccount(['ADMIN']);
    ({ secret, recoveryCodes } = await enrollAtLogin(account));
  });

  beforeEach(async () => {
    await query(
      'UPDATE user_two_factor SET last_used_step = NULL, failed_attempts = 0, locked_until = NULL WHERE user_id = ?',
      [account.userId],
    );
  });

  function verify(challengeToken, factor) {
    return post('/two-factor/verify', {
      challenge_token: challengeToken,
      ...factor,
    });
  }

  test('a wrong code is refused and leaves the challenge open for the right one', async () => {
    const { challenge_token: token } = await login(account.email);
    expectError(
      await verify(token, { code: WRONG_CODE }),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
    expect((await verify(token, { code: twoFactorCode(secret) })).status).toBe(
      200,
    );
  });

  test('codes from the future or two steps old are refused', async () => {
    const { challenge_token: token } = await login(account.email);
    const now = Date.now();
    expectError(
      await verify(token, { code: twoFactorCode(secret, now + 2 * STEP_MS) }),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
    expectError(
      await verify(token, { code: twoFactorCode(secret, now - 3 * STEP_MS) }),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
  });

  test('after five wrong codes the challenge is spent, even for the right code', async () => {
    const { challenge_token: token } = await login(account.email);
    const codes = [];
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      // eslint-disable-next-line no-await-in-loop -- attempts are consecutive
      const res = await verify(token, { code: WRONG_CODE });
      codes.push(res.body.error.code);
    }
    expect(codes).toEqual([
      ...Array(MAX_ATTEMPTS - 1).fill('TWO_FACTOR_CODE_INVALID'),
      'TWO_FACTOR_ATTEMPTS_EXCEEDED',
    ]);
    expectError(
      await verify(token, { code: twoFactorCode(secret) }),
      401,
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
  });

  test('an expired challenge is refused with the right code', async () => {
    const { challenge_token: token } = await login(account.email);
    await query(
      'UPDATE two_factor_challenges SET expires_at = ? WHERE user_id = ?',
      [new Date(Date.now() - 1000), account.userId],
    );
    expectError(
      await verify(token, { code: twoFactorCode(secret) }),
      401,
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
  });

  test('a used challenge and a used code cannot be replayed', async () => {
    const first = await login(account.email);
    const code = twoFactorCode(secret);
    expect((await verify(first.challenge_token, { code })).status).toBe(200);

    expectError(
      await verify(first.challenge_token, { code }),
      401,
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
    const second = await login(account.email);
    expectError(
      await verify(second.challenge_token, { code }),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
  });

  test('two answers at the same moment open one session', async () => {
    const before = await countSessions(account.userId);
    const [a, b] = [await login(account.email), await login(account.email)];
    const code = twoFactorCode(secret);

    const results = await Promise.all([
      verify(a.challenge_token, { code }),
      verify(a.challenge_token, { code }),
      verify(b.challenge_token, { code }),
    ]);

    expect(results.filter((res) => res.status === 200)).toHaveLength(1);
    expect(await countSessions(account.userId)).toBe(before + 1);
  });

  test('a recovery code signs in once, in any typing', async () => {
    const first = await login(account.email);
    const typed = recoveryCodes[0].toLowerCase().replaceAll('-', ' ');
    const accepted = await verify(first.challenge_token, {
      recovery_code: typed,
    });
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.recovery_codes_remaining).toBe(9);

    const second = await login(account.email);
    expectError(
      await verify(second.challenge_token, { recovery_code: recoveryCodes[0] }),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
  });

  test('the same recovery code used twice at once works once', async () => {
    const [a, b] = [await login(account.email), await login(account.email)];
    const results = await Promise.all(
      [a, b].map((challenge) =>
        verify(challenge.challenge_token, { recovery_code: recoveryCodes[1] }),
      ),
    );
    expect(results.map((res) => res.status).sort()).toEqual([200, 401]);
  });

  test('ten wrong codes in a row lock the authenticator across challenges; a recovery code still works', async () => {
    for (let round = 0; round < 2; round += 1) {
      // eslint-disable-next-line no-await-in-loop -- attempts are consecutive
      const { challenge_token: token } = await login(account.email);
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
        // eslint-disable-next-line no-await-in-loop -- attempts are consecutive
        await verify(token, { code: WRONG_CODE });
      }
    }
    const { challenge_token: token } = await login(account.email);
    expectError(
      await verify(token, { code: twoFactorCode(secret) }),
      423,
      'TWO_FACTOR_LOCKED',
    );
    expect(
      (await verify(token, { recovery_code: recoveryCodes[2] })).status,
    ).toBe(200);
  });

  test('a code challenge cannot be used to enroll a new authenticator', async () => {
    const { challenge_token: token } = await login(account.email);
    expectError(
      await startEnrollment(token, recoveryCodes[3]),
      401,
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
    expectError(
      await post('/two-factor/enrollment/confirm', {
        challenge_token: token,
        code: twoFactorCode(secret),
      }),
      401,
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
  });

  test('a suspension between the two steps stops the sign-in', async () => {
    const { challenge_token: token } = await login(account.email);
    await query(
      "UPDATE users SET status_id = (SELECT id FROM user_statuses WHERE code = 'SUSPENDED') WHERE id = ?",
      [account.userId],
    );
    const res = await verify(token, { code: twoFactorCode(secret) });
    await query(
      "UPDATE users SET status_id = (SELECT id FROM user_statuses WHERE code = 'ACTIVE') WHERE id = ?",
      [account.userId],
    );
    expectError(res, 403, 'ACCOUNT_SUSPENDED');
  });

  test('failures are recorded without the code that was typed', async () => {
    const { challenge_token: token } = await login(account.email);
    await verify(token, { code: '123321' });
    const [[entry]] = await query(
      "SELECT * FROM audit_logs WHERE action = 'auth.two_factor_failed' AND target_id = ? ORDER BY id DESC LIMIT 1",
      [account.userId],
    );
    expect(entry).toBeDefined();
    expect(JSON.stringify(entry)).not.toContain('123321');
    const [[history]] = await query(
      'SELECT success FROM login_history WHERE user_id = ? ORDER BY id DESC LIMIT 1',
      [account.userId],
    );
    expect(Boolean(history.success)).toBe(false);
  });

  test.each([
    ['neither factor', {}],
    ['both factors', { code: '123456', recovery_code: 'ABCD' }],
    ['letters in the code', { code: 'abcdef' }],
  ])('rejects %s as invalid input', async (_name, factor) => {
    const res = await verify('any-token', factor);
    expect(res.status).toBe(422);
  });
});

describe('enrollment at sign-in', () => {
  test('reopening the screen shows the same secret; a wrong code activates nothing', async () => {
    const account = await createAccount(['ADMIN']);
    const setupCode = await issueSetupCode(account.email);
    const { challenge_token: challenge } = await login(account.email);
    const start = () => startEnrollment(challenge, setupCode);
    const [first, second] = [await start(), await start()];
    expect(second.body.data).toEqual(first.body.data);
    expect(first.headers['cache-control']).toBe('no-store');

    expectError(
      await post('/two-factor/enrollment/confirm', {
        challenge_token: challenge,
        code: WRONG_CODE,
      }),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
    expect((await login(account.email)).next_step).toBe(
      'TWO_FACTOR_ENROLLMENT',
    );
  });

  test('when two enrollments of one account race, only the first authenticator counts', async () => {
    const account = await createAccount(['ADMIN']);
    const setupCode = await issueSetupCode(account.email);
    const challenges = [await login(account.email), await login(account.email)];
    const secrets = await Promise.all(
      challenges.map(async ({ challenge_token: challenge }) => {
        const res = await startEnrollment(challenge, setupCode);
        return res.body.data.secret;
      }),
    );
    const results = await Promise.all(
      challenges.map(({ challenge_token: challenge }, index) =>
        post('/two-factor/enrollment/confirm', {
          challenge_token: challenge,
          code: twoFactorCode(secrets[index]),
        }),
      ),
    );
    expect(results.map((res) => res.status).sort()).toEqual([200, 401]);
    const [factors] = await query(
      'SELECT user_id FROM user_two_factor WHERE user_id = ?',
      [account.userId],
    );
    expect(factors).toHaveLength(1);
  });

  test('neither the secret nor recovery codes are stored readable', async () => {
    const account = await createAccount(['ADMIN']);
    const { secret, recoveryCodes } = await enrollAtLogin(account);
    const [factor] = await query(
      'SELECT * FROM user_two_factor WHERE user_id = ?',
      [account.userId],
    );
    const [codes] = await query(
      'SELECT * FROM two_factor_recovery_codes WHERE user_id = ?',
      [account.userId],
    );
    const [audit] = await query(
      'SELECT * FROM audit_logs WHERE target_id = ? AND target_type = "user"',
      [account.userId],
    );
    const stored = JSON.stringify([factor, codes, audit]).toUpperCase();
    expect(codes).toHaveLength(10);
    [secret, ...recoveryCodes, recoveryCodes[0].replaceAll('-', '')].forEach(
      (value) => expect(stored).not.toContain(value.toUpperCase()),
    );
  });
});

describe('optional two-factor authentication', () => {
  test('is off by default; once on, signing in needs it, and it can be turned off', async () => {
    const account = await createAccount();
    const direct = await login(account.email);
    expect(direct.access_token).toEqual(expect.any(String));
    const token = direct.access_token;
    const { secret, recoveryCodes } = await enableInSettings(token);

    expect((await login(account.email)).next_step).toBe(
      'TWO_FACTOR_VERIFICATION',
    );
    await forgetUsedCode(account.userId);
    const disabled = await post(
      '/two-factor/disable',
      { password: PASSWORD, code: twoFactorCode(secret) },
      { token },
    );
    expect(disabled.status).toBe(200);
    expect((await login(account.email)).access_token).toEqual(
      expect.any(String),
    );
    const [codes] = await query(
      'SELECT id FROM two_factor_recovery_codes WHERE user_id = ?',
      [account.userId],
    );
    expect(codes).toHaveLength(0);
    expect(recoveryCodes).toHaveLength(10);
  });

  test('turning it on keeps this session and ends the others', async () => {
    const account = await createAccount();
    const other = await login(account.email);
    const mine = await login(account.email);
    await enableInSettings(mine.access_token);

    expect(
      (await send('get', '/me', { token: mine.access_token })).status,
    ).toBe(200);
    expectError(
      await send('get', '/me', { token: other.access_token }),
      401,
      'UNAUTHENTICATED',
    );
  });

  test('setup needs the password, and a wrong one counts towards the login lockout', async () => {
    const account = await createAccount();
    const wrong = () =>
      post(
        '/two-factor/setup',
        { password: 'not the password' },
        { token: account.accessToken },
      );
    expectError(await wrong(), 401, 'INVALID_CREDENTIALS');
    for (let attempt = 0; attempt < 9; attempt += 1) {
      // eslint-disable-next-line no-await-in-loop -- attempts are consecutive
      await wrong();
    }
    expect((await wrong()).status).toBe(423);
  });

  test('another session of the same account cannot confirm a setup it did not start', async () => {
    const account = await createAccount();
    const other = await login(account.email);
    const setup = await post(
      '/two-factor/setup',
      { password: PASSWORD },
      { token: account.accessToken },
    );
    expectError(
      await post(
        '/two-factor/setup/confirm',
        {
          challenge_token: setup.body.data.challenge_token,
          code: twoFactorCode(setup.body.data.secret),
        },
        { token: other.access_token },
      ),
      401,
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
  });
});

describe('managing the second factor', () => {
  test('replacing the authenticator needs the current factor; the old one works until the new one is confirmed', async () => {
    const account = await createAccount(['ADMIN']);
    const { secret, recoveryCodes, accessToken } = await enrollAtLogin(account);

    expectError(
      await post(
        '/two-factor/setup',
        { password: PASSWORD },
        { token: accessToken },
      ),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
    const setup = await post(
      '/two-factor/setup',
      { password: PASSWORD, recovery_code: recoveryCodes[0] },
      { token: accessToken },
    );
    expect(setup.status).toBe(200);

    await forgetUsedCode(account.userId);
    const { challenge_token: stillOld } = await login(account.email);
    expect(
      (
        await post('/two-factor/verify', {
          challenge_token: stillOld,
          code: twoFactorCode(secret),
        })
      ).status,
    ).toBe(200);

    const { secret: newSecret, challenge_token: challenge } = setup.body.data;
    const confirmed = await post(
      '/two-factor/setup/confirm',
      { challenge_token: challenge, code: twoFactorCode(newSecret) },
      { token: accessToken },
    );
    expect(confirmed.status).toBe(200);

    await forgetUsedCode(account.userId);
    const { challenge_token: token } = await login(account.email);
    expectError(
      await post('/two-factor/verify', {
        challenge_token: token,
        code: twoFactorCode(secret),
      }),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
    expectError(
      await post('/two-factor/verify', {
        challenge_token: token,
        recovery_code: recoveryCodes[1],
      }),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
    expect(
      (
        await post('/two-factor/verify', {
          challenge_token: token,
          code: twoFactorCode(newSecret),
        })
      ).status,
    ).toBe(200);
  });

  test('new recovery codes need password and factor, and replace the earlier ones', async () => {
    const account = await createAccount();
    const { recoveryCodes } = await enableInSettings(account.accessToken);
    const regenerate = (body) =>
      post('/two-factor/recovery-codes', body, { token: account.accessToken });

    expectError(
      await regenerate({
        password: 'not the password',
        recovery_code: recoveryCodes[0],
      }),
      401,
      'INVALID_CREDENTIALS',
    );
    expectError(
      await regenerate({ password: PASSWORD, code: WRONG_CODE }),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
    const renewed = await regenerate({
      password: PASSWORD,
      recovery_code: recoveryCodes[0],
    });
    expect(renewed.status).toBe(200);
    expect(renewed.body.data.recovery_codes).toHaveLength(10);

    const { challenge_token: token } = await login(account.email);
    expectError(
      await post('/two-factor/verify', {
        challenge_token: token,
        recovery_code: recoveryCodes[1],
      }),
      401,
      'TWO_FACTOR_CODE_INVALID',
    );
  });

  test('recovery codes and turning off are refused while it is off', async () => {
    const account = await createAccount();
    const body = { password: PASSWORD, code: '123456' };
    const token = account.accessToken;
    expectError(
      await post('/two-factor/recovery-codes', body, { token }),
      409,
      'TWO_FACTOR_NOT_ENABLED',
    );
    expectError(
      await post('/two-factor/disable', body, { token }),
      409,
      'TWO_FACTOR_NOT_ENABLED',
    );
  });

  test.each([
    ['get', '/two-factor'],
    ['post', '/two-factor/setup'],
    ['post', '/two-factor/setup/confirm'],
    ['post', '/two-factor/recovery-codes'],
    ['post', '/two-factor/disable'],
  ])('%s %s needs a session', async (method, path) => {
    expectError(await send(method, path), 401, 'UNAUTHENTICATED');
  });

  test('a password reset leaves the second factor in place', async () => {
    const account = await createAccount();
    await enableInSettings(account.accessToken);
    await query(
      "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, SHA2('reset-token', 256), ?)",
      [account.userId, new Date(Date.now() + STEP_MS)],
    );
    const newPassword = 'Another quiet valley 77';
    const reset = await post('/password-reset/confirm', {
      token: 'reset-token',
      newPassword,
    });
    expect(reset.status).toBe(200);
    const res = await post('/login', {
      email: account.email,
      password: newPassword,
    });
    expect(res.body.data.next_step).toBe('TWO_FACTOR_VERIFICATION');
  });
});

describe('the first authenticator of a privileged account needs an operator', () => {
  const PRIVILEGED = [['ADMIN'], ['SUPER_ADMIN'], ['MODERATOR']];

  function setCodeExpiry(userId, offsetMs) {
    return query(
      'UPDATE two_factor_setup_codes SET expires_at = ? WHERE user_id = ?',
      [new Date(Date.now() + offsetMs), userId],
    );
  }

  test.each(PRIVILEGED)(
    '%s: whoever knows only the password never sees a secret and activates nothing',
    async (role) => {
      const account = await createAccount([role]);
      const { challenge_token: challenge } = await login(account.email);

      const missing = await post('/two-factor/enrollment/start', {
        challenge_token: challenge,
      });
      expect(missing.status).toBe(422);
      const guessed = await startEnrollment(challenge, 'AAAA-AAAA-AAAA-AAAA');
      expectError(guessed, 401, 'TWO_FACTOR_SETUP_CODE_INVALID');
      [missing, guessed].forEach((res) =>
        expect(JSON.stringify(res.body)).not.toMatch(/otpauth|"secret"/),
      );
      expectError(
        await post('/two-factor/enrollment/confirm', {
          challenge_token: challenge,
          code: WRONG_CODE,
        }),
        401,
        'TWO_FACTOR_CHALLENGE_EXPIRED',
      );
      const [factors] = await query(
        'SELECT user_id FROM user_two_factor WHERE user_id = ?',
        [account.userId],
      );
      expect(factors).toHaveLength(0);
    },
  );

  test('a code of another account, an expired and a replaced one are refused alike', async () => {
    const account = await createAccount(['ADMIN']);
    const other = await createAccount(['ADMIN']);
    const foreign = await issueSetupCode(other.email);
    const replaced = await issueSetupCode(account.email);
    const current = await issueSetupCode(account.email);
    const { challenge_token: challenge } = await login(account.email);

    expectError(
      await startEnrollment(challenge, foreign),
      401,
      'TWO_FACTOR_SETUP_CODE_INVALID',
    );
    expectError(
      await startEnrollment(challenge, replaced),
      401,
      'TWO_FACTOR_SETUP_CODE_INVALID',
    );
    await setCodeExpiry(account.userId, -1000);
    expectError(
      await startEnrollment(challenge, current),
      401,
      'TWO_FACTOR_SETUP_CODE_INVALID',
    );
    await setCodeExpiry(account.userId, STEP_MS);
    expect((await startEnrollment(challenge, current)).status).toBe(200);
  });

  test('five wrong setup codes spend the challenge, even for the right one', async () => {
    const account = await createAccount(['MODERATOR']);
    const setupCode = await issueSetupCode(account.email);
    const { challenge_token: challenge } = await login(account.email);
    const codes = [];
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      // eslint-disable-next-line no-await-in-loop -- attempts are consecutive
      const res = await startEnrollment(challenge, 'wrong');
      codes.push(res.body.error.code);
    }
    expect(codes.at(-1)).toBe('TWO_FACTOR_ATTEMPTS_EXCEEDED');
    expectError(
      await startEnrollment(challenge, setupCode),
      401,
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
  });

  test('a new code cancels an enrollment begun with the earlier one', async () => {
    const account = await createAccount(['ADMIN']);
    const setupCode = await issueSetupCode(account.email);
    const { challenge_token: challenge } = await login(account.email);
    const started = await startEnrollment(challenge, setupCode);
    await issueSetupCode(account.email);
    expectError(
      await post('/two-factor/enrollment/confirm', {
        challenge_token: challenge,
        code: twoFactorCode(started.body.data.secret),
      }),
      401,
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
  });

  test('a reset password does not replace the setup code', async () => {
    const account = await createAccount(['ADMIN']);
    await query(
      'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, SHA2(?, 256), ?)',
      [account.userId, account.email, new Date(Date.now() + STEP_MS)],
    );
    const newPassword = 'Another quiet valley 78';
    await post('/password-reset/confirm', {
      token: account.email,
      newPassword,
    });
    const res = await post('/login', {
      email: account.email,
      password: newPassword,
    });
    expect(res.body.data.next_step).toBe('TWO_FACTOR_ENROLLMENT');
    expectError(
      await startEnrollment(res.body.data.challenge_token, 'guess'),
      401,
      'TWO_FACTOR_SETUP_CODE_INVALID',
    );
  });

  test('the command prints a working code once, stores only its hash and is audited', async () => {
    const account = await createAccount(['SUPER_ADMIN']);
    const preview = await runCommand(
      'issueTwoFactorSetupCode.js',
      '--email',
      account.email,
    );
    expect(preview.stdout).not.toMatch(SETUP_CODE);

    const { stdout, stderr } = await runCommand(
      'issueTwoFactorSetupCode.js',
      '--email',
      account.email,
      '--confirm',
    );
    const [, setupCode] = stdout.match(SETUP_CODE);
    expect((stdout + stderr).split(setupCode)).toHaveLength(2);
    const [stored] = await query(
      `SELECT CONCAT_WS('|', c.code_hash, HEX(c.code_salt), a.after_snapshot, a.actor_id) AS record, a.actor_id
       FROM two_factor_setup_codes c
       JOIN audit_logs a ON a.target_id = c.user_id AND a.action = 'auth.two_factor_setup_code_issued'
       WHERE c.user_id = ?`,
      [account.userId],
    );
    expect(stored).toHaveLength(1);
    expect(stored[0].actor_id).toBeNull();
    expect(stored[0].record).not.toContain(setupCode);

    const { challenge_token: challenge } = await login(account.email);
    const started = await startEnrollment(challenge, setupCode);
    const confirmed = await post('/two-factor/enrollment/confirm', {
      challenge_token: challenge,
      code: twoFactorCode(started.body.data.secret),
    });
    expect(confirmed.status).toBe(200);
    const [left] = await query(
      'SELECT user_id FROM two_factor_setup_codes WHERE user_id = ?',
      [account.userId],
    );
    expect(left).toHaveLength(0);
  }, 30_000);

  test.each([
    ['an ordinary account', []],
    ['an account that already has an authenticator', ['ADMIN']],
  ])(
    'the command refuses %s',
    async (_name, roles) => {
      const account = await createAccount(roles);
      if (roles.length > 0) await enrollAtLogin(account);
      await expect(
        runCommand(
          'issueTwoFactorSetupCode.js',
          '--email',
          account.email,
          '--confirm',
        ),
      ).rejects.toMatchObject({ code: 1 });
    },
    30_000,
  );
});

describe('the server command that resets a lost second factor', () => {
  function runReset(...args) {
    return runCommand('resetTwoFactor.js', ...args);
  }

  test('only shows the account without --confirm; with it, ends all sessions and asks to enroll again', async () => {
    const account = await createAccount(['ADMIN']);
    const { accessToken } = await enrollAtLogin(account);

    await runReset('--email', account.email);
    expect((await send('get', '/me', { token: accessToken })).status).toBe(200);

    const { stdout } = await runReset('--email', account.email, '--confirm');

    expectError(
      await send('get', '/me', { token: accessToken }),
      401,
      'UNAUTHENTICATED',
    );
    const next = await login(account.email);
    expect(next.next_step).toBe('TWO_FACTOR_ENROLLMENT');
    expectError(
      await startEnrollment(next.challenge_token, 'guess'),
      401,
      'TWO_FACTOR_SETUP_CODE_INVALID',
    );
    const [, setupCode] = stdout.match(SETUP_CODE);
    expect(
      (await startEnrollment(next.challenge_token, setupCode)).status,
    ).toBe(200);
    const [audit] = await query(
      "SELECT actor_id FROM audit_logs WHERE action = 'auth.two_factor_reset_by_operator' AND target_id = ?",
      [account.userId],
    );
    expect(audit).toEqual([{ actor_id: null }]);

    // TD-086: written before the command's process ends.
    const messages = await readEmails(account.email);
    expect(messages.slice(-2).map(({ subject }) => subject)).toEqual([
      'Two-factor authentication is on',
      'Two-factor authentication was removed',
    ]);
    expect(messages.at(-1).body).not.toContain(setupCode);
  }, 30_000);

  test('fails for an unknown address', async () => {
    await expect(
      runReset('--email', 'nobody@example.test', '--confirm'),
    ).rejects.toMatchObject({ code: 1 });
  }, 30_000);
});

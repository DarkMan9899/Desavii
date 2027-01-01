/**
 * Second factor for the specs that sign in as the seeded admin (Phase 1.8).
 *
 * Admin accounts must pass two-factor authentication and nothing in the API
 * is relaxed for tests, so these helpers do what a person would: the suite
 * enrolls the admin once (`enrollAdmin`, called by `globalSetup.js`, with a
 * setup code from the real operator command) and
 * every sign-in then spends one of its recovery codes. Recovery codes, not
 * authenticator codes, because an authenticator code works once per 30
 * seconds for the whole account and two workers would queue for it.
 *
 * The codes are shared by the workers through the disposable test Redis.
 * One sign-in at a time holds a lock, since getting new codes — done with
 * the last two — cancels the old ones.
 */

import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { TOTP } from 'otpauth';
import Redis from 'ioredis';
import { LOCALES, MESSAGES } from './localeTexts.js';

export const API_FOLDER = fileURLToPath(
  new URL('../../../api', import.meta.url),
);
const SETUP_CODE_COMMAND =
  'src/infrastructure/database/cli/issueTwoFactorSetupCode.js';
const API_AUTH = 'http://localhost:4000/api/v1/auth';
const CODES_KEY = 'e2e:admin-recovery-codes';
const LOCK_KEY = 'e2e:admin-recovery-codes:lock';
const LOCK_MS = 30_000;
const LOCK_POLL_MS = 100;
const CODES_TO_RENEW_WITH = 2;
// Deletes the lock only if it is still this holder's.
const UNLOCK =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end";

export const ADMIN = {
  email: 'admin@travelhub.dev',
  password: 'DevAdmin!2024',
};

/** The code an authenticator app shows for `secret` at `timestamp`. */
export function authenticatorCode(secret, timestamp = Date.now()) {
  return new TOTP({ secret }).generate({ timestamp });
}

/** @returns {Promise<object>} the response's `data`; throws on a refusal */
async function post(path, body, token) {
  const response = await fetch(`${API_AUTH}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
  const { data, error } = await response.json();
  if (!response.ok) {
    throw new Error(
      `second factor: POST ${path} was refused with ${error.code}`,
    );
  }
  return data;
}

async function withRedis(work) {
  const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
    maxRetriesPerRequest: 1,
  });
  try {
    return await work(redis);
  } finally {
    redis.disconnect();
  }
}

async function acquireLock(redis, holder) {
  if (await redis.set(LOCK_KEY, holder, 'PX', LOCK_MS, 'NX')) return;
  await delay(LOCK_POLL_MS);
  await acquireLock(redis, holder);
}

/** Signs in over the API with one of the account's recovery codes. */
export async function verifyByApi(credentials, recoveryCode) {
  const login = await post('/login', credentials);
  return post('/two-factor/verify', {
    challenge_token: login.challenge_token,
    recovery_code: recoveryCode,
  });
}

async function renewCodes(redis) {
  const [signInCode, renewCode] = await redis.lpop(
    CODES_KEY,
    CODES_TO_RENEW_WITH,
  );
  const session = await verifyByApi(ADMIN, signInCode);
  const { recovery_codes: codes } = await post(
    '/two-factor/recovery-codes',
    { password: ADMIN.password, recovery_code: renewCode },
    session.access_token,
  );
  await redis.rpush(CODES_KEY, ...codes);
}

/** Runs `use(code)` with an unused recovery code of the admin's. */
function withAdminRecoveryCode(use) {
  return withRedis(async (redis) => {
    const holder = randomUUID();
    await acquireLock(redis, holder);
    try {
      if ((await redis.llen(CODES_KEY)) <= CODES_TO_RENEW_WITH) {
        await renewCodes(redis);
      }
      return await use(await redis.lpop(CODES_KEY));
    } finally {
      await redis.eval(UNLOCK, 1, LOCK_KEY, holder);
    }
  });
}

/**
 * A setup code from the operator's command, run against the test database
 * only: `NODE_ENV=test` makes the API's configuration choose
 * `DATABASE_NAME_TEST`, whatever environment Playwright was started in.
 */
async function issueSetupCode(email) {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [SETUP_CODE_COMMAND, '--email', email, '--confirm'],
    { cwd: API_FOLDER, env: { ...process.env, NODE_ENV: 'test' } },
  );
  return stdout.match(/Setup code \(shown only once\): (\S+)/)[1];
}

/**
 * Enrolls an account whose role requires a second factor.
 * @returns {Promise<string[]>} its recovery codes
 */
export async function enrollSecondFactor(credentials) {
  // Issuing a code ends the sign-ins in progress, so a new one follows.
  const setupCode = await issueSetupCode(credentials.email);
  const login = await post('/login', credentials);
  const challenge = { challenge_token: login.challenge_token };
  const { secret } = await post('/two-factor/enrollment/start', {
    ...challenge,
    setup_code: setupCode,
  });
  const { recovery_codes: codes } = await post(
    '/two-factor/enrollment/confirm',
    { ...challenge, code: authenticatorCode(secret) },
  );
  return codes;
}

/**
 * Enrolls the seeded admin and stores the recovery codes. On a database
 * whose admin an earlier run enrolled, that run's codes are still in the
 * test Redis; without them the database has to be reset.
 */
export async function enrollAdmin() {
  await withRedis(async (redis) => {
    await redis.del(LOCK_KEY);
    const firstLogin = await post('/login', ADMIN);
    if (firstLogin.next_step === 'TWO_FACTOR_VERIFICATION') {
      if ((await redis.llen(CODES_KEY)) >= CODES_TO_RENEW_WITH) return;
      throw new Error(
        'E2E setup: the seeded admin already has a second factor whose ' +
          'recovery codes are gone. Run "npm run db:reset:test" first.',
      );
    }
    const codes = await enrollSecondFactor(ADMIN);
    await redis.del(CODES_KEY);
    await redis.rpush(CODES_KEY, ...codes);
  });
}

/** An access token for any seeded account, over the real API. */
export async function apiAccessToken({ email, password }) {
  if (email !== ADMIN.email) {
    return (await post('/login', { email, password })).access_token;
  }
  const session = await withAdminRecoveryCode((code) =>
    verifyByApi({ email, password }, code),
  );
  return session.access_token;
}

function pageTexts(page) {
  const { pathname } = new URL(page.url());
  return MESSAGES[LOCALES.find((code) => pathname.startsWith(`/${code}/`))];
}

/** The step after a submitted login form, with an unused recovery code. */
export async function enterRecoveryCode(page, code) {
  const { auth, common } = pageTexts(page);
  const texts = auth.twoFactor;
  await page.getByRole('button', { name: texts.useRecoveryCode }).click();
  await page.getByLabel(texts.recoveryCode).fill(code);
  const verified = page.waitForResponse((response) =>
    response.url().endsWith('/auth/two-factor/verify'),
  );
  await page.getByRole('button', { name: texts.verify, exact: true }).click();
  await verified;
  // The "codes left" message would lie over the page under test.
  const codesLeft = page
    .getByRole('status')
    .filter({ has: page.getByRole('button', { name: common.dismiss }) });
  await codesLeft.getByRole('button', { name: common.dismiss }).click();
}

/**
 * Enters the admin's second factor on the page. Accounts without one have
 * no such step, so a spec's shared login helper can call this for every
 * account it signs in.
 */
export async function passSecondFactor(page, email = ADMIN.email) {
  if (email !== ADMIN.email) return;
  await withAdminRecoveryCode((code) => enterRecoveryCode(page, code));
}

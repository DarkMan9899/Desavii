/**
 * TD-090: what expired unused is removed without waiting for the next
 * registration, and nothing that still works is touched.
 */

import { randomUUID } from 'node:crypto';
import { test, expect, beforeAll, afterAll } from '@jest/globals';
import { services } from '../../../src/app.js';
import { hashSecretToken } from '../../../src/core/domain/secretToken.js';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';

const HOUR_MS = 60 * 60 * 1000;
const MORE_THAN_ONE_BATCH = 501;
const pool = getMysqlPool();
let userId;

beforeAll(async () => {
  await up();
  await seedAll();
  const email = `cleanup-${randomUUID()}@example.test`;
  const [result] = await pool.query(
    `INSERT INTO users (email, normalized_email, password_hash, first_name, last_name, status_id)
     VALUES (?, ?, 'x', 'Clean', 'Up', (SELECT id FROM user_statuses WHERE code = 'ACTIVE'))`,
    [email, email],
  );
  userId = result.insertId;
  await pool.query('DELETE FROM pending_registrations');
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

function registration(expiresAt) {
  const email = `pending-${randomUUID()}@example.test`;
  return [
    email,
    email,
    'x',
    'Never',
    'Confirmed',
    hashSecretToken(randomUUID()),
    hashSecretToken(randomUUID()),
    expiresAt,
    new Date(),
  ];
}

async function count(table, where = '1 = 1', params = []) {
  const [[{ found }]] = await pool.query(
    `SELECT COUNT(*) AS found FROM ${table} WHERE ${where}`,
    params,
  );
  return found;
}

test('expired registrations, links and codes go; live and just expired ones stay', async () => {
  const live = new Date(Date.now() + HOUR_MS);
  const justExpired = new Date(Date.now() - HOUR_MS);
  const longExpired = new Date(Date.now() - 25 * HOUR_MS);
  await pool.query(
    `INSERT INTO pending_registrations
      (email, normalized_email, password_hash, first_name, last_name,
       token_hash, resend_token_hash, expires_at, created_at) VALUES ?`,
    [
      [
        registration(live),
        registration(justExpired),
        ...Array.from({ length: MORE_THAN_ONE_BATCH }, () =>
          registration(longExpired),
        ),
      ],
    ],
  );
  await pool.query(
    'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ?',
    [
      [live, longExpired].map((expiresAt) => [
        userId,
        hashSecretToken(randomUUID()),
        expiresAt,
      ]),
    ],
  );
  await pool.query(
    'INSERT INTO email_verification_tokens (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
    [userId, hashSecretToken(randomUUID()), longExpired, longExpired],
  );
  await pool.query(
    'INSERT INTO two_factor_setup_codes (user_id, code_salt, code_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
    [
      userId,
      Buffer.alloc(16),
      hashSecretToken(randomUUID()),
      longExpired,
      longExpired,
    ],
  );

  await services.expiredDataCleanupService.run();

  expect(await count('pending_registrations')).toBe(2);
  const own = ['user_id = ?', [userId]];
  expect(await count('password_reset_tokens', ...own)).toBe(1);
  expect(await count('email_verification_tokens', ...own)).toBe(0);
  expect(await count('two_factor_setup_codes', ...own)).toBe(0);
  expect(await services.expiredDataCleanupService.run()).toBe(0);
});

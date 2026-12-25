/**
 * Phase 1.7 (owner decision "Check roles live"): a signed-in user's
 * platform roles are re-read on every request, so granting or removing a
 * role applies to the very next request made with the SAME access token —
 * never only after the token expires or the user signs in again. Exercised
 * end to end through the real Marketing role grant/revoke endpoints and a
 * Marketing-only admin route.
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app from '../../../src/app.js';
import { closeMysqlPool } from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { signIn } from '../helpers/signIn.js';
import { registerAccount } from '../helpers/registerAccount.js';

const FIXTURE_PASSWORD = 'LiveRoles!Pass2024';
const MARKETING_ONLY_ROUTE = '/api/v1/blog/admin/posts';

let admin;
let member;

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return {
    accessToken: res.body.data.access_token,
    userId: res.body.data.user.id,
  };
}

function setMarketingRole(action) {
  return request(app)
    .post(`/api/v1/blog/admin/marketing-role/${action}`)
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .send({ userId: member.userId });
}

function memberRequest(path) {
  return request(app)
    .get(path)
    .set('Authorization', `Bearer ${member.accessToken}`);
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();

  admin = await login(
    DEV_CREDENTIALS.admin.email,
    DEV_CREDENTIALS.admin.password,
  );
  const email = `live-roles-${Date.now()}@example.com`;
  await registerAccount(app, {
    email,
    password: FIXTURE_PASSWORD,
    firstName: 'Live',
    lastName: 'Roles',
  });
  member = await login(email, FIXTURE_PASSWORD);
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('platform roles are resolved on every request', () => {
  test('a customer token is refused on a Marketing-only route', async () => {
    const res = await memberRequest(MARKETING_ONLY_ROUTE);
    expect(res.status).toBe(403);
  });

  test('a granted role applies to the same token without signing in again', async () => {
    expect((await setMarketingRole('promote')).status).toBe(200);
    const res = await memberRequest(MARKETING_ONLY_ROUTE);
    expect(res.status).toBe(200);
  });

  test('a removed role stops working on the very next request with the same token', async () => {
    expect((await setMarketingRole('demote')).status).toBe(200);
    const res = await memberRequest(MARKETING_ONLY_ROUTE);
    expect(res.status).toBe(403);
    expect(res.body.data).toBeNull();
  });

  test('the token itself still identifies the user — only the removed role is gone', async () => {
    const res = await memberRequest('/api/v1/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.data.roles).toEqual(['CUSTOMER']);
  });
});

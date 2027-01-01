/**
 * Phase 11 Admin Platform: `GET /admin/dashboard` — the first real Admin
 * module endpoint. Asserts RBAC gating (SUPER_ADMIN in, CUSTOMER out,
 * unauthenticated out) and the response shape, against real seeded data.
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app from '../../../src/app.js';
import {
  closeMysqlPool,
  getMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { signIn } from '../helpers/signIn.js';
import { registerAccount } from '../helpers/registerAccount.js';

let admin;
let customer;

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return { accessToken: res.body.data.access_token };
}

const FIXTURE_PASSWORD = 'DashboardRole!Fixture2024';

/** No dev account is seeded with these roles: a throwaway account gets one. */
async function loginWithRole(roleCode) {
  const email = `dashboard.${roleCode.toLowerCase()}@example.com`;
  const { body } = await registerAccount(app, {
    email,
    password: FIXTURE_PASSWORD,
    firstName: 'Dashboard',
    lastName: roleCode,
  });
  await getMysqlPool().query(
    `INSERT IGNORE INTO role_user (role_id, user_id)
     SELECT id, ? FROM roles WHERE code = ?`,
    [body.data.user.id, roleCode],
  );
  return login(email, FIXTURE_PASSWORD);
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();

  admin = await login(
    DEV_CREDENTIALS.admin.email,
    DEV_CREDENTIALS.admin.password,
  );
  customer = await login(
    DEV_CREDENTIALS.customer.email,
    DEV_CREDENTIALS.customer.password,
  );
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

function getDashboard(session, query = {}) {
  return request(app)
    .get('/api/v1/admin/dashboard')
    .query(query)
    .set('Authorization', `Bearer ${session.accessToken}`);
}

/** Moves a user's registration to a wall-clock moment in Yerevan. */
async function registerAt(email, businessMoment) {
  await getMysqlPool().query(
    `UPDATE users
     SET created_at = DATE_SUB(?, INTERVAL
       (TIMESTAMPDIFF(MINUTE, NOW(), UTC_TIMESTAMP()) + 240) MINUTE)
     WHERE email = ?`,
    [businessMoment, email],
  );
}

describe('GET /admin/dashboard', () => {
  test('a SUPER_ADMIN receives dashboard stats composed from real tables', async () => {
    const res = await getDashboard(admin);

    expect(res.status).toBe(200);
    expect(res.body.data.counts).toEqual({
      users: expect.any(Number),
      partners: expect.any(Number),
      active_partners: expect.any(Number),
      listings: expect.any(Number),
      published_listings: expect.any(Number),
      bookings: expect.any(Number),
      completed_bookings: expect.any(Number),
      reviews: expect.any(Number),
    });
    expect(res.body.data.counts.users).toBeGreaterThan(0);
    expect(res.body.data.counts.partners).toBeGreaterThan(0);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        pending_actions: {
          pending_partners: expect.any(Number),
          pending_listings: expect.any(Number),
          pending_bookings: expect.any(Number),
          refund_reviews: expect.any(Number),
          pending_reviews: expect.any(Number),
          new_inquiries: expect.any(Number),
          requested_promotions: expect.any(Number),
          paid_promotions: expect.any(Number),
          failing_connections: expect.any(Number),
          open_conflicts: expect.any(Number),
        },
        booking_value_by_currency: expect.any(Array),
        bookings_by_day: expect.any(Array),
        bookings_by_status: expect.any(Array),
        users_by_day: expect.any(Array),
        recent_activity: expect.any(Array),
      }),
    );
  });

  test('recent activity is what people did, not who signed in', async () => {
    const [[{ signIns }]] = await getMysqlPool().query(
      "SELECT COUNT(*) AS signIns FROM audit_logs WHERE action = 'user.logged_in'",
    );
    expect(signIns).toBeGreaterThan(0);
    await getMysqlPool().query(
      `INSERT INTO audit_logs (action, target_type, target_id)
       VALUES ('listing.published', 'listing', 1)`,
    );
    const { body } = await getDashboard(admin);
    const actions = body.data.recent_activity.map(({ action }) => action);
    expect(actions[0]).toBe('listing.published');
    expect(actions).not.toContain('user.logged_in');
  });

  test.each([
    ['today', 1],
    ['7d', 7],
    ['30d', 30],
    ['90d', 90],
  ])('range %s has one value a day, ending today', async (range, days) => {
    const { body } = await getDashboard(admin, { range });
    expect(body.data.range.key).toBe(range);
    expect(body.data.users_by_day).toHaveLength(days);
    expect(body.data.users_by_day.at(-1).day).toBe(body.data.range.to);
    expect(
      body.data.users_by_day.reduce((sum, { total }) => sum + total, 0),
    ).toBe(body.data.period.users.current);
  });

  test('a custom range follows the Yerevan calendar, not UTC', async () => {
    const { email } = DEV_CREDENTIALS.customer;
    const query = { range: 'custom', from: '2001-05-10', to: '2001-05-11' };

    // 00:30 in Yerevan is still the previous day in UTC.
    await registerAt(email, '2001-05-10 00:30:00');
    const first = await getDashboard(admin, query);
    expect(first.body.data.users_by_day).toEqual([
      { day: '2001-05-10', total: 1 },
      { day: '2001-05-11', total: 0 },
    ]);

    await registerAt(email, '2001-05-11 23:59:59');
    const last = await getDashboard(admin, query);
    expect(last.body.data.users_by_day[1].total).toBe(1);

    await registerAt(email, '2001-05-09 23:59:59');
    const before = await getDashboard(admin, query);
    expect(before.body.data.period.users).toEqual({ current: 0, previous: 1 });
  });

  test('a custom range without its dates is a validation error', async () => {
    const res = await getDashboard(admin, { range: 'custom' });
    expect(res.status).toBe(422);
  });

  test('a MODERATOR sees moderation work, not users, bookings, value or audit entries', async () => {
    const { body, status } = await getDashboard(
      await loginWithRole('MODERATOR'),
    );
    expect(status).toBe(200);
    expect(body.data.pending_actions.pending_listings).toEqual(
      expect.any(Number),
    );
    expect(body.data.pending_actions.pending_reviews).toEqual(
      expect.any(Number),
    );
    expect(body.data).toEqual(
      expect.objectContaining({
        users_by_day: null,
        bookings_by_day: null,
        bookings_by_status: null,
        booking_value_by_currency: null,
        recent_activity: null,
      }),
    );
    expect(body.data.counts.users).toBeNull();
    expect(body.data.counts.bookings).toBeNull();
  });

  test('SUPPORT sees users and bookings, not moderation work', async () => {
    const { body, status } = await getDashboard(await loginWithRole('SUPPORT'));
    expect(status).toBe(200);
    expect(body.data.counts.users).toEqual(expect.any(Number));
    expect(body.data.counts.bookings).toEqual(expect.any(Number));
    expect(body.data.counts.listings).toBeNull();
    expect(body.data.counts.reviews).toBeNull();
    expect(body.data.pending_actions.pending_partners).toBeNull();
    expect(body.data.pending_actions.new_inquiries).toBeNull();
  });

  test('a CUSTOMER (no admin-area role) is rejected with 403', async () => {
    const res = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${customer.accessToken}`);

    expect(res.status).toBe(403);
  });

  test('requires authentication', async () => {
    const res = await request(app).get('/api/v1/admin/dashboard');
    expect(res.status).toBe(401);
  });
});

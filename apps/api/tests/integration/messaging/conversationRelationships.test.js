/**
 * Phase 1.7 (protected routes and tenant isolation) — who may START a
 * conversation with whom (owner decision "Relationship list"):
 *  1. a booking — its customer or that company's staff, and only them;
 *  2. staff of the same company with each other;
 *  3. platform support (`messaging.view_all`) with any user;
 *  4. a customer asking a company about a published listing, with the
 *     recipient chosen by the server.
 * Anything else is refused, and a refused request never writes a row.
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
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import {
  loadDevVendorCompany,
  createPublishedListing,
  createFixtureBooking,
} from '../helpers/messagingRelationships.js';
import { signIn } from '../helpers/signIn.js';
import { registerAccount } from '../helpers/registerAccount.js';

const FIXTURE_PASSWORD = 'Relationship!2024';
const UNKNOWN_ID = 2_147_000_000;

let pool;
let admin;
let vendor;
let customer;
let otherCustomer;
let staffMember;
let company;
let bookingId;

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return {
    accessToken: res.body.data.access_token,
    userId: res.body.data.user.id,
  };
}

async function registerCustomer(label) {
  const email = `relationship-${label}-${Date.now()}@example.com`;
  await registerAccount(app, {
    email,
    password: FIXTURE_PASSWORD,
    firstName: 'Fixture',
    lastName: label,
  });
  return login(email, FIXTURE_PASSWORD);
}

/** Same direct roster insert `partners/partnerStaff.test.js` uses. */
async function addStaff(partnerId, userId, roleCode) {
  await pool.query(
    `INSERT INTO partner_employees (partner_id, user_id, role_id, created_by, updated_by)
     VALUES (?, ?, (SELECT id FROM partner_employee_roles WHERE code = ?), ?, ?)`,
    [partnerId, userId, roleCode, userId, userId],
  );
}

function startConversation(caller, body) {
  return request(app)
    .post('/api/v1/messaging/conversations')
    .set('Authorization', `Bearer ${caller.accessToken}`)
    .send(body);
}

async function conversationRowCounts() {
  const [[row]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM conversations) AS conversations,
            (SELECT COUNT(*) FROM conversation_participants) AS participants`,
  );
  return row;
}

/** A refused request must answer `status` and leave the database untouched. */
async function expectRefused(caller, body, status) {
  const before = await conversationRowCounts();
  const res = await startConversation(caller, body);
  expect(res.status).toBe(status);
  expect(res.body.data).toBeNull();
  expect(res.body.error.code).toEqual(expect.any(String));
  expect(await conversationRowCounts()).toEqual(before);
  return res;
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();

  admin = await login(
    DEV_CREDENTIALS.admin.email,
    DEV_CREDENTIALS.admin.password,
  );
  vendor = await login(
    DEV_CREDENTIALS.vendor.email,
    DEV_CREDENTIALS.vendor.password,
  );
  customer = await login(
    DEV_CREDENTIALS.customer.email,
    DEV_CREDENTIALS.customer.password,
  );
  otherCustomer = await registerCustomer('other-customer');
  staffMember = await registerCustomer('staff');

  company = await loadDevVendorCompany();
  await addStaff(company.partnerId, staffMember.userId, 'BOOKING_MANAGER');
  bookingId = await createFixtureBooking(
    { vendorToken: vendor.accessToken, customerToken: customer.accessToken },
    company,
  );
}, 120_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('booking conversations', () => {
  const aboutBooking = (participantUserIds) => ({
    participantUserIds,
    contextType: 'booking',
    contextId: bookingId,
  });

  test('the booking customer may message the company owner and staff', async () => {
    const res = await startConversation(
      customer,
      aboutBooking([vendor.userId, staffMember.userId]),
    );
    expect(res.status).toBe(201);
    expect(res.body.data.participants.map((p) => p.user_id).sort()).toEqual(
      [vendor.userId, staffMember.userId].sort(),
    );
  });

  test('company staff may message the booking customer', async () => {
    const res = await startConversation(
      staffMember,
      aboutBooking([customer.userId]),
    );
    expect(res.status).toBe(201);
  });

  test("another customer cannot use someone else's booking — it stays not found", async () => {
    const res = await expectRefused(
      otherCustomer,
      aboutBooking([vendor.userId]),
      404,
    );
    // Same answer as a booking that does not exist: no existence leak.
    const missing = await expectRefused(
      otherCustomer,
      { ...aboutBooking([vendor.userId]), contextId: UNKNOWN_ID },
      404,
    );
    expect(res.body.error.code).toBe(missing.body.error.code);
  });

  test('a booking conversation cannot pull in an outsider', async () => {
    await expectRefused(
      customer,
      aboutBooking([vendor.userId, otherCustomer.userId]),
      403,
    );
  });
});

describe('listing inquiries', () => {
  test('with no recipient named, the server routes the question to the company owner', async () => {
    const listingId = await createPublishedListing(vendor.accessToken, company);
    const res = await startConversation(otherCustomer, {
      contextType: 'listing',
      contextId: listingId,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.participants).toEqual([
      expect.objectContaining({ user_id: vendor.userId }),
    ]);
  });

  test('a recipient outside the company is refused', async () => {
    const listingId = await createPublishedListing(vendor.accessToken, company);
    await expectRefused(
      customer,
      {
        participantUserIds: [otherCustomer.userId],
        contextType: 'listing',
        contextId: listingId,
      },
      403,
    );
  });

  test('a listing that is not public cannot be asked about', async () => {
    const draft = await request(app)
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({
        partnerId: company.partnerId,
        listingType: 'HOTEL',
        translations: [
          { languageId: company.languageId, title: `Draft ${Date.now()}` },
        ],
      });
    await expectRefused(
      customer,
      { contextType: 'listing', contextId: draft.body.data.id },
      404,
    );
  });
});

describe('conversations without a context', () => {
  test('staff of the same company may message each other', async () => {
    const res = await startConversation(vendor, {
      participantUserIds: [staffMember.userId],
    });
    expect(res.status).toBe(201);
  });

  test('a customer cannot message a company or another customer directly', async () => {
    await expectRefused(customer, { participantUserIds: [vendor.userId] }, 403);
    await expectRefused(
      otherCustomer,
      { participantUserIds: [customer.userId] },
      403,
    );
  });

  test('platform support (messaging.view_all) may message any user', async () => {
    const res = await startConversation(admin, {
      participantUserIds: [otherCustomer.userId],
    });
    expect(res.status).toBe(201);
  });

  test('a removed staff member loses the same-company relationship at once', async () => {
    const formerStaff = await registerCustomer('former-staff');
    await addStaff(company.partnerId, formerStaff.userId, 'EDITOR');
    const allowed = await startConversation(formerStaff, {
      participantUserIds: [vendor.userId],
    });
    expect(allowed.status).toBe(201);

    await pool.query(
      `UPDATE partner_employees SET deleted_at = UTC_TIMESTAMP(3)
       WHERE partner_id = ? AND user_id = ?`,
      [company.partnerId, formerStaff.userId],
    );
    await expectRefused(
      formerStaff,
      { participantUserIds: [vendor.userId] },
      403,
    );
  });
});

describe('request shape', () => {
  test('an unknown context type is rejected before anything is looked up', async () => {
    await expectRefused(
      customer,
      {
        participantUserIds: [vendor.userId],
        contextType: 'order',
        contextId: bookingId,
      },
      422,
    );
  });

  test('a context type without its id, or recipients missing outside a listing inquiry, is rejected', async () => {
    await expectRefused(
      customer,
      { participantUserIds: [vendor.userId], contextType: 'booking' },
      422,
    );
    await expectRefused(customer, { participantUserIds: [] }, 422);
    await expectRefused(
      customer,
      { contextType: 'booking', contextId: bookingId },
      422,
    );
  });

  test('requires authentication', async () => {
    const before = await conversationRowCounts();
    const res = await request(app)
      .post('/api/v1/messaging/conversations')
      .send({ participantUserIds: [vendor.userId] });
    expect(res.status).toBe(401);
    expect(await conversationRowCounts()).toEqual(before);
  });
});

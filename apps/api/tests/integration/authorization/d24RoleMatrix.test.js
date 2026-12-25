/**
 * Phase 1.4 — D03/D24 fixed role permissions, proven by direct API calls.
 *
 * Every cell of the D24 matrix the API enforces is exercised for an
 * authorized AND an unauthorized principal: the company Owner, a staff
 * Manager, a platform Manager assigned to the company (D24 Company
 * Manager), the three Employee membership codes (BOOKING_MANAGER, and the
 * legacy EDITOR / ANALYTICS_VIEWER the owner decision maps to Employee),
 * a platform Manager assigned elsewhere, another company's Owner, a
 * multi-company and a multi-role user, Moderator, Support, Admin and two
 * customers. Denials are asserted as 403 (or the masked 404 a service
 * already uses for a resource outside the caller's company); business
 * state (an already-confirmed booking), invalid ids and role-parameter
 * manipulation are covered alongside.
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
import { rememberHoldQuotes, quotedItem } from '../helpers/holdQuotes.js';
import { YEREVAN_CITY_ID } from '../helpers/seededCities.js';
import { publishFixtureListing } from '../helpers/publishFixtureListing.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { signIn } from '../helpers/signIn.js';
import { registerAccount } from '../helpers/registerAccount.js';

const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const PASSWORD = 'Phase14-Matrix-Pass1!';
const BOOKING_DATE_FROM = '2027-08-10';
const BOOKING_DATE_TO = '2027-08-11';
const CALENDAR_DATE_FROM = '2027-09-01';
const CALENDAR_DATE_TO = '2027-09-02';
const MISSING_ID = 999_999_999;
const DENIED = [403, 404];
const GUEST_CONTACT = { fullName: 'Matrix Guest', email: 'guest@example.test' };

let pool;
let languageId;
let partnerAId;
let partnerBId;
let bookableListingId;
let draftListingId;
let restaurantListingId;
let unitId;
let bookingId;
let pendingPartnerId;
let employeeMembershipId;
const p = {};

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return { accessToken: res.body.data.access_token };
}

async function registerUser(label) {
  const email = `p14-${label}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}@example.test`;
  const res = await registerAccount(app, {
    email,
    password: PASSWORD,
    firstName: 'Phase14',
    lastName: label,
  });
  return { userId: res.body.data.user.id, email };
}

async function roleId(table, code) {
  const [[row]] = await pool.query(`SELECT id FROM ${table} WHERE code = ?`, [
    code,
  ]);
  return row.id;
}

async function addMembership(partnerId, userId, code) {
  const [result] = await pool.query(
    'INSERT INTO partner_employees (partner_id, user_id, role_id) VALUES (?, ?, ?)',
    [partnerId, userId, await roleId('partner_employee_roles', code)],
  );
  return result.insertId;
}

async function addGlobalRole(userId, code) {
  await pool.query(
    'INSERT IGNORE INTO role_user (role_id, user_id) VALUES (?, ?)',
    [await roleId('roles', code), userId],
  );
}

async function assignManager(userId, partnerId) {
  await request(app)
    .post(`/api/v1/managers/admin/${userId}/companies`)
    .set('Authorization', `Bearer ${p.admin.accessToken}`)
    .send({ partnerId });
}

/** A freshly registered user, set up by `prepare`, then logged in so the token carries its global roles. */
async function principal(label, prepare) {
  const user = await registerUser(label);
  await prepare(user.userId);
  return { ...(await login(user.email, PASSWORD)), userId: user.userId };
}

async function createPartner(label, ownerUserId, verificationCode) {
  const statusId = await roleId('moderation_statuses', verificationCode);
  const [result] = await pool.query(
    `INSERT INTO partners
      (legal_name, display_name, slug, verification_status_id, moderation_status_id, owner_user_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      `${label} LLC`,
      label,
      `p14-${label.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
      statusId,
      statusId,
      ownerUserId,
    ],
  );
  await addMembership(result.insertId, ownerUserId, 'OWNER');
  return result.insertId;
}

async function createListing(listingType, title) {
  const res = await request(app)
    .post('/api/v1/listings')
    .set('Authorization', `Bearer ${p.owner.accessToken}`)
    .send({
      partnerId: partnerAId,
      listingType,
      translations: [{ languageId, title }],
    });
  return res.body.data.id;
}

function as(who) {
  return { Authorization: `Bearer ${p[who].accessToken}` };
}

function expectAllowed(res) {
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
}

function expectDenied(res, statuses = DENIED) {
  expect(statuses).toContain(res.status);
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();
  languageId = await roleId('languages', 'en');

  p.admin = await login(
    DEV_CREDENTIALS.admin.email,
    DEV_CREDENTIALS.admin.password,
  );
  p.owner = await login(
    DEV_CREDENTIALS.vendor.email,
    DEV_CREDENTIALS.vendor.password,
  );
  p.customer = await login(
    DEV_CREDENTIALS.customer.email,
    DEV_CREDENTIALS.customer.password,
  );
  const [[partnerA]] = await pool.query(
    "SELECT id FROM partners WHERE slug = 'yerevan-boutique-hospitality'",
  );
  partnerAId = partnerA.id;

  const ownerB = await registerUser('owner-b');
  partnerBId = await createPartner(
    'Phase14 Company B',
    ownerB.userId,
    'APPROVED',
  );
  p.ownerB = await login(ownerB.email, PASSWORD);

  p.staffManager = await principal('staff-manager', (id) =>
    addMembership(partnerAId, id, 'MANAGER'),
  );
  p.employee = await principal('employee', async (id) => {
    employeeMembershipId = await addMembership(
      partnerAId,
      id,
      'BOOKING_MANAGER',
    );
  });
  p.editor = await principal('editor', (id) =>
    addMembership(partnerAId, id, 'EDITOR'),
  );
  p.viewer = await principal('analytics-viewer', (id) =>
    addMembership(partnerAId, id, 'ANALYTICS_VIEWER'),
  );
  p.platformManagerA = await principal('platform-manager-a', async (id) => {
    await addGlobalRole(id, 'MANAGER');
    await assignManager(id, partnerAId);
  });
  p.platformManagerB = await principal('platform-manager-b', async (id) => {
    await addGlobalRole(id, 'MANAGER');
    await assignManager(id, partnerBId);
  });
  // Employee of A and Manager of B: every check resolves per company.
  p.multiCompany = await principal('multi-company', async (id) => {
    await addMembership(partnerAId, id, 'BOOKING_MANAGER');
    await addMembership(partnerBId, id, 'MANAGER');
  });
  // Employee membership in A AND platform Manager assigned to A: the
  // highest company role (Manager) applies.
  p.multiRole = await principal('multi-role', async (id) => {
    await addMembership(partnerAId, id, 'BOOKING_MANAGER');
    await addGlobalRole(id, 'MANAGER');
    await assignManager(id, partnerAId);
  });
  p.moderator = await principal('moderator', (id) =>
    addGlobalRole(id, 'MODERATOR'),
  );
  p.support = await principal('support', (id) => addGlobalRole(id, 'SUPPORT'));
  p.otherCustomer = await principal('other-customer', async () => {});

  const pendingOwner = await registerUser('pending-owner');
  pendingPartnerId = await createPartner(
    'Phase14 Pending Company',
    pendingOwner.userId,
    'PENDING',
  );

  bookableListingId = await createListing(
    'HOTEL',
    `Phase14 Bookable ${Date.now()}`,
  );
  await request(app)
    .patch(`/api/v1/listings/${bookableListingId}`)
    .set(as('owner'))
    .send({
      location: {
        cityId: YEREVAN_CITY_ID,
        latitude: 40.1772,
        longitude: 44.5035,
      },
    });
  await request(app)
    .post(`/api/v1/listings/${bookableListingId}/media`)
    .set(as('owner'))
    .set('Content-Type', 'image/png')
    .send(ONE_PX_PNG);
  const unitRes = await request(app)
    .post('/api/v1/availability/units')
    .set(as('owner'))
    .send({ listingId: bookableListingId, bookableUnitType: 'HOTEL_ROOM' });
  unitId = unitRes.body.data.id;
  await publishFixtureListing(bookableListingId, { periodDays: 90 });
  await request(app).post('/api/v1/availability').set(as('owner')).send({
    unitId,
    dateFrom: BOOKING_DATE_FROM,
    dateTo: BOOKING_DATE_TO,
    status: 'AVAILABLE',
    priceOverrideAmount: 7_000,
    priceOverrideCurrency: 'AMD',
  });
  const holdRes = await request(app)
    .post('/api/v1/booking-holds')
    .set(as('customer'))
    .send({
      items: [
        {
          bookableUnitId: unitId,
          dateFrom: BOOKING_DATE_FROM,
          dateTo: BOOKING_DATE_TO,
          quantity: 1,
        },
      ],
    });
  const holdIds = rememberHoldQuotes(holdRes).body.data.items[0].hold_ids;
  const bookingRes = await request(app)
    .post('/api/v1/bookings')
    .set(as('customer'))
    .send({
      items: [quotedItem(holdIds, { guests: [] })],
      guestContactSnapshot: GUEST_CONTACT,
    });
  bookingId = bookingRes.body.data.id;

  draftListingId = await createListing('HOTEL', `Phase14 Draft ${Date.now()}`);
  restaurantListingId = await createListing(
    'RESTAURANT',
    `Phase14 Restaurant ${Date.now()}`,
  );
}, 120_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('D24 listing administration (create / edit: Owner + Managers)', () => {
  test.each(['owner', 'staffManager', 'platformManagerA', 'multiRole'])(
    '%s may edit a company listing',
    async (who) => {
      const res = await request(app)
        .patch(`/api/v1/listings/${draftListingId}`)
        .set(as(who))
        .send({ translations: [{ languageId, title: `Edited by ${who}` }] });
      expectAllowed(res);
    },
  );

  test.each([
    'employee',
    'editor',
    'viewer',
    'multiCompany',
    'platformManagerB',
    'ownerB',
    'moderator',
    'support',
    'customer',
  ])('%s may not edit a company listing', async (who) => {
    const res = await request(app)
      .patch(`/api/v1/listings/${draftListingId}`)
      .set(as(who))
      .send({ translations: [{ languageId, title: `Edited by ${who}` }] });
    expectDenied(res);
  });

  test.each(['staffManager', 'platformManagerA'])(
    '%s may create a listing for the company',
    async (who) => {
      const res = await request(app)
        .post('/api/v1/listings')
        .set(as(who))
        .send({
          partnerId: partnerAId,
          listingType: 'HOTEL',
          translations: [{ languageId, title: `Created by ${who}` }],
        });
      expect(res.status).toBe(201);
    },
  );

  test.each(['employee', 'editor', 'platformManagerB', 'ownerB', 'customer'])(
    '%s may not create a listing for the company',
    async (who) => {
      const res = await request(app)
        .post('/api/v1/listings')
        .set(as(who))
        .send({
          partnerId: partnerAId,
          listingType: 'HOTEL',
          translations: [{ languageId, title: `Created by ${who}` }],
        });
      expectDenied(res);
    },
  );

  test('role-parameter manipulation: an Employee claiming role OWNER in the body is still refused', async () => {
    const res = await request(app)
      .patch(`/api/v1/listings/${draftListingId}?role=OWNER`)
      .set(as('employee'))
      .send({
        role: 'OWNER',
        roleCode: 'OWNER',
        translations: [{ languageId, title: 'Escalation attempt' }],
      });
    expect([403, 404, 422]).toContain(res.status);
    const [[row]] = await pool.query(
      'SELECT title FROM listing_translations WHERE listing_id = ? AND language_id = ?',
      [draftListingId, languageId],
    );
    expect(row.title).not.toBe('Escalation attempt');
  });

  test('an invalid listing id is 404 for an authorized Manager', async () => {
    const res = await request(app)
      .patch(`/api/v1/listings/${MISSING_ID}`)
      .set(as('staffManager'))
      .send({ translations: [{ languageId, title: 'Missing' }] });
    expect(res.status).toBe(404);
  });
});

describe('D24 listing withdrawal (unpublish / archive / delete: Owner only)', () => {
  test.each(['staffManager', 'platformManagerA', 'employee', 'ownerB'])(
    '%s may not unpublish a published company listing',
    async (who) => {
      const res = await request(app)
        .post(`/api/v1/listings/${bookableListingId}/unpublish`)
        .set(as(who));
      expectDenied(res);
    },
  );

  test.each(['staffManager', 'platformManagerA', 'employee'])(
    '%s may not archive a published company listing',
    async (who) => {
      const res = await request(app)
        .post(`/api/v1/listings/${bookableListingId}/archive`)
        .set(as(who));
      expectDenied(res);
    },
  );

  test.each(['staffManager', 'platformManagerA', 'employee'])(
    '%s may not delete a company listing',
    async (who) => {
      const res = await request(app)
        .delete(`/api/v1/listings/${draftListingId}`)
        .set(as(who));
      expectDenied(res);
    },
  );

  test('the denied withdrawals left the published listing published', async () => {
    const [[row]] = await pool.query(
      `SELECT ls.code FROM listings l JOIN listing_statuses ls ON ls.id = l.status_id WHERE l.id = ?`,
      [bookableListingId],
    );
    expect(row.code).toBe('PUBLISHED');
  });

  test('the Owner may delete a draft listing', async () => {
    const listingId = await createListing(
      'HOTEL',
      `Phase14 Delete ${Date.now()}`,
    );
    const res = await request(app)
      .delete(`/api/v1/listings/${listingId}`)
      .set(as('owner'));
    expectAllowed(res);
  });
});

describe('D24 menus (Owner + Managers) and pricing vs calendar', () => {
  test.each(['owner', 'staffManager', 'platformManagerA'])(
    '%s may open the menu management view',
    async (who) => {
      const res = await request(app)
        .get(`/api/v1/listings/${restaurantListingId}/menu/manage`)
        .set(as(who));
      expectAllowed(res);
    },
  );

  test.each(['employee', 'editor', 'platformManagerB'])(
    '%s may not open the menu management view',
    async (who) => {
      const res = await request(app)
        .get(`/api/v1/listings/${restaurantListingId}/menu/manage`)
        .set(as(who));
      expectDenied(res);
    },
  );

  test.each(['employee', 'editor', 'viewer'])(
    '%s may set calendar availability (status only)',
    async (who) => {
      const res = await request(app)
        .post('/api/v1/availability')
        .set(as(who))
        .send({
          unitId,
          dateFrom: CALENDAR_DATE_FROM,
          dateTo: CALENDAR_DATE_TO,
          status: 'AVAILABLE',
        });
      expectAllowed(res);
    },
  );

  test.each(['employee', 'editor'])(
    '%s may not set a price override',
    async (who) => {
      const res = await request(app)
        .post('/api/v1/availability')
        .set(as(who))
        .send({
          unitId,
          dateFrom: CALENDAR_DATE_FROM,
          dateTo: CALENDAR_DATE_TO,
          status: 'AVAILABLE',
          priceOverrideAmount: 1,
          priceOverrideCurrency: 'AMD',
        });
      expect(res.status).toBe(403);
    },
  );

  test.each(['staffManager', 'platformManagerA'])(
    '%s may set a price override',
    async (who) => {
      const res = await request(app)
        .post('/api/v1/availability')
        .set(as(who))
        .send({
          unitId,
          dateFrom: CALENDAR_DATE_FROM,
          dateTo: CALENDAR_DATE_TO,
          status: 'AVAILABLE',
          priceOverrideAmount: 8_000,
          priceOverrideCurrency: 'AMD',
        });
      expectAllowed(res);
    },
  );

  test.each(['platformManagerB', 'ownerB', 'customer'])(
    '%s may not touch another company calendar',
    async (who) => {
      const res = await request(app)
        .post('/api/v1/availability')
        .set(as(who))
        .send({
          unitId,
          dateFrom: CALENDAR_DATE_FROM,
          dateTo: CALENDAR_DATE_TO,
          status: 'BLOCKED',
        });
      expectDenied(res);
    },
  );
});

describe('D24 bookings (Owner, Managers, Employees)', () => {
  test.each([
    'owner',
    'staffManager',
    'platformManagerA',
    'employee',
    'editor',
    'viewer',
    'customer',
    'admin',
    'support',
  ])('%s may view the booking', async (who) => {
    const res = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set(as(who));
    expect(res.status).toBe(200);
  });

  test.each(['platformManagerB', 'ownerB', 'otherCustomer', 'moderator'])(
    '%s may not view the booking',
    async (who) => {
      const res = await request(app)
        .get(`/api/v1/bookings/${bookingId}`)
        .set(as(who));
      expectDenied(res);
    },
  );

  test.each(['platformManagerB', 'ownerB', 'customer', 'moderator'])(
    '%s may not confirm the booking',
    async (who) => {
      const res = await request(app)
        .post(`/api/v1/bookings/${bookingId}/confirm`)
        .set(as(who));
      expectDenied(res);
    },
  );

  test('an Employee may confirm a pending booking', async () => {
    const res = await request(app)
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set(as('employee'));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CONFIRMED');
  });

  test.each(['staffManager', 'admin'])(
    'business state still applies: %s cannot confirm an already-confirmed booking',
    async (who) => {
      const res = await request(app)
        .post(`/api/v1/bookings/${bookingId}/confirm`)
        .set(as(who));
      expect(res.status).toBe(409);
    },
  );

  test('an invalid booking id is 404 for an Employee', async () => {
    const res = await request(app)
      .get(`/api/v1/bookings/${MISSING_ID}`)
      .set(as('employee'));
    expect(res.status).toBe(404);
  });

  test('a platform Manager lists the assigned company bookings; another company is refused', async () => {
    const allowed = await request(app)
      .get(`/api/v1/bookings?partnerId=${partnerAId}`)
      .set(as('platformManagerA'));
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.map((b) => b.id)).toContain(bookingId);

    const refused = await request(app)
      .get(`/api/v1/bookings?partnerId=${partnerAId}`)
      .set(as('platformManagerB'));
    expectDenied(refused);
  });

  test('a customer passing a company partnerId never sees other customers bookings', async () => {
    const res = await request(app)
      .get(`/api/v1/bookings?partnerId=${partnerAId}`)
      .set(as('otherCustomer'));
    if (res.status === 200) {
      expect(res.body.data.map((b) => b.id)).not.toContain(bookingId);
    } else {
      expectDenied(res);
    }
  });
});

describe('D24 analytics (Owner + Managers)', () => {
  const overview = (partnerId) =>
    `/api/v1/analytics/partner/overview?partnerId=${partnerId}&range=30`;

  test.each(['owner', 'staffManager', 'platformManagerA', 'multiRole'])(
    '%s may read company analytics',
    async (who) => {
      const res = await request(app).get(overview(partnerAId)).set(as(who));
      expect(res.status).toBe(200);
    },
  );

  test.each([
    'employee',
    'editor',
    'viewer',
    'multiCompany',
    'platformManagerB',
    'ownerB',
  ])('%s may not read company analytics', async (who) => {
    const res = await request(app).get(overview(partnerAId)).set(as(who));
    expectDenied(res);
  });

  test('the multi-company user is a Manager in company B, so B analytics are allowed', async () => {
    const res = await request(app)
      .get(overview(partnerBId))
      .set(as('multiCompany'));
    expect(res.status).toBe(200);
  });
});

describe('D24 Owner-only areas (finances, profile, staff)', () => {
  test('the Owner may read the payable balance and AI usage', async () => {
    const balance = await request(app)
      .get(`/api/v1/payments/partners/${partnerAId}/balance`)
      .set(as('owner'));
    expect(balance.status).toBe(200);
    const usage = await request(app)
      .get(`/api/v1/ai/partner/usage?partnerId=${partnerAId}`)
      .set(as('owner'));
    expect(usage.status).toBe(200);
  });

  test.each(['staffManager', 'platformManagerA', 'employee', 'viewer'])(
    '%s may not read company finances',
    async (who) => {
      const balance = await request(app)
        .get(`/api/v1/payments/partners/${partnerAId}/balance`)
        .set(as(who));
      expectDenied(balance);
      const usage = await request(app)
        .get(`/api/v1/ai/partner/usage?partnerId=${partnerAId}`)
        .set(as(who));
      expectDenied(usage);
    },
  );

  // A valid body, so a refusal is the authorization decision and never a
  // validation error; the refused write must leave the stored phone as is.
  test.each(['staffManager', 'platformManagerA', 'employee', 'moderator'])(
    '%s may not edit the company profile',
    async (who) => {
      const [[before]] = await pool.query(
        'SELECT phone FROM partners WHERE id = ?',
        [partnerAId],
      );
      const res = await request(app)
        .patch(`/api/v1/partners/${partnerAId}/profile`)
        .set(as(who))
        .send({ phone: '+37400001404' });
      expectDenied(res);
      const [[after]] = await pool.query(
        'SELECT phone FROM partners WHERE id = ?',
        [partnerAId],
      );
      expect(after.phone).toBe(before.phone);
    },
  );

  test('the Owner may edit the company profile', async () => {
    const res = await request(app)
      .patch(`/api/v1/partners/${partnerAId}/profile`)
      .set(as('owner'))
      .send({ phone: '+37400001414' });
    expect(res.status).toBe(200);
    expect(res.body.data.phone).toBe('+37400001414');
  });

  test.each(['staffManager', 'platformManagerA', 'employee'])(
    '%s may not invite staff',
    async (who) => {
      const res = await request(app)
        .post(`/api/v1/partners/${partnerAId}/staff/invitations`)
        .set(as(who))
        .send({
          email: `invite-${who}@example.test`,
          roleCode: 'BOOKING_MANAGER',
          locale: 'en',
        });
      expectDenied(res);
    },
  );

  test.each(['MANAGER', 'BOOKING_MANAGER'])(
    'the Owner may invite a %s',
    async (roleCode) => {
      const res = await request(app)
        .post(`/api/v1/partners/${partnerAId}/staff/invitations`)
        .set(as('owner'))
        .send({
          email: `p14-invite-${roleCode.toLowerCase()}-${Date.now()}@example.test`,
          roleCode,
          locale: 'en',
        });
      expect(res.status).toBe(201);
    },
  );

  test.each(['OWNER', 'EDITOR', 'ANALYTICS_VIEWER', 'ADMIN'])(
    'role manipulation: the Owner cannot invite as %s',
    async (roleCode) => {
      const res = await request(app)
        .post(`/api/v1/partners/${partnerAId}/staff/invitations`)
        .set(as('owner'))
        .send({
          email: `p14-invite-bad-${Date.now()}@example.test`,
          roleCode,
          locale: 'en',
        });
      expect(res.status).toBe(422);
    },
  );

  test('role manipulation: a member cannot be promoted to OWNER', async () => {
    const res = await request(app)
      .patch(`/api/v1/partners/${partnerAId}/staff/${employeeMembershipId}`)
      .set(as('owner'))
      .send({ roleCode: 'OWNER' });
    expect(res.status).toBe(422);
  });
});

// TD-078: an id must not tell a stranger that a record exists.
describe("another company's record answers exactly like a missing one", () => {
  const STRANGERS = ['ownerB', 'platformManagerB', 'otherCustomer'];
  const newListing = (partnerId) => ({
    partnerId,
    listingType: 'HOTEL',
    translations: [{ languageId, title: 'Not mine' }],
  });
  const RECORDS = {
    'a booking': ['get', (id) => `/bookings/${id}`, () => bookingId],
    'its history': ['get', (id) => `/bookings/${id}/history`, () => bookingId],
    'confirming a booking': [
      'post',
      (id) => `/bookings/${id}/confirm`,
      () => bookingId,
    ],
    'cancelling a booking': [
      'post',
      (id) => `/bookings/${id}/cancel`,
      () => bookingId,
    ],
    'a draft listing': ['get', (id) => `/listings/${id}`, () => draftListingId],
    'deleting it': ['delete', (id) => `/listings/${id}`, () => draftListingId],
    'editing a room': [
      'patch',
      (id) => `/availability/units/${id}`,
      () => unitId,
      () => ({ capacity: 3 }),
    ],
    'the staff list': [
      'get',
      (id) => `/partners/${id}/staff`,
      () => partnerAId,
    ],
    'the company balance': [
      'get',
      (id) => `/payments/partners/${id}/balance`,
      () => partnerAId,
    ],
    'the company bookings': [
      'get',
      (id) => `/bookings?partnerId=${id}`,
      () => partnerAId,
    ],
    'a company waiting for approval': [
      'post',
      () => '/listings',
      () => pendingPartnerId,
      newListing,
    ],
  };

  test.each(Object.keys(RECORDS))('%s', async (record) => {
    const [method, path, realId, body] = RECORDS[record];
    const answer = async (who, id) => {
      const res = await request(app)
        [method](`/api/v1${path(id)}`)
        .set(as(who))
        .send(body?.(id));
      const { request_id: requestId, ...error } = res.body.error ?? {};
      expect(requestId).toEqual(expect.any(String));
      return { status: res.status, error };
    };
    const answers = await Promise.all(
      STRANGERS.map(async (who) => [
        await answer(who, realId()),
        await answer(who, MISSING_ID),
      ]),
    );
    answers.forEach(([existing, missing]) => {
      expect(existing.status).toBe(404);
      expect(existing).toEqual(missing);
    });
  });
});

describe('Moderator, Support and Admin', () => {
  test('a Moderator may approve a pending company (TD-035)', async () => {
    const res = await request(app)
      .patch(`/api/v1/partners/admin/${pendingPartnerId}/verification-status`)
      .set(as('moderator'))
      .send({ status: 'APPROVED' });
    expect(res.status).toBe(200);
  });

  test.each([
    ['listing moderation queue', '/api/v1/listings/admin'],
    ['review moderation queue', '/api/v1/reviews/admin'],
    ['company list', '/api/v1/partners/admin'],
  ])('a Moderator may open the %s', async (label, path) => {
    const res = await request(app).get(path).set(as('moderator'));
    expect(res.status).toBe(200);
  });

  test('a Moderator may not perform unrelated admin operations (settings)', async () => {
    const res = await request(app)
      .post('/api/v1/admin/settings')
      .set(as('moderator'))
      .send({});
    expect(res.status).toBe(403);
  });

  test('Support may not approve a company', async () => {
    const res = await request(app)
      .patch(`/api/v1/partners/admin/${pendingPartnerId}/verification-status`)
      .set(as('support'))
      .send({ status: 'REJECTED' });
    expect(res.status).toBe(403);
  });

  test('a customer may not reach admin moderation', async () => {
    const res = await request(app)
      .patch(`/api/v1/partners/admin/${pendingPartnerId}/verification-status`)
      .set(as('customer'))
      .send({ status: 'REJECTED' });
    expect(res.status).toBe(403);
  });

  test('requests without a session are 401', async () => {
    const res = await request(app).get(`/api/v1/bookings/${bookingId}`);
    expect(res.status).toBe(401);
  });
});

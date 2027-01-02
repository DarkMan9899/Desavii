/**
 * `GET /managers/mine/dashboard` and `/managers/mine/analytics`: a Manager
 * sees every company assigned now, each one's figures on its own, and
 * nothing of any other company — also after an assignment has ended. An
 * administrator reads the same figures about them (`/managers/admin`).
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app from '../../../src/app.js';
import config from '../../../src/config/index.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { shiftDay } from '../../../src/core/domain/dashboardPeriod.js';
import { BUSINESS_TODAY } from '../../../src/infrastructure/database/businessDay.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { registerAccount } from '../helpers/registerAccount.js';
import { signIn } from '../helpers/signIn.js';
import {
  assignCompanies,
  createBooking,
  createCompany,
  createListing,
  lookupId,
} from '../helpers/companyRecords.js';

const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const HOUR_MS = 60 * 60 * 1000;

const people = {};
const companies = {};
const listings = {};
const bookings = {};
let today;

async function register(label) {
  const res = await registerAccount(app, {
    email: `mw-${label}-${RUN}@example.test`,
    password: 'ManagerWork-Pass1!',
    firstName: 'Work',
    lastName: label,
  });
  const { access_token: accessToken, user } = res.body.data;
  people[label] = { accessToken, id: user.id };
}

function read(who, path, { query = {}, language = 'en' } = {}) {
  return request(app)
    .get(`/api/v1/managers/mine/${path}`)
    .query(query)
    .set('Authorization', `Bearer ${people[who].accessToken}`)
    .set('Accept-Language', language);
}

const day = (offset) => shiftDay(today, offset);

async function book(name, company, status, from, to, extra = {}) {
  bookings[name] = await createBooking({
    partnerId: companies[company],
    listing: listings[company],
    customerUserId: people.guest.id,
    status,
    dateFrom: day(from),
    dateTo: day(to),
    ...extra,
  });
}

const setBooking = (name, assignment) =>
  getMysqlPool().query(`UPDATE bookings SET ${assignment} WHERE id = ?`, [
    bookings[name].id,
  ]);

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  const pool = getMysqlPool();
  [[{ today }]] = await pool.query(`SELECT ${BUSINESS_TODAY} AS today`);

  for (const label of ['owner', 'manager', 'newcomer', 'guest']) {
    // eslint-disable-next-line no-await-in-loop -- accounts one by one
    await register(label);
  }
  for (const name of ['north', 'south', 'ended', 'foreign']) {
    // eslint-disable-next-line no-await-in-loop -- the order gives the ids
    companies[name] = await createCompany(`${name} hotels`, people.owner.id);
    // eslint-disable-next-line no-await-in-loop -- see above
    listings[name] = await createListing(companies[name], {
      titles: { en: `Main of ${name}`, ru: `Главный ${name}` },
      unitCapacities: [1, 2],
    });
  }
  await createListing(companies.north, {
    titles: { en: 'Sent back' },
    status: 'DRAFT',
    moderationStatus: 'NEEDS_CHANGES',
  });
  await createListing(companies.north, {
    titles: { en: 'Archived' },
    status: 'ARCHIVED',
    isFrozen: true,
  });
  await assignCompanies(people.manager.id, [
    companies.north,
    companies.south,
    companies.ended,
  ]);
  await assignCompanies(people.newcomer.id, []);
  await pool.query(
    `UPDATE manager_companies SET deleted_at = CURRENT_TIMESTAMP(3)
     WHERE manager_user_id = ? AND partner_id = ?`,
    [people.manager.id, companies.ended],
  );

  await pool.query(
    `INSERT INTO availability_calendar
       (bookable_unit_id, \`date\`, status_id, quantity_available) VALUES (?, ?, ?, 0)`,
    [
      listings.south.unitIds[0],
      today,
      await lookupId('availability_statuses', 'AVAILABLE'),
    ],
  );

  await book('northNew', 'north', 'PENDING_VENDOR', 5, 6, {
    requestedHoursAgo: 1,
  });
  await book('southOld', 'south', 'PENDING_VENDOR', 9, 10, {
    requestedHoursAgo: 20,
  });
  await book('southNew', 'south', 'PENDING_VENDOR', 9, 10, {
    requestedHoursAgo: 2,
  });
  await book('northToday', 'north', 'CONFIRMED', 0, 2);
  await book('northNext', 'north', 'CONFIRMED', 3, 4);
  await book('southDone', 'south', 'COMPLETED', -9, -8);
  await book('southCancelled', 'south', 'CANCELLED_BY_CUSTOMER', 1, 2);
  await book('deleted', 'north', 'CONFIRMED', 0, 1);
  await book('endedToday', 'ended', 'CONFIRMED', 0, 1);
  await book('foreignRequest', 'foreign', 'PENDING_VENDOR', 1, 2);
  await setBooking('deleted', 'deleted_at = UTC_TIMESTAMP(3)');
  await setBooking(
    'southDone',
    'total_amount = 3000, created_at = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 10 DAY)',
  );
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('GET /managers/mine/dashboard', () => {
  test('adds up only the companies assigned now', async () => {
    const res = await read('manager', 'dashboard');

    expect(res.status).toBe(200);
    expect(res.body.data.today).toBe(today);
    expect(res.body.data.counts).toEqual({
      companies: 2,
      pending_requests: 3,
      bookings_today: 1,
      upcoming_bookings: 1,
      listings_need_attention: 1,
      units: 4,
      units_unavailable_today: 1,
    });
  });

  test('gives each company its own figures', async () => {
    const res = await read('manager', 'dashboard');
    const [north, south] = res.body.data.companies;

    expect(res.body.data.companies).toHaveLength(2);
    expect(north).toMatchObject({
      partner_id: companies.north,
      display_name: 'north hotels',
      logo_url: null,
      verification_status: 'APPROVED',
      bookings: { pending: 1, today: 1, upcoming: 1 },
      listings: {
        by_status: { PUBLISHED: 1, DRAFT: 1, ARCHIVED: 1 },
        need_attention: 1,
      },
      availability: { units: 2, unavailable_today: 0 },
    });
    expect(south).toMatchObject({
      partner_id: companies.south,
      bookings: { pending: 2, today: 0, upcoming: 0 },
      listings: { by_status: { PUBLISHED: 1 }, need_attention: 0 },
      availability: { units: 2, unavailable_today: 1 },
    });
  });

  test('names the requests waiting longest, with their company and deadline', async () => {
    const res = await read('manager', 'dashboard', { language: 'ru' });
    const { pending, companies: figures } = res.body.data;

    expect(pending.total).toBe(3);
    expect(pending.items.map(({ id }) => id)).toEqual([
      bookings.southOld.id,
      bookings.southNew.id,
      bookings.northNew.id,
    ]);
    const [oldest] = pending.items;
    expect(oldest).toMatchObject({
      partner_id: companies.south,
      company_name: 'south hotels',
      listing_title: 'Главный south',
    });
    expect(new Date(oldest.answer_by) - new Date(oldest.requested_at)).toBe(
      config.booking.pendingVendorSlaHours * HOUR_MS,
    );
    const south = figures.find((row) => row.partner_id === companies.south);
    expect(south.bookings.answer_by).toBe(oldest.answer_by);
  });

  test('a Manager without companies gets zeros, not errors', async () => {
    const res = await read('newcomer', 'dashboard');

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      counts: { companies: 0, pending_requests: 0, units: 0 },
      pending: { total: 0, items: [] },
      companies: [],
    });
  });

  test('is refused to somebody who is not a Manager, even an owner', async () => {
    expect((await read('owner', 'dashboard')).status).toBe(403);
  });
});

describe('GET /managers/mine/analytics', () => {
  const byId = (rows, key, value) =>
    Object.fromEntries(rows.map((row) => [row[key], row[value]]));

  test('counts the bookings of the assigned companies, without deleted ones', async () => {
    const { data } = (await read('manager', 'analytics')).body;

    expect(data.total).toBe(7);
    expect(byId(data.by_company, 'partner_id', 'booking_count')).toEqual({
      [companies.north]: 3,
      [companies.south]: 4,
    });
    expect(byId(data.bookings_by_status, 'status_code', 'total')).toEqual({
      PENDING_VENDOR: 3,
      CONFIRMED: 2,
      COMPLETED: 1,
      CANCELLED_BY_CUSTOMER: 1,
    });
    expect(byId(data.by_listing, 'listing_id', 'booking_count')).toEqual({
      [listings.north.id]: 3,
      [listings.south.id]: 4,
    });
    expect(data.booking_value_by_currency).toEqual([
      {
        currency_code: 'AMD',
        total: 5000,
        average: expect.closeTo(1666.67, 1),
        sample_size: 3,
      },
    ]);
  });

  test('narrows to one company and to business days', async () => {
    const oneCompany = await read('manager', 'analytics', {
      query: { companyId: companies.south },
    });
    expect(oneCompany.body.data.total).toBe(4);

    const lastWeek = await read('manager', 'analytics', {
      query: { dateFrom: day(-6), dateTo: today },
    });
    expect(lastWeek.body.data.total).toBe(6);

    const longAgo = await read('manager', 'analytics', {
      query: { dateTo: day(-9) },
    });
    expect(longAgo.body.data.total).toBe(1);
  });

  test('names listings in the language of the reader', async () => {
    const { data } = (await read('manager', 'analytics', { language: 'ru' }))
      .body;

    expect(byId(data.by_listing, 'listing_id', 'title')).toEqual({
      [listings.north.id]: 'Главный north',
      [listings.south.id]: 'Главный south',
    });
  });

  test.each(['ended', 'foreign'])(
    'answers 404 for a company that is not assigned: %s',
    async (name) => {
      const res = await read('manager', 'analytics', {
        query: { companyId: companies[name] },
      });

      expect(res.status).toBe(404);
    },
  );
});

describe('an administrator about one Manager', () => {
  let adminToken;

  const readAdmin = (path, query = {}) =>
    request(app)
      .get(`/api/v1/managers/admin${path}`)
      .query(query)
      .set('Authorization', `Bearer ${adminToken}`);
  const readDetail = async (who) =>
    (await readAdmin(`/${people[who].id}`)).body.data;
  const readRosterRow = async (who) => {
    const { data } = (await readAdmin('', { limit: 100 })).body;
    return data.find((row) => row.user_id === people[who].id);
  };

  /** The same figures, counted in the database without the code under test. */
  async function countInDatabase(managerUserId) {
    const [[row]] = await getMysqlPool().query(
      `SELECT COUNT(DISTINCT p.id) AS companies, COUNT(b.id) AS bookings
       FROM manager_companies mc
       JOIN partners p ON p.id = mc.partner_id AND p.deleted_at IS NULL
       LEFT JOIN bookings b ON b.partner_id = p.id AND b.deleted_at IS NULL
       WHERE mc.manager_user_id = ? AND mc.deleted_at IS NULL`,
      [managerUserId],
    );
    return row;
  }

  beforeAll(async () => {
    const session = await signIn(app, DEV_CREDENTIALS.admin);
    adminToken = session.body.data.access_token;
  });

  test('counts no deleted booking, no ended assignment and no other company', async () => {
    const { counts } = (await readDetail('manager')).dashboard;

    expect(counts).toEqual({ companies: 2, bookings: 7 });
    expect(counts).toEqual(await countInDatabase(people.manager.id));
  });

  test('reads the same number of bookings as the Manager', async () => {
    const { dashboard } = await readDetail('manager');
    const mine = (await read('manager', 'analytics')).body.data;

    expect(dashboard.counts.bookings).toBe(mine.total);
  });

  test('a Manager without companies has zeros', async () => {
    const detail = await readDetail('newcomer');

    expect(detail.assignments).toEqual([]);
    expect(detail.dashboard.counts).toEqual({ companies: 0, bookings: 0 });
    expect(detail.listings_created_count).toBe(0);
  });

  test('counts the listings they created, without deleted ones', async () => {
    const pool = getMysqlPool();
    const created = await createListing(companies.north, {
      titles: { en: 'Created by the manager' },
    });
    const deleted = await createListing(companies.north, {
      titles: { en: 'Created and deleted' },
    });
    await pool.query('UPDATE listings SET created_by = ? WHERE id IN (?)', [
      people.manager.id,
      [created.id, deleted.id],
    ]);
    await pool.query(
      'UPDATE listings SET deleted_at = UTC_TIMESTAMP(3) WHERE id = ?',
      [deleted.id],
    );

    expect((await readDetail('manager')).listings_created_count).toBe(1);
  });

  test('leaves out a deleted company, in the list of managers as well', async () => {
    const pool = getMysqlPool();
    const markSouth = (assignment) =>
      pool.query(
        `UPDATE partners SET deleted_at = ${assignment} WHERE id = ?`,
        [companies.south],
      );
    await markSouth('UTC_TIMESTAMP(3)');
    try {
      const { assignments, dashboard } = await readDetail('manager');

      expect(assignments.map((row) => row.partner_id)).toEqual([
        companies.north,
      ]);
      expect(dashboard.counts).toEqual({ companies: 1, bookings: 3 });
      expect((await readRosterRow('manager')).assigned_company_count).toBe(1);
    } finally {
      await markSouth('NULL');
    }
    expect((await readRosterRow('manager')).assigned_company_count).toBe(2);
  });
});

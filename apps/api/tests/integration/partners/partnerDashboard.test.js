/**
 * `GET /partners/:id/dashboard`: every number is about one company and all
 * of its records, a subject a role cannot open is `null`, and nobody else
 * gets an answer.
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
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
import {
  addMember,
  createBooking,
  createCompany,
  createListing,
  lookupId,
} from '../helpers/companyRecords.js';

const PASSWORD = 'PartnerDash-Pass1!';
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const HOUR_MS = 60 * 60 * 1000;

const people = {};
const listings = {};
const bookings = {};
let companyId;
let otherCompanyId;
let emptyCompanyId;
let today;

async function register(label) {
  const res = await registerAccount(app, {
    email: `dash-${label}-${RUN}@example.test`,
    password: PASSWORD,
    firstName: 'Dash',
    lastName: label,
  });
  const { access_token: accessToken, user } = res.body.data;
  people[label] = { accessToken, id: user.id };
}

function readDashboard(who, partnerId, { query = '', language = 'en' } = {}) {
  const req = request(app).get(
    `/api/v1/partners/${partnerId}/dashboard${query}`,
  );
  if (who) req.set('Authorization', `Bearer ${people[who].accessToken}`);
  return req.set('Accept-Language', language);
}

const day = (offset) => shiftDay(today, offset);
const ids = (list) => list.items.map((item) => item.id);

function book(name, status, from, to, extra = {}) {
  return async () => {
    bookings[name] = await createBooking({
      partnerId: companyId,
      listing: listings.main,
      customerUserId: people.customer.id,
      status,
      dateFrom: day(from),
      dateTo: day(to),
      ...extra,
    });
  };
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  const pool = getMysqlPool();
  [[{ today }]] = await pool.query(`SELECT ${BUSINESS_TODAY} AS today`);

  for (const label of [
    'owner',
    'manager',
    'employee',
    'stranger',
    'customer',
  ]) {
    // eslint-disable-next-line no-await-in-loop -- accounts one by one
    await register(label);
  }
  companyId = await createCompany('Dashboard Hotels', people.owner.id);
  otherCompanyId = await createCompany('Other Hotels', people.stranger.id);
  emptyCompanyId = await createCompany('Empty Hotels', people.owner.id);
  await addMember(companyId, people.manager.id, 'MANAGER');
  await addMember(companyId, people.employee.id, 'BOOKING_MANAGER');

  listings.main = await createListing(companyId, {
    titles: { hy: 'Գլխավոր', en: 'Main', ru: 'Главный' },
    unitCapacities: [1, 2, 3, 1],
  });
  listings.rejected = await createListing(companyId, {
    titles: { en: 'Sent back' },
    status: 'DRAFT',
    moderationStatus: 'NEEDS_CHANGES',
  });
  listings.draft = await createListing(companyId, {
    titles: { en: 'Plain draft' },
    status: 'DRAFT',
    moderationStatus: 'DRAFT',
  });
  listings.expiring = await createListing(companyId, {
    titles: { en: 'Ends tomorrow' },
    expiresInDays: 1,
  });
  listings.longLived = await createListing(companyId, {
    titles: { en: 'Ends in a month' },
    expiresInDays: 30,
  });
  listings.frozen = await createListing(companyId, {
    titles: { en: 'Period is over' },
    status: 'UNPUBLISHED',
    isFrozen: true,
  });
  listings.unitless = await createListing(companyId, {
    titles: { en: 'Nothing to book' },
    unitCapacities: [],
  });
  listings.archived = await createListing(companyId, {
    titles: { en: 'Archived' },
    status: 'ARCHIVED',
    moderationStatus: 'REJECTED',
  });

  // Of the main listing's four units: sold out, blocked, free, no row.
  const [soldOut, blocked, free] = listings.main.unitIds;
  await pool.query(
    `INSERT INTO availability_calendar
       (bookable_unit_id, \`date\`, status_id, quantity_available) VALUES ?`,
    [
      [
        [
          soldOut,
          today,
          await lookupId('availability_statuses', 'AVAILABLE'),
          0,
        ],
        [blocked, today, await lookupId('availability_statuses', 'BLOCKED'), 2],
        [free, today, await lookupId('availability_statuses', 'AVAILABLE'), 1],
        [free, day(1), await lookupId('availability_statuses', 'BLOCKED'), 0],
      ],
    ],
  );
  // The whole listing is closed today: its only unit cannot be booked.
  await pool.query(
    'INSERT INTO blackout_dates (listing_id, date_from, date_to) VALUES (?, ?, ?)',
    [listings.expiring.id, day(-1), today],
  );

  const steps = [
    book('newRequest', 'PENDING_VENDOR', 5, 6, { requestedHoursAgo: 1 }),
    book('oldRequest', 'PENDING_VENDOR', 9, 10, { requestedHoursAgo: 20 }),
    book('arrivesToday', 'CONFIRMED', 0, 2, { history: ['CONFIRMED'] }),
    book('stayingToday', 'CONFIRMED', -3, 1),
    book('leavesToday', 'CONFIRMED', -2, 0),
    book('leftYesterday', 'CONFIRMED', -4, -1),
    book('nextWeek', 'CONFIRMED', 7, 8),
    book('tomorrow', 'CONFIRMED', 1, 2),
    book('cancelledByGuest', 'CANCELLED_BY_CUSTOMER', 0, 1, {
      history: ['CONFIRMED', 'CANCELLED_BY_CUSTOMER'],
    }),
    book('cancelledByUs', 'CANCELLED_BY_VENDOR', 0, 1, {
      history: ['CANCELLED_BY_VENDOR'],
    }),
  ];
  for (const step of steps) {
    // eslint-disable-next-line no-await-in-loop -- the order gives the ids
    await step();
  }
  // Made eight days ago: before the last seven days.
  await pool.query(
    'UPDATE bookings SET created_at = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 8 DAY) WHERE id = ?',
    [bookings.leftYesterday.id],
  );
  const otherListing = await createListing(otherCompanyId, {
    titles: { en: 'Of another company' },
  });
  await createBooking({
    partnerId: otherCompanyId,
    listing: otherListing,
    customerUserId: people.customer.id,
    status: 'PENDING_VENDOR',
    dateFrom: today,
    dateTo: day(1),
  });
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('GET /partners/:id/dashboard — bookings', () => {
  test('lists unanswered requests, the longest waiting first, with their deadline', async () => {
    const res = await readDashboard('owner', companyId);

    expect(res.status).toBe(200);
    const { pending } = res.body.data.bookings;
    expect(pending.total).toBe(2);
    expect(ids(pending)).toEqual([
      bookings.oldRequest.id,
      bookings.newRequest.id,
    ]);
    const [oldest] = pending.items;
    expect(oldest).toMatchObject({
      booking_reference: bookings.oldRequest.reference,
      listing_title: 'Main',
      customer_display_name: 'Dash customer',
      date_from: day(9),
      date_to: day(10),
    });
    expect(new Date(oldest.answer_by) - new Date(oldest.requested_at)).toBe(
      config.booking.pendingVendorSlaHours * HOUR_MS,
    );
  });

  test('today: confirmed bookings that start, last through or end today', async () => {
    const res = await readDashboard('owner', companyId);
    const { today: onToday } = res.body.data.bookings;

    expect(res.body.data.today).toBe(today);
    expect(onToday.total).toBe(3);
    expect(ids(onToday)[0]).toBe(bookings.arrivesToday.id);
    expect(ids(onToday).sort()).toEqual(
      [
        bookings.arrivesToday.id,
        bookings.stayingToday.id,
        bookings.leavesToday.id,
      ].sort(),
    );
  });

  test('upcoming: confirmed bookings that start after today, the nearest first', async () => {
    const res = await readDashboard('owner', companyId);
    const { upcoming } = res.body.data.bookings;

    expect(upcoming.total).toBe(2);
    expect(ids(upcoming)).toEqual([bookings.tomorrow.id, bookings.nextWeek.id]);
  });

  test('the activity describes the chosen days and the days before them', async () => {
    const res = await readDashboard('owner', companyId, { query: '?range=7d' });
    const { range, bookings: read } = res.body.data;
    const { activity } = read;

    expect(range).toMatchObject({ key: '7d', from: day(-6), to: today });
    expect(activity.received).toEqual({ current: 9, previous: 1 });
    expect(activity.confirmed).toEqual({ current: 2, previous: 0 });
    expect(activity.cancelled).toEqual({ current: 2, previous: 0 });
    expect(activity.by_day).toHaveLength(7);
    expect(activity.by_day.at(-1)).toEqual({ day: today, total: 9 });
    const byStatus = Object.fromEntries(
      activity.by_status.map(({ status, total }) => [status, total]),
    );
    expect(byStatus).toEqual({
      CONFIRMED: 5,
      PENDING_VENDOR: 2,
      CANCELLED_BY_CUSTOMER: 1,
      CANCELLED_BY_VENDOR: 1,
    });
  });
});

describe('GET /partners/:id/dashboard — listings and availability', () => {
  test('counts every listing by status and names those that need attention', async () => {
    const res = await readDashboard('owner', companyId);
    const { by_status: byStatus, attention } = res.body.data.listings;

    expect(byStatus).toEqual({
      PUBLISHED: 4,
      DRAFT: 2,
      UNPUBLISHED: 1,
      ARCHIVED: 1,
    });
    expect(attention.total).toBe(4);
    expect(attention.items).toEqual([
      { id: listings.rejected.id, title: 'Sent back', reason: 'NEEDS_CHANGES' },
      { id: listings.frozen.id, title: 'Period is over', reason: 'EXPIRED' },
      {
        id: listings.expiring.id,
        title: 'Ends tomorrow',
        reason: 'EXPIRING_SOON',
      },
      {
        id: listings.unitless.id,
        title: 'Nothing to book',
        reason: 'NO_UNITS',
      },
    ]);
  });

  test('counts the units of published listings with nothing left today', async () => {
    const res = await readDashboard('owner', companyId);

    // Main: sold out + blocked. The one ending tomorrow: closed today.
    expect(res.body.data.availability).toEqual({
      units: 6,
      unavailable_today: 3,
    });
  });

  test('titles come in the language of the reader', async () => {
    const res = await readDashboard('owner', companyId, { language: 'ru' });

    expect(res.body.data.bookings.pending.items[0].listing_title).toBe(
      'Главный',
    );
  });

  test('a new company gets zeros, not errors', async () => {
    const res = await readDashboard('owner', emptyCompanyId);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      bookings: {
        pending: { total: 0, items: [] },
        today: { total: 0, items: [] },
        upcoming: { total: 0, items: [] },
        activity: { received: { current: 0, previous: 0 }, by_status: [] },
      },
      listings: { by_status: {}, attention: { total: 0, items: [] } },
      availability: { units: 0, unavailable_today: 0 },
    });
  });
});

describe('GET /partners/:id/dashboard — who may read it', () => {
  test('a company Manager sees everything the page shows', async () => {
    const res = await readDashboard('manager', companyId);

    expect(res.status).toBe(200);
    expect(res.body.data.listings).not.toBeNull();
    expect(res.body.data.availability).not.toBeNull();
  });

  test('an Employee sees bookings and availability, never the listings to manage', async () => {
    const res = await readDashboard('employee', companyId);

    expect(res.status).toBe(200);
    expect(res.body.data.bookings.pending.total).toBe(2);
    expect(res.body.data.availability).not.toBeNull();
    expect(res.body.data.listings).toBeNull();
  });

  test('another company sees only its own records', async () => {
    const own = await readDashboard('stranger', otherCompanyId);
    expect(own.body.data.bookings.pending.total).toBe(1);

    const foreign = await readDashboard('stranger', companyId);
    expect([403, 404]).toContain(foreign.status);
    expect(foreign.body.data).toBeNull();
  });

  test('a customer and a visitor get nothing', async () => {
    const customer = await readDashboard('customer', companyId);
    expect([403, 404]).toContain(customer.status);

    const visitor = await readDashboard(null, companyId);
    expect(visitor.status).toBe(401);
  });

  test('an unknown period is refused', async () => {
    const res = await readDashboard('owner', companyId, {
      query: '?range=year',
    });
    expect(res.status).toBe(422);
  });
});

/** `GET /bookings`: a customer's own bookings — grouped, ordered, named, and nobody else's. */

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
import { registerAccount } from '../helpers/registerAccount.js';
import {
  createBooking,
  createCompany,
  createListing,
} from '../helpers/companyRecords.js';

const PASSWORD = 'CustomerBookings-Pass1!';
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const DAY_MS = 24 * 60 * 60 * 1000;

const people = {};
const listings = {};
const bookings = {};
let companyId;

/** A calendar day this many days from today, in Asia/Yerevan. */
const day = (offset) =>
  new Date(Date.now() + offset * DAY_MS).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Yerevan',
  });

async function register(label) {
  const res = await registerAccount(app, {
    email: `mybookings-${label}-${RUN}@example.test`,
    password: PASSWORD,
    firstName: 'Lilit',
    lastName: `Sargsyan-${label}`,
  });
  const { access_token: accessToken, user } = res.body.data;
  people[label] = { accessToken, id: user.id };
}

function get(who, path = '', language = 'en') {
  const req = request(app)
    .get(`/api/v1/bookings${path}`)
    .set('Accept-Language', language);
  return who
    ? req.set('Authorization', `Bearer ${people[who].accessToken}`)
    : req;
}

const list = (query = {}, who = 'customer', language = 'en') =>
  get(who, `?${new URLSearchParams(query)}`, language);

const names = (res) =>
  res.body.data.map(({ id }) =>
    Object.keys(bookings).find((name) => bookings[name].id === id),
  );

const book = (status, from, to, extra = {}) =>
  createBooking({
    partnerId: companyId,
    listing: listings.open,
    customerUserId: people.customer.id,
    status,
    dateFrom: day(from),
    dateTo: day(to),
    ...extra,
  });

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  for (const label of ['owner', 'customer', 'other']) {
    // eslint-disable-next-line no-await-in-loop -- accounts one by one
    await register(label);
  }
  companyId = await createCompany('Listed Hotels', people.owner.id);
  listings.open = await createListing(companyId, {
    titles: { hy: 'Սևան հանգիստ', en: 'Sevan Retreat', ru: 'Отдых Севан' },
  });
  listings.closed = await createListing(companyId, {
    titles: { en: 'Closed Rooms' },
    status: 'UNPUBLISHED',
  });

  // Made in this order; the days of travel are in another.
  bookings.later = await book('CONFIRMED', 40, 42);
  bookings.sooner = await book('CONFIRMED', 5, 7, { listing: listings.closed });
  bookings.underWay = await book('CONFIRMED', -1, 1);
  bookings.lastDay = await book('CONFIRMED', -3, 0);
  bookings.over = await book('CONFIRMED', -9, -1);
  bookings.waiting = await book('PENDING_VENDOR', 20, 22, {
    history: ['PENDING_VENDOR'],
  });
  bookings.completed = await book('COMPLETED', -30, -28);
  bookings.noShow = await book('NO_SHOW', -20, -19);
  bookings.rejected = await book('REJECTED', 12, 13);
  bookings.cancelledByMe = await book('CANCELLED_BY_CUSTOMER', 14, 15);
  bookings.cancelledByCompany = await book('CANCELLED_BY_VENDOR', 16, 17);
  bookings.expired = await book('EXPIRED', 18, 19);
  bookings.foreign = await book('CONFIRMED', 6, 8, {
    customerUserId: people.other.id,
  });
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('a customer’s booking list', () => {
  test.each([
    ['requests', ['waiting']],
    ['upcoming', ['lastDay', 'later', 'sooner', 'underWay']],
    ['past', ['completed', 'noShow', 'over']],
    ['closed', ['cancelledByCompany', 'cancelledByMe', 'expired', 'rejected']],
  ])('the group "%s"', async (group, expected) => {
    const res = await list({ group });
    expect(res.status).toBe(200);
    expect(names(res).sort()).toEqual(expected);
  });

  test('the groups together are every booking, each once', async () => {
    const all = names(await list({ limit: 100 }));
    const grouped = await Promise.all(
      ['requests', 'upcoming', 'past', 'closed'].map((group) =>
        list({ group, limit: 100 }),
      ),
    );
    expect(grouped.flatMap(names).sort()).toEqual([...all].sort());
    expect(all).toHaveLength(12);
    expect(all).not.toContain('foreign');
  });

  test('by the day of travel, nearest first, page by page', async () => {
    const seen = [];
    let cursor;
    do {
      // eslint-disable-next-line no-await-in-loop -- each page needs the last one's cursor
      const res = await list({
        group: 'upcoming',
        sort: 'soonest',
        limit: 1,
        ...(cursor && { cursor }),
      });
      seen.push(...names(res));
      cursor = res.body.meta.next_cursor;
    } while (cursor && seen.length < 10);
    expect(seen).toEqual(['lastDay', 'underWay', 'sooner', 'later']);
  });

  test('newest and oldest first go by when the booking was made', async () => {
    const newest = names(await list({ group: 'upcoming', sort: 'newest' }));
    expect(newest).toEqual(['lastDay', 'underWay', 'sooner', 'later']);
    const oldest = names(await list({ group: 'upcoming', sort: 'oldest' }));
    expect(oldest).toEqual([...newest].reverse());
  });

  test('one status', async () => {
    expect(names(await list({ status: 'EXPIRED' }))).toEqual(['expired']);
  });

  test('says what was booked, where, when and in the reader’s language', async () => {
    const res = await list({ status: 'PENDING_VENDOR' }, 'customer', 'ru');
    expect(res.body.data[0]).toMatchObject({
      listing_title: 'Отдых Севан',
      listing_type: 'HOTEL',
      listing_is_public: true,
      partner_display_name: 'Listed Hotels',
      date_from: day(20),
      date_to: day(22),
      quantity: 1,
      item_count: 1,
      bookable_unit_type: 'HOTEL_ROOM',
      has_menu_preorder: false,
      has_extras: false,
    });
  });

  test('a listing no longer public keeps its name and is marked so', async () => {
    const res = await list({ group: 'upcoming' });
    const row = res.body.data.find(({ id }) => id === bookings.sooner.id);
    expect(row).toMatchObject({
      listing_title: 'Closed Rooms',
      listing_is_public: false,
    });
  });

  test('a booking is listed once however many items and pictures it has', async () => {
    const pool = getMysqlPool();
    await pool.query(
      `INSERT INTO booking_items
         (booking_id, bookable_unit_id, date_from, date_to, quantity, unit_price_amount)
       VALUES (?, ?, ?, ?, 2, 1000)`,
      [bookings.later.id, listings.open.unitIds[0], day(43), day(44)],
    );
    const res = await list({ group: 'upcoming' });
    const rows = res.body.data.filter(({ id }) => id === bookings.later.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      date_from: day(40),
      date_to: day(44),
      quantity: 3,
      item_count: 2,
    });
  });
});

describe('who may read it', () => {
  test('nobody without signing in', async () => {
    expect((await list({}, null)).status).toBe(401);
  });

  test('another customer gets only their own', async () => {
    expect(names(await list({ limit: 100 }, 'other'))).toEqual(['foreign']);
  });

  test.each([
    ['an unknown group', { group: 'mine' }],
    ['an unknown order', { sort: 'cheapest' }],
    ['a group of a company’s bookings', { group: 'past', partnerId: 1 }],
    ['the travel order of a company’s', { sort: 'soonest', partnerId: 1 }],
    ['a group of the whole platform', { group: 'past', viewAll: 'true' }],
  ])('refuses %s', async (_, query) => {
    expect((await list(query)).status).toBe(422);
  });

  test('a foreign booking and its history do not exist for them', async () => {
    const { id } = bookings.foreign;
    expect((await get('customer', `/${id}`)).status).toBe(404);
    expect((await get('customer', `/${id}/history`)).status).toBe(404);
  });
});

describe('the history a customer reads', () => {
  test('never says which member of the company answered', async () => {
    const { id } = bookings.waiting;
    await getMysqlPool().query(
      `INSERT INTO booking_status_history (booking_id, from_status_id, to_status_id, changed_by)
       SELECT ?, pending.id, confirmed.id, ?
       FROM booking_statuses pending JOIN booking_statuses confirmed
       WHERE pending.code = 'PENDING_VENDOR' AND confirmed.code = 'CONFIRMED'`,
      [id, people.owner.id],
    );
    const own = await get('customer', `/${id}/history`);
    expect(own.body.data.map((entry) => entry.to_status)).toEqual([
      'PENDING_VENDOR',
      'CONFIRMED',
    ]);
    expect(own.body.data.at(-1).changed_by).toBeNull();

    const company = await get('owner', `/${id}/history`);
    expect(company.body.data.at(-1).changed_by).toBe(people.owner.id);
  });
});

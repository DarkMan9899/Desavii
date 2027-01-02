/**
 * Phase 2.1 Admin workspace: ordering and paging shared by the Admin
 * lists, and the search and dates of the platform-wide booking list.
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

const LISTS = [
  ['/users', {}],
  ['/partners/admin', {}],
  ['/listings/admin', {}],
  ['/bookings', { viewAll: true }],
  ['/payments', { viewAll: true }],
  ['/reviews/admin', {}],
  ['/contact/admin', {}],
  ['/managers/admin', {}],
];

// Business days on which no other test makes a booking.
const FIRST_BOOKING = {
  reference: 'BK-LISTTEST-1',
  madeAt: '2001-03-04 00:30',
};
const SECOND_BOOKING = {
  reference: 'BK-LISTTEST-2',
  madeAt: '2001-03-05 23:30',
};

let accessToken;
let pool;

function list(path, query) {
  return request(app)
    .get(`/api/v1${path}`)
    .query(query)
    .set('Authorization', `Bearer ${accessToken}`);
}

async function createListing() {
  const vendor = await signIn(app, DEV_CREDENTIALS.vendor);
  const [[ids]] = await pool.query(
    `SELECT (SELECT id FROM partners WHERE slug = 'yerevan-boutique-hospitality') AS partnerId,
            (SELECT id FROM languages WHERE code = 'en') AS languageId`,
  );
  const res = await request(app)
    .post('/api/v1/listings')
    .set('Authorization', `Bearer ${vendor.body.data.access_token}`)
    .send({
      partnerId: ids.partnerId,
      listingType: 'HOTEL',
      translations: [{ languageId: ids.languageId, title: 'List Test' }],
    });
  return res.body.data.id;
}

async function insertBooking(listingId, { reference, madeAt }) {
  await pool.query(
    `INSERT INTO bookings
       (booking_reference, customer_user_id, partner_id, listing_id,
        booking_type_id, status_id, payment_status_id, currency_id,
        guest_contact_snapshot, subtotal_amount, total_amount, requested_at,
        created_at)
     SELECT ?, u.id, l.partner_id, l.id, bt.id, bs.id, ps.id, c.id,
            JSON_OBJECT('fullName', 'List Test'), 1000, 1000, NOW(),
            DATE_SUB(?, INTERVAL
              (TIMESTAMPDIFF(MINUTE, NOW(), UTC_TIMESTAMP()) + 240) MINUTE)
     FROM users u
     JOIN listings l ON l.id = ?
     JOIN booking_types bt ON bt.code = 'HOTEL_ROOM_BOOKING'
     JOIN booking_statuses bs ON bs.code = 'CONFIRMED'
     JOIN payment_statuses ps ON ps.code = 'PAY_AT_PROPERTY'
     JOIN currencies c ON c.code = 'AMD'
     WHERE u.email = ?`,
    [reference, madeAt, listingId, DEV_CREDENTIALS.customer.email],
  );
}

async function deleteBookings() {
  await pool.query('DELETE FROM bookings WHERE booking_reference IN (?)', [
    [FIRST_BOOKING.reference, SECOND_BOOKING.reference],
  ]);
}

const references = ({ body }) =>
  body.data.map(({ booking_reference: reference }) => reference);

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();
  const res = await signIn(app, DEV_CREDENTIALS.admin);
  accessToken = res.body.data.access_token;
  await deleteBookings();
  const listingId = await createListing();
  await insertBooking(listingId, FIRST_BOOKING);
  await insertBooking(listingId, SECOND_BOOKING);
}, 60_000);

afterAll(async () => {
  await deleteBookings();
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('Admin list ordering', () => {
  test.each(LISTS)('%s accepts both orders only', async (path, query) => {
    const [newest, oldest, unknown] = await Promise.all([
      list(path, { ...query, sort: 'newest' }),
      list(path, { ...query, sort: 'oldest' }),
      list(path, { ...query, sort: 'name' }),
    ]);
    expect(newest.status).toBe(200);
    expect(oldest.status).toBe(200);
    expect(newest.body.meta).toEqual(
      expect.objectContaining({ has_more: expect.any(Boolean) }),
    );
    expect(unknown.status).toBe(422);
  });

  test('the next page continues in the chosen direction', async () => {
    const readIds = async (sort) => {
      const first = await list('/users', { sort, limit: 2 });
      const second = await list('/users', {
        sort,
        limit: 2,
        cursor: first.body.meta.next_cursor,
      });
      return [...first.body.data, ...second.body.data].map(({ id }) => id);
    };
    const oldest = await readIds('oldest');
    const newest = await readIds('newest');
    expect(oldest).toEqual([...oldest].sort((a, b) => a - b));
    expect(newest).toEqual([...newest].sort((a, b) => b - a));
    expect(new Set(oldest).size).toBe(oldest.length);
  });
});

describe('GET /bookings?viewAll=true search', () => {
  test('finds a booking by its reference', async () => {
    const res = await list('/bookings', {
      viewAll: true,
      keyword: SECOND_BOOKING.reference,
    });
    expect(references(res)).toEqual([SECOND_BOOKING.reference]);
  });

  test('finds bookings by the customer’s email', async () => {
    const res = await list('/bookings', {
      viewAll: true,
      keyword: DEV_CREDENTIALS.customer.email,
      createdTo: '2001-12-31',
    });
    expect(references(res)).toEqual([
      SECOND_BOOKING.reference,
      FIRST_BOOKING.reference,
    ]);
  });

  test('a wildcard-free unknown word finds nothing', async () => {
    const res = await list('/bookings', { viewAll: true, keyword: 'nobody~' });
    expect(res.body.data).toEqual([]);
  });

  test.each([
    ['2001-03-04', '2001-03-04', [FIRST_BOOKING.reference]],
    ['2001-03-05', '2001-03-05', [SECOND_BOOKING.reference]],
    [
      '2001-03-04',
      '2001-03-05',
      [SECOND_BOOKING.reference, FIRST_BOOKING.reference],
    ],
    ['2001-03-06', '2001-03-31', []],
  ])(
    'made between %s and %s (Yerevan days)',
    async (createdFrom, createdTo, expected) => {
      const res = await list('/bookings', {
        viewAll: true,
        createdFrom,
        createdTo,
      });
      expect(references(res)).toEqual(expected);
    },
  );

  test('an impossible date is a validation error', async () => {
    const res = await list('/bookings', {
      viewAll: true,
      createdFrom: '2001-02-30',
    });
    expect(res.status).toBe(422);
  });
});

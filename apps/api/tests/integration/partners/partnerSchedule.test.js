/**
 * `GET /partners/:id/schedule` and `GET /partners/:id/booking-changes`: the
 * day of one company, for whoever may view its bookings and nobody else.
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
import { shiftDay } from '../../../src/core/domain/dashboardPeriod.js';
import { BUSINESS_TODAY } from '../../../src/infrastructure/database/businessDay.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { registerAccount } from '../helpers/registerAccount.js';
import {
  addMember,
  assignCompanies,
  createBooking,
  createCompany,
  createListing,
} from '../helpers/companyRecords.js';

const PASSWORD = 'PartnerSchedule-Pass1!';
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const people = {};
const bookings = {};
let companyId;
let otherCompanyId;
let emptyCompanyId;
let today;

async function register(label) {
  const res = await registerAccount(app, {
    email: `schedule-${label}-${RUN}@example.test`,
    password: PASSWORD,
    firstName: 'Day',
    lastName: label,
  });
  const { access_token: accessToken, user } = res.body.data;
  people[label] = { accessToken, id: user.id };
}

function read(who, path, language = 'en') {
  const req = request(app).get(`/api/v1/partners/${path}`);
  if (who) req.set('Authorization', `Bearer ${people[who].accessToken}`);
  return req.set('Accept-Language', language);
}

const day = (offset) => shiftDay(today, offset);
const ids = (rows) => rows.map(({ id }) => id);

/** The hour of a booking and who made its latest change. */
async function refine(name, { startTime, changedBy }) {
  const { id } = bookings[name];
  const pool = getMysqlPool();
  if (startTime) {
    await pool.query(
      `UPDATE booking_items
       SET start_time = ?, unit_label_snapshot = ?, guest_count = 2
       WHERE booking_id = ?`,
      [startTime, `Table ${name}`, id],
    );
  }
  if (changedBy) {
    await pool.query(
      'UPDATE booking_status_history SET changed_by = ? WHERE booking_id = ?',
      [changedBy, id],
    );
  }
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  [[{ today }]] = await getMysqlPool().query(
    `SELECT ${BUSINESS_TODAY} AS today`,
  );

  for (const label of [
    'owner',
    'manager',
    'employee',
    'assigned',
    'stranger',
    'customer',
  ]) {
    // eslint-disable-next-line no-await-in-loop -- accounts one by one
    await register(label);
  }
  companyId = await createCompany('Schedule Hotels', people.owner.id);
  otherCompanyId = await createCompany('Next Door', people.stranger.id);
  emptyCompanyId = await createCompany('Quiet Hotels', people.owner.id);
  await addMember(companyId, people.manager.id, 'MANAGER');
  await addMember(companyId, people.employee.id, 'BOOKING_MANAGER');
  await assignCompanies(people.assigned.id, [companyId]);

  const listing = await createListing(companyId, {
    titles: { hy: 'Գլխավոր', en: 'Main', ru: 'Главный' },
  });
  const book = async (name, status, from, to, extra = {}) => {
    bookings[name] = await createBooking({
      partnerId: companyId,
      listing,
      customerUserId: people.customer.id,
      status,
      dateFrom: day(from),
      dateTo: day(to),
      ...extra,
    });
  };
  await book('continues', 'CONFIRMED', -2, 2);
  await book('ends', 'CONFIRMED', -2, 0, { history: ['CONFIRMED'] });
  await book('evening', 'CONFIRMED', 0, 0, { history: ['CONFIRMED'] });
  await book('morning', 'PENDING_VENDOR', 0, 0, {
    history: ['PENDING_VENDOR'],
  });
  await book('done', 'COMPLETED', -1, 0, { history: ['COMPLETED'] });
  await book('refused', 'REJECTED', 0, 0, { history: ['REJECTED'] });
  await book('cancelled', 'CANCELLED_BY_CUSTOMER', 0, 1, {
    history: ['CANCELLED_BY_CUSTOMER'],
  });
  await book('tomorrow', 'CONFIRMED', 1, 1);
  await refine('evening', {
    startTime: '19:00:00',
    changedBy: people.owner.id,
  });
  await refine('morning', { startTime: '09:30:00' });
  await refine('cancelled', { changedBy: people.customer.id });
  await refine('done', { changedBy: people.employee.id });

  const foreign = await createListing(otherCompanyId, {
    titles: { en: 'Not ours' },
  });
  bookings.foreign = await createBooking({
    partnerId: otherCompanyId,
    listing: foreign,
    customerUserId: people.customer.id,
    status: 'CONFIRMED',
    dateFrom: today,
    dateTo: today,
    history: ['CONFIRMED'],
  });
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('GET /partners/:id/schedule', () => {
  test('without a date it is today: by the hour, then who leaves, then who stays', async () => {
    const res = await read('employee', `${companyId}/schedule`);

    expect(res.status).toBe(200);
    const { data } = res.body;
    expect(data).toMatchObject({ today, date: today, total: 5 });
    expect(ids(data.bookings)).toEqual([
      bookings.morning.id,
      bookings.evening.id,
      bookings.ends.id,
      bookings.done.id,
      bookings.continues.id,
    ]);
    expect(data.bookings.map(({ phase }) => phase)).toEqual([
      'STARTS',
      'STARTS',
      'ENDS',
      'ENDS',
      'CONTINUES',
    ]);
  });

  test('a booking says what was booked, for whom and in which status', async () => {
    const res = await read('employee', `${companyId}/schedule`);
    const [morning] = res.body.data.bookings;

    expect(morning).toMatchObject({
      booking_reference: bookings.morning.reference,
      booking_type: 'HOTEL_ROOM_BOOKING',
      status: 'PENDING_VENDOR',
      listing_title: 'Main',
      customer_display_name: 'Day customer',
      date_from: today,
      date_to: today,
    });
    expect(morning.items).toEqual([
      expect.objectContaining({
        unit_label: 'Table morning',
        bookable_unit_type: 'HOTEL_ROOM',
        quantity: 1,
        guest_count: 2,
        start_time: '09:30:00',
      }),
    ]);
  });

  test('it carries neither money nor the contacts of a guest', async () => {
    const res = await read('employee', `${companyId}/schedule`);
    const text = JSON.stringify(res.body.data);

    expect(text).not.toMatch(/amount|price|currency|payment/i);
    expect(text).not.toMatch(/email|phone|guest-contact/i);
  });

  test('another day has its own bookings', async () => {
    const res = await read(
      'employee',
      `${companyId}/schedule?date=${day(1)}`,
      'ru',
    );

    expect(res.body.data).toMatchObject({ today, date: day(1), total: 2 });
    expect(ids(res.body.data.bookings)).toEqual([
      bookings.tomorrow.id,
      bookings.continues.id,
    ]);
    expect(res.body.data.bookings[0].listing_title).toBe('Главный');
  });

  test('a day without bookings is an empty list', async () => {
    const res = await read('owner', `${emptyCompanyId}/schedule`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ total: 0, bookings: [] });
  });

  test.each(['2026-02-30', 'tomorrow', '2026-1-1'])(
    'the date %s is refused',
    async (date) => {
      const res = await read('employee', `${companyId}/schedule?date=${date}`);
      expect(res.status).toBe(422);
    },
  );
});

describe('GET /partners/:id/booking-changes', () => {
  test('the newest first, with who made the change; a new request is not one', async () => {
    const res = await read('employee', `${companyId}/booking-changes`);

    expect(res.status).toBe(200);
    const { data } = res.body;
    expect(data.map(({ booking_id: id }) => id)).toEqual([
      bookings.cancelled.id,
      bookings.refused.id,
      bookings.done.id,
      bookings.evening.id,
      bookings.ends.id,
    ]);
    expect(data.map(({ actor }) => actor)).toEqual([
      'GUEST',
      'SYSTEM',
      'SELF',
      'COMPANY',
      'SYSTEM',
    ]);
    expect(data[0]).toMatchObject({
      booking_reference: bookings.cancelled.reference,
      listing_title: 'Main',
      customer_display_name: 'Day customer',
      to_status: 'CANCELLED_BY_CUSTOMER',
    });
    expect(Object.keys(data[0])).not.toContain('changed_by');
  });

  test('a change older than a week is left out', async () => {
    const pool = getMysqlPool();
    const move = (days) =>
      pool.query(
        `UPDATE booking_status_history
         SET created_at = DATE_ADD(created_at, INTERVAL ? DAY)
         WHERE booking_id = ?`,
        [days, bookings.ends.id],
      );
    await move(-8);
    const res = await read('employee', `${companyId}/booking-changes`);
    await move(8);

    expect(res.body.data.map(({ booking_id: id }) => id)).not.toContain(
      bookings.ends.id,
    );
    expect(res.body.data).toHaveLength(4);
  });
});

describe.each(['schedule', 'booking-changes'])(
  'who may read %s of a company',
  (resource) => {
    test.each(['owner', 'manager', 'employee', 'assigned'])(
      'its %s',
      async (who) => {
        const res = await read(who, `${companyId}/${resource}`);
        expect(res.status).toBe(200);
      },
    );

    test.each(['stranger', 'customer'])('not a %s', async (who) => {
      const res = await read(who, `${companyId}/${resource}`);
      expect(res.status).toBe(404);
      expect(res.body.data).toBeNull();
    });

    test('not its own Employee in another company', async () => {
      const res = await read('employee', `${otherCompanyId}/${resource}`);
      expect(res.status).toBe(404);
    });

    test('not a visitor', async () => {
      const res = await read(null, `${companyId}/${resource}`);
      expect(res.status).toBe(401);
    });

    test('an Employee who was removed loses it at once', async () => {
      const pool = getMysqlPool();
      await pool.query(
        `UPDATE partner_employees SET deleted_at = UTC_TIMESTAMP(3)
         WHERE partner_id = ? AND user_id = ?`,
        [companyId, people.employee.id],
      );
      const res = await read('employee', `${companyId}/${resource}`);
      await pool.query(
        `UPDATE partner_employees SET deleted_at = NULL
         WHERE partner_id = ? AND user_id = ?`,
        [companyId, people.employee.id],
      );
      expect(res.status).toBe(404);
    });
  },
);

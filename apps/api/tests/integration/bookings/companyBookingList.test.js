/** `GET /bookings?partnerId=`: how a company finds its bookings, and only its own. */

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
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { registerAccount } from '../helpers/registerAccount.js';
import {
  addMember,
  createBooking,
  createCompany,
  createListing,
} from '../helpers/companyRecords.js';

const HOUR_MS = 60 * 60 * 1000;
const PASSWORD = 'CompanyBookings-Pass1!';
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const people = {};
const listings = {};
const bookings = {};
let companyId;
let otherCompanyId;

const emailOf = (label) => `cbookings-${label}-${RUN}@example.test`;

async function register(label) {
  const res = await registerAccount(app, {
    email: emailOf(label),
    password: PASSWORD,
    firstName: 'Lilit',
    lastName: `Sargsyan-${label}`,
  });
  const { access_token: accessToken, user } = res.body.data;
  people[label] = { accessToken, id: user.id };
}

function get(who, path) {
  return request(app)
    .get(`/api/v1/bookings${path}`)
    .set('Authorization', `Bearer ${people[who].accessToken}`)
    .set('Accept-Language', 'en');
}

const list = (who, partnerId, query = {}) =>
  get(who, `?${new URLSearchParams({ partnerId, ...query })}`);

const names = (res) =>
  res.body.data
    .map(({ id }) =>
      Object.keys(bookings).find((name) => bookings[name].id === id),
    )
    .sort();

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  for (const label of ['owner', 'employee', 'stranger', 'customer']) {
    // eslint-disable-next-line no-await-in-loop -- accounts one by one
    await register(label);
  }
  companyId = await createCompany('Searched Hotels', people.owner.id);
  otherCompanyId = await createCompany('Other Searched', people.stranger.id);
  await addMember(companyId, people.employee.id, 'BOOKING_MANAGER');

  listings.sea = await createListing(companyId, {
    titles: { hy: 'Սևան հանգիստ', en: 'Sevan Retreat', ru: 'Отдых Севан' },
  });
  listings.city = await createListing(companyId, {
    titles: { en: 'City Rooms' },
  });
  listings.foreign = await createListing(otherCompanyId, {
    titles: { en: 'Sevan Rival' },
  });
  const common = { partnerId: companyId, customerUserId: people.customer.id };
  bookings.may = await createBooking({
    ...common,
    listing: listings.sea,
    status: 'CONFIRMED',
    dateFrom: '2027-05-10',
    dateTo: '2027-05-14',
    guestContact: {
      fullName: 'Marco Rossi',
      email: 'marco@example.test',
      phone: '+390612345',
    },
  });
  bookings.june = await createBooking({
    ...common,
    listing: listings.city,
    status: 'PENDING_VENDOR',
    dateFrom: '2027-06-01',
    dateTo: '2027-06-03',
  });
  bookings.foreign = await createBooking({
    partnerId: otherCompanyId,
    customerUserId: people.customer.id,
    listing: listings.foreign,
    status: 'CONFIRMED',
    dateFrom: '2027-05-10',
    dateTo: '2027-05-14',
  });
  await getMysqlPool().query(
    "UPDATE bookings SET created_at = '2026-03-05 10:00:00' WHERE id = ?",
    [bookings.may.id],
  );
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('a company’s booking list', () => {
  test('names the listing and the customer of each booking', async () => {
    const res = await list('employee', companyId);

    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['june', 'may']);
    const may = res.body.data.find(({ id }) => id === bookings.may.id);
    expect(may).toMatchObject({
      listing_title: 'Sevan Retreat',
      customer_display_name: 'Lilit Sargsyan-customer',
    });
  });

  test.each([
    ['its reference', () => bookings.may.reference, ['may']],
    ['the guest’s name', () => 'rossi', ['may']],
    ['the guest’s phone', () => '390612', ['may']],
    ['the guest’s email', () => 'marco@', ['may']],
    ['the listing in any language', () => 'Севан', ['may']],
    ['the customer', () => 'Sargsyan-customer', ['june', 'may']],
  ])('finds a booking by %s', async (_, keyword, expected) => {
    const res = await list('owner', companyId, { keyword: keyword() });
    expect(names(res)).toEqual(expected);
  });

  test('never by the account’s own email: the company does not see it', async () => {
    const res = await list('owner', companyId, {
      keyword: emailOf('customer'),
    });
    expect(names(res)).toEqual([]);
  });

  test.each([
    ['days inside a stay', { from: '2027-05-12', to: '2027-05-12' }, ['may']],
    ['days between stays', { from: '2027-05-15', to: '2027-05-31' }, []],
    ['from a day on', { from: '2027-05-20' }, ['june']],
    ['a status', { status: 'PENDING_VENDOR' }, ['june']],
    [
      'the day it was made',
      { createdFrom: '2026-03-05', createdTo: '2026-03-05' },
      ['may'],
    ],
  ])('filters by %s', async (_, query, expected) => {
    expect(names(await list('owner', companyId, query))).toEqual(expected);
  });

  test('filters by listing, and never reaches another company’s', async () => {
    const own = await list('owner', companyId, { listingId: listings.city.id });
    expect(names(own)).toEqual(['june']);

    const foreign = await list('owner', companyId, {
      listingId: listings.foreign.id,
    });
    expect(names(foreign)).toEqual([]);
  });

  test('a stranger to the company gets no list', async () => {
    const res = await list('stranger', companyId, { keyword: 'Rossi' });
    expect([403, 404]).toContain(res.status);
  });
});

describe('one booking', () => {
  test('the company sees whose booking it is and of which listing', async () => {
    const res = await get('employee', `/${bookings.may.id}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      listing_title: 'Sevan Retreat',
      customer_display_name: 'Lilit Sargsyan-customer',
    });
  });

  test('the company is told until when a request waits for its answer', async () => {
    const waiting = await get('employee', `/${bookings.june.id}`);
    const { answer_by: answerBy, requested_at: requestedAt } =
      waiting.body.data;
    expect(Date.parse(answerBy) - Date.parse(requestedAt)).toBe(
      config.booking.pendingVendorSlaHours * HOUR_MS,
    );

    const confirmed = await get('employee', `/${bookings.may.id}`);
    expect(confirmed.body.data.answer_by).toBeNull();
  });

  // Phase 2.6: the customer's own pages name the place and the deadline.
  test('the customer sees the booked place and until when the company can answer', async () => {
    const waiting = await get('customer', `/${bookings.june.id}`);

    expect(waiting.status).toBe(200);
    expect(waiting.body.data).toMatchObject({
      listing_title: 'City Rooms',
      partner_display_name: 'Searched Hotels',
      listing_is_public: true,
    });
    expect(Date.parse(waiting.body.data.answer_by)).toBeGreaterThan(Date.now());

    const confirmed = await get('customer', `/${bookings.may.id}`);
    expect(confirmed.body.data.answer_by).toBeNull();
  });
});

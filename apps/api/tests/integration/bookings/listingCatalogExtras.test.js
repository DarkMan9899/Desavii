/**
 * Phase B5 — optional extras on a booking (non-restaurant listings) over
 * HTTP. The client sends only catalog item ids and quantities plus the
 * subtotal it saw; the server prices every line from the catalog and the
 * held booking item (people, nights, inclusive rental days), snapshots it
 * immutably, and keeps it out of the booking's charged total. Every abuse
 * case is refused without losing the hold: a display-only, hidden, paused
 * or foreign item, an over-limit or fixed-basis quantity, mixed currencies,
 * a changed price, extras on a restaurant table. The snapshot survives
 * later catalog edits and deletion; only the booking's own customer, its
 * partner and staff can read it; the partner's notification lists it.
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
import { addIsoDays, businessNow } from '../helpers/isoDates.js';
import { publishFixtureListing } from '../helpers/publishFixtureListing.js';
import { YEREVAN_CITY_ID } from '../helpers/seededCities.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { registerAccount } from '../helpers/registerAccount.js';

const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const GUEST_CONTACT = { fullName: 'Ada Lovelace', email: 'ada@example.com' };
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

let pool;
let vendor;
let customer;
let otherOwner;
let vendorUserId;
let partnerId;
let languageId;
let categoryIdBySlug;
let today;
let dayOffset = 10;
/** A fresh start date per hold, far enough apart that stays never overlap. */
const nextStart = () => {
  dayOffset += 6;
  return addIsoDays(today, dayOffset);
};

const as = (token, req) => req.set('Authorization', `Bearer ${token}`);
const issues = (res) => (res.body.error?.details ?? []).map((d) => d.issue);
const en = (title) => ({ en: { title } });

async function login(email, password) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });
  return res.body.data;
}

async function createListing(listingType, categorySlug) {
  const res = await as(vendor, request(app).post('/api/v1/listings')).send({
    partnerId,
    listingType,
    translations: [{ languageId, title: `Extras ${listingType} ${SUFFIX}` }],
    categoryIds: [categoryIdBySlug[categorySlug]],
  });
  expect(res.status).toBe(201);
  const listingId = res.body.data.id;
  await as(vendor, request(app).patch(`/api/v1/listings/${listingId}`)).send({
    location: { cityId: YEREVAN_CITY_ID, latitude: 40.17, longitude: 44.5 },
  });
  await as(vendor, request(app).post(`/api/v1/listings/${listingId}/media`))
    .set('Content-Type', 'image/png')
    .send(ONE_PX_PNG);
  return listingId;
}

async function createUnit(listingId, bookableUnitType, extra = {}) {
  const res = await as(
    vendor,
    request(app).post('/api/v1/availability/units'),
  ).send({
    listingId,
    bookableUnitType,
    capacity: 3,
    basePriceAmount: 20000,
    basePriceCurrency: 'AMD',
    ...extra,
  });
  expect(res.status).toBe(201);
  return res.body.data.id;
}

async function section(listingId, offeringType, title) {
  const res = await as(
    vendor,
    request(app).post(`/api/v1/listings/${listingId}/catalog/sections`),
  ).send({ offeringType, translations: en(title) });
  expect(res.status).toBe(201);
  return res.body.data.id;
}

async function item(sectionId, body) {
  const res = await as(
    vendor,
    request(app).post(`/api/v1/listings/catalog/sections/${sectionId}/items`),
  ).send(body);
  expect(res.status).toBe(201);
  return res.body.data.id;
}

const priced = (title, priceAmount, pricingBasis, extra = {}) => ({
  translations: en(title),
  priceAmount,
  priceCurrencyCode: 'AMD',
  pricingBasis,
  isPreorderable: true,
  ...extra,
});

/** A published hotel with one room type and a catalog covering every case. */
async function createHotel() {
  const listingId = await createListing('HOTEL', 'hotels');
  const unitId = await createUnit(listingId, 'HOTEL_ROOM', { maxGuests: 4 });
  const food = await section(listingId, 'FOOD_BEVERAGE', 'Breakfast');
  const services = await section(listingId, 'SERVICE', 'Services');
  const items = {
    breakfast: await item(food, priced('Buffet', 4000, 'PER_PERSON_PER_NIGHT')),
    parking: await item(
      services,
      priced('Parking', 2000, 'PER_NIGHT', { maxQuantityPerBooking: 2 }),
    ),
    transfer: await item(services, priced('Transfer', 10000, 'PER_BOOKING')),
    towels: await item(
      services,
      priced('Extra towels', 500, 'PER_ITEM', { maxQuantityPerBooking: 3 }),
    ),
    spa: await item(services, { translations: en('Spa (ask us)') }),
    hidden: await item(
      services,
      priced('Hidden', 100, 'PER_ITEM', { isActive: false }),
    ),
    paused: await item(
      services,
      priced('Paused', 100, 'PER_ITEM', { isAvailable: false }),
    ),
    usd: await item(services, {
      ...priced('Guide', 50, 'PER_BOOKING'),
      priceCurrencyCode: 'USD',
    }),
  };
  await publishFixtureListing(listingId);
  return { listingId, unitId, items };
}

async function holdStay(unitId, nights, token = customer.access_token) {
  const dateFrom = nextStart();
  const res = rememberHoldQuotes(
    await as(token, request(app).post('/api/v1/booking-holds')).send({
      items: [
        {
          bookableUnitId: unitId,
          dateFrom,
          dateTo: addIsoDays(dateFrom, nights),
          quantity: 1,
        },
      ],
    }),
  );
  expect(res.status).toBe(201);
  return res.body.data.items[0].hold_ids;
}

function book(holdIds, overrides = {}, token = customer.access_token) {
  return as(token, request(app).post('/api/v1/bookings')).send({
    items: [quotedItem(holdIds, overrides)],
    guestContactSnapshot: GUEST_CONTACT,
    locale: 'en',
  });
}

const extras = (selections, amount, currency = 'AMD') => ({
  extraSelections: selections,
  expectedExtrasSubtotalAmount: amount,
  expectedExtrasCurrency: currency,
});

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();
  const vendorSession = await login(
    DEV_CREDENTIALS.vendor.email,
    DEV_CREDENTIALS.vendor.password,
  );
  vendor = vendorSession.access_token;
  vendorUserId = vendorSession.user.id;
  customer = await login(
    DEV_CREDENTIALS.customer.email,
    DEV_CREDENTIALS.customer.password,
  );
  const [[partner]] = await pool.query(
    "SELECT id FROM partners WHERE slug = 'yerevan-boutique-hospitality'",
  );
  partnerId = partner.id;
  const [[language]] = await pool.query(
    "SELECT id FROM languages WHERE code = 'en'",
  );
  languageId = language.id;
  const [categories] = await pool.query(
    'SELECT id, slug FROM listing_categories',
  );
  categoryIdBySlug = Object.fromEntries(categories.map((c) => [c.slug, c.id]));
  today = (await businessNow(pool)).date;

  const email = `extras-owner-b-${SUFFIX}@example.test`;
  const reg = await registerAccount(app, {
    email,
    password: 'Extras-Fixture-Pass1!',
    firstName: 'Owner',
    lastName: 'B',
  });
  const [[approved]] = await pool.query(
    "SELECT id FROM moderation_statuses WHERE code = 'APPROVED'",
  );
  const [[ownerRole]] = await pool.query(
    "SELECT id FROM partner_employee_roles WHERE code = 'OWNER'",
  );
  const [partnerB] = await pool.query(
    `INSERT INTO partners (legal_name, display_name, slug, verification_status_id, moderation_status_id, owner_user_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      'Extras B LLC',
      'Extras B',
      `extras-b-${SUFFIX}`,
      approved.id,
      approved.id,
      reg.body.data.user.id,
    ],
  );
  await pool.query(
    'INSERT INTO partner_employees (partner_id, user_id, role_id) VALUES (?, ?, ?)',
    [partnerB.insertId, reg.body.data.user.id, ownerRole.id],
  );
  otherOwner = (await login(email, 'Extras-Fixture-Pass1!')).access_token;
}, 120_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('a booking with and without extras', () => {
  test('a booking without extras is unchanged: no extras block', async () => {
    const { unitId } = await createHotel();
    const res = await book(await holdStay(unitId, 3), { guestCount: 2 });
    expect(res.status).toBe(201);
    expect(res.body.data.items[0].extras).toBeNull();
    expect(res.body.data.total_amount).toBe('60000.00');
  });

  test('every basis is priced by the server exactly; the extras never join the booking total', async () => {
    const { unitId, items } = await createHotel();
    // 2 guests, 3 nights:
    //   breakfast 4000 × 1 × (2 people × 3 nights)  = 24000
    //   parking   2000 × 2 × 3 nights               = 12000
    //   transfer 10000 × 1 × 1                      = 10000
    //   towels     500 × 3 × 1                      =  1500
    const res = await book(await holdStay(unitId, 3), {
      guestCount: 2,
      ...extras(
        [
          { catalogItemId: items.breakfast, quantity: 1 },
          { catalogItemId: items.parking, quantity: 2 },
          { catalogItemId: items.transfer, quantity: 1 },
          { catalogItemId: items.towels, quantity: 3 },
        ],
        '47500.00',
      ),
    });
    expect(res.status).toBe(201);
    const booking = res.body.data;
    expect(booking.total_amount).toBe('60000.00');
    expect(booking.subtotal_amount).toBe('60000.00');
    const block = booking.items[0].extras;
    expect(block).toMatchObject({
      subtotal_amount: '47500.00',
      currency: 'AMD',
      payment: 'PAY_AT_VENUE',
    });
    expect(
      block.lines.map((line) => [
        line.title,
        line.pricing_basis,
        line.quantity,
        line.multiplier,
        line.line_total_amount,
      ]),
    ).toEqual([
      ['Buffet', 'PER_PERSON_PER_NIGHT', 1, 6, '24000.00'],
      ['Parking', 'PER_NIGHT', 2, 3, '12000.00'],
      ['Transfer', 'PER_BOOKING', 1, 1, '10000.00'],
      ['Extra towels', 'PER_ITEM', 3, 1, '1500.00'],
    ]);
  });
});

describe('refusals keep the hold', () => {
  let hotel;
  beforeAll(async () => {
    hotel = await createHotel();
  });

  async function expectRefusedThenBookable(selection, amount, expected) {
    const holdIds = await holdStay(hotel.unitId, 2);
    const refused = await book(holdIds, {
      guestCount: 2,
      ...extras(selection, amount),
    });
    expect(refused.status).toBe(expected.status);
    expect(issues(refused)).toEqual(expect.arrayContaining(expected.issues));
    // The same hold still books — nothing was consumed.
    const retry = await book(holdIds, { guestCount: 2 });
    expect(retry.status).toBe(201);
    return refused;
  }

  test.each([
    ['display-only', 'spa'],
    ['hidden', 'hidden'],
    ['paused', 'paused'],
  ])('a %s item cannot be injected through the API', async (_label, key) => {
    const refused = await expectRefusedThenBookable(
      [{ catalogItemId: hotel.items[key], quantity: 1 }],
      '100.00',
      { status: 422, issues: ['EXTRA_UNAVAILABLE'] },
    );
    expect(refused.body.error.details[0].catalogItemId).toBe(hotel.items[key]);
  });

  test('another listing’s item cannot be requested', async () => {
    const other = await createHotel();
    await expectRefusedThenBookable(
      [{ catalogItemId: other.items.transfer, quantity: 1 }],
      '10000.00',
      { status: 422, issues: ['EXTRA_UNAVAILABLE'] },
    );
  });

  test('over the partner limit, and quantity 2 on a per-person item, are refused', async () => {
    await expectRefusedThenBookable(
      [{ catalogItemId: hotel.items.parking, quantity: 3 }],
      '12000.00',
      { status: 422, issues: ['EXTRA_QUANTITY_INVALID'] },
    );
    await expectRefusedThenBookable(
      [{ catalogItemId: hotel.items.breakfast, quantity: 2 }],
      '32000.00',
      { status: 422, issues: ['EXTRA_QUANTITY_INVALID'] },
    );
  });

  test('two currencies never make one subtotal', async () => {
    await expectRefusedThenBookable(
      [
        { catalogItemId: hotel.items.transfer, quantity: 1 },
        { catalogItemId: hotel.items.usd, quantity: 1 },
      ],
      '10050.00',
      { status: 422, issues: ['EXTRA_CURRENCY_MISMATCH'] },
    );
  });

  test('a per-person extra needs the party size — never assumed', async () => {
    const holdIds = await holdStay(hotel.unitId, 2);
    const res = await book(
      holdIds,
      extras(
        [{ catalogItemId: hotel.items.breakfast, quantity: 1 }],
        '8000.00',
      ),
    );
    expect(res.status).toBe(422);
    expect(issues(res)).toContain('EXTRA_GUEST_COUNT_REQUIRED');
  });

  test('a changed price must be accepted explicitly (409 with the current lines)', async () => {
    const holdIds = await holdStay(hotel.unitId, 2);
    const stale = await book(holdIds, {
      guestCount: 2,
      ...extras(
        [{ catalogItemId: hotel.items.transfer, quantity: 1 }],
        '9000.00',
      ),
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('EXTRAS_PRICE_CHANGED');
    expect(stale.body.error.details).toMatchObject({
      subtotal_amount: '10000.00',
      currency: 'AMD',
      lines: [{ catalog_item_id: hotel.items.transfer, multiplier: 1 }],
    });
    const accepted = await book(holdIds, {
      guestCount: 2,
      ...extras(
        [{ catalogItemId: hotel.items.transfer, quantity: 1 }],
        '10000.00',
      ),
    });
    expect(accepted.status).toBe(201);
  });

  test('a client-sent price or title is ignored; only the catalog counts', async () => {
    const holdIds = await holdStay(hotel.unitId, 2);
    const res = await book(holdIds, {
      guestCount: 2,
      extraSelections: [
        {
          catalogItemId: hotel.items.transfer,
          quantity: 1,
          unitPriceAmount: '1.00',
          title: 'Free transfer',
        },
      ],
      expectedExtrasSubtotalAmount: '10000.00',
      expectedExtrasCurrency: 'AMD',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.items[0].extras.lines[0]).toMatchObject({
      title: 'Transfer',
      unit_price_amount: '10000.00',
    });
  });

  test('structural limits: repeated ids, quantity 0 and over the technical ceiling', async () => {
    const holdIds = await holdStay(hotel.unitId, 2);
    for (const selection of [
      [
        { catalogItemId: hotel.items.towels, quantity: 1 },
        { catalogItemId: hotel.items.towels, quantity: 1 },
      ],
      [{ catalogItemId: hotel.items.towels, quantity: 0 }],
      [{ catalogItemId: hotel.items.towels, quantity: 501 }],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const res = await book(holdIds, {
        guestCount: 2,
        ...extras(selection, '500.00'),
      });
      expect(res.status).toBe(422);
    }
  });
});

describe('per-category semantics', () => {
  test('a car rental’s per-day extra counts inclusive calendar days', async () => {
    const listingId = await createListing('CAR_RENTAL', 'car-rentals');
    const unitId = await createUnit(listingId, 'VEHICLE', { capacity: 1 });
    const services = await section(listingId, 'SERVICE', 'Extras');
    const seat = await item(
      services,
      priced('Child seat', 1500, 'PER_DAY', { maxQuantityPerBooking: 2 }),
    );
    await publishFixtureListing(listingId);
    const dateFrom = nextStart();
    const hold = rememberHoldQuotes(
      await as(
        customer.access_token,
        request(app).post('/api/v1/booking-holds'),
      ).send({
        items: [
          {
            bookableUnitId: unitId,
            dateFrom,
            dateTo: addIsoDays(dateFrom, 2),
            startTime: '10:00',
            endTime: '10:00',
          },
        ],
      }),
    );
    expect(hold.status).toBe(201);
    // 3 calendar days (from, from+1, from+2) × 2 seats × 1500 = 9000.
    const res = await book(
      hold.body.data.items[0].hold_ids,
      extras([{ catalogItemId: seat, quantity: 2 }], '9000.00'),
    );
    expect(res.status).toBe(201);
    expect(res.body.data.items[0].extras.lines[0]).toMatchObject({
      multiplier: 3,
      line_total_amount: '9000.00',
    });
  });

  test('a tour’s per-person meal counts the held seats', async () => {
    const listingId = await createListing('TOUR', 'tours');
    const unitId = await createUnit(listingId, 'TOUR_DEPARTURE', {
      capacity: 10,
    });
    const meals = await section(listingId, 'FOOD_BEVERAGE', 'Meal options');
    const lunch = await item(meals, priced('Lunch', 3500, 'PER_PERSON'));
    await publishFixtureListing(listingId);
    const hold = rememberHoldQuotes(
      await as(
        customer.access_token,
        request(app).post('/api/v1/booking-holds'),
      ).send({
        items: [
          {
            bookableUnitId: unitId,
            dateFrom: nextStart(),
            dateTo: undefined,
            quantity: 4,
          },
        ].map((entry) => ({ ...entry, dateTo: entry.dateFrom })),
      }),
    );
    expect(hold.status).toBe(201);
    const res = await book(hold.body.data.items[0].hold_ids, {
      guestCount: 4,
      ...extras([{ catalogItemId: lunch, quantity: 1 }], '14000.00'),
    });
    expect(res.status).toBe(201);
    expect(res.body.data.items[0].extras.lines[0].multiplier).toBe(4);
  });

  test('a restaurant table cannot carry catalog extras (its dishes are its pre-order)', async () => {
    const listingId = await createListing('RESTAURANT', 'restaurants');
    const unitId = await createUnit(listingId, 'RESTAURANT_TABLE', {
      basePriceAmount: undefined,
      basePriceCurrency: undefined,
    });
    await publishFixtureListing(listingId);
    const hotel = await createHotel();
    const hold = rememberHoldQuotes(
      await as(
        customer.access_token,
        request(app).post('/api/v1/booking-holds'),
      ).send({
        items: [
          {
            bookableUnitId: unitId,
            dateFrom: nextStart(),
            dateTo: undefined,
            startTime: '19:00',
          },
        ].map((entry) => ({ ...entry, dateTo: entry.dateFrom })),
      }),
    );
    expect(hold.status).toBe(201);
    const res = await book(hold.body.data.items[0].hold_ids, {
      guestCount: 2,
      ...extras(
        [{ catalogItemId: hotel.items.transfer, quantity: 1 }],
        '10000.00',
      ),
    });
    expect(res.status).toBe(422);
    expect(issues(res)).toContain('EXTRAS_NOT_SUPPORTED');
  });
});

describe('historical integrity, visibility and notification', () => {
  let hotel;
  let bookingId;
  beforeAll(async () => {
    hotel = await createHotel();
    const res = await book(await holdStay(hotel.unitId, 1), {
      guestCount: 2,
      ...extras(
        [
          { catalogItemId: hotel.items.transfer, quantity: 1 },
          { catalogItemId: hotel.items.towels, quantity: 2 },
        ],
        '11000.00',
      ),
    });
    expect(res.status).toBe(201);
    bookingId = res.body.data.id;
  });

  test('a later price change and deletion never rewrite what was requested', async () => {
    await as(
      vendor,
      request(app).patch(
        `/api/v1/listings/catalog/items/${hotel.items.transfer}`,
      ),
    ).send({ priceAmount: 99999, translations: en('Renamed') });
    await as(
      vendor,
      request(app).delete(
        `/api/v1/listings/catalog/items/${hotel.items.towels}`,
      ),
    );
    const res = await as(
      customer.access_token,
      request(app).get(`/api/v1/bookings/${bookingId}`),
    );
    const block = res.body.data.items[0].extras;
    expect(block.subtotal_amount).toBe('11000.00');
    expect(block.lines).toEqual([
      expect.objectContaining({
        catalog_item_id: hotel.items.transfer,
        title: 'Transfer',
        unit_price_amount: '10000.00',
      }),
      expect.objectContaining({
        catalog_item_id: null,
        title: 'Extra towels',
        line_total_amount: '1000.00',
      }),
    ]);
  });

  test('the partner reads the same snapshot; a rival owner cannot see the booking', async () => {
    const partner = await as(
      vendor,
      request(app).get(`/api/v1/bookings/${bookingId}`),
    );
    expect(partner.status).toBe(200);
    expect(partner.body.data.items[0].extras.subtotal_amount).toBe('11000.00');
    const rival = await as(
      otherOwner,
      request(app).get(`/api/v1/bookings/${bookingId}`),
    );
    expect(rival.status).toBe(404);
  });

  test('the partner’s booking notification lists the requested extras — titles and amounts, no personal data', async () => {
    const [[row]] = await pool.query(
      `SELECT payload FROM notifications
       WHERE recipient_user_id = ? AND event_type = 'booking.created'
         AND resource_id = ?
       ORDER BY id DESC LIMIT 1`,
      [vendorUserId, bookingId],
    );
    const payload =
      typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
    expect(payload.optionalSelections).toEqual([
      expect.objectContaining({
        kind: 'EXTRA',
        title: 'Transfer',
        quantity: 1,
        lineTotalAmount: '10000.00',
        currency: 'AMD',
      }),
      expect.objectContaining({ kind: 'EXTRA', title: 'Extra towels' }),
    ]);
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain(GUEST_CONTACT.email);
    expect(serialized).not.toContain(GUEST_CONTACT.fullName);
  });
});

describe('concurrency', () => {
  test('two simultaneous submits of the same held stay create exactly one booking and one snapshot', async () => {
    const hotel = await createHotel();
    const holdIds = await holdStay(hotel.unitId, 1);
    const body = {
      guestCount: 2,
      ...extras(
        [{ catalogItemId: hotel.items.transfer, quantity: 1 }],
        '10000.00',
      ),
    };
    const [a, b] = await Promise.all([
      book(holdIds, body),
      book(holdIds, body),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(201);
    expect(statuses[1]).not.toBe(201);
    const created = a.status === 201 ? a : b;
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM booking_item_catalog_selections s
       JOIN booking_items bi ON bi.id = s.booking_item_id
       WHERE bi.booking_id = ?`,
      [created.body.data.id],
    );
    expect(Number(total)).toBe(1);
    // One booking, one "request received" for the customer.
    const [requested] = await pool.query(
      `SELECT resource_id FROM notifications
       WHERE event_type = 'booking.requested'
         AND JSON_EXTRACT(payload, '$.listingId') = ?`,
      [hotel.listingId],
    );
    expect(requested).toEqual([{ resource_id: created.body.data.id }]);
  });
});

/**
 * Phase B5 hard stop — optional extras can never enter a payment.
 *
 * The product runs with PAYMENTS_ENABLED=false. This suite deliberately
 * exercises the dormant payment-enabled code path IN ISOLATION (the same
 * dynamic-import technique `paymentLifecycle.test.js` uses, so the flag is
 * set before the config loads) and proves that a booking carrying optional
 * extras is paid — if payments were ever enabled — for its booking total
 * only: the extras subtotal is never part of a payment request, and no
 * payment ever records or confirms an extra.
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { rememberHoldQuotes, quotedItem } from '../helpers/holdQuotes.js';
import { YEREVAN_CITY_ID } from '../helpers/seededCities.js';
import { registerAccount } from '../helpers/registerAccount.js';

let up;
let seedAll;
let app;
let getMysqlPool;
let closeMysqlPool;
let closeRedisConnection;
let resetRateLimits;
let publishFixtureListing;
let DEV_CREDENTIALS;

let vendor;
let customer;

const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const as = (token, req) => req.set('Authorization', `Bearer ${token}`);

async function login(email, password) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });
  return res.body.data.access_token;
}

beforeAll(async () => {
  process.env.PAYMENTS_ENABLED = 'true';
  ({ up } = await import('../../../src/infrastructure/database/migrate.js'));
  ({ seedAll } =
    await import('../../../src/infrastructure/database/seeds/index.js'));
  ({ default: app } = await import('../../../src/app.js'));
  ({ getMysqlPool, closeMysqlPool } =
    await import('../../../src/infrastructure/database/mysqlPool.js'));
  ({ closeRedisConnection } =
    await import('../../../src/infrastructure/cache/redisClient.js'));
  ({ resetRateLimits } = await import('../helpers/resetRateLimits.js'));
  ({ publishFixtureListing } =
    await import('../helpers/publishFixtureListing.js'));
  ({ DEV_CREDENTIALS } =
    await import('../../../src/infrastructure/database/seeds/005_dev_accounts.js'));
  await up();
  await seedAll();
  await resetRateLimits();
  vendor = await login(
    DEV_CREDENTIALS.vendor.email,
    DEV_CREDENTIALS.vendor.password,
  );
  const email = `extras-payment-${Date.now()}@example.test`;
  const reg = await registerAccount(app, {
    email,
    password: 'ExtrasPay-Pass1!',
    firstName: 'Extras',
    lastName: 'Payment',
  });
  customer = reg.body.data.access_token;
}, 120_000);

afterAll(async () => {
  delete process.env.PAYMENTS_ENABLED;
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('extras and payments (payment-enabled path, in isolation)', () => {
  test('a payment for a booking with extras covers the booking total only — never the extras', async () => {
    const pool = getMysqlPool();
    const [[partner]] = await pool.query(
      "SELECT id FROM partners WHERE slug = 'yerevan-boutique-hospitality'",
    );
    const [[language]] = await pool.query(
      "SELECT id FROM languages WHERE code = 'en'",
    );
    const listing = await as(
      vendor,
      request(app).post('/api/v1/listings'),
    ).send({
      partnerId: partner.id,
      listingType: 'HOTEL',
      translations: [
        { languageId: language.id, title: `Pay isolation ${Date.now()}` },
      ],
    });
    const listingId = listing.body.data.id;
    await as(vendor, request(app).patch(`/api/v1/listings/${listingId}`)).send({
      location: { cityId: YEREVAN_CITY_ID, latitude: 40.17, longitude: 44.5 },
    });
    await as(vendor, request(app).post(`/api/v1/listings/${listingId}/media`))
      .set('Content-Type', 'image/png')
      .send(ONE_PX_PNG);
    const unit = await as(
      vendor,
      request(app).post('/api/v1/availability/units'),
    ).send({
      listingId,
      bookableUnitType: 'HOTEL_ROOM',
      capacity: 1,
      basePriceAmount: 30000,
      basePriceCurrency: 'AMD',
    });
    const section = await as(
      vendor,
      request(app).post(`/api/v1/listings/${listingId}/catalog/sections`),
    ).send({
      offeringType: 'SERVICE',
      translations: { en: { title: 'Services' } },
    });
    const transfer = await as(
      vendor,
      request(app).post(
        `/api/v1/listings/catalog/sections/${section.body.data.id}/items`,
      ),
    ).send({
      translations: { en: { title: 'Transfer' } },
      priceAmount: 15000,
      priceCurrencyCode: 'AMD',
      pricingBasis: 'PER_BOOKING',
      isPreorderable: true,
    });
    await publishFixtureListing(listingId);

    const hold = rememberHoldQuotes(
      await as(customer, request(app).post('/api/v1/booking-holds')).send({
        items: [
          {
            bookableUnitId: unit.body.data.id,
            dateFrom: '2027-06-10',
            dateTo: '2027-06-11',
            quantity: 1,
          },
        ],
      }),
    );
    const booking = await as(
      customer,
      request(app).post('/api/v1/bookings'),
    ).send({
      items: [
        quotedItem(hold.body.data.items[0].hold_ids, {
          guestCount: 1,
          extraSelections: [
            { catalogItemId: transfer.body.data.id, quantity: 1 },
          ],
          expectedExtrasSubtotalAmount: '15000.00',
          expectedExtrasCurrency: 'AMD',
        }),
      ],
      guestContactSnapshot: {
        fullName: 'Ada Lovelace',
        email: 'ada@example.com',
      },
    });
    expect(booking.status).toBe(201);
    expect(booking.body.data.total_amount).toBe('30000.00');
    expect(booking.body.data.items[0].extras.subtotal_amount).toBe('15000.00');

    const payment = await as(
      customer,
      request(app).post('/api/v1/payments'),
    ).send({
      bookingId: booking.body.data.id,
      simulateScenario: 'SUCCESS',
    });
    expect(payment.status).toBe(201);
    // The payment request is the booking total — 30000, never 45000.
    expect(payment.body.data.total_amount).toBe('30000.00');
    expect(payment.body.data.base_amount).toBe('30000.00');
    const serialized = JSON.stringify(payment.body.data);
    expect(serialized).not.toContain('Transfer');
    expect(serialized).not.toContain('45000');

    // Phase B5 closure: confirming the booking captures that payment — the
    // captured amount, every transaction and both payment confirmations
    // (customer and partner) still carry the booking total only.
    const confirmed = await as(
      vendor,
      request(app).post(`/api/v1/bookings/${booking.body.data.id}/confirm`),
    );
    expect(confirmed.status).toBe(200);
    const [[captured]] = await pool.query(
      `SELECT p.total_amount, ps.code AS status FROM payments p
       JOIN payment_intent_statuses ps ON ps.id = p.status_id
       WHERE p.booking_id = ?`,
      [booking.body.data.id],
    );
    expect(captured.status).toBe('SUCCEEDED');
    expect(String(captured.total_amount)).toBe('30000.00');
    const [transactions] = await pool.query(
      `SELECT pt.amount FROM payment_transactions pt
       JOIN payments p ON p.id = pt.payment_id WHERE p.booking_id = ?`,
      [booking.body.data.id],
    );
    expect(transactions.length).toBeGreaterThan(0);
    transactions.forEach((row) =>
      expect(['30000.00', null]).toContain(
        row.amount === null ? null : String(row.amount),
      ),
    );
    const [confirmations] = await pool.query(
      `SELECT n.event_type, n.payload FROM notifications n
       JOIN notification_categories c ON c.id = n.category_id
       WHERE c.code = 'PAYMENT'
         AND JSON_EXTRACT(n.payload, '$.bookingId') = ?`,
      [booking.body.data.id],
    );
    const succeeded = confirmations.filter(
      (row) => row.event_type === 'payment.succeeded',
    );
    expect(succeeded).toHaveLength(2);
    succeeded.forEach((row) => {
      const payload =
        typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
      expect(String(payload.totalAmount)).toMatch(/^30000(\.00)?$/);
      const text = JSON.stringify(payload);
      expect(text).not.toContain('Transfer');
      expect(text).not.toContain('15000');
      expect(text).not.toContain('45000');
      expect(text.toLowerCase()).not.toContain('extra');
    });
  });
});

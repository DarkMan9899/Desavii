/** `GET /reviews/company`: a company's own published reviews and who may read them. */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app from '../../../src/app.js';
import { closeMysqlPool } from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { registerAccount } from '../helpers/registerAccount.js';
import {
  addMember,
  createBooking,
  createCompany,
  createListing,
  createReview,
} from '../helpers/companyRecords.js';

const PASSWORD = 'CompanyReviews-Pass1!';
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const people = {};
const listings = {};
const reviews = {};
let companyId;
let otherCompanyId;

async function register(label) {
  const res = await registerAccount(app, {
    email: `creviews-${label}-${RUN}@example.test`,
    password: PASSWORD,
    firstName: 'Anna',
    lastName: `Karapetyan-${label}`,
  });
  const { access_token: accessToken, user } = res.body.data;
  people[label] = { accessToken, id: user.id };
}

function readReviews(who, partnerId, query = '') {
  const req = request(app).get(
    `/api/v1/reviews/company?partnerId=${partnerId}${query}`,
  );
  if (who) req.set('Authorization', `Bearer ${people[who].accessToken}`);
  return req.set('Accept-Language', 'en');
}

async function review(partnerId, listing, rating, extra = {}) {
  const booking = await createBooking({
    partnerId,
    listing,
    customerUserId: people.customer.id,
    status: 'COMPLETED',
    dateFrom: '2026-01-10',
    dateTo: '2026-01-12',
  });
  return createReview({
    booking,
    listing,
    customerUserId: people.customer.id,
    rating,
    ...extra,
  });
}

const ids = (res) => res.body.data.map((row) => row.id);

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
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
  companyId = await createCompany('Reviewed Hotels', people.owner.id);
  otherCompanyId = await createCompany('Other Reviewed', people.stranger.id);
  await addMember(companyId, people.manager.id, 'MANAGER');
  await addMember(companyId, people.employee.id, 'BOOKING_MANAGER');

  listings.open = await createListing(companyId, {
    titles: { hy: 'Բաց', en: 'Open hotel', ru: 'Открытый' },
  });
  listings.closed = await createListing(companyId, {
    titles: { en: 'Closed hotel' },
    status: 'UNPUBLISHED',
  });
  reviews.five = await review(companyId, listings.open, 5, {
    reply: 'Thank you',
  });
  reviews.two = await review(companyId, listings.open, 2);
  reviews.closed = await review(companyId, listings.closed, 4);
  reviews.hidden = await review(companyId, listings.open, 1, {
    status: 'REJECTED',
  });
  const foreign = await createListing(otherCompanyId, {
    titles: { en: 'Foreign hotel' },
  });
  reviews.foreign = await review(otherCompanyId, foreign, 3);
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('GET /reviews/company', () => {
  test('every published review once, newest first, with the totals', async () => {
    const res = await readReviews('owner', companyId);

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([reviews.closed, reviews.two, reviews.five]);
    expect(res.body.meta).toMatchObject({
      review_count: 3,
      awaiting_reply: 2,
    });
    expect(res.body.meta.rating_average).toBeCloseTo(11 / 3, 3);
  });

  test('names the reviewer as the public page does and gives no account data', async () => {
    const res = await readReviews('owner', companyId);
    const row = res.body.data.find(({ id }) => id === reviews.two);

    expect(row).toMatchObject({
      rating: 2,
      customer_display_name: 'Anna K.',
      listing_id: listings.open.id,
      listing_title: 'Open hotel',
      vendor_response: null,
      can_reply: true,
    });
    expect(row.booking_id).toEqual(expect.any(Number));
    expect(row).not.toHaveProperty('customer_user_id');
  });

  test('can_reply agrees with what the reply endpoint accepts', async () => {
    const res = await readReviews('owner', companyId);
    const closed = res.body.data.find(({ id }) => id === reviews.closed);
    expect(closed.can_reply).toBe(false);

    const reply = await request(app)
      .put(`/api/v1/reviews/${reviews.closed}/reply`)
      .set('Authorization', `Bearer ${people.owner.accessToken}`)
      .send({ response: 'Hello' });
    expect(reply.status).toBe(404);
  });

  test.each([
    ['awaiting a reply', '&replyStatus=awaiting', ['closed', 'two']],
    ['answered', '&replyStatus=replied', ['five']],
    ['with one rating', '&rating=5', ['five']],
    ['oldest first', '&sort=oldest', ['five', 'two', 'closed']],
  ])('filters reviews %s and keeps the totals', async (_, query, expected) => {
    const res = await readReviews('owner', companyId, query);

    expect(ids(res)).toEqual(expected.map((name) => reviews[name]));
    expect(res.body.meta.review_count).toBe(3);
  });

  test('filters by listing, and another company’s listing gives nothing', async () => {
    const own = await readReviews(
      'owner',
      companyId,
      `&listingId=${listings.closed.id}`,
    );
    expect(ids(own)).toEqual([reviews.closed]);

    const [foreign] = (await readReviews('stranger', otherCompanyId)).body.data;
    const res = await readReviews(
      'owner',
      companyId,
      `&listingId=${foreign.listing_id}`,
    );
    expect(ids(res)).toEqual([]);
  });

  test('pages without repeating or losing a review', async () => {
    const first = await readReviews('owner', companyId, '&limit=2');
    expect(first.body.data).toHaveLength(2);
    const second = await readReviews(
      'owner',
      companyId,
      `&limit=2&cursor=${first.body.meta.next_cursor}`,
    );
    expect([...ids(first), ...ids(second)]).toEqual([
      reviews.closed,
      reviews.two,
      reviews.five,
    ]);
  });

  test('a company Manager may read them; an Employee, another company and a visitor may not', async () => {
    expect((await readReviews('manager', companyId)).status).toBe(200);
    expect((await readReviews('employee', companyId)).status).toBe(403);
    expect([403, 404]).toContain(
      (await readReviews('stranger', companyId)).status,
    );
    expect([403, 404]).toContain(
      (await readReviews('customer', companyId)).status,
    );
    expect((await readReviews(null, companyId)).status).toBe(401);
  });
});

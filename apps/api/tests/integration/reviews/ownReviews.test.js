/** `GET /reviews/mine`: the reviews a customer wrote, whatever became of them. */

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
  createBooking,
  createCompany,
  createListing,
  createReview,
} from '../helpers/companyRecords.js';

const PASSWORD = 'OwnReviews-Pass1!';
const RUN = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const people = {};
const reviews = {};
let companyId;
let openBooking;

async function register(label) {
  const res = await registerAccount(app, {
    email: `myreviews-${label}-${RUN}@example.test`,
    password: PASSWORD,
    firstName: 'Anna',
    lastName: `Karapetyan-${label}`,
  });
  const { access_token: accessToken, user } = res.body.data;
  people[label] = { accessToken, id: user.id };
}

function readOwn(who, query = '', language = 'en') {
  const req = request(app)
    .get(`/api/v1/reviews/mine${query}`)
    .set('Accept-Language', language);
  return who
    ? req.set('Authorization', `Bearer ${people[who].accessToken}`)
    : req;
}

async function review(who, listing, rating, extra = {}) {
  const customerUserId = people[who].id;
  const booking = await createBooking({
    partnerId: companyId,
    listing,
    customerUserId,
    status: 'COMPLETED',
    dateFrom: '2026-01-10',
    dateTo: '2026-01-12',
  });
  const id = await createReview({
    booking,
    listing,
    customerUserId,
    rating,
    ...extra,
  });
  return { id, booking };
}

const ids = (res) => res.body.data.map((row) => row.id);

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  for (const label of ['owner', 'customer', 'other']) {
    // eslint-disable-next-line no-await-in-loop -- accounts one by one
    await register(label);
  }
  companyId = await createCompany('My Reviewed Hotels', people.owner.id);
  const open = await createListing(companyId, {
    titles: { hy: 'Բաց', en: 'Open hotel', ru: 'Открытый' },
  });
  const closed = await createListing(companyId, {
    titles: { en: 'Closed hotel' },
    status: 'UNPUBLISHED',
  });
  const first = await review('customer', open, 5, { reply: 'Thank you' });
  openBooking = first.booking;
  reviews.answered = first.id;
  reviews.waiting = (
    await review('customer', open, 4, { status: 'PENDING' })
  ).id;
  reviews.closed = (
    await review('customer', closed, 2, { status: 'REJECTED' })
  ).id;
  reviews.foreign = (await review('other', open, 1)).id;
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('GET /reviews/mine', () => {
  test('every own review once, newest first, whatever its status', async () => {
    const res = await readOwn('customer');
    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([
      reviews.closed,
      reviews.waiting,
      reviews.answered,
    ]);
    expect(res.body.data.map((row) => row.status)).toEqual([
      'REJECTED',
      'PENDING',
      'APPROVED',
    ]);
  });

  test('says what it is about, in the reader’s language', async () => {
    const res = await readOwn('customer', '', 'ru');
    const row = res.body.data.find(({ id }) => id === reviews.answered);
    expect(row).toMatchObject({
      rating: 5,
      listing_title: 'Открытый',
      listing_is_public: true,
      booking_id: openBooking.id,
      booking_reference: openBooking.reference,
      vendor_response: 'Thank you',
    });
    expect(row).not.toHaveProperty('moderation_notes');
    const closed = res.body.data.find(({ id }) => id === reviews.closed);
    expect(closed.listing_is_public).toBe(false);
  });

  test('page by page', async () => {
    const first = await readOwn('customer', '?limit=2');
    expect(ids(first)).toEqual([reviews.closed, reviews.waiting]);
    const { next_cursor: cursor } = first.body.meta;
    const second = await readOwn('customer', `?limit=2&cursor=${cursor}`);
    expect(ids(second)).toEqual([reviews.answered]);
  });

  test('never anybody else’s, and only after signing in', async () => {
    expect(ids(await readOwn('other'))).toEqual([reviews.foreign]);
    expect((await readOwn(null)).status).toBe(401);
  });
});

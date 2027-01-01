/**
 * Sprint E (TOP/Featured Listings + Promotion Engine). Exercises the
 * Advertising module end-to-end against the real seeded `advertisements`/
 * `ad_placement_types`/`ad_products`/`advertisement_statuses` schema
 * (migration 0010 + Sprint E's 0041 reminder-tracking columns): Admin
 * create/activate/extend/cancel, Home vs. Category placement
 * independence, overlap/date validation, authorization boundaries, and
 * the public query's server-authoritative "active" filtering (expired/
 * cancelled excluded, no duplicate between the Category-TOP section and
 * the normal category grid).
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app, { services } from '../../../src/app.js';
import {
  getMysqlPool,
  closeMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import {
  publishFixtureListing,
  setFixtureUnitPrices,
} from '../helpers/publishFixtureListing.js';
import { signIn } from '../helpers/signIn.js';

const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

let pool;
let vendor;
let customer;
let admin;
let partnerId;
let languageId;
let categoryId;
let listingId;

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return { accessToken: res.body.data.access_token };
}

async function todayPlusDays(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();

  vendor = await login(
    DEV_CREDENTIALS.vendor.email,
    DEV_CREDENTIALS.vendor.password,
  );
  customer = await login(
    DEV_CREDENTIALS.customer.email,
    DEV_CREDENTIALS.customer.password,
  );
  admin = await login(
    DEV_CREDENTIALS.admin.email,
    DEV_CREDENTIALS.admin.password,
  );

  const [[partnerRow]] = await pool.query(
    "SELECT id FROM partners WHERE slug = 'yerevan-boutique-hospitality'",
  );
  partnerId = partnerRow.id;
  const [[language]] = await pool.query(
    "SELECT id FROM languages WHERE code = 'en'",
  );
  languageId = language.id;
  const [[category]] = await pool.query(
    "SELECT id FROM listing_categories WHERE slug = 'hotels'",
  );
  categoryId = category.id;

  const createRes = await request(app)
    .post('/api/v1/listings')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      partnerId,
      listingType: 'HOTEL',
      translations: [
        {
          languageId,
          title: `Promotion Engine Test Hotel ${Date.now()}`,
          description: 'A hotel used only to exercise the promotion engine.',
        },
      ],
      categoryIds: [categoryId],
      location: { cityId: 1 },
    });
  listingId = createRes.body.data.id;

  await request(app)
    .patch(`/api/v1/listings/${listingId}`)
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      location: { latitude: 40.18, longitude: 44.5 },
      policyValues: [
        { code: 'cancellation_policy', value: 'FLEXIBLE' },
        { code: 'check_in_time', value: '14:00' },
        { code: 'check_out_time', value: '11:00' },
      ],
    });
  await request(app)
    .post(`/api/v1/listings/${listingId}/media`)
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .set('Content-Type', 'image/png')
    .send(ONE_PX_PNG);
  await request(app)
    .post('/api/v1/availability/units')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({ listingId, bookableUnitType: 'HOTEL_ROOM' });
  await publishFixtureListing(listingId, { periodDays: 90 });
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('POST /advertising/admin — authorization boundary', () => {
  test('a customer (no admin role) is rejected', async () => {
    const res = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        listingId,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 5,
        startDate: await todayPlusDays(0),
        markPaidNow: true,
      });
    expect(res.status).toBe(403);
  });

  test('a partner owner (vendor, no admin role) is rejected — Sprint E has no partner self-service', async () => {
    const res = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({
        listingId,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 5,
        startDate: await todayPlusDays(0),
        markPaidNow: true,
      });
    expect(res.status).toBe(403);
  });

  test('requires authentication', async () => {
    const res = await request(app).post('/api/v1/advertising/admin').send({});
    expect(res.status).toBe(401);
  });
});

describe('Admin promotion lifecycle — Home placement', () => {
  let homeAdId;

  test('create with markPaidNow walks the full state machine to ACTIVE in one call', async () => {
    const res = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 5, // 7-day HOMEPAGE_SECTION product, seeded
        startDate: await todayPlusDays(0),
        markPaidNow: true,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.status_code).toBe('ACTIVE');
    expect(res.body.data.placement_code).toBe('HOMEPAGE_SECTION');
    expect(res.body.data.payment_marked_paid_by).not.toBeNull();
    expect(res.body.data.approved_by).not.toBeNull();
    homeAdId = res.body.data.id;
  });

  test('appears in the public Home Featured section', async () => {
    const res = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(res.status).toBe(200);
    expect(res.body.data.some((l) => l.id === listingId)).toBe(true);
  });

  // Step A3.1 (Engagement Analytics): the public Home Featured row must
  // carry the real advertisement id as `promotion_id` — needed for the
  // frontend to send a genuine `promotion_impression`/`promotion_clicked`
  // — and nothing else private (pricing, payment/approval, reminders).
  test('the public Home Featured row exposes promotion_id and nothing else private', async () => {
    const res = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    const row = res.body.data.find((l) => l.id === listingId);
    expect(row.promotion_id).toBe(homeAdId);
    [
      'price_snapshot_amount',
      'currency_code',
      'payment_marked_paid_by',
      'payment_marked_paid_at',
      'approved_by',
      'approved_at',
      'requested_by',
      'reminder_7d_sent_at',
      'reminder_2d_sent_at',
      'status_code',
    ].forEach((field) => expect(row).not.toHaveProperty(field));
  });

  // An ordinary `GET /search` row for the exact same listing must never
  // carry a promotion_id at all — the key itself is absent, not merely
  // null, confirming this is genuinely a promoted-endpoint-only field.
  test('the SAME listing through ordinary GET /search never carries promotion_id', async () => {
    const res = await request(app)
      .get('/api/v1/search')
      .query({ keyword: 'Promotion Engine Test Hotel' });
    expect(res.status).toBe(200);
    const row = res.body.data.find((l) => l.id === listingId);
    expect(row).toBeTruthy();
    expect(row).not.toHaveProperty('promotion_id');
  });

  test('an overlapping request for the SAME listing/placement is rejected', async () => {
    const res = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 5,
        startDate: await todayPlusDays(1),
        markPaidNow: true,
      });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROMOTION_PERIOD_OVERLAP');
  });

  test('extend pushes the SAME row forward, never creating a duplicate', async () => {
    const newEndDate = await todayPlusDays(30);
    const res = await request(app)
      .post(`/api/v1/advertising/admin/${homeAdId}/extend`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ endDate: newEndDate });
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(homeAdId);
    expect(res.body.data.end_date).toBe(newEndDate);

    const listRes = await request(app)
      .get(`/api/v1/advertising/admin?listingId=${listingId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(
      listRes.body.data.filter((ad) => ad.placement_code === 'HOMEPAGE_SECTION')
        .length,
    ).toBe(1);
  });

  test('the Admin list names the listing and company, and finds a promotion by either', async () => {
    const list = (query) =>
      request(app)
        .get('/api/v1/advertising/admin')
        .query({ listingId, ...query })
        .set('Authorization', `Bearer ${admin.accessToken}`);

    const byTitle = await list({ keyword: 'Promotion Engine Test' });
    expect(byTitle.status).toBe(200);
    const row = byTitle.body.data.find((ad) => ad.id === homeAdId);
    expect(row.listing_title).toMatch(/^Promotion Engine Test Hotel/);
    expect(row.partner_display_name).toBe('Yerevan Boutique Hospitality');

    const byCompany = await list({ keyword: 'Boutique Hospitality' });
    expect(byCompany.body.data.map((ad) => ad.id)).toContain(homeAdId);

    const noMatch = await list({ keyword: 'no such listing or company' });
    expect(noMatch.body.data).toEqual([]);
  });

  test('the Admin list follows the requested order across pages', async () => {
    const collect = async (sort) => {
      const ids = [];
      let cursor;
      do {
        // eslint-disable-next-line no-await-in-loop -- each page needs the previous page's cursor
        const res = await request(app)
          .get('/api/v1/advertising/admin')
          .query({ sort, limit: 1, cursor })
          .set('Authorization', `Bearer ${admin.accessToken}`);
        ids.push(...res.body.data.map((ad) => ad.id));
        cursor = res.body.meta.next_cursor ?? undefined;
      } while (cursor);
      return ids;
    };
    const newest = await collect('newest');
    expect(newest).toContain(homeAdId);
    expect(newest).toEqual([...newest].sort((a, b) => b - a));
    expect(await collect('oldest')).toEqual([...newest].reverse());
  });

  test('extending with an earlier or equal end date is rejected', async () => {
    const res = await request(app)
      .post(`/api/v1/advertising/admin/${homeAdId}/extend`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ endDate: await todayPlusDays(0) });
    expect(res.status).toBe(422);
  });

  test('cancel removes it from public view immediately (server-authoritative on status)', async () => {
    const cancelRes = await request(app)
      .post(`/api/v1/advertising/admin/${homeAdId}/cancel`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status_code).toBe('CANCELLED');

    const publicRes = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(publicRes.body.data.some((l) => l.id === listingId)).toBe(false);
  });

  test('a terminal (cancelled) promotion cannot be cancelled or extended again', async () => {
    const cancelAgain = await request(app)
      .post(`/api/v1/advertising/admin/${homeAdId}/cancel`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(cancelAgain.status).toBe(409);

    const extendAgain = await request(app)
      .post(`/api/v1/advertising/admin/${homeAdId}/extend`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ endDate: await todayPlusDays(60) });
    expect(extendAgain.status).toBe(409);
  });
});

describe('Admin promotion lifecycle — Category placement is independent of Home', () => {
  let categoryAdId;

  test('a Category Top promotion can run alongside a separate Home request for the SAME listing, different dates', async () => {
    const homeRes = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 5,
        startDate: await todayPlusDays(0),
        markPaidNow: true,
      });
    expect(homeRes.status).toBe(201);

    const categoryRes = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId,
        placementCode: 'CATEGORY_TOP',
        categoryId,
        productId: 9, // 7-day CATEGORY_TOP product, seeded
        startDate: await todayPlusDays(0),
        markPaidNow: true,
      });
    expect(categoryRes.status).toBe(201);
    expect(categoryRes.body.data.placement_code).toBe('CATEGORY_TOP');
    categoryAdId = categoryRes.body.data.id;
  });

  test('CATEGORY_TOP requires a categoryId the listing actually belongs to', async () => {
    const [[otherCategory]] = await pool.query(
      "SELECT id FROM listing_categories WHERE slug = 'tours'",
    );
    const res = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId,
        placementCode: 'CATEGORY_TOP',
        categoryId: otherCategory.id,
        productId: 9,
        startDate: await todayPlusDays(0),
        markPaidNow: true,
      });
    expect(res.status).toBe(422);
  });

  test('appears in the public Category Top section, and never duplicated in the normal category grid', async () => {
    const topRes = await request(app).get(
      `/api/v1/advertising/public/category-top?categoryId=${categoryId}&locale=en`,
    );
    expect(topRes.status).toBe(200);
    expect(topRes.body.data.some((l) => l.id === listingId)).toBe(true);

    const gridRes = await request(app).get(
      `/api/v1/search?categoryId=${categoryId}&excludeCategoryTop=true`,
    );
    expect(gridRes.status).toBe(200);
    expect(gridRes.body.data.some((l) => l.id === listingId)).toBe(false);
  });

  test('plain Search filtered by the same category still lists the promoted listing (no TOP section there to show it in)', async () => {
    const searchRes = await request(app).get(
      `/api/v1/search?categoryId=${categoryId}`,
    );
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.some((l) => l.id === listingId)).toBe(true);
  });

  // Step A3.1: same promotion_id exposure contract as Home Featured,
  // for the Category TOP endpoint.
  test('the public Category Top row exposes the real promotion_id', async () => {
    const res = await request(app).get(
      `/api/v1/advertising/public/category-top?categoryId=${categoryId}&locale=en`,
    );
    const row = res.body.data.find((l) => l.id === listingId);
    expect(row.promotion_id).toBe(categoryAdId);
  });

  test('cancelling the Category promotion puts the listing back in the normal grid, without touching the still-active Home promotion', async () => {
    await request(app)
      .post(`/api/v1/advertising/admin/${categoryAdId}/cancel`)
      .set('Authorization', `Bearer ${admin.accessToken}`);

    const gridRes = await request(app).get(
      `/api/v1/search?categoryId=${categoryId}&excludeCategoryTop=true`,
    );
    expect(gridRes.body.data.some((l) => l.id === listingId)).toBe(true);

    const homeRes = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(homeRes.body.data.some((l) => l.id === listingId)).toBe(true);
  });
});

/**
 * Pass 7B fixtures — a promotion only ever shows up in ANY public
 * placement query for a genuinely PUBLISHED listing (mirrors this file's
 * own top-level `listingId` fixture, which patches location/media/a real
 * bookable unit before calling `/publish` — every step is required by
 * `ListingService`'s own publish-gating rule). Extracted here since Pass
 * 7B's new describe blocks below each need several more published
 * fixture listings.
 */
async function createPublishedHotel(title) {
  const createRes = await request(app)
    .post('/api/v1/listings')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      partnerId,
      listingType: 'HOTEL',
      translations: [
        { languageId, title, description: `${title} — Pass 7B fixture.` },
      ],
      categoryIds: [categoryId],
      location: { cityId: 1 },
    });
  const { id } = createRes.body.data;
  await request(app)
    .patch(`/api/v1/listings/${id}`)
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      location: { latitude: 40.18, longitude: 44.5 },
      policyValues: [
        { code: 'cancellation_policy', value: 'FLEXIBLE' },
        { code: 'check_in_time', value: '14:00' },
        { code: 'check_out_time', value: '11:00' },
      ],
    });
  await request(app)
    .post(`/api/v1/listings/${id}/media`)
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .set('Content-Type', 'image/png')
    .send(ONE_PX_PNG);
  await request(app)
    .post('/api/v1/availability/units')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({ listingId: id, bookableUnitType: 'HOTEL_ROOM' });
  await publishFixtureListing(id, { periodDays: 90 });
  return id;
}

describe('Pass 7B — Pause/Resume (reversible, distinct from terminal Cancel)', () => {
  let pausableListingId;
  let pausableAdId;

  beforeAll(async () => {
    pausableListingId = await createPublishedHotel(
      `Pause Test Hotel ${Date.now()}`,
    );

    const adRes = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId: pausableListingId,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 5,
        startDate: await todayPlusDays(0),
        markPaidNow: true,
      });
    pausableAdId = adRes.body.data.id;
  });

  test('an ACTIVE promotion appears publicly, then disappears the instant it is paused', async () => {
    const before = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(before.body.data.some((l) => l.id === pausableListingId)).toBe(true);

    const pauseRes = await request(app)
      .post(`/api/v1/advertising/admin/${pausableAdId}/pause`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.data.status_code).toBe('PAUSED');

    const after = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(after.body.data.some((l) => l.id === pausableListingId)).toBe(false);
  });

  test('a NEW overlapping request for the same listing/placement is still rejected while paused (paused still reserves its date range)', async () => {
    const res = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId: pausableListingId,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 5,
        startDate: await todayPlusDays(1),
        markPaidNow: true,
      });
    expect(res.status).toBe(409);
  });

  test('resuming brings it back publicly, without a new row (same id)', async () => {
    const resumeRes = await request(app)
      .post(`/api/v1/advertising/admin/${pausableAdId}/resume`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.data.id).toBe(pausableAdId);
    expect(resumeRes.body.data.status_code).toBe('ACTIVE');

    const after = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(after.body.data.some((l) => l.id === pausableListingId)).toBe(true);
  });

  test('a terminal-cancelled promotion cannot be paused', async () => {
    await request(app)
      .post(`/api/v1/advertising/admin/${pausableAdId}/cancel`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    const res = await request(app)
      .post(`/api/v1/advertising/admin/${pausableAdId}/pause`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(res.status).toBe(409);
  });
});

describe('Pass 7B — display_priority ordering and category isolation', () => {
  test('Home TOP respects display_priority — highest priority first, regardless of creation order', async () => {
    const lowId = await createPublishedHotel(`Priority Low ${Date.now()}`);
    const highId = await createPublishedHotel(`Priority High ${Date.now()}`);

    await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId: lowId,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 5,
        startDate: await todayPlusDays(0),
        displayPriority: 1,
        markPaidNow: true,
      });
    await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId: highId,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 5,
        startDate: await todayPlusDays(0),
        displayPriority: 10,
        markPaidNow: true,
      });

    const res = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    const ids = res.body.data.map((l) => l.id);
    expect(ids.indexOf(highId)).toBeLessThan(ids.indexOf(lowId));
  });

  test("a Category Top promotion never leaks into a DIFFERENT category's Top placement", async () => {
    const [[toursCategory]] = await pool.query(
      "SELECT id FROM listing_categories WHERE slug = 'tours'",
    );
    const isolatedListingId = await createPublishedHotel(
      `Isolation Test Hotel ${Date.now()}`,
    );
    await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId: isolatedListingId,
        placementCode: 'CATEGORY_TOP',
        categoryId,
        productId: 9,
        startDate: await todayPlusDays(0),
        markPaidNow: true,
      });

    const ownCategoryRes = await request(app).get(
      `/api/v1/advertising/public/category-top?categoryId=${categoryId}&locale=en`,
    );
    expect(
      ownCategoryRes.body.data.some((l) => l.id === isolatedListingId),
    ).toBe(true);

    const otherCategoryRes = await request(app).get(
      `/api/v1/advertising/public/category-top?categoryId=${toursCategory.id}&locale=en`,
    );
    expect(
      otherCategoryRes.body.data.some((l) => l.id === isolatedListingId),
    ).toBe(false);
  });

  test('an empty placement returns an empty array, never a fabricated fallback', async () => {
    // Emergency premium card redesign pass: LOCAL/DEV QA now seeds an
    // active CATEGORY_TOP promotion for every one of the 9 real public
    // categories (previously only a couple had one) — 'guest-houses' can
    // no longer stand in as "a real category with nothing promoted".
    // `getPublicCategoryTop` never validates that `categoryId` refers to
    // an existing category (a plain `WHERE category_id = ?` filter, no
    // FK-existence check) — a categoryId with no possible promotions is a
    // *stronger* proof of "never a fabricated fallback" than a real
    // category that merely happens to be empty today.
    const [[maxCategory]] = await pool.query(
      'SELECT MAX(id) AS id FROM listing_categories',
    );
    const nonexistentCategoryId = maxCategory.id + 1000;
    const res = await request(app).get(
      `/api/v1/advertising/public/category-top?categoryId=${nonexistentCategoryId}&locale=en`,
    );
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });
});

describe('Listing/date validation', () => {
  test('a nonexistent listingId is rejected', async () => {
    const res = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId: 999_999_999,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 5,
        startDate: await todayPlusDays(0),
      });
    expect(res.status).toBe(404);
  });

  test('a custom-period request without an explicit endDate is rejected', async () => {
    const res = await request(app)
      .post('/api/v1/advertising/admin')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        listingId,
        placementCode: 'HOMEPAGE_SECTION',
        productId: 8, // "Custom Period" — duration_days is NULL
        startDate: await todayPlusDays(90),
      });
    expect(res.status).toBe(422);
  });
});

describe('Server-authoritative public visibility — expired/scheduled rows never leak', () => {
  test('a row whose end_date is already in the past never appears publicly, even if its stored status is stale', async () => {
    // The prior describe block leaves a genuinely still-active
    // HOMEPAGE_SECTION promotion on `listingId` (proving Home/Category
    // independence there) — cancelled here first so THIS test's only
    // HOMEPAGE_SECTION row for this listing is the deliberately-stale
    // one being asserted on below.
    await pool.query(
      `UPDATE advertisements ad
       JOIN ad_placement_types apt ON apt.id = ad.ad_placement_type_id
       JOIN advertisement_statuses cancelled ON cancelled.code = 'CANCELLED'
       SET ad.status_id = cancelled.id
       WHERE ad.listing_id = ? AND apt.code = 'HOMEPAGE_SECTION'`,
      [listingId],
    );

    // Directly forces a stale ACTIVE row past its end_date — proves the
    // public query re-derives from dates rather than trusting a status
    // the sweep job simply hasn't gotten to yet (spec §14).
    const activeStatusId = await pool
      .query("SELECT id FROM advertisement_statuses WHERE code = 'ACTIVE'")
      .then(([rows]) => rows[0].id);
    const placementId = await pool
      .query(
        "SELECT id FROM ad_placement_types WHERE code = 'HOMEPAGE_SECTION'",
      )
      .then(([rows]) => rows[0].id);
    const productId = await pool
      .query(
        'SELECT id FROM ad_products WHERE ad_placement_type_id = ? AND duration_days = 7',
        [placementId],
      )
      .then(([rows]) => rows[0].id);
    const currencyId = await pool
      .query("SELECT id FROM currencies WHERE code = 'AMD'")
      .then(([rows]) => rows[0].id);
    const [insertResult] = await pool.query(
      `INSERT INTO advertisements
        (listing_id, partner_id, ad_placement_type_id, ad_product_id, status_id,
         price_snapshot_amount, currency_id, start_date, end_date, requested_by, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, 1000, ?, DATE_SUB(CURDATE(), INTERVAL 10 DAY), DATE_SUB(CURDATE(), INTERVAL 1 DAY), 1, 1, 1)`,
      [
        listingId,
        partnerId,
        placementId,
        productId,
        activeStatusId,
        currencyId,
      ],
    );
    const staleId = insertResult.insertId;

    const res = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(res.body.data.some((l) => l.id === listingId)).toBe(false);

    await pool.query('DELETE FROM advertisements WHERE id = ?', [staleId]);
  });
});

describe('Lifecycle sweep — reminder dedup (spec §15/§34, deterministic dates, no wall-clock waiting)', () => {
  let placementId;
  let productId;
  let currencyId;
  let statusIds;

  beforeAll(async () => {
    placementId = await pool
      .query(
        "SELECT id FROM ad_placement_types WHERE code = 'HOMEPAGE_SECTION'",
      )
      .then(([rows]) => rows[0].id);
    productId = await pool
      .query(
        'SELECT id FROM ad_products WHERE ad_placement_type_id = ? AND duration_days = 7',
        [placementId],
      )
      .then(([rows]) => rows[0].id);
    currencyId = await pool
      .query("SELECT id FROM currencies WHERE code = 'AMD'")
      .then(([rows]) => rows[0].id);
    const [rows] = await pool.query(
      "SELECT code, id FROM advertisement_statuses WHERE code IN ('ACTIVE','EXPIRED')",
    );
    statusIds = Object.fromEntries(rows.map((r) => [r.code, r.id]));
  });

  async function insertActiveAd({ endDateExpr }) {
    const [result] = await pool.query(
      `INSERT INTO advertisements
        (listing_id, partner_id, ad_placement_type_id, ad_product_id, status_id,
         price_snapshot_amount, currency_id, start_date, end_date, requested_by, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, 1000, ?, DATE_SUB(CURDATE(), INTERVAL 1 DAY), ${endDateExpr}, 1, 1, 1)`,
      [
        listingId,
        partnerId,
        placementId,
        productId,
        statusIds.ACTIVE,
        currencyId,
      ],
    );
    return result.insertId;
  }

  test('a promotion entering the 7-day window gets exactly one reminder per sweep run, never a second on immediate re-run', async () => {
    const adId = await insertActiveAd({
      endDateExpr: 'DATE_ADD(CURDATE(), INTERVAL 7 DAY)',
    });

    const first = await services.advertisementService.runLifecycleSweep();
    expect(first.reminders7d).toBeGreaterThanOrEqual(1);

    const [[row1]] = await pool.query(
      'SELECT reminder_7d_sent_at FROM advertisements WHERE id = ?',
      [adId],
    );
    expect(row1.reminder_7d_sent_at).not.toBeNull();

    const second = await services.advertisementService.runLifecycleSweep();
    // Re-running immediately must not re-send: the row's own
    // reminder_7d_sent_at is now set, so it drops out of
    // `listDueForReminder`'s WHERE clause.
    const [[row2]] = await pool.query(
      'SELECT reminder_7d_sent_at FROM advertisements WHERE id = ?',
      [adId],
    );
    expect(row2.reminder_7d_sent_at.getTime()).toBe(
      row1.reminder_7d_sent_at.getTime(),
    );
    expect(second.reminders7d).toBe(0);

    await pool.query('DELETE FROM advertisements WHERE id = ?', [adId]);
  });

  test('a promotion entering the 2-day window gets its own independent reminder', async () => {
    const adId = await insertActiveAd({
      endDateExpr: 'DATE_ADD(CURDATE(), INTERVAL 2 DAY)',
    });

    const result = await services.advertisementService.runLifecycleSweep();
    expect(result.reminders2d).toBeGreaterThanOrEqual(1);

    const [[row]] = await pool.query(
      'SELECT reminder_2d_sent_at, reminder_7d_sent_at FROM advertisements WHERE id = ?',
      [adId],
    );
    expect(row.reminder_2d_sent_at).not.toBeNull();
    // 2 days out is not also within the 7-day-exactly threshold check
    // (listDueForReminder(7) requires end_date <= CURDATE()+7 — 2 days
    // out DOES satisfy that too) — both may legitimately fire the first
    // time a promotion is swept this close to expiry; what must never
    // happen is a THIRD sweep re-sending either. Covered by the dedup
    // test above for the 7-day column; here only the 2-day fire itself
    // is asserted.

    await pool.query('DELETE FROM advertisements WHERE id = ?', [adId]);
  });

  test('an ACTIVE promotion past its end_date is swept to EXPIRED', async () => {
    const adId = await insertActiveAd({
      endDateExpr: 'DATE_SUB(CURDATE(), INTERVAL 1 DAY)',
    });

    const result = await services.advertisementService.runLifecycleSweep();
    expect(result.expired).toBeGreaterThanOrEqual(1);

    const [[row]] = await pool.query(
      'SELECT status_id FROM advertisements WHERE id = ?',
      [adId],
    );
    expect(row.status_id).toBe(statusIds.EXPIRED);

    await pool.query('DELETE FROM advertisements WHERE id = ?', [adId]);
  });
});

// Listing Lifetime / Renewal, Step B4 (brief §12/§13/§26): an active
// promotion must never resurrect an expired listing publicly, and an
// expired listing must never cause its still-independent promotion row to
// be touched. Uses its own dedicated listing (never the shared `listingId`
// above) so this can freely expire it without affecting any other test in
// this file.
describe('Listing Lifetime / Renewal, Step B4 — expired listing cannot appear as a TOP/promoted card', () => {
  let topListingId;
  let placementId;
  let productId;
  let currencyId;

  beforeAll(async () => {
    placementId = await pool
      .query(
        "SELECT id FROM ad_placement_types WHERE code = 'HOMEPAGE_SECTION'",
      )
      .then(([rows]) => rows[0].id);
    productId = await pool
      .query(
        'SELECT id FROM ad_products WHERE ad_placement_type_id = ? AND duration_days = 7',
        [placementId],
      )
      .then(([rows]) => rows[0].id);
    currencyId = await pool
      .query("SELECT id FROM currencies WHERE code = 'AMD'")
      .then(([rows]) => rows[0].id);

    const createRes = await request(app)
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({
        partnerId,
        listingType: 'HOTEL',
        translations: [
          {
            languageId,
            title: `B4 TOP Regression Hotel ${Date.now()}`,
            description:
              'A hotel used only to exercise the B4 expiry-vs-promotion contract.',
          },
        ],
        categoryIds: [categoryId],
        location: { cityId: 1 },
      });
    topListingId = createRes.body.data.id;

    await request(app)
      .patch(`/api/v1/listings/${topListingId}`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({
        location: { latitude: 40.18, longitude: 44.5 },
        policyValues: [
          { code: 'cancellation_policy', value: 'FLEXIBLE' },
          { code: 'check_in_time', value: '14:00' },
          { code: 'check_out_time', value: '11:00' },
        ],
      });
    await request(app)
      .post(`/api/v1/listings/${topListingId}/media`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .set('Content-Type', 'image/png')
      .send(ONE_PX_PNG);
    await request(app)
      .post('/api/v1/availability/units')
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ listingId: topListingId, bookableUnitType: 'HOTEL_ROOM' });
    await publishFixtureListing(topListingId, { periodDays: 30 });
  }, 60_000);

  test('an active promotion cannot resurrect a listing whose expires_at has already passed, even before the sweep runs; the promotion row itself is left untouched', async () => {
    const [adResult] = await pool.query(
      `INSERT INTO advertisements
        (listing_id, partner_id, ad_placement_type_id, ad_product_id, status_id,
         price_snapshot_amount, currency_id, start_date, end_date, requested_by, created_by, updated_by)
       SELECT ?, ?, ?, ?, id, 1000, ?, DATE_SUB(CURDATE(), INTERVAL 1 DAY), DATE_ADD(CURDATE(), INTERVAL 7 DAY), 1, 1, 1
       FROM advertisement_statuses WHERE code = 'ACTIVE'`,
      [topListingId, partnerId, placementId, productId, currencyId],
    );
    const adId = adResult.insertId;

    // Prove appearance BEFORE expiry, ruling out an unrelated setup bug.
    const beforeRes = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(beforeRes.body.data.some((l) => l.id === topListingId)).toBe(true);

    // Simulate the listing's publication period passing WITHOUT running
    // the sweep (`frozen_at` stays NULL) — proves the hard gate is the
    // listing's own `expires_at`, never scheduler timing (brief §9/§21).
    await pool.query(
      'UPDATE listings SET expires_at = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 HOUR) WHERE id = ?',
      [topListingId],
    );

    const afterRes = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(afterRes.body.data.some((l) => l.id === topListingId)).toBe(false);

    // The promotion campaign itself is a completely independent record —
    // an expired listing must never cancel/pause/delete it.
    const [[adRow]] = await pool.query(
      `SELECT (SELECT code FROM advertisement_statuses WHERE id = status_id) AS status_code
       FROM advertisements WHERE id = ?`,
      [adId],
    );
    expect(adRow.status_code).toBe('ACTIVE');

    await pool.query('DELETE FROM advertisements WHERE id = ?', [adId]);
  });

  // Listing Lifetime / Renewal, Step B5 (brief §23): the reappearance half
  // of the same contract — once a listing carrying a still-ACTIVE promotion
  // is genuinely frozen (the real sweep, not just a past `expires_at`) and
  // then renewed, its promoted TOP placement must come back too, and the
  // promotion campaign row must never have needed to be touched to make
  // that happen (it was never cancelled/paused by the freeze in the first
  // place — proven above).
  test('renewing a frozen listing restores its still-ACTIVE promotion to the public TOP placement', async () => {
    const [adResult] = await pool.query(
      `INSERT INTO advertisements
        (listing_id, partner_id, ad_placement_type_id, ad_product_id, status_id,
         price_snapshot_amount, currency_id, start_date, end_date, requested_by, created_by, updated_by)
       SELECT ?, ?, ?, ?, id, 1000, ?, DATE_SUB(CURDATE(), INTERVAL 1 DAY), DATE_ADD(CURDATE(), INTERVAL 7 DAY), 1, 1, 1
       FROM advertisement_statuses WHERE code = 'ACTIVE'`,
      [topListingId, partnerId, placementId, productId, currencyId],
    );
    const adId = adResult.insertId;

    // `topListingId`'s `expires_at` is already in the past from the test
    // above; run the real sweep so this exercises the STORED-frozen state
    // renewal must recover from, not just the un-swept edge case.
    const sweepResult = await services.listingService.runExpirySweep();
    expect(sweepResult.frozen).toBeGreaterThanOrEqual(1);

    const frozenRes = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(frozenRes.body.data.some((l) => l.id === topListingId)).toBe(false);

    // Phase A1: renewal re-checks a frozen listing's readiness, now
    // including a standing price — the one it would have carried.
    await setFixtureUnitPrices(topListingId);
    const renewRes = await request(app)
      .post(`/api/v1/listings/${topListingId}/renew`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ publicationPeriodDays: 30 });
    expect(renewRes.status).toBe(200);

    const afterRenewRes = await request(app).get(
      '/api/v1/advertising/public/home-featured?locale=en',
    );
    expect(afterRenewRes.body.data.some((l) => l.id === topListingId)).toBe(
      true,
    );

    // The promotion campaign was never cancelled/paused by the freeze, so
    // renewal did not need to (and must not) touch it either.
    const [[adRow]] = await pool.query(
      `SELECT (SELECT code FROM advertisement_statuses WHERE id = status_id) AS status_code
       FROM advertisements WHERE id = ?`,
      [adId],
    );
    expect(adRow.status_code).toBe('ACTIVE');

    await pool.query('DELETE FROM advertisements WHERE id = ?', [adId]);
  });
});

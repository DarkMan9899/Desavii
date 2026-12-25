/**
 * Phase A1 — publication readiness, end to end against the real API.
 *
 * For each of the nine categories:
 * - the readiness read (`GET /:id/completeness`) and the enforcing check
 *   (`POST /:id/submit-for-review`) name exactly the same blocking
 *   issues — the UI can never claim readiness the server would refuse;
 * - a partner can't bypass review by calling the admin-only publish
 *   endpoint directly;
 * - a complete listing reads as 100% ready and submits to PENDING_REVIEW,
 *   and stays private until a moderator decides.
 *
 * Plus the cross-cutting guarantees: submission re-checks the stored
 * listing (not an earlier read), a double submit resolves to exactly one
 * submission, edits are refused while under review, the structured issue
 * contract, a missing longitude alone blocks (the pre-A1 read missed it),
 * and who may read readiness at all.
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
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { signIn } from '../helpers/signIn.js';

const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const POINT = { latitude: 40.1811, longitude: 44.5136 };
const PERIOD = { publicationPeriodDays: 90 };

const LODGING_POLICIES = [
  'cancellation_policy',
  'check_in_time',
  'check_out_time',
];
const POLICY_VALUES = {
  cancellation_policy: 'FLEXIBLE',
  check_in_time: '14:00',
  check_out_time: '11:00',
};

// slug, unit type, required policies (live taxonomy seed).
const CATEGORIES = [
  ['hotels', 'HOTEL_ROOM', LODGING_POLICIES],
  ['apartments', 'PROPERTY_UNIT', LODGING_POLICIES],
  ['villas', 'PROPERTY_UNIT', LODGING_POLICIES],
  ['guest-houses', 'PROPERTY_UNIT', LODGING_POLICIES],
  ['restaurants', 'RESTAURANT_TABLE', []],
  ['tours', 'TOUR_DEPARTURE', ['cancellation_policy']],
  ['car-rentals', 'VEHICLE', ['cancellation_policy']],
  ['attractions', 'TOUR_DEPARTURE', ['cancellation_policy']],
  ['entertainment-venues', 'TOUR_DEPARTURE', ['cancellation_policy']],
];

// Each paid unit type's own pricing model (category metadata). A
// restaurant table is free by contract, so it needs none.
const PRICING_MODEL_BY_UNIT_TYPE = {
  HOTEL_ROOM: 'PER_NIGHT',
  PROPERTY_UNIT: 'PER_NIGHT',
  TOUR_DEPARTURE: 'PER_PERSON',
  VEHICLE: 'PER_DAY',
};

let pool;
let admin;
let vendor;
let customer;
let partnerId;
let languageIds;
let categoryIds;
let cityIds;

function ensure(res, status) {
  if (res.status !== status) {
    throw new Error(
      `${res.req.method} ${res.req.path} → ${res.status}: ${JSON.stringify(res.body.error)}`,
    );
  }
  return res;
}

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return { accessToken: res.body.data.access_token };
}

const as = (principal, req) =>
  req.set('Authorization', `Bearer ${principal.accessToken}`);

async function createDraft(categorySlug) {
  const res = await as(vendor, request(app).post('/api/v1/listings')).send({
    partnerId,
    translations: [
      { languageId: languageIds.en, title: `A1 ${categorySlug} ${SUFFIX}` },
    ],
    categoryIds: [categoryIds[categorySlug]],
  });
  return ensure(res, 201).body.data.id;
}

async function makeComplete(id, { unitType, policies }) {
  const modelCode = PRICING_MODEL_BY_UNIT_TYPE[unitType];
  ensure(
    await as(vendor, request(app).patch(`/api/v1/listings/${id}`)).send({
      location: { cityId: cityIds.yerevan, ...POINT },
      policyValues: policies.map((code) => ({
        code,
        value: POLICY_VALUES[code],
      })),
      ...(modelCode
        ? { pricing: { modelCode, amount: 25000, currencyCode: 'AMD' } }
        : {}),
    }),
    200,
  );
  const media = ensure(
    await as(vendor, request(app).post(`/api/v1/listings/${id}/media`))
      .set('Content-Type', 'image/png')
      .send(ONE_PX_PNG),
    201,
  ).body.data;
  ensure(
    await as(vendor, request(app).post('/api/v1/availability/units')).send({
      listingId: id,
      bookableUnitType: unitType,
      capacity: 2,
    }),
    201,
  );
  return { mediaId: media.id };
}

const readiness = async (id, principal = vendor) =>
  as(principal, request(app).get(`/api/v1/listings/${id}/completeness`));

const submit = (id, principal = vendor, body = PERIOD) =>
  as(
    principal,
    request(app).post(`/api/v1/listings/${id}/submit-for-review`),
  ).send(body);

const publishAs = (id, principal) =>
  as(principal, request(app).post(`/api/v1/listings/${id}/publish`)).send(
    PERIOD,
  );

const keysOf = (entries) =>
  entries.map((entry) => `${entry.field}:${entry.issue}`).sort();

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();
  pool = getMysqlPool();

  admin = await login(
    DEV_CREDENTIALS.admin.email,
    DEV_CREDENTIALS.admin.password,
  );
  vendor = await login(
    DEV_CREDENTIALS.vendor.email,
    DEV_CREDENTIALS.vendor.password,
  );
  customer = await login(
    DEV_CREDENTIALS.customer.email,
    DEV_CREDENTIALS.customer.password,
  );
  const [[partnerRow]] = await pool.query(
    "SELECT id FROM partners WHERE slug = 'yerevan-boutique-hospitality'",
  );
  partnerId = partnerRow.id;
  const [languages] = await pool.query('SELECT id, code FROM languages');
  languageIds = Object.fromEntries(languages.map((row) => [row.code, row.id]));
  const [categories] = await pool.query(
    'SELECT id, slug FROM listing_categories',
  );
  categoryIds = Object.fromEntries(categories.map((row) => [row.slug, row.id]));
  const [cities] = await pool.query('SELECT id, slug FROM cities');
  cityIds = Object.fromEntries(cities.map((row) => [row.slug, row.id]));
}, 120_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe.each(CATEGORIES)('%s', (slug, unitType, policies) => {
  test('the readiness read and the submission refusal name the same blocking issues', async () => {
    const id = await createDraft(slug);

    const read = ensure(await readiness(id), 200).body.data;
    const expected = [
      'media:AT_LEAST_ONE_IMAGE_REQUIRED',
      'location:COMPLETE_LOCATION_REQUIRED',
      'location.cityId:CITY_REQUIRED',
      'bookableUnits:AT_LEAST_ONE_BOOKABLE_UNIT_REQUIRED',
      ...policies.map((code) => `policyValues.${code}:REQUIRED_POLICY_MISSING`),
    ].sort();
    expect(read.is_publish_ready).toBe(false);
    expect(keysOf(read.issues)).toEqual(expected);

    const refused = ensure(await submit(id), 422);
    expect(keysOf(refused.body.error.details)).toEqual(expected);
  });

  test('a partner cannot bypass review through the admin publish endpoint', async () => {
    const id = await createDraft(slug);
    await makeComplete(id, { unitType, policies });

    const attempt = await publishAs(id, vendor);
    expect(attempt.status).toBe(403);
    const stored = ensure(
      await as(vendor, request(app).get(`/api/v1/listings/${id}`)),
      200,
    ).body.data;
    expect(stored.status).toBe('DRAFT');
  });

  test('a complete listing reads 100% ready, submits to review and stays private', async () => {
    const id = await createDraft(slug);
    await makeComplete(id, { unitType, policies });

    const read = ensure(await readiness(id), 200).body.data;
    expect(read.is_publish_ready).toBe(true);
    expect(read.issues).toEqual([]);
    expect(read.percent_complete).toBe(100);
    expect(read.required_passed).toBe(read.required_total);
    expect(read.requires_publication_period).toBe(true);

    const submitted = ensure(await submit(id), 200).body.data;
    expect(submitted.status).toBe('PENDING_REVIEW');
    expect(submitted.moderation_status).toBe('PENDING');

    // Not public until a moderator approves it.
    expect((await request(app).get(`/api/v1/listings/${id}`)).status).toBe(404);
  });
});

describe('restaurants', () => {
  test('a table-only restaurant (no menu at all) is ready', async () => {
    const id = await createDraft('restaurants');
    await makeComplete(id, { unitType: 'RESTAURANT_TABLE', policies: [] });
    const [[menus]] = await pool.query(
      'SELECT COUNT(*) AS count FROM restaurant_menus WHERE listing_id = ?',
      [id],
    );
    expect(menus.count).toBe(0);
    expect(ensure(await readiness(id), 200).body.data.is_publish_ready).toBe(
      true,
    );
  });
});

describe('the structured issue contract', () => {
  test('every issue carries field, issue, section, severity, blocking and params', async () => {
    const id = await createDraft('hotels');
    const read = ensure(await readiness(id), 200).body.data;

    expect(read.issues).toContainEqual({
      field: 'policyValues.check_in_time',
      issue: 'REQUIRED_POLICY_MISSING',
      section: 'policies',
      severity: 'blocking',
      blocking: true,
      params: { code: 'check_in_time' },
    });
    expect(read.issues).toContainEqual({
      field: 'location.cityId',
      issue: 'CITY_REQUIRED',
      section: 'location',
      severity: 'blocking',
      blocking: true,
      params: {},
    });
    // Optional suggestions are separate and never blocking.
    expect(read.recommendations.length).toBeGreaterThan(0);
    read.recommendations.forEach((item) => {
      expect(item.blocking).toBe(false);
      expect(item.severity).toBe('recommendation');
    });
    // The percentage counts required rules only.
    expect(read.percent_complete).toBe(
      Math.floor((read.required_passed / read.required_total) * 100),
    );
    expect(read.sections.map((section) => section.section)).toEqual([
      'basicInfo',
      'location',
      'media',
      'booking',
      'policies',
    ]);
  });

  test('a missing longitude alone blocks, in the read and on submission', async () => {
    const id = await createDraft('tours');
    await makeComplete(id, {
      unitType: 'TOUR_DEPARTURE',
      policies: ['cancellation_policy'],
    });
    await pool.query(
      'UPDATE listing_locations SET longitude = NULL WHERE listing_id = ?',
      [id],
    );

    const read = ensure(await readiness(id), 200).body.data;
    expect(keysOf(read.issues)).toEqual([
      'location:COMPLETE_LOCATION_REQUIRED',
    ]);
    expect(keysOf(ensure(await submit(id), 422).body.error.details)).toEqual([
      'location:COMPLETE_LOCATION_REQUIRED',
    ]);
  });
});

describe('submission', () => {
  test('re-checks the stored listing, not an earlier read', async () => {
    const id = await createDraft('attractions');
    const { mediaId } = await makeComplete(id, {
      unitType: 'TOUR_DEPARTURE',
      policies: ['cancellation_policy'],
    });
    expect(ensure(await readiness(id), 200).body.data.is_publish_ready).toBe(
      true,
    );

    // The only photo goes away after the partner saw "ready".
    ensure(
      await as(
        vendor,
        request(app).delete(`/api/v1/listings/${id}/media/${mediaId}`),
      ),
      200,
    );

    const refused = ensure(await submit(id), 422);
    expect(keysOf(refused.body.error.details)).toEqual([
      'media:AT_LEAST_ONE_IMAGE_REQUIRED',
    ]);
  });

  test('without a publication period at the first submission it is refused', async () => {
    const id = await createDraft('car-rentals');
    await makeComplete(id, {
      unitType: 'VEHICLE',
      policies: ['cancellation_policy'],
    });
    const refused = ensure(await submit(id, vendor, {}), 422);
    expect(refused.body.error.details).toEqual([
      {
        field: 'publicationPeriodDays',
        issue: 'PUBLICATION_PERIOD_REQUIRED',
        section: 'submission',
        severity: 'blocking',
        blocking: true,
        params: {},
      },
    ]);
  });

  test('a double submit resolves to exactly one submission', async () => {
    const id = await createDraft('villas');
    await makeComplete(id, {
      unitType: 'PROPERTY_UNIT',
      policies: LODGING_POLICIES,
    });

    const results = await Promise.all([submit(id), submit(id)]);
    const statuses = results.map((res) => res.status).sort();
    expect(statuses).toEqual([200, 409]);
    const conflict = results.find((res) => res.status === 409);
    expect(conflict.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    const [[history]] = await pool.query(
      `SELECT COUNT(*) AS count FROM audit_logs
       WHERE action = 'listing.submitted_for_review' AND target_id = ?`,
      [id],
    );
    expect(history.count).toBe(1);
  });

  test('a listing under review refuses edits', async () => {
    const id = await createDraft('guest-houses');
    await makeComplete(id, {
      unitType: 'PROPERTY_UNIT',
      policies: LODGING_POLICIES,
    });
    ensure(await submit(id), 200);

    const edit = await as(
      vendor,
      request(app).patch(`/api/v1/listings/${id}`),
    ).send({ location: { cityId: cityIds.yerevan, ...POINT } });
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe('LISTING_UNDER_REVIEW');
  });

  test('an admin publish is held to the same readiness rules', async () => {
    const id = await createDraft('entertainment-venues');
    const refused = ensure(await publishAs(id, admin), 422);
    expect(keysOf(refused.body.error.details)).toEqual(
      keysOf(ensure(await readiness(id, admin), 200).body.data.issues),
    );
  });
});

describe('who may read readiness and submit', () => {
  test('anonymous callers are refused', async () => {
    const id = await createDraft('hotels');
    expect(
      (await request(app).get(`/api/v1/listings/${id}/completeness`)).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post(`/api/v1/listings/${id}/submit-for-review`)
          .send(PERIOD)
      ).status,
    ).toBe(401);
  });

  test('a signed-in user who does not own the listing is refused', async () => {
    const id = await createDraft('hotels');
    expect((await readiness(id, customer)).status).toBe(404);
    expect((await submit(id, customer)).status).toBe(404);
  });

  test('an unknown listing is a 404, never a readiness read', async () => {
    expect((await readiness(999999999)).status).toBe(404);
  });
});

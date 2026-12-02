/**
 * Phase A1 closure — publication pricing truth and security, against the
 * real API.
 *
 * - Category-aware pricing: a paid unit needs a standing price (its own or
 *   the listing's), missing data is never "free", an explicit 0 is a
 *   truthful free service, a restaurant table needs no price but its
 *   pre-orderable dishes need valid ones; manipulated prices are refused
 *   at the write boundary.
 * - Moderator APPROVE is held to the same readiness (no bypass).
 * - The under-review lock covers every direct content-mutation path, not
 *   only `PATCH /:id`; operational inventory stays editable.
 * - Tenants and staff without the capability are refused; a private
 *   preview is never public, never cached, never bookable, never in
 *   public discovery; errors expose no internals; a moderator's note is
 *   stored and returned as plain text.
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

const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const POINT = { latitude: 40.1811, longitude: 44.5136 };
const PERIOD = { publicationPeriodDays: 90 };
const LODGING = ['cancellation_policy', 'check_in_time', 'check_out_time'];
const POLICY_VALUES = {
  cancellation_policy: 'FLEXIBLE',
  check_in_time: '14:00',
  check_out_time: '11:00',
};

let pool;
let admin;
let vendor;
let customer;
let otherVendor;
let moderator;
let support;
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
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });
  return { accessToken: res.body.data.access_token };
}

const as = (principal, req) =>
  req.set('Authorization', `Bearer ${principal.accessToken}`);

async function registerWithRole(prefix, roleCode) {
  const email = `${prefix}-${SUFFIX}@example.com`;
  const password = 'A1Security!2024';
  const res = await request(app).post('/api/v1/auth/register').send({
    email,
    password,
    firstName: 'A1',
    lastName: prefix,
  });
  await pool.query(
    `INSERT IGNORE INTO role_user (role_id, user_id)
     SELECT id, ? FROM roles WHERE code = ?`,
    [res.body.data.user.id, roleCode],
  );
  return login(email, password);
}

async function registerApprovedPartner() {
  const email = `a1-other-vendor-${SUFFIX}@example.com`;
  const registered = await request(app).post('/api/v1/auth/register').send({
    email,
    password: 'OtherVendor!2024',
    firstName: 'Other',
    lastName: 'Vendor',
  });
  const { access_token: accessToken } = registered.body.data;
  const created = await request(app)
    .post('/api/v1/partners/applications')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ displayName: `A1 other partner ${SUFFIX}` });
  const otherPartnerId = created.body.data.id;
  await request(app)
    .patch(`/api/v1/partners/applications/${otherPartnerId}`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      legalName: 'A1 Other Partner LLC',
      email: 'contact@a1-other.example',
      phone: '+37400000077',
      description: 'A1 tenant-isolation fixture — never used for bookings.',
    });
  await request(app)
    .post(`/api/v1/partners/applications/${otherPartnerId}/submit`)
    .set('Authorization', `Bearer ${accessToken}`);
  await as(
    admin,
    request(app).patch(
      `/api/v1/partners/admin/${otherPartnerId}/verification-status`,
    ),
  ).send({ status: 'APPROVED' });
  return { accessToken };
}

async function createDraft(slug, title = `A1 security ${slug}`) {
  const res = await as(vendor, request(app).post('/api/v1/listings')).send({
    partnerId,
    translations: [{ languageId: languageIds.en, title: `${title} ${SUFFIX}` }],
    categoryIds: [categoryIds[slug]],
  });
  return ensure(res, 201).body.data;
}

/** Everything but a price: location, policies, a photo and one unit. */
async function completeExceptPrice(id, { unitType, policies }) {
  ensure(
    await as(vendor, request(app).patch(`/api/v1/listings/${id}`)).send({
      location: { cityId: cityIds.yerevan, ...POINT },
      policyValues: policies.map((code) => ({
        code,
        value: POLICY_VALUES[code],
      })),
    }),
    200,
  );
  const media = ensure(
    await as(vendor, request(app).post(`/api/v1/listings/${id}/media`))
      .set('Content-Type', 'image/png')
      .send(ONE_PX_PNG),
    201,
  ).body.data;
  const unit = ensure(
    await as(vendor, request(app).post('/api/v1/availability/units')).send({
      listingId: id,
      bookableUnitType: unitType,
      capacity: 2,
    }),
    201,
  ).body.data;
  return { mediaId: media.id, unitId: unit.id };
}

const setListingPrice = (id, modelCode, amount) =>
  as(vendor, request(app).patch(`/api/v1/listings/${id}`)).send({
    pricing: { modelCode, amount, currencyCode: 'AMD' },
  });

const readiness = (id, principal = vendor) =>
  as(principal, request(app).get(`/api/v1/listings/${id}/completeness`));

const submit = (id, principal = vendor) =>
  as(
    principal,
    request(app).post(`/api/v1/listings/${id}/submit-for-review`),
  ).send(PERIOD);

const keysOf = (entries) =>
  entries.map((entry) => `${entry.field}:${entry.issue}`).sort();

async function completeAndSubmitHotel() {
  const listing = await createDraft('hotels');
  const ids = await completeExceptPrice(listing.id, {
    unitType: 'HOTEL_ROOM',
    policies: LODGING,
  });
  ensure(await setListingPrice(listing.id, 'PER_NIGHT', 30000), 200);
  ensure(await submit(listing.id), 200);
  return { listing, ...ids };
}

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
  otherVendor = await registerApprovedPartner();
  moderator = await registerWithRole('a1-moderator', 'MODERATOR');
  support = await registerWithRole('a1-support', 'SUPPORT');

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

describe('category-aware pricing readiness', () => {
  test.each([
    ['hotels', 'HOTEL_ROOM', LODGING, 'PER_NIGHT'],
    ['apartments', 'PROPERTY_UNIT', LODGING, 'PER_NIGHT'],
    ['villas', 'PROPERTY_UNIT', LODGING, 'PER_NIGHT'],
    ['guest-houses', 'PROPERTY_UNIT', LODGING, 'PER_NIGHT'],
    ['tours', 'TOUR_DEPARTURE', ['cancellation_policy'], 'PER_PERSON'],
    ['car-rentals', 'VEHICLE', ['cancellation_policy'], 'PER_DAY'],
    ['attractions', 'TOUR_DEPARTURE', ['cancellation_policy'], 'PER_PERSON'],
    [
      'entertainment-venues',
      'TOUR_DEPARTURE',
      ['cancellation_policy'],
      'PER_PERSON',
    ],
  ])(
    '%s: an unpriced unit blocks the read and the submission alike; a listing price clears it',
    async (slug, unitType, policies, modelCode) => {
      const listing = await createDraft(slug);
      const { unitId } = await completeExceptPrice(listing.id, {
        unitType,
        policies,
      });
      const expected = [`bookableUnits.${unitId}.price:UNIT_PRICE_REQUIRED`];

      expect(
        keysOf(ensure(await readiness(listing.id), 200).body.data.issues),
      ).toEqual(expected);
      expect(
        keysOf(ensure(await submit(listing.id), 422).body.error.details),
      ).toEqual(expected);

      ensure(await setListingPrice(listing.id, modelCode, 25000), 200);
      expect(
        ensure(await readiness(listing.id), 200).body.data.is_publish_ready,
      ).toBe(true);
    },
  );

  test("a unit's own base price is a standing price too", async () => {
    const listing = await createDraft('hotels');
    const { unitId } = await completeExceptPrice(listing.id, {
      unitType: 'HOTEL_ROOM',
      policies: LODGING,
    });
    ensure(
      await as(
        vendor,
        request(app).patch(`/api/v1/availability/units/${unitId}`),
      ).send({ basePriceAmount: 42000, basePriceCurrency: 'AMD' }),
      200,
    );
    const read = ensure(await readiness(listing.id), 200).body.data;
    expect(read.is_publish_ready).toBe(true);
    // A listing price is still suggested, for a "from" price — optional.
    expect(read.recommendations.map((item) => item.code)).toContain(
      'ADD_PRICE',
    );
  });

  test('an explicit listing price of 0 is a truthful free service', async () => {
    const listing = await createDraft('attractions');
    await completeExceptPrice(listing.id, {
      unitType: 'TOUR_DEPARTURE',
      policies: ['cancellation_policy'],
    });
    ensure(await setListingPrice(listing.id, 'PER_PERSON', 0), 200);
    expect(
      ensure(await readiness(listing.id), 200).body.data.is_publish_ready,
    ).toBe(true);
  });

  test('a restaurant table needs no price, and a menu stays optional', async () => {
    const listing = await createDraft('restaurants');
    await completeExceptPrice(listing.id, {
      unitType: 'RESTAURANT_TABLE',
      policies: [],
    });
    const read = ensure(await readiness(listing.id), 200).body.data;
    expect(read.is_publish_ready).toBe(true);
    expect(read.recommendations.map((item) => item.code)).toEqual(
      expect.arrayContaining(['ADD_AVERAGE_PRICE', 'ADD_MENU']),
    );
    expect(read.recommendations.map((item) => item.code)).not.toContain(
      'ADD_PRICE',
    );
  });

  test("a pre-orderable dish's price must be chargeable", async () => {
    const listing = await createDraft('restaurants');
    await completeExceptPrice(listing.id, {
      unitType: 'RESTAURANT_TABLE',
      policies: [],
    });
    const menu = ensure(
      await as(
        vendor,
        request(app).post(`/api/v1/listings/${listing.id}/menu`),
      ).send({ name: 'Dinner' }),
      201,
    ).body.data;
    const section = ensure(
      await as(
        vendor,
        request(app).post(`/api/v1/listings/menu/${menu.id}/sections`),
      ).send({ title: 'Mains' }),
      201,
    ).body.data;
    const item = ensure(
      await as(
        vendor,
        request(app).post(`/api/v1/listings/menu/sections/${section.id}/items`),
      ).send({
        title: 'Khorovats',
        priceAmount: 6500,
        priceCurrencyCode: 'AMD',
      }),
      201,
    ).body.data;
    expect(
      ensure(await readiness(listing.id), 200).body.data.is_publish_ready,
    ).toBe(true);

    // A manipulated price is refused at the write boundary...
    expect(
      (
        await as(
          vendor,
          request(app).patch(`/api/v1/listings/menu/items/${item.id}`),
        ).send({ priceAmount: -1 })
      ).status,
    ).toBe(422);
    // ...and one that reached the database anyway (legacy, direct write)
    // blocks both the read and the submission, in the menu section.
    await pool.query(
      'UPDATE restaurant_menu_items SET price_amount = -5 WHERE id = ?',
      [item.id],
    );
    const read = ensure(await readiness(listing.id), 200).body.data;
    expect(read.issues).toEqual([
      expect.objectContaining({
        field: 'menu.items',
        issue: 'MENU_ITEM_PRICE_INVALID',
        section: 'menu',
        params: { count: 1 },
      }),
    ]);
    expect(
      keysOf(ensure(await submit(listing.id), 422).body.error.details),
    ).toEqual(['menu.items:MENU_ITEM_PRICE_INVALID']);
  });

  test.each([
    ['a negative listing price', { modelCode: 'PER_NIGHT', amount: -100 }],
    [
      'a model this category does not offer',
      { modelCode: 'PER_HOUR', amount: 100 },
    ],
    [
      'an unknown currency',
      { modelCode: 'PER_NIGHT', amount: 100, currencyCode: 'XXX' },
    ],
    ['a non-numeric amount', { modelCode: 'PER_NIGHT', amount: 'free' }],
  ])(
    'a manipulated price is refused at the boundary: %s',
    async (_name, pricing) => {
      const listing = await createDraft('apartments');
      const res = await as(
        vendor,
        request(app).patch(`/api/v1/listings/${listing.id}`),
      ).send({ pricing: { currencyCode: 'AMD', ...pricing } });
      expect(res.status).toBe(422);
    },
  );

  test('a unit base price without a currency is refused at the boundary', async () => {
    const listing = await createDraft('villas');
    const { unitId } = await completeExceptPrice(listing.id, {
      unitType: 'PROPERTY_UNIT',
      policies: LODGING,
    });
    const res = await as(
      vendor,
      request(app).patch(`/api/v1/availability/units/${unitId}`),
    ).send({ basePriceAmount: 30000 });
    expect(res.status).toBe(422);
  });
});

describe('moderator approval is held to readiness', () => {
  test('a listing that became invalid while pending cannot be approved', async () => {
    const { listing, unitId } = await completeAndSubmitHotel();
    // Data that changed outside the locked paths (a legacy/direct write).
    await pool.query('DELETE FROM listing_pricing WHERE listing_id = ?', [
      listing.id,
    ]);

    const approve = await as(
      admin,
      request(app).patch(
        `/api/v1/listings/admin/${listing.id}/moderation-status`,
      ),
    ).send({ status: 'APPROVED' });
    expect(approve.status).toBe(422);
    expect(keysOf(approve.body.error.details)).toEqual([
      `bookableUnits.${unitId}.price:UNIT_PRICE_REQUIRED`,
    ]);
    const [[row]] = await pool.query(
      `SELECT ls.code FROM listings l JOIN listing_statuses ls ON ls.id = l.status_id
       WHERE l.id = ?`,
      [listing.id],
    );
    expect(row.code).toBe('PENDING_REVIEW');
  });

  test('a valid pending listing is approved and goes live', async () => {
    const { listing } = await completeAndSubmitHotel();
    const approve = await as(
      admin,
      request(app).patch(
        `/api/v1/listings/admin/${listing.id}/moderation-status`,
      ),
    ).send({ status: 'APPROVED' });
    expect(approve.status).toBe(200);
    expect(approve.body.data.status).toBe('PUBLISHED');
  });
});

describe('the under-review lock covers every content path', () => {
  let pending;

  beforeAll(async () => {
    pending = await completeAndSubmitHotel();
  });

  test.each([
    [
      'attach media',
      (id) =>
        as(vendor, request(app).post(`/api/v1/listings/${id}/media`))
          .set('Content-Type', 'image/png')
          .send(ONE_PX_PNG),
    ],
    [
      'remove media',
      (id, ids) =>
        as(
          vendor,
          request(app).delete(`/api/v1/listings/${id}/media/${ids.mediaId}`),
        ),
    ],
    [
      'replace highlights',
      (id) =>
        as(
          vendor,
          request(app).patch(`/api/v1/listings/${id}/highlights`),
        ).send({ highlights: [{ iconCode: 'clock', text: 'Late change' }] }),
    ],
    [
      'replace FAQs',
      (id) =>
        as(vendor, request(app).patch(`/api/v1/listings/${id}/faqs`)).send({
          faqs: [{ question: 'Changed?', answer: 'During review.' }],
        }),
    ],
    [
      'register a unit',
      (id) =>
        as(vendor, request(app).post('/api/v1/availability/units')).send({
          listingId: id,
          bookableUnitType: 'HOTEL_ROOM',
          capacity: 1,
        }),
    ],
    [
      'change a unit price',
      (_id, ids) =>
        as(
          vendor,
          request(app).patch(`/api/v1/availability/units/${ids.unitId}`),
        ).send({ basePriceAmount: 1, basePriceCurrency: 'AMD' }),
    ],
    [
      'retire a unit',
      (_id, ids) =>
        as(
          vendor,
          request(app).delete(`/api/v1/availability/units/${ids.unitId}`),
        ),
    ],
    [
      'edit the listing',
      (id) =>
        as(vendor, request(app).patch(`/api/v1/listings/${id}`)).send({
          location: { cityId: cityIds.yerevan, ...POINT },
        }),
    ],
  ])('refuses: %s', async (_name, call) => {
    const res = await call(pending.listing.id, pending);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LISTING_UNDER_REVIEW');
  });

  test('a restaurant under review refuses menu and opening-hours edits', async () => {
    const listing = await createDraft('restaurants');
    await completeExceptPrice(listing.id, {
      unitType: 'RESTAURANT_TABLE',
      policies: [],
    });
    ensure(await submit(listing.id), 200);

    const menu = await as(
      vendor,
      request(app).post(`/api/v1/listings/${listing.id}/menu`),
    ).send({ name: 'Late menu' });
    expect(menu.status).toBe(409);
    expect(menu.body.error.code).toBe('LISTING_UNDER_REVIEW');

    const hours = await as(
      vendor,
      request(app).put(`/api/v1/listings/${listing.id}/opening-hours`),
    ).send({ days: [{ dayOfWeek: 1, opensAt: '11:00', closesAt: '23:00' }] });
    expect(hours.status).toBe(409);
    expect(hours.body.error.code).toBe('LISTING_UNDER_REVIEW');
  });

  test('operational inventory stays editable under review', async () => {
    const res = await as(
      vendor,
      request(app).post('/api/v1/availability'),
    ).send({
      unitId: pending.unitId,
      dateFrom: '2027-03-10',
      dateTo: '2027-03-10',
      status: 'BLOCKED',
    });
    expect(res.status).toBeLessThan(300);
  });
});

describe('tenants and staff', () => {
  let draft;
  let ids;

  beforeAll(async () => {
    draft = await createDraft('apartments');
    ids = await completeExceptPrice(draft.id, {
      unitType: 'PROPERTY_UNIT',
      policies: LODGING,
    });
    ensure(await setListingPrice(draft.id, 'PER_NIGHT', 20000), 200);
  });

  test('another tenant cannot read readiness, the private preview, submit or edit', async () => {
    expect((await readiness(draft.id, otherVendor)).status).toBe(403);
    expect(
      (await as(otherVendor, request(app).get(`/api/v1/listings/${draft.id}`)))
        .status,
    ).toBe(404);
    expect((await submit(draft.id, otherVendor)).status).toBe(403);
    expect(
      (
        await as(
          otherVendor,
          request(app).patch(`/api/v1/listings/${draft.id}`),
        ).send({ location: { cityId: cityIds.yerevan, ...POINT } })
      ).status,
    ).toBe(403);
    // A unit of a listing the caller can't see is 404 (existence is never
    // revealed, `ListingService#getListing`); either way it is refused.
    const unitEdit = await as(
      otherVendor,
      request(app).patch(`/api/v1/availability/units/${ids.unitId}`),
    ).send({ capacity: 9 });
    expect([403, 404]).toContain(unitEdit.status);
    const [[unitRow]] = await pool.query(
      'SELECT capacity FROM bookable_units WHERE id = ?',
      [ids.unitId],
    );
    expect(Number(unitRow.capacity)).toBe(2);
  });

  test.each([
    ['a moderator', () => moderator],
    ['support staff', () => support],
    ['another tenant', () => otherVendor],
    ['the owning partner', () => vendor],
  ])('%s cannot publish directly', async (_name, principal) => {
    const res = await as(
      principal(),
      request(app).post(`/api/v1/listings/${draft.id}/publish`),
    ).send(PERIOD);
    expect(res.status).toBe(403);
  });

  test.each([
    ['a moderator', () => moderator],
    ['support staff', () => support],
    ['a customer', () => customer],
  ])(
    '%s cannot read readiness or submit for review',
    async (_name, principal) => {
      expect((await readiness(draft.id, principal())).status).toBe(403);
      expect((await submit(draft.id, principal())).status).toBe(403);
    },
  );

  test('none of those attempts changed the listing', async () => {
    const stored = ensure(
      await as(vendor, request(app).get(`/api/v1/listings/${draft.id}`)),
      200,
    ).body.data;
    expect(stored.status).toBe('DRAFT');
  });
});

describe('private preview', () => {
  let draft;
  let ids;

  beforeAll(async () => {
    draft = await createDraft('villas', 'A1 private preview villa');
    ids = await completeExceptPrice(draft.id, {
      unitType: 'PROPERTY_UNIT',
      policies: LODGING,
    });
    ensure(await setListingPrice(draft.id, 'PER_NIGHT', 20000), 200);
  });

  test('is never public, by id or by slug', async () => {
    expect(
      (await request(app).get(`/api/v1/listings/${draft.id}`)).status,
    ).toBe(404);
    expect(
      (await request(app).get(`/api/v1/listings/${draft.slug}`)).status,
    ).toBe(404);
  });

  test('the owner read and readiness are never stored by a shared cache', async () => {
    const owner = ensure(
      await as(vendor, request(app).get(`/api/v1/listings/${draft.id}`)),
      200,
    );
    expect(owner.headers['cache-control']).toBe('private, no-store');
    expect(owner.headers.vary).toMatch(/Authorization/);
    const read = ensure(await readiness(draft.id), 200);
    expect(read.headers['cache-control']).toBe('private, no-store');
  });

  test('cannot be booked, even by a direct hold request', async () => {
    const res = await as(
      customer,
      request(app).post('/api/v1/booking-holds'),
    ).send({
      items: [
        {
          bookableUnitId: ids.unitId,
          dateFrom: '2027-04-10',
          dateTo: '2027-04-12',
          quantity: 1,
        },
      ],
    });
    expect(res.status).toBe(404);
  });

  test('is absent from public search and the company listing page, as are returned listings', async () => {
    const returned = await completeAndSubmitHotel();
    ensure(
      await as(
        admin,
        request(app).patch(
          `/api/v1/listings/admin/${returned.listing.id}/moderation-status`,
        ),
      ).send({ status: 'REJECTED', notes: 'Please add an entrance photo.' }),
      200,
    );

    const search = ensure(
      await request(app).get('/api/v1/search').query({ q: SUFFIX, limit: 50 }),
      200,
    ).body.data;
    const searchIds = (search.items ?? search).map((item) => item.id);
    expect(searchIds).not.toContain(draft.id);
    expect(searchIds).not.toContain(returned.listing.id);

    const company = ensure(
      await request(app)
        .get('/api/v1/partners/yerevan-boutique-hospitality/listings')
        .query({ limit: 100 }),
      200,
    ).body.data;
    const companyIds = (company.items ?? company).map((item) => item.id);
    expect(companyIds).not.toContain(draft.id);
    expect(companyIds).not.toContain(returned.listing.id);
  });
});

describe('moderator notes and error responses', () => {
  test("a moderator's note is stored and returned as plain text", async () => {
    const { listing } = await completeAndSubmitHotel();
    const note = '<img src=x onerror="alert(1)"> Add an <b>entrance</b> photo';
    ensure(
      await as(
        admin,
        request(app).patch(
          `/api/v1/listings/admin/${listing.id}/moderation-status`,
        ),
      ).send({ status: 'REJECTED', notes: note }),
      200,
    );
    const owner = ensure(
      await as(vendor, request(app).get(`/api/v1/listings/${listing.id}`)),
      200,
    );
    expect(owner.body.data.moderation_notes).toBe(note);
    expect(owner.headers['content-type']).toMatch(/application\/json/);
  });

  test('refusals expose no stack trace or internals', async () => {
    const listing = await createDraft('tours');
    const responses = [
      await submit(listing.id),
      await readiness(999999999),
      await as(
        vendor,
        request(app).post('/api/v1/listings/abc/submit-for-review'),
      ),
      await as(
        otherVendor,
        request(app).get(`/api/v1/listings/${listing.id}/completeness`),
      ),
    ];
    responses.forEach((res) => {
      const body = JSON.stringify(res.body);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(body).not.toMatch(/stack|node_modules|\.js:\d+|SELECT |mysql/i);
    });
  });
});

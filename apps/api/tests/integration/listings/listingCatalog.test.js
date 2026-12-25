/**
 * Phase B5 — listing catalog (migration 0058) over HTTP: food & drinks,
 * services and packages of non-restaurant listings. Covers category
 * applicability, authorization (owner / rival owner / customer / anonymous),
 * the A1 under-review lock, public visibility (hidden content and empty
 * sections never leave the server, an unpublished listing is the owner's
 * private preview only), truthful translation fallback, explicit free vs.
 * display-only prices, listing-owned media, reorder, and caching headers.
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
import { publishFixtureListing } from '../helpers/publishFixtureListing.js';
import { YEREVAN_CITY_ID } from '../helpers/seededCities.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { registerAccount } from '../helpers/registerAccount.js';

const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const SCRIPT_TITLE = '<img src=x onerror="alert(1)"> Lavash';

let pool;
let vendor;
let customer;
let otherOwner;
let partnerId;
let languageId;
let categoryIdBySlug;

const as = (token, req) => req.set('Authorization', `Bearer ${token}`);
const issues = (res) => (res.body.error?.details ?? []).map((d) => d.issue);

async function login(email, password) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password });
  return res.body.data.access_token;
}

async function register(label) {
  const email = `catalog-${label}-${SUFFIX}@example.test`;
  const password = 'Catalog-Fixture-Pass1!';
  const res = await registerAccount(app, {
    email,
    password,
    firstName: 'Catalog',
    lastName: label,
  });
  return { userId: res.body.data.user.id, email, password };
}

async function createListing(listingType, categorySlug) {
  const res = await as(vendor, request(app).post('/api/v1/listings')).send({
    partnerId,
    listingType,
    translations: [{ languageId, title: `Catalog ${listingType} ${SUFFIX}` }],
    categoryIds: [categoryIdBySlug[categorySlug]],
  });
  expect(res.status).toBe(201);
  const listingId = res.body.data.id;
  await as(vendor, request(app).patch(`/api/v1/listings/${listingId}`)).send({
    location: { cityId: YEREVAN_CITY_ID, latitude: 40.17, longitude: 44.5 },
  });
  const media = await as(
    vendor,
    request(app).post(`/api/v1/listings/${listingId}/media`),
  )
    .set('Content-Type', 'image/png')
    .send(ONE_PX_PNG);
  return { listingId, mediaId: media.body.data.id };
}

function createSection(listingId, body, token = vendor) {
  return as(
    token,
    request(app).post(`/api/v1/listings/${listingId}/catalog/sections`),
  ).send(body);
}

function createItem(sectionId, body, token = vendor) {
  return as(
    token,
    request(app).post(`/api/v1/listings/catalog/sections/${sectionId}/items`),
  ).send(body);
}

const enTitle = (title) => ({ en: { title } });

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

  // A second company's owner: genuine owner capability, never over ours.
  const ownerB = await register('owner-b');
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
      'Catalog B LLC',
      'Catalog B',
      `catalog-b-${SUFFIX}`,
      approved.id,
      approved.id,
      ownerB.userId,
    ],
  );
  await pool.query(
    'INSERT INTO partner_employees (partner_id, user_id, role_id) VALUES (?, ?, ?)',
    [partnerB.insertId, ownerB.userId, ownerRole.id],
  );
  otherOwner = await login(ownerB.email, ownerB.password);
}, 120_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('category applicability', () => {
  test('every non-restaurant category may publish food, services and packages it actually offers', async () => {
    const { listingId } = await createListing('HOTEL', 'hotels');
    for (const offeringType of ['FOOD_BEVERAGE', 'SERVICE', 'PACKAGE']) {
      // eslint-disable-next-line no-await-in-loop
      const res = await createSection(listingId, {
        offeringType,
        translations: enTitle(offeringType),
      });
      expect(res.status).toBe(201);
      expect(res.body.data.offering_type).toBe(offeringType);
    }
  });

  test('a restaurant keeps its offerings in its menu: the catalog is refused', async () => {
    const { listingId } = await createListing('RESTAURANT', 'restaurants');
    const res = await createSection(listingId, {
      offeringType: 'FOOD_BEVERAGE',
      translations: enTitle('Food'),
    });
    expect(res.status).toBe(422);
    expect(issues(res)).toContain('CATALOG_NOT_SUPPORTED');
  });

  test('a car rental offers no food, and a stay has no per-day pricing', async () => {
    const car = await createListing('CAR_RENTAL', 'car-rentals');
    const food = await createSection(car.listingId, {
      offeringType: 'FOOD_BEVERAGE',
      translations: enTitle('Snacks'),
    });
    expect(food.status).toBe(422);
    expect(issues(food)).toContain('OFFERING_TYPE_NOT_ALLOWED');

    const hotel = await createListing('HOTEL', 'hotels');
    const section = await createSection(hotel.listingId, {
      offeringType: 'SERVICE',
      translations: enTitle('Services'),
    });
    const perDay = await createItem(section.body.data.id, {
      translations: enTitle('Bike'),
      priceAmount: 3000,
      priceCurrencyCode: 'AMD',
      pricingBasis: 'PER_DAY',
    });
    expect(perDay.status).toBe(422);
    expect(issues(perDay)).toContain('PRICING_BASIS_NOT_ALLOWED');
  });

  test('food information belongs to food only', async () => {
    const { listingId } = await createListing('HOTEL', 'hotels');
    const section = await createSection(listingId, {
      offeringType: 'SERVICE',
      translations: enTitle('Services'),
    });
    const res = await createItem(section.body.data.id, {
      translations: enTitle('Transfer'),
      dietaryMarkers: ['vegan'],
    });
    expect(res.status).toBe(422);
    expect(issues(res)).toContain('DIETARY_MARKERS_NOT_APPLICABLE');
  });
});

describe('prices: display-only, explicit free, and pre-orderable', () => {
  let sectionId;
  beforeAll(async () => {
    const { listingId } = await createListing('PROPERTY', 'guest-houses');
    const section = await createSection(listingId, {
      offeringType: 'FOOD_BEVERAGE',
      translations: enTitle('Meals'),
    });
    sectionId = section.body.data.id;
  });

  test('an item without a price is display-only — never free', async () => {
    const res = await createItem(sectionId, {
      translations: enTitle('Home-cooked dinner (ask us)'),
    });
    expect(res.status).toBe(201);
    expect(res.body.data.price_amount).toBeNull();
    expect(res.body.data.is_preorderable).toBe(false);
  });

  test('an explicit 0 is a real free price', async () => {
    const res = await createItem(sectionId, {
      translations: enTitle('Tea'),
      priceAmount: 0,
      priceCurrencyCode: 'AMD',
      isPreorderable: true,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.price_amount).toBe('0.00');
    expect(res.body.data.is_preorderable).toBe(true);
  });

  test('a pre-orderable item needs a price; the database enforces it too', async () => {
    const res = await createItem(sectionId, {
      translations: enTitle('Mystery'),
      isPreorderable: true,
    });
    expect(res.status).toBe(422);
    expect(issues(res)).toContain('EXTRA_PRICE_REQUIRED');
    await expect(
      pool.query(
        `INSERT INTO listing_catalog_items (section_id, listing_id, is_preorderable)
         SELECT id, listing_id, 1 FROM listing_catalog_sections WHERE id = ?`,
        [sectionId],
      ),
    ).rejects.toThrow();
  });

  test('a basis that counts people fixes the per-booking limit to one request', async () => {
    const res = await createItem(sectionId, {
      translations: enTitle('Breakfast'),
      priceAmount: 4000,
      priceCurrencyCode: 'AMD',
      pricingBasis: 'PER_PERSON_PER_NIGHT',
      isPreorderable: true,
      maxQuantityPerBooking: 9,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.max_quantity_per_booking).toBeNull();
  });

  test('a countable item keeps the partner’s own limit, up to the 500 technical ceiling', async () => {
    const ok = await createItem(sectionId, {
      translations: enTitle('Bottled water'),
      priceAmount: 500,
      priceCurrencyCode: 'AMD',
      isPreorderable: true,
      maxQuantityPerBooking: 120,
    });
    expect(ok.status).toBe(201);
    expect(ok.body.data.max_quantity_per_booking).toBe(120);
    const tooMany = await createItem(sectionId, {
      translations: enTitle('Too many'),
      priceAmount: 500,
      priceCurrencyCode: 'AMD',
      isPreorderable: true,
      maxQuantityPerBooking: 501,
    });
    expect(tooMany.status).toBe(422);
  });
});

/** An id no listing has. */
const MISSING_ID = 99_999_999;

describe('authorization and the review lock', () => {
  let listingId;
  let sectionId;
  beforeAll(async () => {
    ({ listingId } = await createListing('HOTEL', 'hotels'));
    const section = await createSection(listingId, {
      offeringType: 'SERVICE',
      translations: enTitle('Services'),
    });
    sectionId = section.body.data.id;
  });

  test('anonymous writes and management reads need a sign-in', async () => {
    const write = await request(app)
      .post(`/api/v1/listings/${listingId}/catalog/sections`)
      .send({ offeringType: 'SERVICE', translations: enTitle('X') });
    expect(write.status).toBe(401);
    const manage = await request(app).get(
      `/api/v1/listings/${listingId}/catalog/manage`,
    );
    expect(manage.status).toBe(401);
  });

  test('a customer and a rival company’s owner can neither read the editor nor write, and are answered as if nothing were there', async () => {
    for (const token of [customer, otherOwner]) {
      // eslint-disable-next-line no-await-in-loop
      const manage = await as(
        token,
        request(app).get(`/api/v1/listings/${listingId}/catalog/manage`),
      );
      // eslint-disable-next-line no-await-in-loop
      const missing = await as(
        token,
        request(app).get(`/api/v1/listings/${MISSING_ID}/catalog/manage`),
      );
      expect(manage.status).toBe(404);
      expect(manage.body.error.message).toBe(missing.body.error.message);
      // eslint-disable-next-line no-await-in-loop
      const write = await createItem(
        sectionId,
        { translations: enTitle('Intruder') },
        token,
      );
      expect(write.status).toBe(404);
    }
  });

  test('a listing under moderation review cannot be edited (Phase A1 lock)', async () => {
    const { listingId: lockedId } = await createListing('HOTEL', 'hotels');
    const section = await createSection(lockedId, {
      offeringType: 'SERVICE',
      translations: enTitle('Services'),
    });
    await pool.query(
      `UPDATE listings SET status_id = (SELECT id FROM listing_statuses WHERE code = 'PENDING_REVIEW')
       WHERE id = ?`,
      [lockedId],
    );
    const res = await createItem(section.body.data.id, {
      translations: enTitle('Late change'),
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LISTING_UNDER_REVIEW');
  });
});

describe('public browsing', () => {
  let listingId;
  let mediaId;
  let breakfastId;
  let hiddenId;
  beforeAll(async () => {
    ({ listingId, mediaId } = await createListing('HOTEL', 'hotels'));
    const food = await createSection(listingId, {
      offeringType: 'FOOD_BEVERAGE',
      translations: { en: { title: 'Breakfast' }, hy: { title: 'Նախաճաշ' } },
    });
    const breakfast = await createItem(food.body.data.id, {
      translations: {
        en: { title: 'Buffet', description: 'Every morning.' },
        hy: { title: 'Շվեդական սեղան' },
      },
      priceAmount: 5000,
      priceCurrencyCode: 'AMD',
      pricingBasis: 'PER_PERSON_PER_NIGHT',
      isPreorderable: true,
      mediaId,
    });
    breakfastId = breakfast.body.data.id;
    const hidden = await createItem(food.body.data.id, {
      translations: enTitle('Secret staff meal'),
      priceAmount: 100,
      priceCurrencyCode: 'AMD',
      isActive: false,
    });
    hiddenId = hidden.body.data.id;
    // A section whose only item is hidden: must not appear at all.
    const empty = await createSection(listingId, {
      offeringType: 'PACKAGE',
      translations: enTitle('Packages'),
    });
    await createItem(empty.body.data.id, {
      translations: enTitle('Hidden package'),
      isActive: false,
    });
    await createSection(listingId, {
      offeringType: 'SERVICE',
      isActive: false,
      translations: enTitle('Hidden services'),
    });
  });

  test('an unpublished listing’s catalog is the owner’s private preview only', async () => {
    const anonymous = await request(app).get(
      `/api/v1/listings/${listingId}/catalog`,
    );
    expect(anonymous.status).toBe(404);
    const owner = await as(
      vendor,
      request(app).get(`/api/v1/listings/${listingId}/catalog`),
    );
    expect(owner.status).toBe(200);
    expect(owner.headers['cache-control']).toBe('private, no-cache');
  });

  test('the public sees visible offerings only, no empty section, in its language with a truthful fallback', async () => {
    await publishFixtureListing(listingId);
    const hy = await request(app).get(
      `/api/v1/listings/${listingId}/catalog?locale=hy`,
    );
    expect(hy.status).toBe(200);
    expect(hy.headers['cache-control']).toBe('private, no-cache');
    expect(hy.body.data.settlement).toBe('PAY_AT_VENUE');
    const { sections } = hy.body.data;
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({
      title: 'Նախաճաշ',
      title_language_code: 'hy',
    });
    const ids = sections[0].items.map((item) => item.id);
    expect(ids).toEqual([breakfastId]);
    expect(ids).not.toContain(hiddenId);
    const [buffet] = sections[0].items;
    expect(buffet).toMatchObject({
      title: 'Շվեդական սեղան',
      content_language_code: 'hy',
      description: null,
      price_amount: '5000.00',
      pricing_basis: 'PER_PERSON_PER_NIGHT',
      is_preorderable: true,
      max_quantity_per_booking: 1,
    });
    expect(buffet.media_url).toEqual(expect.any(String));

    const ru = await request(app).get(
      `/api/v1/listings/${listingId}/catalog?locale=ru`,
    );
    // No Russian text: the default language is served — and says so.
    expect(ru.body.data.sections[0].items[0]).toMatchObject({
      title: 'Buffet',
      content_language_code: 'en',
    });
  });

  test('the editor still sees everything, with every translation, never cached', async () => {
    const res = await as(
      vendor,
      request(app).get(`/api/v1/listings/${listingId}/catalog/manage`),
    );
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body.data.sections).toHaveLength(3);
    const allItemIds = res.body.data.sections.flatMap((s) =>
      s.items.map((i) => i.id),
    );
    expect(allItemIds).toContain(hiddenId);
    expect(res.body.data.offering_types).toEqual([
      'FOOD_BEVERAGE',
      'SERVICE',
      'PACKAGE',
    ]);
  });

  test('catalog text is stored and served as plain text (no markup interpretation)', async () => {
    const section = await createSection(listingId, {
      offeringType: 'SERVICE',
      translations: enTitle('Bakery'),
    });
    const item = await createItem(section.body.data.id, {
      translations: enTitle(SCRIPT_TITLE),
    });
    expect(item.body.data.translations.en.title).toBe(SCRIPT_TITLE);
  });
});

describe('media, translations and order', () => {
  let listingId;
  let sectionId;
  let itemId;
  beforeAll(async () => {
    ({ listingId } = await createListing('TOUR', 'tours'));
    const section = await createSection(listingId, {
      offeringType: 'FOOD_BEVERAGE',
      translations: enTitle('Meal options'),
    });
    sectionId = section.body.data.id;
    const item = await createItem(sectionId, {
      translations: { en: { title: 'Lunch' }, ru: { title: 'Обед' } },
      priceAmount: 3500,
      priceCurrencyCode: 'AMD',
      pricingBasis: 'PER_PERSON',
      isPreorderable: true,
    });
    itemId = item.body.data.id;
  });

  test('a photo must be one of this listing’s own photos', async () => {
    const other = await createListing('TOUR', 'tours');
    const res = await as(
      vendor,
      request(app).patch(`/api/v1/listings/catalog/items/${itemId}`),
    ).send({ mediaId: other.mediaId });
    expect(res.status).toBe(422);
    expect(issues(res)).toContain('MEDIA_NOT_OWNED');
  });

  test('a language can be removed (null); the last one cannot', async () => {
    const removeRu = await as(
      vendor,
      request(app).patch(`/api/v1/listings/catalog/items/${itemId}`),
    ).send({ translations: { ru: null } });
    expect(removeRu.status).toBe(200);
    expect(Object.keys(removeRu.body.data.translations)).toEqual(['en']);
    const removeLast = await as(
      vendor,
      request(app).patch(`/api/v1/listings/catalog/items/${itemId}`),
    ).send({ translations: { en: null } });
    expect(removeLast.status).toBe(422);
    expect(issues(removeLast)).toContain('TRANSLATION_REQUIRED');
  });

  test('clearing a price makes the item display-only again only once it is not pre-orderable', async () => {
    const refused = await as(
      vendor,
      request(app).patch(`/api/v1/listings/catalog/items/${itemId}`),
    ).send({ priceAmount: null });
    expect(issues(refused)).toContain('EXTRA_PRICE_REQUIRED');
    const cleared = await as(
      vendor,
      request(app).patch(`/api/v1/listings/catalog/items/${itemId}`),
    ).send({ priceAmount: null, isPreorderable: false });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.price_amount).toBeNull();
    expect(cleared.body.data.price_currency_code).toBeNull();
  });

  test('reorder names every current id exactly once', async () => {
    const second = await createItem(sectionId, {
      translations: enTitle('Picnic'),
    });
    const ordered = [second.body.data.id, itemId];
    const mismatch = await as(
      vendor,
      request(app).put(
        `/api/v1/listings/catalog/sections/${sectionId}/items/order`,
      ),
    ).send({ orderedIds: [itemId] });
    expect(issues(mismatch)).toContain('REORDER_MISMATCH');
    const ok = await as(
      vendor,
      request(app).put(
        `/api/v1/listings/catalog/sections/${sectionId}/items/order`,
      ),
    ).send({ orderedIds: ordered });
    expect(ok.status).toBe(200);
    expect(ok.body.data.items.map((item) => item.id)).toEqual(ordered);
  });

  test('a section with items cannot be deleted; an empty one can', async () => {
    const full = await as(
      vendor,
      request(app).delete(`/api/v1/listings/catalog/sections/${sectionId}`),
    );
    expect(full.status).toBe(409);
    const empty = await createSection(listingId, {
      offeringType: 'PACKAGE',
      translations: enTitle('Empty'),
    });
    const gone = await as(
      vendor,
      request(app).delete(
        `/api/v1/listings/catalog/sections/${empty.body.data.id}`,
      ),
    );
    expect(gone.status).toBe(204);
  });
});

describe('Phase A1 readiness stays optional for the catalog', () => {
  test('a listing without any catalog has no catalog requirement', async () => {
    const { listingId } = await createListing('HOTEL', 'hotels');
    const res = await as(
      vendor,
      request(app).get(`/api/v1/listings/${listingId}/completeness`),
    );
    expect(res.status).toBe(200);
    const all = JSON.stringify(res.body.data);
    expect(all).not.toContain('EXTRA_PRICE_INVALID');
  });
});

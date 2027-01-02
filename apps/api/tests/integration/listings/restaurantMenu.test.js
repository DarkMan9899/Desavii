/**
 * Pass 3 remediation — Restaurant Menu (migration 0045). Mirrors
 * `listingRichContent.test.js`'s exact real-listing setup (vendor@
 * travelhub.dev owns the verified `yerevan-boutique-hospitality` partner),
 * but against a RESTAURANT-type listing, since menu creation is
 * restaurant-only.
 *
 * Pass 6 (owner issue #13, brief §19): the existing "non-owner cannot"
 * tests below all use an unrelated CUSTOMER, which proves permission
 * absence but not the ownership predicate itself. `otherVendor` — a
 * genuine, distinct, approved partner OWNER — closes that gap the same
 * way `bookingOwnership.test.js`/`openingHours.test.js` already do: a
 * rival partner holds real owner-level capability for their OWN
 * partner, so this is the actual test of
 * `RestaurantMenuService#isOwnerOrHasPermission`'s ownership check, not
 * just of permission absence.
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
import { registerAccount } from '../helpers/registerAccount.js';

let pool;
let vendor;
let customer;
let otherVendor;
let partnerId;
let languageId;
let restaurantListingId;
let hotelListingId;
let menuId;
let sectionId;

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return { accessToken: res.body.data.access_token };
}

async function registerAndApproveOtherPartner() {
  const email = `other-vendor-menu-${Date.now()}-${Math.floor(Math.random() * 100000)}@example.com`;
  const registerRes = await registerAccount(app, {
    email,
    password: 'OtherVendor!Fixture2024',
    firstName: 'Other',
    lastName: 'Vendor',
  });
  const accessToken = registerRes.body.data.access_token;

  const createRes = await request(app)
    .post('/api/v1/partners/applications')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ displayName: 'Cross-Partner Menu Fixture' });
  const otherPartnerId = createRes.body.data.id;

  await request(app)
    .patch(`/api/v1/partners/applications/${otherPartnerId}`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      legalName: 'Cross-Partner Menu Fixture LLC',
      email: 'contact@crosspartnermenu.example',
      phone: '+37400000097',
      descriptions: {
        en: 'RBAC fixture partner — never used for real bookings.',
      },
    });
  await request(app)
    .post(`/api/v1/partners/applications/${otherPartnerId}/submit`)
    .set('Authorization', `Bearer ${accessToken}`);

  const admin = await login(
    DEV_CREDENTIALS.admin.email,
    DEV_CREDENTIALS.admin.password,
  );
  await request(app)
    .patch(`/api/v1/partners/admin/${otherPartnerId}/verification-status`)
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .send({ status: 'APPROVED' });

  return { accessToken };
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
  otherVendor = await registerAndApproveOtherPartner();
  customer = await login(
    DEV_CREDENTIALS.customer.email,
    DEV_CREDENTIALS.customer.password,
  );

  const [[partnerRow]] = await pool.query(
    "SELECT id FROM partners WHERE slug = 'yerevan-boutique-hospitality'",
  );
  partnerId = partnerRow.id;
  const [[language]] = await pool.query(
    "SELECT id FROM languages WHERE code = 'en'",
  );
  languageId = language.id;
  const [[restaurantCategory]] = await pool.query(
    "SELECT id FROM listing_categories WHERE slug = 'restaurants'",
  );
  const [[hotelCategory]] = await pool.query(
    "SELECT id FROM listing_categories WHERE slug = 'hotels'",
  );

  const createRestaurant = await request(app)
    .post('/api/v1/listings')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      partnerId,
      listingType: 'RESTAURANT',
      translations: [
        {
          languageId,
          title: `Menu Test Restaurant ${Date.now()}`,
          summary: 'A test restaurant listing for the menu feature.',
        },
      ],
      categoryIds: [restaurantCategory.id],
    });
  restaurantListingId = createRestaurant.body.data.id;

  const createHotel = await request(app)
    .post('/api/v1/listings')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      partnerId,
      listingType: 'HOTEL',
      translations: [
        {
          languageId,
          title: `Menu Rejection Test Hotel ${Date.now()}`,
          summary: 'A hotel listing that must refuse a menu.',
        },
      ],
      categoryIds: [hotelCategory.id],
    });
  hotelListingId = createHotel.body.data.id;

  // Step M2A: this file's own "public GET" assertions below need a
  // genuinely PUBLISHED listing — direct SQL, not the real
  // `POST /:id/publish` flow (which would additionally require an image,
  // a complete location, and category attributes this minimal fixture
  // was never meant to carry; those are exercised elsewhere). Matches
  // the same direct-status-column fixture convention
  // `partnerAnalytics.test.js`'s `insertListing({frozen, deleted})`
  // already uses.
  await pool.query(
    `UPDATE listings SET status_id = (SELECT id FROM listing_statuses WHERE code = 'PUBLISHED') WHERE id = ?`,
    [restaurantListingId],
  );
}, 60_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('Restaurant Menu (POST/GET/PATCH/DELETE)', () => {
  test('a non-owner cannot create a menu', async () => {
    const res = await request(app)
      .post(`/api/v1/listings/${restaurantListingId}/menu`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ name: 'Dinner Menu' });
    expect(res.status).toBe(404);
  });

  test("a genuinely distinct partner owner cannot create a menu on another partner's listing", async () => {
    const res = await request(app)
      .post(`/api/v1/listings/${restaurantListingId}/menu`)
      .set('Authorization', `Bearer ${otherVendor.accessToken}`)
      .send({ name: 'Hacked Menu' });
    expect(res.status).toBe(404);
  });

  test('creating a menu on a non-RESTAURANT listing is rejected', async () => {
    const res = await request(app)
      .post(`/api/v1/listings/${hotelListingId}/menu`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ name: 'Dinner Menu' });
    expect(res.status).toBe(422);
  });

  test('the owner can create a menu on their RESTAURANT listing', async () => {
    const res = await request(app)
      .post(`/api/v1/listings/${restaurantListingId}/menu`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ name: 'Dinner Menu', description: 'Served 6pm-11pm' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      listing_id: restaurantListingId,
      language_code: 'en',
      name: 'Dinner Menu',
      is_active: true,
      sections: [],
    });
    menuId = res.body.data.id;
  });

  // Phase B5: the public read never shows an empty shell — a menu without
  // a single visible dish is not published to visitors; the owner's
  // management read still shows it.
  test('the public GET needs no auth and hides a menu that has no dish yet; the editor sees it', async () => {
    const res = await request(app).get(
      `/api/v1/listings/${restaurantListingId}/menu?locale=en`,
    );
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);

    const managed = await request(app)
      .get(`/api/v1/listings/${restaurantListingId}/menu/manage?locale=en`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    expect(managed.status).toBe(200);
    expect(managed.body.data).toHaveLength(1);
    expect(managed.body.data[0].name).toBe('Dinner Menu');
  });

  test('the owner can add a section to the menu', async () => {
    const res = await request(app)
      .post(`/api/v1/listings/menu/${menuId}/sections`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ title: 'Appetizers' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      menu_id: menuId,
      title: 'Appetizers',
    });
    sectionId = res.body.data.id;
  });

  test('a non-owner cannot add an item to the section', async () => {
    const res = await request(app)
      .post(`/api/v1/listings/menu/sections/${sectionId}/items`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        title: 'Khinkali',
        priceAmount: 3500,
        priceCurrencyCode: 'AMD',
      });
    expect(res.status).toBe(404);
  });

  test('a genuinely distinct partner owner cannot add an item, update the section, or delete either', async () => {
    const addItem = await request(app)
      .post(`/api/v1/listings/menu/sections/${sectionId}/items`)
      .set('Authorization', `Bearer ${otherVendor.accessToken}`)
      .send({ title: 'Khinkali', priceAmount: 3500, priceCurrencyCode: 'AMD' });
    expect(addItem.status).toBe(404);

    const updateSection = await request(app)
      .patch(`/api/v1/listings/menu/sections/${sectionId}`)
      .set('Authorization', `Bearer ${otherVendor.accessToken}`)
      .send({ title: 'Hacked Section' });
    expect(updateSection.status).toBe(404);

    const deleteSection = await request(app)
      .delete(`/api/v1/listings/menu/sections/${sectionId}`)
      .set('Authorization', `Bearer ${otherVendor.accessToken}`);
    expect(deleteSection.status).toBe(404);

    const deleteMenu = await request(app)
      .delete(`/api/v1/listings/menu/${menuId}`)
      .set('Authorization', `Bearer ${otherVendor.accessToken}`);
    expect(deleteMenu.status).toBe(404);
  });

  test('an unknown currency code is rejected', async () => {
    const res = await request(app)
      .post(`/api/v1/listings/menu/sections/${sectionId}/items`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({
        title: 'Khinkali',
        priceAmount: 3500,
        priceCurrencyCode: 'ZZZ',
      });
    expect(res.status).toBe(422);
  });

  test('the owner can add an item with dietary markers', async () => {
    const res = await request(app)
      .post(`/api/v1/listings/menu/sections/${sectionId}/items`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({
        title: 'Khinkali (5 pcs)',
        description: 'Hand-folded dumplings, spiced lamb filling.',
        priceAmount: 3500,
        priceCurrencyCode: 'AMD',
        dietaryMarkers: ['spicy'],
      });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      section_id: sectionId,
      title: 'Khinkali (5 pcs)',
      price_amount: 3500,
      price_currency_code: 'AMD',
      dietary_markers: ['spicy'],
      is_active: true,
    });

    const treeRes = await request(app).get(
      `/api/v1/listings/${restaurantListingId}/menu?locale=en`,
    );
    expect(treeRes.body.data[0].sections[0].items).toHaveLength(1);
    expect(treeRes.body.data[0].sections[0].items[0].title).toBe(
      'Khinkali (5 pcs)',
    );
  });

  test('deleting a section with items still in it is rejected', async () => {
    const res = await request(app)
      .delete(`/api/v1/listings/menu/sections/${sectionId}`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    expect(res.status).toBe(409);
  });

  test('deleting a menu with sections still in it is rejected', async () => {
    const res = await request(app)
      .delete(`/api/v1/listings/menu/${menuId}`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    expect(res.status).toBe(409);
  });

  test('disabling an item via update takes it off is_active without deleting it', async () => {
    const treeRes = await request(app).get(
      `/api/v1/listings/${restaurantListingId}/menu?locale=en`,
    );
    const itemId = treeRes.body.data[0].sections[0].items[0].id;

    const res = await request(app)
      .patch(`/api/v1/listings/menu/items/${itemId}`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.data.is_active).toBe(false);
  });
});

/**
 * Phase B5 (S1) — the restaurant menu closure: the audited defects, fixed.
 */
describe('Phase B5 — restaurant menu closure', () => {
  let b5SectionId;
  let visibleId;
  let hiddenId;
  let ownMediaId;

  async function uploadPhoto(listingId) {
    const res = await request(app)
      .post(`/api/v1/listings/${listingId}/media`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .set('Content-Type', 'image/png')
      .send(
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          'base64',
        ),
      );
    return res.body.data.id;
  }

  beforeAll(async () => {
    const menu = await request(app)
      .post(`/api/v1/listings/${restaurantListingId}/menu`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ name: 'B5 Lunch', description: 'Noon to four' });
    const section = await request(app)
      .post(`/api/v1/listings/menu/${menu.body.data.id}/sections`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ title: 'B5 Mains' });
    b5SectionId = section.body.data.id;
    ownMediaId = await uploadPhoto(restaurantListingId);
    const add = (title, extra = {}) =>
      request(app)
        .post(`/api/v1/listings/menu/sections/${b5SectionId}/items`)
        .set('Authorization', `Bearer ${vendor.accessToken}`)
        .send({ title, priceAmount: 5000, priceCurrencyCode: 'AMD', ...extra });
    visibleId = (await add('Visible dish', { mediaId: ownMediaId })).body.data
      .id;
    hiddenId = (await add('Hidden dish')).body.data.id;
    await request(app)
      .patch(`/api/v1/listings/menu/items/${hiddenId}`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ isActive: false });
  });

  test('a hidden dish never leaves the server for the public (anonymous read)', async () => {
    const res = await request(app).get(
      `/api/v1/listings/${restaurantListingId}/menu?locale=en`,
    );
    const ids = res.body.data.flatMap((menu) =>
      menu.sections.flatMap((section) => section.items.map((i) => i.id)),
    );
    expect(ids).toContain(visibleId);
    expect(ids).not.toContain(hiddenId);
    expect(res.headers['cache-control']).toBe('private, no-cache');
  });

  test('the management read is owner-only, includes hidden dishes and is never cached', async () => {
    const anonymous = await request(app).get(
      `/api/v1/listings/${restaurantListingId}/menu/manage`,
    );
    expect(anonymous.status).toBe(401);
    const rival = await request(app)
      .get(`/api/v1/listings/${restaurantListingId}/menu/manage`)
      .set('Authorization', `Bearer ${otherVendor.accessToken}`);
    expect(rival.status).toBe(404);
    const owner = await request(app)
      .get(`/api/v1/listings/${restaurantListingId}/menu/manage?locale=en`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    expect(owner.headers['cache-control']).toBe('private, no-store');
    const ids = owner.body.data.flatMap((menu) =>
      menu.sections.flatMap((section) => section.items.map((i) => i.id)),
    );
    expect(ids).toEqual(expect.arrayContaining([visibleId, hiddenId]));
  });

  test('a dish photo is the listing’s own and is served with the dish', async () => {
    const res = await request(app).get(
      `/api/v1/listings/${restaurantListingId}/menu?locale=en`,
    );
    const dish = res.body.data
      .flatMap((menu) => menu.sections.flatMap((section) => section.items))
      .find((i) => i.id === visibleId);
    expect(dish.media_id).toBe(ownMediaId);
    expect(dish.media_url).toEqual(expect.any(String));
  });

  test('another listing’s photo is refused (cross-listing / cross-tenant reference)', async () => {
    const otherPhotoId = await uploadPhoto(hotelListingId);
    const res = await request(app)
      .patch(`/api/v1/listings/menu/items/${visibleId}`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ mediaId: otherPhotoId });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d) => d.issue)).toContain(
      'MEDIA_NOT_OWNED',
    );
  });

  test('a description and a photo can be cleared (null), not silently kept', async () => {
    const res = await request(app)
      .patch(`/api/v1/listings/menu/items/${visibleId}`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ description: null, mediaId: null });
    expect(res.status).toBe(200);
    expect(res.body.data.description).toBeNull();
    expect(res.body.data.media_id).toBeNull();
    expect(res.body.data.media_url).toBeNull();
  });

  test('dishes reorder atomically; a partial order is refused', async () => {
    const mismatch = await request(app)
      .put(`/api/v1/listings/menu/sections/${b5SectionId}/items/order`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ orderedIds: [visibleId] });
    expect(mismatch.status).toBe(422);
    const ok = await request(app)
      .put(`/api/v1/listings/menu/sections/${b5SectionId}/items/order`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ orderedIds: [hiddenId, visibleId] });
    expect(ok.status).toBe(204);
    const owner = await request(app)
      .get(`/api/v1/listings/${restaurantListingId}/menu/manage?locale=en`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    const b5Section = owner.body.data
      .flatMap((menu) => menu.sections)
      .find((sec) => sec.id === b5SectionId);
    expect(b5Section.items.map((i) => i.id)).toEqual([hiddenId, visibleId]);
  });

  test('a rival owner cannot reorder another partner’s menu', async () => {
    const res = await request(app)
      .put(`/api/v1/listings/menu/sections/${b5SectionId}/items/order`)
      .set('Authorization', `Bearer ${otherVendor.accessToken}`)
      .send({ orderedIds: [visibleId, hiddenId] });
    expect(res.status).toBe(404);
  });
});

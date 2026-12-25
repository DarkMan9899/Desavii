/**
 * Sprint 8: "Public listing search, Owner search, Admin search."
 * Exercises keyword/category/type/city/country/status/partner filtering,
 * cursor pagination, sorting, and the visibility rule (published-only for
 * the public, drafts visible to the owning partner or to `listing.moderate`
 * holders) against the real seeded data — mirrors
 * `tests/integration/listings/listingCrud.test.js`'s structure, reusing
 * the Listings API (`POST /listings`, publish flow) to create fixtures
 * rather than hand-crafting rows, so this suite never duplicates Listings'
 * own business logic.
 */

import {
  describe,
  test,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
} from '@jest/globals';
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

let pool;
let vendor;
let customer;
let admin;
let partnerId;
let languageId;
let hotelsCategoryId;
let apartmentsCategoryId;
let yerevanCityId;
let gyumriCityId;
let armeniaCountryId;

let listingBoutique; // published, HOTEL, hotels category, Yerevan
let listingCozy; // published, PROPERTY, apartments category, Yerevan
let listingGyumri; // published, PROPERTY, hotels category, Gyumri
let listingDraft; // never published

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return {
    accessToken: res.body.data.access_token,
    userId: res.body.data.user.id,
  };
}

// `description` defaults to the original fixed text every pre-existing
// fixture in this file relies on (the "sorting and cursor pagination"
// describe block scopes itself to exactly these 3 listings via
// `keyword=lovely`) — P2.2D's own new pricing fixtures below pass a
// distinct description so they don't leak into that same FULLTEXT match
// (MATCH() searches both title AND description).
async function createListing({
  title,
  listingType,
  categoryId,
  cityId,
  description = `${title} — a lovely place to stay.`,
}) {
  const res = await request(app)
    .post('/api/v1/listings')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      partnerId,
      listingType,
      translations: [
        {
          languageId,
          title,
          description,
        },
      ],
      categoryIds: [categoryId],
      location: { cityId },
    });
  return res.body.data.id;
}

// `unitLabel` is required (never omitted) here: `findMatching`'s
// idempotency key is (listingId, bookableUnitTypeId, sourceTable,
// sourceId, unitLabel) — an unlabeled call silently reuses/re-matches
// `publishListing`'s own auto-created plain unit instead of creating a
// genuinely new, separately-priced one (a real gotcha hit during P2.2B).
async function registerUnit(
  listingId,
  {
    unitLabel,
    basePriceAmount,
    basePriceCurrency,
    bookableUnitType = 'HOTEL_ROOM',
  },
) {
  const res = await request(app)
    .post('/api/v1/availability/units')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      listingId,
      bookableUnitType,
      unitLabel,
      ...(basePriceAmount !== undefined ? { basePriceAmount } : {}),
      ...(basePriceCurrency !== undefined ? { basePriceCurrency } : {}),
    });
  return res.body.data.id;
}

/**
 * Phase A1: this suite's fixtures are deliberately unpriced (the honest
 * `null` price, "unpriced listings last", "never matches a price bound").
 * Publication now requires a standing price for a paid unit, so such a
 * listing can no longer be published through the API — but it can exist
 * as legacy data published before that rule, which is exactly what these
 * search tests are about. The fixture writes that published state directly,
 * mirroring what a 90-day publish writes (`markPublished`).
 */
async function markPublishedLegacy(listingId) {
  await pool.query(
    `UPDATE listings
     SET status_id = (SELECT id FROM listing_statuses WHERE code = 'PUBLISHED'),
         published_at = UTC_TIMESTAMP(3), unpublished_at = NULL,
         publication_period_days = 90,
         expires_at = DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 90 DAY)
     WHERE id = ?`,
    [listingId],
  );
}

// Step L6.2B: the auto-created unit is the listing type's own unit type.
async function publishListing(listingId, bookableUnitType = 'HOTEL_ROOM') {
  await request(app)
    .patch(`/api/v1/listings/${listingId}`)
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      location: { latitude: 40.18, longitude: 44.5 },
      // Phase 5: hotels/apartments both have required policies
      // (seeds/007_pricing_and_policies.js) — satisfied here so this
      // file's publish calls keep succeeding under the new gate.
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
  // Phase 5: publish now also requires >=1 bookable unit.
  await request(app)
    .post('/api/v1/availability/units')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({ listingId, bookableUnitType });
  await markPublishedLegacy(listingId);
}

/**
 * Step M2B: `publishListing` above already leaves the listing PUBLISHED,
 * and a PUBLISHED listing can no longer be edited directly — unpublish,
 * set the listing-level pricing fallback, then republish via `admin`
 * (the only path back to PUBLISHED once the ordinary Partner publish
 * bypass is closed). Required policies were already set on first
 * publish and are untouched by this round trip, so they don't need
 * resetting here.
 */
async function setListingPricing(listingId, amount, currencyCode = 'AMD') {
  await request(app)
    .post(`/api/v1/listings/${listingId}/unpublish`)
    .set('Authorization', `Bearer ${vendor.accessToken}`);
  const res = await request(app)
    .patch(`/api/v1/listings/${listingId}`)
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({ pricing: { modelCode: 'PER_NIGHT', amount, currencyCode } });
  if (res.status !== 200) {
    throw new Error(
      `setListingPricing failed: ${res.status} ${JSON.stringify(res.body)}`,
    );
  }
  const republishRes = await request(app)
    .post(`/api/v1/listings/${listingId}/publish`)
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .send({ publicationPeriodDays: 90 });
  if (republishRes.status !== 200) {
    throw new Error(
      `setListingPricing republish failed: ${republishRes.status} ${JSON.stringify(republishRes.body)}`,
    );
  }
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
  const [[hotelsCategory]] = await pool.query(
    "SELECT id FROM listing_categories WHERE slug = 'hotels'",
  );
  hotelsCategoryId = hotelsCategory.id;
  const [[apartmentsCategory]] = await pool.query(
    "SELECT id FROM listing_categories WHERE slug = 'apartments'",
  );
  apartmentsCategoryId = apartmentsCategory.id;
  const [[yerevan]] = await pool.query(
    "SELECT id FROM cities WHERE slug = 'yerevan'",
  );
  yerevanCityId = yerevan.id;
  const [[gyumri]] = await pool.query(
    "SELECT id FROM cities WHERE slug = 'gyumri'",
  );
  gyumriCityId = gyumri.id;
  const [[armenia]] = await pool.query(
    "SELECT id FROM countries WHERE iso_code = 'AM'",
  );
  armeniaCountryId = armenia.id;

  const boutiqueId = await createListing({
    title: 'Boutique Yerevan Hotel',
    listingType: 'HOTEL',
    categoryId: hotelsCategoryId,
    cityId: yerevanCityId,
  });
  const cozyId = await createListing({
    title: 'Cozy Apartment Downtown',
    listingType: 'PROPERTY',
    categoryId: apartmentsCategoryId,
    cityId: yerevanCityId,
  });
  const gyumriId = await createListing({
    title: 'Gyumri Fortress View',
    listingType: 'PROPERTY',
    categoryId: hotelsCategoryId,
    cityId: gyumriCityId,
  });
  // Step L1: `ListingService#createListing` now derives `listing_type`
  // from the primary category whenever one is present (hotels ->
  // HOTEL), so the API itself can no longer create this category/type
  // mismatch — the explicit `listingType: 'PROPERTY'` above is silently
  // overridden to HOTEL. This fixture deliberately WANTS the mismatch
  // (proving `categoryId`/`listingType` are independently-filterable
  // search axes below), which is exactly the "existing mismatched row"
  // shape L1's own boundary explicitly allows to keep existing/remain
  // readable — reproduced here via a direct write, simulating a legacy
  // row the ordinary create flow can no longer produce.
  const [[propertyType]] = await pool.query(
    "SELECT id FROM listing_types WHERE code = 'PROPERTY'",
  );
  await pool.query('UPDATE listings SET listing_type_id = ? WHERE id = ?', [
    propertyType.id,
    gyumriId,
  ]);
  listingDraft = await createListing({
    title: 'Draft Only Listing',
    listingType: 'HOTEL',
    categoryId: hotelsCategoryId,
    cityId: yerevanCityId,
  });

  await Promise.all([
    publishListing(boutiqueId),
    publishListing(cozyId, 'PROPERTY_UNIT'),
    publishListing(gyumriId, 'PROPERTY_UNIT'),
  ]);

  listingBoutique = boutiqueId;
  listingCozy = cozyId;
  listingGyumri = gyumriId;
}, 60_000);

// P2.2D added a whole new fixture-creating describe block (each test:
// create + publish [4 requests] + 1-2 unit registrations + a search
// call), enough extra volume across this file's shared rate-limit
// budget that a single `beforeAll` reset is no longer sufficient — the
// last few tests in the file started seeing real 429s. Mirrors
// `partnerOnboarding.test.js`/`paymentLifecycle.test.js`'s identical,
// already-documented reasoning for the same fix.
beforeEach(async () => {
  await resetRateLimits();
});

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('GET /search/listings — filtering', () => {
  test('keyword matches title/description via FULLTEXT', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?keyword=Boutique',
    );
    expect(res.status).toBe(200);
    expect(res.body.data.map((r) => r.id)).toEqual([listingBoutique]);
  });

  // Phase 10 (redesign): `media_count`/`price_amount`/`price_currency_code`
  // are additive fields the enriched listing card needs. This suite's
  // fixtures attach exactly one media file during publish and never set
  // pricing — so a real, non-zero media_count and an honest `null` price
  // (no pricing row exists) prove both are wired correctly, not just
  // present-but-unused in the DTO.
  test('rows carry media_count and an honest null price when no pricing is set', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?keyword=Boutique',
    );
    expect(res.status).toBe(200);
    expect(res.body.data[0]).toEqual(
      expect.objectContaining({
        media_count: 1,
        price_amount: null,
        price_currency_code: null,
      }),
    );
  });

  test('category filter narrows to that category', async () => {
    const res = await request(app).get(
      `/api/v1/search/listings?categoryId=${hotelsCategoryId}`,
    );
    expect(res.status).toBe(200);
    // categoryId is a broad, shared fixture category — other integration
    // suites in this shared-DB run (e.g. listingCrud.test.js) also publish
    // hotels-category listings, so assert containment, not an exact set.
    const ids = res.body.data.map((r) => r.id);
    expect(ids).toEqual(
      expect.arrayContaining([listingBoutique, listingGyumri]),
    );
  });

  test('listing type filter narrows to that type', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?listingType=PROPERTY',
    );
    expect(res.status).toBe(200);
    // listingType is shared across suites (e.g. listingWizardFlow.test.js
    // also publishes a PROPERTY listing) — assert containment, not an
    // exact set.
    const ids = res.body.data.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining([listingCozy, listingGyumri]));
  });

  test('city filter narrows to that city', async () => {
    const res = await request(app).get(
      `/api/v1/search/listings?cityId=${gyumriCityId}`,
    );
    expect(res.status).toBe(200);
    const ids = res.body.data.map((r) => r.id);
    expect(ids).toContain(listingGyumri);
    expect(ids).not.toContain(listingBoutique);
    expect(ids).not.toContain(listingCozy);
  });

  test('country filter includes every listing in that country', async () => {
    const res = await request(app).get(
      `/api/v1/search/listings?countryId=${armeniaCountryId}`,
    );
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(3);
  });

  test('an unknown listingType/category/city returns an empty result, not an error', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?listingType=SPACESHIP',
    );
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });
});

describe('GET /search/listings — P2.2D unit-level "from" price', () => {
  test('a multi-unit HOTEL with no listing_pricing row shows the cheapest real unit base price', async () => {
    const listingId = await createListing({
      title: `Multi Room Pricing Fixture ${Date.now()}`,
      listingType: 'HOTEL',
      categoryId: hotelsCategoryId,
      cityId: yerevanCityId,
      description: 'A P2.2D pricing fixture.',
    });
    await publishListing(listingId); // auto-creates one unpriced unit
    await registerUnit(listingId, {
      unitLabel: 'Standard Room',
      basePriceAmount: 25000,
      basePriceCurrency: 'AMD',
    });
    await registerUnit(listingId, {
      unitLabel: 'Deluxe Suite',
      basePriceAmount: 45000,
      basePriceCurrency: 'AMD',
    });

    const res = await request(app).get(
      `/api/v1/search/listings?keyword=Multi+Room+Pricing+Fixture`,
    );
    expect(res.status).toBe(200);
    const row = res.body.data.find((r) => r.id === listingId);
    expect(row).toEqual(
      expect.objectContaining({
        price_amount: '25000.00',
        price_currency_code: 'AMD',
      }),
    );
  });

  test('unit-level pricing takes precedence over a legacy listing_pricing row', async () => {
    const listingId = await createListing({
      title: `Unit Overrides Listing Pricing Fixture ${Date.now()}`,
      listingType: 'HOTEL',
      categoryId: hotelsCategoryId,
      cityId: yerevanCityId,
      description: 'A P2.2D pricing fixture.',
    });
    await publishListing(listingId);
    await setListingPricing(listingId, 99999);
    await registerUnit(listingId, {
      unitLabel: 'Standard Room',
      basePriceAmount: 30000,
      basePriceCurrency: 'AMD',
    });

    const res = await request(app).get(
      `/api/v1/search/listings?keyword=Unit+Overrides+Listing+Pricing`,
    );
    expect(res.status).toBe(200);
    const row = res.body.data.find((r) => r.id === listingId);
    expect(row.price_amount).toBe('30000.00');
  });

  test('a listing with only legacy listing_pricing (no unit base price) still falls back to it', async () => {
    const listingId = await createListing({
      title: `Listing Pricing Fallback Fixture ${Date.now()}`,
      listingType: 'HOTEL',
      categoryId: hotelsCategoryId,
      cityId: yerevanCityId,
      description: 'A P2.2D pricing fixture.',
    });
    await publishListing(listingId); // its one auto-created unit has no base price
    await setListingPricing(listingId, 18000);

    const res = await request(app).get(
      `/api/v1/search/listings?keyword=Listing+Pricing+Fallback+Fixture`,
    );
    expect(res.status).toBe(200);
    const row = res.body.data.find((r) => r.id === listingId);
    expect(row).toEqual(
      expect.objectContaining({
        price_amount: '18000.00',
        price_currency_code: 'AMD',
      }),
    );
  });

  // The bug this guards against: naively taking MIN(amount) across units
  // priced in different currencies would compare raw numbers that mean
  // nothing next to each other (e.g. "30000 AMD" vs "80 USD" — 80 is
  // numerically smaller but is actually the far more expensive room).
  test('mixed-currency unit pricing never produces a fabricated cross-currency minimum', async () => {
    const listingId = await createListing({
      title: `Mixed Currency Fixture ${Date.now()}`,
      listingType: 'HOTEL',
      categoryId: hotelsCategoryId,
      cityId: yerevanCityId,
      description: 'A P2.2D pricing fixture.',
    });
    await publishListing(listingId);
    await registerUnit(listingId, {
      unitLabel: 'AMD Room',
      basePriceAmount: 30000,
      basePriceCurrency: 'AMD',
    });
    await registerUnit(listingId, {
      unitLabel: 'USD Room',
      basePriceAmount: 80,
      basePriceCurrency: 'USD',
    });

    const res = await request(app).get(
      `/api/v1/search/listings?keyword=Mixed+Currency+Fixture`,
    );
    expect(res.status).toBe(200);
    const row = res.body.data.find((r) => r.id === listingId);
    expect(row.price_amount).toBeNull();
    expect(row.price_currency_code).toBeNull();
  });

  // Final-review fix: per accommodationPriceResolution.js, a unit's own
  // base price always outranks listing_pricing for THAT unit at
  // booking time — so once a listing's units already carry base prices
  // (here, priced but currency-ambiguous), listing_pricing would never
  // actually be charged for booking any of them, regardless of whether
  // a listing_pricing row happens to exist. Showing it anyway would be a
  // price checkout can never produce for this listing's real units, not
  // merely an imprecise one — the fallback must stay null, not silently
  // become "safe" again just because a listing_pricing row is present.
  test('a listing_pricing row never rescues a mixed-currency unit-priced listing', async () => {
    const listingId = await createListing({
      title: `Mixed Currency With Listing Pricing Fixture ${Date.now()}`,
      listingType: 'HOTEL',
      categoryId: hotelsCategoryId,
      cityId: yerevanCityId,
      description: 'A P2.2D pricing fixture.',
    });
    await publishListing(listingId);
    await setListingPricing(listingId, 50000);
    await registerUnit(listingId, {
      unitLabel: 'AMD Room',
      basePriceAmount: 30000,
      basePriceCurrency: 'AMD',
    });
    await registerUnit(listingId, {
      unitLabel: 'USD Room',
      basePriceAmount: 80,
      basePriceCurrency: 'USD',
    });

    const res = await request(app).get(
      `/api/v1/search/listings?keyword=Mixed+Currency+With+Listing+Pricing`,
    );
    expect(res.status).toBe(200);
    const row = res.body.data.find((r) => r.id === listingId);
    expect(row.price_amount).toBeNull();
    expect(row.price_currency_code).toBeNull();
  });
});

describe('GET /search/listings — visibility', () => {
  test('the public never sees a draft, even when explicitly requesting it', async () => {
    const res = await request(app).get('/api/v1/search/listings?status=DRAFT');
    expect(res.status).toBe(200);
    expect(res.body.data.map((r) => r.id)).not.toContain(listingDraft);
    // The public card carries no status at all (it is always PUBLISHED).
    expect(res.body.data.some((r) => 'status' in r)).toBe(false);
  });

  test('an anonymous card carries no partner, status, summary, location ids or lifecycle field', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?keyword=lovely',
    );
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    const keys = new Set(res.body.data.flatMap((r) => Object.keys(r)));
    [
      'partner_id',
      'status',
      'summary',
      'city_id',
      'country_id',
      'expires_at',
      'publication_period_days',
    ].forEach((field) => expect(keys.has(field)).toBe(false));
    // The sitemap's lastmod and the card's own fields are still there.
    expect(keys.has('created_at')).toBe(true);
    expect(keys.has('city_name')).toBe(true);
  });

  test('a signed-in customer filtering by partnerId still gets the public card', async () => {
    const res = await request(app)
      .get(`/api/v1/search/listings?partnerId=${partnerId}`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.some((r) => 'status' in r)).toBe(false);
    expect(res.body.data.some((r) => 'partner_id' in r)).toBe(false);
  });

  test('the owning partner sees its own draft via partnerId + status', async () => {
    const res = await request(app)
      .get(`/api/v1/search/listings?partnerId=${partnerId}&status=DRAFT`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.map((r) => r.id)).toContain(listingDraft);
    // The owner view keeps status (badge, row actions) and lifecycle dates.
    const draft = res.body.data.find((r) => r.id === listingDraft);
    expect(draft.status).toBe('DRAFT');
    expect(draft).toHaveProperty('expires_at');
    expect(draft).not.toHaveProperty('partner_id');
  });

  test('a customer (no permission) cannot see the draft even with partnerId', async () => {
    const res = await request(app)
      .get(`/api/v1/search/listings?partnerId=${partnerId}&status=DRAFT`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.map((r) => r.id)).not.toContain(listingDraft);
  });

  test('an admin (listing.moderate) sees the draft platform-wide, no partnerId needed', async () => {
    const res = await request(app)
      .get('/api/v1/search/listings?status=DRAFT')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.map((r) => r.id)).toContain(listingDraft);
  });
});

describe('GET /search/listings — sorting and cursor pagination', () => {
  test('alphabetical sort paginates correctly across two pages via the composite cursor', async () => {
    // Scoped with `keyword` (matching this file's own distinctive fixture
    // description text, "a lovely place to stay") so this assertion is
    // unaffected by other listings the full test suite's other files
    // create in the same shared database — an unfiltered query here
    // would otherwise see every published listing across the whole run,
    // not just these three.
    const page1 = await request(app).get(
      '/api/v1/search/listings?sort=alphabetical&limit=2&keyword=lovely',
    );
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.meta.has_more).toBe(true);
    expect(page1.body.data.map((r) => r.id)).toEqual([
      listingBoutique,
      listingCozy,
    ]);

    const page2 = await request(app).get(
      `/api/v1/search/listings?sort=alphabetical&limit=2&keyword=lovely&cursor=${page1.body.meta.next_cursor}`,
    );
    expect(page2.status).toBe(200);
    expect(page2.body.data.map((r) => r.id)).toEqual([listingGyumri]);
    expect(page2.body.meta.has_more).toBe(false);
  });

  test('newest (created_at) sort paginates correctly across two pages via the composite cursor', async () => {
    // Regression test for a real Phase 11 pre-flight finding: `created_at`
    // cursor values were bound back to MySQL as UTC-normalized strings,
    // which compare wrong against the column whenever the DB session's
    // `time_zone` isn't UTC (`SYSTEM` on a non-UTC host, easy to miss in
    // a Docker/CI MySQL that defaults to UTC) — every page after the
    // first silently came back empty. `alphabetical`'s `title`-sorted
    // cursor above never exercises this path at all, which is exactly
    // why it went unnoticed until a demo dataset large enough to need a
    // second page existed.
    const page1 = await request(app).get(
      '/api/v1/search/listings?sort=newest&limit=2&keyword=lovely',
    );
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.meta.has_more).toBe(true);

    const page2 = await request(app).get(
      `/api/v1/search/listings?sort=newest&limit=2&keyword=lovely&cursor=${page1.body.meta.next_cursor}`,
    );
    expect(page2.status).toBe(200);
    expect(page2.body.data).toHaveLength(1);
    expect(page2.body.meta.has_more).toBe(false);

    const allIds = [...page1.body.data, ...page2.body.data].map((r) => r.id);
    expect(new Set(allIds)).toEqual(
      new Set([listingBoutique, listingCozy, listingGyumri]),
    );
  });

  test('a malformed cursor gracefully resolves to the first page, not a 500', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?sort=alphabetical&cursor=not-a-real-cursor',
    );
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('relevance falls back to newest when no keyword is supplied', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?sort=relevance',
    );
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(3);
  });
});

describe('GET /search/listings — validation', () => {
  test('an invalid status value is rejected with 422', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?status=NOT_A_STATUS',
    );
    expect(res.status).toBe(422);
  });

  test('an invalid sort value is rejected with 422', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?sort=popularity',
    );
    expect(res.status).toBe(422);
  });
});

describe('GET /search/listings — price filter, price sort and total (Search & Discovery rebuild)', () => {
  const PRICE_KEYWORD = 'Pricebound';
  let cheapId;
  let middleId;
  let dearId;
  let unpricedId;

  async function createPricedListing(label, amount) {
    const listingId = await createListing({
      title: `${PRICE_KEYWORD} ${label} ${Date.now()}`,
      listingType: 'HOTEL',
      categoryId: hotelsCategoryId,
      cityId: yerevanCityId,
      description: 'A price filter fixture.',
    });
    await publishListing(listingId); // auto-creates one unpriced unit
    if (amount !== null) {
      await registerUnit(listingId, {
        unitLabel: 'Room',
        basePriceAmount: amount,
        basePriceCurrency: 'AMD',
      });
    }
    return listingId;
  }

  beforeAll(async () => {
    cheapId = await createPricedListing('Cheap', 10000);
    middleId = await createPricedListing('Middle', 20000);
    dearId = await createPricedListing('Dear', 30000);
    unpricedId = await createPricedListing('Unpriced', null);
  });

  const search = (query) =>
    request(app).get(
      `/api/v1/search/listings?keyword=${PRICE_KEYWORD}&${query}`,
    );

  test('priceMin/priceMax bound the AMD "from" price; an unpriced listing never matches a bound', async () => {
    const atLeast = await search('priceMin=15000');
    expect(atLeast.status).toBe(200);
    expect(new Set(atLeast.body.data.map((r) => r.id))).toEqual(
      new Set([middleId, dearId]),
    );

    const atMost = await search('priceMax=15000');
    expect(atMost.body.data.map((r) => r.id)).toEqual([cheapId]);

    const between = await search('priceMin=20000&priceMax=20000');
    expect(between.body.data.map((r) => r.id)).toEqual([middleId]);
  });

  test('price_asc / price_desc order by price with unpriced listings last, across cursor pages', async () => {
    const walk = async (sort) => {
      const ids = [];
      let cursor = '';
      do {
        // eslint-disable-next-line no-await-in-loop -- each page needs the previous page's cursor
        const res = await search(`sort=${sort}&limit=2${cursor}`);
        expect(res.status).toBe(200);
        ids.push(...res.body.data.map((r) => r.id));
        cursor = res.body.meta.next_cursor
          ? `&cursor=${res.body.meta.next_cursor}`
          : '';
      } while (cursor);
      return ids;
    };

    expect(await walk('price_asc')).toEqual([
      cheapId,
      middleId,
      dearId,
      unpricedId,
    ]);
    expect(await walk('price_desc')).toEqual([
      dearId,
      middleId,
      cheapId,
      unpricedId,
    ]);
  });

  test('meta.total counts the whole filtered result on the first page only', async () => {
    const page1 = await search('limit=2');
    expect(page1.body.meta.total).toBe(4);
    expect(page1.body.data).toHaveLength(2);

    const page2 = await search(`limit=2&cursor=${page1.body.meta.next_cursor}`);
    expect(page2.body.meta.total).toBeUndefined();

    const filtered = await search('priceMin=15000&limit=1');
    expect(filtered.body.meta.total).toBe(2);
  });
});

describe('GET /search/listings — malformed input is a 422, never a 500', () => {
  test.each([
    ['an impossible calendar date', 'dateFrom=2030-02-30&dateTo=2030-03-01'],
    ['a non-numeric attribute bound', 'attr_bedrooms_min=abc'],
    ['a non-numeric option id list', 'attr_star_rating=abc'],
    ['a repeated attribute key', 'attr_star_rating=1&attr_star_rating=2'],
    ['a non-numeric amenity id list', 'amenityIds=wifi'],
    ['a negative price', 'priceMin=-1'],
    ['a non-integer price', 'priceMax=12.5'],
    ['priceMin above priceMax', 'priceMin=5000&priceMax=1000'],
    ['a non-boolean excludeCategoryTop', 'excludeCategoryTop=yes'],
    ['an unknown sort', 'sort=cheapest'],
  ])('%s', async (_label, query) => {
    const res = await request(app).get(`/api/v1/search/listings?${query}`);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  test('a dateFrom before the business date is rejected — it could never be booked', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?dateFrom=2020-01-01&dateTo=2020-01-02',
    );
    expect(res.status).toBe(422);
    expect(res.body.error.details).toEqual([
      { field: 'dateFrom', issue: 'DATE_IN_PAST' },
    ]);
  });

  test('a date bound sent for a numeric attribute is dropped, not bound as NaN', async () => {
    const res = await request(app).get(
      '/api/v1/search/listings?attr_bedrooms_min=2030-01-01',
    );
    expect(res.status).toBe(200);
  });
});

describe('GET /search — alias for GET /search/listings', () => {
  test('returns the same shape as /search/listings', async () => {
    const res = await request(app).get('/api/v1/search?keyword=Boutique');
    expect(res.status).toBe(200);
    expect(res.body.data.map((r) => r.id)).toEqual([listingBoutique]);
  });
});

/**
 * Listings the specs create for themselves over the real API, in the states
 * the platform's own lifecycle gives them: a vendor submits, an admin
 * publishes (a vendor's own publish is 403).
 */

import { expect, request as playwrightRequest } from './fixtures.js';
import { YEREVAN_CITY_ID } from './seededCities.js';
import { ADMIN, apiAccessToken } from './secondFactor.js';

const API_BASE = 'http://localhost:4000/api/v1/';
const VENDOR = { email: 'vendor@travelhub.dev', password: 'DevVendor!2024' };
const PUBLICATION_PERIOD_DAYS = 90;
const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

// The seeded vendor's company.
const VENDOR_PARTNER_ID = 1;

async function asOwner(token, work) {
  const ctx = await playwrightRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
  try {
    return await work(ctx);
  } finally {
    await ctx.dispose();
  }
}

async function asVendor(work) {
  return asOwner(await apiAccessToken(VENDOR), work);
}

async function expectStatus(response, status) {
  expect(response.status(), await response.text()).toBe(status);
}

/** Publishes a listing as the admin; only a PUBLISHED one can be booked. */
export async function publishAsAdmin(ctx, listingId) {
  const adminToken = await apiAccessToken(ADMIN);
  const response = await ctx.post(`${API_BASE}listings/${listingId}/publish`, {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: { publicationPeriodDays: PUBLICATION_PERIOD_DAYS },
  });
  await expectStatus(response, 200);
}

async function submit(ctx, listingId) {
  const response = await ctx.post(`listings/${listingId}/submit-for-review`, {
    data: { publicationPeriodDays: PUBLICATION_PERIOD_DAYS },
  });
  await expectStatus(response, 200);
}

export function submitForReview(listingId) {
  return asVendor((ctx) => submit(ctx, listingId));
}

/**
 * A complete hotel, waiting for a moderator: the seeded vendor's, or that of
 * the company whose id and owner's token are given.
 */
export async function createListingAwaitingReview(
  title,
  { partnerId = VENDOR_PARTNER_ID, ownerToken } = {},
) {
  const token = ownerToken ?? (await apiAccessToken(VENDOR));
  return asOwner(token, async (ctx) => {
    const created = await ctx.post('listings', {
      data: {
        partnerId,
        listingType: 'HOTEL',
        translations: [{ languageId: 1, title }],
      },
    });
    await expectStatus(created, 201);
    const { id } = (await created.json()).data;
    await expectStatus(
      await ctx.patch(`listings/${id}`, {
        data: {
          location: {
            cityId: YEREVAN_CITY_ID,
            latitude: 40.1772,
            longitude: 44.5035,
          },
        },
      }),
      200,
    );
    await expectStatus(
      await ctx.post(`listings/${id}/media`, {
        headers: { 'Content-Type': 'image/png' },
        data: ONE_PX_PNG,
      }),
      201,
    );
    await expectStatus(
      await ctx.post('availability/units', {
        data: {
          listingId: id,
          bookableUnitType: 'HOTEL_ROOM',
          unitLabel: 'Standard Room',
          capacity: 2,
          maxGuests: 2,
          basePriceAmount: 30000,
          basePriceCurrency: 'AMD',
        },
      }),
      201,
    );
    await submit(ctx, id);
    return id;
  });
}

/**
 * Best-effort teardown: a failed clean-up never hides the test's result. The
 * listing is the seeded vendor's, or that of the owner whose token is given.
 */
export async function deleteListing(listingId, ownerToken) {
  try {
    const token = ownerToken ?? (await apiAccessToken(VENDOR));
    await asOwner(token, (ctx) => ctx.delete(`listings/${listingId}`));
  } catch {
    // The database is rebuilt before every run.
  }
}

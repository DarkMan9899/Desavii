/**
 * Phase 1.7: a conversation can only be started along a real relationship
 * (`ConversationAccessPolicy`). Messaging suites that test what happens
 * INSIDE a conversation build that relationship the way production does —
 * a customer asking the dev vendor's company about one of its published
 * listings, or a real booking between them — instead of naming arbitrary
 * users. Each call creates a fresh listing, so every conversation it opens
 * is a new, independent thread.
 */

import request from 'supertest';
import app from '../../../src/app.js';
import { getMysqlPool } from '../../../src/infrastructure/database/mysqlPool.js';
import { publishFixtureListing } from './publishFixtureListing.js';
import { rememberHoldQuotes, quotedItem } from './holdQuotes.js';
import { addIsoDays, businessNow } from './isoDates.js';

/** The seeded dev vendor's company (`005_dev_accounts.js`). */
const DEV_VENDOR_COMPANY_SLUG = 'yerevan-boutique-hospitality';
const FIXTURE_NIGHTLY_PRICE_AMD = 6_000;
const BOOKING_LEAD_DAYS = 45;
const GUEST_CONTACT = Object.freeze({
  fullName: 'Grace Hopper',
  email: 'grace@example.com',
});

/** @returns {Promise<{partnerId: number, languageId: number}>} */
export async function loadDevVendorCompany() {
  const pool = getMysqlPool();
  const [[partner]] = await pool.query(
    'SELECT id FROM partners WHERE slug = ?',
    [DEV_VENDOR_COMPANY_SLUG],
  );
  const [[language]] = await pool.query(
    "SELECT id FROM languages WHERE code = 'en'",
  );
  return { partnerId: partner.id, languageId: language.id };
}

/** @returns {Promise<number>} the id of a new, publicly visible listing. */
export async function createPublishedListing(
  vendorToken,
  { partnerId, languageId, title = `Messaging Fixture ${Date.now()}` },
) {
  const res = await request(app)
    .post('/api/v1/listings')
    .set('Authorization', `Bearer ${vendorToken}`)
    .send({
      partnerId,
      listingType: 'HOTEL',
      translations: [{ languageId, title }],
    });
  const listingId = res.body.data.id;
  await publishFixtureListing(listingId);
  return listingId;
}

/**
 * Opens a conversation as a customer asking about a fresh published
 * listing of the vendor's company.
 *
 * @returns {Promise<import('supertest').Response>}
 */
export async function openListingConversation(
  customerToken,
  { vendorToken, company, participantUserIds },
) {
  const listingId = await createPublishedListing(vendorToken, company);
  return request(app)
    .post('/api/v1/messaging/conversations')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({ participantUserIds, contextType: 'listing', contextId: listingId });
}

/** @returns {Promise<number>} the id of a real booking by the customer. */
export async function createFixtureBooking(
  { vendorToken, customerToken },
  company,
) {
  const listingId = await createPublishedListing(vendorToken, company);
  const unitRes = await request(app)
    .post('/api/v1/availability/units')
    .set('Authorization', `Bearer ${vendorToken}`)
    .send({ listingId, bookableUnitType: 'HOTEL_ROOM' });
  const unitId = unitRes.body.data.id;

  const { date: today } = await businessNow(getMysqlPool());
  const dateFrom = addIsoDays(today, BOOKING_LEAD_DAYS);
  const dateTo = addIsoDays(dateFrom, 1);
  await request(app)
    .post('/api/v1/availability')
    .set('Authorization', `Bearer ${vendorToken}`)
    .send({
      unitId,
      dateFrom,
      dateTo,
      status: 'AVAILABLE',
      priceOverrideAmount: FIXTURE_NIGHTLY_PRICE_AMD,
      priceOverrideCurrency: 'AMD',
    });

  const holdRes = await request(app)
    .post('/api/v1/booking-holds')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      items: [{ bookableUnitId: unitId, dateFrom, dateTo, quantity: 1 }],
    });
  const holdIds = rememberHoldQuotes(holdRes).body.data.items[0].hold_ids;
  const bookingRes = await request(app)
    .post('/api/v1/bookings')
    .set('Authorization', `Bearer ${customerToken}`)
    .send({
      items: [quotedItem(holdIds, { guests: [] })],
      guestContactSnapshot: GUEST_CONTACT,
    });
  return bookingRes.body.data.id;
}

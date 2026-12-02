/**
 * Phase A1: reaches PUBLISHED exactly as a successful publish writes it
 * (`MySqlListingRepository#markPublished` with a publication period), for
 * suites that test what happens AFTER publication — search, availability,
 * bookings, payments, reviews, analytics — not publication itself.
 *
 * Publication now requires a standing price for every paid unit
 * (`core/domain/listingPublishReadiness.js`). These suites price through
 * date-specific calendar overrides and assert exact resolved prices, so
 * giving their fixtures a standing price would change what they measure.
 * The readiness rules themselves are covered by
 * `listings/listingPublishReadiness.test.js` and
 * `listings/listingPublishSecurity.test.js`; same precedent as
 * `markListingBookable.js`.
 */

import { getMysqlPool } from '../../../src/infrastructure/database/mysqlPool.js';

export async function publishFixtureListing(
  listingId,
  { periodDays = 90 } = {},
) {
  await getMysqlPool().query(
    `UPDATE listings
     SET status_id = (SELECT id FROM listing_statuses WHERE code = 'PUBLISHED'),
         published_at = UTC_TIMESTAMP(3), unpublished_at = NULL,
         publication_period_days = ?,
         expires_at = DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? DAY),
         expiry_reminder_sent_at = NULL, frozen_at = NULL, purge_after = NULL
     WHERE id = ?`,
    [periodDays, periodDays, listingId],
  );
}

/**
 * Phase A1: gives a fixture listing's active units the standing base price
 * they would have carried under the category-aware pricing rule (rung 2 of
 * `resolvePriceForDate` — valid for any category, even a category-less
 * fixture whose listing-level price model cannot be checked). For a listing
 * a test has driven into a state the API no longer lets it edit (expired,
 * not yet swept) before re-running readiness, as renewal does.
 */
export async function setFixtureUnitPrices(
  listingId,
  { amount = 10000, currencyCode = 'AMD' } = {},
) {
  await getMysqlPool().query(
    `UPDATE bookable_units
     SET base_price_amount = ?,
         base_price_currency_id = (SELECT id FROM currencies WHERE code = ?)
     WHERE listing_id = ? AND deleted_at IS NULL`,
    [amount, currencyCode, listingId],
  );
}

export default publishFixtureListing;

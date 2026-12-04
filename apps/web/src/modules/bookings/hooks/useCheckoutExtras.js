/**
 * useCheckoutExtras — Phase B5: a listing's optional extras at checkout.
 * They arrive with the hold hand-off (`holdState.extras`) — the items and
 * the estimate the guest saw. Booking sends only item ids and quantities
 * plus that subtotal; the server re-prices every line from the catalog and
 * the held booking (people, nights, rental days). Handled exactly like a
 * restaurant pre-order (`useCheckoutSelections`):
 *
 * - an item refusal (EXTRA_UNAVAILABLE, EXTRA_QUANTITY_INVALID,
 *   EXTRA_NOT_APPLICABLE, EXTRA_GUEST_COUNT_REQUIRED — each naming its
 *   item): that item is taken out, the rest stays, the hold stays;
 * - EXTRAS_PRICE_CHANGED (409): the current lines must be accepted.
 *
 * The guest can always drop the extras and book without them.
 */

import { toExtrasPayload } from '../../listings/utils/listingCatalog.js';
import useCheckoutSelections from './useCheckoutSelections.js';

export const EXTRAS_PRICE_CHANGED_ERROR_CODE = 'EXTRAS_PRICE_CHANGED';
const REFUSAL_ISSUES = new Set([
  'EXTRA_UNAVAILABLE',
  'EXTRA_QUANTITY_INVALID',
  'EXTRA_NOT_APPLICABLE',
  'EXTRA_GUEST_COUNT_REQUIRED',
]);

/** The server's current extras from an EXTRAS_PRICE_CHANGED refusal. */
export function readChangedExtras(error) {
  if (error?.code !== EXTRAS_PRICE_CHANGED_ERROR_CODE) return null;
  const details = error.details ?? {};
  if (
    !Array.isArray(details.lines) ||
    typeof details.subtotal_amount !== 'string'
  ) {
    return null;
  }
  return {
    lines: details.lines.map((line) => ({
      catalogItemId: line.catalog_item_id,
      title: line.title,
      pricingBasis: line.pricing_basis,
      quantity: line.quantity,
      multiplier: line.multiplier,
      unitPriceAmount: line.unit_price_amount,
      lineTotalAmount: line.line_total_amount,
    })),
    subtotalAmount: details.subtotal_amount,
    currency: details.currency,
  };
}

/** The item ids an extras refusal names. */
export function readRefusedExtraIds(error) {
  const details = Array.isArray(error?.details) ? error.details : [];
  return details
    .filter((detail) => REFUSAL_ISSUES.has(detail?.issue))
    .map((detail) => detail.catalogItemId)
    .filter(Number.isInteger);
}

const EXTRAS_CONFIG = Object.freeze({
  stateKey: 'extras',
  lineIdKey: 'catalogItemId',
  readChanged: readChangedExtras,
  readRefusedIds: readRefusedExtraIds,
  toPayload: toExtrasPayload,
});

export default function useCheckoutExtras(holdState) {
  return useCheckoutSelections(holdState, EXTRAS_CONFIG);
}

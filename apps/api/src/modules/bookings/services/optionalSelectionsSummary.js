/**
 * Phase B5 (owner decision D4) — the optional selections a booking carries,
 * reduced to what a booking email needs: what was requested, how many, and
 * the amount payable at the venue. Built from the booking's immutable
 * snapshots only; never personal data (no guest names, contact details or
 * notes).
 */

import { Money } from '../../../core/domain/money.js';

/** Every booking-email line kind. */
export const SELECTION_KINDS = Object.freeze({
  MENU_PREORDER: 'MENU_PREORDER',
  EXTRA: 'EXTRA',
});

function menuLine(line) {
  const unit = Money.fromDecimalString(line.unitPriceAmount, line.currencyCode);
  return {
    kind: SELECTION_KINDS.MENU_PREORDER,
    title: line.title,
    quantity: line.quantity,
    lineTotalAmount: unit.multiply(line.quantity).toDecimalString(),
    currency: line.currencyCode,
  };
}

function extraLine(line) {
  return {
    kind: SELECTION_KINDS.EXTRA,
    title: line.title,
    quantity: line.quantity,
    pricingBasis: line.pricingBasis,
    multiplier: line.multiplier,
    lineTotalAmount: line.lineTotalAmount,
    currency: line.currencyCode,
  };
}

/**
 * @param {{items?: Array<{menuSelections?: object[], catalogSelections?: object[]}>}} booking
 * @returns {object[]} empty when the booking has no optional selections
 */
export function summarizeOptionalSelections(booking) {
  return (booking?.items ?? []).flatMap((item) => [
    ...(item.menuSelections ?? []).map(menuLine),
    ...(item.catalogSelections ?? []).map(extraLine),
  ]);
}

export default summarizeOptionalSelections;

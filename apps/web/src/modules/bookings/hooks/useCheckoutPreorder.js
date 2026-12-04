/**
 * useCheckoutPreorder — the restaurant pre-order at checkout
 * (docs/BOOKING_WIDGET_REBUILD.md §5).
 *
 * The pre-order arrives with the hold hand-off (`holdState.menuPreorder`):
 * the dishes and the subtotal the guest saw. Booking sends only dish ids
 * and quantities plus that subtotal; the server re-prices every dish. Its
 * two refusals are handled without ever losing the reservation
 * (`useCheckoutSelections`):
 *
 * - MENU_ITEM_UNAVAILABLE (422): the named dishes are taken out of the
 *   pre-order (the guest is told which), the rest stays, the table stays
 *   held — the guest submits again.
 * - MENU_PRICE_CHANGED (409): the server's current lines replace nothing
 *   on their own; the guest sees them and accepts them explicitly, the
 *   same rule the booking price follows (`useCheckoutQuote`).
 *
 * The guest can also drop the pre-order and reserve the table alone.
 */

import { toMenuSelectionsPayload } from '../../listings/utils/menuPreorder.js';
import useCheckoutSelections from './useCheckoutSelections.js';

export const MENU_PRICE_CHANGED_ERROR_CODE = 'MENU_PRICE_CHANGED';
const MENU_ITEM_UNAVAILABLE_ISSUE = 'MENU_ITEM_UNAVAILABLE';

/** The server's current pre-order from a MENU_PRICE_CHANGED refusal. */
export function readChangedPreorder(error) {
  if (error?.code !== MENU_PRICE_CHANGED_ERROR_CODE) return null;
  const details = error.details ?? {};
  if (
    !Array.isArray(details.lines) ||
    typeof details.subtotal_amount !== 'string'
  ) {
    return null;
  }
  return {
    lines: details.lines.map((line) => ({
      menuItemId: line.menu_item_id,
      title: line.title,
      quantity: line.quantity,
      unitPriceAmount: line.unit_price_amount,
      lineTotalAmount: line.line_total_amount,
    })),
    subtotalAmount: details.subtotal_amount,
    currency: details.currency,
  };
}

/** The dish ids a MENU_ITEM_UNAVAILABLE refusal names. */
export function readUnavailableDishIds(error) {
  const details = Array.isArray(error?.details) ? error.details : [];
  return details
    .filter((detail) => detail?.issue === MENU_ITEM_UNAVAILABLE_ISSUE)
    .map((detail) => detail.menuItemId)
    .filter(Number.isInteger);
}

const PREORDER_CONFIG = Object.freeze({
  stateKey: 'menuPreorder',
  lineIdKey: 'menuItemId',
  readChanged: readChangedPreorder,
  readRefusedIds: readUnavailableDishIds,
  toPayload: toMenuSelectionsPayload,
});

export default function useCheckoutPreorder(holdState) {
  const {
    selection,
    changedSelection,
    removedTitles,
    payloadFields,
    handleError,
    acceptChanged,
    remove,
  } = useCheckoutSelections(holdState, PREORDER_CONFIG);
  return {
    preorder: selection,
    changedPreorder: changedSelection,
    removedTitles,
    payloadFields,
    handlePreorderError: handleError,
    acceptChangedPreorder: acceptChanged,
    removePreorder: remove,
  };
}

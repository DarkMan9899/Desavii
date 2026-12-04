/**
 * useCheckoutSelections — the optional selections that ride along with a
 * hold to checkout: a restaurant's dish pre-order (`useCheckoutPreorder`)
 * or, Phase B5, a listing's optional extras (`useCheckoutExtras`). Booking
 * sends only ids and quantities plus the subtotal the guest saw; the
 * server re-prices everything. Its refusals never lose the booking:
 *
 * - an item refusal (unavailable, display-only, over its limit…): the
 *   named items are taken out (the guest is told which), the rest stays,
 *   the hold stays — the guest submits again;
 * - a changed price: the server's current lines are shown and must be
 *   accepted explicitly, the rule the booking price follows too.
 *
 * The guest can also drop the selections and book without them.
 */

import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { sumDecimalAmounts } from '../../listings/utils/menuPreorder.js';

/**
 * @param {object|null} holdState the checkout's history state
 * @param {{
 *   stateKey: string,
 *   lineIdKey: string,
 *   readChanged: (error: object) => object|null,
 *   readRefusedIds: (error: object) => number[],
 *   toPayload: (selection: object|null) => object,
 * }} config
 */
export default function useCheckoutSelections(holdState, config) {
  const { stateKey, lineIdKey, readChanged, readRefusedIds, toPayload } =
    config;
  const location = useLocation();
  const navigate = useNavigate();
  const [selection, setSelectionState] = useState(
    holdState?.[stateKey] ?? null,
  );
  // The history entry keeps what the guest now has, so a reload or
  // back/forward shows it, never the original hand-off.
  function setSelection(next) {
    setSelectionState(next);
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: { ...holdState, [stateKey]: next },
    });
  }
  const [changedSelection, setChangedSelection] = useState(null);
  const [removedTitles, setRemovedTitles] = useState([]);

  /** @returns {boolean} whether `error` was one of these refusals, now handled. */
  function handleError(error) {
    const changed = readChanged(error);
    if (changed) {
      setChangedSelection(changed);
      return true;
    }
    const refusedIds = readRefusedIds(error);
    if (refusedIds.length === 0 || !selection) return false;
    const isRefused = (line) => refusedIds.includes(line[lineIdKey]);
    const kept = selection.lines.filter((line) => !isRefused(line));
    setRemovedTitles(
      selection.lines.filter(isRefused).map((line) => line.title),
    );
    setSelection(
      kept.length > 0
        ? {
            ...selection,
            lines: kept,
            subtotalAmount: sumDecimalAmounts(
              kept.map((line) => line.lineTotalAmount),
            ),
          }
        : null,
    );
    return true;
  }

  function acceptChanged() {
    if (!changedSelection) return;
    setSelection(changedSelection);
    setChangedSelection(null);
  }

  function remove() {
    setSelection(null);
    setChangedSelection(null);
  }

  return {
    selection,
    changedSelection,
    removedTitles,
    payloadFields: toPayload(selection),
    handleError,
    acceptChanged,
    remove,
  };
}

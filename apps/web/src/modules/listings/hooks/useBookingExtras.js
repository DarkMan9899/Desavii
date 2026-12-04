/**
 * useBookingExtras — Phase B5: the guest's optional extras for a booking of
 * a non-restaurant listing (the counterpart of `useMenuPreorder`).
 *
 * Only quantities are state; titles, prices and bases are always read from
 * the catalog, and the people / nights / days come from the booking being
 * prepared — so a date or party change re-estimates at once, and an item
 * whose basis no longer applies (per night on an hourly stay) drops out.
 */

import { useCallback, useMemo, useState } from 'react';
import {
  buildExtrasSelection,
  clampExtraQuantity,
  resolveRequestableSections,
} from '../utils/listingCatalog.js';

export default function useBookingExtras(catalogSections, context) {
  const [quantities, setQuantities] = useState({});
  const sections = useMemo(
    () => resolveRequestableSections(catalogSections, context),
    [catalogSections, context],
  );
  const selection = useMemo(
    () => buildExtrasSelection(sections, quantities, context),
    [sections, quantities, context],
  );
  const itemsById = useMemo(
    () =>
      new Map(
        sections.flatMap((section) =>
          section.items.map((item) => [item.id, item]),
        ),
      ),
    [sections],
  );

  const setQuantity = useCallback(
    (itemId, nextQuantity) => {
      const item = itemsById.get(itemId);
      if (!item) return;
      setQuantities((current) => ({
        ...current,
        [itemId]: clampExtraQuantity(item, current, nextQuantity),
      }));
    },
    [itemsById],
  );

  const removeItems = useCallback((itemIds) => {
    setQuantities((current) => {
      const next = { ...current };
      itemIds.forEach((id) => delete next[id]);
      return next;
    });
  }, []);

  const clear = useCallback(() => setQuantities({}), []);

  return {
    sections,
    quantities,
    selection,
    hasCatalog: (catalogSections ?? []).length > 0,
    hasRequestable: sections.length > 0,
    hasSelection: selection.lines.length > 0,
    setQuantity,
    removeItems,
    clear,
  };
}

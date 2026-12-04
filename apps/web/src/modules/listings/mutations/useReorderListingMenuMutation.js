/**
 * `useReorderListingMenuMutation` — Phase B5: one atomic reorder of a menu's
 * sections (`scope: 'sections'`, `parentId` = menu id) or a section's dishes
 * (`scope: 'items'`, `parentId` = section id). Refreshes every menu read of
 * the listing (public and management).
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  reorderListingMenuItems,
  reorderListingMenuSections,
} from '../../../api/listings.js';
import listingKeys from '../constants/queryKeys.js';

export function useReorderListingMenuMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ scope, parentId, orderedIds }) =>
      scope === 'sections'
        ? reorderListingMenuSections(parentId, orderedIds)
        : reorderListingMenuItems(parentId, orderedIds),
    onSettled: (_response, _error, { listingId }) =>
      queryClient.invalidateQueries({ queryKey: listingKeys.menus(listingId) }),
  });
}

export default useReorderListingMenuMutation;

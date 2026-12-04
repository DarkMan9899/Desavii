/**
 * `useListingMenuManagementQuery` — Phase B5: the Partner Menu Manager's
 * read (`GET /listings/:id/menu/manage`), which includes hidden menus and
 * dishes. The public `useListingMenuQuery` returns visible content only, so
 * the editor can no longer share it.
 */

import { useQuery } from '@tanstack/react-query';
import { getListingMenuForManagement } from '../../../api/listings.js';
import listingKeys from '../constants/queryKeys.js';

export function useListingMenuManagementQuery(listingId, locale) {
  return useQuery({
    queryKey: listingKeys.menuManage(listingId, locale),
    queryFn: async () => {
      const { data } = await getListingMenuForManagement(listingId, {
        locale,
      });
      return data;
    },
    enabled: Boolean(listingId),
  });
}

export default useListingMenuManagementQuery;

/**
 * `useCompanyListingsQuery` — every listing of one company, in one array:
 * for choosing a listing (the calendar, the filters of the bookings and of
 * the reviews), where a partly loaded list would hide the rest.
 */

import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { searchListings } from '../../../api/search.js';
import listingKeys from '../constants/queryKeys.js';

// The largest page `GET /search` gives.
const PAGE_SIZE = 100;

async function fetchAll({ partnerId, locale, cursor, loaded = [] }) {
  const { data, meta } = await searchListings({
    partnerId,
    sort: 'alphabetical',
    locale,
    limit: PAGE_SIZE,
    cursor,
  });
  const listings = [...loaded, ...data];
  return meta?.next_cursor
    ? fetchAll({
        partnerId,
        locale,
        cursor: meta.next_cursor,
        loaded: listings,
      })
    : listings;
}

/** The query itself, for asking about several companies at once. */
export function companyListingsQuery(partnerId, locale) {
  return {
    queryKey: listingKeys.mine({
      partnerId,
      locale,
      isComplete: true,
    }),
    queryFn: () => fetchAll({ partnerId, locale }),
    enabled: Boolean(partnerId),
    staleTime: 60 * 1000,
  };
}

export function useCompanyListingsQuery(partnerId) {
  const { i18n } = useTranslation();
  return useQuery(companyListingsQuery(partnerId, i18n.language));
}

export default useCompanyListingsQuery;

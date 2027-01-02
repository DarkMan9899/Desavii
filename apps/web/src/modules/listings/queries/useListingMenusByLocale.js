/**
 * A restaurant's menus in every language at once. Each menu is written in
 * one language and has no fallback, so a reviewer has to look at all three.
 */

import { useQueries } from '@tanstack/react-query';
import { SUPPORTED_LOCALES } from '../../../translations/i18n.js';
import { listingMenuQuery } from './useListingMenuQuery.js';

/** @returns {{locale: string, query: object}[]} one per site language */
export function useListingMenusByLocale(listingId) {
  const queries = useQueries({
    queries: SUPPORTED_LOCALES.map((locale) =>
      listingMenuQuery(listingId, locale),
    ),
  });
  return SUPPORTED_LOCALES.map((locale, position) => ({
    locale,
    query: queries[position],
  }));
}

export default useListingMenusByLocale;

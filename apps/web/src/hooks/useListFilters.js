/**
 * `useListFilters` — the URL is the single source of truth for an
 * admin list page's filter state (same URL-sync rule `search`'s
 * `useSearchFilters` establishes — an admin's filtered view should be a
 * link they can share with another admin/support agent). Deliberately
 * generic (no domain logic — no `search` module dependency, since
 * FRONTEND_ARCHITECTURE.md §6.3's cross-module rule means a shared hook
 * can't live there): every admin list page (Users, and later Partners/
 * Listings/Bookings) uses this instead of a bespoke copy.
 *
 * A filter value equal to its default is omitted from the URL entirely,
 * keeping the query string minimal (`?keyword=anna` rather than
 * `?keyword=anna&status=&cursor=`). "All" (the empty value) stays in the
 * URL as `?status=` on a page whose default narrows the list.
 */

import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

const SORT_KEY = 'sort';

export function useListFilters(defaults) {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo(() => {
    const result = { ...defaults };
    Object.keys(defaults).forEach((key) => {
      if (searchParams.has(key)) {
        result[key] = searchParams.get(key);
      }
    });
    return result;
  }, [searchParams, defaults]);

  const updateFilters = useCallback(
    (partial, { replace = false } = {}) => {
      const next = { ...filters, ...partial };
      const params = new URLSearchParams();
      Object.keys(defaults).forEach((key) => {
        const value = next[key];
        if (value !== undefined && value !== null && value !== defaults[key]) {
          params.set(key, value);
        }
      });
      setSearchParams(params, { replace });
    },
    [filters, defaults, setSearchParams],
  );

  // The order narrows nothing, so it is not counted as a filter.
  const activeCount = Object.keys(defaults).filter(
    (key) => key !== SORT_KEY && filters[key] !== defaults[key],
  ).length;

  const clearFilters = useCallback(
    () => updateFilters({ ...defaults, [SORT_KEY]: filters[SORT_KEY] }),
    [updateFilters, defaults, filters],
  );

  return { filters, updateFilters, activeCount, clearFilters };
}

export default useListFilters;

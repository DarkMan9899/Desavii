/**
 * The open tab of an Admin page, kept in the address (`?tab=`) so a reload,
 * the Back button and a shared link return to it. The first tab is the
 * default and stays out of the address.
 */

import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

const TAB_PARAM = 'tab';

/** @param {string[]} tabIds - every tab of the page, the default first */
export default function useAdminTab(tabIds) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get(TAB_PARAM);
  const [defaultTab] = tabIds;
  const activeTab = tabIds.includes(requested) ? requested : defaultTab;

  const setActiveTab = useCallback(
    (tabId) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (tabId === defaultTab) next.delete(TAB_PARAM);
          else next.set(TAB_PARAM, tabId);
          return next;
        },
        { replace: true },
      );
    },
    [defaultTab, setSearchParams],
  );

  return [activeTab, setActiveTab];
}

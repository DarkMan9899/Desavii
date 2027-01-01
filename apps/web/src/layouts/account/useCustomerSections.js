/**
 * The account's sections as its menus show them: named, grouped, the
 * current one, and how many messages and notifications wait unread.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import useWorkspaceSections from '../workspace/useWorkspaceSections.js';
import {
  CUSTOMER_NAV_GROUP_ORDER,
  CUSTOMER_NAV_ITEMS,
  customerSectionHref,
} from '../customerNavigation.js';

const CUSTOMER_MAP = {
  items: CUSTOMER_NAV_ITEMS,
  groupOrder: CUSTOMER_NAV_GROUP_ORDER,
  groupLabelPrefix: 'account.nav.groups',
  hrefOf: customerSectionHref,
};
const MAX_COUNT = 99;

// Every section is every customer's own.
const canOpenAll = () => true;

/** @param {{messages: number, notifications: number}} unread */
export default function useCustomerSections({ messages, notifications }) {
  const { t } = useTranslation();
  const { groups, current } = useWorkspaceSections(CUSTOMER_MAP, canOpenAll);

  return useMemo(() => {
    const unread = { messages, notifications };
    const withCount = (section) => {
      const count = unread[section.id];
      if (!count) return section;
      return {
        ...section,
        count: {
          text: count > MAX_COUNT ? `${MAX_COUNT}+` : String(count),
          label: t('account.nav.unread', { count }),
        },
      };
    };
    const counted = groups.map((group) => ({
      ...group,
      items: group.items.map(withCount),
    }));
    return {
      groups: counted,
      sections: counted.flatMap((group) => group.items),
      currentId: current?.id,
    };
  }, [groups, current?.id, messages, notifications, t]);
}

/**
 * The sections of a workspace this person may open, labeled and grouped for
 * the menu and the page search, and the one the current address belongs to.
 * Built from the workspace's own map (`adminNavigation.js`,
 * `partnerNavigation.js`), whose entries share one shape: `id`, `path`,
 * `labelKey`, `Icon` and, for all but the Dashboard, `groupId`; with
 * `recordsPath` where its records have an address outside `path`.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router-dom';
import findActiveNavItemId from '../../utils/navigationMatch.js';

/**
 * @param {object} map - `items`, `groupOrder`, `groupLabelPrefix` (an i18n
 *   key) and `hrefOf(locale, item)`: constants of the workspace
 * @param {(item: object) => boolean} canOpen - stable between renders
 */
export default function useWorkspaceSections(map, canOpen) {
  const { items, groupOrder, groupLabelPrefix, hrefOf } = map;
  const { t } = useTranslation();
  const { locale } = useParams();
  const { pathname } = useLocation();

  const sections = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        href: hrefOf(locale, item),
        recordsHref:
          item.recordsPath && hrefOf(locale, { path: item.recordsPath }),
        exact: item.path === '',
        label: t(item.labelKey),
        groupLabel: item.groupId && t(`${groupLabelPrefix}.${item.groupId}`),
        isAllowed: canOpen(item),
      })),
    [items, hrefOf, groupLabelPrefix, canOpen, locale, t],
  );
  const allowed = useMemo(
    () => sections.filter((section) => section.isAllowed),
    [sections],
  );
  const groups = useMemo(
    () => [
      // The Dashboard leads, in no group.
      ...allowed
        .filter((section) => !section.groupId)
        .map((section) => ({ id: section.id, items: [section] })),
      ...groupOrder
        .map((id) => ({
          id,
          label: t(`${groupLabelPrefix}.${id}`),
          items: allowed.filter((section) => section.groupId === id),
        }))
        .filter((group) => group.items.length > 0),
    ],
    [allowed, groupOrder, groupLabelPrefix, t],
  );
  const current = sections.find(
    (section) => section.id === findActiveNavItemId(sections, pathname),
  );

  return {
    allowed,
    groups,
    // Highlighted only when it can be opened: the forbidden page belongs to
    // no section.
    current: current?.isAllowed ? current : undefined,
    canOpenCurrent: !current || current.isAllowed,
  };
}

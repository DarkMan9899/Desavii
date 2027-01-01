import fs from 'node:fs';
import path from 'node:path';
import { describe, test, expect } from 'vitest';
import {
  MANAGER_NAV_GROUP_ORDER,
  MANAGER_NAV_ITEMS,
  canOpenManagerSection,
  managerSectionHref,
} from './managerNavigation.js';
import findActiveNavItemId from '../utils/navigationMatch.js';
import { COMPANY_ROLES } from '../modules/availability/utils/partnerCapabilities.js';
import workspaceRouteTable from '../../tests/workspaceRouteTable.js';

const LOCALES = path.resolve(__dirname, '../../public/locales');
const MANAGER_ROUTES = workspaceRouteTable('manager');
const SECTIONS = MANAGER_NAV_ITEMS.map((item) => ({
  ...item,
  href: managerSectionHref('en', item),
  exact: item.path === '',
}));
// What stays with a company's owner (D24).
const OWNER_ONLY = ['profile', 'staff', 'connections', 'ai/usage'];

function translation(locale, key) {
  const messages = JSON.parse(
    fs.readFileSync(path.join(LOCALES, `${locale}/common.json`), 'utf8'),
  );
  return key.split('.').reduce((node, part) => node?.[part], messages);
}

describe('manager navigation map', () => {
  test('finds the manager routes it checks against', () => {
    expect(MANAGER_ROUTES).toHaveLength(22);
  });

  test.each(MANAGER_NAV_ITEMS.map((item) => [item.id, item]))(
    '%s opens a route that exists and needs the same capability',
    (_, item) => {
      const routePath = item.path ? `manager/${item.path}` : 'manager';
      const route = MANAGER_ROUTES.find(
        (entry) => entry.routePath === routePath,
      );
      expect(route).toBeDefined();
      expect(route.capability).toBe(item.capability);
    },
  );

  test('every workspace route belongs to a section, so the menu shows where one is', () => {
    MANAGER_ROUTES.forEach(({ routePath }) => {
      const concrete = `/en/${routePath.replace(/:[^/]+/g, '1')}`;
      expect(findActiveNavItemId(SECTIONS, concrete), routePath).toBeDefined();
    });
  });

  test.each(OWNER_ONLY)("%s, the owner's own, has no route here", (section) => {
    expect(
      MANAGER_ROUTES.filter(({ routePath }) =>
        routePath.startsWith(`manager/${section}`),
      ),
    ).toEqual([]);
  });

  test('ids and paths are unique, and every group is a known one', () => {
    const unique = (key) =>
      new Set(MANAGER_NAV_ITEMS.map((item) => item[key])).size;
    expect(unique('id')).toBe(MANAGER_NAV_ITEMS.length);
    expect(unique('path')).toBe(MANAGER_NAV_ITEMS.length);
    MANAGER_NAV_ITEMS.filter(({ path: route }) => route !== '').forEach(
      ({ groupId }) => expect(MANAGER_NAV_GROUP_ORDER).toContain(groupId),
    );
  });

  test('an assigned manager may open every section', () => {
    expect(
      MANAGER_NAV_ITEMS.filter(
        (item) => !canOpenManagerSection(item, COMPANY_ROLES.MANAGER),
      ),
    ).toEqual([]);
  });

  test('without a company only what is not about one is left', () => {
    expect(
      MANAGER_NAV_ITEMS.filter((item) =>
        canOpenManagerSection(item, undefined),
      ).map(({ id }) => id),
    ).toEqual([
      'dashboard',
      'companies',
      'bookings-by-company',
      'messages',
      'notifications',
    ]);
  });

  test.each(['hy', 'en', 'ru'])('is fully named in %s', (locale) => {
    MANAGER_NAV_ITEMS.forEach(({ labelKey }) =>
      expect(translation(locale, labelKey), labelKey).toBeTruthy(),
    );
    MANAGER_NAV_GROUP_ORDER.forEach((id) =>
      expect(translation(locale, `manager.nav.groups.${id}`)).toBeTruthy(),
    );
  });
});

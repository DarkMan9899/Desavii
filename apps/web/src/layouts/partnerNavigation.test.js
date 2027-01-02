import fs from 'node:fs';
import path from 'node:path';
import { describe, test, expect } from 'vitest';
import {
  PARTNER_NAV_GROUP_ORDER,
  PARTNER_NAV_ITEMS,
  partnerSectionHref,
} from './partnerNavigation.js';
import findActiveNavItemId from '../utils/navigationMatch.js';
import workspaceRouteTable from '../../tests/workspaceRouteTable.js';

const WEB_ROOT = path.resolve(__dirname, '../..');
// Before a person belongs to a company these open without the workspace.
const OUTSIDE_THE_WORKSPACE = [
  'partner/register',
  'partner/apply',
  'partner/invitations/:token',
];
const PARTNER_ROUTES = workspaceRouteTable('partner').filter(
  ({ routePath }) => !OUTSIDE_THE_WORKSPACE.includes(routePath),
);
const SECTIONS = PARTNER_NAV_ITEMS.map((item) => ({
  ...item,
  href: partnerSectionHref('en', item),
  exact: item.path === '',
}));

function translation(locale, key) {
  const messages = JSON.parse(
    fs.readFileSync(
      path.join(WEB_ROOT, `public/locales/${locale}/common.json`),
      'utf8',
    ),
  );
  return key.split('.').reduce((node, part) => node?.[part], messages);
}

describe('partner navigation map', () => {
  test('finds the partner routes it checks against', () => {
    expect(PARTNER_ROUTES.length).toBeGreaterThan(18);
  });

  test.each(PARTNER_NAV_ITEMS.map((item) => [item.id, item]))(
    '%s opens a route that exists and needs the same capability',
    (_, item) => {
      const routePath = item.path ? `partner/${item.path}` : 'partner';
      const route = PARTNER_ROUTES.find(
        (entry) => entry.routePath === routePath,
      );
      expect(route).toBeDefined();
      expect(route.capability).toBe(item.capability);
    },
  );

  test('every workspace route belongs to a section, so the menu shows where one is', () => {
    PARTNER_ROUTES.forEach(({ routePath }) => {
      const concrete = `/en/${routePath.replace(/:[^/]+/g, '1')}`;
      expect(findActiveNavItemId(SECTIONS, concrete), routePath).toBeDefined();
    });
  });

  test('ids and paths are unique, and every group is a known one', () => {
    const unique = (key) =>
      new Set(PARTNER_NAV_ITEMS.map((item) => item[key])).size;
    expect(unique('id')).toBe(PARTNER_NAV_ITEMS.length);
    expect(unique('path')).toBe(PARTNER_NAV_ITEMS.length);
    PARTNER_NAV_ITEMS.filter(({ path: route }) => route !== '').forEach(
      ({ groupId }) => expect(PARTNER_NAV_GROUP_ORDER).toContain(groupId),
    );
  });

  test.each(['hy', 'en', 'ru'])('is fully named in %s', (locale) => {
    PARTNER_NAV_ITEMS.forEach(({ labelKey }) =>
      expect(translation(locale, labelKey), labelKey).toBeTruthy(),
    );
    PARTNER_NAV_GROUP_ORDER.forEach((id) =>
      expect(translation(locale, `partner.nav.groups.${id}`)).toBeTruthy(),
    );
  });
});

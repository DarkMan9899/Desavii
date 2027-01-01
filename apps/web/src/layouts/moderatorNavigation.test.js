import fs from 'node:fs';
import path from 'node:path';
import { describe, test, expect } from 'vitest';
import {
  MODERATOR_NAV_GROUP_ORDER,
  MODERATOR_NAV_ITEMS,
  canOpenModeratorSection,
  moderatorSectionHref,
} from './moderatorNavigation.js';
import findActiveNavItemId from '../utils/navigationMatch.js';
import workspaceRouteTable from '../../tests/workspaceRouteTable.js';

const LOCALES = path.resolve(__dirname, '../../public/locales');
const ROUTES = workspaceRouteTable('moderator').map((route) => route.routePath);
const SECTIONS = MODERATOR_NAV_ITEMS.map((item) => ({
  ...item,
  href: moderatorSectionHref('en', item),
  exact: item.path === '',
}));
// The role's fixed permissions (D24 and migration 0063).
const MODERATOR_PERMISSIONS = [
  'partner.verify',
  'partner.moderate',
  'listing.moderate',
  'review.moderate',
  'media.moderate',
  'promotion.approve',
  'messaging.moderate',
];
const openedBy = (permissions) =>
  MODERATOR_NAV_ITEMS.filter((item) =>
    canOpenModeratorSection(item, permissions),
  ).map((item) => item.id);

describe('moderator navigation map', () => {
  test('finds the moderator routes it checks against', () => {
    expect(ROUTES).toHaveLength(12);
  });

  test.each(MODERATOR_NAV_ITEMS.map((item) => [item.id, item]))(
    '%s opens a route that exists',
    (_, item) => {
      expect(ROUTES).toContain(
        item.path ? `moderator/${item.path}` : 'moderator',
      );
    },
  );

  test('every workspace route belongs to a section, so the menu shows where one is', () => {
    ROUTES.forEach((routePath) => {
      const concrete = `/en/${routePath.replace(/:[^/]+/g, '1')}`;
      expect(findActiveNavItemId(SECTIONS, concrete), routePath).toBeDefined();
    });
  });

  test('the fixed Moderator role opens every section', () => {
    expect(openedBy(MODERATOR_PERMISSIONS)).toEqual(
      MODERATOR_NAV_ITEMS.map((item) => item.id),
    );
  });

  test.each([
    [[], []],
    [['listing.moderate'], ['listings', 'history']],
    [['partner.verify'], ['companies', 'history']],
    [['partner.moderate'], ['companies', 'history']],
    [['review.moderate'], ['reviews', 'reports', 'history']],
    [['user.view', 'config.manage', 'payment.refund'], []],
  ])('%j opens the personal sections and %j', (permissions, sections) => {
    expect(openedBy(permissions)).toEqual([
      'dashboard',
      ...sections,
      'notifications',
      'account',
    ]);
  });

  test.each(['hy', 'en', 'ru'])('is named completely in %s', (locale) => {
    const messages = JSON.parse(
      fs.readFileSync(path.join(LOCALES, `${locale}/common.json`), 'utf8'),
    );
    const text = (key) =>
      key.split('.').reduce((node, part) => node?.[part], messages);
    MODERATOR_NAV_ITEMS.forEach(({ labelKey }) =>
      expect(text(labelKey), labelKey).toEqual(expect.any(String)),
    );
    MODERATOR_NAV_GROUP_ORDER.forEach((group) =>
      expect(text(`moderator.nav.groups.${group}`), group).toEqual(
        expect.any(String),
      ),
    );
  });
});

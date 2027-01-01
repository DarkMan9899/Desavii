import fs from 'node:fs';
import path from 'node:path';
import { describe, test, expect } from 'vitest';
import {
  EMPLOYEE_NAV_GROUP_ORDER,
  EMPLOYEE_NAV_ITEMS,
  canOpenEmployeeSection,
  employeeSectionHref,
} from './employeeNavigation.js';
import findActiveNavItemId from '../utils/navigationMatch.js';
import workspaceRouteTable from '../../tests/workspaceRouteTable.js';

const LOCALES = path.resolve(__dirname, '../../public/locales');
const EMPLOYEE_ROUTES = workspaceRouteTable('employee');
const SECTIONS = EMPLOYEE_NAV_ITEMS.map((item) => ({
  ...item,
  href: employeeSectionHref('en', item),
  exact: item.path === '',
}));
// What an employee has no right to (D24): managing listings, prices,
// analytics, staff, connections, finances.
const NOT_THEIRS = [
  'listings/new',
  'listings/:id/',
  'analytics',
  'promotions',
  'reviews',
  'profile',
  'staff',
  'connections',
  'ai/usage',
];

function translation(locale, key) {
  const messages = JSON.parse(
    fs.readFileSync(path.join(LOCALES, `${locale}/common.json`), 'utf8'),
  );
  return key.split('.').reduce((node, part) => node?.[part], messages);
}

describe('employee navigation map', () => {
  test('finds the employee routes it checks against', () => {
    expect(EMPLOYEE_ROUTES).toHaveLength(12);
  });

  test.each(EMPLOYEE_NAV_ITEMS.map((item) => [item.id, item]))(
    '%s opens a route that exists and needs the same capability',
    (_, item) => {
      const routePath = item.path ? `employee/${item.path}` : 'employee';
      const route = EMPLOYEE_ROUTES.find(
        (entry) => entry.routePath === routePath,
      );
      expect(route).toBeDefined();
      expect(route.capability).toBe(item.capability);
    },
  );

  test('every workspace route belongs to a section, so the menu shows where one is', () => {
    EMPLOYEE_ROUTES.forEach(({ routePath }) => {
      const concrete = `/en/${routePath.replace(/:[^/]+/g, '1')}`;
      expect(findActiveNavItemId(SECTIONS, concrete), routePath).toBeDefined();
    });
  });

  test.each(NOT_THEIRS)('%s has no route here', (section) => {
    expect(
      EMPLOYEE_ROUTES.filter(({ routePath }) =>
        routePath.startsWith(`employee/${section}`),
      ),
    ).toEqual([]);
  });

  test('ids and paths are unique, and every group is a known one', () => {
    const unique = (key) =>
      new Set(EMPLOYEE_NAV_ITEMS.map((item) => item[key])).size;
    expect(unique('id')).toBe(EMPLOYEE_NAV_ITEMS.length);
    expect(unique('path')).toBe(EMPLOYEE_NAV_ITEMS.length);
    EMPLOYEE_NAV_ITEMS.filter(({ path: route }) => route !== '').forEach(
      ({ groupId }) => expect(EMPLOYEE_NAV_GROUP_ORDER).toContain(groupId),
    );
  });

  test.each(['BOOKING_MANAGER', 'EDITOR', 'ANALYTICS_VIEWER'])(
    'a member stored as %s, an Employee, may open every section',
    (code) => {
      expect(
        EMPLOYEE_NAV_ITEMS.filter(
          (item) => !canOpenEmployeeSection(item, code),
        ),
      ).toEqual([]);
    },
  );

  test('a role this version does not know opens only what needs no right', () => {
    expect(
      EMPLOYEE_NAV_ITEMS.filter((item) =>
        canOpenEmployeeSection(item, 'A_ROLE_OF_TOMORROW'),
      ).map(({ id }) => id),
    ).toEqual(['dashboard', 'messages', 'notifications', 'company', 'account']);
  });

  test.each(['hy', 'en', 'ru'])('is fully named in %s', (locale) => {
    EMPLOYEE_NAV_ITEMS.forEach(({ labelKey }) =>
      expect(translation(locale, labelKey), labelKey).toBeTruthy(),
    );
    EMPLOYEE_NAV_GROUP_ORDER.forEach((id) =>
      expect(translation(locale, `employee.nav.groups.${id}`)).toBeTruthy(),
    );
  });
});

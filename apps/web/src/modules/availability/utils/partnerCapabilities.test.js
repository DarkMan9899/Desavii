import { describe, test, expect } from 'vitest';
import {
  COMPANY_ROLES,
  PARTNER_CAPABILITIES,
  companyRoleForMembership,
  companyRoleHasCapability,
  roleHasCapability,
} from './partnerCapabilities.js';
// Phase 1.4 (D03/D24). These tables are kept identical to
// `apps/api/tests/unit/core/domain/partnerCapabilities.test.js`, which locks
// the API matrix the same way — so neither side can change without the
// other failing (the same convention as `bookableUnitModel.test.js`).
const EXPECTED_CAPABILITY_CODES = [
  'VIEW_LISTINGS',
  'MANAGE_LISTINGS',
  'ARCHIVE_LISTINGS',
  'MANAGE_PRICING',
  'MANAGE_MENUS',
  'VIEW_AVAILABILITY',
  'MANAGE_AVAILABILITY',
  'MANAGE_EXTERNAL_RESERVATIONS',
  'MANAGE_MANUAL_BLOCKS',
  'VIEW_SYNC_LOGS',
  'MANAGE_CONNECTIONS',
  'VIEW_BOOKINGS',
  'MANAGE_BOOKINGS',
  'RESPOND_TO_REVIEWS',
  'VIEW_ANALYTICS',
  'VIEW_FINANCES',
  'MANAGE_COMPANY_PROFILE',
  'MANAGE_STAFF',
];
const EXPECTED_EMPLOYEE_GRANTS = [
  'VIEW_LISTINGS',
  'VIEW_AVAILABILITY',
  'MANAGE_AVAILABILITY',
  'MANAGE_EXTERNAL_RESERVATIONS',
  'MANAGE_MANUAL_BLOCKS',
  'VIEW_SYNC_LOGS',
  'VIEW_BOOKINGS',
  'MANAGE_BOOKINGS',
];
const EXPECTED_MANAGER_GRANTS = [
  ...EXPECTED_EMPLOYEE_GRANTS,
  'MANAGE_LISTINGS',
  'MANAGE_PRICING',
  'MANAGE_MENUS',
  'RESPOND_TO_REVIEWS',
  'VIEW_ANALYTICS',
];
const EXPECTED_GRANTS = {
  OWNER: EXPECTED_CAPABILITY_CODES,
  MANAGER: EXPECTED_MANAGER_GRANTS,
  EMPLOYEE: EXPECTED_EMPLOYEE_GRANTS,
};
const EXPECTED_MEMBERSHIP_ROLES = [
  ['OWNER', 'OWNER'],
  ['MANAGER', 'MANAGER'],
  ['BOOKING_MANAGER', 'EMPLOYEE'],
  ['EDITOR', 'EMPLOYEE'],
  ['ANALYTICS_VIEWER', 'EMPLOYEE'],
  ['NOT_A_REAL_ROLE', null],
  ['SUPER_ADMIN', null],
  [null, null],
  [undefined, null],
];

describe('partnerCapabilities web mirror — the D24 matrix', () => {
  test('declares exactly the D24 company roles and capability codes', () => {
    expect(COMPANY_ROLES).toEqual({
      OWNER: 'OWNER',
      MANAGER: 'MANAGER',
      EMPLOYEE: 'EMPLOYEE',
    });
    expect(Object.values(PARTNER_CAPABILITIES).sort()).toEqual(
      [...EXPECTED_CAPABILITY_CODES].sort(),
    );
  });

  test.each(Object.keys(EXPECTED_GRANTS))(
    '%s holds exactly its D24 capabilities',
    (role) => {
      EXPECTED_CAPABILITY_CODES.forEach((capability) => {
        expect(companyRoleHasCapability(role, capability)).toBe(
          EXPECTED_GRANTS[role].includes(capability),
        );
      });
    },
  );

  test.each(EXPECTED_MEMBERSHIP_ROLES)(
    'membership code %s → company role %s',
    (code, role) => {
      expect(companyRoleForMembership(code)).toBe(role);
      EXPECTED_CAPABILITY_CODES.forEach((capability) => {
        expect(roleHasCapability(code, capability)).toBe(
          role !== null && EXPECTED_GRANTS[role].includes(capability),
        );
      });
    },
  );
});

describe('partnerCapabilities web mirror — D24 workspace gating', () => {
  test('an Employee code (BOOKING_MANAGER/EDITOR/ANALYTICS_VIEWER) gets calendar and bookings, never listing administration or analytics', () => {
    ['BOOKING_MANAGER', 'EDITOR', 'ANALYTICS_VIEWER'].forEach((code) => {
      expect(
        roleHasCapability(code, PARTNER_CAPABILITIES.MANAGE_BOOKINGS),
      ).toBe(true);
      expect(
        roleHasCapability(code, PARTNER_CAPABILITIES.MANAGE_AVAILABILITY),
      ).toBe(true);
      expect(
        roleHasCapability(code, PARTNER_CAPABILITIES.MANAGE_LISTINGS),
      ).toBe(false);
      expect(roleHasCapability(code, PARTNER_CAPABILITIES.VIEW_ANALYTICS)).toBe(
        false,
      );
    });
  });

  test('a Manager never gets the Owner-only areas', () => {
    [
      PARTNER_CAPABILITIES.ARCHIVE_LISTINGS,
      PARTNER_CAPABILITIES.MANAGE_CONNECTIONS,
      PARTNER_CAPABILITIES.VIEW_FINANCES,
      PARTNER_CAPABILITIES.MANAGE_COMPANY_PROFILE,
      PARTNER_CAPABILITIES.MANAGE_STAFF,
    ].forEach((capability) => {
      expect(roleHasCapability('MANAGER', capability)).toBe(false);
      expect(roleHasCapability('OWNER', capability)).toBe(true);
    });
  });

  test('no membership grants nothing', () => {
    expect(roleHasCapability(null, PARTNER_CAPABILITIES.VIEW_BOOKINGS)).toBe(
      false,
    );
    expect(
      roleHasCapability(undefined, PARTNER_CAPABILITIES.VIEW_BOOKINGS),
    ).toBe(false);
  });
});

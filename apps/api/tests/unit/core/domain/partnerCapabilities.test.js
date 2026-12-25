/**
 * D03/D24 fixed company-role matrix (Phase 1.4). Pure functions, no
 * mocking needed. Every role × capability cell is asserted, so any change
 * to the matrix — a grant added or removed — fails here. The capability
 * codes and grant tables are kept identical to the web mirror's test
 * (`apps/web/src/modules/availability/utils/partnerCapabilities.test.js`),
 * so neither side can change without the other failing.
 */

import { describe, test, expect } from '@jest/globals';
import {
  COMPANY_ROLES,
  PARTNER_CAPABILITIES,
  companyRoleForMembership,
  companyRoleHasCapability,
  highestCompanyRole,
  roleHasCapability,
} from '../../../../src/core/domain/partnerCapabilities.js';

const C = PARTNER_CAPABILITIES;

const EMPLOYEE_GRANTS = [
  C.VIEW_LISTINGS,
  C.VIEW_AVAILABILITY,
  C.MANAGE_AVAILABILITY,
  C.MANAGE_EXTERNAL_RESERVATIONS,
  C.MANAGE_MANUAL_BLOCKS,
  C.VIEW_SYNC_LOGS,
  C.VIEW_BOOKINGS,
  C.MANAGE_BOOKINGS,
];
const MANAGER_GRANTS = [
  ...EMPLOYEE_GRANTS,
  C.MANAGE_LISTINGS,
  C.MANAGE_PRICING,
  C.MANAGE_MENUS,
  C.RESPOND_TO_REVIEWS,
  C.VIEW_ANALYTICS,
];
const OWNER_ONLY = [
  C.ARCHIVE_LISTINGS,
  C.MANAGE_CONNECTIONS,
  C.VIEW_FINANCES,
  C.MANAGE_COMPANY_PROFILE,
  C.MANAGE_STAFF,
];

const EXPECTED = {
  [COMPANY_ROLES.OWNER]: Object.values(C),
  [COMPANY_ROLES.MANAGER]: MANAGER_GRANTS,
  [COMPANY_ROLES.EMPLOYEE]: EMPLOYEE_GRANTS,
};

describe('D24 company capability matrix', () => {
  test('declares exactly these capability codes (identical to the web test)', () => {
    expect(Object.values(C).sort()).toEqual(
      [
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
      ].sort(),
    );
  });

  test.each(Object.keys(EXPECTED))(
    '%s holds exactly its D24 capabilities',
    (role) => {
      Object.values(C).forEach((capability) => {
        expect(companyRoleHasCapability(role, capability)).toBe(
          EXPECTED[role].includes(capability),
        );
      });
    },
  );

  test('Owner-only capabilities are never granted to a Manager or Employee', () => {
    OWNER_ONLY.forEach((capability) => {
      expect(companyRoleHasCapability(COMPANY_ROLES.OWNER, capability)).toBe(
        true,
      );
      expect(companyRoleHasCapability(COMPANY_ROLES.MANAGER, capability)).toBe(
        false,
      );
      expect(companyRoleHasCapability(COMPANY_ROLES.EMPLOYEE, capability)).toBe(
        false,
      );
    });
  });

  test('roles are strictly nested: Employee ⊂ Manager ⊂ Owner', () => {
    Object.values(C).forEach((capability) => {
      if (companyRoleHasCapability(COMPANY_ROLES.EMPLOYEE, capability)) {
        expect(
          companyRoleHasCapability(COMPANY_ROLES.MANAGER, capability),
        ).toBe(true);
      }
      if (companyRoleHasCapability(COMPANY_ROLES.MANAGER, capability)) {
        expect(companyRoleHasCapability(COMPANY_ROLES.OWNER, capability)).toBe(
          true,
        );
      }
    });
  });

  test('an unknown or missing role grants nothing', () => {
    Object.values(C).forEach((capability) => {
      expect(companyRoleHasCapability(null, capability)).toBe(false);
      expect(companyRoleHasCapability(undefined, capability)).toBe(false);
      expect(companyRoleHasCapability('ADMIN', capability)).toBe(false);
    });
  });
});

describe('membership code → company role (owner decision, mapped in code)', () => {
  test.each([
    ['OWNER', COMPANY_ROLES.OWNER],
    ['MANAGER', COMPANY_ROLES.MANAGER],
    ['BOOKING_MANAGER', COMPANY_ROLES.EMPLOYEE],
    ['EDITOR', COMPANY_ROLES.EMPLOYEE],
    ['ANALYTICS_VIEWER', COMPANY_ROLES.EMPLOYEE],
  ])('%s → %s', (code, role) => {
    expect(companyRoleForMembership(code)).toBe(role);
  });

  test('unknown, missing and global role codes map to no company role', () => {
    expect(companyRoleForMembership(null)).toBeNull();
    expect(companyRoleForMembership(undefined)).toBeNull();
    expect(companyRoleForMembership('SUPER_ADMIN')).toBeNull();
    expect(companyRoleForMembership('NOT_A_REAL_ROLE')).toBeNull();
  });

  test('roleHasCapability applies the mapping: ANALYTICS_VIEWER no longer sees analytics, EDITOR now manages bookings', () => {
    expect(roleHasCapability('ANALYTICS_VIEWER', C.VIEW_ANALYTICS)).toBe(false);
    expect(roleHasCapability('EDITOR', C.MANAGE_BOOKINGS)).toBe(true);
    expect(roleHasCapability('BOOKING_MANAGER', C.MANAGE_LISTINGS)).toBe(false);
    expect(roleHasCapability('MANAGER', C.MANAGE_STAFF)).toBe(false);
    expect(roleHasCapability('MANAGER', C.MANAGE_COMPANY_PROFILE)).toBe(false);
    expect(roleHasCapability('MANAGER', C.MANAGE_CONNECTIONS)).toBe(false);
    expect(roleHasCapability('OWNER', C.MANAGE_STAFF)).toBe(true);
  });
});

describe('highestCompanyRole', () => {
  test('picks the highest grant and ignores empty entries', () => {
    expect(
      highestCompanyRole([COMPANY_ROLES.EMPLOYEE, COMPANY_ROLES.MANAGER]),
    ).toBe(COMPANY_ROLES.MANAGER);
    expect(highestCompanyRole([null, COMPANY_ROLES.EMPLOYEE])).toBe(
      COMPANY_ROLES.EMPLOYEE,
    );
    expect(highestCompanyRole([COMPANY_ROLES.OWNER, null])).toBe(
      COMPANY_ROLES.OWNER,
    );
    expect(highestCompanyRole([null, undefined])).toBeNull();
    expect(highestCompanyRole([])).toBeNull();
  });
});

/**
 * Phase 1.4 — the shared company resolver. Membership and assignment
 * lookups are mocked per (userId, partnerId) so cross-company isolation
 * and multi-role combinations are asserted without a database.
 */

import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const owners = new Set();
const memberships = new Map();
const assignments = new Set();
const key = (userId, partnerId) => `${userId}:${partnerId}`;

const isManagerAssignedToPartnerMock = jest.fn(async (userId, partnerId) =>
  assignments.has(key(userId, partnerId)),
);
const partnerIdsFor = (entries, userId) =>
  [...entries]
    .map((entry) => entry.split(':').map(Number))
    .filter(([entryUserId]) => entryUserId === userId)
    .map(([, partnerId]) => partnerId);
const listAssignedPartnerIdsMock = jest.fn(async (userId) =>
  partnerIdsFor(assignments, userId),
);

jest.unstable_mockModule(
  '../../../../src/infrastructure/database/repositories/partnerEmployeeRepository.js',
  () => ({
    isPartnerOwner: async (userId, partnerId) =>
      owners.has(key(userId, partnerId)),
    getPartnerEmployeeRoleCode: async (userId, partnerId) =>
      memberships.get(key(userId, partnerId)) ?? null,
    // An owner is a membership row too (OWNER company role).
    listActivePartnerIdsForUser: async (userId) => [
      ...partnerIdsFor(owners, userId),
      ...partnerIdsFor(memberships.keys(), userId),
    ],
  }),
);
jest.unstable_mockModule(
  '../../../../src/infrastructure/database/repositories/managerAssignmentRepository.js',
  () => ({
    isManagerAssignedToPartner: isManagerAssignedToPartnerMock,
    listAssignedPartnerIds: listAssignedPartnerIdsMock,
  }),
);

const {
  resolveCompanyRole,
  hasCompanyCapability,
  hasCompanyCapabilityOrPermission,
  assertCompanyCapabilityOrPermission,
  assertPartnerCapability,
  listCompanyIds,
} =
  await import('../../../../src/modules/partners/authorization/partnerAuthorization.js');
const { PARTNER_CAPABILITIES: C } =
  await import('../../../../src/core/domain/partnerCapabilities.js');
const { AuthenticationError, AuthorizationError, NotFoundError } =
  await import('../../../../src/errors/AppError.js');

const COMPANY_A = 10;
const COMPANY_B = 20;
const principal = (userId, roles = ['CUSTOMER']) => ({ userId, roles });
const permissionResolver = (granted) => ({
  hasPermission: jest.fn(async (roles, permissionKey) =>
    granted.includes(permissionKey),
  ),
});

beforeEach(() => {
  owners.clear();
  memberships.clear();
  assignments.clear();
  isManagerAssignedToPartnerMock.mockClear();
  listAssignedPartnerIdsMock.mockClear();
});

describe('resolveCompanyRole', () => {
  test('an owner of the company is OWNER — of that company only', async () => {
    owners.add(key(1, COMPANY_A));
    expect(await resolveCompanyRole(principal(1), COMPANY_A)).toBe('OWNER');
    expect(await resolveCompanyRole(principal(1), COMPANY_B)).toBeNull();
  });

  test.each([
    ['MANAGER', 'MANAGER'],
    ['BOOKING_MANAGER', 'EMPLOYEE'],
    ['EDITOR', 'EMPLOYEE'],
    ['ANALYTICS_VIEWER', 'EMPLOYEE'],
  ])('staff code %s resolves to %s', async (code, role) => {
    memberships.set(key(2, COMPANY_A), code);
    expect(await resolveCompanyRole(principal(2), COMPANY_A)).toBe(role);
    expect(await resolveCompanyRole(principal(2), COMPANY_B)).toBeNull();
  });

  test('a platform MANAGER is MANAGER only for assigned companies', async () => {
    assignments.add(key(3, COMPANY_A));
    const manager = principal(3, ['MANAGER']);
    expect(await resolveCompanyRole(manager, COMPANY_A)).toBe('MANAGER');
    expect(await resolveCompanyRole(manager, COMPANY_B)).toBeNull();
  });

  test('an assignment row is ignored without the global MANAGER role (never trusted alone)', async () => {
    assignments.add(key(4, COMPANY_A));
    expect(await resolveCompanyRole(principal(4), COMPANY_A)).toBeNull();
    expect(isManagerAssignedToPartnerMock).not.toHaveBeenCalled();
  });

  test('the global MANAGER role without an assignment grants nothing', async () => {
    expect(
      await resolveCompanyRole(principal(5, ['MANAGER']), COMPANY_A),
    ).toBeNull();
  });

  test('Employee membership + platform assignment resolves to the higher MANAGER, never more', async () => {
    memberships.set(key(6, COMPANY_A), 'BOOKING_MANAGER');
    assignments.add(key(6, COMPANY_A));
    const user = principal(6, ['CUSTOMER', 'MANAGER']);
    expect(await resolveCompanyRole(user, COMPANY_A)).toBe('MANAGER');
    expect(await hasCompanyCapability(user, COMPANY_A, C.MANAGE_STAFF)).toBe(
      false,
    );
  });

  test('roles in one company never carry over to another', async () => {
    owners.add(key(7, COMPANY_A));
    memberships.set(key(7, COMPANY_B), 'BOOKING_MANAGER');
    expect(await resolveCompanyRole(principal(7), COMPANY_B)).toBe('EMPLOYEE');
    expect(
      await hasCompanyCapability(principal(7), COMPANY_B, C.MANAGE_LISTINGS),
    ).toBe(false);
  });

  test('a missing principal or partner id resolves to no role', async () => {
    expect(await resolveCompanyRole(null, COMPANY_A)).toBeNull();
    expect(await resolveCompanyRole(principal(8), null)).toBeNull();
    expect(await resolveCompanyRole(principal(8), undefined)).toBeNull();
  });
});

describe('hasCompanyCapabilityOrPermission / assertCompanyCapabilityOrPermission', () => {
  test('a company capability passes without consulting global permissions', async () => {
    memberships.set(key(9, COMPANY_A), 'EDITOR');
    const resolver = permissionResolver([]);
    expect(
      await hasCompanyCapabilityOrPermission({
        principal: principal(9),
        partnerId: COMPANY_A,
        capability: C.MANAGE_BOOKINGS,
        permissionKey: 'booking.confirm',
        permissionResolver: resolver,
      }),
    ).toBe(true);
    expect(resolver.hasPermission).not.toHaveBeenCalled();
  });

  test('a global permission is the admin path when the company capability is missing', async () => {
    expect(
      await hasCompanyCapabilityOrPermission({
        principal: principal(10, ['ADMIN']),
        partnerId: COMPANY_A,
        capability: C.ARCHIVE_LISTINGS,
        permissionKey: 'listing.publish',
        permissionResolver: permissionResolver(['listing.publish']),
      }),
    ).toBe(true);
  });

  test('a Manager is refused an Owner-only capability with 403', async () => {
    memberships.set(key(11, COMPANY_A), 'MANAGER');
    await expect(
      assertCompanyCapabilityOrPermission({
        principal: principal(11),
        partnerId: COMPANY_A,
        capability: C.ARCHIVE_LISTINGS,
        permissionKey: 'listing.publish',
        permissionResolver: permissionResolver([]),
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  test('no permission key means company capability only', async () => {
    expect(
      await hasCompanyCapabilityOrPermission({
        principal: principal(12, ['ADMIN']),
        partnerId: COMPANY_A,
        capability: C.VIEW_BOOKINGS,
        permissionResolver: permissionResolver(['booking.view_all']),
      }),
    ).toBe(false);
  });

  test('an anonymous caller is unauthenticated', async () => {
    await expect(
      assertCompanyCapabilityOrPermission({
        principal: null,
        partnerId: COMPANY_A,
        capability: C.VIEW_BOOKINGS,
      }),
    ).rejects.toBeInstanceOf(AuthenticationError);
  });
});

describe('assertPartnerCapability', () => {
  test('Owner passes an Owner-only capability; Manager is refused', async () => {
    owners.add(key(13, COMPANY_A));
    memberships.set(key(14, COMPANY_A), 'MANAGER');
    await expect(
      assertPartnerCapability(principal(13), COMPANY_A, C.MANAGE_STAFF),
    ).resolves.toBeUndefined();
    await expect(
      assertPartnerCapability(principal(14), COMPANY_A, C.MANAGE_STAFF),
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  test('an assigned platform Manager may respond to reviews of that company only', async () => {
    assignments.add(key(15, COMPANY_A));
    const manager = principal(15, ['MANAGER']);
    await expect(
      assertPartnerCapability(manager, COMPANY_A, C.RESPOND_TO_REVIEWS),
    ).resolves.toBeUndefined();
    await expect(
      assertPartnerCapability(manager, COMPANY_B, C.RESPOND_TO_REVIEWS),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  // TD-078: only someone who may know the company exists is told "forbidden".
  test.each([
    ['a customer', ['CUSTOMER'], NotFoundError],
    ['a platform Manager assigned elsewhere', ['MANAGER'], NotFoundError],
    ['a marketing editor', ['MARKETING'], NotFoundError],
    ['a moderator', ['MODERATOR'], AuthorizationError],
    ['support', ['SUPPORT'], AuthorizationError],
  ])('refusal for %s', async (_label, roles, expected) => {
    await expect(
      assertPartnerCapability(principal(16, roles), COMPANY_A, C.VIEW_BOOKINGS),
    ).rejects.toBeInstanceOf(expected);
  });
});

describe('listCompanyIds', () => {
  test('lists every company the user owns or is a member of, without duplicates', async () => {
    owners.add(key(1, COMPANY_A));
    memberships.set(key(1, COMPANY_A), 'OWNER');
    memberships.set(key(1, COMPANY_B), 'EMPLOYEE');
    const ids = await listCompanyIds(principal(1));
    expect(ids.sort()).toEqual([COMPANY_A, COMPANY_B]);
  });

  test('adds assigned companies only while the user still holds the MANAGER role', async () => {
    assignments.add(key(2, COMPANY_B));
    expect(await listCompanyIds(principal(2, ['CUSTOMER', 'MANAGER']))).toEqual(
      [COMPANY_B],
    );
    expect(await listCompanyIds(principal(2, ['CUSTOMER']))).toEqual([]);
    expect(listAssignedPartnerIdsMock).toHaveBeenCalledTimes(1);
  });

  test("never includes another user's companies", async () => {
    memberships.set(key(3, COMPANY_A), 'EMPLOYEE');
    expect(await listCompanyIds(principal(4))).toEqual([]);
  });

  test('an anonymous caller has no companies', async () => {
    expect(await listCompanyIds(null)).toEqual([]);
  });
});

/**
 * Phase 1.7 — who may start a conversation with whom (owner decision
 * "Relationship list"). Company roles are mocked per (userId, partnerId)
 * through the central resolver's repositories, the same way
 * `partnerAuthorization.test.js` does, so every allowed relationship and
 * every refusal is asserted without a database.
 */

import { jest, describe, test, expect, beforeEach } from '@jest/globals';

const memberships = new Map();
const assignments = new Set();
const key = (userId, partnerId) => `${userId}:${partnerId}`;
const partnerIdsFor = (entries, userId) =>
  [...entries]
    .map((entry) => entry.split(':').map(Number))
    .filter(([entryUserId]) => entryUserId === userId)
    .map(([, partnerId]) => partnerId);

jest.unstable_mockModule(
  '../../../../src/infrastructure/database/repositories/partnerEmployeeRepository.js',
  () => ({
    isPartnerOwner: async (userId, partnerId) =>
      memberships.get(key(userId, partnerId)) === 'OWNER',
    getPartnerEmployeeRoleCode: async (userId, partnerId) =>
      memberships.get(key(userId, partnerId)) ?? null,
    listActivePartnerIdsForUser: async (userId) =>
      partnerIdsFor(memberships.keys(), userId),
  }),
);
jest.unstable_mockModule(
  '../../../../src/infrastructure/database/repositories/managerAssignmentRepository.js',
  () => ({
    isManagerAssignedToPartner: async (userId, partnerId) =>
      assignments.has(key(userId, partnerId)),
    listAssignedPartnerIds: async (userId) =>
      partnerIdsFor(assignments, userId),
  }),
);

const { ConversationAccessPolicy } =
  await import('../../../../src/modules/messaging/services/conversationAccessPolicy.js');
const { AuthenticationError, AuthorizationError, NotFoundError } =
  await import('../../../../src/errors/AppError.js');

const COMPANY_A = 10;
const COMPANY_B = 20;
const BOOKING_ID = 500;
const LISTING_ID = 700;

const CUSTOMER = 1;
const OTHER_CUSTOMER = 2;
const OWNER_A = 3;
const EMPLOYEE_A = 4;
const OWNER_B = 5;
const PLATFORM_MANAGER = 6;
const SUPPORT = 7;

const globalRoles = new Map([
  [CUSTOMER, ['CUSTOMER']],
  [OTHER_CUSTOMER, ['CUSTOMER']],
  [OWNER_A, ['CUSTOMER', 'VENDOR']],
  [EMPLOYEE_A, ['CUSTOMER']],
  [OWNER_B, ['CUSTOMER', 'VENDOR']],
  [PLATFORM_MANAGER, ['CUSTOMER', 'MANAGER']],
  [SUPPORT, ['SUPPORT']],
]);
const principal = (userId) => ({ userId, roles: globalRoles.get(userId) });

function buildPolicy() {
  const bookingService = {
    getBooking: jest.fn(async (caller, id) => {
      const booking = {
        id: BOOKING_ID,
        customerUserId: CUSTOMER,
        partnerId: COMPANY_A,
      };
      const isCustomer = caller.userId === booking.customerUserId;
      const isStaff = memberships.has(key(caller.userId, booking.partnerId));
      const isSupport = caller.roles.includes('SUPPORT');
      if (id !== BOOKING_ID || !(isCustomer || isStaff || isSupport)) {
        throw new NotFoundError('Booking not found.');
      }
      return booking;
    }),
  };
  const listingService = {
    getListing: jest.fn(async (caller, id) => {
      if (id !== LISTING_ID) throw new NotFoundError('Listing not found.');
      return { id: LISTING_ID, partnerId: COMPANY_A };
    }),
  };
  const partnerService = {
    getOwnerUserId: jest.fn(async (partnerId) =>
      partnerId === COMPANY_A ? OWNER_A : OWNER_B,
    ),
  };
  const userService = {
    getRoleCodes: jest.fn(async (userId) => globalRoles.get(userId) ?? []),
  };
  const permissionResolver = {
    hasPermission: jest.fn(
      async (roles, permissionKey) =>
        roles.includes('SUPPORT') && permissionKey === 'messaging.view_all',
    ),
  };
  const conversationRepository = {
    listLostConversationIds: jest.fn().mockResolvedValue([]),
  };
  const policy = new ConversationAccessPolicy({
    bookingService,
    listingService,
    partnerService,
    userService,
    permissionResolver,
    conversationRepository,
  });
  return {
    policy,
    bookingService,
    listingService,
    partnerService,
    conversationRepository,
  };
}

beforeEach(() => {
  memberships.clear();
  assignments.clear();
  memberships.set(key(OWNER_A, COMPANY_A), 'OWNER');
  // A legacy membership code — an Employee under D24.
  memberships.set(key(EMPLOYEE_A, COMPANY_A), 'EDITOR');
  memberships.set(key(OWNER_B, COMPANY_B), 'OWNER');
  assignments.add(key(PLATFORM_MANAGER, COMPANY_A));
});

// Which stored conversations count as lost is SQL, proven against a real
// database in `attachmentAccess.test.js`; here, what the policy asks for.
describe('ConversationAccessPolicy.listLostConversationIds', () => {
  const CONVERSATION_ID = 900;

  test('judges staff on the companies they belong to right now', async () => {
    const { policy, conversationRepository } = buildPolicy();
    await policy.listLostConversationIds(principal(EMPLOYEE_A));
    expect(
      conversationRepository.listLostConversationIds,
    ).toHaveBeenLastCalledWith({
      userId: EMPLOYEE_A,
      activeCompanyIds: [COMPANY_A],
      conversationId: null,
    });

    memberships.delete(key(EMPLOYEE_A, COMPANY_A));
    await policy.listLostConversationIds(
      principal(EMPLOYEE_A),
      CONVERSATION_ID,
    );
    expect(
      conversationRepository.listLostConversationIds,
    ).toHaveBeenLastCalledWith({
      userId: EMPLOYEE_A,
      activeCompanyIds: [],
      conversationId: CONVERSATION_ID,
    });
  });

  test('an assignment counts only together with the platform Manager role', async () => {
    const { policy, conversationRepository } = buildPolicy();
    await policy.listLostConversationIds(principal(PLATFORM_MANAGER));
    await policy.listLostConversationIds({
      userId: PLATFORM_MANAGER,
      roles: ['CUSTOMER'],
    });
    expect(
      conversationRepository.listLostConversationIds.mock.calls.map(
        ([args]) => args.activeCompanyIds,
      ),
    ).toEqual([[COMPANY_A], []]);
  });

  test('platform support loses nothing', async () => {
    const { policy, conversationRepository } = buildPolicy();
    await expect(
      policy.listLostConversationIds(principal(SUPPORT)),
    ).resolves.toEqual([]);
    expect(
      conversationRepository.listLostConversationIds,
    ).not.toHaveBeenCalled();
  });

  test('listPlatformSupport names exactly the participants who are support now', async () => {
    const { policy } = buildPolicy();
    await expect(
      policy.listPlatformSupport([CUSTOMER, SUPPORT, OWNER_A]),
    ).resolves.toEqual([SUPPORT]);
  });

  test('filterCurrentParticipants drops exactly those who lost the conversation', async () => {
    const { policy, conversationRepository } = buildPolicy();
    conversationRepository.listLostConversationIds.mockImplementation(
      async ({ userId, conversationId }) =>
        userId === EMPLOYEE_A ? [conversationId] : [],
    );
    await expect(
      policy.filterCurrentParticipants(CONVERSATION_ID, [
        CUSTOMER,
        OWNER_A,
        EMPLOYEE_A,
      ]),
    ).resolves.toEqual([CUSTOMER, OWNER_A]);
  });
});

describe('ConversationAccessPolicy.resolveParticipants', () => {
  test('rejects an anonymous request', async () => {
    const { policy } = buildPolicy();
    await expect(
      policy.resolveParticipants(null, { participantUserIds: [OWNER_A] }),
    ).rejects.toBeInstanceOf(AuthenticationError);
  });

  describe('booking context', () => {
    const booking = (participantUserIds) => ({
      participantUserIds,
      contextType: 'booking',
      contextId: BOOKING_ID,
    });

    test('the booking customer may message the company staff', async () => {
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(
          principal(CUSTOMER),
          booking([OWNER_A, EMPLOYEE_A]),
        ),
      ).resolves.toEqual([OWNER_A, EMPLOYEE_A]);
    });

    test('company staff, including an assigned platform Manager, may message the booking customer', async () => {
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(principal(EMPLOYEE_A), booking([CUSTOMER])),
      ).resolves.toEqual([CUSTOMER]);
      await expect(
        policy.resolveParticipants(
          principal(OWNER_A),
          booking([PLATFORM_MANAGER]),
        ),
      ).resolves.toEqual([PLATFORM_MANAGER]);
    });

    test('a participant outside the booking is refused', async () => {
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(
          principal(CUSTOMER),
          booking([OWNER_A, OTHER_CUSTOMER]),
        ),
      ).rejects.toBeInstanceOf(AuthorizationError);
      await expect(
        policy.resolveParticipants(principal(OWNER_A), booking([OWNER_B])),
      ).rejects.toBeInstanceOf(AuthorizationError);
    });

    test('a Manager no longer assigned to the company is refused', async () => {
      assignments.clear();
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(
          principal(CUSTOMER),
          booking([PLATFORM_MANAGER]),
        ),
      ).rejects.toBeInstanceOf(AuthorizationError);
    });

    test("another customer's booking stays not found", async () => {
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(
          principal(OTHER_CUSTOMER),
          booking([OWNER_A]),
        ),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        policy.resolveParticipants(principal(OWNER_B), booking([CUSTOMER])),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('listing context', () => {
    const listing = (participantUserIds) => ({
      participantUserIds,
      contextType: 'listing',
      contextId: LISTING_ID,
    });

    test('with no recipient named, the server chooses the company owner', async () => {
      const { policy, partnerService } = buildPolicy();
      await expect(
        policy.resolveParticipants(principal(CUSTOMER), listing([])),
      ).resolves.toEqual([OWNER_A]);
      expect(partnerService.getOwnerUserId).toHaveBeenCalledWith(COMPANY_A);
    });

    test("is checked against the public listing view, never the caller's own access", async () => {
      const { policy, listingService } = buildPolicy();
      await policy.resolveParticipants(principal(OWNER_A), listing([]));
      expect(listingService.getListing).toHaveBeenCalledWith(null, LISTING_ID);
    });

    test("a named recipient must be that company's staff", async () => {
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(principal(CUSTOMER), listing([EMPLOYEE_A])),
      ).resolves.toEqual([EMPLOYEE_A]);
      await expect(
        policy.resolveParticipants(
          principal(CUSTOMER),
          listing([OTHER_CUSTOMER]),
        ),
      ).rejects.toBeInstanceOf(AuthorizationError);
    });

    test('an unpublished or missing listing stays not found', async () => {
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(principal(CUSTOMER), {
          participantUserIds: [],
          contextType: 'listing',
          contextId: LISTING_ID + 1,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('no context', () => {
    test('staff of the same company may message each other', async () => {
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(principal(OWNER_A), {
          participantUserIds: [EMPLOYEE_A, PLATFORM_MANAGER],
        }),
      ).resolves.toEqual([EMPLOYEE_A, PLATFORM_MANAGER]);
    });

    test('users who share no company are refused', async () => {
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(principal(CUSTOMER), {
          participantUserIds: [OTHER_CUSTOMER],
        }),
      ).rejects.toBeInstanceOf(AuthorizationError);
      await expect(
        policy.resolveParticipants(principal(CUSTOMER), {
          participantUserIds: [OWNER_A],
        }),
      ).rejects.toBeInstanceOf(AuthorizationError);
      await expect(
        policy.resolveParticipants(principal(OWNER_A), {
          participantUserIds: [OWNER_B],
        }),
      ).rejects.toBeInstanceOf(AuthorizationError);
    });

    test('one unrelated participant refuses the whole request', async () => {
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(principal(OWNER_A), {
          participantUserIds: [EMPLOYEE_A, OTHER_CUSTOMER],
        }),
      ).rejects.toBeInstanceOf(AuthorizationError);
    });

    test('platform support (messaging.view_all) may message any user', async () => {
      const { policy } = buildPolicy();
      await expect(
        policy.resolveParticipants(principal(SUPPORT), {
          participantUserIds: [CUSTOMER, OWNER_B],
        }),
      ).resolves.toEqual([CUSTOMER, OWNER_B]);
    });
  });

  test('the requester and duplicates are dropped from the participant list', async () => {
    const { policy } = buildPolicy();
    await expect(
      policy.resolveParticipants(principal(OWNER_A), {
        participantUserIds: [OWNER_A, EMPLOYEE_A, EMPLOYEE_A],
      }),
    ).resolves.toEqual([EMPLOYEE_A]);
  });
});

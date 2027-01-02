import { describe, test, expect, jest } from '@jest/globals';
import { ConversationService } from '../../../../src/modules/messaging/services/conversationService.js';
import {
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ValidationError,
} from '../../../../src/errors/AppError.js';

const PARTICIPANT = { userId: 1, roles: ['CUSTOMER'] };
const OUTSIDER = { userId: 99, roles: ['CUSTOMER'] };
const SUPPORT_VIEW_ALL = { userId: 50, roles: ['SUPPORT'] };

function buildService(overrides = {}) {
  const conversationRepository = {
    isParticipant: jest.fn((conversationId, userId) => userId === 1),
    findById: jest.fn().mockResolvedValue({ id: 1, createdBy: 1 }),
    findByIdForUser: jest.fn().mockResolvedValue({
      id: 1,
      createdBy: 1,
      isArchivedForParticipant: false,
    }),
    markRead: jest.fn().mockResolvedValue(undefined),
    countUnreadConversations: jest.fn().mockResolvedValue(0),
    setArchivedForParticipant: jest.fn().mockResolvedValue(undefined),
    listParticipantUserIds: jest.fn().mockResolvedValue([1, 2]),
    listConversationIdsForUser: jest.fn().mockResolvedValue([1, 2]),
    listForUser: jest.fn().mockResolvedValue({ rows: [], meta: {} }),
    listParticipantProfiles: jest.fn().mockResolvedValue([]),
    listContextDetails: jest.fn().mockResolvedValue([]),
    ...overrides.conversationRepository,
  };
  const permissionResolver = {
    hasPermission: jest
      .fn()
      .mockImplementation((roles, key) =>
        Promise.resolve(
          roles.includes('SUPPORT') && key === 'messaging.view_all',
        ),
      ),
    ...overrides.permissionResolver,
  };
  const eventBus = { publish: jest.fn().mockResolvedValue(undefined) };
  const auditLogger = { record: jest.fn().mockResolvedValue(undefined) };
  // Phase 1.7: the relationship rules themselves are unit-tested in
  // `conversationAccessPolicy.test.js`; here the policy allows the
  // requested participants (minus the requester) unless overridden.
  const accessPolicy = {
    resolveParticipants: jest.fn((principal, { participantUserIds }) =>
      Promise.resolve(
        participantUserIds.filter((userId) => userId !== principal.userId),
      ),
    ),
    listLostConversationIds: jest.fn().mockResolvedValue([]),
    listPlatformSupport: jest.fn().mockResolvedValue([]),
    filterCurrentParticipants: jest.fn((conversationId, userIds) =>
      Promise.resolve(userIds),
    ),
    ...overrides.accessPolicy,
  };
  const service = new ConversationService({
    conversationRepository,
    permissionResolver,
    auditLogger,
    accessPolicy,
    eventBus,
  });
  return {
    service,
    conversationRepository,
    permissionResolver,
    eventBus,
    accessPolicy,
  };
}

describe('ConversationService', () => {
  describe('createConversation', () => {
    test('throws AuthenticationError with no principal', async () => {
      const { service } = buildService();
      await expect(
        service.createConversation(null, { participantUserIds: [2] }),
      ).rejects.toBeInstanceOf(AuthenticationError);
    });

    test('throws ValidationError when fewer than 2 unique participants result', async () => {
      const { service } = buildService();
      // Principal is 1; supplying only their own id de-dupes to a single participant.
      await expect(
        service.createConversation(PARTICIPANT, { participantUserIds: [1] }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    // Creating a brand-new conversation opens a real `withTransaction`
    // (a real MySQL connection) — same established convention as
    // `messageService.test.js`'s `sendMessage`: that path is proven at
    // the integration level (`tests/integration/modules/messaging/`),
    // not by mocking the transaction module here. What IS safely
    // unit-testable without touching real infrastructure is the
    // idempotent-by-context short-circuit below, since it returns
    // before `withTransaction` is ever reached.
    test('reuses an existing conversation for the same context instead of creating a duplicate', async () => {
      const { service, conversationRepository, eventBus } = buildService({
        conversationRepository: {
          findByContextForUser: jest
            .fn()
            .mockResolvedValue({ id: 9, createdBy: 1, contextType: 'booking' }),
          create: jest.fn(),
        },
      });
      const conversation = await service.createConversation(PARTICIPANT, {
        participantUserIds: [2],
        contextType: 'booking',
        contextId: 42,
      });
      expect(conversationRepository.findByContextForUser).toHaveBeenCalledWith(
        'booking',
        42,
        1,
      );
      expect(conversationRepository.create).not.toHaveBeenCalled();
      expect(eventBus.publish).not.toHaveBeenCalled();
      expect(conversation).toEqual({
        id: 9,
        createdBy: 1,
        contextType: 'booking',
        participants: [],
      });
    });

    test('a refused relationship stops the request before any conversation is looked up or written', async () => {
      const refusal = new AuthorizationError('not allowed');
      const { service, conversationRepository, accessPolicy } = buildService({
        conversationRepository: {
          findByContextForUser: jest.fn(),
          create: jest.fn(),
        },
        accessPolicy: {
          resolveParticipants: jest.fn().mockRejectedValue(refusal),
        },
      });
      await expect(
        service.createConversation(OUTSIDER, {
          participantUserIds: [2],
          contextType: 'booking',
          contextId: 42,
        }),
      ).rejects.toBe(refusal);
      expect(accessPolicy.resolveParticipants).toHaveBeenCalledWith(OUTSIDER, {
        participantUserIds: [2],
        contextType: 'booking',
        contextId: 42,
      });
      expect(
        conversationRepository.findByContextForUser,
      ).not.toHaveBeenCalled();
      expect(conversationRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('assertCanRead', () => {
    test('passes for a real participant', async () => {
      const { service } = buildService();
      await expect(
        service.assertCanRead(PARTICIPANT, 1),
      ).resolves.toBeUndefined();
    });

    test('passes for a non-participant with messaging.view_all', async () => {
      const { service } = buildService();
      await expect(
        service.assertCanRead(SUPPORT_VIEW_ALL, 1),
      ).resolves.toBeUndefined();
    });

    test('throws NotFoundError for a non-participant without messaging.view_all', async () => {
      const { service } = buildService();
      await expect(service.assertCanRead(OUTSIDER, 1)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    test('throws AuthenticationError with no principal', async () => {
      const { service } = buildService();
      await expect(service.assertCanRead(null, 1)).rejects.toBeInstanceOf(
        AuthenticationError,
      );
    });
  });

  describe('getConversation', () => {
    test('throws NotFoundError when the repository has no row', async () => {
      const { service } = buildService({
        conversationRepository: {
          findByIdForUser: jest.fn().mockResolvedValue(null),
        },
      });
      await expect(
        service.getConversation(PARTICIPANT, 1),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    test('returns the conversation, enriched with the participant own read/archive state', async () => {
      const { service } = buildService();
      const conversation = await service.getConversation(PARTICIPANT, 1);
      expect(conversation).toEqual({
        id: 1,
        createdBy: 1,
        isArchivedForParticipant: false,
        participants: [],
      });
    });

    test('a non-participant with messaging.view_all gets the bare conversation, no personal state', async () => {
      const { service, conversationRepository } = buildService();
      const conversation = await service.getConversation(SUPPORT_VIEW_ALL, 1);
      expect(conversationRepository.findById).toHaveBeenCalledWith(1);
      expect(conversation).toEqual({ id: 1, createdBy: 1, participants: [] });
    });

    test('excludes the requesting principal from the participants list', async () => {
      const { service } = buildService({
        conversationRepository: {
          listParticipantProfiles: jest.fn().mockResolvedValue([
            { conversationId: 1, userId: 1, firstName: 'Me', lastName: 'Self' },
            {
              conversationId: 1,
              userId: 2,
              firstName: 'Other',
              lastName: 'Person',
              avatarUrl: '/avatar.png',
            },
          ]),
        },
      });
      const conversation = await service.getConversation(PARTICIPANT, 1);
      expect(conversation.participants).toEqual([
        {
          userId: 2,
          firstName: 'Other',
          lastName: 'Person',
          avatarUrl: '/avatar.png',
        },
      ]);
    });
  });

  describe('markAsRead', () => {
    test('answers a non-participant like a missing conversation', async () => {
      const { service } = buildService();
      await expect(service.markAsRead(OUTSIDER, 1, 10)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    test('refuses support staff who may read it but do not take part', async () => {
      const { service } = buildService();
      await expect(
        service.markAsRead(SUPPORT_VIEW_ALL, 1, 10),
      ).rejects.toBeInstanceOf(AuthorizationError);
    });

    test('updates the read cursor and publishes MESSAGE_READ for a participant', async () => {
      const { service, conversationRepository, eventBus } = buildService();
      await service.markAsRead(PARTICIPANT, 1, 10);
      expect(conversationRepository.markRead).toHaveBeenCalledWith(1, 1, 10);
      expect(eventBus.publish).toHaveBeenCalledWith(
        expect.objectContaining({ eventType: 'message.read' }),
      );
    });
  });

  describe('getUnreadConversationCount', () => {
    test('throws AuthenticationError with no principal', async () => {
      const { service } = buildService();
      await expect(
        service.getUnreadConversationCount(null),
      ).rejects.toBeInstanceOf(AuthenticationError);
    });
  });

  describe('setArchivedForParticipant', () => {
    test('publishes CONVERSATION_ARCHIVED only when archiving, not unarchiving', async () => {
      const { service, eventBus } = buildService();
      await service.setArchivedForParticipant(PARTICIPANT, 1, true);
      expect(eventBus.publish).toHaveBeenCalledWith(
        expect.objectContaining({ eventType: 'conversation.archived' }),
      );

      eventBus.publish.mockClear();
      await service.setArchivedForParticipant(PARTICIPANT, 1, false);
      expect(eventBus.publish).not.toHaveBeenCalled();
    });

    test('answers a non-participant like a missing conversation', async () => {
      const { service } = buildService();
      await expect(
        service.setArchivedForParticipant(OUTSIDER, 1, true),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('listParticipants', () => {
    test('returns the participants who may still open the conversation', async () => {
      const { service, conversationRepository, accessPolicy } = buildService({
        accessPolicy: {
          filterCurrentParticipants: jest.fn().mockResolvedValue([2]),
        },
      });
      await expect(service.listParticipants(1)).resolves.toEqual([2]);
      expect(
        conversationRepository.listParticipantUserIds,
      ).toHaveBeenCalledWith(1);
      expect(accessPolicy.filterCurrentParticipants).toHaveBeenCalledWith(
        1,
        [1, 2],
      );
    });
  });

  // Phase 1.7 (TD-077): staff removed from a company keep their participant
  // row; the policy decides that it no longer counts.
  describe('a conversation the participant has lost', () => {
    const LOST_ID = 1;
    const lost = {
      accessPolicy: {
        listLostConversationIds: jest.fn().mockResolvedValue([LOST_ID]),
      },
    };

    test('can be neither read nor written, whatever the entry point', async () => {
      const { service, conversationRepository } = buildService(lost);
      const attempts = [
        service.assertCanRead(PARTICIPANT, LOST_ID),
        service.assertCanWrite(PARTICIPANT, LOST_ID),
        service.getConversation(PARTICIPANT, LOST_ID),
        service.markAsRead(PARTICIPANT, LOST_ID, 5),
        service.setArchivedForParticipant(PARTICIPANT, LOST_ID, true),
      ];
      const results = await Promise.allSettled(attempts);
      results.forEach((result) =>
        expect(result.reason).toBeInstanceOf(NotFoundError),
      );
      expect(conversationRepository.markRead).not.toHaveBeenCalled();
      expect(
        conversationRepository.setArchivedForParticipant,
      ).not.toHaveBeenCalled();
    });

    test('is left out of the list, the unread count and message search', async () => {
      const { service, conversationRepository } = buildService(lost);
      await service.listForUser(PARTICIPANT, { status: 'all' });
      expect(conversationRepository.listForUser).toHaveBeenCalledWith(1, {
        status: 'all',
        excludedIds: [LOST_ID],
      });
      await service.getUnreadConversationCount(PARTICIPANT);
      expect(
        conversationRepository.countUnreadConversations,
      ).toHaveBeenCalledWith(1, { excludedIds: [LOST_ID] });
      await expect(
        service.listReadableConversationIds(PARTICIPANT),
      ).resolves.toEqual([2]);
    });
  });
});

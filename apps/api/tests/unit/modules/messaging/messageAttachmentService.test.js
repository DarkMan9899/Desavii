import { describe, test, expect, jest } from '@jest/globals';
import { MessageAttachmentService } from '../../../../src/modules/messaging/services/messageAttachmentService.js';
import {
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ValidationError,
} from '../../../../src/errors/AppError.js';

const PARTICIPANT = { userId: 1, roles: ['CUSTOMER'] };
const STORED_FILE = { stream: 'stream', sizeBytes: 100 };

function buildService(overrides = {}) {
  const messageAttachmentRepository = {
    create: jest.fn().mockResolvedValue({
      id: 5,
      url: '/uploads/messaging/1/123.png',
      mimeType: 'image/png',
      mediaTypeCode: 'IMAGE',
      fileSizeBytes: 100,
    }),
    findInConversation: jest.fn().mockResolvedValue({
      id: 5,
      mediableType: 'message',
      url: '/uploads/messaging/1/123.png',
      mimeType: 'image/png',
      ownerUserId: 2,
    }),
    ...overrides.messageAttachmentRepository,
  };
  const conversationService = {
    assertCanWrite: jest.fn().mockResolvedValue(undefined),
    assertCanRead: jest.fn().mockResolvedValue(undefined),
    ...overrides.conversationService,
  };
  const storageProvider = {
    put: jest.fn().mockResolvedValue({
      key: 'messaging/1/123.png',
      url: '/uploads/messaging/1/123.png',
    }),
    getKeyFromUrl: jest.fn((url) =>
      url.startsWith('/uploads/') ? url.slice('/uploads/'.length) : null,
    ),
    openReadStream: jest.fn().mockResolvedValue(STORED_FILE),
    ...overrides.storageProvider,
  };
  const eventBus = { publish: jest.fn().mockResolvedValue(undefined) };
  const service = new MessageAttachmentService({
    messageAttachmentRepository,
    conversationService,
    storageProvider,
    eventBus,
  });
  return {
    service,
    messageAttachmentRepository,
    conversationService,
    storageProvider,
    eventBus,
  };
}

describe('MessageAttachmentService', () => {
  test('throws AuthenticationError with no principal', async () => {
    const { service } = buildService();
    await expect(
      service.uploadAttachment(null, 1, Buffer.from('x'), 'image/png'),
    ).rejects.toBeInstanceOf(AuthenticationError);
  });

  test('propagates an authorization failure and never touches storage', async () => {
    const rejection = new AuthorizationError();
    const { service, storageProvider } = buildService({
      conversationService: {
        assertCanWrite: jest.fn().mockRejectedValue(rejection),
      },
    });
    await expect(
      service.uploadAttachment(PARTICIPANT, 1, Buffer.from('x'), 'image/png'),
    ).rejects.toBe(rejection);
    expect(storageProvider.put).not.toHaveBeenCalled();
  });

  test('rejects an unsupported mime type before touching storage', async () => {
    const { service, storageProvider } = buildService();
    await expect(
      service.uploadAttachment(
        PARTICIPANT,
        1,
        Buffer.from('x'),
        'application/x-executable',
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(storageProvider.put).not.toHaveBeenCalled();
  });

  test('rejects a file over the size limit before touching storage', async () => {
    const { service, storageProvider } = buildService();
    const oversized = Buffer.alloc(11 * 1024 * 1024);
    await expect(
      service.uploadAttachment(PARTICIPANT, 1, oversized, 'image/png'),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(storageProvider.put).not.toHaveBeenCalled();
  });

  test('stores the file, persists the media row, and publishes ATTACHMENT_UPLOADED', async () => {
    const { service, storageProvider, messageAttachmentRepository, eventBus } =
      buildService();
    const buffer = Buffer.from('fake-image-bytes');
    const media = await service.uploadAttachment(
      PARTICIPANT,
      1,
      buffer,
      'image/png',
    );

    // Phase 1.7: an unguessable random (UUID v4) name — never the old
    // timestamp + uploader id, which could be guessed from outside.
    expect(storageProvider.put).toHaveBeenCalledWith(
      expect.stringMatching(
        /^messaging\/1\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.png$/,
      ),
      buffer,
      { contentType: 'image/png' },
    );
    expect(messageAttachmentRepository.create).toHaveBeenCalledWith({
      conversationId: 1,
      mediaTypeCode: 'IMAGE',
      url: '/uploads/messaging/1/123.png',
      mimeType: 'image/png',
      fileSizeBytes: buffer.length,
      ownerUserId: 1,
    });
    expect(eventBus.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'attachment.uploaded',
        payload: expect.objectContaining({ conversationId: 1, mediaId: 5 }),
      }),
    );
    expect(media.id).toBe(5);
  });

  describe('openAttachment (TD-077)', () => {
    const attachmentRow = (overrides) => ({
      messageAttachmentRepository: {
        findInConversation: jest.fn().mockResolvedValue(
          overrides && {
            id: 5,
            mediableType: 'message',
            url: '/uploads/messaging/1/123.png',
            mimeType: 'image/png',
            ownerUserId: 2,
            ...overrides,
          },
        ),
      },
    });

    test('rejects an anonymous reader', async () => {
      const { service } = buildService();
      await expect(service.openAttachment(null, 1, 5)).rejects.toBeInstanceOf(
        AuthenticationError,
      );
    });

    test('asks for the conversation first; a refusal reaches neither the row nor the file', async () => {
      const refusal = new AuthorizationError();
      const { service, messageAttachmentRepository, storageProvider } =
        buildService({
          conversationService: {
            assertCanRead: jest.fn().mockRejectedValue(refusal),
          },
        });
      await expect(service.openAttachment(PARTICIPANT, 1, 5)).rejects.toBe(
        refusal,
      );
      expect(
        messageAttachmentRepository.findInConversation,
      ).not.toHaveBeenCalled();
      expect(storageProvider.openReadStream).not.toHaveBeenCalled();
    });

    test('opens a sent attachment of that conversation', async () => {
      const { service, messageAttachmentRepository, storageProvider } =
        buildService();
      await expect(service.openAttachment(PARTICIPANT, 1, 5)).resolves.toEqual({
        ...STORED_FILE,
        mimeType: 'image/png',
      });
      expect(
        messageAttachmentRepository.findInConversation,
      ).toHaveBeenCalledWith(5, 1);
      expect(storageProvider.openReadStream).toHaveBeenCalledWith(
        'messaging/1/123.png',
      );
    });

    test('an unsent upload opens for its uploader only', async () => {
      const own = buildService(
        attachmentRow({ mediableType: 'conversation', ownerUserId: 1 }),
      );
      await expect(
        own.service.openAttachment(PARTICIPANT, 1, 5),
      ).resolves.toMatchObject(STORED_FILE);

      const foreign = buildService(
        attachmentRow({ mediableType: 'conversation', ownerUserId: 2 }),
      );
      await expect(
        foreign.service.openAttachment(PARTICIPANT, 1, 5),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(foreign.storageProvider.openReadStream).not.toHaveBeenCalled();
    });

    test('an unknown row, a URL that is not ours and a missing file are all not found', async () => {
      const cases = [
        buildService(attachmentRow(null)),
        buildService(attachmentRow({ url: 'https://elsewhere.example/a.png' })),
        buildService({
          storageProvider: {
            openReadStream: jest.fn().mockResolvedValue(null),
          },
        }),
      ];
      const results = await Promise.allSettled(
        cases.map(({ service }) => service.openAttachment(PARTICIPANT, 1, 5)),
      );
      results.forEach((result) =>
        expect(result.reason).toBeInstanceOf(NotFoundError),
      );
    });
  });
});

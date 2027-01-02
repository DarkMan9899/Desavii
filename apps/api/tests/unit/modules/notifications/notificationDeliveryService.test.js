import { describe, test, expect, jest } from '@jest/globals';
import { NotificationDeliveryService } from '../../../../src/modules/notifications/services/notificationDeliveryService.js';

const NOTIFICATION = {
  id: 1,
  recipientUserId: 5,
  eventType: 'booking.confirmed',
  categoryCode: 'BOOKING',
  payload: { bookingReference: 'BK-9' },
};
const EMAIL_ID = 40;

function buildService({
  notification = NOTIFICATION,
  recipient = { id: 5, email: 'traveler@example.com', preferredLanguageId: 3 },
  isEmailEnabled = true,
  emailId = EMAIL_ID,
  requestDelivery = jest.fn().mockResolvedValue(undefined),
  bookingStatus = 'PENDING_VENDOR',
} = {}) {
  const preferenceService = {
    isChannelEnabled: jest.fn().mockResolvedValue(isEmailEnabled),
  };
  const emailOutboxService = {
    registerComposer: jest.fn(),
    enqueue: jest.fn().mockResolvedValue(emailId),
  };
  const resolveLanguageCode = jest.fn().mockResolvedValue('hy');
  const service = new NotificationDeliveryService({
    notificationRepository: {
      findByIdUnscoped: jest.fn().mockResolvedValue(notification),
    },
    preferenceService,
    userService: { findById: jest.fn().mockResolvedValue(recipient) },
    emailOutboxService,
    requestDelivery,
    resolveLanguageCode,
    resolveBookingStatus: async () => bookingStatus,
  });
  const [[kind, compose]] = emailOutboxService.registerComposer.mock.calls;
  return {
    service,
    preferenceService,
    emailOutboxService,
    requestDelivery,
    resolveLanguageCode,
    kind,
    compose,
  };
}

describe('NotificationDeliveryService', () => {
  test('stores the email in the language of the recipient, then asks for its delivery', async () => {
    const setup = buildService();
    await setup.service.dispatch(NOTIFICATION);
    expect(setup.preferenceService.isChannelEnabled).toHaveBeenCalledWith(
      5,
      'BOOKING',
      'EMAIL',
    );
    expect(setup.resolveLanguageCode).toHaveBeenCalledWith(3);
    expect(setup.emailOutboxService.enqueue).toHaveBeenCalledWith({
      kind: setup.kind,
      userId: 5,
      recipientEmail: 'traveler@example.com',
      locale: 'hy',
      notificationId: 1,
    });
    expect(setup.requestDelivery).toHaveBeenCalledWith(EMAIL_ID);
  });

  test.each([
    ['email is switched off for the category', { isEmailEnabled: false }],
    ['the recipient no longer exists', { recipient: null }],
  ])('stores nothing when %s', async (_, options) => {
    const { service, emailOutboxService, requestDelivery } =
      buildService(options);
    await service.dispatch(NOTIFICATION);
    expect(emailOutboxService.enqueue).not.toHaveBeenCalled();
    expect(requestDelivery).not.toHaveBeenCalled();
  });

  test.each([
    ['partner.suspended', 1],
    ['partner.restored', 0],
    ['partner.approved', 0],
    ['partner.rejected', 0],
    ['partner.needs_changes', 0],
  ])(
    'with emails about the company off, %s makes %i',
    async (eventType, emails) => {
      const { service, emailOutboxService } = buildService({
        isEmailEnabled: false,
      });
      await service.dispatch({
        ...NOTIFICATION,
        eventType,
        categoryCode: 'PARTNER',
      });
      expect(emailOutboxService.enqueue).toHaveBeenCalledTimes(emails);
    },
  );

  test('does not ask again for an email that exists already', async () => {
    const { service, requestDelivery } = buildService({ emailId: null });
    await service.dispatch(NOTIFICATION);
    expect(requestDelivery).not.toHaveBeenCalled();
  });

  test('does not wait for the queue: with Redis down it never answers', async () => {
    const { service } = buildService({
      requestDelivery: jest.fn(() => new Promise(() => {})),
    });
    await expect(service.dispatch(NOTIFICATION)).resolves.toBeUndefined();
  });

  test('the text is made from the notification, in the stored language', async () => {
    const { compose } = buildService();
    const { subject, body } = await compose({
      notificationId: 1,
      locale: 'hy',
    });
    expect(subject).toBe('Ամրագրումը հաստատվել է');
    expect(body).toContain('BK-9');
  });

  test.each([
    ['PENDING_VENDOR', true],
    ['CONFIRMED', false],
    ['REJECTED', false],
    ['EXPIRED', false],
    ['CANCELLED_BY_CUSTOMER', false],
    [null, false],
  ])(
    '"awaiting confirmation" of a booking that is %s: sent is %s',
    async (bookingStatus, isSent) => {
      const { compose } = buildService({
        bookingStatus,
        notification: {
          ...NOTIFICATION,
          eventType: 'booking.requested',
          resourceType: 'booking',
          resourceId: 9,
        },
      });
      const email = await compose({ notificationId: 1, locale: 'en' });
      expect(email !== null).toBe(isSent);
    },
  );

  test('there is no text once the notification is gone', async () => {
    const { compose } = buildService({ notification: null });
    expect(await compose({ notificationId: 1, locale: 'en' })).toBeNull();
  });
});

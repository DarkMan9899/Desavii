/**
 * What the platform's Managers are told about bookings of their companies:
 * who is told, in which words, and when a waiting email is not sent any more.
 */
import { describe, test, expect, jest } from '@jest/globals';
import config from '../../../../src/config/index.js';
import { renderEmail } from '../../../../src/modules/notifications/channels/emailTemplates.js';
import { registerManagerBookingListener } from '../../../../src/modules/notifications/events/managerBookingListener.js';
import { NotificationDeliveryService } from '../../../../src/modules/notifications/services/notificationDeliveryService.js';

const CUSTOMER_ID = 11;
const OWNER_ID = 22;
const MANAGER_ID = 31;
const OTHER_MANAGER_ID = 32;
const STAFF_ID = 41;
const COMPANY_ID = 4;
const BOOKING_ID = 7;
const TITLES = { en: 'Lake house', hy: 'Լճի տուն', ru: 'Дом у озера' };
const LOCALES = Object.keys(TITLES);
const EVENTS = [
  'booking.created',
  'booking.confirmed',
  'booking.rejected',
  'booking.cancelled',
  'booking.expired',
];

function listen(managerUserIds = [MANAGER_ID, OTHER_MANAGER_ID]) {
  const listeners = new Map();
  const created = [];
  registerManagerBookingListener({
    eventBus: { subscribe: (type, listener) => listeners.set(type, listener) },
    notificationService: {
      createNotification: async (notification) => created.push(notification),
    },
    partnerService: { getOwnerUserId: async () => OWNER_ID },
    managerService: {
      getActiveManagersOfCompany: async (partnerId) =>
        partnerId === COMPANY_ID
          ? { companyName: 'Sevan Tours', managerUserIds }
          : { companyName: null, managerUserIds: [] },
    },
  });
  const publish = async (eventType, { actorId = null, partnerId } = {}) => {
    created.length = 0;
    await listeners.get(eventType)({
      eventId: 'e',
      eventType,
      actorId,
      resourceType: 'booking',
      resourceId: BOOKING_ID,
      payload: {
        bookingReference: 'BK-7',
        listingId: 9,
        partnerId: partnerId ?? COMPANY_ID,
        customerUserId: CUSTOMER_ID,
        totalAmount: '80.00',
        optionalSelections: [{ title: 'Dolma' }],
        items: [{ unitLabel: 'Suite' }],
      },
    });
    return [...created];
  };
  const toldAbout = async (...args) =>
    (await publish(...args)).map(({ recipientUserId }) => recipientUserId);
  return { listeners, publish, toldAbout };
}

function composerOf(
  notification,
  { managerUserIds = [MANAGER_ID], bookingStatus = 'PENDING_VENDOR' } = {},
) {
  const registerComposer = jest.fn();
  // eslint-disable-next-line no-new -- the constructor registers the composer
  new NotificationDeliveryService({
    notificationRepository: { findByIdUnscoped: async () => notification },
    managerService: {
      getActiveManagersOfCompany: async (partnerId) => ({
        companyName: 'Sevan Tours',
        managerUserIds: partnerId === COMPANY_ID ? managerUserIds : [],
      }),
    },
    emailOutboxService: { registerComposer },
    resolveListingTitle: async (id, locale) => TITLES[locale],
    resolveBookingStatus: async () => bookingStatus,
  });
  const [[, compose]] = registerComposer.mock.calls;
  return (locale = 'en') => compose({ notificationId: 1, locale });
}

describe('which Managers are told', () => {
  test('about these five events and no other', () => {
    expect([...listen().listeners.keys()].sort()).toEqual([...EVENTS].sort());
  });

  test.each(EVENTS)('%s: every Manager of the company', async (eventType) => {
    const { toldAbout } = listen();
    expect(await toldAbout(eventType, { actorId: STAFF_ID })).toEqual([
      MANAGER_ID,
      OTHER_MANAGER_ID,
    ]);
    expect(await toldAbout(eventType, { partnerId: COMPANY_ID + 1 })).toEqual(
      [],
    );
  });

  test.each(EVENTS)('%s: not the one who did it', async (eventType) => {
    expect(
      await listen().toldAbout(eventType, { actorId: MANAGER_ID }),
    ).toEqual([OTHER_MANAGER_ID]);
  });

  test.each(EVENTS)(
    '%s: not the guest of the booking, who is told as the guest',
    async (eventType) => {
      const { toldAbout } = listen([CUSTOMER_ID, MANAGER_ID]);
      expect(await toldAbout(eventType, { actorId: STAFF_ID })).toEqual([
        MANAGER_ID,
      ]);
    },
  );

  // [event, who did it, whether the owner is told as the owner]
  test.each([
    ['booking.created', CUSTOMER_ID, true],
    ['booking.cancelled', CUSTOMER_ID, true],
    ['booking.cancelled', STAFF_ID, false],
    ['booking.confirmed', STAFF_ID, false],
    ['booking.rejected', STAFF_ID, false],
    ['booking.expired', null, false],
  ])(
    '%s by %s: an owner who is also the Manager gets one message (as owner: %s)',
    async (eventType, actorId, isToldAsOwner) => {
      const { toldAbout } = listen([OWNER_ID]);
      expect(await toldAbout(eventType, { actorId })).toEqual(
        isToldAsOwner ? [] : [OWNER_ID],
      );
    },
  );
});

test('the message holds what a Manager needs, and neither prices nor extras', async () => {
  const [notification] = await listen().publish('booking.created');
  expect(notification).toMatchObject({
    eventId: 'e',
    categoryCode: 'BOOKING',
    priorityCode: 'HIGH',
    resourceType: 'booking',
    resourceId: BOOKING_ID,
  });
  expect(notification.payload).toEqual({
    audience: 'manager',
    bookingReference: 'BK-7',
    listingId: 9,
    partnerId: COMPANY_ID,
    companyName: 'Sevan Tours',
  });
});

describe('the email to a Manager', () => {
  test.each(EVENTS.flatMap((type) => LOCALES.map((locale) => [type, locale])))(
    '%s in %s names the company, the listing and the booking, and opens it in the Manager Workspace',
    async (eventType, locale) => {
      const [notification] = await listen().publish(eventType);
      const { subject, body } = await composerOf(notification)(locale);
      expect(subject).toContain('BK-7');
      expect(body).toContain('Sevan Tours');
      expect(body).toContain(TITLES[locale]);
      expect(`${subject}${body}`).not.toMatch(/undefined|null|\[object/);
      expect(body.match(/https?:\S+/g)).toEqual([
        `${config.webAppUrl}/${locale}/manager/bookings/${BOOKING_ID}`,
        `${config.webAppUrl}/${locale}`,
      ]);
      // Its own words: neither the guest's nor the owner's.
      const { audience, ...others } = notification.payload;
      expect(audience).toBe('manager');
      expect(subject).not.toBe(renderEmail(eventType, others, locale).subject);
    },
  );

  test.each(EVENTS)(
    '%s is not sent once the assignment has ended',
    async (eventType) => {
      const [notification] = await listen().publish(eventType);
      expect(await composerOf(notification)()).not.toBeNull();
      expect(
        await composerOf(notification, {
          managerUserIds: [OTHER_MANAGER_ID],
        })(),
      ).toBeNull();
    },
  );

  test('a request answered meanwhile is not announced any more', async () => {
    const { publish } = listen();
    const [request] = await publish('booking.created');
    const [confirmation] = await publish('booking.confirmed');
    const answered = { bookingStatus: 'CONFIRMED' };
    expect(await composerOf(request, answered)()).toBeNull();
    expect(await composerOf(confirmation, answered)()).not.toBeNull();
  });
});

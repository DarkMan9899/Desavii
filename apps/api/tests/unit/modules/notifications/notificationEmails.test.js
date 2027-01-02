/**
 * Every notification a listener creates, as the email its recipient gets:
 * the listener, the delivery service and the templates together. An event
 * without a text of its own, a name nobody filled in or a link to the wrong
 * workspace shows up here.
 */
import { describe, test, expect, jest } from '@jest/globals';
import config from '../../../../src/config/index.js';
import { registerNotificationListeners } from '../../../../src/modules/notifications/events/notificationListener.js';
import { NotificationDeliveryService } from '../../../../src/modules/notifications/services/notificationDeliveryService.js';
import { renderEmail } from '../../../../src/modules/notifications/channels/emailTemplates.js';

const LOCALES = ['en', 'hy', 'ru'];
const TITLES = { en: 'Lake house', hy: 'Լճի տուն', ru: 'Дом у озера' };
const CUSTOMER_ID = 11;
const OWNER_ID = 22;
const LETTERS = {
  en: /[A-Za-z]{4}/,
  hy: /[\u0531-\u0587]{4}/,
  ru: /[\u0400-\u04FF]{4}/,
};

// What the publishers put on their events; the names do not overlap.
const PAYLOAD = {
  amount: '40.00',
  bookingId: 7,
  bookingReference: 'BK-7',
  conflicts: [{}, {}],
  connectionName: 'Main calendar',
  conversationId: 5,
  currency: 'AMD',
  customerUserId: CUSTOMER_ID,
  endDate: '2030-01-31',
  error: 'ECONNRESET 10.0.0.1',
  expiresAt: '2030-01-31T10:00:00.000Z',
  inquiryId: 3,
  items: [
    {
      unitType: 'HOTEL_ROOM',
      unitLabel: 'Suite',
      dateFrom: '2030-01-10',
      dateTo: '2030-01-12',
      startTime: null,
      endTime: null,
      quantity: 1,
      guestCount: null,
      bookingMode: 'NIGHTLY',
    },
  ],
  listingId: 9,
  newEmployeeUserId: 33,
  notes: 'Please add photos',
  partnerId: 4,
  partnerName: 'Sevan Tours',
  placementCode: 'HOMEPAGE_SECTION',
  rating: 5,
  reasonName: 'Spam',
  reviewNote: 'Please add the tax number',
  roleCode: 'BOOKING_MANAGER',
  subject: 'A question',
  thresholdDays: 7,
  totalAmount: '80.00',
};
const RESOURCE_ID = { booking: 7, advertisement: 6, partner: 4 };
// The company as each decision leaves it.
const COMPANY_AFTER = {
  'partner.rejected': ['REJECTED', 'APPROVED'],
  'partner.needs_changes': ['NEEDS_CHANGES', 'PENDING'],
  'partner.suspended': ['APPROVED', 'FLAGGED'],
};

const listeners = new Map();
const created = [];
registerNotificationListeners({
  eventBus: { subscribe: (type, listener) => listeners.set(type, listener) },
  notificationService: {
    createNotification: async (notification) => created.push(notification),
  },
  partnerService: { getOwnerUserId: async () => OWNER_ID },
  conversationService: { listParticipants: async () => [CUSTOMER_ID] },
  userService: { listUserIdsByRole: async () => [44] },
});

async function notificationsOf(eventType, actorId = null) {
  created.length = 0;
  const [resourceType] =
    eventType === 'refund.review_required' ? ['booking'] : eventType.split('.');
  await listeners.get(eventType)({
    eventId: 'e',
    eventType,
    actorId,
    resourceType,
    resourceId: RESOURCE_ID[resourceType] ?? 1,
    // As it is after the database: plain JSON.
    payload: JSON.parse(JSON.stringify(PAYLOAD)),
  });
  return [...created];
}

async function emailOf(notification, locale, resolveListingTitle) {
  const registerComposer = jest.fn();
  // eslint-disable-next-line no-new -- the constructor registers the composer
  new NotificationDeliveryService({
    notificationRepository: {
      findByIdUnscoped: async () => notification,
      hasLaterOfSameKind: async () => false,
    },
    userService: { findById: async (id) => ({ id }) },
    partnerService: {
      getDecisionState: async () => {
        const [verificationStatusCode, moderationStatusCode] = COMPANY_AFTER[
          notification.eventType
        ] ?? ['APPROVED', 'APPROVED'];
        return {
          verificationStatusCode,
          moderationStatusCode,
          reviewNote: PAYLOAD.reviewNote,
          suspensionReason: PAYLOAD.reviewNote,
          ownerUserId: OWNER_ID,
        };
      },
    },
    emailOutboxService: { registerComposer },
    resolveListingTitle:
      resolveListingTitle ?? (async (id, code) => TITLES[code]),
    resolveBookingStatus: async () => 'PENDING_VENDOR',
  });
  return registerComposer.mock.calls[0][1]({ notificationId: 1, locale });
}

describe('the email of every subscribed event', () => {
  test.each([...listeners.keys()])('%s', async (eventType) => {
    const notifications = await notificationsOf(eventType);
    expect(notifications.length).toBeGreaterThan(0);
    await Promise.all(
      notifications.flatMap((notification) =>
        LOCALES.map(async (locale) => {
          const { subject, body } = await emailOf(notification, locale);
          const text = `${subject}\n${body}`;
          expect(subject).not.toBe(renderEmail('none', {}, locale).subject);
          expect(subject).toMatch(LETTERS[locale]);
          expect(body).toMatch(LETTERS[locale]);
          expect(text).not.toMatch(
            /undefined|null|NaN|\[object|[{}]|""|«»|ECONNRESET/,
          );
          (body.match(/https?:\S+/g) ?? []).forEach((link) =>
            expect(link).toMatch(
              new RegExp(
                `^${config.webAppUrl}/${locale}(/[\\w-]+)*(\\?company=\\d+)?$`,
              ),
            ),
          );
          expect(body).toMatch(
            new RegExp(`\\n--\\nDesavii\\n${config.webAppUrl}/${locale}$`),
          );
        }),
      ),
    );
  });
});

// Phase 03.3: one person may have applied for several companies.
describe('an application that came back', () => {
  test.each(['partner.rejected', 'partner.needs_changes'])(
    '%s leads to the application of that company',
    async (eventType) => {
      const [notification] = await notificationsOf(eventType);
      const { body } = await emailOf(notification, 'en');
      expect(body).toContain(
        `/en/partner/apply?company=${PAYLOAD.partnerId}\n`,
      );
    },
  );
});

describe('who a booking email speaks to', () => {
  const linkOf = async (notification) =>
    (await emailOf(notification, 'en')).body.match(/\/en\/(\S*bookings\S*)/)[1];

  test('a new booking goes to the partner, as something received', async () => {
    const [notification] = await notificationsOf('booking.created');
    expect(notification.recipientUserId).toBe(OWNER_ID);
    const { subject, body } = await emailOf(notification, 'en');
    expect(subject).toBe('New booking received');
    expect(body).not.toMatch(/your booking/i);
    expect(await linkOf(notification)).toBe('partner/bookings/7');
  });

  test.each([
    ['the customer', CUSTOMER_ID, OWNER_ID, 'partner/bookings/7'],
    ['the partner', OWNER_ID, CUSTOMER_ID, 'account/bookings/7'],
  ])('cancelled by %s', async (_, actorId, recipientUserId, link) => {
    const [notification] = await notificationsOf('booking.cancelled', actorId);
    expect(notification.recipientUserId).toBe(recipientUserId);
    expect(await linkOf(notification)).toBe(link);
  });

  test('a request goes to the customer, as one that is not confirmed', async () => {
    const [notification, ...others] =
      await notificationsOf('booking.requested');
    expect(others).toEqual([]);
    expect(notification.recipientUserId).toBe(CUSTOMER_ID);
    expect(notification.payload).not.toHaveProperty('customerUserId');
    expect(await linkOf(notification)).toBe('account/bookings/7');
    const { body } = await emailOf(notification, 'en');
    expect(body).toContain(`Listing: ${TITLES.en}\nBooking number: BK-7\n`);
  });

  test.each([
    'booking.confirmed',
    'booking.rejected',
    'booking.completed',
    'booking.expired',
  ])('%s opens the booking of the customer', async (eventType) => {
    const [notification] = await notificationsOf(eventType);
    expect(notification.recipientUserId).toBe(CUSTOMER_ID);
    expect(await linkOf(notification)).toBe('account/bookings/7');
  });
});

describe('the role of a new team member', () => {
  test.each([
    ['en', 'as an Employee'],
    ['hy', 'որպես աշխատակից'],
    ['ru', 'в качестве сотрудника'],
  ])('has the name the website shows, in %s', async (locale, expected) => {
    const [notification] = await notificationsOf('partner.staff_added');
    const welcome = await emailOf(notification, locale);
    const invitation = renderEmail(
      'partner.staff_invited',
      { ...PAYLOAD, inviteUrl: 'https://example.test/invitation' },
      locale,
    );
    expect(welcome.body).toContain(expected);
    expect(invitation.body).toContain(expected);
    expect(invitation.body).toMatch(/\nhttps:\/\/example\.test\/invitation\n/);
  });

  test('is a team member when the role is not known', async () => {
    const { body } = renderEmail('partner.staff_added', {}, 'en');
    expect(body).toContain('as a team member');
  });
});

describe('the listing an email is about', () => {
  test('is named in the language of the recipient', async () => {
    const [notification] = await notificationsOf('listing.approved');
    const { body } = await emailOf(notification, 'hy');
    expect(body).toContain(`«${TITLES.hy}»`);
  });

  test('is named by its number when it has no title', async () => {
    const [notification] = await notificationsOf('favorite.added');
    const { body } = await emailOf(notification, 'en', async () => null);
    expect(body).toContain('"#9"');
  });
});

test('an event nobody wrote an email for reveals nothing internal', () => {
  LOCALES.forEach((locale) => {
    const { subject, body } = renderEmail(
      'some.new_event',
      { secret: 'x-1' },
      locale,
    );
    expect(`${subject}${body}`).toMatch(LETTERS[locale]);
    expect(`${subject}${body}`).not.toMatch(/some\.new_event|x-1|secret/);
  });
});

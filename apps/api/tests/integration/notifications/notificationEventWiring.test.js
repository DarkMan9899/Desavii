/**
 * Phase 13 (Notifications), Stage 13.4: proves the full chain — business
 * action -> domain event published -> `notificationListener.js` reacts
 * -> a real notification row appears for the right recipient — without
 * touching any of the existing business-logic assertions those actions'
 * own test suites already make. Every event type wired this phase is
 * exercised at least once.
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { up } from '../../../src/infrastructure/database/migrate.js';
import { seedAll } from '../../../src/infrastructure/database/seeds/index.js';
import app, { services } from '../../../src/app.js';
import {
  closeMysqlPool,
  getMysqlPool,
} from '../../../src/infrastructure/database/mysqlPool.js';
import { findBookingStatusCode } from '../../../src/infrastructure/database/repositories/bookingStatusRepository.js';
import { findListingTitle } from '../../../src/infrastructure/database/repositories/listingTitleRepository.js';
import { closeRedisConnection } from '../../../src/infrastructure/cache/redisClient.js';
import { sweepPendingVendorBookings } from '../../../src/modules/bookings/jobs/pendingVendorSlaSweep.js';
import { MySqlEmailDeliveryRepository } from '../../../src/modules/notifications/repositories/mysqlEmailDeliveryRepository.js';
import { MySqlEmailOutboxRepository } from '../../../src/modules/notifications/repositories/mysqlEmailOutboxRepository.js';
import { MySqlNotificationRepository } from '../../../src/modules/notifications/repositories/mysqlNotificationRepository.js';
import { EmailOutboxService } from '../../../src/modules/notifications/services/emailOutboxService.js';
import { NotificationDeliveryService } from '../../../src/modules/notifications/services/notificationDeliveryService.js';
import { ageBookingRequest } from '../helpers/ageBookingRequest.js';
import { endAssignmentsOfCompany } from '../helpers/companyRecords.js';
import { resetRateLimits } from '../helpers/resetRateLimits.js';
import { rememberHoldQuotes, quotedItem } from '../helpers/holdQuotes.js';
import { DEV_CREDENTIALS } from '../../../src/infrastructure/database/seeds/005_dev_accounts.js';
import { YEREVAN_CITY_ID } from '../helpers/seededCities.js';
import {
  loadDevVendorCompany,
  openListingConversation,
} from '../helpers/messagingRelationships.js';
import { signIn } from '../helpers/signIn.js';
import { registerAccount } from '../helpers/registerAccount.js';

let vendor;
let customer;
let admin;
let moderator;
let partnerId;
let languageId;

async function login(email, password) {
  const res = await signIn(app, { email, password });
  return { accessToken: res.body.data.access_token };
}

const ONE_PX_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const GUEST_CONTACT = { fullName: 'Ada Lovelace', email: 'ada@example.com' };

async function publishListing(title) {
  const listingRes = await request(app)
    .post('/api/v1/listings')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      partnerId,
      listingType: 'HOTEL',
      translations: [
        { languageId, title: `${title} ${Date.now()}-${Math.random()}` },
      ],
    });
  const listingId = listingRes.body.data.id;

  await request(app)
    .patch(`/api/v1/listings/${listingId}`)
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      location: {
        cityId: YEREVAN_CITY_ID,
        latitude: 40.1772,
        longitude: 44.5035,
      },
    });
  await request(app)
    .post(`/api/v1/listings/${listingId}/media`)
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .set('Content-Type', 'image/png')
    .send(ONE_PX_PNG);
  const unitRes = await request(app)
    .post('/api/v1/availability/units')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      listingId,
      bookableUnitType: 'HOTEL_ROOM',
      capacity: 1,
      basePriceAmount: 10000,
      basePriceCurrency: 'AMD',
    });
  await request(app)
    .post(`/api/v1/listings/${listingId}/publish`)
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .send({ publicationPeriodDays: 90 });

  return { listingId, unitId: unitRes.body.data.id };
}

async function createBooking(unitId, dateFrom, dateTo, guest = customer) {
  await request(app)
    .post('/api/v1/availability')
    .set('Authorization', `Bearer ${vendor.accessToken}`)
    .send({
      unitId,
      dateFrom,
      dateTo,
      status: 'AVAILABLE',
      priceOverrideAmount: 5_000,
      priceOverrideCurrency: 'AMD',
    });
  const holdRes = await request(app)
    .post('/api/v1/booking-holds')
    .set('Authorization', `Bearer ${guest.accessToken}`)
    .send({
      items: [{ bookableUnitId: unitId, dateFrom, dateTo, quantity: 1 }],
    });
  const bookingRes = await request(app)
    .post('/api/v1/bookings')
    .set('Authorization', `Bearer ${guest.accessToken}`)
    .send({
      items: [
        quotedItem(rememberHoldQuotes(holdRes).body.data.items[0].hold_ids, {
          guests: [],
        }),
      ],
      guestContactSnapshot: GUEST_CONTACT,
    });
  return bookingRes.body.data.id;
}

/** Every notification of a booking, with who it is for and its emails. */
async function notificationsOfBooking(bookingId) {
  const [rows] = await getMysqlPool().query(
    `SELECT n.event_type, u.email, n.payload,
            (SELECT COUNT(*) FROM email_outbox eo
              WHERE eo.notification_id = n.id) AS emails
     FROM notifications n
     JOIN users u ON u.id = n.recipient_user_id
     WHERE n.resource_type = 'booking' AND n.resource_id = ?
     ORDER BY n.id`,
    [bookingId],
  );
  return rows;
}

/** Sends one waiting email of a booking and returns its state and what was sent. */
async function sendEmailOfBooking(bookingId, eventType, locale) {
  const sent = [];
  const outbox = new EmailOutboxService({
    repository: new MySqlEmailOutboxRepository(),
    emailDeliveryRepository: new MySqlEmailDeliveryRepository(),
    emailAdapter: {
      canDeliver: true,
      send: async (message, to) => {
        sent.push({ ...message, to });
        return { delivered: true, provider: 'fake', messageId: 'message-1' };
      },
    },
  });
  // Registers the text of notification emails; nothing is dispatched here.
  // eslint-disable-next-line no-new -- as above
  new NotificationDeliveryService({
    notificationRepository: new MySqlNotificationRepository(),
    emailOutboxService: outbox,
  });
  const pool = getMysqlPool();
  const [[{ id }]] = await pool.query(
    `SELECT eo.id FROM email_outbox eo
     JOIN notifications n ON n.id = eo.notification_id
     WHERE n.resource_type = 'booking' AND n.resource_id = ?
       AND n.event_type = ?`,
    [bookingId, eventType],
  );
  await pool.query('UPDATE email_outbox SET locale = ? WHERE id = ?', [
    locale,
    id,
  ]);
  return { status: await outbox.deliver(id), sent };
}

async function latestNotificationTypes(accessToken) {
  const res = await request(app)
    .get('/api/v1/notifications?limit=50')
    .set('Authorization', `Bearer ${accessToken}`);
  return res.body.data.map((row) => row.event_type);
}

async function latestNotifications(accessToken) {
  const res = await request(app)
    .get('/api/v1/notifications?limit=50')
    .set('Authorization', `Bearer ${accessToken}`);
  return res.body.data;
}

beforeAll(async () => {
  await up();
  await seedAll();
  await resetRateLimits();

  vendor = await login(
    DEV_CREDENTIALS.vendor.email,
    DEV_CREDENTIALS.vendor.password,
  );
  customer = await login(
    DEV_CREDENTIALS.customer.email,
    DEV_CREDENTIALS.customer.password,
  );
  admin = await login(
    DEV_CREDENTIALS.admin.email,
    DEV_CREDENTIALS.admin.password,
  );

  const registerRes = await registerAccount(app, {
    email: 'event.wiring.moderator@example.com',
    password: 'EventWiringModerator!Fixture2024',
    firstName: 'Event',
    lastName: 'Moderator',
  });
  const pool = getMysqlPool();
  await pool.query(
    `INSERT IGNORE INTO role_user (role_id, user_id)
     SELECT id, ? FROM roles WHERE code = 'MODERATOR'`,
    [registerRes.body.data.user.id],
  );
  moderator = await login(
    'event.wiring.moderator@example.com',
    'EventWiringModerator!Fixture2024',
  );

  const [[partnerRow]] = await pool.query(
    "SELECT id FROM partners WHERE slug = 'yerevan-boutique-hospitality'",
  );
  partnerId = partnerRow.id;
  // These tests are about the owner and the guest; what a Manager is told is
  // in managerBookingNotifications.test.js.
  await endAssignmentsOfCompany(partnerId);
  const [[language]] = await pool.query(
    "SELECT id FROM languages WHERE code = 'en'",
  );
  languageId = language.id;
}, 90_000);

afterAll(async () => {
  await closeMysqlPool();
  await closeRedisConnection();
});

describe('Domain event -> notification wiring', () => {
  test('booking.created notifies the partner owner (vendor)', async () => {
    const { unitId } = await publishListing('Booking Created Listing');
    await createBooking(unitId, '2027-03-01', '2027-03-03');

    const vendorTypes = await latestNotificationTypes(vendor.accessToken);
    expect(vendorTypes).toContain('booking.created');
  });

  test('a new booking gives the customer one "request received" and the partner one "new booking", an email each', async () => {
    const { listingId, unitId } = await publishListing('Requested Listing');
    const bookingId = await createBooking(unitId, '2027-03-05', '2027-03-07');

    expect(await findBookingStatusCode(bookingId)).toBe('PENDING_VENDOR');
    const rows = await notificationsOfBooking(bookingId);
    expect(rows.map((row) => [row.event_type, row.email, row.emails])).toEqual([
      ['booking.created', DEV_CREDENTIALS.vendor.email, 1],
      ['booking.requested', DEV_CREDENTIALS.customer.email, 1],
    ]);
    expect(rows[1].payload).toEqual({
      bookingReference: expect.any(String),
      listingId,
      bookingTypeCode: expect.any(String),
      items: [
        expect.objectContaining({
          unitType: 'HOTEL_ROOM',
          dateFrom: '2027-03-05',
          dateTo: '2027-03-07',
          quantity: 1,
        }),
      ],
      totalAmount: '10000.00',
      currency: 'AMD',
      displayTotalAmount: null,
      displayCurrency: null,
      optionalSelections: [],
    });
    expect(JSON.stringify(rows[1].payload)).not.toMatch(/Ada|example\.com/);
  });

  test('the answer of the partner comes as its own message, and the request is not repeated', async () => {
    const { unitId } = await publishListing('Answered Listing');
    const bookingId = await createBooking(unitId, '2027-03-14', '2027-03-16');
    await request(app)
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);

    expect(await findBookingStatusCode(bookingId)).toBe('CONFIRMED');
    const rows = await notificationsOfBooking(bookingId);
    expect(rows.map((row) => row.event_type)).toEqual([
      'booking.created',
      'booking.requested',
      'booking.confirmed',
    ]);
  });

  test('an owner who books their own listing gets both messages', async () => {
    const { unitId } = await publishListing('Own Listing');
    const bookingId = await createBooking(
      unitId,
      '2027-03-17',
      '2027-03-19',
      vendor,
    );
    const rows = await notificationsOfBooking(bookingId);
    expect(rows.map((row) => [row.event_type, row.email])).toEqual([
      ['booking.created', DEV_CREDENTIALS.vendor.email],
      ['booking.requested', DEV_CREDENTIALS.vendor.email],
    ]);
  });

  describe('a request the partner did not answer in time', () => {
    const sweep = () => sweepPendingVendorBookings(services.bookingService);

    test('tells the customer once, by notice and email, however often the sweep runs', async () => {
      const { listingId, unitId } = await publishListing('Expired Listing');
      const bookingId = await createBooking(unitId, '2027-04-01', '2027-04-03');
      await ageBookingRequest(bookingId);

      await Promise.all([sweep(), sweep()]);
      await sweep();

      const rows = await notificationsOfBooking(bookingId);
      expect(
        rows.map((row) => [row.event_type, row.email, row.emails]),
      ).toEqual([
        ['booking.created', DEV_CREDENTIALS.vendor.email, 1],
        ['booking.requested', DEV_CREDENTIALS.customer.email, 1],
        ['booking.expired', DEV_CREDENTIALS.customer.email, 1],
      ]);
      expect(rows[2].payload).toEqual({
        bookingReference: rows[1].payload.bookingReference,
        listingId,
        bookingTypeCode: rows[1].payload.bookingTypeCode,
        items: rows[1].payload.items,
      });
      const [notice] = await latestNotifications(customer.accessToken);
      expect(notice).toMatchObject({
        event_type: 'booking.expired',
        resource_id: bookingId,
      });
    });

    test.each([
      ['en', 'Booking request expired – not confirmed', '2027-04-05'],
      [
        'hy',
        'Ամրագրման հայտի ժամկետը լրացել է – ամրագրումը չի հաստատվել',
        '2027-04-08',
      ],
      [
        'ru',
        'Срок запроса на бронирование истёк – бронирование не подтверждено',
        '2027-04-11',
      ],
    ])(
      'the email in %s names the booking, and "awaiting confirmation" is not sent late',
      async (locale, subject, dateFrom) => {
        const dateTo = dateFrom.replace(/\d\d$/, (day) =>
          String(Number(day) + 1).padStart(2, '0'),
        );
        const { unitId } = await publishListing('Expired Email Listing');
        const bookingId = await createBooking(unitId, dateFrom, dateTo);
        await ageBookingRequest(bookingId);
        await sweep();
        const [, { payload }] = await notificationsOfBooking(bookingId);

        const { status, sent } = await sendEmailOfBooking(
          bookingId,
          'booking.expired',
          locale,
        );
        expect(status).toBe('SENT');
        expect(sent).toEqual([
          expect.objectContaining({
            subject,
            to: DEV_CREDENTIALS.customer.email,
          }),
        ]);
        [
          payload.bookingReference,
          'Expired Email Listing',
          dateFrom,
          dateTo,
          `/${locale}/account/bookings/${bookingId}`,
        ].forEach((detail) => expect(sent[0].body).toContain(detail));

        expect(
          await sendEmailOfBooking(bookingId, 'booking.requested', locale),
        ).toEqual({ status: 'OBSOLETE', sent: [] });
      },
    );
  });

  test('there is no status for a booking that does not exist', async () => {
    expect(await findBookingStatusCode(0)).toBeNull();
  });

  test('booking.confirmed and booking.completed notify the customer', async () => {
    const { unitId } = await publishListing('Booking Lifecycle Listing');
    const bookingId = await createBooking(unitId, '2027-03-10', '2027-03-12');

    await request(app)
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    let customerTypes = await latestNotificationTypes(customer.accessToken);
    expect(customerTypes).toContain('booking.confirmed');

    await request(app)
      .post(`/api/v1/bookings/${bookingId}/complete`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    customerTypes = await latestNotificationTypes(customer.accessToken);
    expect(customerTypes).toContain('booking.completed');

    const submitRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ bookingId, rating: 5, title: 'Great stay' });
    expect(submitRes.status).toBe(201);
    const vendorTypes = await latestNotificationTypes(vendor.accessToken);
    expect(vendorTypes).toContain('review.submitted');
  });

  test('booking.rejected notifies the customer', async () => {
    const { unitId } = await publishListing('Booking Rejected Listing');
    const bookingId = await createBooking(unitId, '2027-03-20', '2027-03-22');

    await request(app)
      .post(`/api/v1/bookings/${bookingId}/reject`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ reason: 'Fully booked elsewhere.' });

    const customerTypes = await latestNotificationTypes(customer.accessToken);
    expect(customerTypes).toContain('booking.rejected');
  });

  test('booking.cancelled by the customer notifies the partner owner', async () => {
    const { unitId } = await publishListing('Booking Cancelled Listing');
    const bookingId = await createBooking(unitId, '2027-04-01', '2027-04-03');
    // Only a CONFIRMED booking can be customer-cancelled
    // (bookingStatusTransitions.js — PENDING_VENDOR has no direct path to
    // CANCELLED_BY_CUSTOMER).
    await request(app)
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);

    await request(app)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ reason: 'Change of plans.' });

    const vendorTypes = await latestNotificationTypes(vendor.accessToken);
    expect(vendorTypes).toContain('booking.cancelled');
  });

  test('favorite.added notifies the partner owner', async () => {
    const { listingId } = await publishListing('Favoritable Wiring Listing');

    await request(app)
      .post('/api/v1/favorites')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ listingId });

    const vendorTypes = await latestNotificationTypes(vendor.accessToken);
    expect(vendorTypes).toContain('favorite.added');
  });

  test('partner.approved notifies the partner owner', async () => {
    await request(app)
      .patch(`/api/v1/partners/admin/${partnerId}/verification-status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'REJECTED', reviewNote: 'Wrong address.' });
    await request(app)
      .patch(`/api/v1/partners/admin/${partnerId}/verification-status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'APPROVED' });

    const vendorTypes = await latestNotificationTypes(vendor.accessToken);
    expect(vendorTypes).toContain('partner.approved');
  });

  test('message.sent notifies every other participant, not the sender', async () => {
    const pool = getMysqlPool();
    const [[vendorRow]] = await pool.query(
      'SELECT id FROM users WHERE email = ?',
      [DEV_CREDENTIALS.vendor.email],
    );

    // Phase 1.7: opened along a real relationship — the customer asks the
    // vendor's company about one of its published listings.
    const conversationRes = await openListingConversation(
      customer.accessToken,
      {
        vendorToken: vendor.accessToken,
        company: await loadDevVendorCompany(),
        participantUserIds: [vendorRow.id],
      },
    );
    const conversationId = conversationRes.body.data.id;

    await request(app)
      .post(`/api/v1/messaging/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ body: 'Is this still available?' });

    const vendorTypes = await latestNotificationTypes(vendor.accessToken);
    expect(vendorTypes).toContain('message.sent');

    // `customer` and `vendor` are shared, statically-seeded demo accounts
    // reused across every integration test file in this --runInBand run,
    // so their notification history isn't private to this test — scope
    // the "sender excluded" assertion to THIS conversation's message.sent
    // notifications specifically, not the account's entire recent history
    // (which may legitimately contain an unrelated message.sent from a
    // different conversation exercised by another test file earlier in
    // the run).
    const customerNotifications = await latestNotifications(
      customer.accessToken,
    );
    const customerMessageSentForThisConversation = customerNotifications.filter(
      (row) =>
        row.event_type === 'message.sent' &&
        row.payload?.conversationId === conversationId,
    );
    expect(customerMessageSentForThisConversation).toHaveLength(0);
  });

  test('listing.approved and listing.rejected notify the partner owner', async () => {
    const { listingId } = await publishListing('Moderation Wiring Listing');

    await request(app)
      .patch(`/api/v1/listings/admin/${listingId}/moderation-status`)
      .set('Authorization', `Bearer ${moderator.accessToken}`)
      .send({ status: 'REJECTED', notes: 'Missing photos.' });
    let vendorTypes = await latestNotificationTypes(vendor.accessToken);
    expect(vendorTypes).toContain('listing.rejected');

    // Step M2B: REJECTED on a PUBLISHED listing moves it to UNPUBLISHED,
    // and APPROVED is only a legal decision from PENDING_REVIEW (or an
    // already-PUBLISHED listing) — resubmit for review before the
    // Moderator can approve it again.
    await request(app)
      .post(`/api/v1/listings/${listingId}/submit-for-review`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ publicationPeriodDays: 90 });
    await request(app)
      .patch(`/api/v1/listings/admin/${listingId}/moderation-status`)
      .set('Authorization', `Bearer ${moderator.accessToken}`)
      .send({ status: 'APPROVED' });
    vendorTypes = await latestNotificationTypes(vendor.accessToken);
    expect(vendorTypes).toContain('listing.approved');
  });

  // Phase 17 (Inventory & Connectivity): only sync failure/conflict are
  // wired — a routine successful sync deliberately does NOT notify
  // (spec's "no spam on routine success").
  test('a failed iCal sync (no feedUrl/fixtureIcs configured) notifies the partner owner', async () => {
    const { listingId, unitId } = await publishListing(
      'Ical Failed Sync Listing',
    );

    const connectionRes = await request(app)
      .post('/api/v1/inventory-connections')
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({
        partnerId,
        listingId,
        connectorType: 'ICAL',
        direction: 'IMPORT',
        name: 'Broken iCal feed',
        config: {},
      });
    expect(connectionRes.status).toBe(201);
    await request(app)
      .post(
        `/api/v1/inventory-connections/${connectionRes.body.data.id}/mapping`,
      )
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ bookableUnitId: unitId });

    await request(app)
      .post(`/api/v1/inventory-connections/${connectionRes.body.data.id}/sync`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);

    const vendorTypes = await latestNotificationTypes(vendor.accessToken);
    expect(vendorTypes).toContain('inventory.sync_failed');
  });

  test('a sync with an unmapped resource (conflict) notifies the partner owner', async () => {
    const { listingId } = await publishListing('Ical Conflict Sync Listing');
    const fixtureIcs = `BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:conflict-1@test.com\nDTSTART;VALUE=DATE:20270601\nDTEND;VALUE=DATE:20270603\nSUMMARY:Reserved\nSTATUS:CONFIRMED\nEND:VEVENT\nEND:VCALENDAR`;

    const connectionRes = await request(app)
      .post('/api/v1/inventory-connections')
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({
        partnerId,
        listingId,
        connectorType: 'ICAL',
        direction: 'IMPORT',
        name: 'Unmapped iCal feed',
        config: { fixtureIcs },
      });
    expect(connectionRes.status).toBe(201);
    // Deliberately no mapping set -> AMBIGUOUS_MAPPING conflict.

    await request(app)
      .post(`/api/v1/inventory-connections/${connectionRes.body.data.id}/sync`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);

    const vendorTypes = await latestNotificationTypes(vendor.accessToken);
    expect(vendorTypes).toContain('inventory.sync_conflict');
  });

  // Partner Workspace Final Closeout: a scheduled sweep retries a broken
  // connection every few minutes — before this fix, every single retry
  // created its own `inventory.sync_failed` row even when nothing about
  // the failure had changed. Real ICAL connector, real deterministic
  // failure (no feedUrl/fixtureIcs — see `icalConnector.js`'s own
  // `#readIcsText`), no mocks.
  test('a persistent identical sync failure does not create a new notification on every retry, and recovery/re-failure each notify exactly once', async () => {
    const { listingId, unitId } = await publishListing(
      'Ical Dedup Sync Listing',
    );
    const connectionName = `Dedup iCal feed ${Date.now()}`;

    const connectionRes = await request(app)
      .post('/api/v1/inventory-connections')
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({
        partnerId,
        listingId,
        connectorType: 'ICAL',
        direction: 'IMPORT',
        name: connectionName,
        config: {},
      });
    const connectionId = connectionRes.body.data.id;
    await request(app)
      .post(`/api/v1/inventory-connections/${connectionId}/mapping`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ bookableUnitId: unitId });

    async function countNotificationsOfType(eventType) {
      const rows = await latestNotifications(vendor.accessToken);
      return rows.filter(
        (row) =>
          row.event_type === eventType &&
          row.payload?.connectionName === connectionName,
      ).length;
    }

    // Two consecutive failures with the identical "no feedUrl configured"
    // message must produce exactly one notification, not two.
    await request(app)
      .post(`/api/v1/inventory-connections/${connectionId}/sync`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    await request(app)
      .post(`/api/v1/inventory-connections/${connectionId}/sync`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    expect(await countNotificationsOfType('inventory.sync_failed')).toBe(1);
    expect(await countNotificationsOfType('inventory.sync_recovered')).toBe(0);

    // Fixing the feed and syncing must notify recovery exactly once —
    // and a second, routine successful sync must not add another.
    const validIcs =
      'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:dedup-1@test.com\nDTSTART;VALUE=DATE:20270701\nDTEND;VALUE=DATE:20270702\nSUMMARY:Reserved\nSTATUS:CONFIRMED\nEND:VEVENT\nEND:VCALENDAR';
    await request(app)
      .patch(`/api/v1/inventory-connections/${connectionId}`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ config: { fixtureIcs: validIcs } });
    await request(app)
      .post(`/api/v1/inventory-connections/${connectionId}/sync`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    expect(await countNotificationsOfType('inventory.sync_recovered')).toBe(1);

    await request(app)
      .post(`/api/v1/inventory-connections/${connectionId}/sync`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    expect(await countNotificationsOfType('inventory.sync_recovered')).toBe(1);

    // Breaking it again after a recovery is genuinely new information —
    // a second, distinct `inventory.sync_failed` row must appear.
    await request(app)
      .patch(`/api/v1/inventory-connections/${connectionId}`)
      .set('Authorization', `Bearer ${vendor.accessToken}`)
      .send({ config: {} });
    await request(app)
      .post(`/api/v1/inventory-connections/${connectionId}/sync`)
      .set('Authorization', `Bearer ${vendor.accessToken}`);
    expect(await countNotificationsOfType('inventory.sync_failed')).toBe(2);
  });
});

describe('the title an email gives a listing', () => {
  test('is the recipient’s language, else the default one, else any', async () => {
    const { listingId } = await publishListing('Titled');
    const pool = getMysqlPool();
    const [languages] = await pool.query(
      'SELECT id, code, is_default FROM languages',
    );
    const idOf = (code) => languages.find((row) => row.code === code).id;
    const defaultCode = languages.find((row) => row.is_default === 1).code;
    const otherCode = ['hy', 'ru', 'en'].find((code) => code !== defaultCode);
    const thirdCode = ['hy', 'ru', 'en'].find(
      (code) => code !== defaultCode && code !== otherCode,
    );
    const setTitles = async (titles) => {
      await pool.query(
        'DELETE FROM listing_translations WHERE listing_id = ?',
        [listingId],
      );
      await Promise.all(
        Object.entries(titles).map(([code, title]) =>
          pool.query(
            'INSERT INTO listing_translations (listing_id, language_id, title) VALUES (?, ?, ?)',
            [listingId, idOf(code), title],
          ),
        ),
      );
    };

    await setTitles({ [defaultCode]: 'Default', [otherCode]: 'Other' });
    expect(await findListingTitle(listingId, otherCode)).toBe('Other');
    expect(await findListingTitle(listingId, thirdCode)).toBe('Default');
    await setTitles({ [otherCode]: 'Other' });
    expect(await findListingTitle(listingId, thirdCode)).toBe('Other');
    await setTitles({});
    expect(await findListingTitle(listingId, otherCode)).toBeNull();
  });
});

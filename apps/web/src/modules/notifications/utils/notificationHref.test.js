import { describe, test, expect } from 'vitest';
import notificationHref from './notificationHref.js';

const booking = (type, payload = {}) => ({
  event_type: type,
  resource_type: 'booking',
  resource_id: 42,
  payload,
});
const href = (notification, audience) =>
  notificationHref(notification, audience, 'en');

describe('notificationHref', () => {
  test.each([
    'booking.requested',
    'booking.confirmed',
    'booking.rejected',
    'booking.expired',
    'booking.completed',
  ])("opens the %s of a customer's own booking in their account", (type) => {
    expect(href(booking(type), 'customer')).toBe('/en/account/bookings/42');
  });

  test('opens what a customer is told as a company in the Partner Workspace', () => {
    expect(href(booking('booking.created'), 'customer')).toBe(
      '/en/partner/bookings/42',
    );
    const cancelled = (audience) =>
      href(booking('booking.cancelled', { audience }), 'customer');
    expect(cancelled('partner')).toBe('/en/partner/bookings/42');
    expect(cancelled('account')).toBe('/en/account/bookings/42');
  });

  test('opens the conversation and the review a customer is told about', () => {
    const about = (type, payload) =>
      href({ event_type: type, payload }, 'customer');
    expect(about('message.received', { conversationId: 5 })).toBe(
      '/en/account/messages/5',
    );
    expect(about('review.rejected', { reviewId: 8 })).toBe(
      '/en/account/reviews',
    );
    expect(about('partner.approved', {})).toBeNull();
  });

  test.each([
    ['partner', '/en/partner/bookings/42'],
    ['admin', '/en/admin/bookings/42'],
  ])('opens a booking in the workspace of the %s', (audience, expected) => {
    expect(href(booking('booking.created'), audience)).toBe(expected);
  });

  test('opens what a company owner is told in the Partner Workspace, also when they read it as a manager', () => {
    const rejected = {
      event_type: 'listing.rejected',
      payload: { listingId: 9 },
    };
    expect(href(booking('booking.created'), 'manager')).toBe(
      '/en/partner/bookings/42',
    );
    expect(href(rejected, 'manager')).toBe('/en/partner/listings/9');
  });

  test.each([
    'booking.created',
    'booking.confirmed',
    'booking.rejected',
    'booking.cancelled',
  ])(
    'opens the %s of an assigned company in the Manager Workspace, wherever it is read',
    (type) => {
      const told = booking(type, { audience: 'manager', partnerId: 3 });
      ['customer', 'partner', 'manager', 'admin'].forEach((audience) =>
        expect(href(told, audience)).toBe('/en/manager/bookings/42'),
      );
    },
  );

  test('opens what an employee is told as a guest in their account, as an owner in the Partner Workspace', () => {
    expect(href(booking('booking.confirmed'), 'employee')).toBe(
      '/en/account/bookings/42',
    );
    expect(href(booking('booking.created'), 'employee')).toBe(
      '/en/partner/bookings/42',
    );
  });

  test("opens a manager's own trip in their account", () => {
    expect(href(booking('booking.confirmed'), 'manager')).toBe(
      '/en/account/bookings/42',
    );
  });

  test("opens a partner's own trip in their account, not in the company", () => {
    expect(href(booking('booking.confirmed'), 'partner')).toBe(
      '/en/account/bookings/42',
    );
    const cancelled = (audience) =>
      href(booking('booking.cancelled', { audience }), 'partner');
    expect(cancelled('account')).toBe('/en/account/bookings/42');
    expect(cancelled('partner')).toBe('/en/partner/bookings/42');
  });

  // Phase 03.4: the reader can have several companies.
  test.each([
    ['partner.approved', '/en/partner?company=8'],
    ['partner.suspended', '/en/partner?company=8'],
    ['partner.restored', '/en/partner?company=8'],
    ['partner.rejected', '/en/partner/apply?company=8'],
    ['partner.needs_changes', '/en/partner/apply?company=8'],
    ['manager.company_assigned', '/en/manager?company=8'],
  ])('%s opens the company it is about, wherever it is read', (type, path) => {
    const notification = {
      event_type: type,
      resource_type: 'partner',
      resource_id: 8,
      payload: {},
    };
    ['customer', 'partner', 'employee', 'manager', 'admin'].forEach(
      (audience) => expect(href(notification, audience)).toBe(path),
    );
  });

  test('leads from a payment to its booking', () => {
    const payment = {
      event_type: 'payment.succeeded',
      resource_type: 'payment',
      resource_id: 999,
      payload: { bookingId: 42 },
    };
    expect(href(payment, 'partner')).toBe('/en/partner/bookings/42');
  });

  test('opens the conversation of a message', () => {
    const message = {
      event_type: 'message.sent',
      payload: { conversationId: 5 },
    };
    expect(href(message, 'partner')).toBe('/en/partner/messages/5');
    expect(href(message, 'employee')).toBe('/en/employee/messages/5');
    expect(href(message, 'manager')).toBe('/en/manager/messages/5');
  });

  test.each(['listing.rejected', 'review.submitted', 'advertisement.expired'])(
    'opens the listing %s is about, for its company only',
    (type) => {
      const notification = { event_type: type, payload: { listingId: 9 } };
      expect(href(notification, 'partner')).toBe('/en/partner/listings/9');
      expect(href(notification, 'customer')).toBeNull();
    },
  );

  test('gives no address for a connection: it would not name the company', () => {
    const failed = {
      event_type: 'inventory.sync_failed',
      resource_type: 'inventory_connection',
      resource_id: 3,
      payload: { connectionName: 'Airbnb' },
    };
    expect(href(failed, 'partner')).toBeNull();
  });

  test('opens a reported review where it is decided about, nowhere else', () => {
    const reported = {
      event_type: 'review.reported',
      resource_type: 'review',
      resource_id: 9,
      payload: { reviewId: 9 },
    };
    expect(href(reported, 'moderator')).toBe('/en/moderator/reviews/9');
    expect(href(reported, 'admin')).toBe('/en/admin/reviews/9');
    ['customer', 'partner', 'employee', 'manager'].forEach((audience) =>
      expect(href(reported, audience)).toBeNull(),
    );
  });

  test("opens a moderator's own trip in their account, and no other booking", () => {
    expect(href(booking('booking.confirmed'), 'moderator')).toBe(
      '/en/account/bookings/42',
    );
    expect(href(booking('booking.created'), 'moderator')).toBeNull();
  });
});

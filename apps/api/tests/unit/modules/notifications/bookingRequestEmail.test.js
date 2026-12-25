/**
 * The emails a customer gets for a booking request that was received or has
 * expired: that it is not a confirmed reservation, and the facts each kind of
 * booking has.
 */
import { describe, test, expect } from '@jest/globals';
import { renderEmail } from '../../../../src/modules/notifications/channels/emailTemplates.js';
import {
  summarizeBookingRequest,
  summarizeRequestedItems,
} from '../../../../src/modules/bookings/services/bookingRequestSummary.js';

const ITEM = {
  bookableUnitTypeCode: 'HOTEL_ROOM',
  unitLabel: 'Suite',
  dateFrom: '2030-01-10',
  dateTo: '2030-01-12',
  startTime: null,
  endTime: null,
  pickupLocation: null,
  returnLocation: null,
  quantity: 2,
  guestCount: null,
  bookingMode: 'NIGHTLY',
  guests: [{ fullName: 'Ada Lovelace', documentNumber: 'AN123' }],
  menuSelections: [],
  catalogSelections: [],
};
const BOOKING = {
  listingId: 9,
  bookingTypeCode: 'HOTEL_STAY',
  customerNotes: 'Late arrival',
  guestContactSnapshot: { fullName: 'Ada Lovelace', email: 'ada@example.com' },
  totalAmount: '80000.00',
  currencyCode: 'AMD',
};

function emailOf(item = {}, booking = {}, locale = 'en') {
  return renderEmail(
    'booking.requested',
    {
      ...summarizeBookingRequest({
        ...BOOKING,
        ...booking,
        items: [{ ...ITEM, ...item }],
      }),
      bookingReference: 'BK-7',
      bookingId: 7,
      listingTitle: 'Lake house',
    },
    locale,
  );
}
/** The block of details: after the first empty line, up to the next one. */
const detailsOf = (...args) =>
  emailOf(...args)
    .body.split('\n\n')[1]
    .split('\n');

describe('a request is not a confirmed reservation', () => {
  test.each([
    [
      'en',
      /awaiting confirmation/,
      /is not confirmed yet/,
      'Booking confirmed',
    ],
    [
      'hy',
      /սպասվում է հաստատման/,
      /դեռ հաստատված չէ/,
      'Ամրագրումը հաստատվել է',
    ],
    [
      'ru',
      /ожидает подтверждения/,
      /пока не подтверждено/,
      'Бронирование подтверждено',
    ],
  ])('%s', (locale, subjectSays, bodySays, confirmedSubject) => {
    const { subject, body } = emailOf({}, {}, locale);
    expect(subject).toMatch(subjectSays);
    expect(body).toMatch(bodySays);
    expect(renderEmail('booking.confirmed', {}, locale).subject).toBe(
      confirmedSubject,
    );
    expect(subject).not.toContain(confirmedSubject);
    expect(body).toContain(`/${locale}/account/bookings/7`);
  });
});

describe('the details of each kind of booking', () => {
  test('a stay', () => {
    expect(detailsOf()).toEqual([
      'Listing: Lake house',
      'Booking number: BK-7',
      'Room type: Suite',
      'Check-in: 2030-01-10',
      'Check-out: 2030-01-12',
      'Rooms: 2',
      'Total: 80000.00 AMD',
    ]);
  });

  test('a stay by the hour has a date and hours, and no check-out', () => {
    expect(
      detailsOf({
        bookingMode: 'HOURLY',
        dateTo: '2030-01-10',
        startTime: '10:00',
        endTime: '13:00',
        quantity: 1,
        guestCount: 2,
      }).slice(3, -1),
    ).toEqual([
      'Date: 2030-01-10',
      'Time: 10:00–13:00',
      'Rooms: 1',
      'Guests: 2',
    ]);
  });

  test('a table has guests and costs nothing', () => {
    expect(
      detailsOf(
        {
          bookableUnitTypeCode: 'RESTAURANT_TABLE',
          unitLabel: 'Terrace',
          dateTo: '2030-01-10',
          startTime: '19:00',
          quantity: 1,
          guestCount: 4,
          bookingMode: null,
        },
        { bookingTypeCode: 'RESTAURANT_RESERVATION', totalAmount: '0.00' },
      ).slice(2),
    ).toEqual([
      'Table: Terrace',
      'Date: 2030-01-10',
      'Time: 19:00',
      'Guests: 4',
      'Total: Free reservation — pay at the restaurant',
    ]);
  });

  test('a departure counts people once', () => {
    expect(
      detailsOf({
        bookableUnitTypeCode: 'TOUR_DEPARTURE',
        unitLabel: null,
        dateTo: '2030-01-11',
        quantity: 3,
        guestCount: 3,
        bookingMode: null,
      }).slice(2, -1),
    ).toEqual(['Dates: 2030-01-10 – 2030-01-11', 'Number of people: 3']);
  });

  test('a car has a pickup and a return', () => {
    expect(
      detailsOf({
        bookableUnitTypeCode: 'VEHICLE',
        unitLabel: 'Niva',
        startTime: '09:00',
        endTime: '18:00',
        pickupLocation: 'Yerevan',
        returnLocation: 'Yerevan',
        quantity: 1,
        bookingMode: null,
      }).slice(2, -1),
    ).toEqual([
      'Vehicle: Niva',
      'Pickup: 2030-01-10, 09:00, Yerevan',
      'Return: 2030-01-12, 18:00, Yerevan',
    ]);
  });

  test('the total is named as the customer saw it, then as it is kept', () => {
    const seenIn = (displayCurrencyCode, displayTotalAmount) =>
      detailsOf({}, { displayCurrencyCode, displayTotalAmount }).at(-1);
    expect(seenIn('USD', '205.10')).toBe('Total: 205.10 USD (80000.00 AMD)');
    expect(seenIn('AMD', '80000.00')).toBe('Total: 80000.00 AMD');
  });

  test('requested extras are listed', () => {
    const { body } = emailOf({
      catalogSelections: [
        {
          title: 'Breakfast',
          quantity: 1,
          pricingBasis: 'PER_NIGHT',
          multiplier: 2,
          lineTotalAmount: '6000.00',
          currencyCode: 'AMD',
        },
      ],
    });
    expect(body).toContain('- 1 × Breakfast (per night): 6000.00 AMD');
  });
});

describe('a request that expired', () => {
  const expired = (locale, booking = {}) =>
    renderEmail(
      'booking.expired',
      {
        ...summarizeRequestedItems({ ...BOOKING, items: [ITEM], ...booking }),
        bookingReference: 'BK-7',
        bookingId: 7,
        listingTitle: 'Lake house',
      },
      locale,
    );

  test.each([
    ['en', /expired – not confirmed/, /was not confirmed and you have no/],
    [
      'hy',
      /ժամկետը լրացել է – .*չի հաստատվել/,
      /չի հաստատվել, և դուք ամրագրում չունեք/,
    ],
    ['ru', /истёк – .*не подтверждено/, /не подтверждено, и брони у вас нет/],
  ])(
    'says that nothing was confirmed, in %s',
    (locale, subjectSays, bodySays) => {
      const { subject, body } = expired(locale);
      expect(subject).toMatch(subjectSays);
      expect(body).toMatch(bodySays);
      expect(body).toContain(`/${locale}/account/bookings/7`);
    },
  );

  test('names the booking and the dates, and no price or extras', () => {
    const { body } = expired('en', {
      bookingTypeCode: 'RESTAURANT_RESERVATION',
      totalAmount: '0.00',
    });
    expect(body.split('\n\n')[1].split('\n')).toEqual([
      'Listing: Lake house',
      'Booking number: BK-7',
      'Room type: Suite',
      'Check-in: 2030-01-10',
      'Check-out: 2030-01-12',
      'Rooms: 2',
    ]);
    expect(body).not.toMatch(/AMD|pay|total/i);
  });
});

test('names, documents, contact details and notes stay out of it', () => {
  const summary = JSON.stringify(
    summarizeBookingRequest({ ...BOOKING, items: [ITEM] }),
  );
  expect(summary).not.toMatch(/Ada|AN123|example\.com|Late arrival/);
});

test.each(['hy', 'ru'])('no English label is left in %s', (locale) => {
  const units = ['HOTEL_ROOM', 'RESTAURANT_TABLE', 'TOUR_DEPARTURE', 'VEHICLE'];
  units.forEach((bookableUnitTypeCode) => {
    const labels = detailsOf(
      { bookableUnitTypeCode, startTime: '09:00', guestCount: 2 },
      {},
      locale,
    ).map((line) => line.split(':')[0]);
    labels.forEach((label) => expect(label).not.toMatch(/[A-Za-z]/));
  });
});

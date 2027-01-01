import { describe, expect, test } from 'vitest';
import {
  describeBooked,
  handoverPlace,
  phaseKey,
  phaseTime,
} from './scheduleRow.js';

const ITEM = {
  unit_label: 'Double room',
  bookable_unit_type: 'HOTEL_ROOM',
  quantity: 1,
  guest_count: null,
  start_time: null,
  end_time: null,
  pickup_location: null,
  return_location: null,
};
const booking = (fields = {}, item = {}) => ({
  booking_type: 'HOTEL_ROOM_BOOKING',
  booking_reference: 'BK-1',
  listing_title: 'Ararat Hotel',
  phase: 'STARTS',
  date_from: '2026-08-10',
  date_to: '2026-08-12',
  items: [{ ...ITEM, ...item }],
  ...fields,
});
const t = (key, values = {}) =>
  [key.split('.').pop(), ...Object.values(values)].join(':');

describe('phaseKey', () => {
  test.each([
    ['HOTEL_ROOM_BOOKING', 'stay'],
    ['PROPERTY_BOOKING', 'stay'],
    ['CAR_RENTAL_BOOKING', 'rental'],
    ['RESTAURANT_RESERVATION', 'table'],
    ['TOUR_BOOKING', 'visit'],
    ['ATTRACTION_BOOKING', 'visit'],
  ])('%s speaks of a %s', (type, kind) => {
    expect(phaseKey(booking({ booking_type: type, phase: 'ENDS' }))).toBe(
      `employee.schedule.phases.${kind}.ENDS`,
    );
  });
});

describe('phaseTime', () => {
  const HOURS = { start_time: '09:30:00', end_time: '14:30:00' };

  test.each([
    [
      'both hours of a booking for one day',
      'STARTS',
      '2026-08-10',
      '09:30–14:30',
    ],
    [
      'only the start when it ends another day',
      'STARTS',
      '2026-08-12',
      '09:30',
    ],
    ['only the end on its last day', 'ENDS', '2026-08-12', '14:30'],
    ['nothing on the days between', 'CONTINUES', '2026-08-12', null],
  ])('gives %s', (_, phase, dateTo, expected) => {
    expect(phaseTime(booking({ phase, date_to: dateTo }, HOURS))).toBe(
      expected,
    );
  });

  test.each(['STARTS', 'ENDS'])('gives none without hours: %s', (phase) => {
    expect(phaseTime(booking({ phase }))).toBeNull();
  });

  test('gives none for a booking without a unit', () => {
    expect(phaseTime(booking({ items: [] }))).toBeNull();
  });
});

describe('describeBooked', () => {
  test('names the listing, the unit and how many of it', () => {
    expect(describeBooked(t, booking(), String)).toBe(
      'Ararat Hotel · Double room',
    );
    expect(describeBooked(t, booking({}, { quantity: 2 }), String)).toBe(
      'Ararat Hotel · several:Double room:2',
    );
  });

  test('counts the guests of a table, and the people of a departure once', () => {
    expect(describeBooked(t, booking({}, { guest_count: 4 }), String)).toBe(
      'Ararat Hotel · Double room · people:people:4',
    );
    expect(
      describeBooked(
        t,
        booking({}, { bookable_unit_type: 'TOUR_DEPARTURE', quantity: 3 }),
        String,
      ),
    ).toBe('Ararat Hotel · Double room · people:people:3');
  });

  test('falls back to the number of the booking', () => {
    expect(
      describeBooked(t, booking({ listing_title: null, items: [] }), String),
    ).toBe('BK-1');
  });
});

describe('handoverPlace', () => {
  const CAR = { pickup_location: 'Airport', return_location: 'Office' };

  test.each([
    ['STARTS', 'Airport'],
    ['ENDS', 'Office'],
    ['CONTINUES', null],
  ])('on the day it %s: %s', (phase, place) => {
    expect(handoverPlace(booking({ phase }, CAR))).toBe(place);
  });

  test('is not made up', () => {
    expect(handoverPlace(booking())).toBeNull();
    expect(handoverPlace(booking({ phase: 'ENDS', items: [] }))).toBeNull();
  });
});

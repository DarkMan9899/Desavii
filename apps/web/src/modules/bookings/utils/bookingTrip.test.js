import { describe, test, expect } from 'vitest';
import { formatTripDays, toTripSummary } from './bookingTrip.js';

const day = (value) => `[${value}]`;

describe('toTripSummary', () => {
  test('spans every item, whichever comes first', () => {
    const summary = toTripSummary({
      id: 7,
      items: [
        {
          bookable_unit_type: 'HOTEL_ROOM',
          start_time: '14:00',
          end_time: null,
          date_from: '2026-08-05',
          date_to: '2026-08-07',
        },
        { date_from: '2026-08-02', date_to: '2026-08-09' },
      ],
    });
    expect(summary).toMatchObject({
      id: 7,
      bookable_unit_type: 'HOTEL_ROOM',
      start_time: '14:00',
      date_from: '2026-08-02',
      date_to: '2026-08-09',
    });
  });

  test('a booking without items has no days', () => {
    expect(toTripSummary({ items: [] }).date_from).toBeUndefined();
  });
});

describe('formatTripDays', () => {
  test.each([
    [{ date_from: 'a', date_to: 'b' }, '[a] – [b]'],
    [{ date_from: 'a', date_to: 'a' }, '[a]'],
    [{ date_from: 'a', date_to: null }, '[a]'],
  ])('%o -> %s', (trip, expected) => {
    expect(formatTripDays(trip, day)).toBe(expected);
  });
});

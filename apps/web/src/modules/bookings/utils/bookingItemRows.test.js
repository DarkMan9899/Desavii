import { describe, test, expect } from 'vitest';
import { bookingItemRows } from './bookingItemRows.js';

const t = (key) => key.replace(/^bookings\.(detail\.)?/, '');
const BOOKING = { booking_type: 'PROPERTY_BOOKING' };
const ITEM = {
  bookable_unit_type: 'PROPERTY_UNIT',
  unit_label: 'Whole house',
  date_from: '2026-08-01',
  date_to: '2026-08-02',
  quantity: 1,
  guests: [{ id: 1 }, { id: 2 }],
};
const rows = (options, item = {}) =>
  Object.fromEntries(
    bookingItemRows(
      t,
      BOOKING,
      { ...ITEM, ...item },
      (day) => day,
      options,
    ).map(({ label, value }) => [label, value]),
  );

describe('bookingItemRows', () => {
  test('the company also reads the quantity and how many guests are named', () => {
    expect(rows()).toEqual({
      'unitLabels.PROPERTY_UNIT': 'Whole house',
      'dateRangeLabel.checkInOut': '2026-08-01 – 2026-08-02',
      nights: 1,
      quantity: 1,
      guests: 2,
    });
  });

  test('the guest does not: one house goes without saying', () => {
    expect(rows({ isForGuest: true })).toEqual({
      'unitLabels.PROPERTY_UNIT': 'Whole house',
      'dateRangeLabel.checkInOut': '2026-08-01 – 2026-08-02',
      nights: 1,
    });
  });

  test('the guest is told when it is more than one', () => {
    expect(rows({ isForGuest: true }, { quantity: 2 }).quantity).toBe(2);
  });

  test('only the guest reads a rental by its two ends', () => {
    const car = { bookable_unit_type: 'VEHICLE', start_time: '10:00' };
    expect(rows({ isForGuest: true }, car)).toMatchObject({
      pickup: '2026-08-01 · 10:00',
      return: '2026-08-02',
    });
    expect(rows({}, car)).not.toHaveProperty('pickup');
  });
});

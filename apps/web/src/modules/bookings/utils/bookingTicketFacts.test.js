import { describe, test, expect } from 'vitest';
import { bookingDuration, bookingTicketFacts } from './bookingTicketFacts.js';

const t = (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key);

describe('bookingTicketFacts', () => {
  test('leaves out what the booking does not have', () => {
    expect(bookingTicketFacts(t, {})).toEqual([]);
  });

  test('a stay: its room and guests, dishes and extras asked for ahead', () => {
    expect(
      bookingTicketFacts(t, {
        bookable_unit_type: 'HOTEL_ROOM',
        unit_label: 'Suite',
        guest_count: 2,
        has_menu_preorder: true,
        has_extras: true,
      }),
    ).toEqual([
      { id: 'unit', text: 'Suite' },
      { id: 'people', text: 'bookings.detail.guests: 2' },
      { id: 'menu', text: 'bookings.ticket.withMenu' },
      { id: 'extras', text: 'bookings.ticket.withExtras' },
    ]);
  });

  test('a departure counts its people under the name of its category', () => {
    expect(
      bookingTicketFacts(t, {
        bookable_unit_type: 'TOUR_DEPARTURE',
        listing_category_slug: 'attractions',
        quantity: 4,
      }),
    ).toEqual([{ id: 'people', text: 'bookings.departurePeople.visitors: 4' }]);
  });

  test('more than one item is said next to the first', () => {
    const [unit] = bookingTicketFacts(t, {
      unit_label: 'Suite',
      item_count: 3,
    });
    expect(unit.text).toBe('Suite bookings.ticket.moreItems:{"count":2}');
  });
});

describe('bookingDuration', () => {
  test('nights for a stay, hours for the rest, nothing when neither', () => {
    const days = { date_from: '2026-08-01', date_to: '2026-08-03' };
    expect(
      bookingDuration(t, { ...days, bookable_unit_type: 'HOTEL_ROOM' }),
    ).toBe('bookings.ticket.nights:{"count":2}');
    expect(
      bookingDuration(t, {
        ...days,
        bookable_unit_type: 'TOUR_DEPARTURE',
        start_time: '09:00:00',
        end_time: '11:30:00',
      }),
    ).toBe('09:00–11:30');
    expect(
      bookingDuration(t, { ...days, bookable_unit_type: 'VEHICLE' }),
    ).toBeNull();
  });
});

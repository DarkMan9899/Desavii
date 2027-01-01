/** Bookings of a day as `GET /partners/:id/schedule` returns them. */

export const TODAY = '2026-08-10';

export const scheduled = (id, fields = {}, item = {}) => ({
  id,
  booking_reference: `BK-${id}`,
  booking_type: 'HOTEL_ROOM_BOOKING',
  listing_id: 12,
  listing_title: 'Ararat Hotel',
  customer_display_name: `Guest ${id}`,
  date_from: TODAY,
  date_to: '2026-08-12',
  start_time: null,
  requested_at: '2026-08-09T10:00:00.000Z',
  status: 'CONFIRMED',
  phase: 'STARTS',
  items: [
    {
      id,
      unit_label: 'Double room',
      bookable_unit_type: 'HOTEL_ROOM',
      quantity: 1,
      guest_count: null,
      start_time: null,
      end_time: null,
      pickup_location: null,
      return_location: null,
      ...item,
    },
  ],
  ...fields,
});

export const scheduleOf = (bookings, date = TODAY) => ({
  today: TODAY,
  date,
  total: bookings.length,
  bookings,
});

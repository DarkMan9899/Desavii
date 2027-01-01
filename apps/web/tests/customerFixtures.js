/** A row of the customer's `GET /bookings`. */

export default function customerBookingRow(changes = {}) {
  return {
    id: 1,
    booking_reference: 'BK-1',
    status: 'CONFIRMED',
    currency: 'AMD',
    total_amount: '85000.00',
    listing_id: 5,
    listing_title: 'Sunset Ridge Villa',
    listing_category_slug: 'hotels',
    listing_cover_url: null,
    partner_display_name: 'Ararat Travel',
    bookable_unit_type: 'HOTEL_ROOM',
    unit_label: 'Deluxe Suite',
    date_from: '2099-08-01',
    date_to: '2099-08-04',
    item_count: 1,
    guest_count: 2,
    ...changes,
  };
}

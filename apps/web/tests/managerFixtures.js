/** What `GET /managers/mine/…` answers for a manager of two companies. */

export const ARARAT = {
  partner_id: 3,
  display_name: 'Ararat Travel',
  slug: 'ararat-travel',
  role: 'MANAGER',
  verification_status: 'APPROVED',
};
export const SOUTH = {
  partner_id: 4,
  display_name: 'South Tours',
  slug: 'south-tours',
  role: 'MANAGER',
  verification_status: 'PENDING',
};

const HOUR_MS = 60 * 60 * 1000;
// Half an hour over, so that a slow run still counts three full hours.
const HOURS_LEFT = 3.5;
const ANSWER_BY = new Date(Date.now() + HOURS_LEFT * HOUR_MS).toISOString();

const summary = (company, fields) => ({
  id: company.partner_id * 10,
  logo_url: null,
  assigned_at: '2026-08-01T10:00:00.000Z',
  ...company,
  ...fields,
});

export const MANAGER_DASHBOARD = {
  today: '2026-08-10',
  counts: {
    companies: 2,
    pending_requests: 7,
    bookings_today: 1,
    upcoming_bookings: 5,
    listings_need_attention: 2,
    units: 20,
    units_unavailable_today: 6,
  },
  listings_created_count: 9,
  pending: {
    total: 7,
    items: [
      {
        id: 41,
        booking_reference: 'BK-41',
        listing_id: 12,
        listing_title: 'Sevan Tour',
        customer_display_name: 'Ani Sargsyan',
        partner_id: 4,
        company_name: 'South Tours',
        date_from: '2026-08-20',
        date_to: '2026-08-22',
        start_time: null,
        requested_at: '2026-08-09T10:00:00.000Z',
        answer_by: ANSWER_BY,
      },
    ],
  },
  companies: [
    summary(ARARAT, {
      bookings: { pending: 0, answer_by: null, today: 1, upcoming: 2 },
      listings: { by_status: { PUBLISHED: 4, DRAFT: 1 }, need_attention: 0 },
      availability: { units: 12, unavailable_today: 6 },
    }),
    summary(SOUTH, {
      bookings: { pending: 7, answer_by: ANSWER_BY, today: 0, upcoming: 3 },
      listings: { by_status: { PUBLISHED: 3 }, need_attention: 2 },
      availability: { units: 8, unavailable_today: 0 },
    }),
  ],
};

export const MANAGER_ANALYTICS = {
  total: 11,
  by_company: [
    {
      partner_id: 4,
      display_name: 'South Tours',
      booking_count: 8,
      accepted_booking_count: 5,
    },
    {
      partner_id: 3,
      display_name: 'Ararat Travel',
      booking_count: 3,
      accepted_booking_count: 0,
    },
  ],
  bookings_by_status: [
    { status_code: 'CONFIRMED', total: 5 },
    { status_code: 'PENDING_VENDOR', total: 6 },
  ],
  by_listing: [
    { listing_id: 12, partner_id: 4, title: 'Sevan Tour', booking_count: 8 },
    { listing_id: 13, partner_id: 3, title: null, booking_count: 3 },
  ],
  booking_value_by_currency: [
    { currency_code: 'AMD', total: 90000, average: 30000, sample_size: 3 },
    { currency_code: 'USD', total: 200, average: 100, sample_size: 2 },
  ],
};

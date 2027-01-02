/**
 * A real booking request, made through the same hold and booking endpoints
 * the checkout calls. Shared by the payments specs and those about what a
 * platform manager is told.
 */

const API_BASE_URL = 'http://localhost:4000/api/v1';

// A reliably high-capacity, always-available unit — never depleted by
// other specs (inventory.spec.js's own capacity-consuming flows use the
// tour/fleet/guide fixtures, never this hotel).
const HOTEL = {
  slug: 'demo-vendor-boutique-yerevan-hotel',
  roomLabel: 'Standard Room',
};

// A per-process salt (mirrors `inventory.spec.js`'s identical fix) so
// repeated runs land on different dates instead of repeatedly booking
// the same day — confirmed: without this, a handful of successive local
// runs exhausted the Standard Room's 5-unit capacity for one fixed date,
// reintroducing the exact finite-resource problem this helper exists to
// avoid, just self-inflicted instead of seed-inflicted.
const RUN_SALT_DAYS = Date.now() % 200;

function futureISO(daysFromNow) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + daysFromNow + RUN_SALT_DAYS);
  return d.toISOString().slice(0, 10);
}

async function dataOf(response, what) {
  if (!response.ok()) {
    throw new Error(
      `${what} failed: ${response.status()} ${await response.text()}`,
    );
  }
  return (await response.json()).data;
}

/** @returns {Promise<{id: number, slug: string}>} the hotel that is booked */
export async function findBookableHotel(request, { slug } = HOTEL) {
  const results = await dataOf(
    await request.get(
      `${API_BASE_URL}/search?keyword=${encodeURIComponent(slug)}`,
    ),
    'Searching for the hotel',
  );
  const listing = results.find((result) => result.slug === slug);
  if (!listing) {
    throw new Error(`Fixture listing "${slug}" not found via search.`);
  }
  return listing;
}

/**
 * Asks for one night in the hotel.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {{accessToken: string, guest: {fullName: string, email: string},
 *   daysAhead: number, hotel?: {slug: string, roomLabel: string}}} options
 *   `hotel` for a spec whose requests must not reach the company, and its
 *   manager, whose messages another spec reads at the same time
 * @returns {Promise<object>} the booking, waiting for the company's answer
 */
export async function requestHotelNight(
  request,
  { accessToken, guest, daysAhead, hotel = HOTEL },
) {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const listing = await findBookableHotel(request, hotel);
  const units = await dataOf(
    await request.get(`${API_BASE_URL}/availability/${listing.id}/units`),
    'Reading the rooms',
  );
  const unit = units.find(({ unit_label: label }) => label === hotel.roomLabel);
  if (!unit) {
    throw new Error(`"${hotel.roomLabel}" not found on listing ${listing.id}.`);
  }

  const holdBatch = await dataOf(
    await request.post(`${API_BASE_URL}/booking-holds`, {
      headers,
      data: {
        items: [
          {
            bookableUnitId: unit.id,
            dateFrom: futureISO(daysAhead),
            dateTo: futureISO(daysAhead + 1),
            quantity: 1,
          },
        ],
      },
    }),
    'Creating a reservation hold',
  );
  const { hold_ids: holdIds, quote } = holdBatch.items[0];
  return dataOf(
    await request.post(`${API_BASE_URL}/bookings`, {
      headers,
      data: {
        items: [
          {
            holdIds,
            guests: [{ fullName: guest.fullName }],
            // Step L6.2H4: the customer accepts the hold's server quote.
            expectedTotalAmount: quote.total_amount,
            expectedCurrency: quote.currency,
          },
        ],
        guestContactSnapshot: guest,
      },
    }),
    'Creating the booking',
  );
}

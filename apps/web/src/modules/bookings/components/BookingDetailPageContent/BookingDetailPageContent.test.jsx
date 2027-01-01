import { describe, test, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import renderAccountPage, {
  address,
  fact,
} from '../../../../../tests/renderAccountPage.jsx';
import BookingDetailPageContent from './BookingDetailPageContent.jsx';
import {
  cancelBooking,
  getBooking,
  getBookingHistory,
} from '../../../../api/bookings.js';
import { getListing } from '../../../../api/listings.js';
import { createConversation } from '../../../../api/messaging.js';
import { getReviewForBooking } from '../../../../api/reviews.js';
import { BOOKING_STATUS_KEYS } from '../../constants/bookingStatuses.js';

vi.mock('../../../../api/bookings.js');
vi.mock('../../../../api/listings.js');
vi.mock('../../../../api/messaging.js');
vi.mock('../../../../api/reviews.js');
vi.mock('../../../ai/index.js', () => ({ AskAiButton: () => null }));
vi.mock('../../../payments/index.js', () => ({
  BookingPaymentSection: () => null,
}));

const texts = hy.bookings.detail;

const ITEM = {
  id: 1,
  bookable_unit_type: 'HOTEL_ROOM',
  unit_label: 'Deluxe Suite',
  date_from: '2026-08-01',
  date_to: '2026-08-04',
  quantity: 1,
  unit_price_amount: '85000.00',
  guests: [],
};

const BOOKING = {
  id: 7,
  booking_reference: 'BK-20260101-ABCDEF23',
  booking_type: 'HOTEL_ROOM_BOOKING',
  status: 'CONFIRMED',
  currency: 'AMD',
  total_amount: '85000.00',
  customer_notes: null,
  cancellation_reason: null,
  partner_owner_user_id: 42,
  partner_display_name: 'Ararat Travel',
  listing_id: 1,
  listing_title: 'Sunset Ridge Villa',
  listing_slug: 'sunset-ridge-villa',
  listing_is_public: true,
  listing_category_slug: 'hotels',
  listing_cover_url: null,
  answer_by: null,
  guest_contact_snapshot: {
    fullName: 'Ana Smith',
    email: 'ana@example.com',
    phone: '+37411000000',
  },
  items: [ITEM],
};

const CANCEL = { name: texts.cancelAction };
const WRITE = { name: texts.messagePartnerAction };

async function renderBooking(changes = {}) {
  getBooking.mockResolvedValue({ data: { ...BOOKING, ...changes } });
  renderAccountPage(<BookingDetailPageContent />, {
    path: '/bookings/:id',
    url: '/bookings/7',
  });
  await screen.findByRole('heading', {
    level: 1,
    name: changes.listing_title ?? BOOKING.listing_title,
  });
}

const renderItem = (item, changes = {}) =>
  renderBooking({ ...changes, items: [{ ...ITEM, ...item }] });

describe('BookingDetailPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getBookingHistory.mockResolvedValue({
      data: [
        {
          id: 1,
          to_status: 'PENDING_VENDOR',
          changed_at: '2026-07-01T08:00:00Z',
        },
        { id: 2, to_status: 'CONFIRMED', changed_at: '2026-07-02T08:00:00Z' },
      ],
    });
    getListing.mockResolvedValue({
      data: {
        id: 1,
        category_ids: [],
        location: {
          city_name: 'Yerevan',
          address_line: '5 Abovyan St',
          name_translations: [
            { language_code: 'hy', city_name: 'Երևան' },
            { language_code: 'ru', city_name: 'Ереван' },
          ],
        },
      },
    });
    getReviewForBooking.mockResolvedValue({ data: null });
  });

  test('names the place, its status, its price and whose booking it is', async () => {
    await renderBooking();
    expect(screen.getByText(texts.explanation.CONFIRMED)).toBeInTheDocument();
    expect(screen.getByText(/85[\s,.\u00a0]?000/)).toBeInTheDocument();
    expect(fact(texts.contactName)).toBe('Ana Smith');
    expect(fact(texts.contactEmail)).toBe('ana@example.com');
    expect(fact(texts.company)).toBe('Ararat Travel');
  });

  test.each(BOOKING_STATUS_KEYS)(
    'says in words what %s means',
    async (status) => {
      await renderBooking({ status });
      expect(screen.getByText(texts.explanation[status])).toBeInTheDocument();
    },
  );

  test('a request is called a request, and says until when it can be answered', async () => {
    await renderBooking({
      status: 'PENDING_VENDOR',
      answer_by: '2026-07-03T08:00:00Z',
    });
    expect(
      screen.getByRole('heading', { name: texts.tripRequested }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: texts.trip }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(texts.answerBy.split('{{time}}')[0].trim())),
    ).toBeInTheDocument();
  });

  test('lists what happened to it, the statuses in order', async () => {
    await renderBooking({ status: 'COMPLETED' });
    const history = await screen.findByRole('region', { name: texts.history });
    const entries = await within(history).findAllByRole('listitem');
    expect(entries.map((entry) => entry.textContent)).toEqual([
      expect.stringContaining(hy.bookings.status.PENDING_VENDOR),
      expect.stringContaining(hy.bookings.status.CONFIRMED),
    ]);
  });

  describe('the place', () => {
    test("links to its public page and names the city in the reader's language", async () => {
      await renderBooking();
      expect(
        screen.getByRole('link', { name: texts.openListing }),
      ).toHaveAttribute('href', '/hy/listings/sunset-ridge-villa');
      await screen.findByText(texts.address);
      expect(fact(texts.address)).toBe('Երևան, 5 Abovyan St');
    });

    test('a place no longer public has no link, and is not asked for', async () => {
      await renderBooking({ listing_is_public: false });
      expect(screen.getByText(texts.listingUnavailable)).toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: texts.openListing }),
      ).not.toBeInTheDocument();
      expect(getListing).not.toHaveBeenCalled();
    });

    test('a booking whose listing is gone is named by its reference', async () => {
      const heading = texts.heading.replace(
        '{{reference}}',
        BOOKING.booking_reference,
      );
      getBooking.mockResolvedValue({
        data: { ...BOOKING, listing_title: null, listing_is_public: false },
      });
      renderAccountPage(<BookingDetailPageContent />, {
        path: '/bookings/:id',
        url: '/bookings/7',
      });
      expect(
        await screen.findByRole('heading', { level: 1, name: heading }),
      ).toBeInTheDocument();
    });
  });

  describe('cancelling', () => {
    test.each([
      ['CONFIRMED', 1],
      ['PENDING_VENDOR', 0],
      ['COMPLETED', 0],
      ['REJECTED', 0],
      ['CANCELLED_BY_CUSTOMER', 0],
      ['CANCELLED_BY_VENDOR', 0],
      ['EXPIRED', 0],
      ['NO_SHOW', 0],
    ])('%s offers it %i times', async (status, times) => {
      await renderBooking({ status });
      expect(screen.queryAllByRole('button', CANCEL)).toHaveLength(times);
    });

    test('asks first, naming the place and the days, and changes nothing when declined', async () => {
      const user = userEvent.setup();
      await renderBooking();
      await user.click(screen.getByRole('button', CANCEL));

      const dialog = screen.getByRole('dialog', {
        name: texts.cancelConfirmTitle,
      });
      expect(dialog).toHaveTextContent('Sunset Ridge Villa');
      expect(dialog).toHaveTextContent('2026');
      await user.click(
        within(dialog).getByRole('button', {
          name: texts.cancelConfirmDismiss,
        }),
      );
      expect(cancelBooking).not.toHaveBeenCalled();
    });

    test('cancels once confirmed, and says so', async () => {
      cancelBooking.mockResolvedValue({ data: {} });
      const user = userEvent.setup();
      await renderBooking();
      await user.click(screen.getByRole('button', CANCEL));
      await user.click(
        screen.getByRole('button', { name: texts.cancelConfirmAction }),
      );
      expect(await screen.findByText(texts.cancelSuccess)).toBeInTheDocument();
      expect(cancelBooking).toHaveBeenCalledTimes(1);
      expect(cancelBooking.mock.calls[0][0]).toBe(7);
    });

    test('a refused cancellation is told, and the booking is read again', async () => {
      cancelBooking.mockRejectedValue(new Error('conflict'));
      const user = userEvent.setup();
      await renderBooking();
      const before = getBooking.mock.calls.length;
      await user.click(screen.getByRole('button', CANCEL));
      await user.click(
        screen.getByRole('button', { name: texts.cancelConfirmAction }),
      );
      expect(await screen.findByText(texts.cancelError)).toBeInTheDocument();
      expect(getBooking.mock.calls.length).toBeGreaterThan(before);
    });
  });

  describe('writing to the company', () => {
    test('opens the conversation about this booking', async () => {
      createConversation.mockResolvedValue({ data: { id: 99 } });
      const user = userEvent.setup();
      await renderBooking();
      await user.click(screen.getByRole('button', WRITE));
      await waitFor(() => expect(address()).toBe('/hy/account/messages/99'));
      expect(createConversation).toHaveBeenCalledWith({
        participantUserIds: [42],
        contextType: 'booking',
        contextId: 7,
      });
    });

    test('says so when the conversation does not open', async () => {
      createConversation.mockRejectedValue(new Error('network error'));
      const user = userEvent.setup();
      await renderBooking();
      await user.click(screen.getByRole('button', WRITE));
      expect(
        await screen.findByText(texts.messagePartnerError),
      ).toBeInTheDocument();
    });

    // A company without an owner to write to.
    test('is not offered when there is nobody to write to', async () => {
      await renderBooking({ partner_owner_user_id: null });
      expect(screen.queryByRole('button', WRITE)).not.toBeInTheDocument();
    });
  });

  describe('a booking that does not open', () => {
    function renderFailed(status) {
      getBooking.mockRejectedValue(Object.assign(new Error('no'), { status }));
      renderAccountPage(<BookingDetailPageContent />, {
        path: '/bookings/:id',
        url: '/bookings/7',
      });
    }

    test("someone else's or a missing one is not found, without a retry", async () => {
      renderFailed(404);
      expect(
        await screen.findByRole('heading', {
          name: hy.workspace.common.notFound.title,
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: hy.workspace.common.retry }),
      ).not.toBeInTheDocument();
    });

    test('a failure can be tried again', async () => {
      renderFailed(500);
      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: hy.workspace.common.retry }),
      ).toBeInTheDocument();
    });
  });

  describe('what was booked', () => {
    test('a stay: the room, its days and its nights, no hours', async () => {
      await renderBooking();
      expect(fact(hy.bookings.unitLabels.HOTEL_ROOM)).toBe('Deluxe Suite');
      expect(fact(texts.nights)).toBe('3');
      expect(screen.queryByText(texts.time)).not.toBeInTheDocument();
      expect(screen.queryByText(texts.pickup)).not.toBeInTheDocument();
    });

    test('an older booking without a unit name leaves that fact out', async () => {
      await renderItem({ unit_label: undefined });
      expect(
        screen.queryByText(hy.bookings.unitLabels.HOTEL_ROOM),
      ).not.toBeInTheDocument();
    });

    test('a restaurant: its party, its hour, and that the table is free', async () => {
      await renderItem(
        {
          bookable_unit_type: 'RESTAURANT_TABLE',
          date_to: '2026-08-01',
          start_time: '19:00',
          unit_price_amount: '0.00',
          guest_count: 4,
        },
        { booking_type: 'RESTAURANT_RESERVATION', total_amount: '0.00' },
      );
      expect(fact(texts.partySize)).toBe('4');
      expect(
        screen.getByText('Անվճար ամրագրում՝ վճարումը ռեստորանում'),
      ).toBeInTheDocument();
      expect(screen.queryByText(texts.priceSnapshot)).not.toBeInTheDocument();
    });

    test('no recorded party size: no such fact', async () => {
      await renderItem({ guest_count: null });
      expect(screen.queryByText(texts.partySize)).not.toBeInTheDocument();
    });

    test('a departure: people from the quantity, not from the named guests', async () => {
      await renderItem(
        {
          bookable_unit_type: 'TOUR_DEPARTURE',
          start_time: '09:00',
          end_time: '11:30',
          quantity: 4,
          guests: [{ id: 1, full_name: 'Ana Smith', document_number: null }],
        },
        { booking_type: 'TOUR_BOOKING', listing_category_slug: 'attractions' },
      );
      expect(fact(hy.bookings.departurePeople.visitors)).toBe('4');
      expect(fact(texts.time)).toBe('09:00–11:30');
      expect(screen.queryByText(texts.guests)).not.toBeInTheDocument();
      expect(screen.queryByText(texts.nights)).not.toBeInTheDocument();
    });

    test('a rental: each end with its own day, hour and place', async () => {
      await renderItem(
        {
          bookable_unit_type: 'VEHICLE',
          unit_label: 'Toyota RAV4',
          start_time: '10:00',
          end_time: '18:00',
          pickup_location: 'Yerevan, Armenia',
          return_location: 'Gyumri, Armenia',
        },
        {
          booking_type: 'CAR_RENTAL_BOOKING',
          listing_category_slug: 'car-rentals',
        },
      );
      expect(fact(texts.pickup)).toMatch(/1.*10:00.*Yerevan, Armenia/);
      expect(fact(texts.return)).toMatch(/4.*18:00.*Gyumri, Armenia/);
    });

    test('an hourly stay: its hours, rooms and guests, never nights', async () => {
      await renderItem({
        booking_mode: 'HOURLY',
        date_to: '2026-08-01',
        start_time: '14:00',
        end_time: '18:00',
        quantity: 2,
        guest_count: 3,
      });
      const { hourly } = hy.bookings;
      expect(fact(hourly.bookingType)).toBe(hourly.hourlyStay);
      expect(fact(hourly.start)).toBe('14:00');
      expect(fact(hourly.end)).toBe('18:00');
      expect(fact(hourly.duration)).toBe('4 ժամ');
      expect(fact(hourly.rooms)).toBe('2');
      expect(fact(hourly.guests)).toBe('3');
      expect(screen.queryByText(texts.nights)).not.toBeInTheDocument();
      expect(screen.queryByText(texts.quantity)).not.toBeInTheDocument();
    });
  });

  test('shows why it was cancelled, when that is known', async () => {
    await renderBooking({
      status: 'CANCELLED_BY_VENDOR',
      cancellation_reason: 'Change of plans',
    });
    expect(
      screen.getByRole('region', { name: texts.cancellationReason }),
    ).toHaveTextContent('Change of plans');
  });

  test('without a reason there is no such panel', async () => {
    await renderBooking({ status: 'CANCELLED_BY_VENDOR' });
    expect(
      screen.queryByRole('region', { name: texts.cancellationReason }),
    ).not.toBeInTheDocument();
  });

  describe('the review', () => {
    test('is invited only once the trip took place', async () => {
      await renderBooking();
      expect(
        screen.queryByRole('region', { name: texts.review.heading }),
      ).not.toBeInTheDocument();
      expect(getReviewForBooking).not.toHaveBeenCalled();
    });

    test('a completed trip without one shows the form', async () => {
      await renderBooking({ status: 'COMPLETED' });
      expect(await screen.findByText(texts.review.invite)).toBeInTheDocument();
      expect(screen.queryByText(texts.review.sent)).not.toBeInTheDocument();
    });

    test('a written one leads to the page of reviews, not to a second form', async () => {
      getReviewForBooking.mockResolvedValue({
        data: { id: 3, status: 'PENDING' },
      });
      await renderBooking({ status: 'COMPLETED' });
      expect(await screen.findByText(texts.review.sent)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: texts.review.seeAll }),
      ).toHaveAttribute('href', '/hy/account/reviews');
      expect(screen.queryByText(texts.review.invite)).not.toBeInTheDocument();
    });
  });
});

import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
  MEMBER_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as bookingsApi from '../../../../api/bookings.js';
import * as messagingApi from '../../../../api/messaging.js';
import PartnerBookingDetailContent from './PartnerBookingDetailContent.jsx';

vi.mock('../../../../api/bookings.js');
vi.mock('../../../../api/messaging.js');
// The amounts of a payment are the payments module's own tests.
vi.mock('../../../payments/index.js', () => ({
  // eslint-disable-next-line react/jsx-no-literals -- test stub
  BookingPaymentSection: () => <p>booking-payments</p>,
}));

const texts = hy.partner.bookings;
const facts = hy.bookings.detail;
const CUSTOMER_ID = 55;
const ITEM = {
  id: 1,
  date_from: '2026-08-01',
  date_to: '2026-08-03',
  quantity: 1,
  unit_price_amount: '85000.00',
  guests: [],
};
const REQUEST = {
  id: 7,
  partner_id: 3,
  booking_reference: 'BK-20260101-ABCDEF23',
  booking_type: 'HOTEL_ROOM_BOOKING',
  status: 'PENDING_VENDOR',
  listing_id: 12,
  listing_title: 'Ararat Hotel',
  currency: 'AMD',
  total_amount: '85000.00',
  customer_notes: null,
  cancellation_reason: null,
  customer_user_id: CUSTOMER_ID,
  requested_at: '2026-07-01T10:00:00.000Z',
  guest_contact_snapshot: {
    fullName: 'Ana Smith',
    email: 'ana@example.com',
    phone: '+37411000000',
  },
  items: [ITEM],
};
const ALL_ACTIONS = ['confirm', 'reject', 'complete', 'noShow', 'cancel'];
const actionLabel = (name) => texts.detail[`${name}Action`];

function open(booking = {}, item = {}, role = 'OWNER', workspace = undefined) {
  bookingsApi.getBooking.mockResolvedValue({
    data: { ...REQUEST, ...booking, items: [{ ...ITEM, ...item }] },
  });
  renderPartnerPage(<PartnerBookingDetailContent />, {
    path: '/bookings/:id',
    url: '/bookings/7',
    role,
    workspace,
  });
  return screen.findByRole('heading', { name: /BK-20260101-ABCDEF23/ });
}

/** The value the page gives next to a label, or null when it has none. */
const fact = (label) =>
  screen.queryByText(label, { selector: 'dt' })?.nextSibling.textContent ??
  null;

const panel = (title) =>
  within(screen.getByRole('heading', { name: title }).closest('section'));

describe('PartnerBookingDetailContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    bookingsApi.getBookingHistory.mockResolvedValue({ data: [] });
  });

  test('the booking replaces the loading page instead of pushing it down', async () => {
    const isOpen = open();
    const loading = await screen.findByRole('heading', { level: 1 });
    await isOpen;

    expect(loading).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  describe('what can be done', () => {
    test.each([
      ['PENDING_VENDOR', ['confirm', 'reject']],
      ['CONFIRMED', ['complete', 'noShow', 'cancel']],
      ['REJECTED', []],
      ['CANCELLED_BY_CUSTOMER', []],
      ['CANCELLED_BY_VENDOR', []],
      ['COMPLETED', []],
      ['NO_SHOW', []],
      ['EXPIRED', []],
    ])('a %s booking offers %j', async (status, offered) => {
      await open({ status });
      ALL_ACTIONS.forEach((name) =>
        expect(
          Boolean(screen.queryByRole('button', { name: actionLabel(name) })),
        ).toBe(offered.includes(name)),
      );
    });

    test.each(['MANAGER', 'BOOKING_MANAGER', 'EDITOR', 'ANALYTICS_VIEWER'])(
      'a %s answers requests like the owner',
      async (role) => {
        await open({}, {}, role);
        expect(
          screen.getByRole('button', { name: actionLabel('confirm') }),
        ).toBeInTheDocument();
      },
    );

    test('a role the company does not know can only read', async () => {
      await open({}, {}, 'UNKNOWN');
      expect(
        screen.queryByRole('button', { name: actionLabel('confirm') }),
      ).not.toBeInTheDocument();
    });

    test('a request is confirmed at once', async () => {
      bookingsApi.confirmBooking.mockResolvedValue({ data: {} });
      const user = userEvent.setup();
      await open();
      await user.click(
        screen.getByRole('button', { name: actionLabel('confirm') }),
      );
      expect(
        await screen.findByText(texts.detail.confirmSuccess),
      ).toBeInTheDocument();
      expect(bookingsApi.confirmBooking).toHaveBeenCalledExactlyOnceWith(7);
    });

    test.each([
      ['complete', 'CONFIRMED', 'completeBooking'],
      ['noShow', 'CONFIRMED', 'markBookingNoShow'],
    ])(
      '%s happens only after it is confirmed, and is reported',
      async (name, status, request) => {
        bookingsApi[request].mockResolvedValue({ data: {} });
        const user = userEvent.setup();
        await open({ status });

        await user.click(
          screen.getByRole('button', { name: actionLabel(name) }),
        );
        const dialog = await screen.findByRole('dialog');
        expect(dialog).toHaveTextContent(texts.detail[`${name}ConfirmTitle`]);
        expect(bookingsApi[request]).not.toHaveBeenCalled();

        await user.click(
          within(dialog).getByRole('button', { name: actionLabel(name) }),
        );
        expect(
          await screen.findByText(texts.detail[`${name}Success`]),
        ).toBeInTheDocument();
        expect(bookingsApi[request]).toHaveBeenCalledExactlyOnceWith(7);
      },
    );

    test.each([
      ['reject', 'PENDING_VENDOR', 'rejectBooking'],
      ['cancel', 'CONFIRMED', 'cancelBooking'],
    ])(
      '%s asks for a reason, which may be left out',
      async (name, status, request) => {
        bookingsApi[request].mockResolvedValue({ data: {} });
        const user = userEvent.setup();
        await open({ status });

        await user.click(
          screen.getByRole('button', { name: actionLabel(name) }),
        );
        const dialog = within(await screen.findByRole('dialog'));
        expect(bookingsApi[request]).not.toHaveBeenCalled();
        await user.type(
          dialog.getByRole('textbox', { name: texts.reason.label }),
          ' Closed for repairs ',
        );
        await user.click(
          dialog.getByRole('button', {
            name: texts.detail[`${name}ConfirmAction`],
          }),
        );
        expect(
          await screen.findByText(texts.detail[`${name}Success`]),
        ).toBeInTheDocument();
        expect(bookingsApi[request]).toHaveBeenCalledExactlyOnceWith(
          7,
          'Closed for repairs',
        );
        await waitFor(() =>
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
        );
      },
    );

    test('a refused rejection keeps the dialog and what was written', async () => {
      bookingsApi.rejectBooking.mockRejectedValue(new Error('refused'));
      const user = userEvent.setup();
      await open();
      await user.click(
        screen.getByRole('button', { name: actionLabel('reject') }),
      );
      const dialog = within(await screen.findByRole('dialog'));
      await user.type(dialog.getByRole('textbox'), 'Full');
      await user.click(
        dialog.getByRole('button', { name: texts.detail.rejectConfirmAction }),
      );
      expect(await dialog.findByRole('alert')).toBeInTheDocument();
      expect(dialog.getByRole('textbox')).toHaveValue('Full');
      expect(
        screen.queryByText(texts.detail.rejectSuccess),
      ).not.toBeInTheDocument();
    });
  });

  describe('where it stands', () => {
    test('an employee reads the listing, and nothing about payments', async () => {
      await open({}, {}, 'BOOKING_MANAGER', 'employee');
      expect(
        screen.getByRole('link', { name: 'Ararat Hotel' }),
      ).toHaveAttribute('href', '/hy/employee/listings/12');
      expect(screen.queryByText('booking-payments')).not.toBeInTheDocument();
    });

    test("the company's owner sees the payments", async () => {
      await open();
      expect(screen.getByText('booking-payments')).toBeInTheDocument();
    });

    test('says until when a request can be answered', async () => {
      const inTwoHours = new Date(Date.now() + 2.5 * 60 * 60 * 1000);
      await open({ answer_by: inTwoHours.toISOString() });
      expect(fact(texts.record.answerBy)).toContain(
        texts.deadline.hoursLeft.replace('{{value}}', '2'),
      );
    });

    test('says nothing about an answer once it was given', async () => {
      await open({ status: 'CONFIRMED' });
      expect(fact(texts.record.answerBy)).toBeNull();
    });

    test('gives the reason of a cancellation', async () => {
      await open({
        status: 'CANCELLED_BY_VENDOR',
        cancellation_reason: 'Unit under maintenance',
      });
      expect(fact(texts.record.reason)).toBe('Unit under maintenance');
    });

    test('a reservation without a price is called free, not zero', async () => {
      await open({
        booking_type: 'RESTAURANT_RESERVATION',
        total_amount: '0.00',
      });
      expect(fact(facts.total)).toBe(hy.bookings.freeReservation.label);
    });

    test.each([
      ['MANAGER', true],
      ['BOOKING_MANAGER', false],
    ])('a %s can open its listing: %s', async (role, canOpen) => {
      await open({}, {}, role);
      const link = screen.queryByRole('link', { name: 'Ararat Hotel' });
      expect(link?.getAttribute('href') ?? null).toBe(
        canOpen ? '/hy/partner/listings/12' : null,
      );
      expect(fact(hy.partner.common.listing)).toBe('Ararat Hotel');
    });

    test('lists every status it went through and who changed it', async () => {
      const entry = (id, status, changedBy) => ({
        id,
        to_status: status,
        changed_by: changedBy,
        changed_at: '2026-07-01T10:00:00.000Z',
      });
      bookingsApi.getBookingHistory.mockResolvedValue({
        data: [
          entry(1, 'PENDING_VENDOR', CUSTOMER_ID),
          entry(2, 'CONFIRMED', MEMBER_ID),
          entry(3, 'NO_SHOW', 99),
          entry(4, 'EXPIRED', null),
        ],
      });
      await open({ status: 'EXPIRED' });
      const entries = await panel(texts.history.heading).findAllByRole(
        'listitem',
      );
      const actors = ['guest', 'you', 'colleague', 'automatic'];
      expect(entries).toHaveLength(actors.length);
      entries.forEach((element, index) =>
        expect(element).toHaveTextContent(texts.history[actors[index]]),
      );
    });
  });

  // Each kind of booking has its own facts, and never another kind's.
  describe('what was booked', () => {
    test('a stay: its unit, nights and guests, without hours', async () => {
      await open(
        {},
        {
          bookable_unit_type: 'HOTEL_ROOM',
          unit_label: 'Deluxe Suite',
          date_to: '2026-08-04',
          guests: [{ id: 1, full_name: 'Ana Smith', document_number: null }],
        },
      );
      expect(screen.getByText('Deluxe Suite')).toBeInTheDocument();
      expect(fact(facts.nights)).toBe('3');
      expect(fact(facts.guests)).toBe('1');
      [facts.time, facts.pickupLocation, facts.returnLocation].forEach(
        (label) => expect(fact(label)).toBeNull(),
      );
    });

    test('nothing about a unit when the booking has none', async () => {
      await open();
      expect(fact(facts.roomType)).toBeNull();
    });

    test('an hourly stay: its hours and duration, without nights', async () => {
      await open(
        {},
        {
          bookable_unit_type: 'HOTEL_ROOM',
          booking_mode: 'HOURLY',
          date_to: '2026-08-01',
          start_time: '14:00',
          end_time: '18:00',
          quantity: 2,
          guest_count: 3,
        },
      );
      const booked = panel(texts.record.items);
      ['14:00', '18:00', '4 ժամ', '2', '3'].forEach((value) =>
        expect(booked.getByText(value)).toBeInTheDocument(),
      );
      expect(fact(facts.nights)).toBeNull();
      expect(fact(facts.quantity)).toBeNull();
    });

    test('a restaurant reservation: its time and party', async () => {
      await open(
        { booking_type: 'RESTAURANT_RESERVATION' },
        { start_time: '19:00', guest_count: 6 },
      );
      expect(fact(facts.time)).toBe('19:00');
      expect(fact(facts.partySize)).toBe('6');
    });

    test('a departure: its people, not a quantity', async () => {
      await open(
        { booking_type: 'TOUR_BOOKING', listing_category_slug: 'tours' },
        {
          bookable_unit_type: 'TOUR_DEPARTURE',
          quantity: 3,
          start_time: '14:00',
          end_time: '16:30',
        },
      );
      expect(fact(hy.bookings.departurePeople.travelers)).toBe('3');
      expect(fact(facts.quantity)).toBeNull();
      expect(fact(facts.time)).toBe('14:00–16:30');
    });

    test('a rental: where the vehicle is picked up and returned', async () => {
      await open(
        { booking_type: 'CAR_RENTAL_BOOKING' },
        {
          unit_label: 'Toyota RAV4',
          start_time: '10:00',
          end_time: '18:00',
          pickup_location: 'Yerevan',
          return_location: 'Gyumri',
        },
      );
      expect(fact(facts.pickupLocation)).toBe('Yerevan');
      expect(fact(facts.returnLocation)).toBe('Gyumri');
    });
  });

  describe('the guest', () => {
    test('can be reached by e-mail and phone', async () => {
      await open({ customer_notes: 'Late arrival' });
      expect(
        screen.getByRole('link', { name: 'ana@example.com' }),
      ).toHaveAttribute('href', 'mailto:ana@example.com');
      expect(
        screen.getByRole('link', { name: '+37411000000' }),
      ).toHaveAttribute('href', 'tel:+37411000000');
      expect(fact(texts.detail.notes)).toBe('Late arrival');
    });

    test('is written to in the conversation of this booking', async () => {
      messagingApi.createConversation.mockResolvedValue({ data: { id: 99 } });
      const user = userEvent.setup();
      await open({ status: 'COMPLETED' });
      await user.click(
        screen.getByRole('button', {
          name: texts.detail.messageCustomerAction,
        }),
      );
      await waitFor(() => expect(address()).toBe('/hy/partner/messages/99'));
      expect(messagingApi.createConversation.mock.lastCall[0]).toEqual({
        participantUserIds: [CUSTOMER_ID],
        contextType: 'booking',
        contextId: 7,
      });
    });

    test('hears nothing when the conversation could not start', async () => {
      messagingApi.createConversation.mockRejectedValue(new Error('refused'));
      const user = userEvent.setup();
      await open();
      await user.click(
        screen.getByRole('button', {
          name: texts.detail.messageCustomerAction,
        }),
      );
      expect(
        await screen.findByText(texts.detail.messageCustomerError),
      ).toBeInTheDocument();
      expect(address()).toBe('/hy/partner/bookings/7');
    });
  });

  test.each([
    [404, hy.workspace.common.notFound.title],
    [500, texts.detail.error.title],
  ])('a %i answer is told apart', async (status, title) => {
    bookingsApi.getBooking.mockRejectedValue({ status });
    renderPartnerPage(<PartnerBookingDetailContent />, {
      path: '/bookings/:id',
      url: '/bookings/7',
    });
    expect(
      await screen.findByRole('heading', { name: title }),
    ).toBeInTheDocument();
  });
});

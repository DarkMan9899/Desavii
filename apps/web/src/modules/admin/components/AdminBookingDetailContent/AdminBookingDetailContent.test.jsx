import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import AdminBookingDetailContent from './AdminBookingDetailContent.jsx';
import { useAdminBookingDetailQuery } from '../../queries/useAdminBookingDetailQuery.js';
import { useAdminBookingHistoryQuery } from '../../queries/useAdminBookingHistoryQuery.js';
import { useAdminConfirmBookingMutation } from '../../mutations/useAdminConfirmBookingMutation.js';
import { useAdminRejectBookingMutation } from '../../mutations/useAdminRejectBookingMutation.js';
import { useAdminCancelBookingMutation } from '../../mutations/useAdminCancelBookingMutation.js';
import { useAdminCompleteBookingMutation } from '../../mutations/useAdminCompleteBookingMutation.js';
import { useAdminMarkNoShowMutation } from '../../mutations/useAdminMarkNoShowMutation.js';
import { useAdminResolveRefundReviewMutation } from '../../mutations/useAdminResolveRefundReviewMutation.js';
import { useAuth } from '../../../../contexts/AuthContext.jsx';

vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../../queries/useAdminBookingDetailQuery.js', () => ({
  useAdminBookingDetailQuery: vi.fn(),
}));
vi.mock('../../queries/useAdminBookingHistoryQuery.js', () => ({
  useAdminBookingHistoryQuery: vi.fn(),
}));
vi.mock('../../mutations/useAdminConfirmBookingMutation.js', () => ({
  useAdminConfirmBookingMutation: vi.fn(),
}));
vi.mock('../../mutations/useAdminRejectBookingMutation.js', () => ({
  useAdminRejectBookingMutation: vi.fn(),
}));
vi.mock('../../mutations/useAdminCancelBookingMutation.js', () => ({
  useAdminCancelBookingMutation: vi.fn(),
}));
vi.mock('../../mutations/useAdminCompleteBookingMutation.js', () => ({
  useAdminCompleteBookingMutation: vi.fn(),
}));
vi.mock('../../mutations/useAdminMarkNoShowMutation.js', () => ({
  useAdminMarkNoShowMutation: vi.fn(),
}));
vi.mock('../../mutations/useAdminResolveRefundReviewMutation.js', () => ({
  useAdminResolveRefundReviewMutation: vi.fn(),
}));
/* eslint-disable react/prop-types -- test-only mock stub, not a real component */
vi.mock('../../../payments/index.js', () => ({
  BookingPaymentSection: ({ booking, readOnly }) => (
    <div data-testid="booking-payment-section">
      {booking.id}:{String(readOnly)}
    </div>
  ),
}));
/* eslint-enable react/prop-types */

const BASE_BOOKING = {
  id: 7,
  booking_reference: 'BK-20260101-ABCDEF23',
  customer_user_id: 9,
  partner_id: 3,
  listing_id: 5,
  status: 'PENDING_VENDOR',
  currency: 'AMD',
  total_amount: '85000.00',
  customer_notes: null,
  cancellation_reason: null,
  refund_status: null,
  guest_contact_snapshot: {
    fullName: 'Ana Smith',
    email: 'ana@example.com',
    phone: '+37411000000',
  },
  items: [
    {
      id: 1,
      date_from: '2026-08-01',
      date_to: '2026-08-03',
      quantity: 1,
      unit_price_amount: '85000.00',
      guests: [],
    },
  ],
};

const BASE_HISTORY = [
  {
    id: 1,
    from_status: null,
    to_status: 'PENDING_VENDOR',
    changed_by: null,
    changed_at: '2026-07-01T10:00:00.000Z',
  },
];

/** The value shown beside a fact's name. */
function factValue(name) {
  return screen.getByText(name).nextElementSibling;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/admin/bookings/7']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/admin/bookings/:id"
              element={<AdminBookingDetailContent />}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('AdminBookingDetailContent (apps/web/src/modules/admin)', () => {
  let confirmMutateAsync;
  let rejectMutateAsync;
  let cancelMutateAsync;
  let completeMutateAsync;
  let noShowMutateAsync;
  let resolveRefundReviewMutateAsync;

  beforeEach(() => {
    confirmMutateAsync = vi.fn().mockResolvedValue({});
    rejectMutateAsync = vi.fn().mockResolvedValue({});
    cancelMutateAsync = vi.fn().mockResolvedValue({});
    completeMutateAsync = vi.fn().mockResolvedValue({});
    noShowMutateAsync = vi.fn().mockResolvedValue({});
    resolveRefundReviewMutateAsync = vi.fn().mockResolvedValue({});
    useAdminConfirmBookingMutation.mockReturnValue({
      mutateAsync: confirmMutateAsync,
      isPending: false,
    });
    useAdminRejectBookingMutation.mockReturnValue({
      mutateAsync: rejectMutateAsync,
      isPending: false,
    });
    useAdminCancelBookingMutation.mockReturnValue({
      mutateAsync: cancelMutateAsync,
      isPending: false,
    });
    useAdminCompleteBookingMutation.mockReturnValue({
      mutateAsync: completeMutateAsync,
      isPending: false,
    });
    useAdminMarkNoShowMutation.mockReturnValue({
      mutateAsync: noShowMutateAsync,
      isPending: false,
    });
    useAdminResolveRefundReviewMutation.mockReturnValue({
      mutateAsync: resolveRefundReviewMutateAsync,
      isPending: false,
    });
    useAdminBookingHistoryQuery.mockReturnValue({
      data: BASE_HISTORY,
      isPending: false,
    });
    useAuth.mockReturnValue({
      permissions: [
        'booking.confirm',
        'booking.reject',
        'booking.cancel_any',
        'user.view',
        'partner.verify',
        'listing.moderate',
      ],
    });
  });

  test('shows Confirm/Reject for PENDING_VENDOR, hides Cancel/Complete/No-show', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: BASE_BOOKING,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(
      screen.getByRole('button', { name: 'Հաստատել' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Մերժել' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Չեղարկել ամրագրումը' }),
    ).not.toBeInTheDocument();
  });

  // Step L6.2H2B: an admin sees the same party size and free reservation.
  test('Step L6.2H2B: a restaurant reservation shows its party size and that it is free', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: {
        ...BASE_BOOKING,
        booking_type: 'RESTAURANT_RESERVATION',
        total_amount: '0.00',
        items: BASE_BOOKING.items.map((item) => ({
          ...item,
          start_time: '19:00',
          guest_count: 3,
        })),
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(factValue('Հյուրերի քանակ')).toHaveTextContent('3');
    expect(
      screen.getByText('Անվճար ամրագրում՝ վճարումը ռեստորանում'),
    ).toBeInTheDocument();
  });

  // Step L6.2H3B: an admin sees the booked participants (the quantity).
  test('Step L6.2H3B: an entertainment departure shows its participants instead of a quantity', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: {
        ...BASE_BOOKING,
        booking_type: 'TOUR_BOOKING',
        listing_category_slug: 'entertainment-venues',
        items: BASE_BOOKING.items.map((item) => ({
          ...item,
          bookable_unit_type: 'TOUR_DEPARTURE',
          quantity: 5,
        })),
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(factValue('Մասնակիցներ')).toHaveTextContent('5');
  });

  test('shows Cancel/Complete/No-show for CONFIRMED, hides Confirm/Reject', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: { ...BASE_BOOKING, status: 'CONFIRMED' },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(
      screen.getByRole('button', { name: 'Չեղարկել ամրագրումը' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Նշել ավարտված' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Նշել չներկայացած' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Հաստատել' }),
    ).not.toBeInTheDocument();
  });

  test('hides every action for a terminal status', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: { ...BASE_BOOKING, status: 'COMPLETED' },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(
      screen.queryByRole('button', { name: 'Հաստատել' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Չեղարկել ամրագրումը' }),
    ).not.toBeInTheDocument();
  });

  test('renders customer/partner links', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: BASE_BOOKING,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByRole('link', { name: 'Հաճախորդ #9' })).toHaveAttribute(
      'href',
      '/hy/admin/users/9',
    );
    expect(screen.getByRole('link', { name: 'Գործընկեր #3' })).toHaveAttribute(
      'href',
      '/hy/admin/partners/3',
    );
  });

  test('shows the booked room/unit label when an item carries one (P2.2C)', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: {
        ...BASE_BOOKING,
        items: [{ ...BASE_BOOKING.items[0], unit_label: 'Deluxe Suite' }],
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByText(/Deluxe Suite/)).toBeInTheDocument();
  });

  // Non-accommodation compatibility (P2.2C): a TOUR/CAR_RENTAL item never
  // carries a unit_label — the room-type line must not render at all.
  test('renders no room/unit line for a non-accommodation item with no unit_label (P2.2C)', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: BASE_BOOKING,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(
      screen.queryByText(/Սենյակի\/միավորի տեսակ/),
    ).not.toBeInTheDocument();
  });

  test('renders the booking payment section (P2.2C)', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: BASE_BOOKING,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByTestId('booking-payment-section')).toHaveTextContent(
      '7:true',
    );
  });

  test('renders the real status history timeline', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: BASE_BOOKING,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByText(/Ստեղծված/)).toBeInTheDocument();
  });

  test('confirming asks first, then calls the mutation and shows a success toast', async () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: BASE_BOOKING,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Հաստատել' }));
    expect(confirmMutateAsync).not.toHaveBeenCalled();
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Հաստատել',
      }),
    );
    await waitFor(() =>
      expect(confirmMutateAsync).toHaveBeenCalledWith({ id: 7 }),
    );
    expect(
      await screen.findByText('Ամրագրումը հաստատվել է։'),
    ).toBeInTheDocument();
  });

  test('cancelling opens a reason dialog, then calls the mutation with the typed reason', async () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: { ...BASE_BOOKING, status: 'CONFIRMED' },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(
      screen.getByRole('button', { name: 'Չեղարկել ամրագրումը' }),
    );
    expect(cancelMutateAsync).not.toHaveBeenCalled();

    await user.type(
      screen.getByRole('textbox'),
      'Vendor requested cancellation',
    );
    // Leaving the dialog and cancelling the booking are told apart.
    expect(
      screen.getByRole('button', { name: 'Չեղարկել' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Այո, չեղարկել' }));
    await waitFor(() =>
      expect(cancelMutateAsync).toHaveBeenCalledWith({
        id: 7,
        reason: 'Vendor requested cancellation',
      }),
    );
  });

  test('resolve-refund-review is hidden without payment.refund', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: { ...BASE_BOOKING, refund_status: 'REQUIRES_MANUAL_REVIEW' },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(
      screen.queryByRole('button', { name: 'Լուծել՝ առանց վերադարձի' }),
    ).not.toBeInTheDocument();
  });

  test('resolving a refund review with payment.refund requires a reason before it can be submitted', async () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: { ...BASE_BOOKING, refund_status: 'REQUIRES_MANUAL_REVIEW' },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    useAuth.mockReturnValue({
      permissions: [
        'booking.confirm',
        'booking.reject',
        'booking.cancel_any',
        'payment.refund',
      ],
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(
      screen.getByRole('button', { name: 'Լուծել՝ առանց վերադարձի' }),
    );
    const confirmButtons = screen.getAllByRole('button', {
      name: 'Լուծել՝ առանց վերադարձի',
    });
    const submitButton = confirmButtons[confirmButtons.length - 1];
    await user.click(submitButton);
    expect(resolveRefundReviewMutateAsync).not.toHaveBeenCalled();
    expect(screen.getByText('Գրեք պատճառը։')).toBeInTheDocument();

    await user.type(
      screen.getByRole('textbox'),
      'Customer no-showed, no refund owed',
    );
    await user.click(submitButton);
    await waitFor(() =>
      expect(resolveRefundReviewMutateAsync).toHaveBeenCalledWith({
        id: 7,
        reason: 'Customer no-showed, no refund owed',
      }),
    );
  });

  test('names and links the customer, company and listing', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: {
        ...BASE_BOOKING,
        customer_display_name: 'Ana Smith',
        partner_display_name: 'Yerevan Boutique Hospitality',
        listing_title: 'Boutique Room',
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();

    [
      ['Ana Smith', '/hy/admin/users/9'],
      ['Yerevan Boutique Hospitality', '/hy/admin/partners/3'],
      ['Boutique Room', '/hy/admin/listings/5'],
    ].forEach(([name, href]) =>
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href),
    );
  });

  test('support reads the same names without links to pages it may not open', () => {
    useAuth.mockReturnValue({ permissions: ['booking.view_all', 'user.view'] });
    useAdminBookingDetailQuery.mockReturnValue({
      data: {
        ...BASE_BOOKING,
        customer_display_name: 'Ana Smith',
        partner_display_name: 'Yerevan Boutique Hospitality',
        listing_title: 'Boutique Room',
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();

    expect(screen.getByRole('link', { name: 'Ana Smith' })).toBeVisible();
    ['Yerevan Boutique Hospitality', 'Boutique Room'].forEach((name) => {
      expect(screen.getByText(name)).toBeVisible();
      expect(screen.queryByRole('link', { name })).toBeNull();
    });
    expect(screen.queryByRole('button', { name: 'Հաստատել' })).toBeNull();
  });

  test('renders a 404 empty state for a genuine not-found error', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: { status: 404 },
      refetch: vi.fn(),
    });
    renderPage();
    expect(
      screen.getByRole('heading', { name: 'Այս գրառումը չի գտնվել' }),
    ).toBeInTheDocument();
  });

  test('renders a retryable error state for a non-404 error', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: { status: 500 },
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  test('P2.2E: shows guests, nights, cancellation reason, and refund status when present', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: {
        ...BASE_BOOKING,
        status: 'CANCELLED_BY_CUSTOMER',
        cancellation_reason: 'Customer changed plans',
        refund_status: 'REQUIRES_MANUAL_REVIEW',
        items: [
          {
            ...BASE_BOOKING.items[0],
            bookable_unit_type: 'HOTEL_ROOM',
            date_from: '2026-08-01',
            date_to: '2026-08-04',
            guests: [{ id: 1, full_name: 'Ana Smith', document_number: null }],
          },
        ],
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();

    expect(factValue('Գիշերներ')).toHaveTextContent('3');
    expect(factValue('Հյուրեր')).toHaveTextContent('1');
    expect(screen.getByText(/Customer changed plans/)).toBeInTheDocument();
    expect(screen.getByText(/Սպասում է վերանայման/)).toBeInTheDocument();
  });

  test('P2.2E: omits refund status when the booking has none', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: BASE_BOOKING,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(
      screen.queryByText('Փոխհատուցման կարգավիճակ'),
    ).not.toBeInTheDocument();
  });

  describe('Sprint A (Time-Aware Booking Foundation)', () => {
    test('shows the real selected time when the item carries one', () => {
      useAdminBookingDetailQuery.mockReturnValue({
        data: {
          ...BASE_BOOKING,
          items: [
            {
              ...BASE_BOOKING.items[0],
              unit_label: '09:00 Departure',
              start_time: '09:00',
              end_time: '11:30',
            },
          ],
        },
        isPending: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      });
      renderPage();
      expect(screen.getByText(/09:00–11:30/)).toBeInTheDocument();
    });

    test('shows no meaningless empty Time UI for a date-only booking (Hotel/Property/Car Rental)', () => {
      useAdminBookingDetailQuery.mockReturnValue({
        data: BASE_BOOKING,
        isPending: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      });
      renderPage();
      expect(screen.queryByText('Ժամ')).not.toBeInTheDocument();
    });
  });

  describe('Sprint B (Car Rental Pickup/Return Interval)', () => {
    test('shows the real persisted pickup/return location', () => {
      useAdminBookingDetailQuery.mockReturnValue({
        data: {
          ...BASE_BOOKING,
          items: [
            {
              ...BASE_BOOKING.items[0],
              unit_label: 'Toyota RAV4',
              start_time: '10:00',
              end_time: '18:00',
              pickup_location: 'Yerevan, Armenia',
              return_location: 'Yerevan, Armenia',
            },
          ],
        },
        isPending: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      });
      renderPage();
      expect(factValue('Ստացման վայրը')).toHaveTextContent('Yerevan, Armenia');
      expect(factValue('Վերադարձի վայրը')).toHaveTextContent(
        'Yerevan, Armenia',
      );
    });

    test('never renders a pickup/return location row for a Hotel/Tour item', () => {
      useAdminBookingDetailQuery.mockReturnValue({
        data: BASE_BOOKING,
        isPending: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      });
      renderPage();
      expect(screen.queryByText(/Ստացման վայրը/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Վերադարձի վայրը/)).not.toBeInTheDocument();
    });
  });

  // Step L6.3B: an hourly hotel stay reads as its date and hours — the
  // stored item's own values — never as nights or a quantity.
  test('Step L6.3B: an hourly stay shows its date, hours, duration, rooms and guests — no nights (admin)', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: {
        ...BASE_BOOKING,
        items: BASE_BOOKING.items.map((item) => ({
          ...item,
          bookable_unit_type: 'HOTEL_ROOM',
          booking_mode: 'HOURLY',
          date_from: '2026-08-01',
          date_to: '2026-08-01',
          start_time: '14:00',
          end_time: '18:00',
          quantity: 2,
          guest_count: 3,
        })),
      },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    expect(factValue('Ամրագրման տեսակ')).toHaveTextContent(
      'Ժամային կեցություն',
    );
    expect(factValue('Սկիզբ')).toHaveTextContent('14:00');
    expect(factValue('Ավարտ')).toHaveTextContent('18:00');
    expect(factValue('Տևողություն')).toHaveTextContent('4 ժամ');
    expect(factValue('Սենյակներ')).toHaveTextContent('2');
    expect(factValue('Հյուրեր')).toHaveTextContent('3');
    expect(screen.queryByText('Գիշերներ')).not.toBeInTheDocument();
    expect(screen.queryByText('Քանակ')).not.toBeInTheDocument();
  });

  test('a failed cancellation keeps the dialog open with the typed reason', async () => {
    cancelMutateAsync.mockRejectedValue(new Error('boom'));
    useAdminBookingDetailQuery.mockReturnValue({
      data: { ...BASE_BOOKING, status: 'CONFIRMED' },
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(
      screen.getByRole('button', { name: 'Չեղարկել ամրագրումը' }),
    );
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'Host is closed');
    await user.click(
      within(dialog).getByRole('button', { name: 'Այո, չեղարկել' }),
    );

    expect(await within(dialog).findByRole('alert')).toBeVisible();
    expect(within(dialog).getByRole('textbox')).toHaveValue('Host is closed');
  });

  test('a history that failed to load is not shown as empty', () => {
    useAdminBookingDetailQuery.mockReturnValue({
      data: BASE_BOOKING,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    useAdminBookingHistoryQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByRole('alert')).toBeVisible();
  });
});

import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PropTypes from 'prop-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route, useParams } from 'react-router-dom';
import i18n from 'i18next';
import ToastProvider from '../../../../../providers/ToastProvider.jsx';
import CurrencyProvider from '../../../../../providers/CurrencyProvider.jsx';
import ApiError from '../../../../../api/ApiError.js';
import hy from '../../../../../../public/locales/hy/common.json';
import ListingReservationWidget from './ListingReservationWidget.jsx';
import { useAuth } from '../../../../../contexts/AuthContext.jsx';
import { useListingBookableUnitsQuery } from '../../../queries/useListingBookableUnitsQuery.js';
import { useListingCalendarQuery } from '../../../queries/useListingCalendarQuery.js';
import { useListingDayStatusQuery } from '../../../queries/useListingDayStatusQuery.js';
import { useCreateBookingHoldMutation } from '../../../../bookings/mutations/useCreateBookingHoldMutation.js';
import {
  addBusinessDays,
  getBusinessToday,
} from '../../../../../utils/businessDate.js';

vi.mock('../../../../../contexts/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));
vi.mock('../../../../../api/fx.js', () => ({
  getRates: vi.fn().mockResolvedValue({
    success: true,
    data: {
      baseCurrency: 'AMD',
      rates: { AMD: '1.00000000', USD: '400.00000000', RUB: '4.50000000' },
      effectiveAt: '2026-01-01',
      source: 'fixture',
    },
    meta: null,
    error: null,
  }),
}));
vi.mock('../../../queries/useListingBookableUnitsQuery.js', () => ({
  useListingBookableUnitsQuery: vi.fn(),
  default: vi.fn(),
}));
vi.mock('../../../queries/useListingCalendarQuery.js', () => ({
  useListingCalendarQuery: vi.fn(),
  default: vi.fn(),
}));
vi.mock('../../../queries/useListingDayStatusQuery.js', () => ({
  useListingDayStatusQuery: vi.fn(),
  default: vi.fn(),
}));
vi.mock(
  '../../../../bookings/mutations/useCreateBookingHoldMutation.js',
  () => ({
    useCreateBookingHoldMutation: vi.fn(),
    default: vi.fn(),
  }),
);

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

// DatePicker's own calendar-grid UX is covered by DatePicker.test.jsx;
// this widget's test only needs to drive its `onChange` contract to
// exercise the widget's OWN logic (gating, estimate, submit, redirect).
vi.mock('@desavii/ui/components/form-controls', async () => {
  const actual = await vi.importActual('@desavii/ui/components/form-controls');
  // Sprint A: single mode's real `onChange` emits a plain date string, not
  // a `{start, end}` object (see `DatePicker.test.jsx`'s own "onChange
  // emits plain YYYY-MM-DD strings" case) — this mock now branches on
  // `mode` to match, but keeps the exact same button label/click shape
  // every existing (range-mode) test in this file already relies on.
  function MockDatePicker({
    mode = 'range',
    onChange,
    disabledDates = [],
    maxDate = undefined,
  }) {
    return (
      <>
        <button
          type="button"
          onClick={() =>
            mode === 'single'
              ? onChange('2027-08-01')
              : onChange({ start: '2027-08-01', end: '2027-08-02' })
          }
        >
          pick dates
        </button>
        {/* Step L6.2E: a check-in === check-out range, for the zero-night
            lodging contract. */}
        <button
          type="button"
          onClick={() => onChange({ start: '2027-08-01', end: '2027-08-01' })}
        >
          pick same day
        </button>
        <div data-testid="disabled-dates">{disabledDates.join(',')}</div>
        <div data-testid="max-date">{maxDate ?? ''}</div>
      </>
    );
  }
  MockDatePicker.propTypes = {
    mode: PropTypes.string,
    onChange: PropTypes.func.isRequired,
    disabledDates: PropTypes.arrayOf(PropTypes.string),
    maxDate: PropTypes.string,
  };
  return {
    ...actual,
    DatePicker: MockDatePicker,
  };
});

const SINGLE_UNIT = [
  { id: 1, bookable_unit_type: 'PROPERTY_UNIT', capacity: 1 },
];
const MULTI_UNIT = [
  { id: 1, bookable_unit_type: 'HOTEL_ROOM', capacity: 2 },
  { id: 2, bookable_unit_type: 'HOTEL_ROOM', capacity: 4 },
];
// P2.2B fixtures: real unit_label/max_guests/base_price/bed_configuration,
// the same shape the public units DTO actually returns.
const MULTI_UNIT_LABELED = [
  {
    id: 1,
    bookable_unit_type: 'HOTEL_ROOM',
    capacity: 2,
    unit_label: 'Standard Room',
    max_guests: 2,
    base_price_amount: '50000.00',
    base_price_currency: 'AMD',
    bed_configuration: [{ type: 'QUEEN', count: 1 }],
  },
  {
    id: 2,
    bookable_unit_type: 'HOTEL_ROOM',
    capacity: 1,
    unit_label: 'Deluxe Suite',
    max_guests: 4,
    base_price_amount: '90000.00',
    base_price_currency: 'AMD',
    bed_configuration: [{ type: 'KING', count: 1 }],
  },
];
const CALENDAR_DAYS = [
  {
    date: '2027-08-01',
    status: 'AVAILABLE',
    price_amount: '100.00',
    price_currency: 'AMD',
  },
  {
    date: '2027-08-02',
    status: 'AVAILABLE',
    price_amount: '120.00',
    price_currency: 'AMD',
  },
];
// Sprint A (Time-Aware Booking Foundation) fixtures — two real departures
// of the same Tour, the exact shape `GET /availability/:listingId/units`
// returns (`time_slot_start`/`time_slot_end` present).
const TIME_SLOT_UNITS = [
  {
    id: 1,
    bookable_unit_type: 'TOUR_DEPARTURE',
    capacity: 12,
    time_slot_start: '09:00',
    time_slot_end: '11:30',
    unit_label: '09:00 Departure',
  },
  {
    id: 2,
    bookable_unit_type: 'TOUR_DEPARTURE',
    capacity: 12,
    time_slot_start: '14:00',
    time_slot_end: '16:30',
    unit_label: '14:00 Departure',
  },
];
const SINGLE_TIME_SLOT_UNIT = [
  {
    id: 1,
    bookable_unit_type: 'TOUR_DEPARTURE',
    capacity: 12,
    time_slot_start: '09:00',
    time_slot_end: '11:30',
    unit_label: '09:00 Departure',
  },
];

const DAY_STATUSES = [
  {
    date: '2027-08-01',
    availability_status: 'AVAILABLE',
    remaining_count: null,
  },
  {
    date: '2027-08-02',
    availability_status: 'AVAILABLE',
    remaining_count: null,
  },
];

function RouteScopedWidget(props) {
  const { locale } = useParams();
  return (
    <CurrencyProvider locale={locale}>
      <ListingReservationWidget
        listingId={10}
        // Step L6.2B: a hotel priced per night, like every real one.
        pricing={{
          amount: '85000.00',
          currency: 'AMD',
          pricing_model: 'PER_NIGHT',
        }}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...props}
      />
    </CurrencyProvider>
  );
}

/**
 * A unit option by its room name: each option leads with the name, then
 * its separate facts (guests, price, availability) — UnitOptionContent.
 */
function unitOption(name) {
  return screen.getByRole('option', { name: new RegExp(`^${name}`) });
}

function renderWidget(props = {}, initialEntry = '/en/listings/10') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <ToastProvider>
          <Routes>
            <Route
              path="/:locale/listings/:id"
              // eslint-disable-next-line react/jsx-props-no-spreading
              element={<RouteScopedWidget {...props} />}
            />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ListingReservationWidget (Listing Details, Phase 7)', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    useAuth.mockReturnValue({ isAuthenticated: true });
    useListingCalendarQuery.mockReturnValue({
      data: CALENDAR_DAYS,
      refetch: vi.fn(),
    });
    useListingDayStatusQuery.mockReturnValue({
      data: DAY_STATUSES,
      refetch: vi.fn(),
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
  });

  test('shows a spinner while units are pending', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
    });
    renderWidget();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  test('shows a retryable error state when the units query fails', async () => {
    const refetch = vi.fn();
    useListingBookableUnitsQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch,
    });
    const user = userEvent.setup();
    renderWidget();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await user.click(screen.getByRole('button'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  test('shows the price and an honest "not bookable yet" message when the listing has zero units', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
    });
    renderWidget();
    expect(
      screen.getByText(
        'Այս հայտարարությունը դեռ հասանելի չէ առցանց ամրագրման համար։',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Ուղարկել/ }),
    ).not.toBeInTheDocument();
  });

  test('auto-selects the single unit — no unit selector shown', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    renderWidget();
    expect(screen.queryByText('Միավոր')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Ամրագրել' }),
    ).toBeInTheDocument();
  });

  test('shows a unit selector when there is more than one unit', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: MULTI_UNIT,
      isPending: false,
      isError: false,
    });
    renderWidget();
    // W-06: a hotel's options are room types, named as such.
    expect(screen.getByText('Սենյակի տեսակ')).toBeInTheDocument();
  });

  test('the Request to Book button is disabled until dates are selected', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    renderWidget();
    expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeDisabled();
  });

  test('selecting dates enables submit and shows a checkout-exclusive estimated total', async () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    // Pass 8: 'hy' locale's own default display currency is AMD (no FX
    // conversion) — this test is about checkout-exclusive pricing logic,
    // not currency display, so it renders in the one locale that keeps
    // these raw AMD fixture amounts unconverted.
    renderWidget({}, '/hy/listings/10');

    await user.click(screen.getByRole('button', { name: 'pick dates' }));

    expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeEnabled();
    // P2.2B: SINGLE_UNIT is a PROPERTY_UNIT (accommodation) — the picked
    // range (2027-08-01 -> 2027-08-02) is a genuine 1-night stay, so only
    // the check-in day's price (100) is charged, matching the backend's
    // own checkout-exclusive `resolveConsumedRange`. The old inclusive-
    // both-ends sum (100 + 120 = 220) double-charged the checkout day —
    // this is the exact bug P2.2B fixes, not a weakened assertion.
    // Pass 8: AMD's own display rounding policy shows a whole dram, no
    // decimals (formatMoney.js's CURRENCY_DISPLAY_DECIMALS) — "100 ֏",
    // not "100.00 ֏".
    expect(screen.getByText('100 ֏')).toBeInTheDocument();
    expect(screen.queryByText(/220/)).not.toBeInTheDocument();
  });

  test('a non-accommodation unit type keeps the original inclusive-both-ends estimate', async () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: [{ id: 1, bookable_unit_type: 'VEHICLE', capacity: 1 }],
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    // Pass 8: same 'hy'/AMD (unconverted) rendering choice as the test
    // above — this asserts on the raw AMD fixture sum, not currency.
    renderWidget({}, '/hy/listings/10');

    await user.click(screen.getByRole('button', { name: 'pick dates' }));

    // A VEHICLE rental is billed inclusive of the return day — 100 + 120.
    expect(screen.getByText(/220/)).toBeInTheDocument();
  });

  test('P2.2E: each unit option shows its real name, the guests it sleeps and its own formatted price per night — never its inventory size as availability', async () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: MULTI_UNIT_LABELED,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    // 'hy'/AMD: the fixture amounts are displayed unconverted.
    renderWidget({}, '/hy/listings/10');

    await user.click(screen.getByTestId('select-trigger'));

    const standard = unitOption('Standard Room');
    expect(
      within(standard).getByText('Ընդունում է 2 հյուր'),
    ).toBeInTheDocument();
    expect(within(standard).getByText(/50[.,\s]?000/)).toBeInTheDocument();
    expect(within(standard).getByText(/Գիշերվա համար/)).toBeInTheDocument();
    expect(
      within(unitOption('Deluxe Suite')).getByText('Ընդունում է 4 հյուր'),
    ).toBeInTheDocument();
    // `capacity` (how many rooms of this type exist) is inventory, not
    // availability — no date has been chosen, so nothing is "available".
    const listbox = screen.getByRole('listbox');
    expect(within(listbox).queryByText(/հասանելի/)).not.toBeInTheDocument();
    expect(within(listbox).queryByText(/50000\.00/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Type #1/)).not.toBeInTheDocument();
  });

  test("P2.2E: a unit with no base price of its own shows no price suffix in the selector (never the listing fallback mislabeled as this unit's price)", async () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: [
        {
          id: 1,
          bookable_unit_type: 'HOTEL_ROOM',
          capacity: 2,
          unit_label: 'Legacy Room',
          max_guests: 2,
          base_price_amount: null,
          base_price_currency: null,
        },
        MULTI_UNIT_LABELED[1],
      ],
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    renderWidget({}, '/hy/listings/10');

    await user.click(screen.getByTestId('select-trigger'));

    const legacy = unitOption('Legacy Room');
    expect(within(legacy).getByText('Ընդունում է 2 հյուր')).toBeInTheDocument();
    expect(
      within(legacy).queryByText(/\d[.,\s]?\d{3}/),
    ).not.toBeInTheDocument();
    expect(within(legacy).queryByText(/Գիշերվա համար/)).not.toBeInTheDocument();
  });

  test("selecting a different room type switches the headline price to that unit's own resolved price and shows its bed configuration", async () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: MULTI_UNIT_LABELED,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    // Pass 8: 'hy'/AMD keeps these raw fixture amounts unconverted — this
    // test is about which price wins (listing vs. selected unit), not
    // currency display.
    renderWidget(
      {
        pricing: {
          amount: '85000.00',
          currency: 'AMD',
          pricing_model: 'PER_NIGHT',
        },
      },
      '/hy/listings/10',
    );

    // Before any explicit selection, the static listing price is
    // unchanged (P2.2B: "before explicit selection, preserve existing
    // behavior"). 'hy' groups thousands with a space ("85 000 ֏"); this
    // character class matches any grouping.
    expect(screen.getByText(/85[.,\s]?000/)).toBeInTheDocument();

    await user.click(screen.getByTestId('select-trigger'));
    await user.click(unitOption('Deluxe Suite'));

    // The headline now reflects the SELECTED unit's own base price, not
    // the static listing price — and the closed trigger names the room
    // only, never repeating its price or facts.
    expect(screen.getAllByText(/90[.,\s]?000/)).toHaveLength(1);
    expect(screen.queryByText(/85[.,\s]?000/)).not.toBeInTheDocument();
    expect(screen.getByTestId('select-trigger')).toHaveTextContent(
      /^Deluxe Suite$/,
    );
    expect(screen.getByText('1 king չափի մահճակալ')).toBeInTheDocument();
  });

  test('guest count is clamped to max_guests × quantity, both directly and when a shrinking quantity lowers the cap', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: [
        { id: 1, bookable_unit_type: 'HOTEL_ROOM', capacity: 3, max_guests: 2 },
      ],
      isPending: false,
      isError: false,
    });
    renderWidget();

    const guestsInput = screen.getByLabelText('Հյուրեր');
    fireEvent.change(guestsInput, { target: { value: '99' } });
    // 2 max_guests x 1 (default) quantity.
    expect(guestsInput).toHaveValue(2);

    const quantityInput = screen.getByLabelText('Սենյակներ');
    fireEvent.change(quantityInput, { target: { value: '3' } });
    expect(quantityInput).toHaveValue(3);

    fireEvent.change(guestsInput, { target: { value: '99' } });
    // 2 max_guests x 3 quantity.
    expect(guestsInput).toHaveValue(6);

    fireEvent.change(quantityInput, { target: { value: '1' } });
    // Shrinking quantity back down re-clamps the already-entered guest
    // count so the two fields never drift into an invalid combination.
    expect(guestsInput).toHaveValue(2);
  });

  test('a legacy unit with no max_guests never invents a guest-count limit', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: [{ id: 1, bookable_unit_type: 'HOTEL_ROOM', capacity: 2 }],
      isPending: false,
      isError: false,
    });
    renderWidget();

    const guestsInput = screen.getByLabelText('Հյուրեր');
    fireEvent.change(guestsInput, { target: { value: '99' } });
    expect(guestsInput).toHaveValue(99);
  });

  test('clicking Request to Book while unauthenticated redirects to login without creating a hold', async () => {
    useAuth.mockReturnValue({ isAuthenticated: false });
    const mutateAsync = vi.fn();
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: 'Ամրագրել' }));

    expect(mutateAsync).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith(
      expect.stringContaining('/en/auth/login?redirect='),
    );
  });

  test('clicking Request to Book while authenticated creates a hold and navigates to checkout', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({
      data: { items: [{ hold_ids: [1] }], expires_at: '2027-08-01T00:15:00Z' },
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: 'Ամրագրել' }));

    expect(mutateAsync).toHaveBeenCalledWith([
      {
        bookableUnitId: 1,
        dateFrom: '2027-08-01',
        dateTo: '2027-08-02',
        quantity: 1,
      },
    ]);
    expect(mockNavigate).toHaveBeenCalledWith(
      '/en/booking/checkout',
      expect.objectContaining({
        state: expect.objectContaining({ listingId: 10 }),
      }),
    );
  });

  test('a quantity greater than 1 is sent through in the hold request, along with the resolved unit label and guest count', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({
      data: {
        items: [{ hold_ids: [1, 2] }],
        expires_at: '2027-08-01T00:15:00Z',
      },
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: [
        {
          id: 1,
          bookable_unit_type: 'HOTEL_ROOM',
          capacity: 3,
          unit_label: 'Standard Room',
          max_guests: 2,
        },
      ],
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    renderWidget();

    const quantityInput = screen.getByLabelText('Սենյակներ');
    fireEvent.change(quantityInput, { target: { value: '2' } });

    const guestsInput = screen.getByLabelText('Հյուրեր');
    fireEvent.change(guestsInput, { target: { value: '3' } });

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: 'Ամրագրել' }));

    expect(mutateAsync).toHaveBeenCalledWith([
      {
        bookableUnitId: 1,
        dateFrom: '2027-08-01',
        dateTo: '2027-08-02',
        quantity: 2,
      },
    ]);
    expect(mockNavigate).toHaveBeenCalledWith(
      '/en/booking/checkout',
      expect.objectContaining({
        state: expect.objectContaining({
          unitLabel: 'Standard Room',
          guestCount: 3,
          // Step L6.2B: checkout names the unit by its own type.
          bookableUnitType: 'HOTEL_ROOM',
        }),
      }),
    );
  });

  // Step L6.2B: a unit price carries the basis it is billed on — a day for
  // PER_DAY, and none at all for a model not billed per unit (PER_HOUR).
  async function openStandardRoomOption(pricingModel) {
    useListingBookableUnitsQuery.mockReturnValue({
      data: MULTI_UNIT_LABELED,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    renderWidget(
      {
        pricing: {
          amount: '85000.00',
          currency: 'AMD',
          pricing_model: pricingModel,
        },
      },
      '/hy/listings/10',
    );
    await user.click(screen.getByTestId('select-trigger'));
    return unitOption('Standard Room');
  }

  test('Step L6.2B: a PER_DAY listing prices a unit per day, never "per night"', async () => {
    const standard = await openStandardRoomOption('PER_DAY');
    expect(within(standard).getByText(/50[.,\s]?000/)).toBeInTheDocument();
    expect(within(standard).getByText(/Օրվա համար/)).toBeInTheDocument();
    expect(
      within(standard).queryByText(/Գիշերվա համար/),
    ).not.toBeInTheDocument();
  });

  test('Step L6.2B: a PER_HOUR listing shows a unit price with no basis at all, never "per night"', async () => {
    const standard = await openStandardRoomOption('PER_HOUR');
    expect(within(standard).getByText(/50[.,\s]?000/)).toBeInTheDocument();
    expect(within(standard).queryByText(/համար/)).not.toBeInTheDocument();
  });

  // Step L6.2H1: a legacy pricing model the server refuses to book shows a
  // translated explanation instead of a price or any booking control.
  test.each([
    [
      'hy',
      'Այս հայտարարության առցանց ամրագրումը հիմա հասանելի չէ․ տանտերը թարմացնում է գնագոյացումը։',
    ],
    [
      'en',
      "Online booking isn't available for this listing right now — the host is updating its pricing.",
    ],
    [
      'ru',
      'Онлайн-бронирование этого объявления сейчас недоступно — владелец обновляет цены.',
    ],
  ])(
    'Step L6.2H1: a legacy unsupported pricing model shows booking as unavailable (%s)',
    async (lng, message) => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: MULTI_UNIT_LABELED,
        isPending: false,
        isError: false,
      });
      await i18n.changeLanguage(lng);
      try {
        renderWidget({
          pricing: {
            amount: '85000.00',
            currency: 'AMD',
            pricing_model: 'PER_HOUR',
            is_model_supported: false,
          },
        });

        expect(screen.getByText(message)).toBeInTheDocument();
        expect(screen.queryByTestId('select-trigger')).not.toBeInTheDocument();
        expect(screen.queryByText(/85000/)).not.toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
      } finally {
        await i18n.changeLanguage('hy');
      }
    },
  );

  test('shows an error toast and does not navigate when the hold request fails', async () => {
    const mutateAsync = vi.fn().mockRejectedValue(new Error('conflict'));
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: 'Ամրագրել' }));

    expect(
      await screen.findByText(
        'Չհաջողվեց պահել այս ամսաթվերը։ Խնդրում ենք կրկին փորձել։',
      ),
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  describe('base booking contract (Step L6.2E)', () => {
    test('a same-day range on a property unit is zero nights — the request is blocked with a hint', async () => {
      const mutateAsync = vi.fn();
      useCreateBookingHoldMutation.mockReturnValue({
        mutateAsync,
        isPending: false,
      });
      useListingBookableUnitsQuery.mockReturnValue({
        data: SINGLE_UNIT,
        isPending: false,
        isError: false,
      });
      const user = userEvent.setup();
      renderWidget();

      await user.click(screen.getByRole('button', { name: 'pick same day' }));

      expect(
        screen.getByText('Ընտրեք մուտքի ամսաթվից ուշ ելքի ամսաթիվ։'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeDisabled();

      await user.click(screen.getByRole('button', { name: 'pick dates' }));
      expect(
        screen.queryByText('Ընտրեք մուտքի ամսաթվից ուշ ելքի ամսաթիվ։'),
      ).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeEnabled();
    });

    test.each([
      [
        'BOOKING_IN_PAST',
        'Այս ամսաթիվը կամ ժամն արդեն անցել է։ Խնդրում ենք ընտրել ավելի ուշ։',
      ],
      ['ZERO_NIGHT_STAY', 'Ընտրեք մուտքի ամսաթվից ուշ ելքի ամսաթիվ։'],
    ])(
      'a server %s rejection shows its own message, not the generic hold error',
      async (issue, message) => {
        const rejection = Object.assign(new Error('Validation failed'), {
          code: 'VALIDATION_FAILED',
          status: 422,
          details: [{ field: 'items', issue }],
        });
        useCreateBookingHoldMutation.mockReturnValue({
          mutateAsync: vi.fn().mockRejectedValue(rejection),
          isPending: false,
        });
        useListingBookableUnitsQuery.mockReturnValue({
          data: SINGLE_UNIT,
          isPending: false,
          isError: false,
        });
        const user = userEvent.setup();
        renderWidget();

        await user.click(screen.getByRole('button', { name: 'pick dates' }));
        await user.click(screen.getByRole('button', { name: 'Ամրագրել' }));

        expect(await screen.findByText(message)).toBeInTheDocument();
        expect(
          screen.queryByText(
            'Չհաջողվեց պահել այս ամսաթվերը։ Խնդրում ենք կրկին փորձել։',
          ),
        ).not.toBeInTheDocument();
        expect(mockNavigate).not.toHaveBeenCalled();
      },
    );
  });

  // Step L6.2F — the listing's public booking rules, applied client-side
  // with the server's own semantics and translated messages (UX only).
  describe('booking rules (Step L6.2F)', () => {
    beforeEach(() => {
      useCreateBookingHoldMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });
    });

    test('a stay shorter than the minimum nights is explained and cannot be requested', async () => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: SINGLE_UNIT,
        isPending: false,
        isError: false,
      });
      const user = userEvent.setup();
      renderWidget({
        listingType: 'PROPERTY',
        bookingRules: { minimum_stay_nights: 2 },
      });

      await user.click(screen.getByRole('button', { name: 'pick dates' }));

      expect(
        screen.getByText('Նվազագույն մնալու տևողությունը 2 գիշեր է։'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeDisabled();
    });

    test('a stay within the rules is requestable', async () => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: SINGLE_UNIT,
        isPending: false,
        isError: false,
      });
      const user = userEvent.setup();
      renderWidget({
        listingType: 'PROPERTY',
        bookingRules: { minimum_stay_nights: 1, maximum_stay_nights: 3 },
      });

      await user.click(screen.getByRole('button', { name: 'pick dates' }));

      expect(screen.queryByText(/մնալու տևողությունը/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeEnabled();
    });

    test('a car rental counts inclusive rental days, worded as days', async () => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: [{ id: 1, bookable_unit_type: 'VEHICLE', capacity: 1 }],
        isPending: false,
        isError: false,
      });
      const user = userEvent.setup();
      renderWidget({
        listingType: 'CAR_RENTAL',
        bookingRules: { maximum_stay_nights: 1 },
      });

      // Aug 1 -> Aug 2 is two rental days.
      await user.click(screen.getByRole('button', { name: 'pick dates' }));

      expect(
        screen.getByText('Առավելագույն վարձակալումը 1 օր է։'),
      ).toBeInTheDocument();
    });

    test('the picker stops at today + the advance-maximum days (Asia/Yerevan); 0 means today only', () => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: SINGLE_UNIT,
        isPending: false,
        isError: false,
      });
      renderWidget({
        listingType: 'PROPERTY',
        bookingRules: { advance_booking_max_days: 0 },
      });

      expect(screen.getByTestId('max-date')).toHaveTextContent(
        getBusinessToday(),
      );
    });

    test('without an advance-maximum rule the picker has no Partner horizon', () => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: SINGLE_UNIT,
        isPending: false,
        isError: false,
      });
      renderWidget({ listingType: 'PROPERTY', bookingRules: null });

      expect(screen.getByTestId('max-date')).toBeEmptyDOMElement();
    });
  });

  test('a stale-availability conflict (AVAILABILITY_CONFLICT) shows a specific message and refreshes the calendar', async () => {
    const conflictError = Object.assign(new Error('No capacity'), {
      code: 'AVAILABILITY_CONFLICT',
    });
    const mutateAsync = vi.fn().mockRejectedValue(conflictError);
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    const refetch = vi.fn();
    useListingCalendarQuery.mockReturnValue({
      data: CALENDAR_DAYS,
      refetch,
    });
    const refetchDayStatus = vi.fn();
    useListingDayStatusQuery.mockReturnValue({
      data: DAY_STATUSES,
      refetch: refetchDayStatus,
    });
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: 'Ամրագրել' }));

    expect(
      await screen.findByText(
        'Այս ամսաթվերն այլևս հասանելի չեն։ Խնդրում ենք ընտրել այլ ամսաթվեր։',
      ),
    ).toBeInTheDocument();
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(refetchDayStatus).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });
  test('an account without a confirmed address is told beforehand, and the refusal is explained', async () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { email: 'ani@example.test', is_email_verified: false },
      refreshUser: vi.fn(),
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync: vi.fn().mockRejectedValue(
        new ApiError({
          code: 'EMAIL_NOT_VERIFIED',
          message: 'server text',
          status: 403,
        }),
      ),
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    renderWidget();
    expect(screen.getByText(hy.auth.emailNotice.title)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: 'Ամրագրել' }));

    expect(
      await screen.findByText(hy.apiErrors.codes.EMAIL_NOT_VERIFIED),
    ).toBeInTheDocument();
    expect(screen.queryByText('server text')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test('a listing that stopped taking bookings while its page was open says so', async () => {
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync: vi.fn().mockRejectedValue(
        new ApiError({
          code: 'NOT_FOUND',
          message: 'server text',
          status: 404,
        }),
      ),
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: 'Ամրագրել' }));

    expect(
      await screen.findByText(
        hy.pages.listingDetail.reservation.listingUnavailable,
      ),
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test('disables a day whose day-status is SOLD_OUT even when the raw calendar still says AVAILABLE (Phase 18 Availability UX fix)', async () => {
    // The raw calendar's own `status` field only reflects `status_id`
    // (AVAILABLE/BLOCKED) — a day whose `quantity_available` a manual
    // block or external reservation already consumed to zero without
    // flipping `status_id` would incorrectly still show as pickable if
    // the widget trusted `useListingCalendarQuery` for this. The day-status
    // endpoint is the authoritative source instead.
    useListingDayStatusQuery.mockReturnValue({
      data: [
        {
          date: '2027-08-01',
          availability_status: 'SOLD_OUT',
          remaining_count: 0,
        },
        {
          date: '2027-08-02',
          availability_status: 'AVAILABLE',
          remaining_count: null,
        },
      ],
      refetch: vi.fn(),
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    renderWidget();

    expect(screen.getByTestId('disabled-dates')).toHaveTextContent(
      '2027-08-01',
    );
    expect(screen.getByTestId('disabled-dates')).not.toHaveTextContent(
      '2027-08-02',
    );
  });

  test('a blackout-veto conflict (BLACKOUT_DATE) also shows the specific conflict message', async () => {
    const conflictError = Object.assign(new Error('Blocked'), {
      code: 'BLACKOUT_DATE',
    });
    const mutateAsync = vi.fn().mockRejectedValue(conflictError);
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: 'Ամրագրել' }));

    expect(
      await screen.findByText(
        'Այս ամսաթվերն այլևս հասանելի չեն։ Խնդրում ենք ընտրել այլ ամսաթվեր։',
      ),
    ).toBeInTheDocument();
  });

  // W-03: the action names what is booked, from the listing's real units
  // (and, for a departure, its category) — never one generic label.
  test.each([
    [
      'a hotel room',
      [{ id: 1, bookable_unit_type: 'HOTEL_ROOM', capacity: 1 }],
      {},
      'Ամրագրել',
    ],
    ['a whole property', SINGLE_UNIT, {}, 'Ամրագրել'],
    [
      'a car',
      [{ id: 1, bookable_unit_type: 'VEHICLE', capacity: 1 }],
      {},
      'Վարձակալել մեքենան',
    ],
    [
      'a restaurant table',
      [{ id: 1, bookable_unit_type: 'RESTAURANT_TABLE', capacity: 4 }],
      {},
      'Ամրագրել սեղան',
    ],
    [
      'a tour',
      [{ id: 1, bookable_unit_type: 'TOUR_DEPARTURE', capacity: 9 }],
      { categorySlug: 'tours' },
      'Ամրագրել տուրը',
    ],
    [
      'an attraction',
      [{ id: 1, bookable_unit_type: 'TOUR_DEPARTURE', capacity: 9 }],
      { categorySlug: 'attractions' },
      'Ամրագրել այցը',
    ],
    [
      'an entertainment venue',
      [{ id: 1, bookable_unit_type: 'TOUR_DEPARTURE', capacity: 9 }],
      { categorySlug: 'entertainment-venues' },
      'Ամրագրել սեանսը',
    ],
  ])('the action for %s reads "%s"', (_name, units, props, label) => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: units,
      isPending: false,
      isError: false,
    });
    renderWidget(props);

    expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Հիմա ոչինչ չի գանձվում․ նախ գործընկերը կհաստատի ձեր հայտը։',
      ),
    ).toBeInTheDocument();
  });

  describe("P2.2D: initializes from the search page's own URL context", () => {
    test('a valid dateFrom/dateTo/guests carried from search prefills the widget immediately', () => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: SINGLE_UNIT,
        isPending: false,
        isError: false,
      });
      renderWidget(
        {},
        '/en/listings/10?dateFrom=2027-09-10&dateTo=2027-09-12&guests=2',
      );

      // dateRange is already valid without ever clicking the (mocked)
      // date picker — proven by the submit button being enabled from the
      // very first render, since `canSubmit` requires a real start/end.
      expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeEnabled();
      expect(screen.getByLabelText('Հյուրեր')).toHaveValue(2);
    });

    test('a bare listing URL with no query params keeps the original blank/1 defaults', () => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: SINGLE_UNIT,
        isPending: false,
        isError: false,
      });
      renderWidget({}, '/en/listings/10');

      expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeDisabled();
      expect(screen.getByLabelText('Հյուրեր')).toHaveValue(1);
    });

    test.each([
      [
        'a past dateFrom',
        '/en/listings/10?dateFrom=2020-01-01&dateTo=2020-01-03&guests=2',
      ],
      [
        'dateTo before dateFrom',
        '/en/listings/10?dateFrom=2027-09-12&dateTo=2027-09-10&guests=2',
      ],
      [
        'a malformed date',
        '/en/listings/10?dateFrom=not-a-date&dateTo=2027-09-12&guests=2',
      ],
      [
        'only dateFrom, no dateTo',
        '/en/listings/10?dateFrom=2027-09-10&guests=2',
      ],
    ])('falls back to blank dates rather than trusting %s', (_label, entry) => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: SINGLE_UNIT,
        isPending: false,
        isError: false,
      });
      renderWidget({}, entry);
      expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeDisabled();
    });

    test.each([
      ['zero', '/en/listings/10?guests=0'],
      ['negative', '/en/listings/10?guests=-3'],
      ['non-numeric', '/en/listings/10?guests=abc'],
      ['above the sane bound', '/en/listings/10?guests=999'],
    ])(
      'falls back to guests=1 rather than trusting a %s value',
      (_label, entry) => {
        useListingBookableUnitsQuery.mockReturnValue({
          data: SINGLE_UNIT,
          isPending: false,
          isError: false,
        });
        renderWidget({}, entry);
        expect(screen.getByLabelText('Հյուրեր')).toHaveValue(1);
      },
    );

    test("an initial guest count exceeding the selected unit's real max_guests is re-clamped once units load", () => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: [
          {
            id: 1,
            bookable_unit_type: 'HOTEL_ROOM',
            capacity: 3,
            max_guests: 2,
          },
        ],
        isPending: false,
        isError: false,
      });
      renderWidget({}, '/en/listings/10?guests=5');
      // 5 was validly parsed from the URL (1..50), but this specific
      // unit's own max_guests × quantity(1) is 2 — the same re-clamp
      // `handleChangeQuantity` already applies on every later change.
      expect(screen.getByLabelText('Հյուրեր')).toHaveValue(2);
    });

    // Final-review fix: a multi-unit listing never auto-selects (see
    // `effectiveUnitId`), so picking a room is mandatory — proven live
    // in the browser that the pre-existing `handleSelectUnit` reset
    // silently discarded the URL-seeded dateRange/guestCount the
    // instant a customer picked their FIRST room, making the whole
    // handoff a no-op for exactly the multi-room listings P2.2A exists
    // for. Genuinely switching to a DIFFERENT unit afterward must still
    // reset both fields (a previously valid range/count isn't
    // necessarily valid for a different unit) — both behaviors are
    // asserted together so a regression in either direction is caught.
    test('the first room pick preserves URL-seeded dates/guests; switching to a different room still resets them', async () => {
      useListingBookableUnitsQuery.mockReturnValue({
        data: MULTI_UNIT_LABELED,
        isPending: false,
        isError: false,
      });
      const user = userEvent.setup();
      renderWidget(
        {},
        '/en/listings/10?dateFrom=2027-09-10&dateTo=2027-09-12&guests=2',
      );

      await user.click(screen.getByTestId('select-trigger'));
      await user.click(unitOption('Standard Room'));
      expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeEnabled();
      expect(screen.getByLabelText('Հյուրեր')).toHaveValue(2);

      await user.click(screen.getByTestId('select-trigger'));
      await user.click(unitOption('Deluxe Suite'));
      expect(screen.getByRole('button', { name: 'Ամրագրել' })).toBeDisabled();
      expect(screen.getByLabelText('Հյուրեր')).toHaveValue(1);
    });
  });
});

describe('ListingReservationWidget — Sprint A (Time-Aware Booking Foundation)', () => {
  // These departures carry no category or listing type: the action stays
  // the neutral "Request to book", never a guessed "Book tour".
  const GENERIC_CTA = 'Ուղարկել ամրագրման հայտ';

  beforeEach(() => {
    mockNavigate.mockReset();
    useAuth.mockReturnValue({ isAuthenticated: true });
    useListingCalendarQuery.mockReturnValue({
      data: CALENDAR_DAYS,
      refetch: vi.fn(),
    });
    useListingDayStatusQuery.mockReturnValue({
      data: DAY_STATUSES,
      refetch: vi.fn(),
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
  });

  test('a time-slot listing never shows the generic Unit selector, and shows no time chips before a date is picked', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: TIME_SLOT_UNITS,
      isPending: false,
      isError: false,
    });
    renderWidget();

    // The DatePicker itself is mocked (see this file's own header comment)
    // — its real `mode`/`label` rendering is covered by DatePicker.test.jsx.
    // What belongs to THIS widget's own logic is asserted here: no generic
    // unit dropdown, and no time options rendered before a date exists.
    expect(screen.queryByText('Միավոր')).not.toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.queryByText(/09:00–11:30/)).not.toBeInTheDocument();
  });

  test('a single time-slot unit shows its time as plain text — no chip group needed', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_TIME_SLOT_UNIT,
      isPending: false,
      isError: false,
    });
    renderWidget();

    expect(screen.getByText(/09:00–11:30/)).toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  test('after picking a date, real available times render as selectable chips sourced from the per-date query', async () => {
    useListingBookableUnitsQuery.mockImplementation((_listingId, opts = {}) =>
      opts.date
        ? {
            data: [
              {
                ...TIME_SLOT_UNITS[0],
                availability_status_for_date: 'AVAILABLE',
              },
              {
                ...TIME_SLOT_UNITS[1],
                availability_status_for_date: 'AVAILABLE',
              },
            ],
            isPending: false,
            isError: false,
          }
        : { data: TIME_SLOT_UNITS, isPending: false, isError: false },
    );
    const user = userEvent.setup();
    renderWidget();

    // No times are shown before a date is picked.
    expect(screen.queryByText(/09:00–11:30/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));

    expect(
      screen.getByRole('button', { name: '09:00–11:30' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '14:00–16:30' }),
    ).toBeInTheDocument();
  });

  test('a sold-out departure on the selected date renders as a disabled chip, not hidden and not fake-urgent', async () => {
    useListingBookableUnitsQuery.mockImplementation((_listingId, opts = {}) =>
      opts.date
        ? {
            data: [
              {
                ...TIME_SLOT_UNITS[0],
                availability_status_for_date: 'SOLD_OUT',
                remaining_count_for_date: 0,
              },
              {
                ...TIME_SLOT_UNITS[1],
                availability_status_for_date: 'AVAILABLE',
              },
            ],
            isPending: false,
            isError: false,
          }
        : { data: TIME_SLOT_UNITS, isPending: false, isError: false },
    );
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));

    expect(screen.getByRole('button', { name: '09:00–11:30' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '14:00–16:30' })).toBeEnabled();
  });

  test('a date with zero real availability shows an honest "no times" message rather than a dead chip row', async () => {
    useListingBookableUnitsQuery.mockImplementation((_listingId, opts = {}) =>
      opts.date
        ? {
            data: TIME_SLOT_UNITS.map((unit) => ({
              ...unit,
              availability_status_for_date: 'SOLD_OUT',
              remaining_count_for_date: 0,
            })),
            isPending: false,
            isError: false,
          }
        : { data: TIME_SLOT_UNITS, isPending: false, isError: false },
    );
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));

    expect(
      screen.getByText(
        'Այս ամսաթվի համար հասանելի ժամեր չկան։ Խնդրում ենք ընտրել այլ ամսաթիվ։',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  test('selecting a real time enables submit and sends that exact unit id in the hold request', async () => {
    useListingBookableUnitsQuery.mockImplementation((_listingId, opts = {}) =>
      opts.date
        ? {
            data: TIME_SLOT_UNITS.map((unit) => ({
              ...unit,
              availability_status_for_date: 'AVAILABLE',
            })),
            isPending: false,
            isError: false,
          }
        : { data: TIME_SLOT_UNITS, isPending: false, isError: false },
    );
    const mutateAsync = vi.fn().mockResolvedValue({
      data: { items: [{ hold_ids: [1] }], expires_at: '2027-08-01T00:15:00Z' },
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    const user = userEvent.setup();
    renderWidget();

    expect(screen.getByRole('button', { name: GENERIC_CTA })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: '14:00–16:30' }));

    expect(screen.getByRole('button', { name: GENERIC_CTA })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: GENERIC_CTA }));

    expect(mutateAsync).toHaveBeenCalledWith([
      {
        bookableUnitId: 2,
        dateFrom: '2027-08-01',
        dateTo: '2027-08-01',
        quantity: 1,
      },
    ]);
    expect(mockNavigate).toHaveBeenCalledWith(
      '/en/booking/checkout',
      expect.objectContaining({
        state: expect.objectContaining({
          timeSlotStart: '14:00',
          timeSlotEnd: '16:30',
        }),
      }),
    );
  });

  test('changing the date clears a previously selected time — no stale time carries forward', async () => {
    useListingBookableUnitsQuery.mockImplementation((_listingId, opts = {}) =>
      opts.date
        ? {
            data: TIME_SLOT_UNITS.map((unit) => ({
              ...unit,
              availability_status_for_date: 'AVAILABLE',
            })),
            isPending: false,
            isError: false,
          }
        : { data: TIME_SLOT_UNITS, isPending: false, isError: false },
    );
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: '09:00–11:30' }));
    expect(screen.getByRole('button', { name: '09:00–11:30' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Picking a (new) date again must not leave the old time selected.
    await user.click(screen.getByRole('button', { name: 'pick dates' }));

    expect(screen.getByRole('button', { name: '09:00–11:30' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', { name: GENERIC_CTA })).toBeDisabled();
  });
});

describe('ListingReservationWidget — Sprint B (Car Rental Pickup/Return Interval)', () => {
  const VEHICLE_UNIT = [{ id: 1, bookable_unit_type: 'VEHICLE', capacity: 1 }];
  const RENTAL_LOCATION = { city_name: 'Yerevan', country_name: 'Armenia' };

  beforeEach(() => {
    mockNavigate.mockReset();
    useAuth.mockReturnValue({ isAuthenticated: true });
    useListingCalendarQuery.mockReturnValue({
      data: CALENDAR_DAYS,
      refetch: vi.fn(),
    });
    useListingDayStatusQuery.mockReturnValue({
      data: DAY_STATUSES,
      refetch: vi.fn(),
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: VEHICLE_UNIT,
      isPending: false,
      isError: false,
    });
  });

  test('shows a distinct Pickup and Return group, each displaying the single listing location (same-location-return-only)', () => {
    renderWidget({ location: RENTAL_LOCATION });

    expect(screen.getByText('Ստացում')).toBeInTheDocument();
    expect(screen.getByText('Վերադարձ')).toBeInTheDocument();
    expect(screen.getAllByText('Yerevan, Armenia')).toHaveLength(2);
  });

  test('pickup/return time inputs are disabled until dates are picked, then enabled', async () => {
    const user = userEvent.setup();
    renderWidget({ location: RENTAL_LOCATION });

    expect(screen.getByLabelText('Ստացման ժամը')).toBeDisabled();
    expect(screen.getByLabelText('Վերադարձի ժամը')).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));

    expect(screen.getByLabelText('Ստացման ժամը')).toBeEnabled();
    expect(screen.getByLabelText('Վերադարձի ժամը')).toBeEnabled();
  });

  test('Request to Book stays disabled while the pickup/return time is incomplete', async () => {
    const user = userEvent.setup();
    renderWidget({ location: RENTAL_LOCATION });

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    expect(
      screen.getByRole('button', { name: 'Վարձակալել մեքենան' }),
    ).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Ստացման ժամը'), {
      target: { value: '10:00' },
    });
    // Only pickup time entered so far — still incomplete.
    expect(
      screen.getByRole('button', { name: 'Վարձակալել մեքենան' }),
    ).toBeDisabled();
  });

  test('a same-day rental with return before pickup shows the invalid-interval error and keeps submit disabled', () => {
    // A past date in the address is left out, so the day is never a fixed one.
    const day = addBusinessDays(getBusinessToday(), 1);
    renderWidget(
      { location: RENTAL_LOCATION },
      `/en/listings/10?dateFrom=${day}&dateTo=${day}`,
    );

    fireEvent.change(screen.getByLabelText('Ստացման ժամը'), {
      target: { value: '18:00' },
    });
    fireEvent.change(screen.getByLabelText('Վերադարձի ժամը'), {
      target: { value: '09:00' },
    });

    expect(
      screen.getByText(
        'Վերադարձը պետք է լինի ստացումից հետո։ Խնդրում ենք ստուգել ընտրված ամսաթվերն ու ժամերը։',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Վարձակալել մեքենան' }),
    ).toBeDisabled();
  });

  test('a valid interval enables submit and sends startTime/endTime through in the hold request and checkout hand-off', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({
      data: { items: [{ hold_ids: [1] }], expires_at: '2027-08-01T00:15:00Z' },
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    const user = userEvent.setup();
    renderWidget({ location: RENTAL_LOCATION });

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    fireEvent.change(screen.getByLabelText('Ստացման ժամը'), {
      target: { value: '10:00' },
    });
    fireEvent.change(screen.getByLabelText('Վերադարձի ժամը'), {
      target: { value: '18:00' },
    });

    expect(
      screen.getByRole('button', { name: 'Վարձակալել մեքենան' }),
    ).toBeEnabled();

    await user.click(
      screen.getByRole('button', { name: 'Վարձակալել մեքենան' }),
    );

    expect(mutateAsync).toHaveBeenCalledWith([
      {
        bookableUnitId: 1,
        dateFrom: '2027-08-01',
        dateTo: '2027-08-02',
        quantity: 1,
        startTime: '10:00',
        endTime: '18:00',
      },
    ]);
    expect(mockNavigate).toHaveBeenCalledWith(
      '/en/booking/checkout',
      expect.objectContaining({
        state: expect.objectContaining({
          pickupTime: '10:00',
          returnTime: '18:00',
          rentalLocationLabel: 'Yerevan, Armenia',
        }),
      }),
    );
  });

  test('a non-vehicle listing never shows the Pickup/Return groups or sends startTime/endTime', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: [{ id: 1, bookable_unit_type: 'HOTEL_ROOM', capacity: 1 }],
      isPending: false,
      isError: false,
    });
    renderWidget({ location: RENTAL_LOCATION });

    expect(screen.queryByText('Ստացում')).not.toBeInTheDocument();
    expect(screen.queryByText('Վերադարձ')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Ստացման ժամը')).not.toBeInTheDocument();
  });
});

describe('ListingReservationWidget — Sprint C-3 (Date-Range Room Availability)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    mockNavigate.mockReset();
    useAuth.mockReturnValue({ isAuthenticated: true });
    useListingCalendarQuery.mockReturnValue({
      data: CALENDAR_DAYS,
      refetch: vi.fn(),
    });
    useListingDayStatusQuery.mockReturnValue({
      data: DAY_STATUSES,
      refetch: vi.fn(),
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
  });

  test('a Hotel listing shows the date-range picker before the unit selector — dates first, then room', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: MULTI_UNIT_LABELED,
      isPending: false,
      isError: false,
    });
    renderWidget();

    const body = document.body.innerHTML;
    const datesIndex = body.indexOf('pick dates');
    const unitIndex = body.indexOf('select-trigger');
    expect(datesIndex).toBeGreaterThan(-1);
    expect(unitIndex).toBeGreaterThan(-1);
    expect(datesIndex).toBeLessThan(unitIndex);
  });

  test('once a room and a valid stay range are both chosen, the server-computed stay total is shown — never the client day-by-day estimate', async () => {
    useListingBookableUnitsQuery.mockImplementation((_listingId, opts = {}) =>
      opts.checkIn
        ? {
            data: [
              {
                ...MULTI_UNIT_LABELED[0],
                availability_status_for_stay: 'AVAILABLE',
                remaining_count_for_stay: null,
                night_count_for_stay: 3,
                // Deliberately NOT a multiple of the unit's own
                // 50000.00/night base price — proves this is the real
                // server total, not a recomputation of the base price.
                stay_total_amount: '142500.00',
                stay_total_currency: 'AMD',
              },
              MULTI_UNIT_LABELED[1],
            ],
            isPending: false,
            isError: false,
          }
        : { data: MULTI_UNIT_LABELED, isPending: false, isError: false },
    );
    const user = userEvent.setup();
    // Pass 8: 'hy'/AMD keeps the server-total fixture amount unconverted
    // — this test is about which total wins (server vs. client-computed),
    // not currency display.
    renderWidget({}, '/hy/listings/10');

    // Dates first, then the room — picking a room does NOT itself count
    // as a "date change", so it survives; the reverse order would
    // immediately clear it (see the "changing the stay dates..." test
    // below), which is the correct, deliberate invalidation rule.
    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByTestId('select-trigger'));
    await user.click(unitOption('Standard Room'));

    // The server total (142,500.00), never the client's own per-day sum
    // (which would compute 100 + 120 = 220 from CALENDAR_DAYS) nor a
    // client-side multiplication of the unit's own base price.
    // 'hy' locale groups with a space, not a comma (e.g. "142 500 ֏").
    expect(screen.getByText(/142[,\s]?500/)).toBeInTheDocument();
    expect(screen.queryByText(/220/)).not.toBeInTheDocument();
  });

  test('Step L6.2H4: two rooms of one type estimate the stay total for both rooms, not one', async () => {
    useListingBookableUnitsQuery.mockImplementation((_listingId, opts = {}) =>
      opts.checkIn
        ? {
            data: [
              {
                ...MULTI_UNIT_LABELED[0],
                availability_status_for_stay: 'AVAILABLE',
                remaining_count_for_stay: null,
                night_count_for_stay: 3,
                stay_total_amount: '142500.00',
                stay_total_currency: 'AMD',
              },
              MULTI_UNIT_LABELED[1],
            ],
            isPending: false,
            isError: false,
          }
        : { data: MULTI_UNIT_LABELED, isPending: false, isError: false },
    );
    const user = userEvent.setup();
    renderWidget({}, '/hy/listings/10');

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByTestId('select-trigger'));
    await user.click(unitOption('Standard Room'));
    const rooms = screen.getByLabelText('Rooms');
    await user.clear(rooms);
    await user.type(rooms, '2');

    // 142,500.00 per room × 2 rooms — what the hold quotes and booking charges.
    expect(screen.getByText(/285[,\s]?000/)).toBeInTheDocument();
    expect(screen.queryByText(/142[,\s]?500/)).not.toBeInTheDocument();
  });

  test('a room already SOLD_OUT for the chosen stay disables Request to Book and shows an explicit sold-out message', async () => {
    useListingBookableUnitsQuery.mockImplementation((_listingId, opts = {}) =>
      opts.checkIn
        ? {
            data: [
              {
                ...MULTI_UNIT_LABELED[0],
                availability_status_for_stay: 'SOLD_OUT',
                remaining_count_for_stay: 0,
                night_count_for_stay: 1,
                stay_total_amount: null,
                stay_total_currency: null,
              },
              MULTI_UNIT_LABELED[1],
            ],
            isPending: false,
            isError: false,
          }
        : { data: MULTI_UNIT_LABELED, isPending: false, isError: false },
    );
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByTestId('select-trigger'));
    await user.click(unitOption('Standard Room'));

    expect(
      screen.getByText('This room is sold out for the selected dates.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reserve' })).toBeDisabled();
  });

  test('changing the stay dates after picking a room clears the room selection — a new range has not been checked against it yet', async () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: MULTI_UNIT_LABELED,
      isPending: false,
      isError: false,
    });
    const user = userEvent.setup();
    renderWidget();

    await user.click(screen.getByTestId('select-trigger'));
    await user.click(unitOption('Standard Room'));
    expect(screen.getByLabelText('Rooms')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));

    expect(screen.queryByLabelText('Quantity')).not.toBeInTheDocument();
  });

  test('a non-Hotel listing (Property) is entirely unaffected — no dates-first reorder, no stay query gating submit', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: SINGLE_UNIT,
      isPending: false,
      isError: false,
    });
    renderWidget();

    expect(screen.getByRole('button', { name: 'Reserve' })).toBeDisabled();
    expect(screen.queryByText(/sold out/i)).not.toBeInTheDocument();
  });
});

// Step L6.2H2B — a restaurant's price is average spend per person and its
// reservation is free: never an estimated total, never a per-area price.
describe('ListingReservationWidget — restaurant free reservation (Step L6.2H2B)', () => {
  const RESTAURANT_UNITS = [
    {
      id: 1,
      bookable_unit_type: 'RESTAURANT_TABLE',
      capacity: 5,
      unit_label: 'Main hall',
      base_price_amount: '7000.00',
      base_price_currency: 'AMD',
    },
  ];
  const RESTAURANT_PRICING = {
    amount: '6500.00',
    currency: 'AMD',
    pricing_model: 'PER_PERSON',
  };

  beforeEach(async () => {
    // An earlier describe in this file switches to English and leaves it.
    await i18n.changeLanguage('hy');
    mockNavigate.mockReset();
    useAuth.mockReturnValue({ isAuthenticated: true });
    useListingCalendarQuery.mockReturnValue({
      data: CALENDAR_DAYS,
      refetch: vi.fn(),
    });
    useListingDayStatusQuery.mockReturnValue({
      data: DAY_STATUSES,
      refetch: vi.fn(),
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: RESTAURANT_UNITS,
      isPending: false,
      isError: false,
    });
  });

  test('labels the price as average spend and says the reservation is free, with no estimated total', async () => {
    const user = userEvent.setup();
    renderWidget({ pricing: RESTAURANT_PRICING, listingType: 'RESTAURANT' });

    expect(screen.getByText(/Միջին ծախսը մեկ անձի համար/)).toBeInTheDocument();
    expect(
      screen.getByText('Անվճար ամրագրում՝ վճարումը ռեստորանում'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    expect(
      screen.queryByText(/մոտավոր ընդհանուր գումար/),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/7000/)).not.toBeInTheDocument();
  });

  test('the party size is required but has no maximum beyond storage', () => {
    renderWidget({ pricing: RESTAURANT_PRICING, listingType: 'RESTAURANT' });

    const partySize = screen.getByLabelText('Հյուրերի քանակ');
    expect(partySize).toHaveAttribute('min', '1');
    expect(partySize).toHaveAttribute('max', '65535');
  });

  test.each([
    ['en', 'Average spend per person'],
    ['ru', 'Средний чек на человека'],
  ])('the average-spend label is translated (%s)', async (lng, label) => {
    await i18n.changeLanguage(lng);
    try {
      renderWidget({ pricing: RESTAURANT_PRICING, listingType: 'RESTAURANT' });
      expect(screen.getByText(new RegExp(label))).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('hy');
    }
  });
});

// Step L6.2H3B — a departure (TOUR_DEPARTURE) has ONE people count: its hold
// quantity, named by category (Travelers / Visitors / Participants). It is
// pre-filled from the search's `guests`, drives the estimate and the hold,
// and there is no separate Guests field.
describe('ListingReservationWidget — departure people count (Step L6.2H3B)', () => {
  const departureUnits = (capacity) => [
    {
      id: 1,
      bookable_unit_type: 'TOUR_DEPARTURE',
      capacity,
      unit_label: 'Shared Group Departure',
    },
  ];
  const PER_PERSON = {
    amount: '100.00',
    currency: 'AMD',
    pricing_model: 'PER_PERSON',
  };

  beforeEach(async () => {
    await i18n.changeLanguage('hy');
    mockNavigate.mockReset();
    useAuth.mockReturnValue({ isAuthenticated: true });
    useListingCalendarQuery.mockReturnValue({
      data: CALENDAR_DAYS,
      refetch: vi.fn(),
    });
    useListingDayStatusQuery.mockReturnValue({
      data: DAY_STATUSES,
      refetch: vi.fn(),
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    useListingBookableUnitsQuery.mockReturnValue({
      data: departureUnits(12),
      isPending: false,
      isError: false,
    });
  });

  test.each([
    ['TOUR', 'tours', 'Ճանապարհորդներ'],
    ['ATTRACTION', 'attractions', 'Այցելուներ'],
    ['ATTRACTION', 'entertainment-venues', 'Մասնակիցներ'],
  ])(
    '%s / %s shows one "%s" count and no Guests field',
    (listingType, categorySlug, label) => {
      renderWidget({ pricing: PER_PERSON, listingType, categorySlug });

      expect(screen.getByLabelText(label)).toHaveValue(1);
      expect(screen.queryByLabelText('Հյուրեր')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Քանակ')).not.toBeInTheDocument();
    },
  );

  test("the search's guests pre-fill the count, which is held, estimated and handed to checkout", async () => {
    const mutateAsync = vi.fn().mockResolvedValue({
      data: {
        items: [{ hold_ids: [1, 2, 3, 4] }],
        expires_at: '2027-08-01T00:15:00Z',
      },
    });
    useCreateBookingHoldMutation.mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    const user = userEvent.setup();
    renderWidget(
      { pricing: PER_PERSON, listingType: 'TOUR', categorySlug: 'tours' },
      '/en/listings/10?guests=4',
    );

    expect(screen.getByLabelText('Ճանապարհորդներ')).toHaveValue(4);
    await user.click(screen.getByRole('button', { name: 'pick dates' }));
    await user.click(screen.getByRole('button', { name: 'Ամրագրել տուրը' }));

    // W-04: an untimed departure is ONE date, never a range.
    expect(mutateAsync).toHaveBeenCalledWith([
      {
        bookableUnitId: 1,
        dateFrom: '2027-08-01',
        dateTo: '2027-08-01',
        quantity: 4,
      },
    ]);
    expect(mockNavigate).toHaveBeenCalledWith(
      '/en/booking/checkout',
      expect.objectContaining({
        state: expect.objectContaining({
          guestCount: null,
          departurePeopleKey: 'travelers',
        }),
      }),
    );
    // Step L6.2H4: checkout prices from the hold's server quote — the
    // widget's own estimate never travels to it.
    expect(mockNavigate.mock.calls[0][1].state).not.toHaveProperty(
      'estimatedTotal',
    );
  });

  test('a single remaining place shows a fixed count of 1', () => {
    useListingBookableUnitsQuery.mockReturnValue({
      data: departureUnits(1),
      isPending: false,
      isError: false,
    });
    renderWidget(
      {
        pricing: PER_PERSON,
        listingType: 'ATTRACTION',
        categorySlug: 'attractions',
      },
      '/en/listings/10?guests=4',
    );

    const visitors = screen.getByLabelText('Այցելուներ');
    expect(visitors).toHaveValue(1);
    expect(visitors).toBeDisabled();
  });

  test.each([
    ['en', 'Participants'],
    ['ru', 'Участники'],
  ])('the count is named in %s', async (lng, label) => {
    await i18n.changeLanguage(lng);
    try {
      renderWidget({
        pricing: PER_PERSON,
        listingType: 'ATTRACTION',
        categorySlug: 'entertainment-venues',
      });
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('hy');
    }
  });
});

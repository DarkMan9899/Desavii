import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import * as availability from '../../../availability/index.js';
import * as listings from '../../../listings/index.js';
import { useUnitBookingsQuery } from '../../../bookings/index.js';
import PartnerCalendarPageContent from './PartnerCalendarPageContent.jsx';

vi.mock('../../../../contexts/PartnerContext.jsx', () => ({
  usePartnerContext: vi.fn(),
}));
vi.mock('../../../listings/index.js', async () => ({
  ...(await vi.importActual('../../../listings/index.js')),
  useCompanyListingsQuery: vi.fn(),
  useListingQuery: vi.fn(),
  useListingCalendarQuery: vi.fn(),
  useSetAvailabilityMutation: vi.fn(),
}));
vi.mock('../../../availability/index.js', async () => ({
  ...(await vi.importActual('../../../availability/index.js')),
  useBookableUnitsQuery: vi.fn(),
  useUnitBreakdownQuery: vi.fn(),
  useUnitHoldsQuery: vi.fn(),
  useInventoryBlocksQuery: vi.fn(),
  useExternalReservationsQuery: vi.fn(),
  useInventoryConnectionsQuery: vi.fn(),
  useBlackoutsQuery: vi.fn(),
  useCreateBlackoutMutation: vi.fn(),
  useRemoveBlackoutMutation: vi.fn(),
  useCreateInventoryBlockMutation: vi.fn(),
  useUpdateInventoryBlockMutation: vi.fn(),
  useReleaseInventoryBlockMutation: vi.fn(),
  useCreateExternalReservationMutation: vi.fn(),
  useCancelExternalReservationMutation: vi.fn(),
}));
vi.mock('../../../bookings/index.js', async () => ({
  ...(await vi.importActual('../../../bookings/index.js')),
  useUnitBookingsQuery: vi.fn(),
}));

const loaded = (data) => ({
  data,
  isPending: false,
  isError: false,
  refetch: vi.fn(),
});
const mutation = (mutateAsync = vi.fn().mockResolvedValue({})) => ({
  mutateAsync,
  isPending: false,
});

const HOTEL = { id: 1, title: 'Ararat Hotel', status: 'PUBLISHED' };
const TOUR = { id: 2, title: 'Tatev Tour', status: 'PUBLISHED' };
const ROOM = {
  id: 5,
  bookable_unit_type: 'HOTEL_ROOM',
  unit_label: 'Single room',
  capacity: 6,
  base_price_amount: '24000.00',
  base_price_currency: 'AMD',
};
const SUITE = { ...ROOM, id: 6, unit_label: 'Suite', capacity: 1 };
const DEPARTURE = {
  id: 7,
  bookable_unit_type: 'TOUR_DEPARTURE',
  unit_label: 'Morning',
  capacity: 16,
  time_slot_start: '09:30:00',
  time_slot_end: '14:30:00',
};
const EVENING = {
  ...DEPARTURE,
  id: 8,
  unit_label: 'Evening',
  time_slot_start: '17:00:00',
  time_slot_end: '20:00:00',
};
// Noon in Yerevan on 10 November 2026, a Tuesday.
const NOW = new Date('2026-11-10T08:00:00Z');

const dayOf = (date, fields = {}) => ({
  date,
  status: 'AVAILABLE',
  price_amount: '24000.00',
  price_currency: 'AMD',
  ...fields,
});
const inventoryOf = (date, fields = {}) => ({
  date,
  total: 6,
  available: 6,
  confirmed: 0,
  held: 0,
  external: 0,
  manual: 0,
  ...fields,
});

function renderPage(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/en/partner/calendar${search}`]}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/partner/calendar"
              element={<PartnerCalendarPageContent />}
            />
            <Route
              path="/:locale/partner/listings/:listingId/rooms"
              element={<p>{i18n.t('partner.listingRooms.title')}</p>}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const day = (name) => screen.getByRole('gridcell', { name });
const button = (name) => screen.getByRole('button', { name });
const useRole = (role) =>
  usePartnerContext.mockReturnValue({
    activePartnerId: 3,
    activePartner: { id: 3, role, display_name: 'Ararat Group' },
    memberships: [],
  });

describe('PartnerCalendarPageContent (apps/web/src/modules/partner)', () => {
  let setAvailability;

  beforeAll(() => i18n.changeLanguage('en'));
  afterAll(() => i18n.changeLanguage('hy'));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    useRole('OWNER');
    setAvailability = vi.fn().mockResolvedValue({});
    listings.useCompanyListingsQuery.mockReturnValue(loaded([HOTEL, TOUR]));
    listings.useListingQuery.mockReturnValue(loaded({ id: 1, pricing: null }));
    listings.useListingCalendarQuery.mockReturnValue(
      loaded([dayOf('2026-11-12'), dayOf('2026-11-13')]),
    );
    listings.useSetAvailabilityMutation.mockReturnValue(
      mutation(setAvailability),
    );
    availability.useBookableUnitsQuery.mockReturnValue(loaded([ROOM, SUITE]));
    availability.useUnitBreakdownQuery.mockReturnValue(
      loaded([inventoryOf('2026-11-12'), inventoryOf('2026-11-13')]),
    );
    [
      availability.useUnitHoldsQuery,
      availability.useInventoryBlocksQuery,
      availability.useExternalReservationsQuery,
      availability.useInventoryConnectionsQuery,
      availability.useBlackoutsQuery,
      useUnitBookingsQuery,
    ].forEach((query) => query.mockReturnValue(loaded([])));
    [
      availability.useCreateBlackoutMutation,
      availability.useRemoveBlackoutMutation,
      availability.useCreateInventoryBlockMutation,
      availability.useUpdateInventoryBlockMutation,
      availability.useReleaseInventoryBlockMutation,
      availability.useCreateExternalReservationMutation,
      availability.useCancelExternalReservationMutation,
    ].forEach((hook) => hook.mockReturnValue(mutation()));
  });
  afterEach(() => vi.useRealTimers());

  describe('what it shows', () => {
    test('a company without listings is told so', () => {
      listings.useCompanyListingsQuery.mockReturnValue(loaded([]));
      renderPage();
      expect(screen.getByText('No listings yet')).toBeInTheDocument();
    });

    test('a failed request is an error to retry, never an empty calendar', async () => {
      const query = { ...loaded(undefined), isError: true };
      listings.useCompanyListingsQuery.mockReturnValue(query);
      renderPage();
      expect(screen.queryByText('No listings yet')).not.toBeInTheDocument();
      await userEvent.click(button(i18n.t('workspace.common.retry')));
      expect(query.refetch).toHaveBeenCalled();
    });

    test('a listing without units leads to where they are added', async () => {
      availability.useBookableUnitsQuery.mockReturnValue(loaded([]));
      renderPage();
      await userEvent.click(button('Add a bookable unit'));
      expect(
        screen.getByText(i18n.t('partner.listingRooms.title')),
      ).toBeInTheDocument();
    });

    test('an employee, who may not add units, is not sent there', () => {
      useRole('BOOKING_MANAGER');
      availability.useBookableUnitsQuery.mockReturnValue(loaded([]));
      renderPage();
      expect(
        screen.getByText('This listing has no bookable units'),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Add a bookable unit' }),
      ).not.toBeInTheDocument();
    });

    test('opens on the first listing in use and its first unit', () => {
      listings.useCompanyListingsQuery.mockReturnValue(
        loaded([{ ...TOUR, status: 'ARCHIVED' }, HOTEL]),
      );
      renderPage();
      expect(availability.useBookableUnitsQuery).toHaveBeenLastCalledWith(1);
      expect(listings.useListingCalendarQuery).toHaveBeenCalledWith(1, 5, {
        from: '2026-11-01',
        to: '2026-11-30',
      });
    });

    test('opens what the address names', () => {
      renderPage('?listingId=1&unitId=6&view=week&date=2026-12-31');
      expect(listings.useListingCalendarQuery).toHaveBeenCalledWith(1, 6, {
        from: '2026-12-28',
        to: '2027-01-03',
      });
    });

    test('a listing of another company is not replaced by one of this company', () => {
      renderPage('?listingId=99');
      expect(
        screen.getByText('This listing is not in Ararat Group'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    });

    // 00:30 on 1 November in Yerevan is still 31 October in UTC.
    test('opens on the Yerevan month just after midnight, never the UTC one', () => {
      vi.setSystemTime(new Date('2026-10-31T20:30:00Z'));
      renderPage();
      expect(listings.useListingCalendarQuery).toHaveBeenLastCalledWith(1, 5, {
        from: '2026-11-01',
        to: '2026-11-30',
      });
    });

    test('a day says what is free and what it costs', () => {
      availability.useUnitBreakdownQuery.mockReturnValue(
        loaded([inventoryOf('2026-11-12', { available: 4, confirmed: 2 })]),
      );
      renderPage();
      expect(day(/12.*4 of 6 free.*24,000/)).toBeInTheDocument();
    });
  });

  describe('chosen dates', () => {
    async function choose(user, first, last) {
      await user.click(day(first));
      if (last) await user.click(day(last));
    }

    test('show their price and how many units are left', async () => {
      availability.useUnitBreakdownQuery.mockReturnValue(
        loaded([
          inventoryOf('2026-11-12', { available: 4, confirmed: 2 }),
          inventoryOf('2026-11-13'),
        ]),
      );
      listings.useListingCalendarQuery.mockReturnValue(
        loaded([
          dayOf('2026-11-12'),
          dayOf('2026-11-13', { price_amount: '30000.00' }),
        ]),
      );
      const user = userEvent.setup();
      renderPage();
      await choose(user, /Nov 12, 2026/, /Nov 13, 2026/);

      expect(screen.getByText('4 – 6 of 6')).toBeInTheDocument();
      expect(screen.getByText(/24,000.*–.*30,000/)).toBeInTheDocument();
      expect(screen.getByText('0 – 2')).toBeInTheDocument();
    });

    test('closing them sends exactly those dates', async () => {
      const user = userEvent.setup();
      renderPage();
      await choose(user, /Nov 12, 2026/, /Nov 13, 2026/);
      await user.click(button('Close for booking'));

      expect(setAvailability).toHaveBeenCalledWith({
        unitId: 5,
        dateFrom: '2026-11-12',
        dateTo: '2026-11-13',
        status: 'BLOCKED',
      });
      expect(
        await screen.findByText('The dates are closed for booking.'),
      ).toBeInTheDocument();
    });

    test('dates closed for the whole listing cannot be opened for one unit', async () => {
      listings.useListingCalendarQuery.mockReturnValue(
        loaded([dayOf('2026-11-12', { status: 'BLOCKED' })]),
      );
      availability.useBlackoutsQuery.mockReturnValue(
        loaded([{ id: 40, date_from: '2026-11-12', date_to: '2026-11-12' }]),
      );
      const user = userEvent.setup();
      renderPage();
      await choose(user, /Nov 12, 2026/);

      expect(
        screen.getByText(/The whole listing is closed on/),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Open for booking' }),
      ).not.toBeInTheDocument();
    });

    test('an employee manages dates but not prices', async () => {
      useRole('BOOKING_MANAGER');
      const user = userEvent.setup();
      renderPage();
      await choose(user, /Nov 12, 2026/);
      expect(button('Close for booking')).toBeEnabled();
      expect(
        screen.queryByRole('button', { name: 'Set a price' }),
      ).not.toBeInTheDocument();
    });

    test.each([
      ['OWNER', true],
      ['BOOKING_MANAGER', false],
    ])('as %s the page speaks of changing prices: %s', (role, isSaid) => {
      useRole(role);
      renderPage();
      expect(Boolean(screen.queryByText(/change its price/))).toBe(isSaid);
    });

    test('a price of their own is sent in the usual currency', async () => {
      const user = userEvent.setup();
      renderPage();
      await choose(user, /Nov 12, 2026/);
      await user.click(button('Set a price'));
      const dialog = screen.getByRole('dialog', {
        name: 'Set a price for dates',
      });
      const amount = within(dialog).getByLabelText(/Price for a day, AMD/);
      const save = within(dialog).getByRole('button', {
        name: 'Save the price',
      });

      await user.type(amount, '0');
      await user.click(save);
      expect(setAvailability).not.toHaveBeenCalled();
      expect(amount).toBeInvalid();

      await user.clear(amount);
      await user.type(amount, '31500');
      await user.click(save);
      expect(setAvailability).toHaveBeenCalledWith({
        unitId: 5,
        dateFrom: '2026-11-12',
        dateTo: '2026-11-12',
        priceOverrideAmount: 31500,
        priceOverrideCurrency: 'AMD',
      });
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
    });

    test('a day with its own price can go back to the usual one', async () => {
      listings.useListingCalendarQuery.mockReturnValue(
        loaded([dayOf('2026-11-12', { price_amount: '30000.00' })]),
      );
      const user = userEvent.setup();
      renderPage();
      await choose(user, /Nov 12, 2026/);
      await user.click(button('Back to the usual price'));
      expect(setAvailability).toHaveBeenCalledWith(
        expect.objectContaining({
          priceOverrideAmount: null,
          priceOverrideCurrency: null,
        }),
      );
    });

    test('another unit starts without the dates chosen for the first', async () => {
      const user = userEvent.setup();
      renderPage();
      await choose(user, /Nov 12, 2026/);
      await user.click(screen.getByRole('tab', { name: 'Week' }));
      expect(screen.getByText('Choose dates')).toBeInTheDocument();
    });
  });

  describe.each([
    {
      form: 'a block',
      action: 'Block units',
      quantityLabel: /Quantity to block/,
      submit: 'Block',
      hook: availability.useCreateInventoryBlockMutation,
    },
    {
      form: 'an outside reservation',
      action: 'Add a reservation from elsewhere',
      quantityLabel: /^Quantity/,
      submit: 'Record reservation',
      hook: availability.useCreateExternalReservationMutation,
    },
  ])('$form', ({ action, quantityLabel, submit, hook }) => {
    let create;

    async function send(typed) {
      const user = userEvent.setup();
      renderPage();
      await user.click(day(/Nov 12, 2026/));
      await user.click(button(action));
      const dialog = screen.getByRole('dialog');
      const quantity = within(dialog).getByLabelText(quantityLabel);
      await user.clear(quantity);
      if (typed) await user.type(quantity, typed);
      await user.click(within(dialog).getByRole('button', { name: submit }));
    }

    beforeEach(() => {
      create = vi.fn().mockResolvedValue({});
      hook.mockReturnValue(mutation(create));
    });

    test('takes the typed number of units', async () => {
      await send('3');
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          unitId: 5,
          dateFrom: '2026-11-12',
          dateTo: '2026-11-12',
          quantity: 3,
        }),
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
    });

    test('may take as many as can be stored', async () => {
      await send(String(availability.INT_UNSIGNED_MAX));
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ quantity: availability.INT_UNSIGNED_MAX }),
      );
    });

    test.each([
      ['nothing', ''],
      ['zero', '0'],
      ['a huge negative number', '-99999999999999999999'],
    ])('%s is refused before anything is sent', async (_name, typed) => {
      await send(typed);
      expect(
        screen.getByText('Enter a whole number, at least 1.'),
      ).toBeInTheDocument();
      expect(create).not.toHaveBeenCalled();
    });

    test('more than can be stored is refused as too many', async () => {
      await send(String(availability.INT_UNSIGNED_MAX + 1));
      expect(
        screen.getByText(i18n.t('partner.calendar.quantityTooLarge')),
      ).toBeInTheDocument();
      expect(create).not.toHaveBeenCalled();
    });
  });

  describe('week and day', () => {
    test('a room has days, never made-up hours', () => {
      renderPage('?view=week&date=2026-11-12');
      expect(
        screen.queryByRole('region', { name: 'Departures by the hour' }),
      ).not.toBeInTheDocument();
      expect(screen.getByText('12 Thu')).toBeInTheDocument();
    });

    test('departures stand on their hours, each a unit of its own', async () => {
      availability.useBookableUnitsQuery.mockReturnValue(
        loaded([DEPARTURE, EVENING]),
      );
      const user = userEvent.setup();
      renderPage('?listingId=2&view=day&date=2026-11-12');
      const timeline = screen.getByRole('region', {
        name: 'Departures by the hour',
      });
      expect(
        within(timeline).getByRole('button', { name: /Morning, 09:30/ }),
      ).toBeInTheDocument();
      await user.click(
        within(timeline).getByRole('button', { name: /Evening, 17:00/ }),
      );
      // The panel follows the departure that was chosen.
      expect(useUnitBookingsQuery).toHaveBeenLastCalledWith(
        3,
        8,
        '2026-11-12',
        '2026-11-12',
      );
    });

    test('the day view is about its day without a click', () => {
      renderPage('?view=day&date=2026-11-12');
      expect(button('Close for booking')).toBeInTheDocument();
      expect(screen.getByText('6 of 6')).toBeInTheDocument();
    });
  });

  describe('what was taken out by hand', () => {
    const block = (id, notes) => ({
      id,
      bookable_unit_id: 5,
      date_from: '2026-11-02',
      date_to: '2026-11-05',
      quantity: 1,
      reason_code: 'MAINTENANCE',
      notes,
    });

    test('lists the blocks of this unit and opens the one to change', async () => {
      availability.useInventoryBlocksQuery.mockReturnValue(
        loaded([
          block(31, 'Painting'),
          { ...block(32, 'Other room'), bookable_unit_id: 6 },
        ]),
      );
      const user = userEvent.setup();
      renderPage();
      expect(screen.getByText('3 nights')).toBeInTheDocument();
      expect(screen.queryByText('Other room')).not.toBeInTheDocument();
      await user.click(button('Edit'));
      expect(
        within(screen.getByRole('dialog', { name: 'Edit block' })).getByText(
          'Painting',
        ),
      ).toBeInTheDocument();
    });

    test('only the block being removed is busy', () => {
      availability.useInventoryBlocksQuery.mockReturnValue(
        loaded([block(31, 'First'), block(32, 'Second')]),
      );
      availability.useReleaseInventoryBlockMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: true,
        variables: { id: 32 },
      });
      renderPage();
      const [first, second] = screen.getAllByRole('button', {
        name: /Unblock/,
      });
      expect(first).not.toHaveAttribute('aria-busy', 'true');
      expect(second).toHaveAttribute('aria-busy', 'true');
    });

    test('an outside reservation is removed only after the warning', async () => {
      const cancel = vi.fn().mockResolvedValue({});
      availability.useCancelExternalReservationMutation.mockReturnValue(
        mutation(cancel),
      );
      availability.useExternalReservationsQuery.mockReturnValue(
        loaded([
          {
            id: 50,
            bookable_unit_id: 5,
            date_from: '2026-11-20',
            date_to: '2026-11-22',
            quantity: 1,
            source_code: 'PHONE',
          },
        ]),
      );
      const user = userEvent.setup();
      renderPage();
      await user.click(
        screen.getByRole('tab', { name: 'External reservations (1)' }),
      );
      await user.click(button('Cancel'));
      expect(cancel).not.toHaveBeenCalled();
      const dialog = screen.getByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(cancel).toHaveBeenCalledWith({ id: 50 }));
    });

    test('dates closed for the whole listing are opened again from the list', async () => {
      const remove = vi.fn().mockResolvedValue({});
      availability.useRemoveBlackoutMutation.mockReturnValue(mutation(remove));
      availability.useBlackoutsQuery.mockReturnValue(
        loaded([{ id: 40, date_from: '2026-11-12', date_to: '2026-11-14' }]),
      );
      const user = userEvent.setup();
      renderPage();
      await user.click(
        screen.getByRole('tab', { name: 'Closed for the whole listing (1)' }),
      );
      await user.click(button('Reopen'));
      expect(remove).toHaveBeenCalledWith({ id: 40, listingId: 1 });
    });
  });
});

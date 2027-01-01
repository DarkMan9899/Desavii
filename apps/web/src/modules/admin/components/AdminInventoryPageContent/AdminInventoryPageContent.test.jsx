import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import AdminInventoryPageContent from './AdminInventoryPageContent.jsx';
import {
  useListingBookableUnitsQuery,
  useListingQuery,
} from '../../../listings/index.js';
import { useAdminListingDetailQuery } from '../../queries/useAdminListingDetailQuery.js';
import { useAdminListingsQuery } from '../../queries/useAdminListingsQuery.js';
import {
  useUnitBreakdownQuery,
  useUnitLedgerQuery,
  useUnitHoldsQuery,
  useInventoryBlocksQuery,
  useExternalReservationsQuery,
  useInventoryConnectionsQuery,
  useConnectionSyncRunsQuery,
  useConnectionConflictsQuery,
  useAdminInventoryOverviewQuery,
  useAdminInventoryConflictsOverviewQuery,
  useTestInventoryConnectionMutation,
  useSyncInventoryConnectionMutation,
  useDisconnectInventoryConnectionMutation,
  useResolveConnectionConflictMutation,
  useReleaseInventoryBlockMutation,
  useCancelExternalReservationMutation,
} from '../../../availability/index.js';
import { useAuth } from '../../../../contexts/AuthContext.jsx';

vi.mock('../../../listings/index.js', async () => {
  const actual = await vi.importActual('../../../listings/index.js');
  return {
    ...actual,
    useListingBookableUnitsQuery: vi.fn(),
    useListingQuery: vi.fn(),
  };
});

vi.mock('../../queries/useAdminListingDetailQuery.js', () => ({
  useAdminListingDetailQuery: vi.fn(),
}));

vi.mock('../../queries/useAdminListingsQuery.js', () => ({
  useAdminListingsQuery: vi.fn(),
}));

vi.mock('../../../availability/index.js', async () => {
  const actual = await vi.importActual('../../../availability/index.js');
  return {
    ...actual,
    useUnitBreakdownQuery: vi.fn(),
    useUnitLedgerQuery: vi.fn(),
    useUnitHoldsQuery: vi.fn(),
    useInventoryBlocksQuery: vi.fn(),
    useExternalReservationsQuery: vi.fn(),
    useInventoryConnectionsQuery: vi.fn(),
    useConnectionSyncRunsQuery: vi.fn(),
    useConnectionConflictsQuery: vi.fn(),
    useAdminInventoryOverviewQuery: vi.fn(),
    useAdminInventoryConflictsOverviewQuery: vi.fn(),
    useTestInventoryConnectionMutation: vi.fn(),
    useSyncInventoryConnectionMutation: vi.fn(),
    useDisconnectInventoryConnectionMutation: vi.fn(),
    useResolveConnectionConflictMutation: vi.fn(),
    useReleaseInventoryBlockMutation: vi.fn(),
    useCancelExternalReservationMutation: vi.fn(),
  };
});

vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

const PENDING_QUERY = { data: undefined, isPending: true, isError: false };
const EMPTY_LIST_QUERY = { data: [], isPending: false, isError: false };
const NOOP_MUTATION = {
  mutateAsync: vi.fn().mockResolvedValue({ data: {} }),
  isPending: false,
};

const ok = (data) => ({ data, isPending: false, isError: false });

const VIEW = ['inventory.view_all', 'listing.moderate', 'partner.verify'];
const MANAGE = [...VIEW, 'inventory.manage_all'];
const HOTEL = {
  id: 42,
  partner_id: 3,
  slug: 'panoramic-ejmiatsin-hotel',
  translations: [{ language_code: 'hy', title: 'Panoramic Ejmiatsin Hotel' }],
};
const ROOM = {
  id: 1,
  bookable_unit_type: 'HOTEL_ROOM',
  unit_label: 'Room A',
  capacity: 5,
  time_slot_start: null,
  time_slot_end: null,
};
const FEED = {
  id: 5,
  name: 'Airbnb calendar',
  connector_type: 'ICAL',
  status: 'ACTIVE',
  last_successful_sync_at: null,
};
const CONFLICT = {
  id: 1,
  connection_id: 2,
  partner_id: 1,
  partner_display_name: 'Yerevan Boutique Hospitality',
  listing_id: 81,
  listing_title: 'Republic Square Hotel',
  conflict_type: 'AMBIGUOUS_MAPPING',
  external_event_uid: 'unmapped-room-22',
  created_at: '2026-09-02T07:12:41.000Z',
};

function renderPage(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/hy/admin/inventory${search}`]}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route
              path="/:locale/admin/inventory"
              element={<AdminInventoryPageContent />}
            />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const openTab = (user, name) => user.click(screen.getByRole('tab', { name }));

describe('AdminInventoryPageContent (apps/web/src/modules/admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ permissions: MANAGE });
    useAdminListingDetailQuery.mockReturnValue(ok(HOTEL));
    useListingQuery.mockReturnValue(PENDING_QUERY);
    useAdminListingsQuery.mockReturnValue(ok({ pages: [{ results: [] }] }));
    useListingBookableUnitsQuery.mockReturnValue(ok([ROOM]));
    useUnitBreakdownQuery.mockReturnValue(EMPTY_LIST_QUERY);
    useUnitLedgerQuery.mockReturnValue(EMPTY_LIST_QUERY);
    useInventoryBlocksQuery.mockReturnValue(EMPTY_LIST_QUERY);
    useExternalReservationsQuery.mockReturnValue(EMPTY_LIST_QUERY);
    useInventoryConnectionsQuery.mockReturnValue(ok([FEED]));
    useUnitHoldsQuery.mockReturnValue(EMPTY_LIST_QUERY);
    useConnectionSyncRunsQuery.mockReturnValue(EMPTY_LIST_QUERY);
    useConnectionConflictsQuery.mockReturnValue(EMPTY_LIST_QUERY);
    useAdminInventoryOverviewQuery.mockReturnValue(EMPTY_LIST_QUERY);
    useAdminInventoryConflictsOverviewQuery.mockReturnValue(EMPTY_LIST_QUERY);
    useTestInventoryConnectionMutation.mockReturnValue(NOOP_MUTATION);
    useSyncInventoryConnectionMutation.mockReturnValue(NOOP_MUTATION);
    useDisconnectInventoryConnectionMutation.mockReturnValue(NOOP_MUTATION);
    useResolveConnectionConflictMutation.mockReturnValue(NOOP_MUTATION);
    useReleaseInventoryBlockMutation.mockReturnValue(NOOP_MUTATION);
    useCancelExternalReservationMutation.mockReturnValue(NOOP_MUTATION);
  });

  describe('across every company', () => {
    test('shows failing connections and unresolved conflicts by name, each leading to its listing', () => {
      useAdminInventoryOverviewQuery.mockReturnValue(
        ok([
          {
            ...FEED,
            id: 2,
            partner_id: 1,
            partner_display_name: 'Yerevan Boutique Hospitality',
            listing_id: 81,
            listing_title: 'Republic Square Hotel',
            status: 'ERROR',
            last_error: 'This iCal connection has no feedUrl configured.',
          },
        ]),
      );
      useAdminInventoryConflictsOverviewQuery.mockReturnValue(ok([CONFLICT]));
      renderPage();

      const links = screen.getAllByRole('link', {
        name: 'Republic Square Hotel',
      });
      expect(links).toHaveLength(2);
      links.forEach((link) =>
        expect(link).toHaveAttribute(
          'href',
          '/hy/admin/inventory?listingId=81',
        ),
      );
      expect(
        screen.getAllByRole('link', { name: 'Yerevan Boutique Hospitality' }),
      ).toHaveLength(2);
      expect(
        screen.getByText('This iCal connection has no feedUrl configured.'),
      ).toBeInTheDocument();
      expect(screen.getByText('unmapped-room-22')).toBeInTheDocument();
    });

    test('a conflict is resolved only after it is confirmed', async () => {
      const mutateAsync = vi.fn().mockResolvedValue({});
      useResolveConnectionConflictMutation.mockReturnValue({ mutateAsync });
      useAdminInventoryConflictsOverviewQuery.mockReturnValue(ok([CONFLICT]));
      const user = userEvent.setup();
      renderPage();

      await user.click(screen.getByRole('button', { name: 'Լուծել' }));
      expect(mutateAsync).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'Այո, լուծել' }));
      await waitFor(() =>
        expect(mutateAsync).toHaveBeenCalledWith({ id: 2, conflictId: 1 }),
      );
    });

    test('a failed request says so instead of looking empty', () => {
      useAdminInventoryConflictsOverviewQuery.mockReturnValue({
        isPending: false,
        isError: true,
        refetch: vi.fn(),
      });
      renderPage();
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.queryByText('Չլուծված հակասություններ չկան։')).toBeNull();
    });
  });

  describe('finding a listing', () => {
    test('by its number', async () => {
      useUnitBreakdownQuery.mockReturnValue(
        ok([
          {
            date: '2026-09-01',
            total: 5,
            available: 0,
            confirmed: 4,
            held: 1,
            external: 0,
            manual: 0,
          },
        ]),
      );
      const user = userEvent.setup();
      renderPage();
      await user.type(screen.getByLabelText('Հայտարարության ID'), '42{Enter}');

      expect(
        screen.getByRole('heading', { name: 'Panoramic Ejmiatsin Hotel' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('cell', { name: /2026/ })).toBeInTheDocument();
      expect(useAdminListingDetailQuery).toHaveBeenCalledWith(42);
    });

    test('by its name', async () => {
      useAdminListingsQuery.mockReturnValue(
        ok({
          pages: [
            {
              results: [
                {
                  id: 42,
                  title: 'Panoramic Ejmiatsin Hotel',
                  partner_display_name: 'Ararat Hotels',
                },
              ],
            },
          ],
        }),
      );
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByRole('button', { name: 'Գտնել անունով' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('radio', { name: /Ararat/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Ընտրել' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(screen.getByLabelText('Հայտարարության ID')).toHaveValue(42);
    });

    test('an unknown number says the listing was not found', () => {
      useAdminListingDetailQuery.mockReturnValue({
        isPending: false,
        isError: true,
        error: { status: 404 },
      });
      renderPage('?listingId=9999');
      expect(
        screen.getByText('Հայտարարությունը չի գտնվել'),
      ).toBeInTheDocument();
    });

    test('a role that cannot browse listings looks a published one up through the public page', () => {
      useAuth.mockReturnValue({ permissions: ['inventory.view_all'] });
      useListingQuery.mockReturnValue(ok({ ...HOTEL, partner_id: undefined }));
      renderPage('?listingId=42');

      expect(useAdminListingDetailQuery).toHaveBeenCalledWith(null);
      expect(useListingQuery).toHaveBeenCalledWith(42);
      expect(
        screen.getByRole('heading', { name: 'Panoramic Ejmiatsin Hotel' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Գտնել անունով' }),
      ).toBeNull();
      expect(screen.queryByRole('tab', { name: 'Կապակցումներ' })).toBeNull();
    });
  });

  describe('one listing', () => {
    test('shows a date-only unit correctly, never inventing a time slot', () => {
      renderPage('?listingId=42');
      expect(
        screen.getByText('Միայն ամսաթվով միավոր — ֆիքսված ժամ չկա'),
      ).toBeInTheDocument();
    });

    test("shows a time-slot unit's real departure window", () => {
      useListingBookableUnitsQuery.mockReturnValue(
        ok([
          { ...ROOM, time_slot_start: '09:00:00', time_slot_end: '13:00:00' },
        ]),
      );
      renderPage('?listingId=42');
      expect(
        screen.getByText('Ժամային միավոր — մեկնում 09:00–13:00'),
      ).toBeInTheDocument();
    });

    test('asks only for the open tab, for the chosen unit', async () => {
      useListingBookableUnitsQuery.mockReturnValue(
        ok([ROOM, { ...ROOM, id: 2, unit_label: 'Room B' }]),
      );
      const user = userEvent.setup();
      renderPage('?listingId=42');
      expect(useUnitLedgerQuery).not.toHaveBeenCalled();
      expect(useInventoryBlocksQuery).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Room B' }));
      expect(
        screen.getByRole('button', { name: 'Room B', pressed: true }),
      ).toBeInTheDocument();
      expect(useUnitBreakdownQuery).toHaveBeenLastCalledWith(
        2,
        expect.any(String),
        expect.any(String),
      );
      await openTab(user, 'Մատյան');
      expect(useUnitLedgerQuery).toHaveBeenCalledWith(
        2,
        expect.any(String),
        expect.any(String),
      );
    });

    test('a hold names its customer record', async () => {
      useAuth.mockReturnValue({ permissions: [...VIEW, 'user.view'] });
      useUnitHoldsQuery.mockReturnValue(
        ok([
          {
            id: 7,
            user_id: 9,
            date_from: '2026-09-05',
            date_to: '2026-09-06',
            expires_at: '2026-09-05T00:15:00Z',
          },
        ]),
      );
      const user = userEvent.setup();
      renderPage('?listingId=42');
      await openTab(user, 'Պահումներ');
      expect(screen.getByRole('link', { name: '#9' })).toHaveAttribute(
        'href',
        '/hy/admin/users/9',
      );
    });

    test("a manual block of this unit is released after confirming; another unit's is not shown", async () => {
      const mutateAsync = vi.fn().mockResolvedValue({});
      useReleaseInventoryBlockMutation.mockReturnValue({ mutateAsync });
      const block = {
        date_from: '2026-09-05',
        date_to: '2026-09-06',
        quantity: 1,
        reason_code: 'MAINTENANCE',
        released_at: null,
      };
      useInventoryBlocksQuery.mockReturnValue(
        ok([
          { ...block, id: 11, bookable_unit_id: 1 },
          { ...block, id: 12, bookable_unit_id: 2 },
        ]),
      );
      const user = userEvent.setup();
      renderPage('?listingId=42&tab=blocks');
      await user.click(screen.getByRole('button', { name: 'Ազատել' }));
      await user.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Ազատել',
        }),
      );
      await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ id: 11 }));
    });
  });

  describe('connections of the company', () => {
    test('a failed connection test is reported as a failure', async () => {
      useTestInventoryConnectionMutation.mockReturnValue({
        mutateAsync: vi
          .fn()
          .mockResolvedValue({ data: { ok: false, message: 'No feed' } }),
      });
      const user = userEvent.setup();
      renderPage('?listingId=42&tab=connections');
      await user.click(screen.getByRole('button', { name: 'Փորձարկել' }));
      expect(await screen.findByText(/No feed/)).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Համաժամեցնել հիմա' }),
      ).toBeInTheDocument();
    });

    test('details open its history beside the list', async () => {
      const user = userEvent.setup();
      renderPage('?listingId=42&tab=connections');
      await user.click(screen.getByRole('button', { name: 'Մանրամասներ' }));

      const drawer = await screen.findByRole('dialog', {
        name: 'Airbnb calendar',
      });
      expect(useConnectionSyncRunsQuery).toHaveBeenCalledWith(5);
      expect(
        within(drawer).getByText(
          'Համաժամեցման գործարկումներ դեռ գրանցված չեն։',
        ),
      ).toBeInTheDocument();
    });

    test('write actions are hidden without inventory.manage_all', () => {
      useAuth.mockReturnValue({ permissions: VIEW });
      renderPage('?listingId=42&tab=connections');
      expect(screen.getByText('Airbnb calendar')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Փորձարկել' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Անջատել' })).toBeNull();
    });

    test('a kind the server cannot reach says so and offers no test or sync', () => {
      useInventoryConnectionsQuery.mockReturnValue(
        ok([{ ...FEED, connector_type: 'CSV' }]),
      );
      renderPage('?listingId=42&tab=connections');
      expect(screen.getByText('Դեռ չի աջակցվում')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Փորձարկել' })).toBeNull();
      expect(
        screen.getByRole('button', { name: 'Անջատել' }),
      ).toBeInTheDocument();
    });
  });
});

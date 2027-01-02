import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as bookingsApi from '../../../../api/bookings.js';
import * as searchApi from '../../../../api/search.js';
import PartnerBookingsPageContent from './PartnerBookingsPageContent.jsx';

vi.mock('../../../../api/bookings.js');
vi.mock('../../../../api/search.js');

const texts = hy.partner.bookings;
const BOOKING = {
  id: 7,
  booking_reference: 'BK-7',
  customer_display_name: 'Ana Smith',
  listing_id: 12,
  listing_title: 'Ararat Hotel',
  status: 'CONFIRMED',
  currency: 'AMD',
  total_amount: '85000.00',
  date_from: '2026-08-01',
  date_to: '2026-08-03',
  start_time: null,
  requested_at: '2026-07-01T10:00:00.000Z',
};

const open = (search = '') =>
  renderPartnerPage(<PartnerBookingsPageContent />, {
    path: '/bookings',
    url: `/bookings${search}`,
  });
const rowOf = async (reference) =>
  within((await screen.findByText(reference)).closest('tr'));
const lastQuery = () => bookingsApi.listMyBookings.mock.lastCall[0];
const view = (name) => screen.getByRole('button', { name: texts.views[name] });

describe('PartnerBookingsPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    bookingsApi.listMyBookings.mockResolvedValue({ data: [BOOKING], meta: {} });
    searchApi.searchListings.mockResolvedValue({
      data: [{ id: 12, title: 'Ararat Hotel' }],
      meta: {},
    });
  });

  test('lists the bookings of the active company, each opening its own page', async () => {
    open();
    const row = await rowOf('BK-7');
    expect(row.getByRole('link', { name: 'BK-7' })).toHaveAttribute(
      'href',
      '/hy/partner/bookings/7',
    );
    expect(row.getByText('Ana Smith')).toBeInTheDocument();
    expect(row.getByText('Ararat Hotel')).toBeInTheDocument();
    expect(lastQuery()).toMatchObject({ partnerId: COMPANY_ID });
    expect(lastQuery().status).toBeUndefined();
    expect(view('all')).toHaveAttribute('aria-pressed', 'true');
  });

  test('a period can break after its dash, never inside a day', async () => {
    open();
    const row = await rowOf('BK-7');
    const [, , dates] = row.getAllByRole('cell');
    const lines = dates.textContent.split(' ');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/–$/);
  });

  test('a guest without a name and a listing without a title still read well', async () => {
    bookingsApi.listMyBookings.mockResolvedValue({
      data: [{ ...BOOKING, customer_display_name: null, listing_title: null }],
      meta: {},
    });
    open();
    const row = await rowOf('BK-7');
    expect(row.getByText(texts.unnamedGuest)).toBeInTheDocument();
    expect(
      row.getByText(
        hy.workspace.common.recordNumber.replace('{{id}}', BOOKING.listing_id),
      ),
    ).toBeInTheDocument();
  });

  test('a view asks its question and stays in the address', async () => {
    const user = userEvent.setup();
    open('?keyword=Ana&sort=oldest');
    await rowOf('BK-7');
    await user.click(view('requests'));

    await waitFor(() =>
      expect(lastQuery()).toMatchObject({
        status: 'PENDING_VENDOR',
        sort: 'oldest',
      }),
    );
    // A view replaces what was searched for before, and keeps the order.
    expect(lastQuery().keyword).toBeUndefined();
    expect(address()).toBe(
      '/hy/partner/bookings?status=PENDING_VENDOR&sort=oldest',
    );
    expect(view('requests')).toHaveAttribute('aria-pressed', 'true');
    expect(view('all')).toHaveAttribute('aria-pressed', 'false');
  });

  test('opens with the filters its address names', async () => {
    open('?status=CONFIRMED&listingId=12&from=2026-08-01&to=2026-08-31');
    await rowOf('BK-7');
    expect(lastQuery()).toMatchObject({
      status: 'CONFIRMED',
      listingId: '12',
      from: '2026-08-01',
      to: '2026-08-31',
    });
    Object.keys(texts.views)
      .filter((name) => name !== 'label')
      .forEach((name) =>
        expect(view(name)).toHaveAttribute('aria-pressed', 'false'),
      );
  });

  test('finds a booking by guest or reference', async () => {
    const user = userEvent.setup();
    open();
    await rowOf('BK-7');
    await user.type(
      screen.getByRole('textbox', { name: texts.filters.keywordLabel }),
      'BK-7{Enter}',
    );
    await waitFor(() => expect(lastQuery().keyword).toBe('BK-7'));
  });

  test.each([
    ['', texts.none.title],
    ['?status=EXPIRED', texts.filtered.title],
  ])(
    'with "%s" nothing found is explained as "%s"',
    async (search, explanation) => {
      bookingsApi.listMyBookings.mockResolvedValue({ data: [], meta: {} });
      open(search);
      expect(await screen.findByText(explanation)).toBeInTheDocument();
    },
  );
});

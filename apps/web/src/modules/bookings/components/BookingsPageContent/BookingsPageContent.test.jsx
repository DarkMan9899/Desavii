import { describe, test, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import customerBookingRow from '../../../../../tests/customerFixtures.js';
import renderAccountPage, {
  address,
} from '../../../../../tests/renderAccountPage.jsx';
import { listMyBookings } from '../../../../api/bookings.js';
import BookingsPageContent from './BookingsPageContent.jsx';

vi.mock('../../../../api/bookings.js');

const texts = hy.bookings.list;

const renderPage = (search = '') =>
  renderAccountPage(<BookingsPageContent />, {
    path: '/bookings',
    url: `/bookings${search}`,
  });
const answer = (rows, cursor = null) =>
  listMyBookings.mockResolvedValue({
    data: rows,
    meta: { next_cursor: cursor },
  });
const lastAsked = () => listMyBookings.mock.lastCall[0];

describe('BookingsPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    answer([]);
  });

  test('a new customer is shown where to find a place', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(
      await screen.findByRole('heading', { name: texts.empty.title }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: texts.findPlace }));
    expect(address()).toBe('/hy/search');
  });

  test('shows each booking once, linked to its own page', async () => {
    answer([
      customerBookingRow(),
      customerBookingRow({ id: 2, listing_title: 'Old Mill' }),
    ]);
    renderPage();
    expect(
      await screen.findByRole('link', { name: 'Sunset Ridge Villa' }),
    ).toHaveAttribute('href', '/hy/account/bookings/1');
    expect(screen.getByRole('link', { name: 'Old Mill' })).toHaveAttribute(
      'href',
      '/hy/account/bookings/2',
    );
  });

  test('asks for the group, the status and the order in the address', async () => {
    renderPage('?group=closed&status=EXPIRED&sort=oldest');
    await screen.findByText(texts.emptyFilter);
    expect(lastAsked()).toMatchObject({
      group: 'closed',
      status: 'EXPIRED',
      sort: 'oldest',
    });
  });

  test('trips ahead come with the nearest first, the rest with the newest', async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(lastAsked().sort).toBe('newest'));
    await user.click(screen.getByRole('tab', { name: texts.groups.upcoming }));
    await waitFor(() =>
      expect(lastAsked()).toMatchObject({ group: 'upcoming', sort: 'soonest' }),
    );
    expect(address()).toBe('/hy/account/bookings?group=upcoming');
  });

  test('what the address asks for and does not exist is not sent', async () => {
    renderPage('?group=none&status=CONFIRMED_BY_MAGIC&sort=price');
    await waitFor(() => expect(listMyBookings).toHaveBeenCalled());
    expect(lastAsked().group).toBeUndefined();
    expect(lastAsked().status).toBeUndefined();
    expect(lastAsked().sort).toBe('newest');
  });

  test('choosing a group forgets a status it cannot have', async () => {
    const user = userEvent.setup();
    renderPage('?group=closed&status=EXPIRED');
    await user.click(
      await screen.findByRole('tab', { name: texts.groups.past }),
    );
    await waitFor(() => expect(lastAsked().group).toBe('past'));
    expect(lastAsked().status).toBeUndefined();
  });

  test('an empty group says which, and leads back to all', async () => {
    const user = userEvent.setup();
    renderPage('?group=requests');
    expect(
      await screen.findByText(texts.emptyGroup.requests),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: texts.showAll }));
    expect(address()).toBe('/hy/account/bookings');
  });

  test('loads the next part after the first', async () => {
    answer([customerBookingRow()], 'next');
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('link', { name: 'Sunset Ridge Villa' });
    answer([customerBookingRow({ id: 2, listing_title: 'Old Mill' })]);
    await user.click(
      screen.getByRole('button', { name: hy.workspace.common.loadMore }),
    );
    await screen.findByRole('link', { name: 'Old Mill' });
    expect(lastAsked().cursor).toBe('next');
    expect(
      screen.getByRole('link', { name: 'Sunset Ridge Villa' }),
    ).toBeInTheDocument();
  });

  test('a failure can be tried again', async () => {
    listMyBookings.mockRejectedValueOnce(new Error('down'));
    const user = userEvent.setup();
    renderPage();
    const alert = await screen.findByRole('alert');
    await user.click(
      within(alert).getByRole('button', { name: texts.error.retry }),
    );
    expect(await screen.findByText(texts.empty.title)).toBeInTheDocument();
  });
});

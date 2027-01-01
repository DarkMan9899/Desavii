import { describe, test, expect, vi, beforeEach } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import hy from '../../../../../public/locales/hy/common.json';
import customerBookingRow from '../../../../../tests/customerFixtures.js';
import renderAccountPage from '../../../../../tests/renderAccountPage.jsx';
import { listMyBookings } from '../../../../api/bookings.js';
import { listFavorites } from '../../../../api/favorites.js';
import { listConversations } from '../../../../api/messaging.js';
import { listNotifications } from '../../../../api/notifications.js';
import { getBusinessToday } from '../../../../utils/businessDate.js';
import DashboardOverviewContent from './DashboardOverviewContent.jsx';

vi.mock('../../../../api/bookings.js');
vi.mock('../../../../api/favorites.js');
vi.mock('../../../../api/messaging.js');
vi.mock('../../../../api/notifications.js');
vi.mock('../../../ai/index.js', () => ({
  RecommendationsSection: () => null,
}));

const texts = hy.dashboard;
const EMPTY = { data: [], meta: { next_cursor: null, total: 0 } };

function answer({ upcoming = [], requests = [] }) {
  listMyBookings.mockImplementation(async ({ group }) => ({
    data: { upcoming, requests }[group],
    meta: { next_cursor: null },
  }));
}

const renderPage = () =>
  renderAccountPage(<DashboardOverviewContent />, { path: '/' });
const region = (name) => screen.getByRole('region', { name });

describe('DashboardOverviewContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    answer({});
    listFavorites.mockResolvedValue(EMPTY);
    listConversations.mockResolvedValue(EMPTY);
    listNotifications.mockResolvedValue(EMPTY);
  });

  test('a new customer is greeted and shown where to start, without empty lists', async () => {
    renderPage();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Բարի վերադարձ, Ana' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: texts.start.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: texts.start.search }),
    ).toHaveAttribute('href', '/hy/search');
    expect(
      screen.queryByRole('region', { name: texts.requests.heading }),
    ).not.toBeInTheDocument();
    expect(await screen.findByText(texts.changes.empty)).toBeInTheDocument();
    expect(await screen.findByText(texts.messages.empty)).toBeInTheDocument();
    expect(await screen.findByText(texts.saved.empty)).toBeInTheDocument();
  });

  test('the rest of the page waits for the trips, but is already asked for', async () => {
    const answers = {};
    listMyBookings.mockImplementation(
      ({ group }) =>
        new Promise((resolve) => {
          answers[group] = () => resolve(EMPTY);
        }),
    );
    renderPage();
    const news = await screen.findByText(texts.changes.empty);
    expect(news).not.toBeVisible();

    act(() => answers.upcoming());
    expect(
      await screen.findByRole('heading', { name: texts.start.title }),
    ).toBeVisible();
    expect(news).not.toBeVisible();

    act(() => answers.requests());
    await waitFor(() => expect(news).toBeVisible());
  });

  test('the nearest trip comes first and only once, later ones below it', async () => {
    answer({
      upcoming: [
        customerBookingRow({ id: 1, listing_title: 'Nearest' }),
        customerBookingRow({ id: 2, listing_title: 'Later' }),
      ],
    });
    renderPage();
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Nearest' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Nearest')).toHaveLength(1);
    expect(
      screen.getByRole('link', { name: texts.nextTrip.viewDetails }),
    ).toHaveAttribute('href', '/hy/account/bookings/1');
    expect(
      within(region(texts.upcoming.heading)).getByRole('link', {
        name: 'Later',
      }),
    ).toHaveAttribute('href', '/hy/account/bookings/2');
    expect(listMyBookings).toHaveBeenCalledWith(
      expect.objectContaining({ group: 'upcoming', sort: 'soonest' }),
    );
  });

  test('a stay under way is not called the next one', async () => {
    const today = getBusinessToday();
    answer({
      upcoming: [
        customerBookingRow({ date_from: today, date_to: '2999-01-02' }),
      ],
    });
    renderPage();
    expect(await screen.findByText(texts.nextTrip.current)).toBeInTheDocument();
    expect(screen.queryByText(texts.nextTrip.heading)).not.toBeInTheDocument();
  });

  test('a request stands apart and says that nothing is reserved yet', async () => {
    answer({
      requests: [
        customerBookingRow({
          id: 3,
          status: 'PENDING_VENDOR',
          listing_title: 'Asked for',
        }),
      ],
    });
    renderPage();
    await screen.findByRole('link', { name: 'Asked for' });
    const requests = region(texts.requests.heading);
    expect(requests).toHaveTextContent(texts.requests.description);
    expect(
      within(requests).getByRole('link', { name: texts.viewAll }),
    ).toHaveAttribute('href', '/hy/account/bookings?group=requests');
    // It is no trip yet: the page still offers to find one.
    expect(
      screen.getByRole('heading', { name: texts.start.title }),
    ).toBeInTheDocument();
  });

  test('one failing part is told and tried again, the rest stays', async () => {
    listMyBookings.mockImplementation(async ({ group }) => {
      if (group === 'upcoming') throw new Error('down');
      return {
        data: [
          customerBookingRow({
            status: 'PENDING_VENDOR',
            listing_title: 'Asked for',
          }),
        ],
        meta: {},
      };
    });
    const user = userEvent.setup();
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(
      await screen.findByRole('link', { name: 'Asked for' }),
    ).toBeInTheDocument();
    // Unknown is not the same as none.
    expect(
      screen.queryByRole('heading', { name: texts.start.title }),
    ).not.toBeInTheDocument();

    answer({ upcoming: [customerBookingRow({ listing_title: 'Back' })] });
    await user.click(
      within(alert).getByRole('button', { name: hy.bookings.list.error.retry }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Back' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('news and conversations lead to their own pages', async () => {
    listNotifications.mockResolvedValue({
      data: [
        {
          id: 9,
          event_type: 'booking.confirmed',
          category: 'BOOKING',
          resource_type: 'booking',
          resource_id: 1,
          payload: { bookingReference: 'BK-42' },
          is_read: false,
          created_at: '2026-07-01T00:00:00Z',
        },
      ],
      meta: {},
    });
    renderPage();
    expect(await screen.findByRole('link', { name: /BK-42/ })).toHaveAttribute(
      'href',
      '/hy/account/bookings/1',
    );
    expect(listNotifications).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'BOOKING' }),
    );
    expect(
      within(region(texts.changes.heading)).queryByRole('button'),
    ).not.toBeInTheDocument();
  });

  test('saved places show the latest three of all there are', async () => {
    listFavorites.mockResolvedValue({
      data: [1, 2, 3, 4].map((id) => ({
        favorite_id: id,
        listing_id: id,
        listing_type: 'HOTEL',
        category_slug: 'hotels',
        status: 'PUBLISHED',
        slug: `place-${id}`,
        title: `Place ${id}`,
        city_name: 'Yerevan',
        price_amount: '100.00',
        price_currency_code: 'USD',
      })),
      meta: { next_cursor: null, total: 7 },
    });
    renderPage();
    expect(await screen.findByText('Place 3')).toBeInTheDocument();
    expect(screen.queryByText('Place 4')).not.toBeInTheDocument();
    expect(screen.getByText('7 պահպանված վայր')).toBeInTheDocument();
  });
});

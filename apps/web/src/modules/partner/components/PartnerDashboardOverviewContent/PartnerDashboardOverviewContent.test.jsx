import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as messagingApi from '../../../../api/messaging.js';
import * as notificationsApi from '../../../../api/notifications.js';
import * as partnersApi from '../../../../api/partners.js';
import * as reviewsApi from '../../../../api/reviews.js';
import PartnerDashboardOverviewContent from './PartnerDashboardOverviewContent.jsx';

vi.mock('../../../../api/messaging.js');
vi.mock('../../../../api/notifications.js');
vi.mock('../../../../api/partners.js');
vi.mock('../../../../api/reviews.js');
vi.mock('../../../payments/index.js', () => ({
  // eslint-disable-next-line react/jsx-no-literals -- test stub
  PartnerPayableBalanceCard: () => <p>payable-balance-card</p>,
}));
vi.mock('../../../ai/index.js', () => ({ AskAiButton: () => null }));

const texts = hy.partner.dashboard;
const TODAY = '2026-08-10';
const booking = (id, fields) => ({
  id,
  booking_reference: `BK-${id}`,
  listing_id: 12,
  listing_title: 'Ararat Hotel',
  customer_display_name: `Guest ${id}`,
  date_from: TODAY,
  date_to: '2026-08-12',
  start_time: null,
  requested_at: '2026-08-09T10:00:00.000Z',
  ...fields,
});
const NOTHING = { total: 0, items: [] };
// Half an hour over, so that a slow run still counts three full hours.
const IN_THREE_HOURS = new Date(
  Date.now() + 3.5 * 60 * 60 * 1000,
).toISOString();
const DASHBOARD = {
  today: TODAY,
  range: {
    key: '30d',
    from: '2026-07-12',
    to: TODAY,
    previous_from: '2026-06-12',
    previous_to: '2026-07-11',
  },
  bookings: {
    // More requests than the panel shows.
    pending: { total: 7, items: [booking(1, { answer_by: IN_THREE_HOURS })] },
    today: { total: 1, items: [booking(2)] },
    upcoming: { total: 2, items: [booking(3), booking(4)] },
    activity: {
      received: { current: 12, previous: 9 },
      confirmed: { current: 8, previous: 8 },
      cancelled: { current: 1, previous: 3 },
      by_status: [{ status: 'CONFIRMED', total: 8 }],
      by_day: [
        { day: '2026-08-09', total: 5 },
        { day: TODAY, total: 7 },
      ],
    },
  },
  listings: {
    by_status: { PUBLISHED: 4, DRAFT: 1 },
    attention: {
      total: 1,
      items: [{ id: 30, title: 'Lake House', reason: 'NO_UNITS' }],
    },
  },
  availability: { units: 20, unavailable_today: 6 },
};
// What a company role that manages no listings receives.
const EMPLOYEE_DASHBOARD = { ...DASHBOARD, listings: null };

function open({ role, search = '', data = DASHBOARD } = {}) {
  partnersApi.getPartnerDashboard.mockResolvedValue({ data });
  return renderPartnerPage(<PartnerDashboardOverviewContent />, {
    path: '',
    url: search,
    role,
  });
}
const section = async (title) =>
  within(
    (await screen.findByRole('heading', { name: title })).closest('section'),
  );
const figure = async (name) =>
  (
    await screen.findByText(texts.figures[name], { selector: 'li span' })
  ).closest('li');
const linkIn = (element) => within(element).queryByRole('link');

describe('PartnerDashboardOverviewContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    messagingApi.getUnreadConversationCount.mockResolvedValue({
      data: { unread_count: 2 },
    });
    notificationsApi.listNotifications.mockResolvedValue({
      data: [],
      meta: {},
    });
    notificationsApi.getUnreadCount.mockResolvedValue({
      data: { unread_count: 0 },
    });
    reviewsApi.listCompanyReviews.mockResolvedValue({
      data: [
        {
          id: 9,
          rating: 4,
          title: 'Quiet rooms',
          content: null,
          listing_title: 'Ararat Hotel',
        },
      ],
      meta: { review_count: 10, awaiting_reply: 3, rating_average: 4.5 },
    });
  });

  test.each([
    ['pending', '7', '/hy/partner/bookings?status=PENDING_VENDOR'],
    [
      'today',
      '1',
      `/hy/partner/bookings?status=CONFIRMED&from=${TODAY}&to=${TODAY}`,
    ],
    ['messages', '2', '/hy/partner/messages'],
    ['unavailable', '6', '/hy/partner/calendar'],
  ])('%s counts %s and opens what it counted', async (name, value, href) => {
    open();
    const element = await figure(name);
    await waitFor(() => expect(element).toHaveTextContent(value));
    expect(linkIn(element)).toHaveAttribute('href', href);
  });

  test('units taken today are given out of all units on sale', async () => {
    open();
    expect(await figure('unavailable')).toHaveTextContent(
      texts.figures.outOf.replace('{{value}}', '20'),
    );
  });

  test('a request says how long is left to answer, and opens its booking', async () => {
    open();
    const requests = await section(texts.requests.heading);
    const row = requests.getByRole('link', { name: /Guest 1/ });
    expect(row).toHaveAttribute('href', '/hy/partner/bookings/1');
    expect(row).toHaveTextContent(
      hy.partner.bookings.deadline.hoursLeft.replace('{{value}}', '3'),
    );
    expect(
      requests.getByRole('link', {
        name: texts.showAll.replace('{{value}}', '7'),
      }),
    ).toHaveAttribute('href', '/hy/partner/bookings?status=PENDING_VENDOR');
  });

  test('a day with nothing to do says so', async () => {
    open({
      data: {
        ...DASHBOARD,
        bookings: {
          ...DASHBOARD.bookings,
          pending: NOTHING,
          today: NOTHING,
          upcoming: NOTHING,
        },
      },
    });
    expect(await screen.findByText(texts.requests.empty)).toBeInTheDocument();
    expect(screen.getByText(texts.today.empty)).toBeInTheDocument();
    expect(screen.getByText(texts.upcoming.empty)).toBeInTheDocument();
  });

  test('listings are counted by status, and those that need somebody are named', async () => {
    open();
    const listings = await section(texts.listings.heading);
    const status = (key) => hy.admin.listingModeration.status[key];
    expect(
      listings.getByRole('link', { name: status('PUBLISHED') }).closest('li'),
    ).toHaveTextContent('4');
    expect(
      listings.queryByRole('link', { name: status('ARCHIVED') }),
    ).not.toBeInTheDocument();
    const attention = listings.getByRole('link', { name: 'Lake House' });
    expect(attention).toHaveAttribute('href', '/hy/partner/listings/30');
    expect(attention.closest('li')).toHaveTextContent(
      texts.listings.reasons.NO_UNITS,
    );
  });

  test('the period is part of the address and is compared to the one before', async () => {
    open({ search: '?range=7d' });
    const received = (
      await screen.findByText(texts.activity.received, { selector: 'li span' })
    ).closest('li');
    expect(received).toHaveTextContent('12');
    expect(received).toHaveTextContent('9');
    expect(linkIn(received)).toHaveAttribute(
      'href',
      `/hy/partner/bookings?createdFrom=2026-07-12&createdTo=${TODAY}`,
    );
    expect(partnersApi.getPartnerDashboard).toHaveBeenCalledWith(
      COMPANY_ID,
      expect.objectContaining({ range: '7d' }),
    );
  });

  // Phase 1.4 (D24): finances are the owner's; listings and reviews are
  // administered by owners and managers; bookings are everybody's work.
  test.each([
    ['OWNER', { finances: true, listings: true, reviews: true }],
    ['MANAGER', { finances: false, listings: true, reviews: true }],
    ['BOOKING_MANAGER', { finances: false, listings: false, reviews: false }],
    ['EDITOR', { finances: false, listings: false, reviews: false }],
    ['ANALYTICS_VIEWER', { finances: false, listings: false, reviews: false }],
  ])('a %s sees %o', async (role, sees) => {
    open({ role, data: sees.listings ? DASHBOARD : EMPLOYEE_DASHBOARD });
    expect(await section(texts.requests.heading)).toBeTruthy();
    const isShown = (query) => Boolean(query);
    expect({
      finances: isShown(screen.queryByText('payable-balance-card')),
      listings: isShown(
        screen.queryByRole('button', { name: hy.partner.listings.create }),
      ),
      reviews: isShown(
        screen.queryByRole('heading', { name: texts.reviews.heading }),
      ),
    }).toEqual(sees);
    // Not even asked for: the answer would be a refusal.
    expect(reviewsApi.listCompanyReviews.mock.calls.length > 0).toBe(
      sees.reviews,
    );
  });

  test('what waits in the reviews is what the panel leads to', async () => {
    open();
    const reviews = await section(texts.reviews.heading);
    expect(await reviews.findByText('Quiet rooms')).toBeInTheDocument();
    expect(
      reviews.getByRole('link', {
        name: texts.reviews.awaiting.replace('{{value}}', '3'),
      }),
    ).toHaveAttribute('href', '/hy/partner/reviews?replyStatus=awaiting');
  });

  test('creating a listing is one press away', async () => {
    const user = userEvent.setup();
    open();
    await user.click(
      await screen.findByRole('button', { name: hy.partner.listings.create }),
    );
    expect(address()).toBe('/hy/partner/listings/new');
  });

  // `mockResolvedValue` in `open` leaves the one refusal first in line.
  test('a dashboard that could not be loaded can be asked for again', async () => {
    const user = userEvent.setup();
    partnersApi.getPartnerDashboard.mockRejectedValueOnce({ status: 500 });
    open();
    expect(await screen.findByText(texts.error.title)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: hy.workspace.common.retry }),
    );
    await waitFor(() =>
      expect(screen.queryByText(texts.error.title)).not.toBeInTheDocument(),
    );
  });
});

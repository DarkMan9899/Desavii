import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import AdminDashboardOverviewContent from './AdminDashboardOverviewContent.jsx';
import { useAdminDashboardQuery } from '../../queries/useAdminDashboardQuery.js';
import { useAdminSystemHealthQuery } from '../../queries/useAdminSystemHealthQuery.js';
import { useAuth } from '../../../../contexts/AuthContext.jsx';

vi.mock('../../queries/useAdminDashboardQuery.js', () => ({
  useAdminDashboardQuery: vi.fn(),
}));
vi.mock('../../queries/useAdminSystemHealthQuery.js', () => ({
  useAdminSystemHealthQuery: vi.fn(),
}));
vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

// The permission sets seeded for each admin-area role
// (`seeds/004_roles_and_permissions.js`), limited to the ones that decide
// what the dashboard shows.
const ADMIN_PERMISSIONS = [
  'user.list',
  'user.view',
  'partner.verify',
  'partner.moderate',
  'listing.moderate',
  'booking.view_all',
  'review.moderate',
  'contact.manage',
  'promotion.mark_paid',
  'inventory.view_all',
  'audit.view',
  'ai.admin_tools',
  'blog.manage',
  'cms.manage',
];
const MODERATOR_PERMISSIONS = [
  'partner.verify',
  'partner.moderate',
  'listing.moderate',
  'review.moderate',
];

const comparison = (current, previous) => ({ current, previous });
const DATA = {
  range: { key: '30d', from: '2026-11-27', to: '2026-12-26' },
  counts: {
    users: 28,
    partners: 6,
    active_partners: 4,
    listings: 80,
    published_listings: 40,
    bookings: 152,
    completed_bookings: 32,
    reviews: 9,
  },
  pending_actions: {
    pending_partners: 1,
    pending_listings: 8,
    pending_bookings: 41,
    refund_reviews: 2,
    pending_reviews: 0,
    new_inquiries: 3,
    requested_promotions: 0,
    paid_promotions: 5,
    failing_connections: 7,
    open_conflicts: 0,
  },
  period: {
    users: comparison(12, 5),
    partners: comparison(1, 1),
    listings: comparison(0, 3),
    bookings: comparison(20, 25),
    reviews: comparison(2, 0),
    review_reports: comparison(0, 0),
    inquiries: comparison(4, 4),
  },
  users_by_day: [{ day: '2026-12-26', total: 12 }],
  bookings_by_day: [{ day: '2026-12-26', total: 20 }],
  bookings_by_status: [
    { status: 'CONFIRMED', total: 15 },
    { status: 'PENDING_VENDOR', total: 5 },
  ],
  booking_value_by_currency: [{ currency_code: 'AMD', total: 500000 }],
  recent_activity: [
    {
      id: 1,
      action: 'user.logged_in',
      target_type: 'user',
      target_id: 62,
      created_at: '2026-12-26T08:00:00.000Z',
      actor_name: 'Ani Petrosyan',
    },
  ],
};
// What the API answers a Moderator: the rest is not theirs to know.
const MODERATOR_DATA = {
  ...DATA,
  counts: {
    ...DATA.counts,
    users: null,
    bookings: null,
    completed_bookings: null,
  },
  pending_actions: {
    ...DATA.pending_actions,
    pending_bookings: null,
    refund_reviews: null,
    new_inquiries: null,
    requested_promotions: null,
    paid_promotions: null,
    failing_connections: null,
    open_conflicts: null,
  },
  period: { ...DATA.period, users: null, bookings: null, inquiries: null },
  users_by_day: null,
  bookings_by_day: null,
  bookings_by_status: null,
  booking_value_by_currency: null,
  recent_activity: null,
};

function mockDashboard(state) {
  useAdminDashboardQuery.mockReturnValue({
    data: DATA,
    isError: false,
    isPlaceholderData: false,
    refetch: vi.fn(),
    ...state,
  });
}

function mockHealth(cacheStatus) {
  useAdminSystemHealthQuery.mockReturnValue({
    data: {
      database: { status: 'up' },
      cache: { status: cacheStatus },
      queues: [{ name: 'email', status: 'up' }],
    },
  });
}

function renderPage(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/hy/admin${search}`]}>
      <Routes>
        <Route
          path="/:locale/admin"
          element={<AdminDashboardOverviewContent />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

const region = (name) => screen.getByRole('region', { name });
const linkWith = (text) => screen.getByText(text).closest('a');

beforeEach(() => {
  vi.clearAllMocks();
  useAuth.mockReturnValue({ permissions: ADMIN_PERMISSIONS });
  mockDashboard();
  mockHealth('up');
});

describe('AdminDashboardOverviewContent (apps/web/src/modules/admin)', () => {
  test('shows the marketplace-overview heading while the figures load', () => {
    mockDashboard({ data: undefined });
    renderPage();
    expect(
      screen.getByRole('heading', { name: 'Շուկայի ընդհանուր տեսք' }),
    ).toBeInTheDocument();
  });

  test('shows a retryable error state on failure', async () => {
    const refetch = vi.fn();
    mockDashboard({ data: undefined, isError: true, refetch });
    const user = userEvent.setup();
    renderPage();
    expect(
      screen.getByText('Վահանակը բեռնելիս ինչ-որ բան սխալ գնաց։'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Կրկին փորձել' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  test.each([
    [
      'Հաստատում սպասող գործընկերներ',
      '1',
      '/hy/admin/partners?verificationStatus=PENDING',
    ],
    ['Մոդերացիա սպասող հայտարարություններ', '8', '/hy/admin/listings'],
    [
      'Մոդերացիա սպասող կարծիքներ',
      '0',
      '/hy/admin/reviews?moderationStatus=PENDING&hasReports=',
    ],
    [
      'Վաճառողի պատասխան սպասող ամրագրումներ',
      '41',
      '/hy/admin/bookings?status=PENDING_VENDOR',
    ],
    [
      'Ձեռքով որոշվող վերադարձներ',
      '2',
      '/hy/admin/bookings?refundStatus=REQUIRES_MANUAL_REVIEW',
    ],
    ['Նոր հարցումներ', '3', '/hy/admin/contact-inquiries?status=NEW'],
    [
      'Հաստատման սպասող վճարված առաջխաղացումներ',
      '5',
      '/hy/admin/promotions?status=PAID_MANUAL',
    ],
    [
      'Չաշխատող օրացույցի կապեր',
      '7',
      '/hy/admin/inventory?connectionStatus=ERROR',
    ],
  ])('waiting work: %s opens exactly those records', (label, count, href) => {
    renderPage();
    expect(linkWith(label)).toHaveAttribute('href', href);
    expect(within(linkWith(label)).getByText(count)).toBeInTheDocument();
  });

  test('says so when nothing waits', () => {
    mockDashboard({
      data: {
        ...DATA,
        pending_actions: Object.fromEntries(
          Object.keys(DATA.pending_actions).map((key) => [key, 0]),
        ),
      },
    });
    renderPage();
    expect(screen.getByText(/Սպասող խնդիրներ չկան/)).toBeInTheDocument();
    expect(screen.queryByText('Նոր հարցումներ')).toBeNull();
  });

  test('totals stand apart from the period and open their own lists', () => {
    renderPage();
    const totals = within(region('Ընդհանուր'));
    expect(totals.getByText('28')).toBeInTheDocument();
    expect(totals.getByText('Ընդհանուր՝ 80')).toBeInTheDocument();
    expect(linkWith('Հրապարակված հայտարարություններ')).toHaveAttribute(
      'href',
      '/hy/admin/listings?status=PUBLISHED',
    );
  });

  test('new records are compared with the period before', () => {
    renderPage();
    const period = within(region('Ժամանակահատվածում'));
    expect(period.getByText('Նախկինում՝ 5 (+7)')).toBeInTheDocument();
    expect(period.getByText(/Նախկինում՝ 25 \([-−]5\)/)).toBeInTheDocument();
    expect(
      period.getByRole('link', { name: /Նոր ամրագրումներ/ }),
    ).toHaveAttribute(
      'href',
      '/hy/admin/bookings?createdFrom=2026-11-27&createdTo=2026-12-26',
    );
    expect(
      screen
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
        .filter((href) => href.includes('status=CONFIRMED')),
    ).toEqual([
      '/hy/admin/bookings?status=CONFIRMED&createdFrom=2026-11-27&createdTo=2026-12-26',
    ]);
  });

  test('booking value is given in its own currency and is not called income', () => {
    renderPage();
    const value = within(region('Ամրագրումների արժեք'));
    expect(value.getByText('AMD')).toBeInTheDocument();
    expect(value.getByText(/500.?000/)).toBeInTheDocument();
    expect(value.getByText(/Սա ստացված գումար չէ/)).toBeInTheDocument();
  });

  test('a day of a chart is readable without seeing it', () => {
    renderPage();
    expect(
      within(
        screen.getByRole('table', { name: 'Նոր օգտատերերն ըստ օրերի' }),
      ).getByRole('cell', { name: '12' }),
    ).toBeInTheDocument();
  });

  test('choosing a range asks for it; one day has no day-by-day chart', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(useAdminDashboardQuery).toHaveBeenLastCalledWith({ range: '30d' });
    expect(screen.getByRole('button', { name: '30 օր' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    mockDashboard({
      data: { ...DATA, range: { from: '2026-12-26', to: '2026-12-26' } },
    });
    await user.click(screen.getByRole('button', { name: 'Այսօր' }));
    expect(useAdminDashboardQuery).toHaveBeenLastCalledWith({ range: 'today' });
    expect(
      screen.queryByRole('table', { name: 'Նոր օգտատերերն ըստ օրերի' }),
    ).toBeNull();
  });

  test('custom dates come from the address, and too many are refused', () => {
    const { unmount } = renderPage(
      '?range=custom&from=2026-01-05&to=2026-02-05',
    );
    expect(useAdminDashboardQuery).toHaveBeenLastCalledWith({
      range: 'custom',
      from: '2026-01-05',
      to: '2026-02-05',
    });
    unmount();
    renderPage('?range=custom&from=2020-01-05&to=2026-02-05');
    expect(useAdminDashboardQuery).toHaveBeenLastCalledWith({ range: '30d' });
    expect(
      screen.getByText('Ընտրեք առավելագույնը 366 օր։'),
    ).toBeInTheDocument();
  });

  test('activity says who did what to which record', () => {
    renderPage();
    const activity = within(region('Վերջին ակտիվությունը'));
    expect(activity.getByText('Ani Petrosyan')).toBeInTheDocument();
    expect(activity.getByRole('link', { name: /62/ })).toHaveAttribute(
      'href',
      '/hy/admin/users/62',
    );
    expect(
      activity.getByRole('link', { name: 'Ամբողջ պատմությունը' }),
    ).toHaveAttribute('href', '/hy/admin/audit-logs');
  });

  test('a Moderator sees only the sections a Moderator can open', () => {
    useAuth.mockReturnValue({ permissions: MODERATOR_PERMISSIONS });
    mockDashboard({ data: MODERATOR_DATA });
    renderPage();
    const opened = new Set(
      screen
        .getAllByRole('link')
        .map((link) => link.getAttribute('href').split('?')[0]),
    );
    expect([...opened].sort()).toEqual([
      '/hy/admin/listings',
      '/hy/admin/messages',
      '/hy/admin/partners',
      '/hy/admin/reviews',
    ]);
    expect(screen.queryByText('Ամրագրումների արժեք')).toBeNull();
    expect(screen.queryByText('Վերջին ակտիվությունը')).toBeNull();
  });

  test('a part of the system that does not answer is named', () => {
    const { unmount } = renderPage();
    expect(screen.queryByRole('alert')).toBeNull();
    unmount();
    mockHealth('down');
    renderPage();
    expect(screen.getByRole('alert')).toHaveTextContent(/Չի պատասխանում՝/);
    expect(within(screen.getByRole('alert')).getByRole('link')).toHaveAttribute(
      'href',
      '/hy/admin/system-health',
    );
  });

  test('a chart can be read as a table instead, and turned back', async () => {
    renderPage();
    const [toggle] = screen.getAllByRole('button', {
      name: 'Ցույց տալ աղյուսակով',
    });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const scrollableAreas = () =>
      screen.getAllByRole('region').filter(({ tabIndex }) => tabIndex === 0);
    const [area] = scrollableAreas();
    expect(within(area).getAllByRole('row').length).toBeGreaterThan(1);
    await userEvent.click(toggle);
    expect(scrollableAreas()).toEqual([]);
  });
});

import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import AdminDashboardOverviewContent from './AdminDashboardOverviewContent.jsx';
import { useAdminDashboardQuery } from '../../queries/useAdminDashboardQuery.js';
import { useAuth } from '../../../../contexts/AuthContext.jsx';

vi.mock('../../queries/useAdminDashboardQuery.js', () => ({
  useAdminDashboardQuery: vi.fn(),
}));
vi.mock('../../../../contexts/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

// The permission sets seeded for each admin-area role
// (`seeds/004_roles_and_permissions.js`), limited to the three that gate
// the attention tiles.
const ADMIN_PERMISSIONS = [
  'partner.verify',
  'partner.moderate',
  'listing.moderate',
  'booking.view_all',
];
const MODERATOR_PERMISSIONS = [
  'partner.verify',
  'partner.moderate',
  'listing.moderate',
];
const SUPPORT_PERMISSIONS = ['booking.view_all'];

const PENDING_DATA = {
  counts: {},
  pending_actions: {
    pending_partners: 2,
    pending_listings: 4,
    pending_bookings: 6,
  },
  booking_value_by_currency: [],
  bookings_by_day: [],
  recent_activity: [],
};

beforeEach(() => {
  useAuth.mockReturnValue({ permissions: ADMIN_PERMISSIONS });
});

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/hy/admin']}>
      <Routes>
        <Route
          path="/:locale/admin"
          element={<AdminDashboardOverviewContent />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AdminDashboardOverviewContent (apps/web/src/modules/admin)', () => {
  test('shows the marketplace-overview heading', () => {
    useAdminDashboardQuery.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();
    expect(
      screen.getByRole('heading', { name: 'Շուկայի ընդհանուր տեսք' }),
    ).toBeInTheDocument();
  });

  test('shows a retryable error state on failure', async () => {
    const refetch = vi.fn();
    useAdminDashboardQuery.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch,
    });
    const user = userEvent.setup();
    renderPage();

    expect(
      screen.getByText('Վահանակը բեռնելիս ինչ-որ բան սխալ գնաց։'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Կրկին փորձել' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  test('renders real counts, pending actions, booking value, and empty activity', () => {
    useAdminDashboardQuery.mockReturnValue({
      data: {
        counts: {
          users: 28,
          partners: 6,
          listings: 80,
          published_listings: 40,
          bookings: 152,
          completed_bookings: 32,
        },
        pending_actions: {
          pending_partners: 1,
          pending_listings: 8,
          pending_bookings: 40,
        },
        booking_value_by_currency: [{ currency_code: 'AMD', total: 500000 }],
        bookings_by_day: [{ day: '2026-07-30', total: 5 }],
        recent_activity: [],
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();

    const usersLabel = screen.getByText('Օգտատերեր');
    expect(
      within(usersLabel.parentElement).getByText('28'),
    ).toBeInTheDocument();

    const partnersPendingLabel = screen.getByText(
      'Հաստատում սպասող գործընկերներ',
    );
    expect(
      within(partnersPendingLabel.parentElement).getByText('1'),
    ).toBeInTheDocument();

    expect(screen.getByText('AMD')).toBeInTheDocument();
    // Armenian (hy) Intl.NumberFormat uses a non-breaking space as the
    // thousands separator, not a comma — the test locale defaults to hy.
    expect(screen.getByText('500', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Ակտիվություն դեռ չկա։')).toBeInTheDocument();
  });

  test('a pending-partners tile links straight into the filtered partner queue', () => {
    useAdminDashboardQuery.mockReturnValue({
      data: {
        counts: {},
        pending_actions: {
          pending_partners: 3,
          pending_listings: 0,
          pending_bookings: 0,
        },
        booking_value_by_currency: [],
        bookings_by_day: [],
        recent_activity: [],
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();

    const link = screen.getByRole('link', {
      name: /3.*Հաստատում սպասող գործընկերներ/s,
    });
    expect(link).toHaveAttribute(
      'href',
      '/hy/admin/partners?verificationStatus=PENDING',
    );
  });

  test('recent activity renders a localized action/target label, never the raw audit-log codes', () => {
    useAdminDashboardQuery.mockReturnValue({
      data: {
        counts: {},
        pending_actions: {
          pending_partners: 0,
          pending_listings: 0,
          pending_bookings: 0,
        },
        booking_value_by_currency: [],
        bookings_by_day: [],
        recent_activity: [
          {
            actor_name: 'Dev Admin',
            action: 'user.status_changed',
            target_type: 'user',
            target_id: 7,
            created_at: '2026-09-04T10:00:00.000Z',
          },
          {
            actor_name: null,
            action: 'wallet.balance_adjusted',
            target_type: 'user',
            target_id: 3,
            created_at: '2026-09-04T09:00:00.000Z',
          },
        ],
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();

    expect(
      screen.getByText(
        'Dev Admin — Փոխվել է օգտատիրոջ կարգավիճակը (Օգտատեր #7)',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/user\.status_changed/)).not.toBeInTheDocument();

    // An action added after this page's own translated catalog still
    // gets a humanized (never raw) fallback, and a null actor falls
    // back to "System" rather than rendering blank.
    expect(
      screen.getByText('Համակարգ — wallet: balance adjusted (Օգտատեր #3)'),
    ).toBeInTheDocument();
  });

  test('zero pending anything shows the all-caught-up state, not three zero tiles', () => {
    useAdminDashboardQuery.mockReturnValue({
      data: {
        counts: {},
        pending_actions: {
          pending_partners: 0,
          pending_listings: 0,
          pending_bookings: 0,
        },
        booking_value_by_currency: [],
        bookings_by_day: [],
        recent_activity: [],
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();

    expect(
      screen.getByText(
        'Սպասող խնդիրներ չկան — ամեն ինչ վերահսկողության տակ է։',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Հաստատում սպասող գործընկերներ'),
    ).not.toBeInTheDocument();
  });

  // Phase 1.4 / TD-004: a shortcut is offered only to a role that may open
  // its section, the same rule as the Admin navigation.
  test('a Moderator sees the partner and listing queues, never the bookings queue', () => {
    useAuth.mockReturnValue({ permissions: MODERATOR_PERMISSIONS });
    useAdminDashboardQuery.mockReturnValue({
      data: PENDING_DATA,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();

    expect(
      screen.getByRole('link', { name: /2.*Հաստատում սպասող գործընկերներ/s }),
    ).toHaveAttribute('href', '/hy/admin/partners?verificationStatus=PENDING');
    expect(screen.getByRole('link', { name: /^4/ })).toHaveAttribute(
      'href',
      '/hy/admin/listings',
    );
    expect(screen.queryByRole('link', { name: /^6/ })).not.toBeInTheDocument();
  });

  test('Support sees only the bookings queue', () => {
    useAuth.mockReturnValue({ permissions: SUPPORT_PERMISSIONS });
    useAdminDashboardQuery.mockReturnValue({
      data: PENDING_DATA,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();

    expect(screen.getByRole('link', { name: /^6/ })).toHaveAttribute(
      'href',
      '/hy/admin/bookings?status=PENDING_VENDOR',
    );
    expect(screen.queryByRole('link', { name: /^2/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^4/ })).not.toBeInTheDocument();
  });

  test('the all-clear state counts only the queues the role can open', () => {
    useAuth.mockReturnValue({ permissions: SUPPORT_PERMISSIONS });
    useAdminDashboardQuery.mockReturnValue({
      data: {
        ...PENDING_DATA,
        pending_actions: {
          pending_partners: 5,
          pending_listings: 5,
          pending_bookings: 0,
        },
      },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();

    expect(
      screen.getByText(
        'Սպասող խնդիրներ չկան — ամեն ինչ վերահսկողության տակ է։',
      ),
    ).toBeInTheDocument();
  });

  test('a role that can open none of the queues gets no attention panel', () => {
    useAuth.mockReturnValue({ permissions: [] });
    useAdminDashboardQuery.mockReturnValue({
      data: PENDING_DATA,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    });
    renderPage();

    expect(
      screen.queryByText(
        'Սպասող խնդիրներ չկան — ամեն ինչ վերահսկողության տակ է։',
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /^[246]/ }),
    ).not.toBeInTheDocument();
  });
});

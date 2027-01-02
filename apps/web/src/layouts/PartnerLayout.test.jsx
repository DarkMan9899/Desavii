import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import hy from '../../public/locales/hy/common.json';
import PartnerLayout from './PartnerLayout.jsx';

vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isBootstrapping: false,
    user: { id: 1, first_name: 'Ana', last_name: 'Smith' },
    logout: vi.fn(),
  }),
}));

// The layout reads the active company via `usePartnerContext` — mocked
// here the same way
// `PartnerDashboardOverviewContent.test.jsx` mocks it, rather than
// wrapping every `renderAt` call in a real `PartnerProvider` (which
// would also need a real `partnerships` array from `useAuth`).
const mockUsePartnerContext = vi.fn(() => ({
  activePartner: {
    partner_id: 3,
    display_name: 'Ararat Travel',
    role: 'OWNER',
    verification_status: 'APPROVED',
  },
}));

const mockSetActivePartnerId = vi.fn(() => true);

// Phase 1.5: the real context always carries `partnerships` and the
// setter too. A test that only sets `activePartner` gets the one-company
// shape `PartnerProvider` would produce; a test may override either.
vi.mock('../contexts/PartnerContext.jsx', async (importOriginal) => ({
  // Nothing provides it here, as on a page outside the workspaces.
  ...(await importOriginal()),
  usePartnerContext: () => {
    const context = mockUsePartnerContext();
    return {
      partnerships: [context.activePartner],
      activePartnerId: context.activePartner.partner_id,
      setActivePartnerId: mockSetActivePartnerId,
      ...context,
    };
  },
}));

// Avoids a real (jsdom-cross-origin-rejected) network attempt for the
// company's logo lookup — this test only cares about the frame.
const mockUseMyCompanyProfileQuery = vi.fn(() => ({ data: undefined }));
vi.mock('../modules/partner/queries/useMyCompanyProfileQuery.js', () => ({
  useMyCompanyProfileQuery: () => mockUseMyCompanyProfileQuery(),
}));

function renderAt(path) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/:locale/partner" element={<PartnerLayout />}>
            <Route index element={<p>overview</p>} />
            <Route path="listings" element={<p>listings</p>} />
            <Route path="listings/new" element={<p>wizard</p>} />
            <Route path="bookings" element={<p>bookings list</p>} />
            <Route path="bookings/:id" element={<p>booking detail</p>} />
            <Route path="calendar" element={<p>calendar</p>} />
            <Route path="analytics/*" element={<p>analytics</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PartnerLayout (apps/web/src/layouts)', () => {
  test('highlights "Ընդհանուր տեսք" (Overview) on the partner root, not Listings/Bookings/Calendar', () => {
    renderAt('/hy/partner');
    expect(
      screen.getByRole('link', { name: 'Ընդհանուր տեսք', current: 'page' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Ամրագրումներ', current: 'page' }),
    ).not.toBeInTheDocument();
  });

  test('highlights "Ամրագրումներ" (Bookings) on the exact list route', () => {
    renderAt('/hy/partner/bookings');
    expect(
      screen.getByRole('link', { name: 'Ամրագրումներ', current: 'page' }),
    ).toBeInTheDocument();
  });

  test('still highlights "Ամրագրումներ" on a nested booking-detail route', () => {
    renderAt('/hy/partner/bookings/7');
    expect(
      screen.getByRole('link', { name: 'Ամրագրումներ', current: 'page' }),
    ).toBeInTheDocument();
  });

  test('still highlights "Հայտարարություններ" on the new-listing wizard route', () => {
    renderAt('/hy/partner/listings/new');
    expect(
      screen.getByRole('link', { name: 'Հայտարարություններ', current: 'page' }),
    ).toBeInTheDocument();
  });

  test('highlights "Օրացույց և գներ" (Calendar and prices) on the calendar route', () => {
    renderAt('/hy/partner/calendar');
    expect(
      screen.getByRole('link', { name: 'Օրացույց և գներ', current: 'page' }),
    ).toBeInTheDocument();
  });

  // Step A6 (Partner Analytics Dashboard UI), brief §5/§62: the nav item
  // is discoverable only to a role whose capability matrix grants
  // VIEW_ANALYTICS — UI-only convenience, never the real authority (the
  // server 403s independently either way).
  test('the figures of one promotion belong to Promotions, those of a listing to Analytics', () => {
    const currentAt = (url) => {
      const { unmount } = renderAt(url);
      const [current] = screen
        .getAllByRole('link', { current: 'page' })
        .map((link) => link.getAttribute('href'));
      unmount();
      return current;
    };

    expect(currentAt('/hy/partner/analytics/promotions/7')).toBe(
      '/hy/partner/promotions',
    );
    expect(currentAt('/hy/partner/analytics/listings/7')).toBe(
      '/hy/partner/analytics',
    );
  });

  test('shows the Analytics nav item for an OWNER (always granted, brief §4/§62)', () => {
    mockUsePartnerContext.mockReturnValue({
      activePartner: {
        partner_id: 3,
        display_name: 'Ararat Travel',
        role: 'OWNER',
        verification_status: 'APPROVED',
      },
    });
    renderAt('/hy/partner');
    expect(
      screen.getByRole('link', { name: 'Վերլուծություն' }),
    ).toBeInTheDocument();
  });

  test('hides the Analytics nav item for a role without VIEW_ANALYTICS (e.g. EDITOR)', () => {
    mockUsePartnerContext.mockReturnValue({
      activePartner: {
        partner_id: 3,
        display_name: 'Ararat Travel',
        role: 'EDITOR',
        verification_status: 'APPROVED',
      },
    });
    renderAt('/hy/partner');
    expect(
      screen.queryByRole('link', { name: 'Վերլուծություն' }),
    ).not.toBeInTheDocument();
  });

  // Phase 1.4 (D24): the sidebar offers exactly what each company role may
  // open — the same matrix the API and `RequirePartnerCapability` enforce.
  // Profile and Staff stay visible to every member (read-only for all but
  // the Owner).
  const NAV_LABEL = 'Գործընկեր';
  const EVERY_ROLE_ITEMS = [
    'Ընդհանուր տեսք',
    'Ամրագրումներ',
    'Օրացույց և գներ',
    'Ընկերության պրոֆիլ',
    'Անձնակազմ',
    'Հաղորդագրություններ',
    'Ծանուցումներ',
  ];
  test.each([
    [
      'OWNER',
      [
        'Հայտարարություններ',
        'Կարծիքներ',
        'Վերլուծություն',
        'Առաջխաղացումներ',
        'Կապակցումներ',
        'AI օգտագործում',
      ],
    ],
    [
      'MANAGER',
      ['Հայտարարություններ', 'Կարծիքներ', 'Վերլուծություն', 'Առաջխաղացումներ'],
    ],
    ['BOOKING_MANAGER', []],
    ['EDITOR', []],
    ['ANALYTICS_VIEWER', []],
  ])('a %s sees exactly its permitted sections', (role, roleItems) => {
    mockUsePartnerContext.mockReturnValue({
      activePartner: {
        partner_id: 3,
        display_name: 'Ararat Travel',
        role,
        verification_status: 'APPROVED',
      },
    });
    renderAt('/hy/partner');

    const nav = screen.getByRole('navigation', { name: NAV_LABEL });
    const labels = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent.trim());
    expect([...labels].sort()).toEqual(
      [...EVERY_ROLE_ITEMS, ...roleItems].sort(),
    );
  });

  describe('company selection (Phase 1.5, multi-company)', () => {
    const SWITCHER_LABEL = 'Ակտիվ ընկերություն';
    const ARARAT = {
      partner_id: 3,
      slug: 'ararat-travel',
      display_name: 'Ararat Travel',
      role: 'OWNER',
      verification_status: 'APPROVED',
    };
    const SEVAN = {
      partner_id: 5,
      slug: 'sevan-stays',
      display_name: 'Sevan Stays',
      role: 'BOOKING_MANAGER',
      verification_status: 'APPROVED',
    };

    test('a one-company workspace names the company and the role, with no selector', () => {
      mockUsePartnerContext.mockReturnValue({ activePartner: ARARAT });
      renderAt('/hy/partner');
      const company = screen.getByRole('link', { name: /Ararat Travel/ });
      expect(company).toHaveAttribute('href', '/hy/partner/profile');
      expect(company).toHaveTextContent('Սեփականատեր');
      expect(
        screen.queryByRole('combobox', { name: SWITCHER_LABEL }),
      ).not.toBeInTheDocument();
    });

    test('a user with several companies can choose any of them', async () => {
      mockSetActivePartnerId.mockClear();
      mockUsePartnerContext.mockReturnValue({
        partnerships: [ARARAT, SEVAN],
        activePartnerId: ARARAT.partner_id,
        activePartner: ARARAT,
      });
      const user = userEvent.setup();
      renderAt('/hy/partner');

      await user.click(screen.getByRole('combobox', { name: SWITCHER_LABEL }));
      expect(
        screen.getByRole('option', { name: 'Ararat Travel' }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('option', { name: 'Sevan Stays' }));

      expect(mockSetActivePartnerId).toHaveBeenCalledWith(5);
    });

    test('the navigation follows the active company role, not another company role', () => {
      mockUsePartnerContext.mockReturnValue({
        partnerships: [ARARAT, SEVAN],
        activePartnerId: SEVAN.partner_id,
        activePartner: SEVAN,
      });
      renderAt('/hy/partner');

      const nav = screen.getByRole('navigation', { name: NAV_LABEL });
      const labels = within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent.trim());
      expect([...labels].sort()).toEqual([...EVERY_ROLE_ITEMS].sort());
    });
  });

  test('another company can be added from every page', () => {
    renderAt('/hy/partner/bookings');
    expect(
      screen.getByRole('link', { name: hy.partner.companySwitcher.addCompany }),
    ).toHaveAttribute('href', '/hy/partner/apply?company=new');
  });

  const standingTexts = hy.workspace.companyStanding;

  test.each([
    ['the membership says so', 'SUSPENDED', undefined, 'SUSPENDED'],
    ['it was suspended meanwhile', 'ACTIVE', 'SUSPENDED', 'SUSPENDED'],
    ['it lost its approval', 'ACTIVE', 'NOT_APPROVED', 'REJECTED', 'REJECTED'],
    ['it waits for approval', 'NOT_APPROVED', undefined, 'PENDING', 'PENDING'],
    ['it was restored meanwhile', 'SUSPENDED', 'ACTIVE', null],
  ])(
    'the company status notice when %s',
    (
      _,
      membershipStanding,
      profileStanding,
      announced,
      verificationStatus = 'APPROVED',
    ) => {
      mockUsePartnerContext.mockReturnValue({
        activePartner: {
          partner_id: 3,
          display_name: 'Ararat Travel',
          role: 'OWNER',
          verification_status: verificationStatus,
          standing: membershipStanding,
        },
      });
      mockUseMyCompanyProfileQuery.mockReturnValue({
        data: profileStanding && {
          standing: profileStanding,
          verification_status: verificationStatus,
        },
      });
      renderAt('/hy/partner/bookings');
      mockUseMyCompanyProfileQuery.mockReturnValue({ data: undefined });

      expect(screen.getByText('bookings list')).toBeInTheDocument();
      const shown = Object.keys(standingTexts).filter(
        (reason) =>
          standingTexts[reason].title &&
          screen.queryByText(standingTexts[reason].title),
      );
      expect(shown).toEqual(announced ? [announced] : []);
    },
  );
});

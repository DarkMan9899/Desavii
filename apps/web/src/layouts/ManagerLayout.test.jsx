import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import hy from '../../public/locales/hy/common.json';
import PartnerContext from '../contexts/PartnerContext.jsx';
import ManagerLayout from './ManagerLayout.jsx';

vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isBootstrapping: false,
    user: { id: 51, first_name: 'Ana', last_name: 'Smith' },
    roles: ['MANAGER'],
    logout: vi.fn(),
  }),
}));

const texts = hy.manager;
const NORTH = {
  partner_id: 11,
  display_name: 'North Hotels',
  role: 'MANAGER',
  verification_status: 'APPROVED',
};
const SOUTH = { ...NORTH, partner_id: 12, display_name: 'South Tours' };
const setActivePartnerId = vi.fn();

function open(path, companies = [NORTH, SOUTH]) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <PartnerContext.Provider
        value={{
          partnerships: companies,
          activePartner: companies[0] ?? null,
          activePartnerId: companies[0]?.partner_id ?? null,
          setActivePartnerId,
        }}
      >
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/:locale/manager" element={<ManagerLayout />}>
              <Route path="*" element={<p data-testid="page" />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </PartnerContext.Provider>
    </QueryClientProvider>,
  );
}
const header = () => within(screen.getByRole('banner'));
const menu = () =>
  within(screen.getAllByRole('navigation', { name: hy.nav.manager })[0]);

describe('ManagerLayout', () => {
  beforeEach(() => vi.clearAllMocks());

  test.each([
    ['/hy/manager/bookings', 'bookings'],
    ['/hy/manager/bookings/7', 'bookings'],
    ['/hy/manager/bookings-by-company', 'bookingsByCompany'],
    ['/hy/manager/listings/7/menu', 'listings'],
    ['/hy/manager/analytics/promotions/7', 'promotions'],
  ])('at %s the menu marks %s', (path, section) => {
    open(path);
    expect(
      menu()
        .getAllByRole('link', { current: 'page' })
        .map((link) => link.textContent),
    ).toEqual([texts.nav[section]]);
  });

  test.each([
    ['SUSPENDED', 'SUSPENDED', 'APPROVED'],
    ['REJECTED', 'NOT_APPROVED', 'REJECTED'],
  ])(
    'a %s company is announced above every page, which still opens',
    (reason, standing, status) => {
      open('/hy/manager/bookings', [
        { ...NORTH, standing, verification_status: status },
      ]);
      expect(
        screen.getByText(hy.workspace.companyStanding[reason].title),
      ).toBeVisible();
      expect(screen.getByTestId('page')).toBeInTheDocument();
    },
  );

  test('an active company is not announced', () => {
    open('/hy/manager/bookings', [{ ...NORTH, standing: 'ACTIVE' }]);
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('every way in stays in the Manager Workspace', () => {
    open('/hy/manager/bookings');
    menu()
      .getAllByRole('link')
      .forEach((link) =>
        expect(link.getAttribute('href')).toMatch(/^\/hy\/manager(\/|$)/),
      );
  });

  test('the header names the selected company and offers the other ones', async () => {
    open('/hy/manager/bookings');
    expect(header().getByText(texts.context.assigned)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(header().getByRole('combobox'));
    await user.click(screen.getByRole('option', { name: 'South Tours' }));
    expect(setActivePartnerId).toHaveBeenCalledWith(12);
  });

  test('with one company there is nothing to choose', () => {
    open('/hy/manager/bookings', [NORTH]);
    expect(header().queryByRole('combobox')).not.toBeInTheDocument();
    expect(
      header().getByRole('link', { name: /North Hotels/ }),
    ).toHaveAttribute('href', '/hy/manager/companies');
  });

  test('without a company the header names none and the menu offers none of its pages', () => {
    open('/hy/manager/notifications', []);
    expect(
      header().queryByText(texts.context.assigned),
    ).not.toBeInTheDocument();
    expect(
      menu().queryByRole('link', { name: texts.nav.bookings }),
    ).not.toBeInTheDocument();
    expect(
      menu().getByRole('link', { name: texts.nav.messages }),
    ).toBeInTheDocument();
  });
});

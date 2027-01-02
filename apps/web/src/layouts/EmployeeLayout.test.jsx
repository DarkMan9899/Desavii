import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import hy from '../../public/locales/hy/common.json';
import PartnerContext from '../contexts/PartnerContext.jsx';
import EmployeeLayout from './EmployeeLayout.jsx';

const NORTH = {
  partner_id: 11,
  display_name: 'North Hotels',
  role: 'BOOKING_MANAGER',
  verification_status: 'APPROVED',
};
const SOUTH = { ...NORTH, partner_id: 12, display_name: 'South Tours' };

vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isBootstrapping: false,
    user: { id: 51, first_name: 'Ana', last_name: 'Smith' },
    roles: ['CUSTOMER'],
    partnerships: [{ partner_id: 11, role: 'BOOKING_MANAGER' }],
    logout: vi.fn(),
  }),
}));

const texts = hy.employee.nav;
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
          activePartner: companies[0],
          activePartnerId: companies[0].partner_id,
          setActivePartnerId,
        }}
      >
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/:locale/employee" element={<EmployeeLayout />}>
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
  within(screen.getAllByRole('navigation', { name: hy.nav.employee })[0]);

describe('EmployeeLayout', () => {
  beforeEach(() => vi.clearAllMocks());

  test.each([
    ['/hy/employee/schedule', 'schedule'],
    ['/hy/employee/bookings/7', 'bookings'],
    ['/hy/employee/listings/7', 'listings'],
    ['/hy/employee/messages/7', 'messages'],
    ['/hy/employee/account', 'account'],
  ])('at %s the menu marks %s', (path, section) => {
    open(path);
    expect(
      menu()
        .getAllByRole('link', { current: 'page' })
        .map((link) => link.textContent),
    ).toEqual([texts[section]]);
  });

  test.each([
    ['SUSPENDED', 'SUSPENDED', 'APPROVED'],
    ['REJECTED', 'NOT_APPROVED', 'REJECTED'],
  ])(
    'a %s company is announced above every page, which still opens',
    (reason, standing, status) => {
      open('/hy/employee/bookings', [
        { ...NORTH, standing, verification_status: status },
      ]);
      expect(
        screen.getByText(hy.workspace.companyStanding[reason].title),
      ).toBeVisible();
      expect(screen.getByTestId('page')).toBeInTheDocument();
    },
  );

  test('adding a company is not part of the Employee Workspace', () => {
    open('/hy/employee/bookings', [NORTH]);
    expect(
      screen.queryByRole('link', {
        name: hy.partner.companySwitcher.addCompany,
      }),
    ).toBeNull();
  });

  test('an active company is not announced', () => {
    open('/hy/employee/bookings', [{ ...NORTH, standing: 'ACTIVE' }]);
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('every way in stays in the Employee Workspace', () => {
    open('/hy/employee/bookings');
    const links = menu().getAllByRole('link');
    expect(links).toHaveLength(9);
    links.forEach((link) =>
      expect(link.getAttribute('href')).toMatch(/^\/hy\/employee(\/|$)/),
    );
  });

  test('the header names the workspace, the company and the role in it', () => {
    open('/hy/employee/bookings', [NORTH]);
    // The same word twice: the workspace, and the role in the company.
    expect(hy.workspace.shell.names.employee).toBe(
      hy.partner.staff.roles.BOOKING_MANAGER,
    );
    expect(
      header().getAllByText(hy.workspace.shell.names.employee),
    ).toHaveLength(2);
    expect(
      header().getByRole('link', { name: /North Hotels/ }),
    ).toHaveAttribute('href', '/hy/employee/company');
    expect(header().queryByRole('combobox')).not.toBeInTheDocument();
  });

  test('with several companies the header offers the other ones', async () => {
    open('/hy/employee/bookings');
    const user = userEvent.setup();
    await user.click(header().getByRole('combobox'));
    await user.click(screen.getByRole('option', { name: 'South Tours' }));
    expect(setActivePartnerId).toHaveBeenCalledWith(12);
  });
});

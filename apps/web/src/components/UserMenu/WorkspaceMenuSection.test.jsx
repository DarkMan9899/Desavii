import {
  describe,
  test,
  expect,
  vi,
  beforeAll,
  afterAll,
  beforeEach,
} from 'vitest';
import i18n from 'i18next';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import WorkspaceMenuSection from './WorkspaceMenuSection.jsx';

const OWNER = [{ partner_id: 1, role: 'OWNER' }];
const EMPLOYEE = [{ partner_id: 2, role: 'BOOKING_MANAGER' }];

function Destination() {
  const { pathname } = useLocation();
  const where = `at ${pathname}`;
  return <p>{where}</p>;
}

function renderSection({
  roles = [],
  partnerships = [],
  at = '/en',
  onNavigate = vi.fn(),
}) {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <div role="menu">
                <WorkspaceMenuSection
                  roles={roles}
                  partnerships={partnerships}
                  locale="en"
                  onNavigate={onNavigate}
                />
              </div>
              <Destination />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

// English labels read more clearly here; the shared test instance defaults
// to Armenian, so switch for this file and restore it afterwards.
beforeAll(() => i18n.changeLanguage('en'));
afterAll(() => i18n.changeLanguage('hy'));

const items = () =>
  within(screen.getByRole('menu'))
    .queryAllByRole('menuitem')
    .map((item) => [item.textContent, item.getAttribute('href')]);

describe('WorkspaceMenuSection — only the workspaces the guards would open', () => {
  beforeEach(() => window.localStorage.clear());

  test.each([
    ['a plain customer', ['CUSTOMER'], []],
    ['a staff-only admin', ['ADMIN'], []],
    ['a staff-only manager', ['MANAGER'], []],
    ['a staff-only marketing user', ['MARKETING'], []],
  ])(
    '%s has one workspace, so no section is shown',
    (_who, roles, partnerships) => {
      renderSection({ roles, partnerships });
      expect(items()).toEqual([]);
      expect(screen.queryByText('Workspace')).not.toBeInTheDocument();
    },
  );

  test.each([
    [
      'a customer who is a partner member',
      ['CUSTOMER'],
      OWNER,
      [
        ['Customer Account', '/en/account'],
        ['Partner Dashboard', '/en/partner'],
      ],
    ],
    [
      'an employee who is also a platform manager (TD-069)',
      ['CUSTOMER', 'MANAGER'],
      EMPLOYEE,
      [
        ['Customer Account', '/en/account'],
        ['Employee Dashboard', '/en/employee'],
        ['Manager Dashboard', '/en/manager'],
      ],
    ],
    [
      'a moderator who is also a company employee',
      ['CUSTOMER', 'MODERATOR'],
      EMPLOYEE,
      [
        ['Customer Account', '/en/account'],
        ['Employee Dashboard', '/en/employee'],
        ['Moderator Dashboard', '/en/moderator'],
      ],
    ],
    [
      'the owner of one company who is an employee of another',
      ['CUSTOMER'],
      [...OWNER, ...EMPLOYEE],
      [
        ['Customer Account', '/en/account'],
        ['Partner Dashboard', '/en/partner'],
        ['Employee Dashboard', '/en/employee'],
      ],
    ],
    [
      'a customer with every platform role and a company',
      ['CUSTOMER', 'ADMIN', 'MANAGER', 'MARKETING'],
      OWNER,
      [
        ['Customer Account', '/en/account'],
        ['Partner Dashboard', '/en/partner'],
        ['Manager Dashboard', '/en/manager'],
        ['Admin Dashboard', '/en/admin'],
        ['Marketing Dashboard', '/en/marketing'],
      ],
    ],
    [
      'a support agent who is also a customer',
      ['CUSTOMER', 'SUPPORT'],
      [],
      [
        ['Customer Account', '/en/account'],
        ['Admin Dashboard', '/en/admin'],
      ],
    ],
  ])(
    '%s sees exactly their workspaces',
    (_who, roles, partnerships, expected) => {
      renderSection({ roles, partnerships });
      expect(screen.getByText('Workspace')).toBeInTheDocument();
      expect(items()).toEqual(expected);
    },
  );
});

describe('WorkspaceMenuSection — the current workspace', () => {
  const roles = ['CUSTOMER', 'ADMIN', 'MANAGER', 'MARKETING'];
  const partnerships = [...OWNER, ...EMPLOYEE];
  const current = () =>
    within(screen.getByRole('menu'))
      .getAllByRole('menuitem')
      .filter((item) => item.hasAttribute('aria-current'))
      .map((item) => item.textContent);

  test.each([
    ['/en', []],
    ['/en/listings/12', []],
    ['/en/partner/apply', []],
    ['/en/account/bookings', ['Customer Account']],
    ['/en/partner/listings/5/rooms', ['Partner Dashboard']],
    ['/en/employee/schedule', ['Employee Dashboard']],
    ['/en/manager', ['Manager Dashboard']],
    ['/en/admin/users', ['Admin Dashboard']],
    ['/en/marketing/posts', ['Marketing Dashboard']],
  ])('at %s the marked workspace is %j', (at, expected) => {
    renderSection({ roles, partnerships, at });
    expect(current()).toEqual(expected);
  });
});

describe('WorkspaceMenuSection — choosing a workspace', () => {
  beforeEach(() => window.localStorage.clear());

  test('opens the workspace landing page, closes the menu and keeps the customer/partner choice', async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    renderSection({
      roles: ['CUSTOMER', 'MANAGER'],
      partnerships: OWNER,
      at: '/en/partner',
      onNavigate,
    });

    await user.click(
      screen.getByRole('menuitem', { name: 'Customer Account' }),
    );
    expect(screen.getByText('at /en/account')).toBeInTheDocument();
    expect(window.localStorage.getItem('desavii:lastWorkspace')).toBe(
      'customer',
    );

    await user.click(
      screen.getByRole('menuitem', { name: 'Manager Dashboard' }),
    );
    expect(screen.getByText('at /en/manager')).toBeInTheDocument();
    // Only the customer/partner choice is a remembered preference.
    expect(window.localStorage.getItem('desavii:lastWorkspace')).toBe(
      'customer',
    );
    expect(onNavigate).toHaveBeenCalledTimes(2);
  });

  test('every workspace item is reachable from the keyboard', async () => {
    const user = userEvent.setup();
    renderSection({
      roles: ['CUSTOMER', 'ADMIN'],
      partnerships: OWNER,
    });

    await user.tab();
    expect(
      screen.getByRole('menuitem', { name: 'Customer Account' }),
    ).toHaveFocus();
    await user.tab();
    await user.tab();
    expect(
      screen.getByRole('menuitem', { name: 'Admin Dashboard' }),
    ).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('at /en/admin')).toBeInTheDocument();
  });
});

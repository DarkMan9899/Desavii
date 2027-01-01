import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import UserMenu from './UserMenu.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';

vi.mock('../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

function renderMenu() {
  return render(
    <MemoryRouter initialEntries={['/hy']}>
      <Routes>
        <Route path="/:locale" element={<UserMenu />} />
      </Routes>
    </MemoryRouter>,
  );
}

function GuestDestination() {
  const { pathname } = useLocation();
  const where = `at ${pathname}`;
  return <p>{where}</p>;
}

describe('UserMenu "My account" — the role\'s primary workspace', () => {
  test.each([
    ['an admin', ['ADMIN'], [], '/hy/admin'],
    ['a super admin', ['SUPER_ADMIN'], [], '/hy/admin'],
    ['a moderator', ['MODERATOR'], [], '/hy/moderator'],
    ['a support agent', ['SUPPORT'], [], '/hy/admin'],
    ['a manager', ['MANAGER'], [], '/hy/manager'],
    ['a marketing user', ['MARKETING'], [], '/hy/marketing'],
    [
      'a partner member',
      ['CUSTOMER'],
      [{ partner_id: 1, role: 'OWNER' }],
      '/hy/partner',
    ],
    [
      'an employee of a company',
      ['CUSTOMER'],
      [{ partner_id: 1, role: 'EDITOR' }],
      '/hy/employee',
    ],
    ['a customer', ['CUSTOMER'], [], '/hy/account'],
  ])(
    'sends %s to their workspace, while Profile and Settings stay their own account pages',
    async (_who, roles, partnerships, expected) => {
      window.localStorage.clear();
      useAuth.mockReturnValue({
        isAuthenticated: true,
        isBootstrapping: false,
        user: { id: 1, first_name: 'Ana', last_name: 'Smith' },
        roles,
        partnerships,
        logout: vi.fn(),
      });
      const user = userEvent.setup();
      renderMenu();

      await user.click(screen.getByRole('button', { name: 'Հաշվի ընտրացանկ' }));

      expect(
        screen.getByRole('menuitem', { name: 'Իմ հաշիվը' }),
      ).toHaveAttribute('href', expected);
      expect(
        screen.getByRole('menuitem', { name: 'Անձնական տվյալներ' }),
      ).toHaveAttribute('href', '/hy/account/profile');
      expect(
        screen.getByRole('menuitem', { name: 'Կարգավորումներ' }),
      ).toHaveAttribute('href', '/hy/account/settings');
    },
  );
});

describe('UserMenu (apps/web/src/components)', () => {
  test('signed out, "Register" opens customer registration — never partner onboarding — in the current language', async () => {
    useAuth.mockReturnValue({ isAuthenticated: false, isBootstrapping: false });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/ru']}>
        <Routes>
          <Route path="/:locale" element={<UserMenu />} />
          <Route path="*" element={<GuestDestination />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Մուտք' })).toHaveAttribute(
      'href',
      '/ru/auth/login',
    );
    await user.click(screen.getByRole('button', { name: 'Գրանցվել' }));
    expect(screen.getByText('at /ru/auth/register')).toBeInTheDocument();
  });

  test('logged-in menu links to Overview, Profile, and Settings (Phase 8)', async () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isBootstrapping: false,
      user: { id: 1, first_name: 'Ana', last_name: 'Smith' },
      logout: vi.fn(),
    });
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Հաշվի ընտրացանկ' }));

    expect(screen.getByRole('menuitem', { name: 'Իմ հաշիվը' })).toHaveAttribute(
      'href',
      '/hy/account',
    );
    expect(
      screen.getByRole('menuitem', { name: 'Անձնական տվյալներ' }),
    ).toHaveAttribute('href', '/hy/account/profile');
    expect(
      screen.getByRole('menuitem', { name: 'Կարգավորումներ' }),
    ).toHaveAttribute('href', '/hy/account/settings');
  });

  test('a user with no partnerships sees no Workspace section (Phase 10)', async () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isBootstrapping: false,
      user: { id: 1, first_name: 'Ana', last_name: 'Smith' },
      partnerships: [],
      logout: vi.fn(),
    });
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Հաշվի ընտրացանկ' }));

    expect(
      screen.queryByRole('menuitem', { name: 'Գործընկերոջ վահանակ' }),
    ).not.toBeInTheDocument();
  });

  test('a user with partnerships sees a Workspace section and can switch (Phase 10)', async () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isBootstrapping: false,
      user: { id: 1, first_name: 'Ana', last_name: 'Smith' },
      partnerships: [{ partner_id: 1, role: 'OWNER' }],
      logout: vi.fn(),
    });
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button', { name: 'Հաշվի ընտրացանկ' }));
    const partnerItem = screen.getByRole('menuitem', {
      name: 'Գործընկերոջ վահանակ',
    });
    expect(partnerItem).toBeInTheDocument();

    await user.click(partnerItem);
    expect(window.localStorage.getItem('desavii:lastWorkspace')).toBe(
      'partner',
    );
  });

  test("the button shows the person's own photo", () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isBootstrapping: false,
      user: {
        id: 1,
        first_name: 'Ana',
        last_name: 'Smith',
        avatar_url: '/uploads/ana.webp',
      },
      partnerships: [],
    });
    renderMenu();
    expect(
      screen
        .getByRole('button', { name: 'Հաշվի ընտրացանկ' })
        .querySelector('img'),
    ).toHaveAttribute('src', '/uploads/ana.webp');
  });

  test('"Log out" leaves for the home page in the same step that ends the session', async () => {
    const logout = vi.fn(async ({ navigateAway }) => navigateAway());
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isBootstrapping: false,
      user: { id: 1, first_name: 'Ana', last_name: 'Smith' },
      partnerships: [],
      logout,
    });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/hy/account']}>
        <Routes>
          <Route path="/:locale/account" element={<UserMenu />} />
          <Route path="*" element={<GuestDestination />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Հաշվի ընտրացանկ' }));
    await user.click(screen.getByRole('menuitem', { name: 'Ելք' }));

    // The navigation is handed to `logout`, which runs it together with
    // clearing the session (AuthProvider), instead of being fired first.
    expect(logout).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('at /hy')).toBeInTheDocument();
  });
});

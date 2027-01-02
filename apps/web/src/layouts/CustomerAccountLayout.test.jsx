import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import hy from '../../public/locales/hy/common.json';
import renderAccountPage, { address } from '../../tests/renderAccountPage.jsx';
import { getUnreadConversationCount } from '../api/messaging.js';
import { getUnreadCount } from '../api/notifications.js';
import CustomerAccountLayout from './CustomerAccountLayout.jsx';
import { CUSTOMER_NAV_ITEMS } from './customerNavigation.js';

vi.mock('../api/messaging.js');
vi.mock('../api/notifications.js');

const { nav } = hy.account;
const MENU = { name: hy.nav.account };
const TABS = { name: nav.quickAccess };

/** A screen this wide, for the layout's own media queries. */
function setWidth(width) {
  vi.stubGlobal('matchMedia', (query) => ({
    matches: width <= Number(query.match(/max-width: (\d+)px/)?.[1] ?? 0),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

const logout = vi.fn();
const renderAt = (url = '') =>
  renderAccountPage(
    <Routes>
      <Route element={<CustomerAccountLayout />}>
        <Route path="*" element={<p>page</p>} />
      </Route>
    </Routes>,
    { path: '/*', url: url || '/', auth: { isAuthenticated: true, logout } },
  );
const current = (menu) =>
  within(menu)
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent);

describe('CustomerAccountLayout', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUnreadConversationCount.mockResolvedValue({ data: { unread_count: 0 } });
    getUnreadCount.mockResolvedValue({ data: { unread_count: 0 } });
    setWidth(1440);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute('data-workspace-theme');
    window.localStorage.clear();
  });

  test.each([
    ['/', nav.dashboard],
    ['/bookings', nav.bookings],
    ['/bookings/7', nav.bookings],
    ['/messages/5', nav.messages],
    ['/security', nav.security],
  ])('on %s only "%s" is marked', (url, label) => {
    renderAt(url);
    expect(current(screen.getByRole('navigation', MENU))).toEqual([label]);
  });

  test('the menu holds every section and the way out', async () => {
    const user = userEvent.setup();
    renderAt();
    const menu = screen.getByRole('navigation', MENU);
    expect(within(menu).getAllByRole('link')).toHaveLength(
      CUSTOMER_NAV_ITEMS.length,
    );
    await user.click(within(menu).getByRole('button', { name: hy.nav.logout }));
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });

  test('says how much is unread, up to a number that still fits', async () => {
    getUnreadConversationCount.mockResolvedValue({ data: { unread_count: 2 } });
    getUnreadCount.mockResolvedValue({ data: { unread_count: 140 } });
    renderAt();
    const menu = screen.getByRole('navigation', MENU);
    expect(
      await within(menu).findByRole('link', {
        name: `${nav.messages}, 2 չկարդացված`,
      }),
    ).toBeInTheDocument();
    expect(
      await within(menu).findByRole('link', {
        name: `${nav.notifications}, 140 չկարդացված`,
      }),
    ).toHaveTextContent('99+');
  });

  test('a phone has five places in its bar, and the rest in the menu it opens', async () => {
    setWidth(390);
    const user = userEvent.setup();
    renderAt('/security');
    expect(screen.queryByRole('navigation', MENU)).not.toBeInTheDocument();
    const bar = screen.getByRole('navigation', TABS);
    expect(within(bar).getAllByRole('listitem')).toHaveLength(5);
    expect(current(bar)).toEqual([]);

    await user.click(
      within(bar).getByRole('button', { name: hy.account.tabs.more }),
    );
    const drawer = screen.getByRole('dialog', MENU);
    expect(current(within(drawer).getByRole('navigation', MENU))).toEqual([
      nav.security,
    ]);
    await user.click(within(drawer).getByRole('link', { name: nav.support }));
    expect(address()).toBe('/hy/account/support');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  test('remembers its own theme and gives the public pages theirs back', async () => {
    const user = userEvent.setup();
    const { unmount } = renderAt();
    const root = document.documentElement;
    expect(root).toHaveAttribute('data-workspace-theme', 'light');
    await user.click(screen.getByLabelText(hy.workspace.shell.darkTheme));
    expect(root).toHaveAttribute('data-workspace-theme', 'dark');
    unmount();
    expect(root).not.toHaveAttribute('data-workspace-theme');
    renderAt();
    expect(root).toHaveAttribute('data-workspace-theme', 'dark');
  });
});
